import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimeline, totalSeconds, clampField, formatTime, restUsed, Session } from '../js/engine.js';

// 測試用：work、rest 套到每個動作；items 也可以直接給 { id, work, rest }
const plan = ({ work = 20, rest = 10, items = ['a', 'b'], ...o } = {}) => ({
  prep: 10, rounds: 1, roundRest: 60, ...o,
  items: items.map((x) => (typeof x === 'string' ? { id: x, work, rest } : x)),
});
const shape = (p) => buildTimeline(p).map((s) => `${s.type}:${s.item}:${s.round}`);
const run = (p) => {
  let t = 1e6;
  const s = new Session(p, () => t);
  const seen = [];
  s.onEnter = (x) => seen.push(`${x.type}:${x.item}`);
  return { s, seen, go: (ms) => { t += ms; s.tick(); } };
};

test('最後一個動作後面沒有休息，休息段指向下一個動作', () => {
  assert.deepEqual(shape(plan()), ['prep:0:1', 'work:0:1', 'rest:1:1', 'work:1:1']);
});
test('多輪之間用輪間休息', () => {
  assert.deepEqual(shape(plan({ rounds: 2, prep: 0 })), ['work:0:1', 'rest:1:1', 'work:1:1', 'roundRest:0:2', 'work:0:2', 'rest:1:2', 'work:1:2']);
});
test('輪間休息設 0 時改用一般休息；休息設 0 時直接接下一個', () => {
  assert.deepEqual(shape(plan({ rounds: 2, prep: 0, roundRest: 0, items: ['a'] })), ['work:0:1', 'rest:0:2', 'work:0:2']);
  assert.deepEqual(shape(plan({ prep: 0, rest: 0 })), ['work:0:1', 'work:1:1']);
});
test('標準 8 組是 3 分 50 秒加準備', () => {
  assert.equal(totalSeconds(plan({ prep: 0, items: Array(8).fill('a') })), 230);
  assert.equal(totalSeconds(plan({ items: [] })), 0);
});
test('數值範圍與時間格式', () => {
  assert.equal(clampField('work', 1), 5);
  assert.equal(clampField('rounds', 99), 20);
  assert.equal(clampField('rest', 'x'), 0);
  assert.equal(formatTime(65), '1:05');
});
test('暫停期間不走時間', () => {
  const { s, go } = run(plan());
  s.start(); go(4000); s.pause(); go(60000);
  assert.equal(s.remainingMs, 6000);
  s.resume(); go(1000);
  assert.equal(s.remainingMs, 5000);
});
test('背景凍結很久後回來，直接落在正確的那一段，只報一次', () => {
  const { s, seen, go } = run(plan());
  s.start(); go(45000);
  assert.equal(s.seg.type, 'work');
  assert.equal(s.seg.item, 1);
  assert.equal(s.remainingMs, 15000);
  assert.deepEqual(seen, ['prep:0', 'work:1']);
});
test('走完會完成，不會超出最後一段', () => {
  const { s, go } = run(plan());
  s.start(); go(999999);
  assert.equal(s.state, 'done');
  assert.equal(s.totalRemainingMs, 0);
});
test('上一個、下一個，暫停中也能用', () => {
  const { s, go } = run(plan());
  s.start(); s.next(); assert.equal(s.seg.type, 'work');
  go(5000); s.prev(); assert.equal(s.remainingMs, 20000); // 超過 3 秒：重做這個動作
  s.next(); s.next(); assert.equal(s.seg.item, 1);
  s.prev(); assert.equal(s.seg.item, 0); // 剛開始：回上一個動作
  s.pause(); s.next(); assert.equal(s.state, 'paused'); assert.equal(s.remainingMs, 10000);
  s.next(); s.next(); assert.equal(s.state, 'done');
});

test('每個動作用自己的秒數，休息接在自己後面', () => {
  const items = [{ id: 'a', work: 40, rest: 15 }, { id: 'b', work: 20, rest: 0 }, { id: 'c', work: 30, rest: 99 }];
  const durs = (o) => buildTimeline(plan({ prep: 0, items, ...o })).map((s) => s.dur);
  assert.deepEqual(durs(), [40, 15, 20, 30]);
  assert.deepEqual(durs({ rounds: 2, roundRest: 60 }), [40, 15, 20, 30, 60, 40, 15, 20, 30]);
  assert.deepEqual(durs({ rounds: 2, roundRest: 0 }), [40, 15, 20, 30, 99, 40, 15, 20, 30]);
  assert.equal(restUsed(plan({ items }), 2), false);
  assert.equal(restUsed(plan({ items, rounds: 2, roundRest: 0 }), 2), true);
});
