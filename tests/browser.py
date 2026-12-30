"""Offline Chromium regression tests. Run python3 tests/browser.py from the repo."""

from playwright.sync_api import sync_playwright
from support import launch, page_at_index


def exercise(page):
    page.click(".guide-link")
    page.wait_for_selector(".guide")
    assert page.url.endswith("#guide")
    page.reload()
    assert page.locator(".steps li").count() == 4
    for width in [320, 390, 768]:
        page.set_viewport_size({"width":width,"height":780})
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
    page.click(".guide .primary")
    page.click("[onclick='answer(2)']")
    page.click(".logo")
    before = page.evaluate("localStorage.chizai")
    page.click(".guide-link")
    page.get_by_text("続きから再開する").click()
    assert page.locator(".choice:disabled").count() == 3
    assert page.evaluate("localStorage.chizai") == before
    page.click(".logo")
    print("PASS guide deep link, start and resume")
    for width in [320, 375, 430, 768, 1280]:
        page.set_viewport_size({"width": width, "height": 740})
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 320, "height": 680})
    # Sessions from the previous 12-question app have no run.mode.
    state = {
        "h": {"0": {"n": 1, "ok": 0, "t": 20, "due": 20, "streak": 0}},
        "run": {
            "ids": [0, 1, 2],
            "cat": -1,
            "orders": [[2, 1, 3], [1, 3, 2], [3, 1, 2]],
            "pos": 0,
            "answers": [2],
        },
        "showLaw": True,
        "counts": [0, 2, 0, 1],
    }
    page.evaluate("(state)=>localStorage.setItem('chizai', JSON.stringify(state))", state)
    page.reload()
    page.get_by_text("再開する").click()
    assert page.locator(".choice.bad").first.inner_text().endswith("公開から半年待って出願する")
    assert page.locator(".source blockquote").is_visible()
    assert page.evaluate("s.h[0].n === 1 && s.counts[1] === 2")
    page.click(".terms summary")
    assert page.locator("dt").first.inner_text() == "新規性"
    page.click(".switch")
    page.reload()
    page.click("main .primary")
    assert not page.locator("blockquote").is_visible()
    page.click(".primary")
    page.locator(".choice").first.click()
    page.click(".primary")
    page.locator(".choice").nth(1).click()
    page.click(".primary")
    assert "3問中 2問正解" in page.inner_text(".praise")
    page.click("nav button:last-child")
    assert "3 / " in page.inner_text(".record")
    page.locator(".route").first.click()
    assert page.evaluate("s.run.ids[0]===0 && s.run.mode==='review'")
    page.evaluate("()=>{for(let i=0;i<3;i++){answer(1);next()}}")
    assert "復習が実りましたね" in page.inner_text(".praise")
    page.click("nav button:last-child")
    page.get_by_text("未挑戦から3問").click()
    assert page.evaluate("s.run.ids.every(id=>!s.h[id])")
    print("PASS legacy resume / review / new mode / mobile layouts")
    page.evaluate("localStorage.removeItem('chizai')")
    page.reload()
    # Every question gets a correct answer once, including the original content.
    report = page.evaluate("""()=>{
      let tested=new Set(), rounds=0, highlights=0
      const expect=(ok,msg)=>{if(!ok)throw Error(msg)}
      for(let cat=0;cat<subjects.length;cat++){
        let group=items.filter(q=>q.subject===cat)
        for(let round=0;round<Math.ceil(group.length/3);round++){
          start(cat)
          expect(new Set(s.run.ids).size===3,'duplicate question')
          const ids=s.run.ids.slice()
          for(let i=0;i<3;i++){
            const id=ids[i],q=byId.get(id)
            expect(q.subject===cat,'subject '+id)
            expect(document.querySelector('.prompt').textContent===q.prompt,'prompt '+id)
            expect(document.querySelectorAll('.prompt strong').length===q.promptFocus.length,'focus '+id)
            expect(!document.querySelector('.note'),'answer leak')
            const options=[...document.querySelectorAll('.choice')]
            options[s.run.orders[i].indexOf(1)].click()
            answer(2)
            expect(s.h[id].streak===s.h[id].n && s.h[id].ok===s.h[id].n,'double count '+id)
            expect(document.querySelector('.choice.good').textContent.slice(1)===q.answer,'key '+id)
            if(!s.showLaw)document.querySelector('.switch input').click()
            const panel=document.querySelector('blockquote')
            const mark=panel.querySelector('.focus')
            expect(panel.textContent.startsWith(articles[cat][q.article]),'law '+id)
            expect(panel.querySelectorAll('.focus').length===q.lawFocus.length,'law focus '+id)
            expect(mark.getBoundingClientRect().top < panel.getBoundingClientRect().bottom,'focus below fold '+id)
            expect(mark.getBoundingClientRect().bottom > panel.getBoundingClientRect().top,'focus above fold '+id)
            const nav=document.querySelector('.law-nav')
            const length=q.lawFocus.length
            highlights+=length
            expect(!!nav===(length>1),'controls '+id)
            if(nav){
              const [previous,forward]=nav.querySelectorAll('button')
              const pageY=window.scrollY
              previous.click()
              for(let j=0;j<length;j++){
                const active=panel.querySelector('[aria-current]')
                expect(active?.textContent===q.lawFocus[j],'active text '+id+' '+j)
                expect(nav.querySelector('b').textContent==='強調 '+(j+1)+' / '+length,'counter')
                expect(nav.querySelector('.sr-only').textContent.trim()===active.textContent,'spoken text')
                expect(previous.getAttribute('aria-disabled')===String(j===0),'first')
                expect(forward.getAttribute('aria-disabled')===String(j===length-1),'last')
                const rect=active.getBoundingClientRect(), box=panel.getBoundingClientRect()
                expect(rect.top>=box.top-1&&rect.top<box.bottom,'outside '+id+' '+j)
                forward.click()
              }
              expect(Number(panel.dataset.position)===length-1,'last marker')
              for(let j=1;j<length;j++)previous.click()
              expect(panel.dataset.position==='0'&&window.scrollY===pageY,'panel moved '+id)
            }
            document.querySelector('.terms summary').click()
            expect(document.querySelectorAll('dt').length===Object.keys(q.terms).length,'glossary '+id)
            expect(document.body.scrollWidth<=innerWidth,'overflow '+id)
            tested.add(id)
            next()
          }
          rounds++
          expect(document.querySelectorAll('.review-item').length===3,'results')
          expect(document.querySelector('.praise').textContent.includes('3問中 3問正解'),'score')
          for(const row of document.querySelectorAll('.review-item')){
            row.open=true
            expect(row.querySelector('blockquote').clientHeight>0,'missing article')
            expect(row.querySelector('.terms'),'missing terms')
          }
          expect(document.body.scrollWidth<=innerWidth,'result overflow')
          home()
        }
      }
      expect(tested.size===items.length,'questions not tested')
      return [tested.size,rounds,highlights]
    }""")
    print("PASS all items, highlights, terms, scores. Questions / sets / statute matches", report)
    page.evaluate("localStorage.removeItem('chizai')")
    page.reload()
    page.evaluate("""()=>{
      for(let n=0;n<4;n++){
        start(-1)
        for(let i=0;i<3;i++){answer(i<n?1:3);next()}
        if(!document.querySelector('.praise').textContent.includes('3問中 '+n+'問正解'))throw Error('score')
      }
      s.h={}
      const now=Date.now()
      for(const id of [0,1,2])s.h[id]={n:1,ok:0,streak:0,due:now+id}
      if(selectQuestions(-1,'mix',now).join()!=='0,1,3')throw Error('mix')
      if(selectQuestions(-1,'review',now).join()!=='0,1,2')throw Error('review')
      if(selectQuestions(-1,'new',now).join()!=='3,52,53')throw Error('new subjects')
      if(new Set(studyOrder.slice(0,6).map(q=>q.subject)).size!==6)throw Error('subject mix')
      s.h={}
      for(const days of [1,3,7,14,14]){
        start(-1)
        const id=s.run.ids[0]
        answer(1)
        if((s.h[id].due-s.h[id].t)/86400000!==days)throw Error('interval')
        s.h[id].due=now-1000
        s.run=null
      }
    }""")
    print("PASS score messages / prioritization / intervals")


if __name__ == "__main__":
    with sync_playwright() as p, launch(p) as browser:
        errors = []
        exercise(page_at_index(browser, errors))
        assert not errors, errors
