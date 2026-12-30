"""Summarize this workspace or preview one new in-app release notice."""

import argparse
import datetime
import json
import re
from collections import Counter

# lesson.py resolves the repository root and exposes the same safe file writer.
from lesson import ROOT, build, replace_text


def report(lessons, snapshot, latest, current):
    rows = [q for group in lessons.values() for q in group]
    counts = Counter(q["level"] for q in rows)
    terms = {re.sub(r"（[ぁ-ゖー]+）$", "", t) for q in rows for t in q["terms"]}
    print(f"知財びより　{len(rows)}問・{len(terms)}語　条文 {snapshot['retrieved']}　index.html {current}")
    print(" ／ ".join(f"{k} {len(group)}" for k,group in lessons.items()))
    print(f"基礎 {counts['basic']}　標準 {counts['standard']}　応用事例 {counts['case']}（うち最高裁判例 {sum('judgment' in q for q in rows)}）")
    print(f"最新のお知らせ #{latest['id']}　{latest['date']}　{latest['title']}")
    print(" ／ ".join(change["heading"] for change in latest["changes"]))


def run(args):
    index = ROOT / "index.html"
    notices = build.DATA / "updates.json"
    saved = index.read_bytes() if index.exists() else None
    raw = notices.read_bytes()
    history = json.loads(raw)
    lessons = {key:build.load(build.DATA / (key + ".json")) for key in build.LAWS}
    snapshot = build.load(build.SNAPSHOT)
    build.validate(lessons,snapshot)
    html = build.assemble(lessons,snapshot,history)
    latest = history[0]
    if not any([args.title,args.change,args.write,args.date,args.expect is not None]):
        report(lessons, snapshot, latest, "一致" if saved==html.encode() else "要ビルド")
        return
    build.check(args.title and args.change,"見出し --title と更新箇所 --change を指定してください")
    build.check(args.expect == latest["id"],f"最新のお知らせを確認してください。現在は --expect {latest['id']} です")
    changes = []
    for heading,text,target in args.change:
        change = {"heading":heading,"text":text}
        if target != "-":
            change["link"]=target
        changes.append(change)
    jst = datetime.timezone(datetime.timedelta(hours=9))
    date = args.date or datetime.datetime.now(jst).date().isoformat()
    entry = {"id":latest["id"]+1,"date":date,"title":args.title,"changes":changes}
    build.check((entry["title"],changes)!=(latest["title"],latest["changes"]),"直前のお知らせと同じです")
    history.insert(0,entry)
    html = build.assemble(lessons,snapshot,history)
    print(json.dumps(entry,ensure_ascii=False,indent=2))
    if not args.write:
        print("検証OK。プレビューのみです。ローカルに反映するには --write を追加します。")
        return
    build.check(notices.read_bytes()==raw and (index.read_bytes() if index.exists() else None)==saved,
                "読み込み後に変更がありました。やり直してください")
    replace_text(notices,json.dumps(history,ensure_ascii=False,indent=2)+"\n")
    replace_text(index,html)
    print("更新済み data/updates.json と index.html。公開にはリポジトリへの反映が必要です。")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expect",type=int,help="今の最新のお知らせID")
    parser.add_argument("--title",help="ホームに表示する見出し")
    parser.add_argument("--date",help="公開日 YYYY-MM-DD。省略時は日本の今日")
    parser.add_argument("--change",action="append",nargs=3,metavar=("HEADING","BODY","TARGET"),
                        help="小見出し 本文 リンク先（course、q120 など。リンクなしは -）。複数指定可")
    parser.add_argument("--write",action="store_true",help="お知らせと配信ページに反映")
    try:
        run(parser.parse_args())
    except (ValueError,OSError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
