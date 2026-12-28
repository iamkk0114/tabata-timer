import { h, icon, go, back, announce } from './dom.js';
import * as store from './store.js';
import { Session, formatTime } from './engine.js';
import { rhythm, thumb, guide } from './parts.js';
import * as cues from './cues.js';

const PHASE = {
  prep: { label: '準備', color: '#F4C430' },
  work: { label: '運動', color: '#C23A22' },
  rest: { label: '休息', color: '#1D4F91' },
  roundRest: { label: '輪間休息', color: '#1D4F91' },
  done: { label: '完成', color: '#1F7A55' },
};
export const HOME_COLOR = '#1D4F91';
const setTheme = (c) => document.querySelector('meta[name=theme-color]').setAttribute('content', c);

let active = null; // 離開畫面時保留，回來可以接著做

function makeSession(plan) {
  const snap = structuredClone(plan); // 之後改套餐不影響進行中的這次
  const s = new Session(snap);
  s.moves = snap.items.map((x) => store.getExercise(x.id));
  return s;
}

export const resumable = () => (active?.state === 'paused' ? active : null);

export function startPlan(plan) {
  cues.unlockAudio();
  active = makeSession(plan);
  active.autostart = true;
  go(`#/run/${plan.id}`);
}

export function runView(id) {
  const plan = store.getPlan(id);
  if (active?.plan.id !== id || active.state === 'done') {
    if (!plan?.items.length) return null;
    active = makeSession(plan);
  }
  const s = active;
  const strip = rhythm(s.plan);
  const drain = h('div', { class: 'drain' });
  const place = h('p', { class: 'run-place' });
  const label = h('p', { class: 'run-label' });
  const digits = h('p', { class: 'digits', role: 'timer' });
  const name = h('h1', { class: 'run-name', tabindex: '-1' });
  const stage = h('div', { class: 'stage' });
  const tips = h('div', { class: 'run-tips' });
  const left = h('span', { class: 'run-left' });
  const main = h('button', { type: 'button', class: 'btn-round', onclick: toggle });
  const prev = h('button', { type: 'button', class: 'btn-skip', onclick: () => skip('prev') }, icon('prev'), '上一個');
  const next = h('button', { type: 'button', class: 'btn-skip', onclick: () => skip('next') }, '下一個', icon('next'));
  const el = h('main', { class: 'run' }, drain,
    h('header', { class: 'run-top' },
      h('button', { type: 'button', class: 'btn-text', onclick: back }, '離開'), place, left),
    h('div', { class: 'run-count' }, label, digits),
    h('div', { class: 'run-move' }, name, stage),
    tips, strip.el,
    h('div', { class: 'run-controls' }, prev, main, next));

  let pic = null, shown = null, jumped = false;

  function toggle() {
    cues.unlockAudio();
    if (s.state === 'idle') s.start();
    else if (s.state === 'paused') s.resume();
    else s.pause();
  }
  function skip(dir) {
    cues.unlockAudio();
    jumped = true;
    s[dir]();
    jumped = false;
    paint();
  }

  const beeps = () => {
    if (s.state === 'running') cues.scheduleBeeps(s.remainingMs, s.segs[s.idx + 1]?.type);
    else cues.cancelBeeps();
  };

  function describe() {
    const seg = s.seg, ex = s.moves[seg.item], phase = PHASE[seg.type];
    el.dataset.phase = seg.type;
    el.dataset.state = s.state;
    setTheme(phase.color);
    label.textContent = s.state === 'paused' ? `${phase.label}（已暫停）` : phase.label;
    place.textContent = `動作 ${seg.item + 1} / ${s.moves.length}` + (s.plan.rounds > 1 ? `，第 ${seg.round} / ${s.plan.rounds} 輪` : '');
    // 太長時在冒號後換行，不要把動作名稱切成兩半
    name.replaceChildren(...(seg.type === 'work' ? [ex.name] : [seg.type === 'prep' ? '第一個：' : '下一個：', h('span', null, ex.name)]));
    if (shown !== ex) {
      pic?.stop();
      pic = thumb(ex, { animate: true, wideGround: true });
      stage.replaceChildren(pic.svg);
      shown = ex;
    }
    // 運動中只留一句提醒；準備、休息、暫停時才看得完整說明
    const brief = seg.type === 'work' && s.state === 'running';
    tips.replaceChildren(...(brief ? (ex.tips[0] ? [h('p', { class: 'cue' }, ex.tips[0])] : []) : guide(ex)));
    strip.bars.forEach((b, i) => { b.className = `${s.segs[i].type === 'work' ? 'work' : 'rest'}${i < s.idx ? ' past' : i === s.idx ? ' now' : ''}`; });
    const label2 = s.state === 'running' ? '暫停' : s.state === 'paused' ? '繼續' : '開始';
    main.replaceChildren(icon(s.state === 'running' ? 'pause' : 'play'), label2);
    prev.disabled = next.disabled = s.state === 'idle';
  }

  function paint() {
    if (s.state === 'done') return;
    const sec = Math.ceil(s.remainingMs / 1000);
    const text = sec >= 100 ? formatTime(sec) : String(sec);
    if (digits.textContent !== text) {
      digits.textContent = text;
      digits.classList.toggle('long', text.length > 2);
      left.textContent = `剩 ${formatTime(Math.ceil(s.totalRemainingMs / 1000))}`;
    }
    drain.style.transform = `scaleY(${(s.remainingMs / (s.seg.dur * 1000)).toFixed(4)})`;
  }

  s.onEnter = (seg) => {
    // 自然換段：讓換段音播完。剛開始、跳段或從背景回來：舊的嗶聲作廢。
    if (jumped || s.idx === 0 || s.elapsedMs > 1500) cues.cancelBeeps();
    else cues.releaseBeeps();
    beeps();
    const ex = s.moves[seg.item].name;
    const say = { prep: `準備。第一個，${ex}`, work: ex, rest: `休息。下一個，${ex}`, roundRest: `第 ${seg.round - 1} 輪完成，休息。下一個，${ex}` }[seg.type];
    if (s.state === 'running') cues.speak(say);
    announce(say);
    describe();
  };
  s.onState = (state) => {
    if (state === 'done') return finish();
    cues.keepAwake(state === 'running');
    beeps();
    if (state === 'paused') cues.hush();
    describe();
    paint();
  };

  function finish() {
    cues.keepAwake(false);
    if (jumped) cues.cancelBeeps();
    cues.releaseBeeps();
    cues.speak('完成，辛苦了');
    announce('完成');
    pic?.stop();
    setTheme(PHASE.done.color);
    pic = thumb(store.getExercise('jumping-jack'), { animate: true, wideGround: true });
    el.dataset.phase = 'done';
    const title = h('h1', { tabindex: '-1' }, '完成');
    el.replaceChildren(
      h('div', { class: 'done-text' }, title, h('p', null, `${store.planName(s.plan)}，${s.moves.length} 個動作，${s.plan.rounds} 輪`)),
      h('div', { class: 'stage' }, pic.svg),
      h('div', { class: 'done-actions' },
        h('button', { type: 'button', class: 'btn-main wide', onclick: back }, '結束'),
        store.getPlan(id) && h('button', { type: 'button', class: 'btn-line wide', onclick: () => {
          cues.unlockAudio();
          active = makeSession(store.getPlan(id));
          active.autostart = true;
          go(`#/run/${id}`, { replace: true });
        } }, '再做一次')));
    title.focus();
  }

  // 邏輯用計時器（切到背景也會跑），畫面用 rAF
  const timer = setInterval(() => s.tick(), 100);
  let raf = 0;
  const frame = () => { s.tick(); paint(); raf = requestAnimationFrame(frame); };
  const onVisible = () => { if (document.visibilityState === 'visible' && s.state === 'running') { s.tick(); beeps(); paint(); } };
  const onKey = (e) => {
    if (e.target.closest?.('button') || s.state === 'done') return;
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') skip('next');
    else if (e.key === 'ArrowLeft') skip('prev');
  };
  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('keydown', onKey);

  describe();
  paint();
  raf = requestAnimationFrame(frame);

  return {
    el,
    title: store.planName(s.plan),
    ready() { if (s.autostart) { s.autostart = false; s.start(); } },
    destroy() {
      s.pause(); // 離開就暫停，首頁會出現「回去繼續」
      s.onEnter = s.onState = () => {};
      clearInterval(timer);
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('keydown', onKey);
      pic?.stop();
      if (s.state !== 'done') cues.cancelBeeps();
      cues.hush();
      cues.keepAwake(false);
      setTheme(HOME_COLOR);
    },
  };
}
