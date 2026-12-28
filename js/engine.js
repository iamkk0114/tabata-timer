// 計時核心：不碰 DOM，方便測試。

export const LIMITS = {
  work: { min: 5, max: 600, step: 5 },
  rest: { min: 0, max: 600, step: 5 },
  rounds: { min: 1, max: 20, step: 1 },
  roundRest: { min: 0, max: 600, step: 5 },
  prep: { min: 0, max: 60, step: 5 },
};

export function clampField(field, value) {
  const { min, max } = LIMITS[field];
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

// 每個動作的休息接在它後面。最後一個動作後面是輪間休息或結束，
// 所以它自己的休息只有在「還有下一輪、但輪間休息是 0」時才用到。
export const restUsed = (plan, i) => i < plan.items.length - 1 || (plan.rounds > 1 && plan.roundRest === 0);

// 把套餐攤平成一段一段的時間。最後一個動作後面不再休息。
export function buildTimeline(plan) {
  const segs = [];
  const count = plan.items.length;
  if (!count) return segs;
  if (plan.prep > 0) segs.push({ type: 'prep', dur: plan.prep, item: 0, round: 1 });
  for (let round = 1; round <= plan.rounds; round++) {
    for (let item = 0; item < count; item++) {
      segs.push({ type: 'work', dur: plan.items[item].work, item, round });
      const lastItem = item === count - 1;
      if (lastItem && round === plan.rounds) break;
      const next = lastItem ? { item: 0, round: round + 1 } : { item: item + 1, round };
      // 休息段記的是「下一個動作」，畫面和語音才好預告。
      if (lastItem && plan.roundRest > 0) segs.push({ type: 'roundRest', dur: plan.roundRest, ...next });
      else if (plan.items[item].rest > 0) segs.push({ type: 'rest', dur: plan.items[item].rest, ...next });
    }
  }
  return segs;
}

export const totalSeconds = (plan) => buildTimeline(plan).reduce((s, x) => s + x.dur, 0);

export function formatTime(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// 用時間戳記推算進度，不靠「每秒減一」，所以畫面被系統凍結再回來也不會慢掉。
export class Session {
  constructor(plan, now = () => Date.now()) {
    this.plan = plan;
    this.segs = buildTimeline(plan);
    this.now = now;
    this.state = 'idle'; // idle | running | paused | done
    this.idx = 0;
    this.segStart = 0;
    this.pausedMs = 0;
    this.onEnter = () => {}; // 進入新的一段
    this.onState = () => {}; // 開始、暫停、完成
  }

  get seg() { return this.segs[this.idx]; }

  get elapsedMs() {
    if (this.state === 'idle') return 0;
    if (this.state === 'done') return this.seg.dur * 1000;
    const ms = this.state === 'paused' ? this.pausedMs : this.now() - this.segStart;
    return Math.min(this.seg.dur * 1000, Math.max(0, ms));
  }

  get remainingMs() { return this.seg.dur * 1000 - this.elapsedMs; }

  get totalRemainingMs() {
    if (this.state === 'done') return 0;
    return this.remainingMs + this.segs.slice(this.idx + 1).reduce((s, x) => s + x.dur * 1000, 0);
  }

  start() {
    if (!this.segs.length) return;
    this.idx = 0;
    this.pausedMs = 0;
    this.segStart = this.now();
    this.#setState('running');
    this.onEnter(this.seg);
  }

  pause() {
    if (this.state !== 'running') return;
    this.tick();
    if (this.state !== 'running') return;
    this.pausedMs = this.elapsedMs;
    this.#setState('paused');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.segStart = this.now() - this.pausedMs;
    this.#setState('running');
  }

  tick() {
    if (this.state !== 'running') return;
    let moved = false;
    while (this.now() - this.segStart >= this.seg.dur * 1000) {
      if (this.idx === this.segs.length - 1) return this.#setState('done');
      this.segStart += this.seg.dur * 1000;
      this.idx++;
      moved = true;
    }
    if (moved) this.onEnter(this.seg);
  }

  next() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.idx === this.segs.length - 1) return this.#setState('done');
    this.#jump(this.idx + 1);
  }

  // 動作做超過 3 秒：從頭做這個動作。否則回到上一個動作。
  prev() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    let target = this.idx;
    if (!(this.seg.type === 'work' && this.elapsedMs > 3000)) {
      do target--; while (target > 0 && this.segs[target].type !== 'work');
    }
    this.#jump(Math.max(0, target));
  }

  #jump(i) {
    this.idx = i;
    this.pausedMs = 0;
    this.segStart = this.now();
    this.onEnter(this.seg);
  }

  #setState(s) {
    this.state = s;
    this.onState(s);
  }
}
