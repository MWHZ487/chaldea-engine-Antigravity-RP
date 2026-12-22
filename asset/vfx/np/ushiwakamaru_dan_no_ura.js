import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 079 · 牛若丸 · 坛之浦·八艘跳（Dan-no-Ura Eight-Boat Leap）
// 视觉方向：折返残像逐段越过亮点
const defaults = {
  id: 'ushiwakamaru_dan_no_ura',
  mainColor: '#50C8FF',
  subColor: '#FFE8F0',
  durationMs: 4800,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawEightBoat);
}

// 八艘跳折返亮点坐标（8 次连续高速折返跃迁）
const NODES = [
  { x: -495, y: 155 },
  { x: -295, y: -150 },
  { x: -135, y: 138 },
  { x: 45,   y: -205 },
  { x: 225,  y: 120 },
  { x: 380,  y: -175 },
  { x: 485,  y: 78 },
  { x: 0,    y: 42 }, // 第八跃终极收束斩落中央！
];

const leapStart = 0.28;
const leapDur = 0.056; // 每段折返时间
const finalHitT = leapStart + (NODES.length - 1) * leapDur;

function shake(t) {
  let amp = 0;
  for (let i = 1; i < NODES.length; i++) {
    const hit = leapStart + i * leapDur;
    if (t >= hit && t < hit + 0.055) {
      const base = i === NODES.length - 1 ? 15.0 : 5.8 + i * 0.6;
      amp = Math.max(amp, base * (1 - (t - hit) / 0.055) ** 1.45);
    }
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 320) * 0.62 + Math.cos(t * 455 + 0.7) * 0.38) * amp,
    sy: (Math.cos(t * 285 + 1.2) * 0.58 + Math.sin(t * 410 + 2.1) * 0.42) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#050d1d', 'stop-opacity': 0.94 });
  add(bg, 'stop', { offset: 0.68, 'stop-color': '#0c233f', 'stop-opacity': 0.86 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#061325', 'stop-opacity': 0.97 });

  const sea = add(defs, 'linearGradient', { id: `${prefix}-sea`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(sea, 'stop', { offset: 0, 'stop-color': main, 'stop-opacity': 0.25 });
  add(sea, 'stop', { offset: 0.3, 'stop-color': '#0b223d', 'stop-opacity': 0.88 });
  add(sea, 'stop', { offset: 1, 'stop-color': '#040a16', 'stop-opacity': 0.98 });

  return {
    bg: `url(#${prefix}-bg)`,
    sea: `url(#${prefix}-sea)`,
  };
}

function drawEightBoat(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `ushiwakamaru_dan_no_ura-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(79079);

  const world = group(scene);
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 坛之浦月夜海面与船影轮廓
  const seaGroup = group(world);
  add(seaGroup, 'rect', { x: -720, y: 205, width: 1440, height: 220, fill: paints.sea });
  path(seaGroup, 'M-720 205 H720', { stroke: sub, 'stroke-width': 1.4, opacity: 0.48 });
  // 远景船艏剪影（呼应“八艘”）
  for (let i = 0; i < 4; i++) {
    const bx = -460 + i * 285;
    path(seaGroup, `M${bx - 52} 214 L${bx + 42} 214 L${bx + 68} 184 L${bx + 54} 200 L${bx - 42} 200 Z`, {
      fill: '#071122', stroke: main, 'stroke-opacity': 0.32, 'stroke-width': 1.2,
    });
  }

  // 折返预演细线
  let polyD = `M${NODES[0].x} ${NODES[0].y}`;
  for (let i = 1; i < NODES.length; i++) polyD += ` L${NODES[i].x} ${NODES[i].y}`;
  const guidePath = path(world, polyD, {
    stroke: main, 'stroke-width': 1.4, 'stroke-dasharray': '6 10', opacity: 0,
  });

  // 逐段保留的折返残像轨迹（每段独立控制显隐，制造“逐段越过”的凌厉感）
  const segLines = [];
  for (let i = 0; i < NODES.length - 1; i++) {
    const a = NODES[i], b = NODES[i + 1];
    const outer = path(world, `M${a.x} ${a.y} L${b.x} ${b.y}`, {
      stroke: main, 'stroke-width': i === NODES.length - 2 ? 12 : 8, 'stroke-linecap': 'round', opacity: 0,
    });
    const inner = path(world, `M${a.x} ${a.y} L${b.x} ${b.y}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : sub, 'stroke-width': i === NODES.length - 2 ? 4.4 : 2.8, 'stroke-linecap': 'round', opacity: 0,
    });
    segLines.push({ outer, inner, a, b });
  }

  // 8 个亮点节点（先依次点亮，被残像越过时爆发十字星！）
  const nodeEls = NODES.map((n) => {
    const g = group(world, `translate(${n.x} ${n.y})`);
    const ring = add(g, 'circle', { r: 14, stroke: sub, 'stroke-width': 1.8, opacity: 0.9 });
    const diamond = glint(g, 0, 0, 22, '#FFFFFF');
    g.setAttribute('opacity', 0);
    return { g, ring, diamond, n };
  });

  // 疾驰刀光残像（跟随当前段位高速翻飞）
  const runner = group(world);
  path(runner, 'M-42 -4 L38 -1 L48 0 L38 2 L-42 5 L-26 0 Z', { fill: '#FFFFFF', stroke: main, 'stroke-width': 1.4 });
  path(runner, 'M-68 -14 Q0 -2 48 0 Q0 2 -68 14', { stroke: main, 'stroke-width': 2.2, opacity: 0.78 });
  runner.setAttribute('opacity', 0);

  // 樱花花瓣（随刀锋散落）
  const petals = Array.from({ length: 28 }, () => ({
    nodeIdx: Math.floor(rand() * NODES.length),
    vx: (rand() - 0.5) * 180,
    vy: (rand() - 0.5) * 160 + 25,
    rot: rand() * 360,
    spin: (rand() - 0.5) * 420,
    s: 0.7 + rand() * 0.9,
    el: path(world, 'M0 -8 C6 -4 7 4 0 8 C-7 4 -6 -4 0 -8 Z', { fill: sub, opacity: 0 }),
  }));

  // 第八跃终极新月斩光
  const finalArc = path(world, 'M-220 -130 Q0 140 245 -110 Q0 45 -220 -130 Z', {
    fill: '#FFFFFF', stroke: main, 'stroke-width': 3.5, opacity: 0,
  });

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#E8F7FF', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.12, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.95);
    seaGroup.setAttribute('opacity', env);
    guidePath.setAttribute('opacity', pulse(t, 0.12, 0.22, leapStart + 0.06, finalHitT) * 0.36);

    // 8 个亮点节点：Beat 2 逐一点亮；被越过时剧烈扩张闪光
    nodeEls.forEach(({ g, ring, diamond, n }, i) => {
      const lit = ramp(0.10 + i * 0.018, 0.16 + i * 0.018, t);
      const hitT = leapStart + i * leapDur;
      const pop = pulse(t, hitT - 0.01, hitT + 0.015, hitT + 0.05, hitT + 0.16);
      const fade = 1 - ramp(0.76 + i * 0.015, 0.94, t);
      const r = 10 + easeOutCubic(clamp((t - hitT) / 0.16)) * (i === NODES.length - 1 ? 78 : 38);
      ring.setAttribute('r', r.toFixed(1));
      put(diamond, `scale(${lerp(0.55, i === NODES.length - 1 ? 2.8 : 1.75, pop).toFixed(2)}) rotate(${(t * 95 + i * 32).toFixed(1)})`);
      put(g, `translate(${n.x} ${n.y})`, lit * fade);
    });

    // 折返残像轨迹逐段点亮并按序淡出
    segLines.forEach(({ outer, inner }, i) => {
      const segStart = leapStart + i * leapDur;
      const drawOp = ramp(segStart, segStart + 0.025, t) * (1 - ramp(0.74 + i * 0.022, 0.90 + i * 0.015, t));
      outer.setAttribute('opacity', drawOp * 0.62);
      inner.setAttribute('opacity', drawOp * 0.95);
    });

    // 高速折返刀影本体
    if (t >= leapStart && t <= finalHitT) {
      const raw = (t - leapStart) / leapDur;
      const idx = Math.min(NODES.length - 2, Math.floor(raw));
      const u = clamp(raw - idx);
      const a = NODES[idx], b = NODES[idx + 1];
      const rx = lerp(a.x, b.x, u);
      const ry = lerp(a.y, b.y, u);
      const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      put(runner, `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${lerp(1.0, 1.35, idx / 6).toFixed(2)})`, 1);
    } else {
      runner.setAttribute('opacity', 0);
    }

    // 樱花花瓣随每个节点被斩过而飘散
    petals.forEach((p) => {
      const hitT = leapStart + p.nodeIdx * leapDur;
      const q = (t - hitT) / 0.45;
      if (q <= 0 || q >= 1) { p.el.setAttribute('opacity', 0); return; }
      const n = NODES[p.nodeIdx];
      const px = n.x + p.vx * easeOutCubic(q);
      const py = n.y + p.vy * q + q * q * 65;
      put(p.el, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(p.rot + p.spin * q).toFixed(1)}) scale(${p.s.toFixed(2)})`, (1 - q) ** 1.2);
    });

    // 第八跃终极新月斩
    const fOp = pulse(t, finalHitT - 0.01, finalHitT + 0.02, finalHitT + 0.08, finalHitT + 0.24);
    const fSc = lerp(0.5, 1.65, easeOutCubic(clamp((t - finalHitT) / 0.22)));
    put(finalArc, `translate(0 42) scale(${fSc.toFixed(3)}) rotate(-12)`, fOp * 0.92);

    const fp = pulse(t, finalHitT, finalHitT + 0.014, finalHitT + 0.028, finalHitT + 0.07);
    flash.setAttribute('opacity', fp * 0.38);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.14, 0.86, 1.0);

    // 每个节点跨越瞬间的水花光环爆破
    for (let i = 0; i < NODES.length; i++) {
      const hitT = leapStart + i * leapDur;
      const age = (t - hitT) / 0.16;
      if (age > 0 && age < 1) {
        const n = NODES[i];
        const k = easeOutCubic(age);
        const fade = (1 - age) ** 1.3;
        const size = i === NODES.length - 1 ? 180 : 62;
        light(front, n.x, n.y, size * (0.6 + k * 0.9), size * (0.6 + k * 0.9), fade * 0.9, true);
        arc(front, n.x, n.y, 12 + k * size, 12 + k * size, 0, tau, i === NODES.length - 1 ? '#FFFFFF' : main, 3.2 * fade, fade);
      }
    }

    // 海面水雾飞溅 & 折返刀光粒子
    const count = Math.min(pool.length, 220);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      if (t >= leapStart && t < finalHitT + 0.18) {
        const segIdx = i % (NODES.length - 1);
        const segT = leapStart + segIdx * leapDur;
        if (t >= segT) {
          const a = NODES[segIdx], b = NODES[segIdx + 1];
          const x = lerp(a.x, b.x, p.u) + (p.v - 0.5) * 28;
          const y = lerp(a.y, b.y, p.u) + (p.w - 0.5) * 28;
          const fade = 1 - ramp(segT + 0.08, segT + 0.34, t);
          spark(x, y, (a.x - b.x) * 0.08, (a.y - b.y) * 0.08, 0.9 + p.z * 1.8, fade * 0.88, i % 3 === 0);
        }
      } else {
        const x = (p.u - 0.5) * 1200;
        const y = 210 + (p.v - 0.5) * 120;
        light(back, x, y, 6 + p.w * 12, 3 + p.w * 5, env * 0.25, i % 2 === 0);
      }
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
