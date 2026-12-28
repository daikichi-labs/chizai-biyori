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
        self.assertGreaterEqual(sum(map(len, self.rows.values())), 120)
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
