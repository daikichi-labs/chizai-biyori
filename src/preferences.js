'use strict';

// Keep all quiz entry points on the same pool, including fill-in questions.
function inCourse(q) {
  return Courses.accepts(q, s.scope);
}
function coursePool(cat = -1) {
  return (cat === -1 ? studyOrder : groups[cat] || []).filter(inCourse);
}
function coursePins() {
  return s.bookmarks.filter((id) => inCourse(byId.get(id)));
}
function courseOptions() {
  return subjects
    .map(({ name }, i) => coursePool(i).length ? `<option value="${i}">${name}</option>` : '')
    .join('');
}
function courseLink(compact = false) {
  if (compact && s.scope === Courses.initial) return '';
  return `<a href="#course" class="course-link${compact ? ' compact' : ''}">
    <span>${icon(4)}<span><small>コース・難易度</small><b>${Courses.name(s.scope)}</b></span></span>
    <span>変更${icon(8)}</span></a>`;
}
function remainingSets() {
  const keys = Object.keys(s.paused);
  if (!keys.length) return '';
  return `<details class="other-sets"><summary>別のコースで中断中（${keys.length}件）</summary>
    ${keys.map((key) => `<button onclick="applyCourse('${key}',true)">
      <span>${Courses.name(key)}<small>${position(s.paused[key])}から再開</small></span>${icon(8)}
      </button>`).join('')}</details>`;
}
function position(r) {
  return `${r.pos + 1}問目${r.answers[r.pos] ? 'の解説' : ''}`;
}
function estimatedTime(key) {
  return key.endsWith(':case') ? '目安 3〜5分' : '約 2 分';
}
function courseSettings(preset = '') {
  // A shared link selects a preview only. A tap is required before saving it.
  const [track, level] = (preset || s.scope).split(':');
  const focus = !!preset;
  const judicial = preset === Courses.judgments;
  const heading = judicial ? '最高裁判例を3問' : focus ? '特許法と著作権法' : 'コース・難易度';
  const lead = judicial
    ? '特許法と著作権法の判例から、最高裁が判断の決め手にした事実を考えます。解説から判決文も読めます。'
    : focus ? 'どの事実が決め手になる？　短い事例を3問解いて、条文と照らし合わせてみましょう。'
    : '途中の3問は設定ごとに保存され、続きから再開できます。';
  const desc = {
    all: '商標法や意匠法など、知財を幅広く。',
    duo: '司法試験・予備試験の知財を学ぶ方に。',
    judgments: '特許法と著作権法の判例だけを解く応用コース。',
    mix: '基礎から事例まで',
    basic: '用語や原則を確認',
    standard: '要件と例外を区別',
    case: '事例で判断',
  };
  function radios(entries, field, selected) {
    return Object.entries(entries).map(([key, label]) => `<label>
      <input type="radio" name="${field}" value="${key}" ${key === selected ? 'checked' : ''}>
      <span><b>${label}</b><small>${desc[key]}</small></span>
    </label>`).join('');
  }
  const choices = `<fieldset><legend>コース</legend>${radios(Courses.tracks, 'track', track)}</fieldset>
    <fieldset class="levels"><legend>難易度</legend>${radios(Courses.levels, 'level', level)}</fieldset>`;
  frame(`<article class="settings guide">
    <div class="settings-head${focus ? ' guide-intro' : ''}">${mascot(true)}<small>${focus ? '知財びよりのおすすめ' : '学びたい範囲を選ぶ'}</small>
      <h1>${heading}</h1>
      <p>${lead}</p>
    </div>
    <form id="preferences" onchange="previewCourse()" onsubmit="event.preventDefault();applyCourse(selectedCourse(),true)">
      ${focus ? `<details class="picker"><summary>コース・難易度を変更</summary>${choices}</details>` : choices}
      <div id="scopeInfo" role="status"></div>
      <button class="primary" type="submit"></button>
      <button type="button" class="secondary" onclick="applyCourse(selectedCourse(),false)">設定を保存してホームへ</button>
      <button type="button" class="back" onclick="home()">変更せず戻る</button>
    </form>
    ${focus ? '<p class="choice-note">選んだ設定はこのブラウザに保存します。ほかのコースの途中の問題や記録も残ります。</p>' : ''}
    ${judicial ? judgmentList() : ''}
    <p class="editorial">難易度はアプリ独自の目安です。試験の過去問や論文の採点は含みません。<a href="#sources">教材の出典と作り方</a></p>
  </article>`, 3);
  previewCourse();
}
function selectedCourse() {
  const form = document.querySelector('#preferences').elements;
  if (form.track.value === 'judgments') return Courses.judgments;
  return form.track.value + ':' + form.level.value;
}
function previewCourse() {
  const key = selectedCourse();
  document.querySelector('#preferences .levels').hidden = key === Courses.judgments;
  const rows = items.filter((q) => Courses.accepts(q, key));
  const run = key === s.scope ? s.run : s.paused[key];
  const { seen } = LearningCore.stats(rows, s.h);
  const progress = run ? `中断した${position(run)}から` : `挑戦済み ${seen}問`;
  document.getElementById('scopeInfo').innerHTML =
    `<span class="selected-name">${Courses.name(key)}</span><b>全${rows.length}問</b> ・ ${progress} <small>1回3問　${estimatedTime(key)}</small>`;
  const btn = document.querySelector('#preferences .primary');
  btn.disabled = rows.length < size;
  btn.innerHTML = (run ? 'このコースを再開する' : 'この設定で3問はじめる') + icon(7);
}
function applyCourse(key, begin) {
  if (s.scope !== key) {
    Object.assign(s, Courses.change(s, key));
    save();
  }
  if (!begin) return home();
  if (s.run) return quiz();
  start(-1);
}
