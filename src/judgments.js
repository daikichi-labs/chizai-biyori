'use strict';

// Used by the quiz, the notebook and the standalone review tool. Only an
// integer from a checked record is interpolated into these two court URLs.
function judgmentSource(q) {
  const j = q.judgment;
  if (!j) return '';
  const court = 'https://www.courts.go.jp/';
  const detail = court + 'hanrei/' + j.source + '/detail2/index.html';
  const pdf = court + 'assets/hanrei/hanrei-pdf-' + j.source + '.pdf#page=' + j.pages[0];
  return `<div class="judgment">
    <small>判決の出典</small><b>${esc(j.title)}</b>
    <small>${esc(j.court)}　${esc(j.date)}判決<br>${esc(j.number)}</small>
    <div><a target="_blank" rel="noopener noreferrer" href="${detail}">裁判例の詳細 ↗</a>
    <a target="_blank" rel="noopener noreferrer" href="${pdf}">判決全文 PDF（${j.pages.join('〜')}頁）↗</a></div>
  </div>`;
}
function judgmentTerms(q) {
  const j = q.judgment;
  return j ? ['最高裁判例', '判決', j.title, j.number, j.court, j.date].join(' ') : '';
}
