'use strict';

const stages = [
  [0, '芽ぶき', 'はじめの一歩。気になる問題から、一緒にのぞいてみましょう。'],
  [3, '若葉', '3問に向き合えました。今日はここでひと息ついても大丈夫。'],
  [15, '花咲く', '小さな時間を集めて、頭の上に花が咲きました。'],
  [36, '学びの博士', '迷って、確かめて、また解いて。博士の帽子が似合うようになりました。'],
  [72, '星の博士', '忙しい日々の中で積み重ねた72問。帽子の星はそのしるしです。'],
  [120, '月夜の博士', '月が出ても、本を読む時間は自分のペースで。120問、おつかれさまです。'],
  [204, '森の賢者', '204問に向き合った記念に、若葉の冠を。これからも隣で一緒に学びます。'],
];
function grown() {
  const { attempts: n } = LearningCore.stats(items, s.h);
  const idx = stages.filter(([min]) => min <= n).length - 1;
  const next = stages[idx + 1];
  return { idx, n, label: stages[idx][1] + 'のフクロウ', remaining: next ? next[0] - n : 0 };
}
function mascot(portrait = false, idx = grown().idx) {
  const svg = document.querySelector('template').content.firstElementChild.cloneNode(true);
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
  const nightCap =
    '<path fill="#637dab" d="M202 102Q236 80 252 44Q268 9 335 46Q309 52 314 74L345 104Z"/>' +
    '<path fill="#6d84a4" d="M204 91Q272 74 345 91Q357 95 346 108Q275 93 201 108Q189 96 204 91Z"/>' +
    '<path fill="#ffe396" stroke="none" d="M276 39A18 18 0 1 0 292 64Q268 70 276 39Z"/>' +
    '<path fill="#ffcc53" d="M334 25l5 12 13 2-10 9 2 13-10-6-12 6 2-13-10-9 14-2Z"/>';
  const scarf =
    '<path fill="#ba6244" d="M299 212L319 204L342 233L326 229L320 239Z"/>' +
    '<path fill="#d77a50" d="M227 190Q275 213 323 190Q335 199 325 210Q274 234 224 209Q218 198 227 190Z"/>' +
    '<path fill="none" stroke="#ffe2a5" d="M238 198L234 208M252 202L249 214M267 205L265 217"/>';
  const crown =
    '<path fill="#77a568" d="M246 93Q207 97 191 47Q220 44 246 93ZM307 93Q352 95 361 47Q328 43 307 93Z"/>' +
    '<path fill="#ffcb5a" d="M221 48L252 67L275 29L298 67L329 48L316 95Q277 102 234 95Z"/>' +
    '<path fill="#fff0ac" d="M231 86Q275 91 319 86L318 99Q269 104 232 99Z"/>' +
    '<g fill="#fff5ad"><circle cx="221" cy="47" r="7"/><circle cx="329" cy="47" r="7"/></g>' +
    '<path fill="#65a575" d="M275 37Q250 37 249 16Q269 13 275 37Q279 12 302 15Q297 39 275 37Z"/>' +
    '<path fill="#68a486" d="M275 53l11 14-11 13-11-13Z"/>';
  const bow =
    '<path fill="#487859" d="M274 210L243 198Q236 212 243 224Z M275 210L305 198Q312 212 305 224Z"/>' +
    '<circle cx="274" cy="211" r="9" fill="#ffcf65"/>';
  if (idx)
    svg.querySelector('path[fill="#77a568"]').outerHTML = [
      null,
      leaf,
      leaf + flower,
      cap,
      cap + stars,
      nightCap + scarf,
      crown + bow,
    ][idx];
  return svg.outerHTML;
}
function growthCard() {
  const { idx, n, label, remaining } = grown();
  return `<section class="growth">${mascot(true)}<div><small>全コース累計 ${n}問　・　成長 ${idx + 1} / ${stages.length}</small><h2>${label}</h2><small>${remaining ? 'あと' + remaining + '問で次の姿に' : '一番大きく育ちました！'}</small><a class="album-link" href="#album">成長アルバムを見る</a></div></section>`;
}

function owlAlbum() {
  const {idx,n,remaining} = grown();
  frame(`<article class="guide album">
    <small>全コースの累計 ${n}問</small>
    <h1>フクロウの成長アルバム</h1>
    <figure aria-live="polite"></figure>
    <div class="album-heading"><h2>これまでの姿</h2><span>${idx+1} / ${stages.length}</span></div>
    <div class="owl-shelf" role="group" aria-label="成長した姿を選ぶ">
    ${stages.map(([limit,name],i) => i<=idx ?
      `<button aria-pressed="false" onclick="chooseOwl(${i})">
        ${mascot(true,i)}<b>${name}</b><small>${limit}問</small>
      </button>` :
      `<button disabled><svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        <path d="M21 27V20A11 11 0 0 1 43 20V27"/><rect x="15" y="26" width="34" height="27" rx="8"/>
        <circle cx="32" cy="37" r="2.5" fill="currentColor"/><path d="M32 40V43"/>
        </svg><b>お楽しみ</b><small>${limit}問</small>
      </button>`).join('')}
    </div>
    <p class="growth-tip">${remaining ? 'あと'+remaining+'問で次の姿に。' : 'すべての姿がそろいました！'} 復習や「わからない」も1問です。お休みしても、育った姿はそのままです。</p>
    <button class="back" onclick="home(1)">学習記録に戻る</button>
  </article>`,3);
  chooseOwl(idx, false);
}
function chooseOwl(index, reveal = true) {
  if (!Number.isInteger(index) || index < 0 || index > grown().idx) return;
  const [limit, name, words] = stages[index];
  const scene = document.querySelector('.album figure');
  scene.innerHTML = `<div class="portrait scene-${index}">${mascot(false,index)}</div>
    <figcaption><small>${limit ? '累計 '+limit+'問' : '最初の姿'}</small>
      <h2>${name}のフクロウ</h2>
      <p>${words}</p>
    </figcaption>`;
  document.querySelectorAll('.owl-shelf button').forEach((el,i)=>{
    if(!el.disabled)el.setAttribute('aria-pressed',String(i===index));
  });
  if (reveal && scene.getBoundingClientRect().top < 0) scene.scrollIntoView({block:'nearest'});
}
