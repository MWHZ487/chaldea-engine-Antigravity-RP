import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 081 · 列奥尼达一世 · 炎门的守护者（Thermopylae Enomotia）
// 视觉方向：重叠盾列向左右推进，枪尖从缝中探出
const defaults = {
  id: 'leonidas_thermopylae',
  mainColor: '#FF5A1F',
  subColor: '#FFE078',
  durationMs: 5600,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const u = clamp(x);
  const c1 = 1.55;
  return 1 + (c1 + 1) * ((u - 1) ** 3) + c1 * ((u - 1) ** 2);
};
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawThermopylae);
}

// 9 面重叠斯巴达大圆盾（中心盾稳镇，左右两翼对称推进展开）
const SHIELDS = [
  { side: -1, rank: 4, startX: -120, endX: -500, y: 58, scale: 0.84, delay: 0.08 },
  { side: -1, rank: 3, startX: -90,  endX: -390, y: 46, scale: 0.90, delay: 0.06 },
  { side: -1, rank: 2, startX: -60,  endX: -275, y: 36, scale: 0.96, delay: 0.04 },
  { side: -1, rank: 1, startX: -30,  endX: -150, y: 28, scale: 1.02, delay: 0.02 },
  { side: 0,  rank: 0, startX: 0,    endX: 0,    y: 22, scale: 1.12, delay: 0.00 },
  { side: 1,  rank: 1, startX: 30,   endX: 150,  y: 28, scale: 1.02, delay: 0.02 },
  { side: 1,  rank: 2, startX: 60,   endX: 275,  y: 36, scale: 0.96, delay: 0.04 },
  { side: 1,  rank: 3, startX: 90,   endX: 390,  y: 46, scale: 0.90, delay: 0.06 },
  { side: 1,  rank: 4, startX: 120,  endX: 500,  y: 58, scale: 0.84, delay: 0.08 },
];

// 从盾缝间探出的斯巴达长枪阵（12 支错落有致的枪尖）
const SPEARS = [
  { side: -1, x: -75,  y: -25, ang: -14, len: 210, delay: 0.00 },
  { side: -1, x: -135, y: 25,  ang: -22, len: 225, delay: 0.03 },
  { side: -1, x: -215, y: -42, ang: -18, len: 235, delay: 0.05 },
  { side: -1, x: -295, y: 12,  ang: -26, len: 215, delay: 0.07 },
  { side: -1, x: -380, y: -30, ang: -20, len: 205, delay: 0.09 },
  { side: -1, x: -450, y: 38,  ang: -28, len: 195, delay: 0.11 },
  { side: 1,  x: 75,   y: -25, ang: 14,  len: 210, delay: 0.00 },
  { side: 1,  x: 135,  y: 25,  ang: 22,  len: 225, delay: 0.03 },
  { side: 1,  x: 215,  y: -42, ang: 18,  len: 235, delay: 0.05 },
  { side: 1,  x: 295,  y: 12,  ang: 26,  len: 215, delay: 0.07 },
  { side: 1,  x: 380,  y: -30, ang: 20,  len: 205, delay: 0.09 },
  { side: 1,  x: 450,  y: 38,  ang: 28,  len: 195, delay: 0.11 },
];

const marchStart = 0.44;
const thrustStart = 0.48;

function shake(t) {
  let amp = 0;
  if (t >= 0.18 && t < 0.28) amp = 7.5 * (1 - (t - 0.18) / 0.10) ** 1.4;
  if (t >= marchStart && t < marchStart + 0.14) amp = Math.max(amp, 12.5 * (1 - (t - marchStart) / 0.14) ** 1.4);
  if (t >= thrustStart && t < thrustStart + 0.22) amp = Math.max(amp, 14.0 * (1 - (t - thrustStart) / 0.22) ** 1.45);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.65 + Math.cos(t * 392 + 0.6) * 0.35) * amp,
    sy: (Math.cos(t * 224 + 1.1) * 0.55 + Math.sin(t * 355 + 2.0) * 0.45) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#180705', 'stop-opacity': 0.94 });
  add(bg, 'stop', { offset: 0.55, 'stop-color': '#361108', 'stop-opacity': 0.86 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#120504', 'stop-opacity': 0.98 });

  const bronze = add(defs, 'radialGradient', { id: `${prefix}-bronze`, cx: 0.38, cy: 0.34, r: 0.72 });
  add(bronze, 'stop', { offset: 0, 'stop-color': sub });
  add(bronze, 'stop', { offset: 0.32, 'stop-color': '#c76e24' });
  add(bronze, 'stop', { offset: 0.72, 'stop-color': '#5c280e' });
  add(bronze, 'stop', { offset: 1, 'stop-color': '#210c05' });

  const rim = add(defs, 'linearGradient', { id: `${prefix}-rim`, x1: 0, y1: 0, x2: 1, y2: 1 });
  add(rim, 'stop', { offset: 0, 'stop-color': '#FFF3C4' });
  add(rim, 'stop', { offset: 0.5, 'stop-color': '#b86a1f' });
  add(rim, 'stop', { offset: 1, 'stop-color': '#3b1808' });

  const blade = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: 0, y1: 1, x2: 0, y2: 0 });
  add(blade, 'stop', { offset: 0, 'stop-color': main });
  add(blade, 'stop', { offset: 0.45, 'stop-color': sub });
  add(blade, 'stop', { offset: 1, 'stop-color': '#FFFFFF' });

  return {
    bg: `url(#${prefix}-bg)`,
    bronze: `url(#${prefix}-bronze)`,
    rim: `url(#${prefix}-rim)`,
    blade: `url(#${prefix}-blade)`,
  };
}

