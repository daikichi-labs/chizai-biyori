"""Exercise every distractor, then use the notebook and the recovery UI."""

import json

from playwright.sync_api import expect, sync_playwright
from support import URL, launch, page_at_index


def check_glossary(page):
    page.click(".glossary-link")
    count = page.locator(".word").count()
    assert count >= 185
    # Every term has one index entry and can be reached through its kana group.
    page.evaluate("""()=>{
        const all = Array.from(document.querySelectorAll('.word summary b'), el=>el.textContent);
        const grouped = [];
        const buttons = Array.from(document.querySelectorAll('.kana button'));
        for (const button of buttons.slice(1)) {
          if (button.disabled) continue;
          button.click();
          const rows = Array.from(document.querySelectorAll('.word'));
          for (const el of rows) {
            grouped.push(el.querySelector('b').textContent);
            if(!el.querySelector('.definition button')) throw Error('missing question');
          }
        }
        if(new Set(all).size!==all.length || grouped.sort().join()!==all.sort().join()) throw Error('index');
        buttons[0].click();
    }""")
    for query in ["えきむ", "エキム", "ｴｷﾑ", "役務"]:
        page.fill("#wordSearch", query)
        expect(page.locator(".word summary b")).to_have_text("役務")
    page.fill("#wordSearch", "通常実施権")
    page.click(".word summary")
    assert "特許法" in page.inner_text(".word") and "意匠法" in page.inner_text(".word")
    page.select_option("#wordLaw", label="意匠法")
    page.click(".word summary")
    assert "特許法" not in page.inner_text(".word")
    assert page.evaluate("!s.run && !Object.keys(s.h).length")
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.locator(".definition button").first.click()
    assert page.evaluate("s.run.ids.every(id=>byId.get(id).subject===3) && s.run.ids.length===3")
    page.click("nav [onclick='notebook()']")
    page.get_by_role("searchbox").fill("エキム")
    assert "音の商標" in page.inner_text("#notebookList")
    print("PASS glossary, kana, subject filtering, practice and notebook search", count)


def check_feedback(page):
    totals = page.evaluate("""()=>{
      let tested=0, compared=0
      for(const q of items){
        const ids=[q.id,...items.filter(x=>x.id!==q.id).slice(0,2).map(x=>x.id)]
        for(const k of [2,3,4]){
          s.run={...LearningCore.createRun(ids),cat:-1,mode:'mix'}
          s.run.orders[0]=k===2?[3,1,2]:[3,2,1]
          quiz()
          if(document.querySelector('.why, .note'))throw Error('answer leaked '+q.id)
          if(k===4) document.querySelector('.confidence button').click()
          else document.querySelectorAll('.choice')[s.run.orders[0].indexOf(k)].click()
          const why=document.querySelector('.note .why')
          if(k===4){
            if(why || s.h[q.id].last!=='unknown')throw Error('unknown '+q.id)
          }else{
            if(!why?.textContent.endsWith(q.feedback[k-2]))throw Error('reason '+q.id+' '+k)
            if(document.querySelector('.bad').textContent.slice(1)!==q.distractors[k-2])throw Error('selected '+q.id)
            if(s.h[q.id].choice!==k)throw Error('choice '+q.id)
            compared++
          }
          if(document.body.scrollWidth>innerWidth)throw Error('overflow '+q.id)
          tested++
        }
      }
      return [items.length,compared,tested]
    }""")
    assert totals == [totals[0], totals[0] * 2, totals[0] * 3], totals
    print("PASS questions / distractor feedback / total incl. unknown", totals)


