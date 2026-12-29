// 火柴人：把 exercises.js 的姿勢畫成 SVG，並在姿勢之間補間。
const NS = 'http://www.w3.org/2000/svg';
const TORSO = 42, NECK = 17, HEAD = 9.5, ARM = 20, LEG = 26, FOOT = 8;
const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, u) => a + (b - a) * u;
const lerp2 = (p, q, u) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];

// 兩段骨頭的反向運動學；bend = 1 時關節彎向行進方向的左手邊（站姿即往前）
function joint(root, target, len, bend) {
  let dx = target[0] - root[0], dy = target[1] - root[1];
  let dist = Math.hypot(dx, dy) || 0.001;
  const ux = dx / dist, uy = dy / dist;
  const reach = Math.min(dist, len * 2);
  const off = Math.sqrt(Math.max(0, len * len - (reach / 2) ** 2)) * bend;
  return {
    mid: [root[0] + (ux * reach) / 2 + uy * off, root[1] + (uy * reach) / 2 - ux * off],
    end: [root[0] + ux * reach, root[1] + uy * reach],
  };
}

function normalise(fig) {
  const front = fig.view === 'front';
  return fig.poses.map((p) => {
    const q = { t: 0, n: 0, b: 0, sw: 0, d: 0.6, toe: front ? [25, 155] : [0, 0], g: fig.load?.kind === 'kb' ? 90 : 0, gl: 8, look: 0, sh: [0, 0], k: front ? [1, -1] : [1, 1], ...p };
    // 手肘方向：側面朝後；正面朝外，手舉過肩時算式的正負相反。
    // 每個姿勢先算好再補間，手經過肩膀高度時手肘才不會瞬間翻面。
    const s = Math.sin(rad(q.t)), chestY = q.h[1] - TORSO * Math.cos(rad(q.t));
    q.e ??= [1, -1].map((side, i) => {
      if (!front) return -1;
      return q.a[i][1] >= chestY + side * 10 * s ? side : -side;
    });
    return q;
  });
}

function mix(p, q, u) {
  return {
    h: lerp2(p.h, q.h, u), t: lerp(p.t, q.t, u), n: lerp(p.n, q.n, u), b: lerp(p.b, q.b, u), sw: lerp(p.sw, q.sw, u),
    a: [lerp2(p.a[0], q.a[0], u), lerp2(p.a[1], q.a[1], u)],
    f: [lerp2(p.f[0], q.f[0], u), lerp2(p.f[1], q.f[1], u)],
    e: [lerp(p.e[0], q.e[0], u), lerp(p.e[1], q.e[1], u)], g: lerp(p.g, q.g, u), gl: lerp(p.gl, q.gl, u),
    look: lerp(p.look, q.look, u), sh: lerp2(p.sh, q.sh, u), k: lerp2(p.k, q.k, u),
    kn: p.kn && q.kn && [lerp2(p.kn[0], q.kn[0], u), lerp2(p.kn[1], q.kn[1], u)],
    toe: [lerp(p.toe[0], q.toe[0], u), lerp(p.toe[1], q.toe[1], u)],
  };
}

function ease(u, fromVia, toVia) {
  if (toVia && fromVia) return u;
  if (toVia) return u * u;
  if (fromVia) return 1 - (1 - u) * (1 - u);
  return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
}

