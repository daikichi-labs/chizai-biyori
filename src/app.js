'use strict';
const icon = (n) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="' +
  [
    'M9 18c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9zM10 22h4M12 18v-6l-2-2m2 2 2-2',
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 9a4.3 4.3 0 1 0 0 6',
    'M3 3h9l10 10-9 9L3 12ZM8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
    'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10',
    'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1ZM12 6v15',
    'M4 20v-7m8 7V4m8 16V9',
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    'M4 12h16m-6-6 6 6-6 6',
    'M9 5l7 7-7 7',
  ][n] +
  '"/></svg>';
const logo = `<button class="logo" onclick="home()"><svg viewBox="0 0 40 42" fill="#286849"><path d="M2 15Q13 15 19 21V39Q12 33 2 33ZM38 15Q27 15 21 21V39Q28 33 38 33Z"/><path fill="#85a747" d="M20 18Q7 17 8 5Q19 5 20 18Q20 2 34 2Q34 15 20 18Z"/></svg>知財びより</button>`;

const { subjects, items, articles, retrieved } = JSON.parse(
  document.querySelector('#lessons').textContent,
);
const byId = new Map(items.map((q) => [q.id, q]));
const main = document.querySelector('main');
const nav = document.querySelector('nav');
const colors = [
  '#fff0cf;color:#ac7116',
  '#e4eeff;color:#486fa8',
  '#fce6dc;color:#b46342',
  '#eee7fa;color:#8161ac',
];
const intervals = [0, 1, 3, 7, 14];
const DAY = 86400000;
const size = 3;
let warning = '';
function esc(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
// Keep the original numeric question IDs and 1-based answer positions for old sessions.
function validRun(r) {
  return (
    r &&
    Array.isArray(r.ids) &&
    r.ids.length === size &&
    new Set(r.ids).size === size &&
    r.ids.every((id) => byId.has(id)) &&
    Number.isInteger(r.pos) &&
    r.pos >= 0 &&
    r.pos < size &&
    Number.isInteger(r.cat) &&
    r.cat >= -1 &&
    r.cat < subjects.length &&
    Array.isArray(r.orders) &&
    r.orders.length === size &&
    r.orders.every(
      (order) =>
        Array.isArray(order) && order.length === 3 && [1, 2, 3].every((v) => order.includes(v)),
    ) &&
    Array.isArray(r.answers) &&
    [r.pos, r.pos + 1].includes(r.answers.length) &&
    r.answers.every((a) => [1, 2, 3, 4].includes(a))
  );
}
function readState() {
  const initial = { h: {}, run: null, counts: [0, 0, 0, 0], showLaw: false, days: {} };
  try {
    const data = JSON.parse(localStorage.getItem('chizai') || 'null');
    if (!data) return initial;
    if (data.days && typeof data.days === 'object') initial.days = data.days;
    if (data.h && typeof data.h === 'object' && !Array.isArray(data.h)) initial.h = data.h;
    if (validRun(data.run)) initial.run = data.run;
    if (
      Array.isArray(data.counts) &&
      data.counts.length === 4 &&
      data.counts.every(Number.isInteger)
    )
      initial.counts = data.counts;
    initial.showLaw = data.showLaw === true;
  } catch {
    warning = '記録を読み込めませんでした。ブラウザの保存設定をご確認ください。';
  }
  return initial;
}
const s = readState();
function save() {
  try {
    localStorage.setItem('chizai', JSON.stringify(s));
  } catch {
    warning = '記録を保存できません。画面を閉じると今回の記録が消えます。';
  }
}
function frame(html, log = false) {
  nav.innerHTML =
    logo +
    ['学習', '学習記録']
      .map(
        (name, i) =>
          `<button ${i === Number(log) ? 'class="active" aria-current="page"' : ''} onclick="home(${i})">${icon(4 + i)}${name}</button>`,
      )
      .join('');
  main.innerHTML = html + `<footer>${warning || '学習記録はこのブラウザに保存されます'}</footer>`;
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function total(rows, field) {
  return rows.reduce((n, h) => n + h[field], 0);
}
function answeredRows(pool) {
  return pool.map((q) => s.h[q.id]).filter(Boolean);
}
function needsReview(h, now) {
  return !!h && (!h.streak || h.due <= now);
}
function subjectName(r) {
  return (
    subjects[r.cat]?.name ||
    (r.mode === 'new' ? '未挑戦' : r.mode === 'review' ? '復習' : 'おまかせ')
  );
}
function cards(log) {
  return subjects
    .map(({ name }, i) => {
      const group = items.filter((q) => q.subject === i);
      const rows = answeredRows(group);
      const count = total(rows, 'n');
      const good = total(rows, 'ok');
      const progress = (rows.length / group.length) * 100;
      const details = log
        ? count
          ? `${good} / ${count} 問正解`
          : '未学習'
        : `${rows.length} / ${group.length} 問に挑戦`;
      return `<button class="card" onclick="start(${i})"><i style="background:${colors[i]}">${icon(i)}</i><span class="info">${name}<small>${details}</small>
   ${log ? `<small>${count ? '正答率 ' + Math.round((good / count) * 100) + '%' : '正答率 —'}</small>` : `<span class="track"><span style="width:${progress}%"></span></span>`}
   </span>${icon(8)}</button>`;
    })
    .join('');
}
function overview() {
  const r = s.run;
  const today = s.days[dayKey()]?.n || 0;
  const intro = r
    ? `${subjectName(r)} ・ ${r.pos + 1} 問目`
    : today
      ? `今日は${today}問に挑戦しました。`
      : 'スキマ時間に少しずつ。';
  return `<section class="hero">${mascot()}
  <div class="tag">${icon(6)} 約 2 分</div><h1>${r ? '続きから' : '今日の3問'}</h1>
  <p>${intro}</p>
  <button class="primary" onclick="${r ? 'quiz()' : 'start(-1)'}">${r ? '再開する' : '3問はじめる'}${icon(7)}</button></section>`;
}
function record() {
  const all = answeredRows(items),
    now = Date.now();
  const pending = all.filter((h) => needsReview(h, now)).length;
  const unseen = items.length - all.length;
  const wrong = items.filter((q) => s.h[q.id]?.streak === 0);
  const correct = total(all, 'ok'),
    attempts = total(all, 'n');
  const options = [];
  if (pending) {
    const note =
      pending < size ? `残り${size - pending}問はおまかせ` : `復習の目安を迎えた問題から出題`;
    options.push(
      `<button class="route" onclick="start(-1,'review')"><span>復習を優先して3問<small>${note}</small></span>${icon(8)}</button>`,
    );
  }
  if (unseen >= size)
    options.push(
      `<button class="route" onclick="start(-1,'new')"><span>未挑戦から3問<small>まだ解いていない問題が${unseen}問あります</small></span>${icon(8)}</button>`,
    );
  return `<article class="record">
  <h1>これまでの学習</h1>
  <div class="row"><strong>${all.length} / ${items.length} 問に挑戦</strong><small>復習対象 ${pending}問</small></div>
  <progress aria-label="挑戦した問題数" max="${items.length}" value="${all.length}"></progress>
  <div class="totals"><span>累計回答<b>${attempts}問</b></span><span>正解<b>${correct}問</b></span><span>正答率<b>${attempts ? Math.round((correct / attempts) * 100) + '%' : '—'}</b></span></div>
  ${options.join('')}
  ${
    wrong.length
      ? `<details class="weak"><summary>もう一度確認する論点（${wrong.length}問）</summary>
   <ul>${wrong.map((q) => `<li>${subjects[q.subject].name}　${esc(q.topic)}${s.h[q.id].last === 'unsure' ? '（自信なし）' : s.h[q.id].last === 'unknown' ? '（わからない）' : ''}</li>`).join('')}</ul></details>`
      : ''
  }
  <small class="explain">誤答・自信なし・わからないは次回から復習の対象です。連続正解すると、次の復習の目安を1日後、3日後、7日後、14日後に延ばします。</small></article>`;
}
function home(log = 0) {
  monthOffset = 0;
  frame(
    `${log ? record() + learningPanel() : overview()}<div class="row section"><h2>${log ? '分野別の成績' : '分野を選んで学ぶ'}</h2><small>全${items.length}問 ・ 1回3問</small></div><div class="grid">${cards(log)}</div>${installGuide()}`,
    !!log,
  );
}
function orderChoices() {
  const order = [1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const k = Math.floor(Math.random() * (i + 1));
    [order[i], order[k]] = [order[k], order[i]];
  }
  return order;
}
function selectQuestions(cat, mode, now) {
  const pool = items.filter((q) => cat < 0 || q.subject === cat).map((q) => q.id);
  const fresh = pool.filter((id) => !s.h[id]);
  const seen = pool.filter((id) => s.h[id]);
  const queue = seen.filter((id) => needsReview(s.h[id], now));
  // Review mistakes before scheduled items, oldest attempts first.
  queue.sort(
    (a, b) => Number(!!s.h[a].streak) - Number(!!s.h[b].streak) || s.h[a].due - s.h[b].due,
  );
  const later = seen
    .filter((id) => !needsReview(s.h[id], now))
    .sort((a, b) => s.h[a].due - s.h[b].due);
  if (mode === 'new') return fresh.slice(0, size);
  // Leave room for one unseen question even when many mistakes are pending.
  const limit = mode === 'review' || !fresh.length ? size : size - 1;
  return [...queue.slice(0, limit), ...fresh, ...queue.slice(limit), ...later].slice(0, size);
}
function start(cat, mode = 'mix') {
  if (s.run && s.run.cat === cat && (s.run.mode || 'mix') === mode) return quiz();
  if (s.run && !confirm('今のセットを終了して切り替えますか？ 回答済みの記録は残ります。')) return;
  const ids = selectQuestions(cat, mode, Date.now());
  if (ids.length < size) return home(1);
  s.run = { cat, mode, pos: 0, ids, answers: [], orders: ids.map(orderChoices) };
  save();
  quiz();
}
function answer(k) {
  const r = s.run;
  if (!r || r.answers.length !== r.pos || ![1, 2, 3, 4].includes(k)) return;
  const id = r.ids[r.pos];
  const h = (s.h[id] ??= { n: 0, ok: 0, streak: 0 });
  const unsure = k !== 4 && !!r.unsure;
  const confident = k === 1 && !unsure;
  if (h.n && !h.streak && confident) (r.recovered ??= []).push(id);
  r.startStage ??= grown().idx;
  (r.flags ??= {})[r.pos] = unsure;
  r.unsure = false;
  r.answers.push(k);
  h.t = Date.now();
  stamp(new Date(h.t), k, unsure);
  h.n++;
  if (k === 1) h.ok++;
  h.last = k === 4 ? 'unknown' : unsure ? 'unsure' : k === 1 ? 'correct' : 'wrong';
  if (confident) {
    h.streak++;
    h.since ??= h.t;
    if (!h.learned && h.t - h.since >= DAY) (r.gains ??= []).push(id);
    h.learned = h.t - h.since >= DAY;
  } else {
    h.streak = 0;
    h.learned = false;
    delete h.since;
  }
  h.due = h.t + DAY * intervals[Math.min(intervals.length - 1, h.streak)];
  save();
  quiz();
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
  return `<label class="switch"><input type="checkbox" role="switch" onchange="toggleLaw(this.checked)" ${s.showLaw ? 'checked' : ''}>条文の原文を表示</label>`;
}
function toggleLaw(on) {
  s.showLaw = on;
  save();
  main.querySelectorAll('.source blockquote').forEach((el) => {
    el.hidden = !on;
    if (on) revealLaw(el);
  });
}
// Move only the inner law panel, keeping the question and the page in place.
function revealLaw(panel) {
  if (!panel || !panel.clientHeight) return;
  const mark = panel.querySelector('.focus');
  if (!mark) return;
  const top =
    mark.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
  panel.scrollTop = top > panel.clientHeight * 0.65 ? top - 36 : 0;
}
main.addEventListener(
  'toggle',
  (event) => {
    if (event.target.matches('.review-item[open]'))
      revealLaw(event.target.querySelector('blockquote'));
  },
  true,
);
function terms(q) {
  const entries = Object.entries(q.terms);
  return `<details class="terms"><summary>用語の解説（${entries.length}語）</summary><dl>${entries.map(([term, meaning]) => `<dt>${esc(term)}</dt><dd>${esc(meaning)}</dd>`).join('')}</dl></details>`;
}
function source(q) {
  const subject = subjects[q.subject];
  const [num, ...branches] = q.article.split('_');
  const label = `${subject.name} 第${num}条${branches.map((branch) => 'の' + branch).join('')}`;
  const original = articles[q.subject][q.article];
  return `<div class="source"><a target="_blank" rel="noopener" href="https://laws.e-gov.go.jp/law/${subject.law}#Mp-At_${q.article}">${label}（e-Gov）↗</a>
  <blockquote tabindex="0" ${s.showLaw ? '' : 'hidden'}>${highlight(original, q.lawFocus)}<small>出典：e-Gov法令検索（${retrieved} 取得）</small></blockquote></div>`;
}
function choices(q) {
  return [null, q.answer, ...q.distractors, 'わからない'];
}
function quiz() {
  const r = s.run,
    i = r.pos,
    q = byId.get(r.ids[i]),
    k = r.answers[i];
  const options = choices(q);
  const buttons = r.orders[i]
    .map((v, m) => {
      const state = k ? (v === 1 ? 'good' : v === k ? 'bad' : '') : '';
      const mark = state === 'good' ? '○' : state === 'bad' ? '×' : 'ABC'[m];
      return `<button class="choice ${state}" ${k ? 'disabled' : `onclick="answer(${v})"`}><b>${mark}</b>${esc(options[v])}</button>`;
    })
    .join('');
  const note = k
    ? `<div class="note"><strong>${k === 1 ? (r.flags?.[i] ? '正解！ 念のため復習に入れました。' : '正解です！') : (k === 4 ? '一緒に確認しましょう。正解は「' : '惜しい！ 正解は「') + esc(q.answer) + '」'}</strong><br>${esc(q.explanation)}${terms(q)}${lawSwitch()}${source(q)}</div>
 <button class="primary" onclick="next()">${i === size - 1 ? '結果を見る' : '次の問題へ'}</button>`
    : '';
  frame(`<article><div class="row"><strong>${subjects[q.subject].name}　${i + 1} / ${size}</strong><button onclick="home()">中断する</button></div>
 <progress aria-label="セット内の回答数" max="${size}" value="${i + Number(!!k)}"></progress>
 <h2 class="prompt">${highlight(q.prompt, q.promptFocus)}</h2>${buttons}${k ? '' : confidence(r)}${note}</article>`);
  if (k) {
    revealLaw(main.querySelector('blockquote'));
    const note = main.querySelector('.note');
    const nextButton = main.querySelector('article .primary');
    const target =
      nextButton.getBoundingClientRect().bottom - note.getBoundingClientRect().top <
      innerHeight - 36
        ? nextButton
        : note;
    target.scrollIntoView({ block: 'nearest' });
  }
}

function reviewRow(id, k, unsure) {
  const q = byId.get(id);
  const previous = k === 1 ? '' : `あなたの回答 ・ ${esc(choices(q)[k])}<br>`;
  return `<details class="review-item"><summary><span class="${k === 1 ? '' : 'review'}">${k === 4 ? 'わからない' : k === 1 ? (unsure ? '○ 要復習' : '○ 正解') : '復習'}</span>${esc(q.topic)}</summary>
 ${highlight(q.prompt, q.promptFocus)}<p>${previous}<b>正解 ・ ${esc(q.answer)}</b><br>${esc(q.explanation)}</p>${terms(q)}${source(q)}</details>`;
}
function next() {
  const r = s.run;
  if (!r || r.answers.length !== r.pos + 1) return;
  if (++r.pos < size) {
    save();
    return quiz();
  }
  const n = r.answers.filter((k) => k === 1).length;
  const firstMiss = r.ids.find((j, i) => r.answers[i] !== 1);
  const win = r.recovered?.find((id) => r.ids.includes(id));
  const titles = [
    ['3問、おつかれさま！', '今日の3問、完走です！'],
    ['ひとつ、正解！', '大切な1問が解けました！'],
    ['2問正解、お見事！', 'あと一歩で満点！'],
    ['全問正解、お見事！', '満点です！ すごい！'],
  ];
  const title = titles[n][s.counts[n]++ % 2];
  const topic = (id) => esc(byId.get(id).topic);
  let message =
    win != null
      ? `前回迷った「${topic(win)}」、今回は正解です。復習が実りましたね！`
      : n === 3
        ? `「${topic(r.ids[2])}」まで、3問ともばっちり。今日はここでひと息つきませんか。`
        : n === 0
          ? `忙しい中、3問に向き合えましたね。今日は「${topic(firstMiss)}」だけ振り返れば十分です。`
          : `「${topic(r.ids[r.answers.indexOf(1)])}」はばっちり。次は「${topic(firstMiss)}」を一緒に復習しましょう。`;
  const tentative = r.ids.find((id, i) => r.answers[i] === 1 && r.flags?.[i]);
  if (tentative != null && win == null)
    message = `「${topic(tentative)}」は迷いながらも正解。次の復習でもう一度確かめましょう。`;
  const gained = r.gains?.find((id) => r.ids.includes(id));
  if (gained != null)
    message = `「${topic(gained)}」は24時間以上あけて再び正解。時間がたっても思い出せましたね！`;
  const growth = grown();
  const changed = growth.idx > r.startStage;
  s.run = null;
  save();
  const rows = r.ids.map((id, i) => reviewRow(id, r.answers[i], r.flags?.[i])).join('');
  const more = r.mode === 'new' && items.filter((q) => !s.h[q.id]).length >= size ? 'new' : 'mix';
  frame(`<article class="result"><div class="praise">${mascot(true)}<strong>3問中 ${n}問正解</strong><h1>${title}</h1><p>${message}</p><small class="stage">${changed ? growth.label + 'に成長しました！' : growth.label + '　累計 ' + growth.n + '問'}</small></div>
 <h2 style="margin-top:16px;font-size:17px">今回の振り返り</h2>${lawSwitch()}${rows}
 <button class="primary" onclick="home()">ここで終わる</button>
 <button style="margin:auto" onclick="start(${r.cat},'${more}')">${r.cat >= 0 ? subjects[r.cat].name + 'を' : more === 'new' ? '未挑戦から' : ''}もう3問解く ${icon(7)}</button></article>`);
}

function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
function stamp(date, k, uncertain) {
  const day = (s.days[dayKey(date)] ??= { n: 0, ok: 0, unknown: 0, unsure: 0 });
  day.n++;
  if (k === 1) day.ok++;
  if (k === 4) day.unknown++;
  else if (uncertain) day.unsure++;
}
let monthOffset = 0;
function calendar() {
  const now = new Date(),
    first = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const y = first.getFullYear(),
    m = first.getMonth(),
    days = new Date(y, m + 1, 0).getDate();
  let count = 0,
    attempts = 0,
    cells = '<span></span>'.repeat(first.getDay());
  for (let n = 1; n <= days; n++) {
    const key = dayKey(new Date(y, m, n)),
      day = s.days[key],
      today = key === dayKey(now);
    const attrs = today ? 'aria-current="date"' : '';
    if (day) {
      count++;
      attempts += day.n;
      cells += `<button ${attrs} aria-label="${m + 1}月${n}日、${day.n}問" aria-pressed="false" onclick="inspectDay(this,'${key}')">${n}</button>`;
    } else cells += `<span ${attrs}>${n}</span>`;
  }
  return `<div class="row"><button aria-label="前の月" onclick="changeMonth(-1)">‹</button><b>${y}年${m + 1}月</b><button aria-label="次の月" onclick="changeMonth(1)" ${monthOffset === 0 ? 'disabled' : ''}>›</button></div>
 <div class="dates">${[...'日月火水木金土'].map((d) => `<small>${d}</small>`).join('')}${cells}</div>
 <div class="monthly">${count}日学習　合計 ${attempts}問</div>
 <small id="dayInfo" aria-live="polite">${count ? '葉っぱの日付を押すと、その日の記録が見られます。' : 'この月の記録はありません。'}</small>`;
}
function changeMonth(delta) {
  monthOffset = Math.min(0, monthOffset + delta);
  document.querySelector('#month').innerHTML = calendar();
}
function inspectDay(el, key) {
  const day = s.days[key];
  document
    .querySelectorAll('.dates button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
  document.querySelector('#dayInfo').textContent =
    `${Number(key.slice(-2))}日　${day.n}問中${day.ok}問正解 ／ 自信なし ${day.unsure}問 ／ わからない ${day.unknown}問`;
}
const stages = [
  [0, '芽ぶき'],
  [3, '若葉'],
  [15, '花咲く'],
  [36, '学びの博士'],
  [72, '星の博士'],
];
function grown() {
  const n = total(answeredRows(items), 'n');
  const idx = stages.filter(([min]) => min <= n).length - 1;
  const next = stages[idx + 1];
  return { idx, n, label: stages[idx][1] + 'のフクロウ', remaining: next ? next[0] - n : 0 };
}
function mascot(portrait = false) {
  const svg = document.querySelector('template').content.firstElementChild.cloneNode(true);
  const { idx } = grown();
  if (portrait) {
    const body = svg.querySelector('path[fill="#a87349"]');
    const group = body.parentNode;
    while (group.firstElementChild !== body) group.firstElementChild.remove();
    svg.replaceChildren(group);
    svg.setAttribute('viewBox', '160 8 230 250');
    svg.removeAttribute('class');
  }
  const leaf =
    '<path d="M274 96Q228 96 220 60Q261 47 274 96Q290 49 330 55Q322 90 274 96Z" fill="#79b86a"/>';
  const flower =
    '<path fill="#fff7d5" d="M275 45C245 10 221 58 251 63C215 84 256 113 275 84C292 113 335 84 300 63C328 33 292 19 275 45Z"/><circle cx="275" cy="63" r="16" fill="#ffbe58"/>';
  const cap =
    '<path fill="#305c52" d="M221 63V98Q276 83 330 98V63Z"/><path fill="#426f63" d="M181 54L273 20 369 54 273 84Z"/><path d="M340 67V106" stroke="#c78322"/><path fill="#ffc857" d="M340 95L331 118H349Z"/>';
  const stars =
    '<path fill="#ffd462" stroke="#b27a23" d="M275 32l7 14 16 2-12 12 3 16-14-8-14 8 3-16-12-12 16-2Z M195 82l5 13 13 5-13 5-5 13-5-13-13-5 13-5Z"/>';
  if (idx)
    svg.querySelector('path[fill="#77a568"]').outerHTML = [
      null,
      leaf,
      leaf + flower,
      cap,
      cap + stars,
    ][idx];
  return svg.outerHTML;
}
function growthCard() {
  const { idx, n, label, remaining } = grown();
  return `<section class="growth">${mascot(true)}<div><small>累計 ${n}問　・　成長 ${idx + 1} / 5</small><h2>${label}</h2><small>${remaining ? 'あと' + remaining + '問で次の姿に' : '一番大きく育ちました！'}</small></div></section>`;
}
function mastery() {
  return `<article class="mastery"><h2>分野別の定着度</h2>
 <p><span class="legend">定着</span> 24時間以上あけて再び正解<br><span class="legend pending">確認中</span> 正解後、次の確認待ち</p>
 ${subjects
   .map(({ name }, i) => {
     const group = items.filter((q) => q.subject === i);
     const learned = group.filter((q) => s.h[q.id]?.learned).length;
     const checking = group.filter((q) => s.h[q.id]?.since != null && !s.h[q.id].learned).length;
     const pct = Math.round((100 * learned) / group.length);
     return `<div class="row"><b>${name}</b><small>定着 ${learned} / ${group.length}問　<b>${pct}%</b></small></div>
     <div class="meter" role="meter" aria-label="${name}の定着度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
     <span style="width:${(100 * learned) / group.length}%"></span><span style="width:${(100 * checking) / group.length}%"></span></div>
     <small class="checking">${checking ? `確認中 ${checking}問` : learned === group.length ? '全問定着' : '確認中 0問'}</small>`;
   })
   .join('')}
 <details><summary>定着度の見方</summary>分野内の全問題のうち、初回の正解から24時間以上あけて再び正解した問題の割合です。途中で誤答したり「自信なし」「わからない」を選ぶと、もう一度最初から確認します。更新前の回答は累計・正答率・成長に反映し、定着度とカレンダーは更新後から記録します。</details></article>`;
}
function learningPanel() {
  return `${growthCard()}${mastery()}<article class="calendar"><h2>学習カレンダー</h2><div id="month">${calendar()}</div><small>1問で葉っぱが付きます。お休みしても成長はそのまま。</small></article>`;
}
function confidence(r) {
  return `<div class="confidence"><label><input type="checkbox" ${r.unsure ? 'checked' : ''} onchange="s.run.unsure=this.checked;save()"> 自信なし</label><button onclick="answer(4)">わからない</button></div><small class="hint">迷ったら「自信なし」にチェックしてから回答。正解でも復習できます。</small>`;
}

let promptInstall = null;
let offlineStatus = '初回はオンラインで開いてください。';
const standalone = window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
let justInstalled = false;
function appMode() {
  return justInstalled || standalone.matches || navigator.standalone === true;
}
function refreshGuide() {
  const guide = document.querySelector('.install');
  if (guide) guide.outerHTML = installGuide();
}
standalone.addEventListener?.('change', refreshGuide);
window.addEventListener('appinstalled', () => {
  justInstalled = true;
  promptInstall = null;
  refreshGuide();
});
function installGuide() {
  if (appMode()) return `<details class="install"><summary>オフライン学習</summary>
    <p id="status" role="status">${offlineStatus}</p>
    <p>教材の保存後は、通信なしで問題・解説・用語・収録条文を確認できます。e-Govのリンク先は通信が必要です。</p></details>`;
  return `<details class="install"><summary>ホーム画面に追加・オフライン学習</summary>
 <p id="status" role="status">${offlineStatus}</p>
 <button id="installButton" ${promptInstall ? '' : 'hidden'} onclick="installApp()">アプリをインストール</button>
 <p>iPhone・iPad は Safari の共有メニューから「ホーム画面に追加」を選びます。Android は Chrome のメニューから「ホーム画面に追加」または「アプリをインストール」を選びます。</p>
 <p>保存が完了すると、問題・解説・用語・収録条文は通信なしで使えます。e-Govのリンク先は通信が必要です。学習記録はこの端末に保存され、起動方法やブラウザによって別々になることがあります。</p></details>`;
}
function offlineMessage(message) {
  offlineStatus = message;
  const el = document.getElementById('status');
  if (el) el.textContent = message;
}
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  if (appMode()) return;
  promptInstall = event;
  const button = document.querySelector('#installButton');
  if (button) button.hidden = false;
});
async function installApp() {
  if (!promptInstall) return;
  const event = promptInstall;
  promptInstall = null;
  document.querySelector('#installButton').hidden = true;
  await event.prompt();
}
home();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  offlineMessage('オフライン用の教材を確認しています。');
  navigator.serviceWorker
    .register('./sw.js')
    .then(async (reg) => {
      await navigator.serviceWorker.ready;
      const cache = await caches.open('chizai-biyori-v1');
      if (await cache.match(new URL('./', location.href)))
        offlineMessage('オフライン学習の準備ができました。');
      else offlineMessage('オンラインで再読み込みして教材を保存してください。');
    })
    .catch(() =>
      offlineMessage('オフライン保存を確認できません。通信とブラウザの設定をご確認ください。'),
    );
}
