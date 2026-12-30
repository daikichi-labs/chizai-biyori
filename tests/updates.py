"""Release history, source disclosure, safe refresh and first-run deep links."""

from playwright.sync_api import expect, sync_playwright
from support import URL, launch, page_at_index


def course_release(page):
    # These feature links should keep working once a later bulletin is on top.
    note = page.locator('[data-release="3"]')
    note.evaluate("(el)=>{if(el.matches('details'))el.open=true}")
    return note


def test_bulletin(page):
    assert page.locator(".new-release").count() == 1
    assert page.evaluate("localStorage.getItem('chizai')") is None
    page.reload()
    expect(page.locator(".new-release")).to_be_visible()
    page.click(".primary")
    page.click("[onclick='answer(3)']")
    page.click(".logo")
    before = page.evaluate("localStorage.chizai")
    sibling = page.context.new_page()
    sibling.goto(URL)
    sibling.click(".new-release")
    expect(sibling.locator(".bulletin h1")).to_have_text("更新のお知らせ")
    assert sibling.url == URL + "#updates"
    expect(page.locator(".new-release")).to_have_count(0)
    assert not page.locator("#storageWarning").is_visible()
    assert sibling.evaluate("Number(localStorage.getItem(receiptKey)) === latest.id")
    assert page.evaluate("localStorage.chizai") == before
    sibling.close()
    page.reload()
    assert not page.locator(".new-release").count()
    page.click("a[href='#updates']")
    page.reload()
    assert page.locator(".latest h2").inner_text() == page.evaluate("latest.title")
    assert page.locator(".latest .change").count()==page.evaluate("latest.changes.length")
    page.locator(".bulletin details > summary").first.click()
    assert page.locator(".bulletin details[open] .change").first.is_visible()
    primary = course_release(page)
    assert "72問" in primary.inner_text()
    primary.locator("a[href='#sources']").click()
    expect(page.locator(".sources")).to_contain_text("生成AI")
    assert "専門家" in page.inner_text(".sources")
    assert page.evaluate("""()=>{
      const text=document.querySelector('.sources').textContent;
      return text.includes(retrieved)&&text.includes(dictionary.length+'語')
        &&text.includes(items.length+'問')&&document.querySelectorAll('.law-links a').length===6
        &&[...document.querySelectorAll('.law-links a')].every((a,i)=>
          a.href==='https://laws.e-gov.go.jp/law/'+subjects[i].law && a.rel.includes('noopener'));
    }""")
    page.reload()
    page.click(".sources .back")
    assert page.url == URL
    assert page.evaluate("localStorage.chizai") == before
    page.click(".primary")
    assert page.locator(".choice[disabled]").count() == 3
    assert page.evaluate("localStorage.chizai") == before
    page.click(".logo")
    # A future release shows a new badge. Cached older builds never roll a
    # newer read receipt backward, even when visiting an old #updates URL.
    page.evaluate("localStorage.setItem(receiptKey, String(latest.id-1))")
    page.reload()
    expect(page.locator(".new-release")).to_be_visible()
    page.click(".new-release")
    page.evaluate("localStorage.setItem(receiptKey,String(latest.id+1))")
    page.reload()
    assert page.evaluate("Number(localStorage.getItem(receiptKey))===latest.id+1")
    assert page.evaluate("localStorage.chizai") == before
    print("PASS unread, read, history, new releases, cross-tab reads, source links and quiz resume")


