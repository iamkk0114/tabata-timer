import { h, icon, back, refresh, toast, announce, openDialog } from './dom.js';
import * as store from './store.js';
import { GROUPS, FILTERS, matches } from './exercises.js';
import { LIMITS, clampField, totalSeconds, restUsed, formatTime } from './engine.js';
import { rhythm, topBar, thumb, moveLabel, itemTime, showExercise } from './parts.js';

function stepper(plan, field, label, unit, onChange) {
  const { min, max, step } = LIMITS[field];
  const id = `f-${field}`;
  const input = h('input', { id, type: 'text', inputmode: 'numeric', autocomplete: 'off', value: plan[field] });
  const set = (v) => {
    plan[field] = clampField(field, v);
    input.value = plan[field];
    minus.disabled = plan[field] <= min;
    plus.disabled = plan[field] >= max;
    onChange();
  };
  const minus = h('button', { type: 'button', 'aria-label': `${label}減少`, onclick: () => set(plan[field] - step) }, '−');
  const plus = h('button', { type: 'button', 'aria-label': `${label}增加`, onclick: () => set(plan[field] + step) }, '+');
  // 打到一半不要動使用者的字，離開欄位才校正；空白就還原
  input.addEventListener('change', () => set(/^\s*\d+\s*$/.test(input.value) ? input.value : plan[field]));
  input.addEventListener('focus', () => input.select());
  minus.disabled = plan[field] <= min;
  plus.disabled = plan[field] >= max;
  return h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'stepper' }, minus, input, h('span', { class: 'unit' }, unit), plus));
}

// 動作清單，附篩選。自訂動作沒有器材資料，只在「全部」出現。
let gearFilter = '全部';
function moveList(render) {
  const all = store.allExercises();
  const groups = [...GROUPS.map((g) => [g, all.filter((x) => x.group === g)]), ['自訂', all.filter((x) => x.custom)]]
    .filter(([, xs]) => xs.length)
    .map(([g, xs]) => {
      const rows = xs.map((x) => ({ x, el: h('li', null, render(x)) }));
      return { rows, el: h('section', { class: 'group' }, h('h2', null, g), h('ul', { class: 'moves' }, rows.map((r) => r.el))) };
    });
  const apply = () => {
    for (const { rows, el } of groups) {
      for (const r of rows) r.el.hidden = !matches(r.x, gearFilter);
      el.hidden = rows.every((r) => r.el.hidden);
    }
  };
  const filter = h('fieldset', { class: 'filter' }, h('legend', { class: 'visually-hidden' }, '篩選動作'),
    FILTERS.map((g) => h('label', null,
      h('input', { type: 'radio', name: 'gear', value: g, checked: g === gearFilter, onchange: (e) => { gearFilter = g; apply(); e.target.closest('.dialog-body')?.scrollTo(0, 0); } }), g)));
  apply();
  return { filter, groups: groups.map((g) => g.el) };
}

function pickMoves(plan, onAdd) {
  openDialog('加入動作', (close) => {
    const count = h('p', { class: 'pick-count', role: 'status' }, '點一下就加入，可以重複加。');
    let n = 0;
    const { filter, groups } = moveList((x) => h('button', { type: 'button', class: 'move', 'aria-label': `加入 ${x.name}`, onclick: () => {
        onAdd(store.addItem(plan, x.id));
        count.textContent = `已加入 ${++n} 個，最後一個是${x.name}。`;
      } }, thumb(x).svg, moveLabel(x), h('span', { class: 'add', 'aria-hidden': 'true' }, '+')));
    return [h('div', { class: 'pick-head' }, count, filter), groups,
      h('div', { class: 'dialog-foot' }, h('button', { type: 'button', class: 'btn-main wide', onclick: close }, '選好了'))];
  });
}

