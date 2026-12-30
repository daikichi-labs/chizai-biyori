'use strict';

// Receipts belong to this installation, not to a learner's study backup. Reading
// the bulletin must never dirty a running quiz in another tab.
const receiptKey = 'chizai-biyori:read-update';
const latest = releases[0];
const updateLinks = {
  course: 'コースを選ぶ',
  report: '学習のふり返りを見る',
  album: '成長アルバムを見る',
  focus: '特許法・著作権法の事例を試す',
  judgments: '最高裁判例を試す',
  sources: '教材の出典と作り方',
  guide: '初めての方へ',
};
let memoryReceipt = 0;
function lastRead() {
  try {
    const value = Number(localStorage.getItem(receiptKey));
    if (Number.isSafeInteger(value) && value > memoryReceipt) memoryReceipt = value;
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return memoryReceipt;
}
function markUpdatesRead() {
  if (lastRead() >= latest.id) return;
  memoryReceipt = latest.id;
  try {
    localStorage.setItem(receiptKey, String(memoryReceipt));
  } catch {
    // Keep the in-memory receipt for this visit.
  }
}
function homeLinks() {
  const unread = lastRead() < latest.id;
  return `<div id="homeLinks">
    ${unread ? `<a class="new-release" href="#updates">
      <span>新着</span><span><small>更新のお知らせ</small>${esc(latest.title)}</span>${icon(8)}</a>` : ''}
    <div class="home-links">
      <a class="guide-link" href="#guide"><span>?</span>初めての方へ</a>
      <a href="#sources">教材の出典</a>
      ${unread ? '' : '<a href="#updates">お知らせ</a>'}
    </div>
  </div>`;
}
window.addEventListener('storage', (event) => {
  if (event.key !== receiptKey && event.key !== null) return;
  memoryReceipt = 0;
  const links = document.getElementById('homeLinks');
  if (links) links.outerHTML = homeLinks();
});
function releaseNotes(release) {
  return release.changes.map(({ heading, text, link }) =>
    `<section class="change"><h3>${esc(heading)}</h3><p>${esc(text)}</p>
      ${link ? `<a href="#${link}">${updateLinks[link] || '問題 #' + link.slice(1) + ' を見る'} ${icon(8)}</a>` : ''}</section>`
  ).join('');
}
function noticeDate(release) {
  const [y, m, d] = release.date.split('-');
  return `<time datetime="${release.date}">${y}年${Number(m)}月${Number(d)}日</time>`;
}
function updatesPage() {
  const read = lastRead();
  frame(`<article class="guide bulletin">
    <div class="guide-intro">${mascot(true)}
      <small>知財びより</small><h1>更新のお知らせ</h1>
      <p>新しい教材や機能をここで確認できます。</p>
    </div>
    <div class="latest" data-release="${latest.id}">
      ${noticeDate(latest)}<h2>${esc(latest.title)}</h2>
      ${releaseNotes(latest)}
    </div>
    <h2>これまでの更新</h2>
    ${releases.slice(1).map((release) => `<details data-release="${release.id}" ${read && read < release.id ? 'open' : ''}>
      <summary>${noticeDate(release)}${esc(release.title)}</summary>
      ${releaseNotes(release)}
      </details>`).join('')}
    ${location.protocol.startsWith('http') ? `<div class="update-check">
      <button onclick="checkRelease(this)">最新版を確認する</button>
      <span role="status"></span></div>` : ''}
    <button class="back" onclick="home()">学習ホームに戻る</button>
    </article>`, 3);
  markUpdatesRead();
}
// An installed app can have been open on an old page for days. Only fetch public
// release metadata on request. Do not reload a quiz or render remote strings.
async function checkRelease(button) {
  const status = button.nextElementSibling;
  button.disabled = true;
  status.textContent = '確認しています…';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('./data/updates.json', {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    if (!response.ok) throw Error();
    const id = (await response.json())?.[0]?.id;
    if (!Number.isSafeInteger(id) || id < latest.id) throw Error();
    if (id === latest.id) status.textContent = '最新のお知らせを表示しています。';
    else if (warning) status.textContent = '新しい更新があります。先に画面上部で学習記録の保存状況をご確認ください。';
    else {
      const url = new URL('./', location.href);
      url.searchParams.set('v', String(id));
      url.hash = 'updates';
      const link = document.createElement('a');
      link.href = url.href;
      link.textContent = '最新版を読み込む';
      status.replaceChildren('新しい更新があります。', link);
    }
  } catch {
    status.textContent = '更新を確認できませんでした。通信できるときにもう一度お試しください。';
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
  }
}
function judgmentList() {
  const rows = items.filter((q) => q.judgment);
  return `<details class="judgment-list">
    <summary>収録した判例を確認（${rows.length}件）</summary>
    <p>事件名は通称または内容を示す見出しです。リンクを開くには通信が必要です。</p>
    ${subjects.map(({name}, i) => {
      const part = rows.filter((q) => q.subject === i);
      if (!part.length) return '';
      return `<h2>${name}</h2>${part.map(judgmentSource).join('')}`;
    }).join('')}
  </details>`;
}
function sourceGuide() {
  frame(`<article class="guide sources">
    <div class="guide-intro">${mascot(true)}
      <small>知財びよりの教材</small><h1>出典と作り方</h1>
      <p>全${items.length}問 ・ ${dictionary.length}語<br>条文の取得日　${retrieved}</p>
    </div>
    <h2>問題はどこから？</h2>
    <p>e-Gov法令検索の条文や裁判所が公開する判決文をもとに、生成AIを使って作成したオリジナルの3択問題です。解説や誤答の理由も学習用に作成しました。</p>
    <p>試験の過去問は収録していません。難易度はアプリ独自の目安で、特定の資格試験の出題範囲を網羅するものではありません。</p>
    <h2>判例はどこで読める？</h2>
    <p>「最高裁判例」の問題では、実際の判決をもとに事実関係や判断を要約しています。解説から裁判所の詳細ページと判決全文のPDFを開けます。ページ番号は該当箇所の目安です。</p>
    <p>関連条文は取得時点のもので、判決当時の条文と異なる場合があります。ほかの応用事例は架空の設定です。</p>
    ${judgmentList()}
    <a class="judgment-go" href="#judgments">最高裁判例を3問試す ${icon(8)}</a>
    <h2>用語の説明は誰が書いたの？</h2>
    <p>特許庁などの公式用語集からの転載はありません。生成AIを使って、その問題の文脈に合わせて平易な言葉で説明しています。正確な定義や例外は法令も確認してください。</p>
    <h2>条文を確認するには</h2>
    <p>解説で「条文の原文を表示」をオンにすると、取得時点の条文を読めます。読み仮名や改行、字下げを整え、問題に関係する部分に<strong class="focus">太字と下線</strong>を加えています。</p>
    <p>下のリンクと各問題の条文番号から、e-Gov法令検索が別のタブで開きます。リンク先の閲覧には通信が必要です。</p>
    <div class="law-links">${subjects.map(({name, law}, i) => `<a href="https://laws.e-gov.go.jp/law/${law}" target="_blank" rel="noopener">${name} ↗ <small>${groups[i].length}問</small></a>`).join('')}</div>
    <div class="caution" role="note">法律の専門家による監修は受けていません。取得後に法改正があったり、設問で前提を簡略化していたりします。試験や実務では、最新の法令・判例や公式の案内を確認してください。</div>
    <button class="back" onclick="home()">学習ホームに戻る</button>
    </article>`, 3);
}
