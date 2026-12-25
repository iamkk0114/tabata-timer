import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILTIN, GROUPS, GEARS } from '../js/exercises.js';
import { samplePlans, missingSamples, sanitise } from '../js/store.js';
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
test('各器材的動作數量', () => {
  assert.deepEqual(GEARS.map((g) => BUILTIN.filter((x) => x.gear === g).length), [25, 6, 6, 8]);
});
test('範例套餐的動作都存在', () => {
  const ids = new Set(BUILTIN.map((x) => x.id));
  for (const p of samplePlans()) for (const i of p.items) assert.ok(ids.has(i), i);
});
test('高強度心肺總長 6:50', () => {
  assert.equal(totalSeconds(samplePlans().find((p) => p.name === '高強度心肺')), 410);
});
test('加回範例只補缺的，不重複', () => {
  const all = samplePlans();
  assert.deepEqual(missingSamples(all), []);
  assert.deepEqual(missingSamples(all.slice(0, 3)).map((p) => p.name), ['高強度心肺']);
});
test('存壞的資料會補回預設，不會拋錯', () => {
  assert.deepEqual(sanitise(null).plans, []);
  const [p] = sanitise({ plans: [{ id: 'x', work: 'abc', rounds: 999, items: ['squat', '不存在'] }, null, 5] }).plans;
  assert.equal(p.work, 5);
  assert.equal(p.rounds, 20);
  assert.equal(p.rest, 10);
  assert.deepEqual(p.items, ['squat']);
});
test('sw.js 是最新的（不是的話跑 npm run build）', () => {
  assert.equal(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), render());
});
