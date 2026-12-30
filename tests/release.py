"""Upgrade an installed app on one origin, with an actual service worker.

Optionally pass the previous release's index.html for a local migration check.
All edits and quiz answers stay inside a disposable, loopback-only app.
"""

import argparse
import json
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copy, copytree
from subprocess import run
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from support import ROOT, launch


class StaticSite(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        # Local edits can share a one-second file timestamp. Serve fresh data
        # rather than relying on SimpleHTTPRequestHandler's timestamp validator.
        if "If-Modified-Since" in self.headers:
            del self.headers["If-Modified-Since"]
        super().do_GET()


def prepare(site, previous):
    for name in ("data", "tools", "vendor", "src"):
        copytree(ROOT/name,site/name)
    for name in ["build.py", "sw.js","manifest.webmanifest",*ROOT.glob("owl-*.png")]:
        copy(ROOT/name,site)
    copy(previous or ROOT/"index.html",site/"index.html")


def check(page, base, site, server, previous):
    page.set_default_timeout(11000)
    page.goto(base+"?release=initial")
    page.wait_for_function("navigator.serviceWorker.controller && document.querySelector('#status').textContent.includes('できました')")
    page.click("main .primary")
    page.click(".quiz-top .bookmark")
    page.click("[onclick='answer(3)']")
    page.click(".switch")
    page.click(".memo summary")
    page.fill(".memo textarea","更新前の学習記録")
    before = page.evaluate("localStorage.chizai")
    order = page.evaluate("s.run.orders")
    page.click(".logo")
    if previous:
        copy(ROOT/"index.html",site/"index.html")
        page.goto(base+"?release=current")
    page.click(".new-release")
    expect(page.locator(".latest")).to_be_visible()
    latest = json.loads((site/"data/updates.json").read_text(encoding="utf-8"))[0]
    assert page.evaluate("lastRead()")==latest["id"]
    assert page.evaluate("localStorage.chizai")==before
    # Publish a second revision only on the disposable server while the first
    # release remains on screen. It should not navigate by itself.
    title="ローカル更新テスト"
    run([sys.executable,"tools/notice.py","--title",title,"--change","確認用",
         "この変更はテスト用のコピーだけに反映されます。","q120",
         "--expect",str(latest["id"]),"--date",latest["date"],"--write"],
         cwd=site,check=True,capture_output=True)
    page.click(".update-check button")
    jump=page.locator(".update-check a")
    expect(jump).to_have_attribute("href",base+"?v="+str(latest["id"]+1)+"#updates")
    assert title not in page.inner_text(".latest")
    assert page.evaluate("localStorage.chizai")==before
    page.click(".logo")
    page.goto(base+"?release=new")
    expect(page.locator(".new-release")).to_contain_text(title)
    assert page.evaluate("lastRead()")==latest["id"]
    page.wait_for_function("""async title=>{
      const cached=await caches.match(new URL('./',location.href));
      return cached && (await cached.text()).includes(title);
    }""",arg=title)
    server.shutdown()
    server.server_close()
    page.goto(base+"?release=offline")
    expect(page.locator(".new-release")).to_contain_text(title)
    page.click(".new-release")
    expect(page.locator(".latest h2")).to_have_text(title)
    assert page.evaluate("lastRead()")==latest["id"]+1
    page.click(".latest a[href='#q120']")
    page.click(".sample-answer > summary")
    expect(page.locator(".sample .source blockquote")).to_be_visible()
    page.click(".sample .back")
    assert not page.locator(".new-release").count()
    assert page.evaluate("localStorage.chizai")==before
    page.click(".hero .primary")
    assert page.locator(".choice.bad").count()==1
    assert page.evaluate("s.run.orders")==order
    assert page.locator(".quiz-top .bookmark").get_attribute("aria-pressed")=="true"
    assert page.input_value(".memo textarea")=="更新前の学習記録"
    assert page.locator(".source blockquote").is_visible()
    assert page.evaluate("Number(s.run.answers[0])===3 && s.h[s.run.ids[0]].n===1")
    page.click(".primary")
    page.evaluate("()=>{answer(1);next();answer(1);next()}")
    expect(page.locator(".praise")).to_contain_text("3問中 2問正解")
    print("PASS installed release upgrade, new badge, reading offline, preserving choices, memo and score")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous",type=Path,help="Previous local index.html with the same service worker")
    previous=parser.parse_args().previous
    with TemporaryDirectory() as temp,sync_playwright() as stack,launch(stack) as browser:
        site=Path(temp)/"chizai-biyori"
        site.mkdir()
        prepare(site,previous)
        with ThreadingHTTPServer(("127.0.0.1",0),partial(StaticSite,directory=temp)) as server:
            Thread(target=server.serve_forever,daemon=True).start()
            errors=[]
            page=browser.new_page(viewport={"width":360,"height":800})
            page.on("pageerror", lambda e:errors.append(str(e)))
            try:
                check(page,f"http://127.0.0.1:{server.server_port}/chizai-biyori/",site,server,previous)
                assert not errors,errors
            finally:
                server.shutdown()
