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
    r.answers.every((a) => [1, 2, 3].includes(a))
  );
}
function readState() {
  const initial = { h: {}, run: null, counts: [0, 0, 0, 0], showLaw: false };
  try {
    const data = JSON.parse(localStorage.getItem('chizai') || 'null');
    if (!data) return initial;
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
  const intro = r ? `${subjectName(r)} ・ ${r.pos + 1} 問目` : 'スキマ時間に少しずつ。';
  return `<section class="hero">${document.querySelector('template').innerHTML}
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
      ? `<details class="weak"><summary>前回間違えた論点（${wrong.length}問）</summary>
   <ul>${wrong.map((q) => `<li>${subjects[q.subject].name}　${esc(q.topic)}</li>`).join('')}</ul></details>`
      : ''
  }
  <small class="explain">間違えた問題は次回から復習の対象です。連続正解すると、次の復習の目安を1日後、3日後、7日後、14日後に延ばします。</small></article>`;
}
function home(log = 0) {
  frame(
    `${log ? record() : overview()}<div class="row section"><h2>${log ? '分野別の成績' : '分野を選んで学ぶ'}</h2><small>全${items.length}問 ・ 1回3問</small></div><div class="grid">${cards(log)}</div>`,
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
  if (!r || r.answers.length !== r.pos || ![1, 2, 3].includes(k)) return;
  const id = r.ids[r.pos];
  const h = (s.h[id] ??= { n: 0, ok: 0, streak: 0 });
  if (h.n && !h.streak && k === 1) (r.recovered ??= []).push(id);
  r.answers.push(k);
  h.t = Date.now();
  h.n++;
  if (k === 1) {
    h.ok++;
    h.streak++;
  } else h.streak = 0;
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
  main.querySelectorAll('.source blockquote').forEach(el => {
    el.hidden = !on;
    if (on) revealLaw(el);
  });
}
// Move only the inner law panel, keeping the question and the page in place.
function revealLaw(panel) {
  if (!panel || !panel.clientHeight) return;
  const mark = panel.querySelector('.focus');
  if (!mark) return;
  const top = mark.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
  panel.scrollTop = top > panel.clientHeight * 0.65 ? top - 36 : 0;
}
main.addEventListener('toggle', (event) => {
  if (event.target.matches('.review-item[open]')) revealLaw(event.target.querySelector('blockquote'));
}, true);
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
  return [null, q.answer, ...q.distractors];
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
    ? `<div class="note"><strong>${k === 1 ? '正解です！' : '惜しい！ 正解は「' + esc(q.answer) + '」'}</strong><br>${esc(q.explanation)}${terms(q)}${lawSwitch()}${source(q)}</div>
 <button class="primary" onclick="next()">${i === size - 1 ? '結果を見る' : '次の問題へ'}</button>`
    : '';
  frame(`<article><div class="row"><strong>${subjects[q.subject].name}　${i + 1} / ${size}</strong><button onclick="home()">中断する</button></div>
 <progress aria-label="セット内の回答数" max="${size}" value="${i + Number(!!k)}"></progress>
 <h2 class="prompt">${highlight(q.prompt, q.promptFocus)}</h2>${buttons}${note}</article>`);
  if (k) {
    revealLaw(main.querySelector('blockquote'));
    const note = main.querySelector('.note');
    const nextButton = main.querySelector('article .primary');
    const target = nextButton.getBoundingClientRect().bottom - note.getBoundingClientRect().top < innerHeight - 36 ? nextButton : note;
    target.scrollIntoView({ block: 'nearest' });
  }
}

function reviewRow(id, k) {
  const q = byId.get(id);
  const previous = k === 1 ? '' : `あなたの回答 ・ ${esc(choices(q)[k])}<br>`;
  return `<details class="review-item"><summary><span class="${k === 1 ? '' : 'review'}">${k === 1 ? '○ 正解' : '復習'}</span>${esc(q.topic)}</summary>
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
  const message =
    win != null
      ? `前回迷った「${topic(win)}」、今回は正解です。復習が実りましたね！`
      : n === 3
        ? `「${topic(r.ids[2])}」まで、3問ともばっちり。今日はここでひと息つきませんか。`
        : n === 0
          ? `忙しい中、3問に向き合えましたね。今日は「${topic(firstMiss)}」だけ振り返れば十分です。`
          : `「${topic(r.ids[r.answers.indexOf(1)])}」はばっちり。次は「${topic(firstMiss)}」を一緒に復習しましょう。`;
  s.run = null;
  save();
  const owl = document.querySelector('template').content.firstElementChild.cloneNode(true);
  owl.setAttribute('viewBox', '161 54 230 219');
  owl.removeAttribute('class');
  const rows = r.ids.map((id, i) => reviewRow(id, r.answers[i])).join('');
  const more = r.mode === 'new' && items.filter((q) => !s.h[q.id]).length >= size ? 'new' : 'mix';
  frame(`<article class="result"><div class="praise">${owl.outerHTML}<strong>3問中 ${n}問正解</strong><h1>${title}</h1><p>${message}</p></div>
 <h2 style="margin-top:16px;font-size:17px">今回の振り返り</h2>${lawSwitch()}${rows}
 <button class="primary" onclick="home()">ここで終わる</button>
 <button style="margin:auto" onclick="start(${r.cat},'${more}')">${r.cat >= 0 ? subjects[r.cat].name + 'を' : more === 'new' ? '未挑戦から' : ''}もう3問解く ${icon(7)}</button></article>`);
}
home();
