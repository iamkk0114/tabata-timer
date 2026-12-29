// 資料只存在這台裝置的 localStorage。
import { BUILTIN } from './exercises.js';
import { clampField } from './engine.js';

const KEY = 'tabata-timer:v1';
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const DEFAULT_TIME = { work: 20, rest: 10 };
const PLAN_DEFAULTS = { prep: 10, rounds: 1, roundRest: 60 };

const sample = (name, work, rest, ids, over = {}) => (
  { id: uid('p'), name, ...PLAN_DEFAULTS, ...over, items: ids.map((id) => ({ id, work, rest })) });

export const samplePlans = () => [
  sample('全身入門', 20, 10, ['jumping-jack', 'squat', 'knee-push-up', 'high-knees', 'lunge', 'mountain-climber', 'glute-bridge', 'plank']),
  sample('核心', 20, 10, ['crunch', 'dead-bug', 'russian-twist', 'plank'], { rounds: 2, roundRest: 30 }),
  sample('低衝擊無跳躍', 30, 15, ['march', 'squat', 'punch', 'glute-bridge', 'side-lunge', 'bird-dog', 'calf-raise', 'wall-sit']),
  sample('高強度心肺', 20, 10, ['jumping-jack', 'jump-squat', 'high-knees', 'burpee', 'skater', 'mountain-climber'], { rounds: 2 }),
  sample('睡前伸展', 30, 5, ['cat-cow', 'cobra', 'child-pose', 'low-lunge', 'seated-fold', 'butterfly', 'seated-twist', 'knees-to-chest']),
  sample('肩頸腰髖活動', 30, 5, ['neck-turn', 'neck-tilt', 'shoulder-roll', 'wall-angel', 'thread-needle', 'rock-back', 'open-book', 'knee-roll', 'hip-9090', 'figure-four']),
];

const DEFAULT_SETTINGS = { beep: true, voice: true };

// 讀進來的資料一律重新檢查，壞掉的欄位補預設值，不讓整個 App 打不開。
export function sanitise(raw) {
  const custom = (Array.isArray(raw?.custom) ? raw.custom : [])
    .filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => ({
      id: x.id, name: x.name, custom: true,
      tips: Array.isArray(x.tips) ? x.tips.filter((t) => typeof t === 'string') : [],
      mistake: typeof x.mistake === 'string' ? x.mistake : '',
    }));
  const known = new Set([...BUILTIN, ...custom].map((x) => x.id));
  const plans = (Array.isArray(raw?.plans) ? raw.plans : [])
    .filter((p) => p && typeof p.id === 'string')
    .map((p) => {
      const out = { id: p.id, name: typeof p.name === 'string' ? p.name : '' };
      for (const f of Object.keys(PLAN_DEFAULTS)) out[f] = clampField(f, p[f] ?? PLAN_DEFAULTS[f]);
      // 舊版整個套餐共用一組秒數，items 只有動作 id：把那組秒數分給每個動作
      out.items = (Array.isArray(p.items) ? p.items : [])
        .map((x) => (typeof x === 'string' ? { id: x } : x))
        .filter((x) => x && known.has(x.id))
        .map((x) => ({
          id: x.id,
          work: clampField('work', x.work ?? p.work ?? DEFAULT_TIME.work),
          rest: clampField('rest', x.rest ?? p.rest ?? DEFAULT_TIME.rest),
        }));
      return out;
    });
  const s = raw?.settings ?? {};
  return { plans, custom, settings: { beep: s.beep !== false, voice: s.voice !== false } };
}

function load() {
  try {
    const text = localStorage.getItem(KEY);
    if (text) return sanitise(JSON.parse(text));
  } catch { /* 內容壞掉或瀏覽器不給存：用範例開始 */ }
  return { plans: samplePlans(), custom: [], settings: { ...DEFAULT_SETTINGS } };
}

export const data = globalThis.localStorage ? load() : { plans: [], custom: [], settings: { ...DEFAULT_SETTINGS } };

let onSaveError = () => {};
export const setSaveErrorHandler = (fn) => { onSaveError = fn; };

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    onSaveError();
  }
}

export const allExercises = () => [...BUILTIN, ...data.custom];
export const getExercise = (id) => allExercises().find((x) => x.id === id);
export const getPlan = (id) => data.plans.find((p) => p.id === id);

export function newPlan() {
  const plan = { id: uid('p'), name: '', ...PLAN_DEFAULTS, items: [] };
  data.plans.push(plan);
  save();
  return plan;
}

// 新動作照抄上一個動作的時間，之後各自獨立
export function addItem(plan, id) {
  const { work, rest } = plan.items.at(-1) ?? DEFAULT_TIME;
  const item = { id, work, rest };
  plan.items.push(item);
  save();
  return item;
}

// 把某個動作的時間套到它後面所有動作，回傳「復原」函式
export function applyTimeAfter(plan, item) {
  const later = plan.items.slice(plan.items.indexOf(item) + 1);
  const before = later.map(({ work, rest }) => ({ work, rest }));
  for (const x of later) Object.assign(x, { work: item.work, rest: item.rest });
  save();
  return () => { later.forEach((x, i) => Object.assign(x, before[i])); save(); };
}

// 只補名稱不在清單裡的範例，使用者改過的套餐不動
export const missingSamples = (plans) => samplePlans().filter((s) => !plans.some((p) => p.name.trim() === s.name));

export function restoreSamples() {
  const missing = missingSamples(data.plans);
  data.plans.push(...missing);
  save();
  return missing.length;
}

export function duplicatePlan(plan) {
  const copy = { ...structuredClone(plan), id: uid('p'), name: `${planName(plan)} 複本` };
  data.plans.splice(data.plans.indexOf(plan) + 1, 0, copy);
  save();
  return copy;
}

// 刪除後回傳「復原」函式
export function removePlan(plan) {
  const i = data.plans.indexOf(plan);
  data.plans.splice(i, 1);
  save();
  return () => { data.plans.splice(i, 0, plan); save(); };
}

export function movePlan(plan, step) {
  const i = data.plans.indexOf(plan), j = i + step;
  if (j < 0 || j >= data.plans.length) return;
  data.plans.splice(i, 1);
  data.plans.splice(j, 0, plan);
  save();
}

export function saveCustom({ id, name, tips, mistake }) {
  let ex = id && data.custom.find((x) => x.id === id);
  if (!ex) data.custom.push((ex = { id: uid('c'), custom: true }));
  Object.assign(ex, { name, tips, mistake });
  save();
  return ex;
}

export function removeCustom(ex) {
  const before = { custom: [...data.custom], items: data.plans.map((p) => [p, [...p.items]]) };
  data.custom = data.custom.filter((x) => x !== ex);
  for (const p of data.plans) p.items = p.items.filter((x) => x.id !== ex.id);
  save();
  return () => {
    data.custom = before.custom;
    for (const [p, items] of before.items) p.items = items;
    save();
  };
}

export const planName = (p) => p.name.trim() || '未命名套餐';
