"""Small shared fixtures for the browser tests. No network for the static page."""

import os
from pathlib import Path
from shutil import which

ROOT = Path(__file__).resolve().parents[1]
URL = "http://localhost/chizai-biyori/"


def launch(playwright):
    name = os.getenv("BIYORI_BROWSER", "chromium")
    if name not in {"chromium", "firefox", "webkit"}:
        raise ValueError("Unknown browser " + name)
    engine = getattr(playwright, name)
    executable = None
    if name == "chromium" and not os.getenv("GITHUB_ACTIONS"):
        executable = which(name)
    return engine.launch(executable_path=executable or engine.executable_path)


def page_at_index(browser, errors, width=360):
    context = browser.new_context(
        viewport={"width": width, "height": 780},
        timezone_id="Asia/Tokyo",
        service_workers="block",
    )
    context.set_default_timeout(7000)
    context.on("weberror", lambda err: errors.append(str(err.error)))
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    context.route("http://localhost/**", lambda r: r.fulfill(content_type="text/html", body=html))
    page = context.new_page()
    page.goto(URL)
    return page
