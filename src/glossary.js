'use strict';

// Older cards wrote readings in parentheses. Keep those cards unchanged.
function bareTerm(name) {
  return name.replace(/（[ぁ-ゖー]+）$/, '');
}
function makeGlossary() {
  const entries = new Map();
  for (const question of items) {
    for (const [label, meaning] of Object.entries(question.terms)) {
      const name = bareTerm(label);
      if (!entries.has(name)) {
        const kana = readings[name] || '';
        entries.set(name, { name, kana, examples: [] });
      }
      entries.get(name).examples.push({ question, meaning });
    }
  }
  const ja = new Intl.Collator('ja');
  return [...entries.values()].sort((a, b) => ja.compare(a.kana || a.name, b.kana || b.name));
}
const dictionary = makeGlossary();

function courseWords() {
  return dictionary.filter(({examples}) => examples.some(({question}) => inCourse(question)));
}
function glossaryLink() {
  return `<button class="glossary-link" onclick="glossary()">${icon(4)}
  <span>知財の用語帳<small>${courseWords().length}語をことばや読み方で検索</small></span>${icon(8)}</button>`;
}
function glossary() {
  frame(
    `<article class="notebook glossary">
    <div class="row notebook-title"><h1>知財の用語帳</h1>
      <button onclick="notebook()">${icon(11)}復習ノート</button></div>
    ${courseLink(true)}<p>関連する問題と、学習用に書いたやさしい説明を掲載しています。<a href="#sources">用語の出典</a></p>
    <div class="filters">
      <div class="search">${icon(12)}<input type="search" id="wordSearch" aria-label="用語・読み方" placeholder="例　しんぽせい、進歩性" oninput="renderWords()"></div>
      <select id="wordLaw" aria-label="用語の分野" onchange="renderWords()">
        <option value="-1">すべての分野</option>
        ${courseOptions()}
      </select>
    </div>
    <div class="kana" role="group" aria-label="五十音">
      ${['すべて', 'あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'].map((key, i) => `<button aria-pressed="${i === 0}" onclick="chooseKana(this)">${key}</button>`).join('')}
    </div>
    <small id="wordCount" role="status"></small><div id="words"></div>
    </article>`,
    2,
  );
  renderWords();
}
function chooseKana(button) {
  for (const b of document.querySelectorAll('.kana button'))
    b.setAttribute('aria-pressed', String(b === button));
  document.querySelector('#wordSearch').value = '';
  renderWords();
}
function renderWords() {
  const field = document.querySelector('#wordSearch');
  const query = normalizeText(field.value),
    subject = Number(document.querySelector('#wordLaw').value);
  const kana = [...document.querySelectorAll('.kana button')];
  if (query) kana.forEach((b, i) => b.setAttribute('aria-pressed', String(i === 0)));
  const group = kana.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  const initials = [
    null,
    /[ぁ-お]/,
    /[か-ご]/,
    /[さ-ぞ]/,
    /[た-ど]/,
    /[な-の]/,
    /[は-ぽ]/,
    /[ま-も]/,
    /[ゃ-よ]/,
    /[ら-ろ]/,
    /[ゎ-ん]/,
  ];
  const result = [];
  const enabled = new Set();
  for (const { name, kana: reading, examples } of dictionary) {
    const list = examples.filter(({ question: q }) => inCourse(q) && (subject === -1 || subject === q.subject));
    if (!list.length) continue;
    const index = initials.findIndex((regex) => regex?.test(reading[0]));
    enabled.add(index);
    if (group && group !== index) continue;
    if (query && !normalizeText(name).includes(query) && !normalizeText(reading).includes(query))
      continue;
    result.push(`<details class="word"><summary><b>${esc(name)}</b> <small>${esc(reading)}</small></summary>
      ${list
        .map(
          ({ question: q, meaning }) => `<div class="definition">
        <small>${articleLabel(q)}</small><p>${esc(meaning)}</p>
        <button onclick="practiceWord(${q.id})">${esc(q.topic)}から3問 ${icon(7)}</button>
      </div>`,
        )
        .join('')}</details>`);
  }
  kana.forEach((button, i) => (button.disabled = i > 0 && !enabled.has(i) && i !== group));
  document.querySelector('#wordCount').textContent = `${result.length}語`;
  document.querySelector('#words').innerHTML =
    result.join('') ||
    '<div class="empty"><p>用語が見つかりません。短いことばでも探せます。</p><button onclick="glossary()">絞り込みを解除</button></div>';
}
function practiceWord(id) {
  const cat = byId.get(id).subject,
    rows = coursePool(cat).filter((q) => q.id !== id);
  beginSet([id, ...LearningCore.select(rows, s.h, size - 1)], cat, 'mix');
}
