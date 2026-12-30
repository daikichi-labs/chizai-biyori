'use strict';

function articleLabel(q) {
  const [number, ...rest] = q.article.split('_');
  return subjects[q.subject].name + ' 第' + number + '条' + rest.map((n) => 'の' + n).join('');
}

function highlight(text, phrases) {
  let offset = 0,
    html = '';
  for (const phrase of phrases) {
    const start = text.indexOf(phrase, offset);
    if (start < 0) continue;
    html += esc(text.slice(offset, start)) + `<strong class="focus">${esc(phrase)}</strong>`;
    offset = start + phrase.length;
  }
  return html + esc(text.slice(offset));
}
function lawSwitch() {
  return `<label class="switch"><input type="checkbox" role="switch" onchange="toggleLaw(this.checked,this)" ${s.showLaw ? 'checked' : ''}>条文の原文を表示</label>`;
}
function toggleLaw(on,control) {
  // The reading link is a preview. Its switches never change the learner's defaults.
  if (!control?.closest('.sample')) {
    s.showLaw = on;
    save();
  }
  main.querySelectorAll('.law-nav').forEach(el=>el.hidden=!on);
  main.querySelectorAll('.source blockquote').forEach((el) => {
    el.hidden = !on;
    if (on) revealLaw(el);
  });
}
function lawNavigation(q) {
  const count = q.lawFocus.length;
  if (count < 2) return '';
  return `<div class="law-nav" role="group" aria-label="${articleLabel(q)}の強調箇所" ${s.showLaw ? '' : 'hidden'}>
    <button type="button" onclick="moveLaw(this,-1)" aria-label="前へ（前の強調箇所）" aria-disabled="true">前へ</button>
    <span role="status" aria-atomic="true"><b>強調 1 / ${count}</b><span class="sr-only"></span></span>
    <button type="button" onclick="moveLaw(this,1)" aria-label="次へ（次の強調箇所）" aria-disabled="false">次へ</button>
  </div>`;
}
function moveLaw(button,delta) {
  const panel = button.closest('.source').querySelector('blockquote');
  revealLaw(panel,delta);
}
// Move only the inner law panel, keeping the question and the page in place.
function revealLaw(panel,delta=0) {
  if (!panel || !panel.clientHeight) return;
  const marks = panel.querySelectorAll('.focus');
  const i = Number(panel.dataset.position || 0) + delta;
  const mark = marks[i];
  if (!mark) return;
  if (marks.length > 1) {
    const controls = panel.previousElementSibling;
    const [back,forward] = controls.querySelectorAll('button');
    back.setAttribute('aria-disabled', String(i===0));
    forward.setAttribute('aria-disabled', String(i===marks.length-1));
    controls.querySelector('b').textContent = `強調 ${i+1} / ${marks.length}`;
    controls.querySelector('.sr-only').textContent = '　'+mark.textContent;
    panel.querySelector('[aria-current]')?.removeAttribute('aria-current');
    mark.setAttribute('aria-current','true');
    panel.dataset.position = i;
  }
  const top =
    mark.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
  const inset = Math.min(36, panel.clientHeight * .18);
  panel.scrollTop = top < inset * 1.7 ? 0 : Math.max(0,top - inset);
}
main.addEventListener(
  'toggle',
  (event) => {
    if (event.target.matches('.notebook-item[open]')) fillNote(event.target);
    if (event.target.matches('.review-item[open]'))
      revealLaw(event.target.querySelector('blockquote'));
  },
  true,
);
function source(q) {
  const subject = subjects[q.subject];
  const label = articleLabel(q);
  const original = articles[q.subject][q.article];
  return `<div class="source">${q.judgment ? '関連条文　' : ''}<a target="_blank" rel="noopener" href="https://laws.e-gov.go.jp/law/${subject.law}#Mp-At_${q.article}">${label}（e-Gov）↗</a>
  <div class="source-aux"><small class="retrieved">条文の取得日　${retrieved}</small>${questionRef(q)}</div><small class="copy-response" role="status"></small>
  ${lawNavigation(q)}
  <blockquote tabindex="0" aria-label="${label}の原文" ${s.showLaw ? '' : 'hidden'}>${highlight(original, q.lawFocus)}</blockquote></div>${judgmentSource(q)}`;
}
