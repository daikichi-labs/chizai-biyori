"""An offline reviewer can save a small patch, resume and apply it once."""

import json
from pathlib import Path
from shutil import copy, copytree
from subprocess import run
from sys import executable
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from support import ROOT, launch


def check(work):
    for file in ("build.py", "index.html"):
        copy(ROOT / file, work)
    for folder in ("src", "data", "vendor", "tools"):
        copytree(ROOT / folder, work / folder)
    run([executable,"build.py","--review"],cwd=work,check=True,capture_output=True)
    target = work / "proposed.json"
    url = "http://localhost/review.html"
    errors = []
    with sync_playwright() as p, launch(p) as browser:
        page = browser.new_page(viewport={"width":320,"height":750})
        page.set_default_timeout(5000)
        page.on("pageerror",lambda exc:errors.append(str(exc)))
        page.route("http://localhost/**",lambda route: route.fulfill(
            content_type="text/html",body=(work / "review.html").read_text(encoding="utf-8")))
        page.goto(url)
        page.select_option("#subject",label="著作権法")
        page.select_option("#level",value="case")
        count=page.evaluate("items.filter(q=>q.subject===1&&q.level==='case').length")
        assert count>=30 and page.locator("#list > details:visible").count() == count
        page.fill("#query", "江差追分")
        assert page.locator("#list > details:visible").count() == 1
        page.click("#expand")
        expect(page.locator(".judgment b")).to_have_text("江差追分事件")
        assert page.locator(".judgment a").last.get_attribute("href").endswith("52267.pdf#page=3")
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.reload()
        page.click("#clear")
        page.fill("#query", "＃１２０")
        assert page.locator("#list > details:visible").count() == 1
        page.click("#expand")
        expect(page.locator(".answer")).to_contain_text(page.evaluate("rows.get(120).q.answer"))
        page.click(".law summary")
        assert page.locator("blockquote mark").count() == 4
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        page.click(".edit summary")
        page.get_by_label("条文の強調部分 1").fill("原文にない文字列")
        page.click("form .primary")
        expect(page.locator("form [role=status]")).to_contain_text("見つかりません")
        page.goto(url + "#120")
        page.reload()
        expect(page.locator("#query")).to_have_value("#120")
        page.click(".edit summary")
        text = "当てはめを再確認。<b id='attack'>説明</b>"
        page.get_by_label("事例への当てはめ").fill(text)
        with page.expect_download() as event:
            page.click("form .primary")
        event.value.save_as(target)
        patch = json.loads(target.read_text())
        assert patch["changes"] == {"application":text} and patch["id"]==120
        assert set(patch) == {"format","id","revision","changes"}
        assert page.evaluate("localStorage.getItem('chizai') === null")
        page.reload()
        for change in ({"revision":"older"},{"changes":{"id":"121"}},{"changes":{"answer":"invalid"}}):
            bad = {"name":"bad.json","mimeType":"application/json",
                   "buffer":json.dumps({**patch,**change}).encode()}
            page.set_input_files("#file",bad)
            expect(page.locator("#status")).not_to_be_empty()
            assert page.locator("textarea.changed").count() == 0
        page.set_input_files("#file",target)
        expect(page.locator("#status")).to_contain_text("修正案を開きました")
        expect(page.locator("textarea.changed")).to_have_value(text)
        assert page.locator("#attack").count()==0
        page.get_by_label("論点名").fill("修正案の確認")
        with page.expect_download() as event:
            page.click("form .primary")
        event.value.save_as(target)
        assert json.loads(target.read_text())["changes"]=={"application":text,"topic":"修正案の確認"}
        assert not errors,errors
    before = (work/"index.html").read_bytes()
    cmd=[executable,"tools/lesson.py","apply",str(target)]
    run(cmd,cwd=work,check=True,capture_output=True)
    assert (work/"index.html").read_bytes()==before
    run(cmd+["--write"],cwd=work,check=True,capture_output=True)
    after = (work/"index.html").read_bytes()
    assert before!=after and b"<b id='attack'>" not in after
    saved = json.loads((work/"data/patent.json").read_text())
    assert next(q for q in saved if q["id"]==120)["application"]==text
    result=run(cmd+["--write"],cwd=work,capture_output=True,check=False)
    assert result.returncode and "更新されています" in result.stderr.decode()
    assert (work/"index.html").read_bytes()==after
    print("PASS review, changed fields only, file resume, apply once, stale and malformed rejection")


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        check(Path(temp))
