'use strict';

// A scope is a course plus a difficulty. Only the interrupted sets are scoped.
// Answer history, notes, growth and the calendar belong to the learner.
const Courses = (() => {
  const tracks = Object.freeze({ all: '全6分野', duo: '特許法・著作権法', judgments: '最高裁判例' });
  const levels = Object.freeze({ mix: 'すべて', basic: '基礎', standard: '標準', case: '応用事例' });
  const initial = 'all:mix';
  const focus = 'duo:case';
  const judgments = 'judgments:case';
  const keys = Object.freeze(
    Object.keys(tracks).flatMap((track) => track === 'judgments'
      ? [judgments]
      : Object.keys(levels).map((level) => track + ':' + level)),
  );
  function name(key) {
    const [track, level] = key.split(':');
    return tracks[track] + ' ／ ' + (level === 'mix' ? '全難易度' : levels[level]);
  }
  function accepts(q, key) {
    if (!q || !keys.includes(key)) return false;
    const [track, level] = key.split(':');
    return (
      (track === 'all' || q.subject === 0 || q.subject === 1) &&
      (track !== 'judgments' || !!q.judgment) &&
      (level === 'mix' || level === q.level)
    );
  }
  function interleave(lists) {
    const result = [];
    const length = Math.max(0, ...lists.map((list) => list.length));
    for (let i = 0; i < length; i++)
      for (const list of lists) if (i < list.length) result.push(list[i]);
    return result;
  }
  // Round-robin across levels in each subject, then across subjects. A mixed
  // course reaches the new cases without having to finish every older question.
  function order(rows) {
    const atLevel = (level) => rows.filter((q) => q.level === level);
    const cases = atLevel('case').filter((q) => !q.judgment);
    const decisions = rows.filter((q) => q.judgment);
    // Spread the court cases through the course so a learner encounters
    // decisions early, even when they don't choose the dedicated track.
    const spacing = cases.length / (decisions.length || 1);
    decisions.forEach((q, i) => cases.splice(Math.floor((i + .5) * spacing) + i, 0, q));
    return interleave([atLevel('basic'), atLevel('standard'), cases]);
  }
  function change(state, key) {
    if (!keys.includes(key)) throw Error('学習コースが不正です。');
    if (state.scope === key) return state;
    const paused = { ...state.paused };
    if (state.run) paused[state.scope] = state.run;
    const run = paused[key] || null;
    delete paused[key];
    return { ...state, scope: key, run, paused };
  }
  return Object.freeze({ tracks, levels, initial, focus, judgments, keys, name, accepts, interleave, order, change });
})();
if (typeof module !== 'undefined') module.exports = Courses;
