import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILTIN, GROUPS, GEARS, FILTERS, matches } from '../js/exercises.js';
import { samplePlans, missingSamples, sanitise, addItem, applyTimeAfter } from '../js/store.js';
import { SOURCES, PAGES, sourcesOf } from '../js/sources.js';
import { totalSeconds } from '../js/engine.js';
import { render } from '../tools/build-sw.mjs';

test('每個內建動作都有說明和姿勢', () => {
  assert.equal(new Set(BUILTIN.map((x) => x.id)).size, BUILTIN.length);
  for (const x of BUILTIN) {
    assert.ok(GROUPS.includes(x.group), x.id);
    assert.ok(GEARS.includes(x.gear), x.id);
    assert.equal(x.gear !== '徒手', Boolean(x.fig.load), x.id); // 有器材就要畫出來
    assert.ok(x.tips.length >= 2 && x.mistake && x.fig.poses.length >= 2, x.id);
  }
});
test('每個內建動作都有參考來源，沒有多餘的來源', () => {
  assert.deepEqual(Object.keys(SOURCES).sort(), BUILTIN.map((x) => x.id).sort());
  for (const x of BUILTIN) for (const s of sourcesOf(x.id)) assert.ok(s.org && s.title && s.url.startsWith('https://'), x.id);
  const used = new Set(Object.values(SOURCES).flat().map(([key]) => key));
  assert.deepEqual(Object.keys(PAGES).filter((k) => !used.has(k)), []);
  assert.equal(new Set(Object.values(PAGES).map((p) => p[2])).size, Object.keys(PAGES).length);
});
test('各篩選的動作數量，伸展和關節活動不混進徒手', () => {
  assert.deepEqual(FILTERS.map((f) => BUILTIN.filter((x) => matches(x, f)).length), [73, 25, 6, 6, 8, 14, 14]);
});
test('範例套餐的動作都存在', () => {
  const ids = new Set(BUILTIN.map((x) => x.id));
  for (const p of samplePlans()) for (const x of p.items) assert.ok(ids.has(x.id), x.id);
});
test('高強度心肺總長 6:50', () => {
  assert.equal(totalSeconds(samplePlans().find((p) => p.name === '高強度心肺')), 410);
});
test('加回範例只補缺的，不重複', () => {
  const all = samplePlans();
  assert.deepEqual(missingSamples(all), []);
  assert.deepEqual(missingSamples(all.slice(0, 3)).map((p) => p.name), ['高強度心肺', '睡前伸展', '肩頸腰髖活動']);
});
test('存壞的資料會補回預設，不會拋錯', () => {
  assert.deepEqual(sanitise(null).plans, []);
  const [p] = sanitise({ plans: [{ id: 'x', work: 'abc', rounds: 999, items: ['squat', '不存在'] }, null, 5] }).plans;
  assert.equal(p.rounds, 20);
  assert.deepEqual(p.items, [{ id: 'squat', work: 5, rest: 10 }]);
});
test('舊版套餐轉成每個動作各自的秒數，總長不變；再讀一次結果相同', () => {
  const old = { id: 'o', name: '舊', prep: 10, work: 45, rest: 15, rounds: 2, roundRest: 30, items: ['squat', 'plank'] };
  const once = sanitise({ plans: [old] });
  assert.deepEqual(once.plans[0].items, [{ id: 'squat', work: 45, rest: 15 }, { id: 'plank', work: 45, rest: 15 }]);
  assert.equal(totalSeconds(once.plans[0]), 10 + 2 * (45 + 15 + 45) + 30);
  assert.deepEqual(sanitise(JSON.parse(JSON.stringify(once))), once);
});
test('新動作照抄上一個的秒數，之後各自獨立', () => {
  const p = { items: [] };
  const a = addItem(p, 'squat');
  assert.deepEqual([a.work, a.rest], [20, 10]);
  Object.assign(a, { work: 45, rest: 5 });
  const b = addItem(p, 'plank');
  assert.deepEqual([b.work, b.rest], [45, 5]);
  a.work = 60;
  assert.equal(b.work, 45);
  const undo = applyTimeAfter(p, a);
  assert.equal(b.work, 60);
  undo();
  assert.equal(b.work, 45);
});
test('sw.js 是最新的（不是的話跑 npm run build）', () => {
  assert.equal(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), render());
});
