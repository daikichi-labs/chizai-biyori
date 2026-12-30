"""Validate the editable lessons, then assemble a self-contained GitHub Pages app."""

import argparse
import datetime
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
SOURCE = ROOT / "src"
SNAPSHOT = DATA / "articles.json"
CORE = ROOT / "vendor" / "dle"
# Keep this order for saved sessions. Each question also has a permanent numeric ID.
LAWS = {
    "patent": ("特許法", "334AC0000000121"),
    "copyright": ("著作権法", "345AC0000000048"),
    "trademark": ("商標法", "334AC0000000127"),
    "design": ("意匠法", "334AC0000000125"),
    "utility": ("実用新案法", "334AC0000000123"),
    "competition": ("不正競争防止法", "405AC0000000047"),
}
FIELDS = {
    "id",
    "level",
    "topic",
    "article",
    "prompt",
    "answer",
    "distractors",
    "explanation",
    "terms",
    "promptFocus",
    "lawFocus",
    "feedback",
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def text(element):
    if element is None:
        return ""
    if element.findall("Column"):
        return "　".join(text(child) for child in element)
    return "".join(part.strip() for part in element.itertext())


def article_text(doc, number):
    article = doc.find(f'.//MainProvision//Article[@Num="{number}"]')
    if article is None:
        raise ValueError(f"本則に条文がありません: {number}")
    for ruby in article.iter("Ruby"):
        for rt in ruby.findall("Rt"):
            ruby.remove(rt)
    # Stop on unsupported structures instead of silently dropping a table or formula.
    tags = {
        "Article",
        "ArticleCaption",
        "ArticleTitle",
        "Paragraph",
        "ParagraphNum",
        "ParagraphSentence",
        "Sentence",
        "Column",
        "Ruby",
    }
    for tag in ("Item", "Subitem1", "Subitem2", "Subitem3"):
        tags.update({tag, tag + "Title", tag + "Sentence"})
    unknown = {element.tag for element in article.iter()} - tags
    if unknown:
        raise ValueError(f"未対応の法令XML要素: {number} {unknown}")
    lines = [text(article.find("ArticleTitle")) + text(article.find("ArticleCaption"))]
    for p in article.findall("Paragraph"):
        num = text(p.find("ParagraphNum"))
        lines.append((num + "　" if num else "") + text(p.find("ParagraphSentence")))
        for part in p.iter():
            if part.tag == "Item" or re.fullmatch(r"Subitem[1-3]", part.tag):
                depth = 0 if part.tag == "Item" else int(part.tag[-1])
                lines.append(
                    "　" * depth
                    + text(part.find(part.tag + "Title"))
                    + "　"
                    + text(part.find(part.tag + "Sentence"))
                )
    if len(lines) < 2 or not lines[0]:
        raise ValueError(f"条文を取得できません: {number}")
    return "\n".join(lines)


def update(lessons, xml_dir):
    articles = {}
    for key, (title, law_id) in LAWS.items():
        if xml_dir:
            doc = ET.parse(xml_dir / (law_id + ".xml"))
        else:
            with urlopen(f"https://laws.e-gov.go.jp/api/1/lawdata/{law_id}", timeout=30) as res:
                doc = ET.parse(res)
        if doc.findtext(".//LawId") != law_id or doc.findtext(".//LawTitle") != title:
            raise ValueError(f"法令を確認できません: {title}")
        articles[key] = {q["article"]: article_text(doc, q["article"]) for q in lessons[key]}
    return {"retrieved": datetime.date.today().isoformat(), "articles": articles}


def check(value, message):
    if not value:
        raise ValueError(message)


def nonempty(value):
    return isinstance(value, str) and value.strip() == value and bool(value)


def check_judgment(data, ref):
    check(isinstance(data, dict) and set(data) == {"title", "number", "date", "court", "source", "pages"},
          ref + ": 判例情報")
    for key in ("title", "number", "date", "court"):
        check(nonempty(data[key]), ref + ": 判例 " + key)
    check(re.fullmatch(r"(?:昭和|平成|令和)\d+\((?:オ|受)\)\d+等?", data["number"]),
          ref + ": 事件番号")
    check(re.fullmatch(r"(?:昭和|平成|令和)\d+年\d+月\d+日", data["date"]),
          ref + ": 判決日")
    check(re.fullmatch("最高裁判所(?:第[一二三]小|大)法廷", data["court"]), ref + ": 裁判所")
    check(type(data["source"]) is int and 0 < data["source"] < 10**9, ref + ": 裁判例の番号")
    pages = data["pages"]
    check(isinstance(pages, list) and 1 <= len(pages) <= 2 and
          all(type(x) is int and x > 0 for x in pages) and sorted(set(pages)) == pages,
          ref + ": 判決のページ")


def validate(lessons, snapshot):
    ids, prompts = set(), set()
    for law, questions in lessons.items():
        check(len(questions) >= 3, f"{law}: 最低3問必要です")
        for q in questions:
            ref = f"{law} #{q.get('id')}"
            check(q.get("level") in ("basic", "standard", "case"), f"{ref}: 難易度")
            fields = FIELDS
            if q["level"] == "case":
                fields = FIELDS | {"application"}
                check(nonempty(q.get("application")) and q["application"] != q.get("explanation"),
                      f"{ref}: 事例への当てはめ")
                if "judgment" in q:
                    check(law in ("patent", "copyright"), ref + ": 判例コースの分野")
                    check_judgment(q["judgment"], ref)
                    fields = fields | {"judgment"}
            check(set(q) == fields, f"{ref}: 項目の過不足 {set(q) ^ fields}")
            idx = q["id"]
            check(
                type(idx) is int and 0 <= idx < 2**31 and idx not in ids,
                ref + ": IDの重複または不正",
            )
            ids.add(idx)
            for field in ("topic", "prompt", "article", "answer", "explanation"):
                check(nonempty(q[field]), ref + ": " + field)
            check(q["prompt"] not in prompts, ref + ": 重複する問題")
            prompts.add(q["prompt"])
            check(re.fullmatch(r"[1-9][0-9]*(_[1-9][0-9]*)*", q["article"]), ref + ": 条番号")
            check(
                isinstance(q["distractors"], list)
                and len(q["distractors"]) == 2
                and all(map(nonempty, q["distractors"]))
                and len({q["answer"], *q["distractors"]}) == 3,
                ref + ": 選択肢",
            )
            check(
                isinstance(q["terms"], dict)
                and q["terms"]
                and all(nonempty(k) and nonempty(v) for k, v in q["terms"].items()),
                ref + ": 用語",
            )
            check(
                isinstance(q["feedback"], list)
                and len(q["feedback"]) == 2
                and all(map(nonempty, q["feedback"]))
                and q["feedback"][0] != q["feedback"][1],
                ref + ": 誤答別の解説",
            )
            original = snapshot["articles"][law].get(q["article"])
            check(original, ref + ": 原文なし。python3 build.py --refresh を実行してください")
            for key, target in (("promptFocus", q["prompt"]), ("lawFocus", original)):
                phrases = q[key]
                check(isinstance(phrases, list) and phrases, ref + ": " + key)
                end = 0
                for phrase in phrases:
                    check(
                        nonempty(phrase) and target.find(phrase, end) >= 0,
                        f"{ref}: {key}の文字列または順番が不一致「{phrase}」",
                    )
                    end = target.find(phrase, end) + len(phrase)


def validate_updates(rows, lessons=None):
    """Reject a release that would hide a newer notice or generate a broken link."""
    check(isinstance(rows, list) and rows, "お知らせがありません")
    links = {"course", "focus", "sources", "guide", "judgments", "report", "album"}
    if lessons:
        links.update(f"q{q['id']}" for group in lessons.values() for q in group)
    last_date, last_id = datetime.date.max, 2**31
    for row in rows:
        check(isinstance(row, dict) and set(row) == {"id", "date", "title", "changes"}, "お知らせの項目")
        check(type(row["id"]) is int and 0 < row["id"] < last_id, "お知らせIDは新しい順")
        check(nonempty(row["date"]), "お知らせの日付")
        date = datetime.date.fromisoformat(row["date"])
        check(date.isoformat() == row["date"] and date <= last_date, "お知らせの日付は新しい順")
        last_date, last_id = date, row["id"]
        check(nonempty(row["title"]), "お知らせの見出し")
        check(isinstance(row["changes"], list) and row["changes"], "更新箇所")
        for item in row["changes"]:
            check(isinstance(item, dict) and item.keys() <= {"heading", "text", "link"}
                  and nonempty(item.get("heading")) and nonempty(item.get("text")), "更新内容")
            check("link" not in item or (isinstance(item["link"],str) and item["link"] in links), "お知らせのリンク")


def check_readings(lessons, readings):
    for term, kana in readings.items():
        check(nonempty(term) and nonempty(kana) and re.fullmatch(r"[ぁ-ゖー]+", kana),
              f"用語の読みをひらがなで指定してください: {term}")
    for rows in lessons.values():
        for q in rows:
            for label in q["terms"]:
                term = re.sub(r"（[ぁ-ゖー]+）$", "", label)
                check(term in readings, f"#{q['id']} data/readings.json に「{term}」の読みがありません")


def lesson_revision(q):
    encoded = json.dumps(q, ensure_ascii=False, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()[:12]


def material(lessons, snapshot, with_revisions=False):
    items = []
    for i, key in enumerate(LAWS):
        for q in lessons[key]:
            item = dict(q, subject=i)
            if with_revisions:
                item["revision"] = lesson_revision(q)
            items.append(item)
    return {
        "subjects": [{"name": title, "law": law_id} for title, law_id in LAWS.values()],
        "items": sorted(items, key=lambda q: q["id"]),
        "articles": [snapshot["articles"][law] for law in LAWS],
        "retrieved": snapshot["retrieved"],
    }


def encode_data(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def assemble(lessons, snapshot, releases=None):
    pin = load(CORE / "source.json")
    for name in ("learning-core.js", "learning-core.test.js"):
        digest = hashlib.sha256((CORE / name).read_bytes()).hexdigest()
        check(digest == pin["sha256"][name], f"共通部品の版が一致しません: {name}")
    if releases is None:
        releases = load(DATA / "updates.json")
    validate_updates(releases, lessons)
    readings = load(DATA / "readings.json")
    check_readings(lessons, readings)
    src = (SOURCE / "page.html").read_text(encoding="utf-8")
    bank = {**material(lessons, snapshot), "readings": readings, "releases": releases}
    parts = {
        "STYLE": "\n".join(
            (SOURCE / name).read_text(encoding="utf-8")
            for name in ("style.css", "notebook.css", "courses.css", "recap.css", "owl.css")
        ),
        "CORE": (CORE / "learning-core.js").read_text(encoding="utf-8"),
        "APP": "\n".join(
            (SOURCE / name).read_text(encoding="utf-8")
            for name in ("courses.js", "records.js", "report.js", "judgments.js", "question.js", "owl.js", "app.js", "law.js", "preferences.js", "updates.js",
                         "notebook.js", "glossary.js", "backup.js", "recap.js")
        ),
        "BANK": encode_data(bank),
    }
    for key, value in parts.items():
        token = "{{" + key + "}}"
        check(src.count(token) == 1, token)
        src = src.replace(token, value)
    return src


def editor_html(lessons, snapshot):
    catalog = {
        key: {
            "title": LAWS[key][0],
            "articles": snapshot["articles"][key],
            "example": rows[0],
            "prompts": [q["prompt"] for q in rows],
        }
        for key, rows in lessons.items()
    }
    encoded = encode_data(catalog)
    return (SOURCE / "editor.html").read_text(encoding="utf-8").replace("{{CATALOG}}", encoded)


def review_html(lessons, snapshot):
    template = (SOURCE / "review.html").read_text(encoding="utf-8")
    template = template.replace("{{JUDGMENTS}}", (SOURCE / "judgments.js").read_text(encoding="utf-8"))
    return template.replace("{{BANK}}", encode_data(material(lessons, snapshot, True)))


def add_drafts(lessons, files):
    number = max(q["id"] for rows in lessons.values() for q in rows) + 1
    changed = set()
    for path in files:
        draft = load(path)
        key = draft.pop("subject", None)
        check(key in LAWS and "id" not in draft, f"{path}: 下書きの形式が不正です")
        # Drafts exported before difficulty was added contain no level.
        lessons[key].append({"id": number, "level": "standard", **draft})
        number += 1
        changed.add(key)
    return changed


def save_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--check", action="store_true", help="Verify the published HTML without writing"
    )
    modes.add_argument("--refresh", action="store_true", help="Refresh the e-Gov snapshot")
    modes.add_argument("--xml-dir", type=Path, help="Import e-Gov XML files named LAW_ID.xml")
    modes.add_argument("--editor", action="store_true", help="Generate an offline question editor")
    modes.add_argument("--review", action="store_true", help="Generate a review and revision tool")
    modes.add_argument("--add", type=Path, nargs="+", help="Import validated draft JSON files")
    opts = parser.parse_args()
    lessons = {key: load(DATA / (key + ".json")) for key in LAWS}
    changed = add_drafts(lessons, opts.add or [])
    refresh = opts.refresh or opts.xml_dir
    snapshot = update(lessons, opts.xml_dir) if refresh else load(SNAPSHOT)
    validate(lessons, snapshot)
    page = assemble(lessons, snapshot)
    index = ROOT / "index.html"
    if opts.editor:
        (ROOT / "editor.html").write_text(editor_html(lessons, snapshot), encoding="utf-8")
    elif opts.review:
        (ROOT / "review.html").write_text(review_html(lessons, snapshot), encoding="utf-8")
    elif opts.check:
        check(
            index.read_text(encoding="utf-8") == page, "index.html が古いため再ビルドしてください"
        )
    else:
        if refresh:
            save_json(SNAPSHOT, snapshot)
        for key in changed:
            save_json(DATA / (key + ".json"), lessons[key])
        index.write_text(page, encoding="utf-8")
    print("OK", {key: len(rows) for key, rows in lessons.items()}, snapshot["retrieved"])


if __name__ == "__main__":
    main()
