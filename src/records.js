'use strict';
// A backup contains personal progress only, never the answer bank or executable markup.
const Records = (() => {
  const core =
    typeof module === 'undefined' ? LearningCore : require('../vendor/dle/learning-core');
  const courses = typeof module === 'undefined' ? Courses : require('./courses');
  const format = 'chizai-biyori/1';
  const object = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const count = (x) => Number.isSafeInteger(x) && x >= 0;
  function expect(ok, label) {
    if (!ok) throw Error(label + 'を確認してください。');
  }
  function empty() {
    return {
      h: {},
      run: null,
      scope: courses.initial,
      paused: {},
      counts: [0, 0, 0, 0],
      showLaw: false,
      days: {},
      bookmarks: [],
      memos: {},
    };
  }
  function picked(obj, fields) {
    return Object.fromEntries(fields.filter((k) => Object.hasOwn(obj, k)).map((k) => [k, obj[k]]));
  }
  function read(data, byId, subjectCount, size) {
    expect(
      object(data) &&
        object(data.h) &&
        Object.hasOwn(data, 'run') &&
        (data.format === format ||
          (!Object.hasOwn(data, 'format') && !Object.hasOwn(data, 'version'))),
      '知財びよりの記録ファイル',
    );
    const state = empty();
    const known = (key) => String(Number(key)) === key && byId.has(Number(key));
    for (const [key, h] of Object.entries(data.h)) {
      expect(known(key) && object(h), '問題ID');
      // Some early builds did not persist a separate answer timestamp.
      const row = {
        t: h.due,
        ...picked(h, ['n', 'ok', 't', 'streak', 'due', 'since', 'last', 'learned', 'choice']),
      };
      expect(core.validHistory(row) && row.n > 0, '回答履歴');
      state.h[key] = row;
    }
    if (data.scope !== undefined) {
      expect(courses.keys.includes(data.scope), '学習コース');
      state.scope = data.scope;
    }
    function readRun(r, key) {
      expect(
        core.validRun(r, byId, size) &&
          r.ids.length === size &&
          r.pos < size &&
          Number.isInteger(r.cat) &&
          r.cat >= -1 &&
          r.cat < subjectCount &&
          r.ids.every((id) => courses.accepts(byId.get(id), key)) &&
          (r.cat < 0 || r.ids.every((id) => byId.get(id).subject === r.cat)) &&
          (r.mode == null || ['mix', 'new', 'review', 'notes'].includes(r.mode)) &&
          (r.startStage == null || count(r.startStage)),
        '中断したセット',
      );
      return picked(r, [
        'ids',
        'cat',
        'mode',
        'pos',
        'answers',
        'orders',
        'flags',
        'unsure',
        'recovered',
        'gains',
        'startStage',
      ]);
    }
    if (data.run !== null) state.run = readRun(data.run, state.scope);
    if (data.paused !== undefined) {
      expect(object(data.paused), '中断したコース');
      for (const [key, run] of Object.entries(data.paused)) {
        expect(courses.keys.includes(key) && key !== state.scope, '中断したコース');
        state.paused[key] = readRun(run, key);
      }
    }
    if (data.counts !== undefined) {
      expect(
        Array.isArray(data.counts) && data.counts.length === size + 1 && data.counts.every(count),
        'セット数',
      );
      state.counts = [...data.counts];
    }
    if (data.showLaw !== undefined) {
      expect(typeof data.showLaw === 'boolean', '原文の表示設定');
      state.showLaw = data.showLaw;
    }
    if (data.days !== undefined) {
      expect(object(data.days), 'カレンダー');
      for (const [key, row] of Object.entries(data.days)) {
        const date = new Date(key + 'T00:00:00Z');
        expect(
          /^\d{4}-\d{2}-\d{2}$/.test(key) &&
            Number.isFinite(date.getTime()) &&
            date.toISOString().startsWith(key) &&
            object(row),
          '日付',
        );
        const day = { unknown: 0, unsure: 0, ...picked(row, ['n', 'ok', 'unknown', 'unsure']) };
        expect(
          ['n', 'ok', 'unknown', 'unsure'].every((k) => count(day[k])) &&
            day.ok + day.unknown <= day.n &&
            day.unsure + day.unknown <= day.n,
          '日別記録',
        );
        state.days[key] = day;
      }
    }
    if (data.bookmarks !== undefined) {
      expect(
        Array.isArray(data.bookmarks) &&
          data.bookmarks.every((id) => byId.has(id)) &&
          new Set(data.bookmarks).size === data.bookmarks.length,
        'しおり',
      );
      state.bookmarks = [...data.bookmarks];
    }
    if (data.memos !== undefined) {
      expect(object(data.memos), 'メモ');
      for (const [key, value] of Object.entries(data.memos)) {
        expect(known(key) && typeof value === 'string' && value.length <= 500, 'メモの内容');
        if (value.trim()) state.memos[key] = value;
      }
    }
    return state;
  }
  function serialize(state) {
    return JSON.stringify({ format, savedAt: new Date().toISOString(), ...state }, null, 2);
  }
  return Object.freeze({ empty, read, serialize });
})();
if (typeof module !== 'undefined') module.exports = Records;