const el = (name, attrs, parent) => {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
const pts = (...ps) => ps.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

export function createFigure(exercise, { animate = false, wideGround = false } = {}) {
  const fig = exercise.fig;
  const svg = el('svg', { class: 'figure', 'aria-hidden': 'true' });
  const front = fig.view === 'front';
  const poses = normalise(fig);

  // 俯視：用墊子表示人是躺著的
  if (fig.top) el('rect', { class: 'figure-mat', x: fig.focus[0] + 2, y: fig.focus[1] + 2, width: fig.focus[2] - 4, height: fig.focus[3] - 4, rx: 6 }, svg);
  else el('line', { class: 'figure-ground', x1: wideGround ? -2000 : 0, x2: wideGround ? 2200 : 200, y1: 144.5, y2: 144.5 }, svg);
  if (fig.wall) el('line', { class: 'figure-ground', x1: fig.wall - 5, x2: fig.wall - 5, y1: 20, y2: 144 }, svg);

  const far = el('g', { class: front ? '' : 'figure-far' }, svg);
  const near = el('g', {}, svg);
  const line = (g) => el('polyline', {}, g);
  const leg = [line(near), line(far)];
  const arm = [line(near), line(far)];
  const torso = line(near);
  const head = el('circle', { r: HEAD, class: 'figure-head' }, near);

  // 臉朝的方向：頭上的一個點
  const nose = fig.nose && el('circle', { r: 3, class: 'figure-mark' }, near);

  const box = { x0: Infinity, x1: -Infinity, y0: Infinity };
  const seen = (...ps) => ps.forEach(([x, y]) => {
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y);
  });

  function draw(p, measure) {
    const s = Math.sin(rad(p.t)), c = Math.cos(rad(p.t));
    const chest = [p.h[0] + TORSO * s, p.h[1] - TORSO * c];
    const hs = Math.sin(rad(p.t + p.n)), hc = Math.cos(rad(p.t + p.n));
    head.setAttribute('cx', (chest[0] + NECK * hs).toFixed(1));
    head.setAttribute('cy', (chest[1] - NECK * hc).toFixed(1));
    nose?.setAttribute('cx', (chest[0] + NECK * hs + 8 * p.look).toFixed(1));
    nose?.setAttribute('cy', (chest[1] - NECK * hc).toFixed(1));
    if (measure) seen([chest[0] + NECK * hs - HEAD, chest[1] - NECK * hc - HEAD], [chest[0] + NECK * hs + HEAD, chest[1]]);
    const sw = front ? 10 : p.sw, hw = front ? 5 : 0;
    const shoulders = [], hips = [], hands = [];
    for (const i of [0, 1]) {
      const side = i ? -1 : 1;
      const sh = (shoulders[i] = [chest[0] + side * sw * c + p.sh[0], chest[1] + side * sw * s + p.sh[1]]);
      const hip = (hips[i] = [p.h[0] + side * hw, p.h[1]]);
      // 正面：膝蓋與手肘朝外；側面：膝蓋朝前、手肘朝後。kn 直接指定膝蓋位置
      const k = p.kn ? { mid: p.kn[i], end: p.f[i] } : joint(hip, p.f[i], LEG, p.k[i]);
      const e = joint(sh, p.a[i], ARM, p.e[i]);
      if (measure) seen(k.mid, k.end, e.mid, e.end);
      const ta = rad(p.toe[i]);
      const len = front ? 6 : FOOT;
      leg[i].setAttribute('points', pts(hip, k.mid, k.end, [k.end[0] + len * Math.cos(ta), k.end[1] + len * Math.sin(ta)]));
      arm[i].setAttribute('points', pts(sh, e.mid, e.end));
      hands[i] = e.end;
    }
    for (const g of gear) drawGear(g, hands, p, measure);
    // 背部弧度：骨盆到胸口走二次曲線，中段往背側（正值）或腹側（負值）推
    const spine = [chest];
    if (p.b) {
      const mx = (chest[0] + p.h[0]) / 2 - 2 * p.b * c, my = (chest[1] + p.h[1]) / 2 - 2 * p.b * s;
      for (const u of [0.2, 0.4, 0.6, 0.8]) {
        const v = 1 - u;
        spine.push([0, 1].map((k) => v * v * chest[k] + 2 * u * v * [mx, my][k] + u * u * p.h[k]));
      }
    }
    spine.push(p.h);
    torso.setAttribute('points', pts(...(front || p.sw ? shoulders : []), ...spine, ...(front ? hips : [])));
  }

  // 壺鈴：把手加球體；啞鈴：握把加兩端
  const kb = fig.load?.kind === 'kb';
  const gear = (fig.load?.hands ?? []).map((hand) => {
    const g = el('g', { class: 'figure-gear' }, hand ? far : near);
    return { hand, bar: el('polyline', {}, g), ends: (kb ? [8] : [5, 5]).map((r) => el('circle', { r }, g)) };
  });

  function drawGear({ hand, bar, ends }, at, p, measure) {
    const x = Math.cos(rad(p.g)), y = Math.sin(rad(p.g));
    const spot = (along, across = 0) => [at[hand][0] + x * along - y * across, at[hand][1] + y * along + x * across];
    const centres = kb ? [spot(13)] : [spot(p.gl), spot(-p.gl)];
    bar.setAttribute('points', kb ? pts(spot(11, 5), spot(0, 4), spot(0, -4), spot(11, -5)) : pts(...centres));
    ends.forEach((c, i) => { c.setAttribute('cx', centres[i][0].toFixed(1)); c.setAttribute('cy', centres[i][1].toFixed(1)); });
    if (measure) for (const [cx, cy] of centres) seen([cx - 8, cy - 8], [cx + 8, cy]);
  }

  // 方向箭頭：動作幅度小、光看人形不容易懂時才用
  for (const { p, both } of fig.arrows ?? []) {
    const g = el('g', { class: 'figure-arrow' }, svg);
    el('polyline', { points: pts(...p) }, g);
    const tip = (at, from) => {
      const r = Math.atan2(at[1] - from[1], at[0] - from[0]);
      const wing = (d) => [at[0] - 6 * Math.cos(r + d), at[1] - 6 * Math.sin(r + d)];
      el('polyline', { points: pts(wing(0.6), at, wing(-0.6)) }, g);
    };
    tip(p.at(-1), p.at(-2));
    if (both) tip(p[0], p[1]);
    seen(...p);
  }

  // 裁到動作實際用到的範圍：躺著的動作不會縮在角落。大圖連左右也裁。
  for (const p of poses) draw(p, true);
  const top = Math.min(box.y0 - 6, 60);
  const half = wideGround ? Math.max(45, (box.x1 - box.x0) / 2 + 12) : 100;
  const mid = wideGround ? (box.x0 + box.x1) / 2 : 100;
  svg.setAttribute('viewBox', `${(mid - half).toFixed(1)} ${top.toFixed(1)} ${(half * 2).toFixed(1)} ${(148 - top).toFixed(1)}`);

  // 只看上半身或俯視的動作：指定範圍，超出的部分不畫
  if (fig.focus) {
    svg.setAttribute('viewBox', fig.focus.join(' '));
    svg.style.overflow = 'hidden';
  }

  const still = Math.max(0, poses.findIndex((p) => p.still));
  draw(poses[still]);

  let raf = 0;
  if (animate) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const total = poses.reduce((x, p) => x + p.d, 0);
    const t0 = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!svg.isConnected) return;
      const slow = reduce.matches;
      let t = ((now - t0) / 1000 / (slow ? 2 : 1)) % total;
      let i = 0;
      while (t >= poses[i].d && i < poses.length - 1) t -= poses[i++].d;
      const p = poses[i], q = poses[(i + 1) % poses.length];
      // 減少動態：只切換姿勢，不補間
      draw(slow ? p : mix(p, q, ease(Math.min(1, t / p.d), p.via, q.via)));
    };
    raf = requestAnimationFrame(frame);
  }
  return { svg, draw, poses, stop: () => cancelAnimationFrame(raf) };
}
