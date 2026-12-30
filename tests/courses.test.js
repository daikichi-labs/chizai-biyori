'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const courses = require('../src/courses');
const core = require('../vendor/dle/learning-core');
const records = require('../src/records');
const subjects = ['patent', 'copyright', 'trademark', 'design', 'utility', 'competition'];
const groups = subjects.map((file, subject) =>
  courses.order(require('../data/' + file + '.json').map(({id,level,judgment}) => ({id,subject,level,judgment}))),
);
const ordered = courses.interleave(groups);
const byId = new Map(ordered.map((q) => [q.id, q]));
const pool = (key) => ordered.filter((q) => courses.accepts(q, key));
const read = (raw) => records.read(raw, byId, subjects.length, 3);
const copy = (state) => read(JSON.parse(records.serialize(state)));

test('全9設定に必要な問題を確保し、途中に欠番があっても対象分野を交互に出題', () => {
  assert.equal(courses.keys.length, 9);
  assert.deepEqual(ordered.slice(0, 6).map((q) => q.id), [0, 1, 2, 3, 52, 53]);
  assert.deepEqual(courses.interleave([[1, 3, 4], [], [2]]), [1, 2, 3, 4]);
  assert.equal(ordered.length, byId.size);
  for (const key of courses.keys) {
    const items = pool(key);
    const [track, difficulty] = key.split(':');
    const count = track === 'all' ? 6 : 2;
    assert.equal(new Set(items.map((q) => q.subject)).size, count);
    assert.equal(new Set(items.slice(0, count).map((q) => q.subject)).size, count);
    for (let i = 0; i < count; ++i) {
      const group = items.filter((q) => q.subject === i);
      assert.ok(group.length >= 3);
      if (difficulty !== 'mix') assert.ok(group.every((q) => q.level === difficulty));
      else assert.deepEqual(group.slice(0, 3).map((q) => q.level), ['basic', 'standard', 'case']);
    }
  }
  assert.equal(pool('judgments:case').filter((q) => q.id < 204).length, 12);
  assert.ok(pool('judgments:case').every((q) => q.judgment && q.level === 'case'));
  assert.ok(pool('duo:case').slice(0, 6).some((q)=>q.judgment));
  assert.equal(pool('duo:case').filter((q) => q.id < 192).length, 48);
  assert.equal(pool('duo:mix').filter((q) => q.id < 192).length, 96);
});

test('復習優先・新問・通常のどれでも別コースの誤答や重複問題は混ざらない', () => {
  for (const key of courses.keys) {
    const allowed = pool(key);
    const excluded = ordered.filter((q) => !courses.accepts(q, key));
    const h = Object.fromEntries(excluded.map(({id}) => [id,core.record(null,4,false,1)]));
    for (const mode of ['mix','review','new']) {
      const ids = core.select(allowed,h,3,99,mode);
      assert.equal(new Set(ids).size, 3);
      assert.ok(ids.every((id) => !h[id] && courses.accepts(byId.get(id),key)));
    }
    for (const {id} of allowed) h[id] = core.record(null, 2, false, 8);
    assert.deepEqual(core.select(allowed,h,3,99,'new'),[]);
    assert.deepEqual(core.select(allowed,h,3,99,'review'),allowed.slice(0,3).map((q) => q.id));
  }
});

test('9設定を往復しても、順序、解説、回答、共通の記録を維持して復元', () => {
  let state = records.empty();
  const saved = new Map();
  for (const key of courses.keys) {
    state = courses.change(state, key);
    assert.equal(state.run,null);
    const ids = core.select(pool(key),state.h,3,555);
    const run = { ...core.createRun(ids), cat:-1, mode:'mix', unsure:true };
    const result = core.grade(run,state.h,2,true,555);
    state.h[result.id] = result.entry;
    state.run = result.run;
    state.memos[result.id] = 'ここで中断';
    saved.set(key, result.run);
    state = copy(state);
    assert.equal(courses.change(state,key),state);
    assert.equal(Object.hasOwn(state.paused,key),false);
  }
  const before = structuredClone(state.h);
  for (const key of [...courses.keys].reverse()) {
    state = copy(courses.change(state,key));
    assert.deepEqual(state.run,saved.get(key));
    assert.equal(Object.keys(state.paused).length,courses.keys.length-1);
    assert.equal(core.grade(state.run,state.h,1),null);
    assert.equal(state.memos[state.run.ids[0]],'ここで中断');
  }
  assert.deepEqual(state.h,before);
});

test('知らないコース、範囲外のID、中断の重複、不正な一時保存を拒否', () => {
  const run = { ...core.createRun([0,1,2]), cat:-1, mode:'mix' };
  assert.throws(() => courses.change(records.empty(),'duo:bad'));
  assert.equal(courses.accepts(byId.get(1),'bad:mix'),false);
  for (const patch of [
    {scope:'judgments:mix'}, {scope:'judgments:case',run}, {scope:'all:unknown'}, {scope:[]}, {scope:null}, {scope:'duo:mix',run}, {scope:'all:case',run},
    {paused:{'duo:case':run}}, {paused:{'all:mix':run}}, {paused:{'duo:basic':null}},
    {paused:[]}, {paused:null}, {paused:{constructor:run}}, {paused:JSON.parse('{"__proto__":{}}')},
  ]) assert.throws(() => read({...records.empty(),...patch}));
  const old = read({h:{},run});
  assert.equal(old.scope,courses.initial);
  assert.deepEqual(old.paused,{});
  assert.deepEqual(old.run,run);
});