function editTime(plan, item, ex, update) {
  openDialog(ex.name, (close) => {
    const i = plan.items.indexOf(item);
    const later = plan.items.length - 1 - i;
    return [
      stepper(item, 'work', '運動', '秒', update),
      stepper(item, 'rest', '休息', '秒', update),
      !restUsed(plan, i) && h('p', { class: 'note' }, plan.rounds > 1
        ? '這是最後一個動作，做完會接輪間休息，所以這裡的休息秒數不會用到。'
        : '這是最後一個動作，做完就結束，所以這裡的休息秒數不會用到。'),
      h('div', { class: 'stack' },
        later > 0 && h('button', { type: 'button', class: 'btn-line wide', onclick: () => {
          const undo = store.applyTimeAfter(plan, item);
          update();
          close();
          toast(`後面 ${later} 個動作改成${itemTime(item)}`, { label: '復原', run: () => { undo(); update(); } });
        } }, '後面的動作也用這個時間'),
        h('button', { type: 'button', class: 'btn-main wide', onclick: close }, '好了')),
    ];
  });
}

export function editView(id) {
  const plan = store.getPlan(id);
  if (!plan) return null;
  const total = h('span', { class: 'time' });
  const strip = h('div');
  const list = h('ol', { class: 'edit-list' });
  const empty = h('p', { class: 'empty' }, '還沒有動作。第一個動作預設運動 20 秒、休息 10 秒。');
  const tip = h('p', { class: 'note' }, '點名稱改秒數，點圖看說明。新加的動作會照抄上一個的秒數。');

  const update = () => {
    store.save();
    total.textContent = formatTime(totalSeconds(plan));
    strip.replaceChildren(rhythm(plan).el);
    empty.hidden = plan.items.length > 0;
    tip.hidden = !plan.items.length;
    [...list.children].forEach((li, i) => {
      li.querySelector('.set-time small').textContent = itemTime(plan.items[i]);
      li.querySelector('.go-up').disabled = i === 0;
      li.querySelector('.go-down').disabled = i === list.children.length - 1;
    });
  };

  const row = (item) => {
    const ex = store.getExercise(item.id);
    const time = h('small', null, itemTime(item));
    const at = () => [...list.children].indexOf(li);
    const move = (step, e) => {
      const i = at(), j = i + step;
      const [x] = plan.items.splice(i, 1);
      plan.items.splice(j, 0, x);
      // 移動既有節點，不重建，焦點和捲動位置才不會跑掉
      const apply = () => { list.insertBefore(li, step > 0 ? li.nextElementSibling.nextElementSibling : li.previousElementSibling); update(); };
      const btn = e.currentTarget;
      const done = () => (btn.disabled ? li.querySelector('button:not(:disabled)') : btn).focus();
      if (list.startViewTransition) list.startViewTransition(apply).updateCallbackDone.then(done);
      else { apply(); done(); }
      announce(`${ex.name}移到第 ${j + 1} 個`);
    };
    const li = h('li', null,
      h('button', { type: 'button', class: 'peek', 'aria-label': `${ex.name}的說明`, onclick: () => showExercise(ex) }, thumb(ex).svg),
      h('button', { type: 'button', class: 'set-time', onclick: () => editTime(plan, item, ex, update) }, h('span', null, ex.name), time),
      h('button', { type: 'button', class: 'btn-icon go-up', 'aria-label': `${ex.name}往上移`, onclick: (e) => move(-1, e) }, icon('up')),
      h('button', { type: 'button', class: 'btn-icon go-down', 'aria-label': `${ex.name}往下移`, onclick: (e) => move(1, e) }, icon('down')),
      h('button', { type: 'button', class: 'btn-icon', 'aria-label': `移除${ex.name}`, onclick: () => {
        const i = at();
        plan.items.splice(i, 1);
        li.remove();
        update();
        toast(`已移除${ex.name}`, { label: '復原', run: () => {
          plan.items.splice(i, 0, item);
          list.insertBefore(li, list.children[i] ?? null);
          update();
        } });
      } }, icon('close')));
    return li;
  };
  list.append(...plan.items.map(row));

  const el = h('main', { class: 'page has-dock' },
    topBar('編輯套餐'),
    h('div', { class: 'field name' }, h('label', { for: 'plan-name' }, '名稱'),
      h('input', { id: 'plan-name', type: 'text', maxlength: 30, autocomplete: 'off', placeholder: '例如：早晨 4 分鐘', value: plan.name,
        oninput: (e) => { plan.name = e.target.value; store.save(); } })),
    h('section', { class: 'fields' },
      stepper(plan, 'rounds', '循環', '輪', update),
      stepper(plan, 'roundRest', '輪間休息', '秒', update),
      stepper(plan, 'prep', '開始前準備', '秒', update)),
    h('section', null, h('h2', null, '動作和時間'), empty, tip, list,
      h('button', { type: 'button', class: 'btn-line wide', onclick: () => pickMoves(plan, (x) => { list.append(row(x)); update(); }) }, '加入動作')),
    h('div', { class: 'dock edit-dock' },
      h('div', { class: 'dock-total' }, h('span', null, '總長'), total, strip),
      h('button', { type: 'button', class: 'btn-main', onclick: back }, '完成')));
  update();
  return { el, title: '編輯套餐', destroy() {
    // 新增後什麼都沒填就離開，不留下空套餐
    if (!plan.items.length && !plan.name.trim() && store.getPlan(plan.id)) store.removePlan(plan);
  } };
}

