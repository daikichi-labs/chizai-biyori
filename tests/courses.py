"""Exercise course selection, backups and every path that can start a set."""

import json

from playwright.sync_api import expect, sync_playwright
from support import URL, launch, page_at_index


def saved(page):
    return page.evaluate("JSON.parse(localStorage.chizai)")


def switch_and_restore(page):
    page.click(".primary")
    page.click(".quiz-top .bookmark")
    page.click("[onclick='answer(2)']")
    page.click(".memo summary")
    page.fill(".memo textarea", "元の問題の記録")
    page.click(".logo")
    original = saved(page)
    cases = page.evaluate("items.filter(q=>q.subject<2&&q.level==='case').length")
    basics = page.evaluate("items.filter(q=>q.subject<2&&q.level==='basic').length")
    assert cases>=60 and basics>=24
    page.goto(URL + "#focus")
    expect(page.locator("#scopeInfo")).to_contain_text(f"全{cases}問")
    assert page.evaluate("selectedCourse()==='duo:case' && s.scope==='all:mix'")
    assert page.locator(".primary").bounding_box()["y"] < 540
    page.click(".picker summary")
    page.check("input[value='basic']")
    expect(page.locator("#scopeInfo")).to_contain_text(f"全{basics}問")
    page.click(".back")
    assert original == saved(page)
    page.goto(URL + "#focus")
    page.click("#preferences .primary")
    assert page.url == URL
    assert page.evaluate("s.scope==='duo:case' && s.run.ids.join()==='120,121,122'")
    assert saved(page)["paused"]["all:mix"] == original["run"]
    assert not page.locator(".case-reason").count()
    page.check(".confidence input")
    page.click(".quiz-top .bookmark")
    page.click("[onclick='answer(1)']")
    expect(page.locator(".case-reason b")).to_have_text(["条文のルール", "この事例では"])
    assert not page.locator("blockquote").is_visible()
    assert page.evaluate("document.querySelector('.retrieved').innerText.includes(retrieved)")
    page.click(".switch")
    assert page.locator("blockquote").is_visible()
    page.click(".primary")
    page.click("[onclick='answer(3)']")
    page.click(".logo")
    duo = saved(page)
    assert len(duo["h"]) == 3
    assert page.locator(".card").count() == 2
    assert "2問目の解説" in page.inner_text(".hero")
    assert "要復習の2問" in page.inner_text(".quick")
    page.reload()
    page.click(".other-sets summary")
    page.click(".other-sets button")
    assert saved(page)["run"] == original["run"]
    assert saved(page)["paused"]["duo:case"] == duo["run"]
    page.click(".memo summary")
    assert page.input_value("textarea") == "元の問題の記録"
    page.click(".logo")
    page.click(".course-link")
    page.check("[name='track'][value=duo]")
    page.check("[name=level][value=case]")
    assert "2問目の解説" in page.inner_text("#scopeInfo")
    page.click(".settings .secondary")
    assert saved(page) == duo
    page.click("nav button:last-child")
    assert f"2 / {cases}" in page.inner_text(".record")
    assert "全コース累計 3問" in page.inner_text(".growth")
    assert page.locator(".mastery .meter").count() == 2
    page.click("#transfer summary")
    with page.expect_download() as download:
        page.get_by_text("記録を保存（JSON）", exact=True).click()
    file = download.value.path()
    assert json.loads(file.read_text())["paused"] == duo["paused"]
    page.evaluate("localStorage.removeItem('chizai')")
    page.reload()
    assert page.locator(".card").count() == 6
    page.click("nav button:last-child")
    page.click("#transfer summary")
    page.once("dialog", lambda dialog: dialog.accept())
    page.set_input_files("#restoreFile", file)
    expect(page.locator("#restoreMessage")).to_have_text("記録を復元しました。")
    assert saved(page) == duo
    page.reload()
    page.click(".primary")
    assert saved(page) == duo
    assert page.locator(".choice[disabled]").count() == 3
    page.click(".primary")
    page.click("[onclick='answer(1)']")
    page.click(".primary")
    assert "3問中 2問正解" in page.inner_text(".praise")
    assert page.locator(".case-reason").count() == 3
    page.click(".result-note")
    assert page.inner_text("#dueCount") == "2"
    assert page.inner_text("#pinsCount") == "1"
    assert str(cases) in page.inner_text("[data-filter=all]")
    assert page.locator(".filters option").count() == 3
    page.click("[data-filter=pins]")
    page.click(".notebook-item summary")
    expect(page.locator(".note-body")).to_contain_text("この事例では")
    page.click(".note-body .practice")
    assert page.evaluate("s.run.ids[0]===120 && s.run.ids.every(id=>inCourse(byId.get(id)))")
    page.evaluate("()=>{ for(let i=0;i<3;i++){answer(1);next()} }")
    page.get_by_text("もう3問解く").click()
    assert page.evaluate("s.run.ids.every(id=>inCourse(byId.get(id)))")
    assert len(saved(page)["paused"]) == 1
    print("PASS share link, opt-in, scoped progress, paused sets, transfer, scoped notes and replay")


