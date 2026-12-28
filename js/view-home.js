import { h, icon, go, refresh, toast, openDialog } from './dom.js';
import * as store from './store.js';
import { totalSeconds, formatTime } from './engine.js';
import { rhythm, summary, itemTime, topBar, thumb, showExercise } from './parts.js';
import { startPlan, resumable } from './view-run.js';
import { canKeepAwake } from './cues.js';

let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
window.addEventListener('appinstalled', () => { installEvent = null; });

const startButton = (plan, cls = 'btn-main') => h('button', {
  type: 'button', class: cls, disabled: !plan.items.length,
  'aria-label': `開始 ${store.planName(plan)}`, onclick: () => startPlan(plan),
}, '開始');

function planMenu(plan) {
  const i = store.data.plans.indexOf(plan);
  openDialog(store.planName(plan), (close) => {
    const item = (label, run, disabled) => h('button', { type: 'button', class: 'menu-item', disabled, onclick: () => { close(); run(); } }, label);
    return h('div', { class: 'menu' },
      item('編輯', () => go(`#/edit/${plan.id}`)),
      item('複製', () => { store.duplicatePlan(plan); refresh(); toast('已複製套餐'); }),
      item('往上移', () => { store.movePlan(plan, -1); refresh(); }, i === 0),
      item('往下移', () => { store.movePlan(plan, 1); refresh(); }, i === store.data.plans.length - 1),
      item('刪除', () => {
        const undo = store.removePlan(plan);
        refresh();
        toast(`已刪除「${store.planName(plan)}」`, { label: '復原', run: () => { undo(); refresh(); } });
      }));
  });
}

function settings() {
  const { settings: s } = store.data;
  const toggle = (key, label) => h('label', { class: 'toggle' }, h('span', null, label),
    h('input', { type: 'checkbox', role: 'switch', checked: s[key], onchange: (e) => { s[key] = e.target.checked; store.save(); } }));
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openDialog('設定', (close) => [
    toggle('beep', '倒數嗶聲'),
    toggle('voice', '語音報動作名稱'),
    h('p', { class: 'note' }, '聽不到聲音時，先檢查音量。iPhone 也要關掉靜音模式。'),
    !canKeepAwake && h('p', { class: 'note' }, '這個瀏覽器不能讓螢幕保持亮著。運動前請先把手機的自動鎖定時間調長。'),
    !standalone && h('section', { class: 'install' },
      h('h2', null, '加到主畫面'),
      installEvent
        ? h('button', { type: 'button', class: 'btn-main', onclick: () => { installEvent.prompt(); installEvent = null; close(); } }, '安裝到這台裝置')
        : h('p', null, 'iPhone：用 Safari 開啟，點「分享」，再點「加入主畫面」。Android：用 Chrome 開啟，點右上角選單，再點「安裝應用程式」。')),
    h('button', { type: 'button', class: 'btn-line', onclick: () => {
      const n = store.restoreSamples();
      close();
      refresh();
      toast(n ? `已加回 ${n} 個範例套餐` : '範例套餐都還在，不用加回');
    } }, '加回範例套餐'),
    h('p', { class: 'note' }, '套餐只存在這台裝置。清除瀏覽器資料會一起刪掉。'),
  ]);
}

export function homeView() {
  const { plans } = store.data;
  const paused = resumable();
  const el = h('main', { class: 'page' },
    h('header', { class: 'home-head' },
      h('h1', { tabindex: '-1' }, 'TABATA 計時器'),
      h('nav', null,
        h('button', { type: 'button', class: 'btn-text', onclick: () => go('#/moves') }, '動作庫'),
        h('button', { type: 'button', class: 'btn-text', onclick: settings }, '設定'))),
    paused && h('div', { class: 'resume' },
      h('p', null, `「${store.planName(paused.plan)}」暫停中，還剩 ${formatTime(Math.ceil(paused.totalRemainingMs / 1000))}`),
      h('button', { type: 'button', class: 'btn-main', onclick: () => go(`#/run/${paused.plan.id}`) }, '回去繼續')),
    plans.length
      ? h('ul', { class: 'lanes' }, plans.map((p) => h('li', { class: 'lane' },
        h('a', { class: 'lane-link', href: `#/plan/${p.id}`, onclick: (e) => { e.preventDefault(); go(`#/plan/${p.id}`); } },
          h('h2', null, store.planName(p)),
          h('span', { class: 'time' }, formatTime(totalSeconds(p)))),
        rhythm(p).el,
        h('p', { class: 'lane-sum' }, p.items.length ? summary(p) : '還沒有動作'),
        h('div', { class: 'lane-actions' },
          p.items.length ? startButton(p) : h('button', { type: 'button', class: 'btn-main', onclick: () => go(`#/edit/${p.id}`) }, '加入動作'),
          h('button', { type: 'button', class: 'btn-icon', 'aria-label': `${store.planName(p)} 的更多操作`, onclick: () => planMenu(p) }, icon('more'))))))
      : h('p', { class: 'empty' }, '還沒有套餐。新增一個，挑幾個動作就能開始。'),
    h('button', { type: 'button', class: 'btn-line wide', onclick: () => go(`#/edit/${store.newPlan().id}`) }, '新增套餐'));
  return { el, title: 'TABATA 計時器' };
}

export function planView(id) {
  const plan = store.getPlan(id);
  if (!plan) return null;
  const el = h('main', { class: 'page has-dock' },
    topBar(store.planName(plan), h('button', { type: 'button', class: 'btn-text', onclick: () => go(`#/edit/${id}`) }, '編輯')),
    h('div', { class: 'plan-top' }, h('span', { class: 'time big' }, formatTime(totalSeconds(plan))), h('p', null, summary(plan)), rhythm(plan).el),
    h('ol', { class: 'moves' }, plan.items.map((x) => {
      const ex = store.getExercise(x.id);
      return h('li', null, h('button', { type: 'button', class: 'move', onclick: () => showExercise(ex) }, thumb(ex).svg, h('span', null, ex.name, h('small', null, itemTime(x)))));
    })),
    h('p', { class: 'note' }, '點動作看說明。覺得疼痛或頭暈就停下來。'),
    h('div', { class: 'dock' }, startButton(plan, 'btn-main wide')));
  return { el, title: store.planName(plan) };
}
