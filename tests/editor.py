"""Test an offline editor round trip on a temporary copy of the project."""

import json
from pathlib import Path
from shutil import copy, copytree
from subprocess import run
from sys import executable
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from support import launch

ROOT = Path(__file__).resolve().parent.parent


def test(work):
    copy(ROOT / "build.py", work)
    for name in ["src", "data", "vendor"]:
        copytree(ROOT / name, work / name)
    command = [executable, "build.py"]
    run(command + ["--editor"], cwd=work, check=True)
    errors = []
    files = []
    with sync_playwright() as p:
        browser = launch(p)
        page = browser.new_page(viewport={"width": 360, "height": 800})
        page.set_default_timeout(3500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route(
            "http://localhost/**",
            lambda route: route.fulfill(
                content_type="text/html", body=(work / "editor.html").read_text(encoding="utf-8")
            ),
        )
        for name in ["patent", "copyright", "trademark", "design", "utility", "competition"]:
            page.goto("http://localhost/")
            page.select_option("[name=subject]", name)
            page.click("#example")
            assert page.locator("[name=prompt]").input_value()
            assert page.evaluate("document.body.scrollWidth<=innerWidth")
            page.click("button[type=submit]")
            assert "既に収録" in page.inner_text("#msg")
            field = page.locator("[name=prompt]")
            field.fill(field.input_value() + "（検証用）")
            why1 = page.locator("[name=why1]").input_value()
            why2 = page.locator("[name=why2]").input_value()
            page.fill("[name=why2]", why1)
            page.click("button[type=submit]")
            assert "それぞれの選択肢" in page.inner_text("#msg")
            page.fill("[name=why2]", why2)
            if name == "patent":
                page.select_option("[name=level]", "case")
                assert page.locator("[name=application]").is_visible()
                page.fill("[name=application]", "検証用の事例への当てはめです。")
            else:
                assert not page.locator("[name=application]").is_visible()
            with page.expect_download() as download:
                page.click("button[type=submit]")
            path = work / download.value.suggested_filename
            download.value.save_as(path)
            files.append(path)
            draft = json.loads(path.read_text(encoding="utf-8"))
            assert draft["subject"] == name and draft["feedback"] == [why1, why2]
            assert ("application" in draft) == (draft["level"] == "case") == (name == "patent")
        browser.close()
    assert not errors, errors
    run(command + ["--add", *files], cwd=work, check=True)
    run(command + ["--check"], cwd=work, check=True)
    before = (work / "index.html").read_bytes()
    result = run(command + ["--add", files[0]], cwd=work, capture_output=True, check=False)
    assert result.returncode != 0 and "重複" in result.stderr.decode()
    assert before == (work / "index.html").read_bytes()
    print("PASS editor export, validation, batch import, duplicate rejection")


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        test(Path(temp))
