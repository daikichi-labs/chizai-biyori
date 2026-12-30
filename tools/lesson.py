"""Find one question or preview a small, validated change. See HANDOFF.md."""

import argparse
import difflib
import json
import os
import sys
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build

# IDs, answer ordering and course membership must remain stable for paused sets.
EDITABLE = {"topic", "explanation", "application", "feedback", "terms", "promptFocus", "lawFocus"}


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def find(lessons, number):
    for subject, rows in lessons.items():
        for q in rows:
            if q["id"] == number:
                return subject, q
    raise ValueError(f"問題 #{number} が見つかりません")


def target(q, path):
    """Resolve an existing string, a named term or one list item without eval."""
    name, dot, child = path.partition(".")
    if name not in q:
        raise ValueError(f"項目がありません: {path}")
    if not dot:
        return q, name
    value = q[name]
    if isinstance(value, dict) and child in value:
        return value, child
    if isinstance(value, list) and child.isascii() and child.isdecimal():
        i = int(child)
        if str(i) == child and i < len(value):
            return value, i
    raise ValueError(f"項目がありません: {path}")


def normalize(text):
    return unicodedata.normalize("NFKC", text).casefold()


def describe(lessons, args):
    rows = sorted(
        (q["id"], key, q)
        for key, group in lessons.items()
        if not args.subject or args.subject == key
        for q in group
        if (not args.level or args.level == q["level"])
        and (not args.judgments or "judgment" in q)
        and (not args.match or normalize(args.match) in normalize(compact(q)))
    )
    for idx, key, q in rows[:args.limit]:
        note = "　" + q["judgment"]["title"] if "judgment" in q else ""
        print(f"{idx:3d} {key:11s} {q['level']:8s} {q['article']:6s} {q['topic']}{note}")
    print(f"{min(len(rows),args.limit)}/{len(rows)}問")


def excerpts(subject, q):
    """Read only the context around the marked phrases, merging overlaps."""
    text = build.load(build.SNAPSHOT)["articles"][subject][q["article"]]
    end = 0
    windows = []
    for phrase in q["lawFocus"]:
        start = text.index(phrase, end)
        end = start + len(phrase)
        left = max(0, start - 55)
        right = min(len(text), end + 55)
        if windows and left <= windows[-1][1]:
            windows[-1] = (windows[-1][0], right)
        else:
            windows.append((left, right))
    return [("…" if a else "") + text[a:b] + ("…" if b < len(text) else "") for a,b in windows]


def show(subject, q, fields):
    if not fields:
        print(json.dumps(q, ensure_ascii=False, indent=2))
        return
    for path in fields:
        if path == "lawContext":
            print("原文抜粋", compact(excerpts(subject, q)))
            continue
        parent, key = target(q, path)
        print(path, compact(parent[key]))


def edit(q, edits):
    touched = set()
    changes = []
    for path, value in edits:
        parent, key = target(q, path)
        if path.split(".", 1)[0] not in EDITABLE or not isinstance(parent[key], str):
            raise ValueError("部分修正の対象外です。項目名または要素番号を確認してください: " + path)
        if path in touched:
            raise ValueError("項目の重複: " + path)
        touched.add(path)
        if parent[key] != value:
            changes.append((path, parent[key], value))
            parent[key] = value
    return changes


def replace_text(path, text):
    # The directory and the temp file are on the same volume, so replace is atomic.
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix="." + path.name + "-")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            stream.write(text)
        if path.exists():
            os.chmod(tmp, path.stat().st_mode & 0o777)
        os.replace(tmp, path)
    finally:
        Path(tmp).unlink(missing_ok=True)


def patch(lessons, subject, q, args, before):
    if args.expect is not None and args.expect != build.lesson_revision(q):
        raise ValueError("問題が更新されています。show で最新の内容と版を確認してください")
    changes = edit(q, args.set)
    if not changes:
        print("差分なし")
        return
    # Validate the entire candidate and build in memory before writing any file.
    snapshot = build.load(build.SNAPSHOT)
    build.validate(lessons, snapshot)
    html = build.assemble(lessons, snapshot)
    for path, old, new in changes:
        for line in difflib.unified_diff([old], [new], path, path, lineterm=""):
            print(line)
    if not args.write:
        print("検証OK。プレビューのみです。反映には --write を付けます。")
        return
    if any(file.read_bytes() != data for file, data in before.items()):
        raise ValueError("読み込み後に変更がありました。再度差分を確認してください")
    file = build.DATA / (subject + ".json")
    replace_text(file, json.dumps(lessons[subject], ensure_ascii=False, indent=2) + "\n")
    replace_text(ROOT / "index.html", html)
    print(f"更新済み {file.relative_to(ROOT)} と index.html　版 {build.lesson_revision(q)}")


def load_patch(file):
    if file.stat().st_size > 256 * 1024:
        raise ValueError("修正案は256KB以内にしてください")
    obj = build.load(file)
    if not (isinstance(obj, dict)
        and set(obj) == {"format", "id", "revision", "changes"}
        and obj["format"] == "chizai-biyori-patch/1"
        and type(obj["id"]) is int
        and build.nonempty(obj["revision"])
        and isinstance(obj["changes"], dict) and obj["changes"]
        and all(build.nonempty(v) for v in obj["changes"].values())):
        raise ValueError("知財びよりの部分修正ファイルを指定してください")
    return obj["id"], obj["revision"], list(obj["changes"].items())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    listing = sub.add_parser("list", help="一覧を短く表示")
    listing.add_argument("--subject", choices=build.LAWS)
    listing.add_argument("--level", choices=["basic", "standard", "case"])
    listing.add_argument("--judgments", action="store_true", help="最高裁判例だけを表示")
    listing.add_argument("--match", help="問題の本文・用語・解説などを検索")
    listing.add_argument("--limit", type=int, default=12)
    view = sub.add_parser("show", help="指定IDの問題または指定項目を表示")
    view.add_argument("id", type=int)
    view.add_argument("fields", nargs="*", help="表示項目。lawContext は強調箇所の前後を抜粋")
    change = sub.add_parser("patch", help="指定IDの一部分だけを検証して変更")
    change.add_argument("id", type=int)
    change.add_argument("--set", action="append", nargs=2, required=True, metavar=("FIELD", "TEXT"))
    change.add_argument("--expect", help="show の版と一致したときにだけ反映")
    change.add_argument("--write", action="store_true", help="教材と配信ページに反映")
    apply = sub.add_parser("apply", help="review.html の修正案を検証して取り込む")
    apply.add_argument("file", type=Path)
    apply.add_argument("--write", action="store_true", help="教材と配信ページに反映")
    args = parser.parse_args()
    try:
        files = {key: build.DATA / (key + ".json") for key in build.LAWS}
        before = {file: file.read_bytes() for file in files.values()}
        lessons = {key: json.loads(before[file]) for key, file in files.items()}
        if args.command == "list":
            if args.limit < 1:
                raise ValueError("--limit には1以上を指定してください")
            describe(lessons, args)
            return
        if args.command == "apply":
            args.id, args.expect, args.set = load_patch(args.file)
        subject, q = find(lessons, args.id)
        print(f"data/{subject}.json　#{q['id']}　{q['topic']}　版 {build.lesson_revision(q)}")
        if args.command == "show":
            show(subject, q, args.fields)
        else:
            index = ROOT / "index.html"
            if index.exists():
                before[index] = index.read_bytes()
            patch(lessons, subject, q, args, before)
    except (ValueError, OSError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
