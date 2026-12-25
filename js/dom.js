// 小工具：建元素、換頁、提示訊息。文字一律走 textContent，不拼 HTML。
export function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  prev: 'M18 6l-8 6 8 6zM6 6v12',
  next: 'M6 6l8 6-8 6zM18 6v12',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `icon icon-${name}`);
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

let render = () => {};
export function startRouter(fn) {
  render = fn;
  window.addEventListener('popstate', () => render());
  render();
}
export function go(hash, { replace = false } = {}) {
  const depth = history.state?.depth ?? 0;
  if (replace) history.replaceState({ depth }, '', hash);
  else history.pushState({ depth: depth + 1 }, '', hash);
  render();
}
export const refresh = () => render();
export function back() {
  if (history.state?.depth > 0) history.back();
  else go('#/', { replace: true });
}

let toastTimer;
export function toast(text, action) {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  box.replaceChildren(h('span', null, text));
  if (action) {
    box.append(h('button', { type: 'button', class: 'btn-text', onclick: () => { box.replaceChildren(); action.run(); } }, action.label));
  }
  toastTimer = setTimeout(() => box.replaceChildren(), action ? 7000 : 3500);
}
export const announce = (text) => { document.getElementById('status').textContent = text; };

// 原生 <dialog>：焦點、Esc、返回手勢都由瀏覽器處理。關閉後移除。
export function openDialog(title, build, { closedby = 'any' } = {}) {
  const heading = h('h1', { id: 'dialog-title', tabindex: '-1', autofocus: true }, title);
  const dlg = h('dialog', { 'aria-labelledby': 'dialog-title', closedby });
  const close = () => dlg.close();
  dlg.append(
    h('header', { class: 'dialog-head' }, heading,
      h('button', { type: 'button', class: 'btn-icon', 'aria-label': '關閉', onclick: close }, icon('close'))),
    h('div', { class: 'dialog-body' }, build(close, dlg)),
  );
  // Safari 沒有 closedby：按下和放開都在框外才關
  if (closedby === 'any' && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressed = false;
    dlg.addEventListener('pointerdown', (e) => { pressed = outside(e); });
    dlg.addEventListener('pointerup', (e) => { if (pressed && outside(e)) close(); });
  }
  const leave = () => close();
  window.addEventListener('popstate', leave, { once: true });
  dlg.addEventListener('close', () => { window.removeEventListener('popstate', leave); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