function editCustom(ex) {
  openDialog(ex ? '編輯動作' : '新增動作', (close) => {
    const name = h('input', { id: 'm-name', type: 'text', required: true, maxlength: 20, autocomplete: 'off', value: ex?.name ?? '' });
    const tips = h('textarea', { id: 'm-tips', rows: 4, maxlength: 300, value: ex?.tips.join('\n') ?? '' });
    const mistake = h('input', { id: 'm-mistake', type: 'text', maxlength: 80, autocomplete: 'off', value: ex?.mistake ?? '' });
    return h('form', { class: 'form', onsubmit: (e) => {
      e.preventDefault();
      name.setCustomValidity(name.value.trim() ? '' : '請填動作名稱');
      if (!name.reportValidity()) return;
      store.saveCustom({ id: ex?.id, name: name.value.trim(), tips: tips.value.split('\n').map((t) => t.trim()).filter(Boolean), mistake: mistake.value.trim() });
      close();
      refresh();
      toast('已儲存動作');
    }, oninput: () => name.setCustomValidity('') },
    h('div', { class: 'field' }, h('label', { for: 'm-name' }, '名稱'), name),
    h('div', { class: 'field' }, h('label', { for: 'm-tips' }, '要領，一行一句'), tips),
    h('div', { class: 'field' }, h('label', { for: 'm-mistake' }, '常見錯誤'), mistake),
    h('button', { type: 'submit', class: 'btn-main wide' }, '儲存動作'));
  }, { closedby: 'closerequest' });
}

export function movesView() {
  const open = (x) => showExercise(x, (close) => x.custom ? h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn-line', onclick: () => { close(); editCustom(x); } }, '編輯'),
    h('button', { type: 'button', class: 'btn-line', onclick: () => {
      close();
      const undo = store.removeCustom(x);
      refresh();
      toast(`已刪除「${x.name}」，用到它的套餐也拿掉了`, { label: '復原', run: () => { undo(); refresh(); } });
    } }, '刪除')) : []);
  const { filter, groups } = moveList((x) => h('button', { type: 'button', class: 'move', onclick: () => open(x) }, thumb(x).svg, moveLabel(x)));
  const el = h('main', { class: 'page' }, topBar('動作庫'), filter, groups,
    h('button', { type: 'button', class: 'btn-line wide', onclick: () => editCustom() }, '新增自己的動作'));
  return { el, title: '動作庫' };
}
