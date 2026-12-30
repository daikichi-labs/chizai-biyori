'use strict';

function activityChart(w) {
  const maximum = Math.max(...w.columns.map(c=>c.n),1);
  const [start] = w.columns, end = w.columns.at(-1);
  return `<div class="week-label"><b>1日ごとの回答数</b><span>${start.month}/${start.d} 〜 ${end.month}/${end.d}</span></div>
    <ol class="week-chart">${w.columns.map(({month,d,weekday,n},i) =>
      `<li ${i===6?'aria-current="date"':''} aria-label="${month}月${d}日 ${n}問">
        <b>${n}</b><div><span style="height:${Math.max(n ? 4 : 0,100*n/maximum)}%"></span></div>
        <small>${i===6 ? '今日' : weekday}</small></li>`
    ).join('')}</ol>`;
}
function recapRows(rows) {
  return `<table><thead><tr><th scope="col">種類</th><th scope="col">正解 / 回答</th><th scope="col">正答率</th></tr></thead>
    <tbody>${rows.map(({name,attempts,correct}) =>
      `<tr><th scope="row">${esc(name)}</th><td>${correct} / ${attempts}</td><td>${attempts ? Math.round(100*correct/attempts)+'%' : '—'}</td></tr>`).join('')}</tbody>
  </table>`;
}
function recapNext() {
  const pool = coursePool();
  const now = Date.now();
  const { due, seen, total } = LearningCore.stats(pool,s.h,now);
  const [first] = LearningCore.select(pool,s.h,size,now,'review');
  let note, button;
  if (s.run) {
    note = `前回は${position(s.run)}まで進みました。次もそのまま続けられます。`;
    button = '<button class="primary" onclick="quiz()">中断した問題を続ける</button>';
  } else if (due) {
    note = `「${esc(byId.get(first).topic)}」から復習してみましょう。復習の目安を迎えた問題が${due}問あります。`;
    button = `<button class="primary" onclick="start(-1,'review')">復習を優先して3問</button>`;
  } else if (seen < total) {
    note = seen ? '今すぐ復習する問題はありません。時間があれば、新しい論点にも触れてみましょう。' : 'まずは気軽に3問。1問で中断しても、続きから学べます。';
    button = '<button class="primary" onclick="start(-1)">3問はじめる</button>';
  } else {
    note = 'この範囲の全問に挑戦しました。次の復習の時期まで、ひと休みしても大丈夫です。';
    button = '<a href="#course">ほかのコースを選ぶ</a>';
  }
  return `<section class="recap-next"><small>${Courses.name(s.scope)}</small><h2>次の3問</h2>
    <p>${note}</p>${button}</section>`;
}
function recapPage() {
  const report = StudyReport.summarize(items,subjects,s.h,s.days);
  const w = report.week;
  const note = !w.active
    ? '1問でも答えれば、ここに記録が残ります。'
    : w.active === 1
      ? 'ひと息つけた時間を、学びに使えましたね。'
      : `7日間で${w.active}日。何度も戻ってきて、学びを重ねていますね。`;
  frame(`<article class="guide recap">
    <div class="guide-intro">${mascot(true)}
      <small>全コース ・ 直近7日間</small><h1>学習のふり返り</h1>
      <p>${note}</p></div>
    <div class="totals"><span>学習日数<b>${w.active}日</b></span><span>回答<b>${w.n}問</b></span><span>正解<b>${w.ok}問</b></span></div>
    ${activityChart(w)}
    <p class="confidence-counts">自信なし ${w.unsure}問　・　わからない ${w.unknown}問</p>
    <h2>問題の種類別の成績</h2>
    <p>全コースの累計です。解き直した回数も含みます。応用事例のうち、判例は別の行にまとめました。</p>
    ${recapRows(report.byType)}
    <small>カレンダーの記録開始前の回答は累計だけに含まれます。</small>
    ${recapNext()}
    ${report.total.attempts?`<details class="share-report">
      <summary>共有用の集計を確認する</summary>
      <p>下の数字を誰かに伝えたいときだけコピーできます。メモ・問題番号・学習日時は含みません。自動送信はありません。</p>
      <textarea readonly aria-label="コピーする集計" rows="9">${esc(StudyReport.share(report))}</textarea>
      <button onclick="copyReport(this)">この集計をコピー</button>
      <p role="status"></p>
    </details>`:''}
    <button class="back" onclick="home(1)">学習記録に戻る</button>
    </article>`,3);
}
async function copyReport(button) {
  const box = button.previousElementSibling, status = button.nextElementSibling;
  try {
    await navigator.clipboard.writeText(box.value);
    status.textContent = 'コピーしました。';
  } catch {
    box.focus();
    box.select();
    status.textContent = '枠内の文章を選択し、端末のメニューでコピーしてください。';
  }
}