function makeHoplonShield(fx, parent, paints, main, sub) {
  const { group, add, path } = fx;
  const g = group(parent);
  // 投影阴影
  add(g, 'circle', { cx: 6, cy: 8, r: 96, fill: '#080202', opacity: 0.65 });
  // 厚重青铜盾面
  add(g, 'circle', { r: 94, fill: paints.bronze, stroke: paints.rim, 'stroke-width': 11 });
  add(g, 'circle', { r: 78, stroke: sub, 'stroke-width': 1.8, opacity: 0.62 });
  // 斯巴达 Λ (Lambda) 徽记
  path(g, 'M-38 42 L0 -46 L38 42 L22 42 L0 -12 L-22 42 Z', {
    fill: '#1e0b05', stroke: sub, 'stroke-width': 2.2,
  });
  // 盾缘铆钉与火焰战痕
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    add(g, 'circle', { cx: Math.cos(a) * 86, cy: Math.sin(a) * 86, r: 2.6, fill: sub, opacity: 0.8 });
  }
  path(g, 'M-46 -22 L12 -8 M-20 34 L34 12', {
    stroke: main, 'stroke-width': 1.5, opacity: 0.55,
  });
  return g;
}

function makeDorySpear(fx, parent, paints, main) {
  const { group, path } = fx;
  const g = group(parent);
  // 木杆枪身
  path(g, 'M-4 0 L-3 -140 L3 -140 L4 0 Z', { fill: '#33160a', stroke: '#9c5c26', 'stroke-width': 1 });
  // 炽烈青铜尖矛头
  path(g, 'M0 -215 L14 -148 L0 -132 L-14 -148 Z', {
    fill: paints.blade, stroke: '#FFFFFF', 'stroke-width': 1.4,
  });
  // 枪锋炽热中脊
  path(g, 'M0 -208 V-138', { stroke: main, 'stroke-width': 2.2, opacity: 0.85 });
  return g;
}

