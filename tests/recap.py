"""A local-only recap and a user-initiated, text-only summary."""

from playwright.sync_api import expect, sync_playwright
from support import URL, launch, page_at_index


def check(page):
    page.click("nav button:last-child")
    page.click(".recap-link")
    expect(page.locator(".recap")).to_be_visible()
    assert page.url == URL + "#report"
    assert page.locator(".share-report").count()==0
    assert page.locator(".week-chart li").count()==7
    expect(page.locator(".week-chart li").last).to_have_attribute("aria-current","date")
    assert page.evaluate("localStorage.getItem('chizai')") is None
    page.click(".recap-next .primary")
    page.check(".confidence input")
    page.click("[onclick='answer(1)']")
    page.click(".memo summary")
    page.fill(".memo textarea","共有しないメモ")
    page.goto(URL + "#report")
    expect(page.locator(".recap-next")).to_contain_text("1問目の解説")
    page.click(".recap-next .primary")
    assert page.locator(".choice.good").count()==1
    page.evaluate("()=>{next();answer(4);next();answer(1);next();}")
    page.goto(URL + "#judgments")
    page.click("form .primary")
    page.evaluate("()=>{answer(2);next();answer(1);next();answer(1);next();}")
    before = page.evaluate("localStorage.chizai")
    page.evaluate("""()=>{
        window.clip=[];
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
            writeText:async text=>{window.clip.push(text)}
        }});
    }""")
    requests=[]
    page.on("request",lambda req:requests.append((req.method,req.url,req.post_data)))
    page.click("nav button:last-child")
    page.click(".recap-link")
    expect(page.locator(".recap .totals b")).to_have_text(["1日","6問","4問"])
    expect(page.locator(".recap .confidence-counts")).to_contain_text("自信なし 1問　・　わからない 1問")
    expect(page.locator(".week-chart li").last.locator("b")).to_have_text("6")
    expect(page.locator(".recap tbody tr").last).to_contain_text("2 / 3")
    expect(page.locator(".recap-next")).to_contain_text("最高裁判例")
    expect(page.locator(".recap-next")).to_contain_text("1問あります")
    page.click(".share-report summary")
    preview = page.input_value(".share-report textarea")
    assert "6問中4問正解" in preview and "最高裁判例　3問中2問正解" in preview
    assert "共有しない" not in preview and "新規性" not in preview
    assert page.evaluate("!clip.length && !document.querySelector('.share-report a')")
    page.click(".share-report button")
    expect(page.locator(".share-report [role=status]")).to_contain_text("コピーしました")
    assert page.evaluate("clip")==[preview]
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')}}")
    page.click(".share-report button")
    expect(page.locator(".share-report [role=status]")).to_contain_text("メニュー")
    assert page.evaluate("""()=>{
      const el = document.querySelector('.share-report textarea');
      return el.readOnly && !el.selectionStart && el.selectionEnd===el.value.length;
    }""")
    assert page.evaluate("localStorage.chizai")==before
    # Some engines re-request the document icon on a fragment change.
    allowed = {("GET", URL + name, None) for name in ("owl-192.png","owl-180.png","manifest.webmanifest")}
    assert set(requests) <= allowed, requests
    for width in (320,390,768):
        page.set_viewport_size({"width":width,"height":760})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.click(".recap-next .primary")
    assert page.url == URL
    assert page.evaluate("s.run.mode==='review' && s.run.ids[0]===192 && s.run.ids.every(id=>byId.get(id).judgment)")
    assert page.evaluate("s.memos[0] === '共有しないメモ'")
    print("PASS weekly view, paused quiz, course-specific review, no data sent, copy preview and fallback")


if __name__ == "__main__":
    with sync_playwright() as stack, launch(stack) as browser:
        errors=[]
        check(page_at_index(browser,errors,320))
        assert not errors,errors