def check_paths(page):
    report = page.evaluate("""()=>{
      const assert=(ok,msg)=>{if(!ok)throw Error(s.scope+' '+msg)};
      let checked=0;
      const has=(q)=>inCourse(q);
      const verify=(cat=-1,first=null)=>{
        const r=s.run;
        assert(r?.ids.length===3 && new Set(r.ids).size===3, 'three distinct questions');
        assert(r.ids.every(id=>has(byId.get(id))), 'leaked '+r.ids);
        if(cat>=0)assert(r.ids.every(id=>byId.get(id).subject===cat),'subject');
        if(first!=null)assert(r.ids[0]===first,'target');
        s.run=null;
        checked++;
      };
      for(const key of Courses.keys){
        Object.assign(s,Records.empty());
        applyCourse(key,false);
        const allowed=items.filter(has);
        const outsider=items.filter(q=>!has(q));
        for(const q of outsider){
          s.h[q.id]=LearningCore.record(null,2,false,1);
          s.bookmarks.push(q.id);
        }
        const selected=allowed.at(-1);
        s.h[selected.id]=LearningCore.record(null,4,false,40);
        s.bookmarks.push(selected.id);
        home();
        assert(document.querySelectorAll('.grid .card').length===(key.startsWith('all')?6:2),'fields');
        for(let i=0;i<subjects.length;i++){
          if(!allowed.some(q=>q.subject===i))continue;
          start(i);
          verify(i);
        }
        for(const mode of ['mix','review','new']){
          start(-1,mode);
          assert(mode==='new'?s.run.ids.every(id=>!s.h[id]):s.run.ids[0]===selected.id,mode);
          verify();
        }
        notebook('due');
        for(const tab of ['due','pins']){
          filterNotes('tab',tab);
          assert(filteredNotes().length===1,'outside '+tab);
          practiceNotes();
          verify(-1,selected.id);
          notebook();
        }
        filterNotes('tab','all');
        assert(filteredNotes().length===allowed.length,'all questions');
        filterNotes('subject',selected.subject);
        notebookFilter.query='unique-scope-token';
        s.memos[selected.id]='unique-scope-token';
        assert(filteredNotes().length===1,'query');
        practiceNotes(selected.id);
        verify(selected.subject,selected.id);
        glossary();
        const names=[...document.querySelectorAll('.word summary b')].map(el=>el.textContent);
        const expected=new Set(allowed.flatMap(q=>Object.keys(q.terms).map(bareTerm)));
        assert(names.length===expected.size&&names.every(n=>expected.has(n)), 'words');
        const ids=[...document.querySelectorAll('.definition button')].map(el=>Number(el.getAttribute('onclick').match(/\\d+/)[0]));
        assert(ids.length>0&&ids.every(id=>has(byId.get(id))), 'outside word');
        practiceWord(ids[0]);
        verify(byId.get(ids[0]).subject,ids[0]);
        // When fewer than three unseen items remain in this course the app
        // must not look outside it to keep a "new" button visible.
        for(const q of allowed.slice(0,-2)) s.h[q.id]=LearningCore.record(null,1);
        home(1);
        assert(!document.querySelector('.record').textContent.includes('未挑戦から3問'),'new mode');
        assert(document.body.scrollWidth<=innerWidth,'layout');
      }
      return checked;
    }""")
    assert report == 97, report
    print("PASS all 9 scopes / quiz routes and supplement pools", report)


if __name__ == "__main__":
    with sync_playwright() as p, launch(p) as browser:
        errors = []
        page = page_at_index(browser, errors, 320)
        switch_and_restore(page)
        page.context.close()
        check_paths(page_at_index(browser, errors))
        assert not errors, errors
