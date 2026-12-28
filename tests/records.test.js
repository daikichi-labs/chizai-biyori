'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const records = require('../src/records');
const core = require('../vendor/dle/learning-core');
const byId = new Map([0, 1, 2, 3, 4, 5].map((id) => [id, { id, subject: id % 2 }]));
const parse = (data) => records.read(data, byId, 2, 3);
const legacy = {
  h: { 0: { n: 1, ok: 0, t: 20, due: 20, streak: 0 } },
  run: {
    ids: [0, 1, 2],
    cat: -1,
    orders: [
      [2, 1, 3],
      [1, 3, 2],
      [3, 1, 2],
    ],
    pos: 0,
    answers: [2],
  },
  showLaw: true,
  counts: [0, 2, 0, 1],
};

test('以前の記録・途中の回答を保ち、メモとカレンダーは空で開始', () => {
  const state = parse(legacy);
  assert.deepEqual(state, { ...records.empty(), ...legacy });
  assert.equal(core.grade(state.run, state.h, 1), null);
  assert.deepEqual(parse(JSON.parse(records.serialize(state))), state);
  assert.equal(parse({ ...legacy, h: { 0: { n: 2, ok: 1, due: 5000, streak: 1 } } }).h[0].t, 5000);
});

test('バックアップで中断位置、全選択肢順、メモ・しおり・定着・日別記録を維持', () => {
  const state = records.empty();
  state.run = { ...core.createRun([0, 2, 4]), cat: 0, mode: 'notes', startStage: 1 };
  state.showLaw = true;
  state.days = { '2024-02-29': { n: 3, ok: 1, unsure: 1, unknown: 1 } };
  state.bookmarks = [4, 0];
  state.memos = { 0: '気づき\n<内容> & "テスト"' };
  for (const [idx, k] of [1, 3, 4].entries()) {
    const result = core.grade(state.run, state.h, k, idx === 1);
    state.h[result.id] = result.entry;
    state.run = result.run;
    const packed = JSON.parse(records.serialize(state));
    assert.equal(packed.format, 'chizai-biyori/1');
    assert.deepEqual(parse(packed), state);
    if (idx < 2) state.run = core.advance(state.run);
  }
});

test('バックアップの形式・ID・日付・点数・ユーザー入力を検査', () => {
  const run = legacy.run;
  for (const bad of [
    {},
    null,
    [],
    { format: 'newer', ...legacy },
    { version: 1, ...legacy },
    { ...legacy, h: null },
    ...[
      { run: { ...run, mode: '<script>' } },
      { run: { ...run, cat: 0 } },
      { run: { ...run, pos: 3 } },
      { run: { ...run, ids: [1, 2, 99] } },
      { run: { ...run, flags: { 0: 'true' } } },
      { run: { ...run, gains: 'not-an-array' } },
      { run: { ...run, orders: [[], [], []] } },
      { counts: [0, 0, 0] },
      { counts: [0, 0, -1, 0] },
      { showLaw: 'true' },
      { h: { '00': legacy.h[0] } },
      { h: { 11: legacy.h[0] } },
      { h: { 0: { ...legacy.h[0], ok: 2 } } },
      { h: { 0: { ...legacy.h[0], last: 'bad' } } },
      { h: { 0: { ...legacy.h[0], n: 0 } } },
      { bookmarks: [1, 1] },
      { bookmarks: ['0'] },
      { bookmarks: [9] },
      { memos: { 0: 'a'.repeat(501) } },
      { memos: { 4: 9 } },
      { memos: { 999: 'test' } },
      { days: { '2025-02-29': { n: 1, ok: 1 } } },
      { days: { '2025-03-01': { n: 1, ok: 1, unknown: 1 } } },
      { days: { '2024-02-29': { n: 1, ok: 0, unsure: 1, unknown: 1 } } },
      { days: { '2025-03-01': { n: 1, ok: '<script>' } } },
      { memos: JSON.parse('{"__proto__":"x"}') },
    ].map((patch) => ({ ...legacy, ...patch })),
  ])
    assert.throws(() => parse(bad), JSON.stringify(bad));
  assert.equal({}.polluted, undefined);
  assert.deepEqual(parse({ ...legacy, alien: 'data' }), { ...records.empty(), ...legacy });
});
