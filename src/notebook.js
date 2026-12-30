'use strict';

// Read-only review never calls grade(). Bookmarks and memos are independent of mastery.
function feedback(q, choice) {
  const reason = q.feedback?.[choice - 2];
  if (!reason) return '';
  return `<div class="why"><b>選んだ答えのどこが違う？</b>${esc(reason)}</div>`;
}
function bookmarkButton(id, withLabel = false) {
  const on = s.bookmarks.includes(id);
  const title = on ? 'しおりを外す' : 'しおりを付ける';
  return `<button class="bookmark${withLabel ? ' wide' : ''}" data-pin="${id}" aria-label="${title}" title="${title}" aria-pressed="${on}" onclick="toggleBookmark(${id},this)">${icon(11)}${withLabel ? title : ''}</button>`;
}
function toggleBookmark(id, button) {
  const wasMarked = s.bookmarks.includes(id);
  s.bookmarks = wasMarked ? s.bookmarks.filter((k) => k !== id) : [id, ...s.bookmarks];
  save();
  const focus = button === document.activeElement;
  if (document.querySelector('.notebook') && notebookFilter.tab === 'pins' && wasMarked) {
    renderNotebook();
    document.querySelector('.tabs [aria-pressed=true]').focus({ preventScroll: true });
    return;
  }
  button.outerHTML = bookmarkButton(id, button.classList.contains('wide'));
  const count = document.querySelector('#pinsCount');
  if (count) count.textContent = coursePins().length;
  if (focus) main.querySelector('[data-pin="' + id + '"]')?.focus({ preventScroll: true });
}
function memoField(id) {
  return `<details class="memo"><summary>${s.memos[id] ? '自分のメモを見る' : 'メモを書く'}</summary>
    <textarea aria-label="自分のメモ" placeholder="気づいたことを一言" maxlength="500" oninput="storeMemo(${id},this)">${esc(s.memos[id] || '')}</textarea>
    <small>500文字まで。この端末に自動保存します。</small></details>`;
}
function storeMemo(id, field) {
  if (field.value.trim()) s.memos[id] = field.value;
  else delete s.memos[id];
  field.previousElementSibling.textContent = s.memos[id] ? '自分のメモを見る' : 'メモを書く';
  const badge = document.getElementById('hasMemo' + id);
  if (badge) badge.hidden = !s.memos[id];
  const ok = save();
  field.nextElementSibling.textContent = ok ? 'この端末に保存しました。' : warning;
}
function answerSummary(q, choice, withBookmark = true) {
  const previous =
    choice && choice !== 1
      ? `<p class="previous">あなたの回答 ・ ${esc(choices(q)[choice])}</p>`
      : '';
  return `<div class="summary-answer">${previous}<b>正解 ・ ${esc(q.answer)}</b>
    ${explanation(q)}${feedback(q, choice)}${terms(q)}${source(q)}
    ${memoField(q.id)}${withBookmark ? bookmarkButton(q.id, true) : ''}</div>`;
}

const pageSize = 15;
let notebookFilter = { tab: 'all', subject: -1, query: '', count: pageSize };
function notebook(tab) {
  const due = coursePool().some((q) => needsReview(s.h[q.id]));
  notebookFilter = {
    tab: tab || (due ? 'due' : coursePins().length ? 'pins' : 'all'),
    subject: -1,
    query: '',
    count: pageSize,
  };
  frame(
    `<article class="notebook">
    <div class="row notebook-title"><h1>復習ノート</h1><button onclick="glossary()">${icon(4)}用語帳</button></div>
    ${courseLink(true)}<p>間違えた問題や迷った問題は自動で「要復習」に。<br>読むだけなら、学習記録は変わりません。</p>
    <div class="tabs" role="group" aria-label="ノートの絞り込み">
      <button data-filter="due" onclick="filterNotes('tab','due')">要復習 <b id="dueCount"></b></button>
      <button data-filter="pins" onclick="filterNotes('tab','pins')">しおり <b id="pinsCount"></b></button>
      <button data-filter="all" onclick="filterNotes('tab','all')">すべて <b>${coursePool().length}</b></button>
    </div>
    <div class="filters"><div class="search">${icon(12)}<input type="search" aria-label="論点や用語を検索" placeholder="論点・条文・判例・メモ・#番号" oninput="filterNotes('query',this.value)"></div>
    <select aria-label="分野" onchange="filterNotes('subject',Number(this.value))">
    <option value="-1">すべての分野</option>${courseOptions()}</select></div>
    <div id="notebookHead"></div>
    <div id="notebookList"></div>
    <div id="moreNotes"></div>
  </article>`,
    2,
  );
  renderNotebook();
}

function filterNotes(key, value) {
  notebookFilter[key] = value;
  notebookFilter.count = pageSize;
  renderNotebook();
}