def test_judgments(page):
    page.goto(URL + "#updates")
    course_release(page).locator("a[href='#judgments']").click()
    expect(page.locator("#preferences")).to_be_visible()
    assert page.url == URL + "#judgments"
    assert page.evaluate("selectedCourse() === Courses.judgments && s.scope === Courses.initial")
    assert page.evaluate("localStorage.getItem('chizai')") is None
    page.click(".picker > summary")
    expect(page.locator(".levels")).to_be_hidden()
    page.check("[name=track][value=duo]")
    expect(page.locator(".levels")).to_be_visible()
    page.check("[name=track][value=judgments]")
    expect(page.locator(".levels")).to_be_hidden()
    page.click(".judgment-list > summary")
    assert page.evaluate("""()=>{
      const rows=items.filter(q=>q.judgment);
      const blocks=[...document.querySelectorAll('.judgment-list .judgment')];
      if(rows.length<12 || rows.length!==blocks.length)return false;
      for(const q of rows){
        const j=q.judgment;
        const block=blocks.find(b=>b.querySelector('b').textContent===j.title);
        const [detail,pdf]=block.querySelectorAll('a');
        if (![j.date,j.number,j.court,j.pages.join('〜')+'頁'].every(t=>block.innerText.includes(t))
           ||detail.href!=='https://www.courts.go.jp/hanrei/'+j.source+'/detail2/index.html'
           ||pdf.href!=='https://www.courts.go.jp/assets/hanrei/hanrei-pdf-'+j.source+'.pdf#page='+j.pages[0]
           ||![detail,pdf].every(a=>a.target==='_blank'&&a.rel.includes('noopener')))return false;
      }
      return document.body.scrollWidth<=innerWidth;
    }""")
    page.click("#preferences .primary")
    assert page.url == URL
    for k in (2,1,4):
        expect(page.locator(".difficulty")).to_have_text("最高裁判例")
        assert not page.locator(".judgment").count()
        page.evaluate("(k)=>answer(k)",k)
        expect(page.locator(".case-reason b")).to_have_text(["最高裁の考え方","この判決では"])
        assert page.evaluate("document.querySelector('.judgment b').textContent===byId.get(s.run.ids[s.run.pos]).judgment.title")
        assert page.locator(".judgment a").count() == 2
        assert page.locator(".source a").get_attribute("href").startswith("https://laws.e-gov.go.jp/")
        assert not page.locator("blockquote").is_visible()
        page.click("article .primary")
    assert page.locator(".result .judgment").count() == 3
    page.evaluate("notebook('all')")
    page.fill(".search input","江差追分")
    expect(page.locator(".notebook-item")).to_have_count(1)
    page.click(".notebook-item summary")
    expect(page.locator(".judgment")).to_contain_text("平成11(受)922")
    page.fill(".search input", "平成６（オ）１０８３")
    expect(page.locator(".notebook-item")).to_have_count(1)
    expect(page.locator(".notebook-item summary")).to_contain_text("ボールスプライン事件")
    page.goto(URL + "#sources")
    page.click(".judgment-go")
    expect(page.locator(".settings")).to_be_visible()
    assert page.url == URL + "#judgments"
    print("PASS judgment sources and PDF pages, dedicated course, results and case search")