function drawThermopylae(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `leonidas_thermopylae-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(81081);

  const world = group(scene);

  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 温泉关峡谷双侧峭壁剪影
  const cliffs = group(world);
  path(cliffs, 'M-720 -400 L-540 -400 L-470 -160 L-530 140 L-480 400 L-720 400 Z', {
    fill: '#120504', stroke: main, 'stroke-opacity': 0.35, 'stroke-width': 1.6,
  });
  path(cliffs, 'M720 -400 L540 -400 L470 -160 L530 140 L480 400 L720 400 Z', {
    fill: '#120504', stroke: main, 'stroke-opacity': 0.35, 'stroke-width': 1.6,
  });

  // 枪尖层（位于盾列缝隙之间，推进时从盾后猛烈探出！）
  const spearLayer = group(world);
  const spearEls = SPEARS.map((sp) => ({ el: makeDorySpear(fx, spearLayer, paints, main), sp }));

  // 盾列按由外向内绘制，确保中心主盾压在最前，形成“重叠盾列”景深！
  const shieldLayer = group(world);
  const shieldEls = SHIELDS.map((s) => ({
    el: makeHoplonShield(fx, shieldLayer, paints, main, sub),
    s,
  }));

  // 盾面横扫高光（Beat 3 张力蓄力）
  const rimFlash = glint(world, 0, 22, 44, '#FFF8D6');
  rimFlash.setAttribute('opacity', 0);

  // 炎门地火底线
  const groundFire = path(world, 'M-680 145 H680', {
    stroke: sub, 'stroke-width': 3.2, opacity: 0,
  });

  // 火星碎片
  const sparks = Array.from({ length: 20 }, () => ({
    x: (rand() - 0.5) * 900,
    y: lerp(80, 260, rand()),
    vx: (rand() - 0.5) * 80,
    vy: -(80 + rand() * 160),
    s: 4 + rand() * 8,
  }));

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFE4A8', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.14, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.96);
    cliffs.setAttribute('opacity', env);

    // 盾列砸落列阵 → 蓄力微震 → 向左右推进展开！
    const march = easeOutBack(ramp(marchStart, marchStart + 0.24, t));
    const exit = ramp(0.86, 1.0, t);
    shieldEls.forEach(({ el, s }) => {
      const drop = easeOutCubic(ramp(0.10 + s.delay, 0.26 + s.delay, t));
      const op = ramp(0.10 + s.delay, 0.18 + s.delay, t) * (1 - exit);
      const sx = lerp(s.startX, s.endX, clamp(march, 0, 1.04));
      const sy = lerp(-120, s.y, drop) + exit * 120;
      const tremor = t >= 0.36 && t < marchStart ? Math.sin(t * 95 + s.rank) * 2.2 : 0;
      put(el, `translate(${(sx + tremor).toFixed(1)} ${sy.toFixed(1)}) scale(${(s.scale * lerp(0.82, 1, drop)).toFixed(3)})`, op);
    });

    // 枪尖从盾缝中爆裂探出！
    spearEls.forEach(({ el, sp }) => {
      const thrust = easeOutBack(ramp(thrustStart + sp.delay * 0.7, thrustStart + sp.delay * 0.7 + 0.16, t));
      const op = ramp(thrustStart + sp.delay * 0.7 - 0.02, thrustStart + sp.delay * 0.7 + 0.05, t) * (1 - exit);
      const ext = lerp(110, -28, clamp(thrust, 0, 1.08));
      const gx = sp.x + Math.sin((sp.ang * Math.PI) / 180) * (1 - thrust) * -80;
      put(el, `translate(${gx.toFixed(1)} ${(sp.y + ext).toFixed(1)}) rotate(${sp.ang})`, op);
    });

    // Beat 3 盾缘反光闪烁
    const rf = pulse(t, 0.37, 0.41, 0.43, 0.48);
    put(rimFlash, `translate(0 22) scale(${lerp(0.3, 2.7, rf)}) rotate(${t * 50})`, rf);

    groundFire.setAttribute('opacity', pulse(t, 0.18, 0.36, 0.80, 0.96) * 0.82);

    const fp = pulse(t, thrustStart, thrustStart + 0.015, thrustStart + 0.03, thrustStart + 0.075);
    flash.setAttribute('opacity', fp * 0.34);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.14, 0.86, 1.0);
    const active = pulse(t, marchStart, marchStart + 0.08, 0.72, 0.92);

    // 盾阵后方炽烈炎门火海（背层）
    if (env > 0.02) {
      const spread = lerp(180, 560, easeOutCubic(ramp(marchStart, marchStart + 0.24, t)));
      light(back, 0, 40, spread, 190, env * (0.42 + 0.48 * active), false);
      light(back, 0, 120, spread * 0.8, 95, env * 0.55, true);
    }

    // 盾阵左右推进热浪冲击弧
    const mAge = (t - marchStart) / 0.28;
    if (mAge > 0 && mAge < 1) {
      const k = easeOutCubic(mAge);
      const fade = (1 - mAge) ** 1.3;
      arc(front, -140 - k * 340, 38, 42 + k * 90, 120 + k * 140, Math.PI * 0.65, Math.PI * 1.35, main, 5.2 * fade, fade);
      arc(front, 140 + k * 340, 38, 42 + k * 90, 120 + k * 140, -Math.PI * 0.35, Math.PI * 0.35, main, 5.2 * fade, fade);
      arc(front, 0, 130, 80 + k * 520, 16 + k * 58, 0, tau, sub, 3.6 * fade, fade * 0.9);
    }

    // 每支枪尖探出瞬间的寒芒闪爆
    for (let i = 0; i < SPEARS.length; i++) {
      const sp = SPEARS[i];
      const hitT = thrustStart + sp.delay * 0.7 + 0.04;
      const age = (t - hitT) / 0.16;
      if (age > 0 && age < 1) {
        const rad = (sp.ang * Math.PI) / 180;
        const tx = sp.x + Math.sin(rad) * 215;
        const ty = (sp.y - 28) - Math.cos(rad) * 215;
        light(front, tx, ty, 38 * (1 - age * 0.4), 38 * (1 - age * 0.4), (1 - age) * 0.95, true);
      }
    }

    // 温泉关炽热余烬上升
    const count = Math.min(pool.length, 260);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      const ex = (p.u - 0.5) * 1240 + Math.sin(t * 5 + p.a) * 20;
      const ey = 280 - ((t * (1.2 + p.v * 0.8) + p.w) % 1) * 620;
      spark(ex, ey, Math.cos(p.a) * 8, 18 + p.z * 22, 1.0 + p.z * 1.9, env * (0.35 + 0.55 * active), i % 3 === 0);
    }
    for (const s of sparks) {
      light(front, s.x + s.vx * t, s.y + s.vy * t, s.s * 1.4, s.s * 1.4, env * 0.35, true);
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