const normalizeText = (t) =>
  t
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
const indexText = new Map(
  items.map((q) => [
    q.id,
    normalizeText(
      [
        q.topic,
        Courses.levels[q.level],
        judgmentTerms(q),
        q.application || '',
        articleLabel(q),
        q.article,
        q.prompt,
        q.answer,
        q.explanation,
        ...Object.keys(q.terms),
        ...Object.values(q.terms),
        ...Object.keys(q.terms).map((t) => readings[bareTerm(t)] || ''),
      ].join(' '),
    ),
  ]),
);
function filteredNotes(now = Date.now()) {
  const { tab, subject, query } = notebookFilter;
  const terms = query.trim().split(/\s+/).map(normalizeText);
  const pool = tab === 'pins' ? coursePins().map((id) => byId.get(id)) : items.filter(inCourse);
  const result = pool.filter(
    (q) =>
      (subject === -1 || q.subject === subject) &&
      (tab !== 'due' || needsReview(s.h[q.id], now)) &&
      terms.every(
        (t) => /^#\d+$/.test(t) ? t === '#' + q.id :
            indexText.get(q.id).includes(t) || normalizeText(s.memos[q.id] || '').includes(t),
      ),
  );
  if (tab === 'due') result.sort((a, b) => s.h[b.id].t - s.h[a.id].t);
  return result;
}
function noteStatus(h, now) {
  if (!h) return '未挑戦';
  if (h.last === 'unknown') return 'わからない';
  if (h.last === 'unsure') return '自信なし';
  if (!h.streak) return '前回の誤答';
  if (needsReview(h, now)) return '復習の時期';
  return h.learned ? '定着' : '確認中';
}
function noteRow(q, now) {
  const h = s.h[q.id];
  return `<div class="note-row">
    <details class="review-item notebook-item" data-note="${q.id}">
      <summary><div><small>${articleLabel(q)} ・ ${q.judgment ? '最高裁判例' : Courses.levels[q.level]}<em id="hasMemo${q.id}" ${s.memos[q.id] ? '' : 'hidden'}>メモ</em></small>
      <b>${esc(q.topic)}</b>${q.judgment ? '<small>' + esc(q.judgment.title) + '</small>' : ''}<small class="state${needsReview(h, now) ? ' pending-review' : ''}">${noteStatus(h, now)}</small></div></summary>
      <div class="note-body"></div>
    </details>${bookmarkButton(q.id)}
    </div>`;
}
// Fill only opened cards. Articles can be several thousand characters long.
function fillNote(el) {
  const q = byId.get(Number(el.dataset.note)),
    body = el.querySelector('.note-body');
  if (!body.childElementCount) {
    body.innerHTML = `<div class="note-prompt">${highlight(q.prompt, q.promptFocus)}</div>
      ${answerSummary(q, s.h[q.id]?.choice, false)}
      <button class="practice" onclick="practiceNotes(${q.id})">この問題から3問解く ${icon(7)}</button>`;
  }
}
function renderNotebook() {
  const now = Date.now(),
    { tab } = notebookFilter,
    results = filteredNotes(now);
  document
    .querySelectorAll('.tabs button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === tab)));
  document.querySelector('#dueCount').textContent = coursePool().filter((q) =>
    needsReview(s.h[q.id], now),
  ).length;
  document.querySelector('#pinsCount').textContent = coursePins().length;
  const count = results.length;
  const tip =
    count < size
      ? `ほかの${size - count}問を加えて出題`
      : tab === 'due'
        ? '苦手な問題を優先して出題'
        : '絞り込んだ問題から出題';
  document.querySelector('#notebookHead').innerHTML = count
    ? `<div class="row list-head"><div><strong aria-live="polite">${count}問</strong><small>${tip}</small></div>
    <button class="practice" onclick="practiceNotes()">3問解く ${icon(7)}</button></div>
    ${lawSwitch()}`
    : '';
  const list = document.querySelector('#notebookList');
  list.replaceChildren();
  if (!count) {
    const message =
      tab === 'due' && !coursePool().some((q) => needsReview(s.h[q.id], now))
        ? '今は復習する問題がありません。間違えた問題や、復習の時期が来た問題がここに並びます。'
        : tab === 'pins' && !coursePins().length
          ? '気になる問題のしおりを押すと、あとからここで読み返せます。'
          : '一致する問題がありません。分野や検索する言葉を変えてみてください。';
    list.innerHTML = `<div class="empty">${icon(11)}<p role="status">${message}</p><button onclick="notebook('all')">すべての問題を見る</button></div>`;
  }
  appendNotes(results, 0, now);
}
function appendNotes(rows, from, now) {
  const end = notebookFilter.count;
  const html = rows
    .slice(from, end)
    .map((q) => noteRow(q, now))
    .join('');
  document.querySelector('#notebookList').insertAdjacentHTML('beforeend', html);
  document.querySelector('#moreNotes').innerHTML =
    rows.length > end
      ? `<button onclick="moreNotes()">さらに${Math.min(pageSize, rows.length - end)}問を見る</button>`
      : '';
}
function moreNotes() {
  const start = notebookFilter.count;
  notebookFilter.count += pageSize;
  const now = Date.now();
  appendNotes(filteredNotes(now), start, now);
  const next = document.querySelectorAll('.notebook-item summary')[start];
  next?.focus({ preventScroll: true });
}
function practiceNotes(first) {
  const now = Date.now();
  const pool = filteredNotes(now).filter((q) => q.id !== first);
  const ids = first == null ? [] : [first];
  ids.push(...LearningCore.select(pool, s.h, size - ids.length, now, 'review'));
  const cat = notebookFilter.subject;
  if (ids.length < size) {
    const other = coursePool(cat).filter((q) => !ids.includes(q.id));
    ids.push(...LearningCore.select(other, s.h, size - ids.length, now));
  }
  beginSet(ids, cat, 'notes');
}
