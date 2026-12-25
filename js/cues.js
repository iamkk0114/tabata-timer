// 嗶聲、語音、螢幕保持亮著。
import { data } from './store.js';

let ctx = null;
let pending = null; // 這一段排好的嗶聲，暫停或跳過時整批取消

// 必須在使用者點按時呼叫，手機瀏覽器才准發聲。
export function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

function tone(at, freq, dur, bus) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.7, at + 0.012);
  g.gain.setValueAtTime(0.7, at + dur - 0.05);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export function cancelBeeps() {
  pending?.disconnect();
  pending = null;
}

// 先把倒數 3、2、1 和換段音排進音訊時鐘，畫面卡頓時聲音還是準的。
export function scheduleBeeps(remainingMs, nextType) {
  cancelBeeps();
  if (!ctx || !data.settings.beep) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  pending = ctx.createGain();
  pending.connect(ctx.destination);
  const end = ctx.currentTime + remainingMs / 1000;
  for (const s of [3, 2, 1]) if (remainingMs > s * 1000 - 50) tone(Math.max(ctx.currentTime, end - s), 880, 0.12, pending);
  if (nextType === 'work') tone(end, 1320, 0.45, pending);
  else if (nextType) tone(end, 587, 0.45, pending);
  else [784, 988, 1319].forEach((f, i) => tone(end + i * 0.18, f, i === 2 ? 0.6 : 0.16, pending));
}

// 換段音會跨過段落邊界，所以進入下一段時不切斷舊的，只放手讓它播完。
export const releaseBeeps = () => { pending = null; };

const synth = window.speechSynthesis;
const zhVoice = () => {
  const v = synth.getVoices();
  return v.find((x) => /^zh[-_](TW|Hant)/i.test(x.lang)) || v.find((x) => /^zh[-_]CN/i.test(x.lang)) || v.find((x) => /^zh/i.test(x.lang));
};

export function speak(text) {
  if (!synth || !data.settings.voice) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-TW';
  const voice = zhVoice();
  if (voice) u.voice = voice;
  synth.speak(u);
}
export const hush = () => synth?.cancel();

let lock = null, wantLock = false;
export const canKeepAwake = 'wakeLock' in navigator;
async function acquire() {
  if (!wantLock || lock || !canKeepAwake || document.visibilityState !== 'visible') return;
  try {
    const l = await navigator.wakeLock.request('screen');
    if (!wantLock) return void l.release();
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  } catch { /* 低電量模式等情況會被拒絕，計時照常 */ }
}
export function keepAwake(on) {
  wantLock = on;
  if (on) acquire();
  else { lock?.release(); lock = null; }
}
document.addEventListener('visibilitychange', acquire);
