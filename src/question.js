'use strict';

// Only the stable question number travels in the link. Leave query parameters,
// notes, the learner's answer and any file:// path out of the clipboard.
function questionRef(q) {
  const id = '問題 #' + q.id;
  if (!location.protocol.startsWith('http')) return `<span>${id}</span>`;
  return `<button type="button" onclick="copyQuestion(this,${q.id})" aria-label="${id}のリンクをコピー">
    ${id}　リンクをコピー</button>`;
}
async function copyQuestion(button,id) {
  const url = new URL('./', location.href);
  url.hash = 'q'+id;
  const status = button.parentElement.nextElementSibling;
  try {
    await navigator.clipboard.writeText(url.href);
    status.textContent = '問題のリンクだけをコピーしました。';
  } catch {
    const input = document.createElement('input');
    input.readOnly = true;
    input.value = url.href;
    input.setAttribute('aria-label','問題のリンク');
    status.replaceChildren('枠内を選択してコピーしてください。',input);
    input.focus();
    input.select();
  }
}
function questionPage(id) {
  const q = byId.get(id);
  if (!q) return frame(`<article class="guide"><h1>問題が見つかりません</h1>
    <p>問題番号と、最新の教材を読み込んでいるかをご確認ください。</p>
    <a href="#updates">更新のお知らせ</a><button class="back" onclick="home()">学習ホームに戻る</button></article>`,3);
  // A link is a reading view, independent of the quiz and its ordering.
  const order = LearningCore.createRun([id]).orders[0];
  const opts = choices(q);
  frame(`<article class="guide sample">
    <small>問題 #${id}　${subjects[q.subject].name} ・ ${q.judgment ? '最高裁判例' : Courses.levels[q.level]}</small>
    <h1>${esc(q.topic)}</h1>
    <p class="sample-hint">読むだけなら学習記録は変わりません。</p>
    <p class="prompt">${highlight(q.prompt,q.promptFocus)}</p>
    <ol type="A">${order.map(k=>`<li>${esc(opts[k])}</li>`).join('')}</ol>
    <details class="sample-answer review-item">
      <summary>正解と解説を見る</summary>
      <b>正解　${'ABC'[order.indexOf(1)]}　${esc(q.answer)}</b>
      ${explanation(q)}
      <dl class="why">${order.filter(k=>k!==1).map(k=>`<dt>${'ABC'[order.indexOf(k)]}　${esc(opts[k])}</dt><dd>${esc(q.feedback[k-2])}</dd>`).join('')}</dl>
      ${terms(q)}${lawSwitch()}${source(q)}
    </details>
    ${inCourse(q) ? `<button class="primary" onclick="practiceWord(${id})">この問題から3問解く${icon(7)}</button>` :
      `<p>選択中のコースでは出題されません。<a href="#course">コース・難易度を変更する</a></p>`}
    <button class="back" onclick="home()">学習ホームに戻る</button>
  </article>`,3);
}
