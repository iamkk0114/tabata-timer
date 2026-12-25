import { startRouter, go, toast } from './dom.js';
import { homeView, planView } from './view-home.js';
import { editView, movesView } from './view-edit.js';
import { runView } from './view-run.js';
import { setSaveErrorHandler } from './store.js';

const routes = { '': homeView, plan: planView, edit: editView, moves: movesView, run: runView };
const app = document.getElementById('app');
let current = null, lastHash = null;

setSaveErrorHandler(() => toast('存不進這台裝置。可能是無痕模式，或儲存空間滿了。'));

startRouter(() => {
  const [, name = '', id] = location.hash.split('/');
  current?.destroy?.();
  current = null;
  const view = routes[name]?.(id);
  if (!view) return go('#/', { replace: true }); // 套餐已刪除或網址打錯
  const scroll = lastHash === location.hash ? scrollY : 0;
  current = view;
  app.replaceChildren(view.el);
  document.title = view.title;
  window.scrollTo(0, scroll);
  // 換頁後把焦點移到標題，螢幕報讀器才知道換了畫面
  if (lastHash !== null && lastHash !== location.hash) view.el.querySelector('h1')?.focus({ preventScroll: true });
  lastHash = location.hash;
  view.ready?.();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