def check_notes(page):
    page.click("nav [onclick='notebook()']")
    assert page.locator(".notebook-item").count() == 15
    page.click("#moreNotes button")
    assert page.locator(".notebook-item").count() == 30
    # Japanese full-width digits and space-separated search.
    search = page.get_by_role("searchbox")
    search.fill("特許法　第３０条")
    assert page.locator(".notebook-item").count() == 1
    assert "新規性喪失の例外" in page.inner_text("#notebookList")
    page.click(".notebook-item > summary")
    page.click(".notebook-item .terms summary")
    assert page.locator(".notebook-item dt").count() == 2
    page.click(".switch input")
    assert page.locator("blockquote .focus").first.is_visible()
    page.click(".note-row .bookmark")
    page.click(".memo summary")
    text = '発表の前に出願 & <記録>\n</textarea><b id="unescaped">テスト</b>'
    page.fill(".memo textarea", text)
    assert page.evaluate("s.memos[0]") == text
    page.reload()
    page.click("nav [onclick='notebook()']")
    assert page.locator("[data-filter=pins]").get_attribute("aria-pressed") == "true"
    assert page.locator(".notebook-item").count() == 1
    search.fill("出願 & <記録>")
    page.click(".notebook-item > summary")
    page.click(".memo summary")
    assert page.input_value(".memo textarea") == text
    assert not page.locator("#unescaped").count()
    assert page.evaluate("!s.run && !Object.keys(s.h).length && !Object.keys(s.days).length")
    page.click(".note-row .bookmark")
    assert page.locator(".empty").is_visible()
    page.click(".empty button")
    page.select_option("select[aria-label=分野]", label="不正競争防止法")
    # The 18 unfair-competition questions span two pages after the case release.
    count = page.evaluate("items.filter(q=>q.subject===5).length")
    assert count >= 18 and page.locator(".notebook-item").count() == 15
    while page.locator("#moreNotes button").count():
        page.click("#moreNotes button")
    assert page.locator(".notebook-item").count() == count
    assert page.evaluate("""[...document.querySelectorAll('[data-note]')].every(
        row => byId.get(Number(row.dataset.note)).subject === 5)""")
    search.fill("営業秘密の三要件")
    expect(page.locator(".notebook-item")).to_have_count(1)
    page.click(".notebook-item > summary")
    page.click(".note-body .practice")
    assert page.evaluate("s.run.ids[0]===53 && s.run.ids.every(id=>byId.get(id).subject===5)")
    assert page.evaluate("new Set(s.run.ids).size===3 && s.run.mode==='notes'")
    page.click(".quiz-top .bookmark")
    page.click("[onclick='answer(3)']")
    reason = page.evaluate("byId.get(53).feedback[1]")
    assert reason in page.inner_text(".note .why")
    page.click(".primary")
    page.check(".confidence input")
    page.click("[onclick='answer(1)']")
    page.click(".primary")
    page.click(".confidence button")
    page.click(".primary")
    assert page.locator(".review-item").count() == 3
    page.locator(".review-item > summary").first.click()
    assert reason in page.inner_text(".result .why")
    page.click(".result-note")
    assert page.inner_text("#dueCount") == "3"
    assert page.locator(".notebook-item").count() == 3
    for status in ["自信なし", "わからない", "前回の誤答"]:
        assert status in page.inner_text("#notebookList")
    page.click("[data-note='53'] > summary")
    assert reason in page.inner_text(".note-body .why")
    assert page.evaluate("LearningCore.stats(items,s.h).attempts===3")
    for w in (320, 390, 768, 1280):
        page.set_viewport_size({"width": w, "height": 740})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.click(".list-head .practice")
    assert page.evaluate("s.run.ids.every(id=>s.h[id])")
    page.click("[onclick='answer(1)']")
    page.reload()
    page.click("main .primary")
    assert page.locator(".choice[disabled]").count() == 3
    assert page.evaluate("LearningCore.stats(items,s.h).attempts===4")
    page.click("nav [onclick='notebook()']")
    assert page.inner_text("#dueCount") == "2"
    page.click("[data-filter=pins]")
    assert page.locator("[data-note='53']").count() == 1
    page.once("dialog", lambda dialog: dialog.dismiss())
    page.click(".list-head .practice")
    assert page.locator(".notebook").is_visible()
    assert page.evaluate("s.run.answers[0]===1 && s.run.pos===0")
    print("PASS search, notes, escaping, read-only mode, bookmarks, practice, feedback, resume")


def check_backup(page):
    page.click("nav button:last-child")
    page.click("#transfer summary")
    with page.expect_download() as download:
        page.get_by_text("記録を保存（JSON）", exact=True).click()
    path = download.value.path()
    exported = json.loads(path.read_text(encoding="utf-8"))
    assert exported["format"] == "chizai-biyori/1"
    assert exported["bookmarks"] == [53] and exported["memos"]["0"]
    assert exported["run"]["pos"] == 0 and exported["run"]["answers"] == [1]
    assert len(exported["h"]) == 3 and exported["days"]
    page.evaluate("localStorage.removeItem('chizai')")
    page.reload()
    page.click("nav button:last-child")
    page.click("#transfer summary")
    upload = page.locator("#restoreFile")
    for bad in ["{", "null", json.dumps({**exported, "bookmarks": [99999]})]:
        page.evaluate("document.querySelector('#restoreMessage').textContent=''")
        upload.set_input_files(
            {"name": "test.json", "mimeType": "application/json", "buffer": bad.encode()}
        )
        expect(page.locator("#restoreMessage")).to_contain_text("復元できません")
        assert page.evaluate("localStorage.getItem('chizai')===null")
    page.once("dialog", lambda d: d.dismiss())
    upload.set_input_files(path)
    expect(page.locator("#restoreMessage")).to_contain_text("取り消しました")
    assert page.evaluate("localStorage.getItem('chizai')===null")
    page.once("dialog", lambda d: d.accept())
    upload.set_input_files(path)
    expect(page.locator("#restoreMessage")).to_contain_text("復元しました")
    assert page.evaluate("JSON.parse(localStorage.getItem('chizai'))") == {
        key: value for key, value in exported.items() if key not in ["format", "savedAt"]
    }
    page.reload()
    page.click("main .primary")
    assert page.locator(".choice[disabled]").count() == 3
    assert page.locator(".switch input").is_checked()
    other = page.context.new_page()
    other.goto(URL)
    other.click("main .primary")
    page.click(".primary")
    expect(other.locator("#storageWarning")).to_be_visible()
    other.click(".quiz-top .bookmark")
    assert page.evaluate("JSON.parse(localStorage.getItem('chizai')).run.pos===1")
    assert page.evaluate("JSON.parse(localStorage.getItem('chizai')).bookmarks.join()==='53'")
    other.close()
    page.evaluate("localStorage.setItem('chizai','invalid-json')")
    page.reload()
    expect(page.locator("#storageWarning")).to_be_visible()
    page.click(".primary")
    page.click(".choice >> nth=0")
    assert page.evaluate("localStorage.getItem('chizai')==='invalid-json'")
    print("PASS backup, cancel, corrupt files, restore, cross-tab and damaged storage protection")


if __name__ == "__main__":
    with sync_playwright() as p, launch(p) as browser:
        errors = []
        page = page_at_index(browser, errors, 320)
        check_glossary(page)
        page.context.close()
        page = page_at_index(browser, errors, 320)
        check_feedback(page)
        page.context.close()
        page = page_at_index(browser, errors)
        check_notes(page)
        check_backup(page)
        assert not errors, errors
