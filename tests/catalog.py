"""Regression checks for the released question keys and editorial pipeline."""

import datetime
import hashlib
import json
import re
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build


class CatalogTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = {key: build.load(build.DATA / (key + ".json")) for key in build.LAWS}
        cls.snapshot = build.load(build.SNAPSHOT)

    def test_source_integrity(self):
        build.validate(self.rows, self.snapshot)
        datetime.date.fromisoformat(self.snapshot["retrieved"])
        self.assertEqual(set(self.rows), set(self.snapshot["articles"]))
        self.assertGreaterEqual(sum(map(len, self.rows.values())), 204)
        for law, rows in self.rows.items():
            for q in rows:
                with self.subTest(law=law, id=q["id"]):
                    article = self.snapshot["articles"][law][q["article"]]
                    self.assertTrue(article.startswith("第") and "\n" in article)
                    self.assertEqual(len(q["feedback"]), 2)
                    self.assertNotIn(q["explanation"], q["feedback"])

    def test_released_ids_and_choices(self):
        # The first 48 questions can be active in an installed app during an update.
        actual = sorted(
            [
                [q["id"], law, q["prompt"], q["answer"], *q["distractors"]]
                for law, rows in self.rows.items()
                for q in rows
                if q["id"] < 48
            ]
        )
        raw = json.dumps(actual, ensure_ascii=False, separators=(",", ":")).encode()
        self.assertEqual(
            hashlib.sha256(raw).hexdigest(),
            "3a49eeac87be6336096adcf86460e0628801458b42bb18c7f29711812f8b09ce",
        )

    def test_scope_and_answer_compatibility(self):
        # Both active and paused sets store the scope, ID and 1-based answer.
        keys = sorted(
            [q["id"], law, q["prompt"], q["answer"], *q["distractors"], q["level"], "judgment" in q]
            for law, rows in self.rows.items() for q in rows if q["id"] < 204
        )
        self.assertEqual([k[0] for k in keys], list(range(204)))
        raw = json.dumps(keys, ensure_ascii=False, separators=(",", ":")).encode()
        self.assertEqual(hashlib.sha256(raw).hexdigest(),
                         "66c4395970cd44a0fcc9149645f695d5b20f9e1da8957ec7e667a823aa24c611")

    def test_levels_and_cases(self):
        for i, rows in enumerate(self.rows.values()):
            self.assertEqual(sum(q["level"] == "case" for q in rows if q["id"] < 192), 24 if i < 2 else 6)
            for q in rows:
                self.assertEqual("application" in q, q["level"] == "case")
                if q["level"] == "case":
                    self.assertNotIn(q["application"], q["feedback"])
        for change in [{"level": "other"}, {"application": ""}, {"application": "不要"}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                rows = deepcopy(self.rows)
                rows["patent"][0].update(change)
                build.validate(rows, self.snapshot)
        rows = deepcopy(self.rows)
        rows["patent"][-1]["application"] = rows["patent"][-1]["explanation"]
        with self.assertRaisesRegex(ValueError, "当てはめ"):
            build.validate(rows, self.snapshot)

    def test_judgment_references(self):
        cases = [q for rows in self.rows.values() for q in rows if "judgment" in q]
        self.assertTrue(all(q["level"] == "case" for q in cases))
        sources = {
            q["id"]: q["judgment"]["source"] for q in sorted(cases, key=lambda x:x["id"])
            if q["id"] < 204
        }
        # Keep the link between a case and its court record intact.
        self.assertEqual(list(sources), list(range(192,204)))
        self.assertEqual(list(sources.values()), [
            52790, 52267, 52235, 91473, 54792, 81015,
            35371, 81012, 86634, 52335, 85145, 89597,
        ])
        for change in [
            {"source": "https://example.com"}, {"source": True}, {"source": 0},
            {"pages": [0]}, {"pages": []}, {"pages": [1,1]}, {"pages": [5,3]},
            {"number": "番号"}, {"court": "裁判所"}, {"date": "2026"},
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                build.check_judgment({**cases[0]["judgment"], **change}, "判例")
        for law in ("patent","trademark"):
            with self.subTest(law=law), self.assertRaises(ValueError):
                rows = deepcopy(self.rows)
                idx = 0 if law == "patent" else -1
                rows[law][idx]["judgment"] = cases[0]["judgment"]
                build.validate(rows, self.snapshot)

    def test_release_order_and_links(self):
        updates = build.load(build.DATA / "updates.json")
        build.validate_updates(updates, self.rows)
        older = updates[-1]
        for change in [
            {"id": True}, {"id": older["id"]}, {"date": "2026-02-30"},
            {"date":"2000-01-01"}, {"changes":[]}, {"title":""},
            {"changes":[{"heading":"a","text":"b","link":"javascript:alert(1)"}]},
            {"changes":[{"heading":"a","text":"b","link":"q999999"}]},
            {"changes":[{"heading":"a","text":"b","link":"q12?type=demo"}]},
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                build.validate_updates([{**updates[0], **change}, older], self.rows)

    def test_glossary(self):
        readings = build.load(build.DATA / "readings.json")
        released = {
            re.sub(r"（[ぁ-ゖー]+）$", "", term)
            for rows in self.rows.values()
            for q in rows
            if q["id"] < 120
            for term in q["terms"]
        }
        self.assertEqual(len(released), 185)
        self.assertFalse(released - readings.keys())
        build.check_readings(self.rows, readings)
        current = {re.sub(r"（[ぁ-ゖー]+）$", "", term)
                   for rows in self.rows.values() for q in rows if q["id"] < 204 for term in q["terms"]}
        self.assertEqual(len(current),276)
        del readings["新規性"]
        with self.assertRaisesRegex(ValueError,"新規性"):
            build.check_readings(self.rows, readings)
        for name, value in readings.items():
            self.assertRegex(value, r"^[ぁ-ゖー]+$", name)

    def test_invalid_material_is_rejected(self):
        original = self.rows["patent"][0]
        for change in [
            {"id": 1},
            {"id": True},
            {"topic": " "},
            {"prompt": self.rows["copyright"][0]["prompt"]},
            {"article": "99999"},
            {"feedback": ["同じ", "同じ"]},
            {"feedback": ["理由"]},
            {"terms": {}},
            {"promptFocus": ["存在しない語句"]},
            {"lawFocus": list(reversed(original["lawFocus"]))},
            {"distractors": [original["answer"], "異なる回答"]},
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                rows = deepcopy(self.rows)
                rows["patent"][0].update(change)
                build.validate(rows, self.snapshot)

    def test_embedded_data_cannot_end_the_script(self):
        rows = deepcopy(self.rows)
        rows["patent"][0]["topic"] = "</script><b>チェック</b>"
        html = build.assemble(rows, self.snapshot)
        self.assertNotIn("</script><b>チェック", html)
        self.assertIn(r"\u003c/script>", html)

    def test_law_extraction_preserves_items_and_rejects_tables(self):
        doc = ElementTree.fromstring("""<Law><MainProvision><Article Num="5">
        <ArticleTitle>第五条</ArticleTitle><ArticleCaption>（見出し）</ArticleCaption>
        <Paragraph><ParagraphSentence><Sentence>試<Ruby>験<Rt>けん</Rt></Ruby>です。</Sentence></ParagraphSentence>
        <Item><ItemTitle>一</ItemTitle><ItemSentence><Sentence>条件</Sentence></ItemSentence>
        <Subitem1><Subitem1Title>イ</Subitem1Title><Subitem1Sentence><Sentence>詳細</Sentence>
        </Subitem1Sentence></Subitem1></Item></Paragraph></Article></MainProvision></Law>""")
        self.assertEqual(
            build.article_text(doc, "5"), "第五条（見出し）\n試験です。\n一　条件\n　イ　詳細"
        )
        with self.assertRaises(ValueError):
            build.article_text(doc, "7")
        ElementTree.SubElement(doc.find(".//Paragraph"), "Table")
        with self.assertRaises(ValueError):
            build.article_text(doc, "5")

    def test_core_pin_checked_at_build_time(self):
        with (
            patch.object(build, "load", return_value={"sha256": {"learning-core.js": "wrong"}}),
            self.assertRaisesRegex(ValueError, "共通部品"),
        ):
            build.assemble(self.rows, self.snapshot)


if __name__ == "__main__":
    unittest.main(verbosity=2)
