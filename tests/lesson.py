"""Protect the published files while testing targeted authoring on a copy."""

import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class LessonTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)
        for name in ("src", "data", "vendor", "tools"):
            shutil.copytree(ROOT / name, self.work / name)
        for name in ("build.py", "index.html"):
            shutil.copy(ROOT / name, self.work / name)

    def cli(self, *args, ok=True, tool="lesson"):
        result = subprocess.run(
            [sys.executable, f"tools/{tool}.py", *args],
            cwd=self.work,
            check=False,
            text=True,
            capture_output=True,
            timeout=15,
        )
        self.assertEqual(result.returncode == 0, ok, result.stdout + result.stderr)
        return result.stdout if ok else result.stderr

    def snapshot(self):
        files = [*self.work.joinpath("data").glob("*.json"), self.work / "index.html"]
        return {file.name: file.read_bytes() for file in files}

    def test_find_and_read(self):
        output = self.cli("list", "--subject", "patent", "--level", "case", "--limit", "2")
        data=json.loads(self.snapshot()["patent.json"])
        self.assertIn(f"2/{sum(q['level']=='case' for q in data)}問", output)
        self.assertEqual(len(output.splitlines()), 3)
        self.assertIn("自社製造", self.cli("list", "--match", "自社製造と別会社"))
        detail = self.cli("show", "120", "feedback.1", "terms.共有")
        self.assertIn("持分", detail)
        self.assertNotIn("application", detail)
        self.assertIn("見つかりません", self.cli("show", "12345678", ok=False))
        self.assertIn("平成6(オ)1083", self.cli("show", "192", "judgment.number"))
        self.assertIn("ボールスプライン", self.cli("list","--judgments","--match","平成６（オ）１０８３"))
        excerpt = self.cli("show","171","lawContext")
        self.assertIn("ドメイン名", excerpt)
        self.assertLess(len(excerpt), 850)

    def test_notice(self):
        def notice(*args, ok=True):
            return self.cli(*args, ok=ok,tool="notice")
        before=self.snapshot()
        current=json.loads(before["updates.json"])
        latest=current[0]
        status=notice()
        self.assertIn("index.html 一致",status)
        self.assertIn(latest["title"],status)
        args=["--expect",str(latest["id"]),"--date",latest["date"],"--title","部分修正のお知らせ",
              "--change","設問の補足","説明を補いました。","q120",
              "--change","操作説明","表記を修正しました。","-"]
        self.assertIn("プレビュー",notice(*args))
        for bad in ["q529468","https://example.org/","toString"]:
            notice(*args[:-1],bad,"--write",ok=False)
        self.assertEqual(before,self.snapshot())
        self.assertIn("更新済み",notice(*args,"--write"))
        after = self.snapshot()
        self.assertEqual({k for k in before if before[k]!=after[k]}, {"updates.json","index.html"})
        updated = json.loads(after["updates.json"])
        self.assertEqual(updated[1:],current)
        self.assertEqual(updated[0]["id"],latest["id"]+1)
        self.assertNotIn("link",updated[0]["changes"][1])
        self.assertIn("index.html 一致",notice())
        self.assertIn("--expect",notice(*args,"--write",ok=False))
        self.assertEqual(after,self.snapshot())

    def test_update_two_fields_and_reject_stale_edit(self):
        before = self.snapshot()
        detail = self.cli("show", "120", "feedback.0")
        rev = re.search(r"版 ([0-9a-f]{12})", detail)[1]
        args = ["patch", "120", "--expect", rev, "--set", "feedback.0", "誤答の理由を修正。",
                "--set", "terms.共有", "一つの権利を複数人で持つこと。"]
        self.assertIn("プレビュー", self.cli(*args))
        self.assertEqual(before, self.snapshot())
        self.assertIn("更新済み", self.cli(*args, "--write"))
        after = self.snapshot()
        self.assertEqual({k for k in before if before[k] != after[k]}, {"index.html","patent.json"})
        expected = json.loads(before["patent.json"])
        q = next(q for q in expected if q["id"] == 120)
        q["feedback"][0] = "誤答の理由を修正。"
        q["terms"]["共有"] = "一つの権利を複数人で持つこと。"
        self.assertEqual(json.loads(after["patent.json"]),expected)
        subprocess.run([sys.executable,"build.py","--check"], cwd=self.work, check=True, capture_output=True)
        self.assertIn("更新されています", self.cli(*args, "--write", ok=False))
        self.assertEqual(after, self.snapshot())

    def test_failed_edits_never_touch_disk(self):
        before = self.snapshot()
        for field, value in [
            ("id","999"),("level","basic"),("answer","別の答え"),
            ("distractors.0","選択肢の入れ替え"),("feedback.2","不存在"),
            ("lawFocus.0","原文にない語句"),("promptFocus.0","問題にない語句"),
            ("feedback.-1","負の添字"),("terms.存在しない用語","定義"),("application"," "),
        ]:
            with self.subTest(field=field):
                self.cli("patch", "120", "--set", "topic", "仮の修正", "--set",field,value,
                         "--write", ok=False)
                self.assertEqual(before,self.snapshot())


if __name__ == "__main__":
    unittest.main(verbosity=2)
