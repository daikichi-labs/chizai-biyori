'use strict';

// Read the existing aggregates. No event log, account or tracking identifier.
// A day is a local calendar date (including across DST and year boundaries).
const StudyReport = (() => {
  const core = typeof module === 'undefined' ? LearningCore : require('../vendor/dle/learning-core');
function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
  function week(days, today) {
    const result = { columns: [], active: 0, n: 0, ok: 0, unsure: 0, unknown: 0 };
    for (let offset = 6; offset >= 0; --offset) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset, 12);
      const month = date.getMonth() + 1;
      const d = date.getDate();
      const key = dayKey(date);
      const row = days[key];
      result.columns.push({ month, d, weekday: '日月火水木金土'[date.getDay()], n: row?.n || 0 });
      if (!row?.n) continue;
      result.active++;
      for (const k of ['n','ok','unsure','unknown']) result[k] += row[k] || 0;
    }
    return result;
  }
  function summarize(items, subjects, history, days, today = new Date()) {
    const stats = (rows) => core.stats(rows,history,today.getTime());
    const byField = subjects.map(({name},i) => ({name,...stats(items.filter(q => q.subject === i))}));
    const types = {basic:'基礎',standard:'標準',case:'応用事例（架空）',judgment:'最高裁判例'};
    const byType = Object.entries(types).map(([type,name]) => ({
      name, ...stats(items.filter(q => (q.judgment ? 'judgment' : q.level) === type))
    }));
    return { week: week(days,today), total: stats(items), byType, byField };
  }
  // Construct a human-readable allowlist. Never serialize the input state.
  function share({week:w,total:t,byField,byType}) {
    const section = (title,rows) => [
      title, ...rows.filter(r=>r.attempts).map(r=>`${r.name}　${r.attempts}問中${r.correct}問正解`)
    ];
    if (!t.attempts) return '';
    return [
      '知財びより　全コースの集計',
      `直近7日間　学習${w.active}日、${w.n}問中${w.ok}問正解`,
      `自信なし ${w.unsure}問、わからない ${w.unknown}問`,
      `累計　${t.attempts}問中${t.correct}問正解`,
      `挑戦した問題 ${t.seen}問、定着 ${t.learned}問`,
      ...section('【種類別・累計】',byType),
      ...section('【分野別・累計】',byField)
    ].join('\n');
  }
  return Object.freeze({ summarize, share, week, dayKey });
})();
if (typeof module !== 'undefined') module.exports = StudyReport;
