// 各畫面共用的零件
import { h, icon, openDialog, back } from './dom.js';
import { createFigure } from './figure.js';
import { buildTimeline, restUsed } from './engine.js';
import { sourcesOf } from './sources.js';

// 整個套餐的節奏：高的是運動，矮的是休息，寬度就是秒數
export function rhythm(plan) {
  const segs = buildTimeline(plan);
  const bars = segs.map((s) => h('i', { class: s.type === 'work' ? 'work' : 'rest', style: `flex-grow:${s.dur}` }));
  return { el: h('div', { class: segs.length > 60 ? 'rhythm dense' : 'rhythm', 'aria-hidden': 'true' }, bars), bars };
}

// 內建動作有圖；自訂動作顯示名稱第一個字
export function thumb(ex, opts) {
  if (ex.fig) return createFigure(ex, opts);
  return { svg: h('div', { class: 'figure-letter', 'aria-hidden': 'true' }, [...ex.name][0] ?? ''), stop() {} };
}

export function guide(ex) {
  return [
    ex.tips.length > 0 && h('ul', { class: 'tips' }, ex.tips.map((t) => h('li', null, t))),
    ex.mistake && h('p', { class: 'mistake' }, h('b', null, '常見錯誤：'), ex.mistake),
    !ex.tips.length && !ex.mistake && h('p', { class: 'mistake' }, '這個動作還沒寫說明。'),
  ].filter(Boolean);
}

// 參考來源只放在動作的說明視窗，計時畫面不放連結，免得誤觸離開
function sources(ex) {
  const list = sourcesOf(ex.id);
  return list.length > 0 && h('section', { class: 'sources' },
    h('h2', null, '參考來源'),
    h('ul', null, list.map((s) => h('li', null,
      h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `${s.org}：`, h('span', { lang: 'en' }, s.title)),
      s.note && h('small', null, s.note)))),
    h('p', { class: 'note' }, '說明是參考這些網頁整理的。點了會另開英文網頁，需要連網。'));
}

export function showExercise(ex, extra = () => []) {
  const pic = thumb(ex, { animate: true, wideGround: true });
  const dlg = openDialog(ex.name, (close) => [h('div', { class: 'demo' }, pic.svg), ex.gear && h('p', { class: 'gear' }, h('b', null, '器材：'), ex.gear), guide(ex),
    ex.group === '關節活動' && h('p', { class: 'note' }, '慢慢做，不用做到底。會痛、發麻或頭暈就停。有椎間盤突出、手腳麻或近期受傷，先問醫師或物理治療師。'),
    sources(ex), extra(close)]);
  dlg.addEventListener('close', () => pic.stop());
}

export const topBar = (title, ...actions) => h('header', { class: 'bar' },
  h('button', { type: 'button', class: 'btn-icon', 'aria-label': '返回', onclick: back }, icon('back')),
  h('h1', { tabindex: '-1' }, title), ...actions);

// 名稱底下的小字：器材、低衝擊
export const moveLabel = (ex) => {
  const notes = [ex.gear !== '徒手' && ex.gear, ex.low && '低衝擊'].filter(Boolean);
  return h('span', null, ex.name, notes.length > 0 && h('small', null, notes.join('，')));
};

// 數字前後用不換行空格，小螢幕只會在逗號後換行
export const itemTime = (x) => `運動\u00a0${x.work}\u00a0秒，${x.rest ? `休息\u00a0${x.rest}\u00a0秒` : '不休息'}`;

const range = (xs) => {
  const lo = Math.min(...xs), hi = Math.max(...xs);
  return lo === hi ? `${lo} 秒` : `${lo}–${hi} 秒`;
};
export const summary = (p) => {
  const parts = [`${p.items.length} 個動作`, `${p.rounds} 輪`];
  if (!p.items.length) return parts.join('，');
  parts.push(`運動 ${range(p.items.map((x) => x.work))}`);
  const rests = p.items.filter((_, i) => restUsed(p, i)).map((x) => x.rest);
  if (rests.some((r) => r > 0)) parts.push(`休息 ${range(rests)}`);
  return parts.join('，');
};