def test_question_links(page):
    page.goto(URL + "?v=ignored#judgments")
    page.click("form .primary")
    page.click("[onclick='answer(2)']")
    page.click(".memo summary")
    page.fill(".memo textarea","この内容は共有しない")
    before = page.evaluate("localStorage.chizai")
    page.evaluate("""()=>{
      window.clip=[];
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async text=>{clip.push(text)}
      }});
    }""")
    page.click(".source-aux button")
    expect(page.locator(".copy-response")).to_contain_text("コピーしました")
    assert page.evaluate("clip")==[URL+"#q192"]
    page.goto(URL + "#updates")
    course_release(page).locator("a[href='#q120']").click()
    assert page.url == URL + "#q120"
    expect(page.locator(".sample > small")).to_contain_text("#120")
    assert page.locator(".sample li").count()==3
    page.click(".sample-answer > summary")
    expect(page.locator(".sample-answer > b")).to_contain_text("丙社への許諾にだけ必要")
    assert page.locator(".sample-answer .why dt").count()==2
    expect(page.locator(".law-nav")).to_be_hidden()
    page.click(".switch")
    page.locator(".law-nav button").last.click()
    expect(page.locator(".law-nav b")).to_have_text("強調 2 / 4")
    page.click(".switch")
    expect(page.locator(".law-nav")).to_be_hidden()
    assert page.locator(".sample .primary").count()==0
    assert page.evaluate("localStorage.chizai")==before
    page.goto(URL + "#q192")
    expect(page.locator(".sample > small")).to_contain_text("#192")
    page.click(".sample-answer > summary")
    expect(page.locator(".judgment")).to_contain_text("ボールスプライン事件")
    assert page.locator(".sample .primary").count()==1
    assert page.locator(".sample .memo").count()==0
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')}}")
    page.click(".source-aux button")
    expect(page.locator(".copy-response input")).to_have_value(URL+"#q192")
    assert page.evaluate("localStorage.chizai")==before
    page.goto(URL+"#q2147483647")
    expect(page.locator("h1")).to_have_text("問題が見つかりません")
    page.click(".logo")
    page.click(".primary")
    expect(page.locator(".memo textarea")).to_have_value("この内容は共有しない")
    assert page.evaluate("localStorage.chizai")==before
    page.evaluate("notebook('all')")
    page.fill(".search input","＃１９２")
    expect(page.locator(".notebook-item")).to_have_count(1)
    assert page.locator(".notebook-item").get_attribute("data-note")=="192"
    page.fill(".search input","#19")
    expect(page.locator(".notebook-item")).to_have_count(0)
    page.evaluate("()=>{s.run=null;save()}")
    page.goto(URL+"#q193")
    page.click(".sample .primary")
    assert page.evaluate("s.run.ids[0]===193&&s.run.ids.every(id=>byId.get(id).judgment)")
    print("PASS reading links, exact ID, copy privacy, fallback, no scoring or scope change")


def test_check(page):
    page.goto(URL + "#updates")
    expect(page.locator(".bulletin")).to_be_visible()
    current = page.evaluate("latest.id")
    button = page.locator(".update-check button")
    status = page.locator(".update-check [role=status]")
    responses = [[{"id": current}], [{"id": current + 1, "title": "<script>bad()"}], [{}]]
    requests = []

    def serve(route):
        requests.append((route.request.method, route.request.url, route.request.post_data))
        if responses:
            route.fulfill(json=responses.pop(0))
        else:
            route.abort()

    page.route("**/data/updates.json", serve)
    button.click()
    expect(status).to_contain_text("最新のお知らせ")
    button.click()
    link = status.locator("a")
    expect(link).to_have_attribute("href", URL + "?v=" + str(current + 1) + "#updates")
    assert not status.locator("script").count()
    assert "bad()" not in status.inner_text()
    assert page.url == URL + "#updates"
    for _ in range(2):
        button.click()
        expect(button).to_be_enabled()
        expect(status).to_contain_text("通信できるとき")
    assert requests == [("GET", URL + "data/updates.json", None)] * 4
    assert page.evaluate("localStorage.getItem('chizai')") is None
    print("PASS manual release check / newer, unavailable and malformed responses")


def test_layout(page):
    for route, selector in [
        ("course", ".settings"), ("q120", ".sample"), ("album", ".album"), ("judgments", ".judgment-list"), ("focus", ".settings .picker"), ("sources", ".sources"),
        ("updates", ".bulletin"), ("report", ".recap"), ("guide", ".guide"), ("", ".hero"),
    ]:
        page.goto(URL + "#" + route)
        page.wait_for_selector(selector)
        for width in (320, 360, 390, 768, 1200):
            page.set_viewport_size({"width":width, "height":780})
            assert page.evaluate("document.body.scrollWidth<=innerWidth"), (route,width)
    page.evaluate("""()=>{
      Storage.prototype.getItem = Storage.prototype.setItem = () => {throw Error('disabled')};
      memoryReceipt = 0;
      home();
    }""")
    page.click(".new-release")
    page.click(".back")
    assert not page.locator(".new-release").count()
    print("PASS deep links, 5 widths, disabled-storage receipt fallback")


if __name__ == "__main__":
    with sync_playwright() as p, launch(p) as browser:
        errors = []
        for check in (test_bulletin, test_check, test_layout, test_judgments, test_question_links):
            page = page_at_index(browser, errors)
            check(page)
            page.context.close()
        assert not errors, errors
