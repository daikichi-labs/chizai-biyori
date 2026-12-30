'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {week, summarize, share, dayKey} = require('../src/report');
const core = require('../vendor/dle/learning-core');

test('年をまたぐ直近7日間を端末の日付で集計し、範囲外・0問・旧形式を区別', () => {
  const days = {
    '2026-12-25': {n:11,ok:1},
    '2026-12-26': {n:2,ok:2},
    '2026-12-29': {n:0,ok:0},
    '2026-12-30': {n:4,ok:2,unsure:2,unknown:1},
    '2027-01-01': {n:1,ok:0,unsure:0,unknown:1},
    '2027-01-02': {n:10,ok:10}
  };
  const today = new Date(2027,0,1,0,1);
  const {columns, ...totals} = week(days,today);
  assert.deepEqual(totals,{active:3,n:7,ok:4,unsure:2,unknown:2});
  assert.deepEqual(columns.map(c=>c.n),[2,0,0,0,4,0,1]);
  assert.deepEqual(columns.map(c=>c.d),[26,27,28,29,30,31,1]);
  assert.equal(dayKey(today),'2027-01-01');
  assert.equal(today.getHours(),0);
  assert.equal(columns.at(-1).weekday,'金');
});

test('うるう日と夏時間をまたいでも同じ日を二重に数えない',()=>{
  assert.deepEqual(week({},new Date(2028,2,1)).columns.map(c=>c.d),[24,25,26,27,28,29,1]);
  const tz = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.deepEqual(week({},new Date(2026,2,10,0,1)).columns.map(c=>c.d),[4,5,6,7,8,9,10]);
    assert.deepEqual(week({},new Date(2026,10,2,23,59)).columns.map(c=>c.d),[27,28,29,30,31,1,2]);
  } finally {
    if(tz===undefined)delete process.env.TZ;
    else process.env.TZ=tz;
  }
});

test('全コースの判例・架空事例・基礎・標準を重複なく集計し、共有文を数字に限定',()=>{
  const today = new Date(2026,11,31);
  const materials = [
    {id:9991,subject:0,level:'basic'},
    {id:9992,subject:0,level:'standard'},
    {id:9993,subject:1,level:'case'},
    {id:9994,subject:1,level:'case',judgment:{title:'非公開判例名'}}
  ].map(q=>({...q,prompt:'非公開設問'}));
  const fields = [{name:'甲法'}, {name:'乙法'}];
  const answers = {
    9991:core.record(core.record(null,1,false,0),1,false,core.DAY),
    9993:core.record(null,1,true,core.DAY),
    9994:core.record(null,4,false,core.DAY),
  };
  const data = { '2026-12-31':{n:1,ok:0,unknown:1} };
  const values = [materials,fields,answers,data];
  const before = structuredClone(values);
  const report = summarize(...values,today);
  assert.deepEqual(values,before);
  assert.equal(report.total.learned,1);
  assert.equal(report.total.attempts,4);
  assert.equal(report.total.correct,3);
  assert.deepEqual(report.byType.map(r=>r.attempts),[2,0,1,1]);
  assert.deepEqual(report.byField.map(r=>r.attempts),[2,2]);
  assert.equal(share(summarize(materials,fields,{},{})),'');
  const preview = share({...report,memos:{9991:'非公開メモ'},answers,days:data});
  assert.match(preview,/累計　4問中3問正解/);
  assert.match(preview,/最高裁判例　1問中0問正解/);
  assert.doesNotMatch(preview,/非公開|[0-9]{4}|[{}]|http|memos|choice|since|12\/31/);
});
