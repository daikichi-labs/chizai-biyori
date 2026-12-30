"""Run against a loopback-only copy at the GitHub Pages path."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copy
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright
from support import launch

ROOT = Path(__file__).resolve().parents[1]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(base, browser, server):
    context = browser.new_context(viewport={"width": 360, "height": 800}, timezone_id="Asia/Tokyo")
    page = context.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(base + "?v=first")
    page.wait_for_function(
        "navigator.serviceWorker.controller && document.querySelector('#status').textContent.includes('できました')"
    )
    assert "ホーム画面に追加" in page.inner_text(".install")
    for setup in [
        "Object.defineProperty(navigator,'standalone',{value:true})",
        """const original = window.matchMedia.bind(window);
        window.matchMedia = query => query.includes('display-mode: standalone')
          ? {matches:true} : original(query)""",
    ]:
        app = context.new_page()
        app.add_init_script(setup)
        app.goto(base)
        for selector in ["nav button:last-child", "nav .logo"]:
            app.click(selector)
            assert not app.locator(".install").count()
            assert not app.locator("#installButton").count()
            assert not app.locator("#status").count()
        app.close()
    page.click(".install summary")
    assert not page.locator("#installButton[hidden]").is_visible()
    page.click(".primary")
    page.check(".confidence input")
    # Stop the origin on all engines. WebKit's emulated offline mode can reject
    # navigation before a service worker sees it, even with a warm cache.
    server.shutdown()
    server.server_close()
    if browser.browser_type.name == "chromium":
        context.set_offline(True)
    page.reload()
    page.goto(base + "#updates")
    page.wait_for_selector(".bulletin")
    assert page.locator(".bulletin .change").count() >= 3
    page.click(".update-check button")
    page.wait_for_function("document.querySelector('.update-check span').textContent.includes('通信')")
    page.goto(base + "#album")
    page.wait_for_selector(".album")
    assert page.locator(".owl-shelf button:not([disabled])").count() == 1
    assert page.locator(".owl-shelf button[disabled]").count() == 6
    assert not page.locator(".owl-shelf button[disabled] .portrait").count()
    page.goto(base + "#sources")
    assert "生成AI" in page.inner_text(".sources")
    page.goto(base + "#focus")
    page.click(".primary")
    assert page.evaluate("s.scope==='duo:case' && s.paused['all:mix'].unsure")
    page.click("[onclick='answer(2)']")
    assert page.locator(".case-reason").is_visible()
    page.click(".switch")
    assert page.locator("blockquote .focus").first.is_visible()
    page.reload()
    page.click(".other-sets summary")
    page.click(".other-sets button")
    assert page.is_checked(".confidence input")
    # Leave the old date and growth boundary fixtures independent of the case.
    page.evaluate("""()=>{
        delete s.h[120]; s.days={}; s.paused={}; s.showLaw=false; save();
    }""")
    page.click('[onclick="answer(1)"]')
    assert page.evaluate("s.h[0].ok===1 && !s.h[0].streak && !s.h[0].learned")
    page.click(".primary")
    page.click(".confidence button")
    page.goto(base + "index.html")
    page.click(".primary")
    assert "確認しましょう" in page.inner_text(".note")
    assert page.evaluate('s.h[1].n===1 && s.h[1].last==="unknown"')
    page.click(".primary")
    page.click('[onclick="answer(1)"]')
    page.click(".primary")
    assert "成長しました" in page.inner_text(".praise")
    assert "要復習" in page.inner_text(".result")
    page.click("nav button:last-child")
    page.click(".album-link")
    page.wait_for_selector(".owl-shelf button[aria-pressed=true]")
    assert page.locator(".owl-shelf button:not([disabled])").count()==2
    assert "若葉" in page.inner_text(".album figcaption")
    before=page.evaluate("localStorage.chizai")
    page.click(".owl-shelf button:first-child")
    assert "芽ぶき" in page.inner_text(".album figcaption")
    assert page.evaluate("localStorage.chizai")==before
    page.click(".album .back")
    page.click(".dates button")
    assert "3問中2問正解" in page.inner_text("#dayInfo")
    assert "自信なし 1問" in page.inner_text("#dayInfo")
    assert "わからない 1問" in page.inner_text("#dayInfo")
    page.click('[aria-label="前の月"]')
    assert not page.locator(".dates button").count()
    page.click('[aria-label="次の月"]')
    assert page.locator(".dates button").count() == 1
    for width in [320, 375, 430, 820, 1280]:
        page.set_viewport_size({"width": width, "height": 810})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.goto(base)
    page.click("nav button:last-child")
    assert page.locator(".dates button").count() == 1
    assert page.evaluate("""()=>{
      const first=new Date('2026-12-31T14:59:00Z').getTime()
      const respond=(t,k=1,unsure=false)=>{
       Date.now=()=>first+t
       s.run={pos:0,cat:0,answers:[],ids:[0,4,8],orders:[[1,2,3],[1,2,3],[1,2,3]],unsure}
       answer(k)
       return s.h[0].learned
      }
      s.h={};s.days={}
      if(respond(0)||respond(120000)||respond(DAY-1)||!respond(DAY))return false
      if(s.days['2026-12-31'].n!==1||s.days['2027-01-01'].n!==3)return false
      if(respond(DAY+100,1,true)||respond(2*DAY)||!respond(3*DAY)||respond(4*DAY,4))return false
      const looks = new Set();
      for(const [i,[count]] of stages.entries()){
       s.h[0].n=count
       if(grown().idx!==i||!mascot(true).includes('<svg'))return false
       looks.add(mascot(true));
       owlAlbum();
       if(document.querySelectorAll('.owl-shelf button:enabled').length!==i+1)return false;
       if(!document.querySelector('figcaption').textContent.includes(stages[i][1]))return false;
       const before=document.querySelector('figure').innerHTML;
       chooseOwl(i+1);
       if(document.querySelector('figure').innerHTML!==before)return false;
      }
      return looks.size===stages.length
    }""")
    assert not errors, errors
    print("PASS offline, session, confidence, day/month/year rollovers, retention, owl, 5 widths")
    context.close()


if __name__ == "__main__":
    with TemporaryDirectory() as d, sync_playwright() as p:
        path = Path(d) / "chizai-biyori"
        path.mkdir()
        for name in ["index.html", "sw.js", "manifest.webmanifest", *ROOT.glob("owl-*.png")]:
            copy(ROOT / name, path)
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=d)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = launch(p)
            check(f"http://127.0.0.1:{server.server_port}/chizai-biyori/", browser, server)
            browser.close()
