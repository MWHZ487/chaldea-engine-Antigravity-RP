import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 073 · 埃列什基伽勒 · 灵峰踏抱冥府之鞴（Kur Kigal Irkalla）
// 视觉方向：层层枪笼自下方翻起，中央地脊抬升（媒体图缺失，采用多层精雕 SVG 枪笼与冥界山脊）
const defaults = {
  id: 'ereshkigal_kur_kigal',
  mainColor: '#FFD15C',
  subColor: '#8E4BFF',
  durationMs: 6600,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const u = clamp(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * ((u - 1) ** 3) + c1 * ((u - 1) ** 2);
};
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawKur);
}

// 三层枪笼配置：后层远景、中层合围、前层压阵
const SPEAR_TIERS = [
  // [x偏移, 基准高度, 宽度, 倾斜角, 延迟, 深度层(0远 1中 2近)]
  [-470, 390, 26, 22, 0.00, 0], [-360, 415, 28, 17, 0.02, 0], [-240, 435, 30, 12, 0.04, 0],
  [240, 435, 30, -12, 0.04, 0], [360, 415, 28, -17, 0.02, 0], [470, 390, 26, -22, 0.00, 0],
  [-410, 425, 34, 18, 0.05, 1], [-290, 460, 36, 13, 0.07, 1], [-170, 470, 34, 8, 0.09, 1],
  [170, 470, 34, -8, 0.09, 1], [290, 460, 36, -13, 0.07, 1], [410, 425, 34, -18, 0.05, 1],
  [-520, 460, 42, 24, 0.09, 2], [-340, 490, 44, 16, 0.11, 2], [-210, 480, 40, 9, 0.13, 2],
  [210, 480, 40, -9, 0.13, 2], [340, 490, 44, -16, 0.11, 2], [520, 460, 42, -24, 0.09, 2],
];

const surgeStart = 0.46;

function shake(t) {
  let amp = 0;
  if (t >= 0.38 && t < surgeStart) {
    amp = 3.2 * ramp(0.38, surgeStart, t);
  }
  if (t >= surgeStart && t < surgeStart + 0.30) {
    amp = 15.0 * (1 - (t - surgeStart) / 0.30) ** 1.4;
  } else if (t >= surgeStart + 0.05 && t < 0.80) {
    amp = 3.6 * pulse(t, surgeStart + 0.05, surgeStart + 0.12, 0.72, 0.80);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * 0.58 + Math.cos(t * 421 + 1.1) * 0.42) * amp,
    sy: (Math.cos(t * 228 + 0.4) * 0.62 + Math.sin(t * 365 + 2.0) * 0.38) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#0b0716', 'stop-opacity': 0.94 });
  add(bg, 'stop', { offset: 0.55, 'stop-color': '#1c1030', 'stop-opacity': 0.86 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#2b132b', 'stop-opacity': 0.96 });

  const spearGrad = add(defs, 'linearGradient', { id: `${prefix}-spear`, x1: 0, y1: 0, x2: 1, y2: 0 });
  add(spearGrad, 'stop', { offset: 0, 'stop-color': '#523415' });
  add(spearGrad, 'stop', { offset: 0.35, 'stop-color': main });
  add(spearGrad, 'stop', { offset: 0.52, 'stop-color': '#FFF9D6' });
  add(spearGrad, 'stop', { offset: 0.72, 'stop-color': '#B98229' });
  add(spearGrad, 'stop', { offset: 1, 'stop-color': '#3e2712' });

  const ridgeGrad = add(defs, 'linearGradient', { id: `${prefix}-ridge`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(ridgeGrad, 'stop', { offset: 0, 'stop-color': '#33204a' });
  add(ridgeGrad, 'stop', { offset: 0.42, 'stop-color': '#1b112c' });
  add(ridgeGrad, 'stop', { offset: 1, 'stop-color': '#08050f' });

  const ridgeLit = add(defs, 'linearGradient', { id: `${prefix}-ridgelit`, x1: 0, y1: 0, x2: 1, y2: 1 });
  add(ridgeLit, 'stop', { offset: 0, 'stop-color': main, 'stop-opacity': 0.72 });
  add(ridgeLit, 'stop', { offset: 0.45, 'stop-color': sub, 'stop-opacity': 0.42 });
  add(ridgeLit, 'stop', { offset: 1, 'stop-color': '#110a1f', 'stop-opacity': 0.9 });

  const aura = add(defs, 'radialGradient', { id: `${prefix}-aura`, cx: 0.5, cy: 0.75, r: 0.65 });
  add(aura, 'stop', { offset: 0, 'stop-color': sub, 'stop-opacity': 0.62 });
  add(aura, 'stop', { offset: 0.42, 'stop-color': main, 'stop-opacity': 0.25 });
  add(aura, 'stop', { offset: 1, 'stop-color': '#0b0716', 'stop-opacity': 0 });

  return {
    bg: `url(#${prefix}-bg)`,
    spear: `url(#${prefix}-spear)`,
    ridge: `url(#${prefix}-ridge)`,
    ridgeLit: `url(#${prefix}-ridgelit)`,
    aura: `url(#${prefix}-aura)`,
  };
}

function makeSpearShape(fx, parent, w, h, spearFill, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 矛柄
  path(g, `M${-w * 0.17} 0 L${-w * 0.12} ${-h * 0.72} L${w * 0.12} ${-h * 0.72} L${w * 0.17} 0 Z`, {
    fill: spearFill, stroke: '#2b1b0c', 'stroke-width': 1,
  });
  // 护翼横饰与魂灯环
  path(g, `M${-w * 0.62} ${-h * 0.68} Q0 ${-h * 0.60} ${w * 0.62} ${-h * 0.68} L${w * 0.42} ${-h * 0.75} Q0 ${-h * 0.69} ${-w * 0.42} ${-h * 0.75} Z`, {
    fill: spearFill, stroke: '#FFF4C8', 'stroke-opacity': 0.55, 'stroke-width': 1.1,
  });
  // 尖锐枪笼菱形矛头
  path(g, `M0 ${-h} L${w * 0.48} ${-h * 0.74} L0 ${-h * 0.66} L${-w * 0.48} ${-h * 0.74} Z`, {
    fill: spearFill, stroke: '#FFFBE0', 'stroke-width': 1.2,
  });
  // 矛头中央紫色灵脉
  path(g, `M0 ${-h * 0.96} L0 ${-h * 0.70}`, {
    stroke: sub, 'stroke-width': 2.2, opacity: 0.9,
  });
  // 魂火提灯点
  add(g, 'circle', { cx: 0, cy: -h * 0.64, r: w * 0.18, fill: main, opacity: 0.85 });
  return g;
}

function drawKur(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `ereshkigal_kur_kigal-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(73073);

  const world = group(scene);

  // Beat 1: 冥府深渊幕布
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });
  const aura = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.aura, opacity: 0 });

  // 透视冥界法阵（底部地面平面）
  const sealGroup = group(world, 'translate(0 258)');
  add(sealGroup, 'ellipse', { rx: 520, ry: 92, stroke: main, 'stroke-width': 2.2, opacity: 0.78 });
  add(sealGroup, 'ellipse', { rx: 430, ry: 74, stroke: sub, 'stroke-width': 1.8, 'stroke-dasharray': '18 10', opacity: 0.72 });
  add(sealGroup, 'ellipse', { rx: 280, ry: 48, stroke: main, 'stroke-width': 1.6, opacity: 0.85 });
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    path(sealGroup, `M${Math.cos(a) * 140} ${Math.sin(a) * 24} L${Math.cos(a) * 510} ${Math.sin(a) * 88}`, {
      stroke: i % 2 === 0 ? main : sub, 'stroke-width': 1.2, opacity: 0.52,
    });
  }

  // 后层枪笼
  const backSpears = group(world);
  // 中央抬升冥界地脊（Kur，位于前中层枪笼之间）
  const ridgeGroup = group(world);
  // 侧翼副峰
  path(ridgeGroup, 'M-300 380 L-220 130 L-160 175 L-110 70 L-60 380 Z', {
    fill: paints.ridge, stroke: sub, 'stroke-opacity': 0.55, 'stroke-width': 1.6,
  });
  path(ridgeGroup, 'M300 380 L215 118 L158 172 L105 64 L52 380 Z', {
    fill: paints.ridge, stroke: sub, 'stroke-opacity': 0.55, 'stroke-width': 1.6,
  });
  // 中央主峰岩柱（棱角分明的玄武岩+金紫裂脉）
  path(ridgeGroup, 'M-155 400 L-96 140 L-46 58 L0 -235 L48 48 L102 128 L165 400 Z', {
    fill: paints.ridge, stroke: main, 'stroke-width': 2.2,
  });
  // 受光切面
  path(ridgeGroup, 'M0 -235 L-46 58 L-10 380 L48 48 Z', {
    fill: paints.ridgeLit, opacity: 0.85,
  });
  // 耀眼金色/紫色裂隙脉络
  path(ridgeGroup,
    'M0 -220 L-12 -120 L18 -40 L-8 60 L20 180 L0 330 ' +
    'M-12 -120 L-58 20 M18 -40 L74 115 M-8 60 L-92 195 M20 180 L110 275',
    { stroke: main, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.92 }
  );
  path(ridgeGroup, 'M0 -220 L-12 -120 L18 -40 L-8 60 L20 180 L0 330', {
    stroke: '#FFF9D8', 'stroke-width': 1.1, opacity: 0.95,
  });

  // 中层 & 前层枪笼
  const midSpears = group(world);
  const frontSpears = group(world);

  // 枪笼锁合横环（Beat 3 张力锁定）
  const lockRing = add(world, 'ellipse', {
    cx: 0, cy: 10, rx: 410, ry: 52, stroke: main, 'stroke-width': 2.6, 'stroke-dasharray': '22 10', opacity: 0,
  });

  const spearEls = SPEAR_TIERS.map(([x, h, w, ang, delay, tier]) => {
    const parent = tier === 0 ? backSpears : tier === 1 ? midSpears : frontSpears;
    const el = makeSpearShape(fx, parent, w, h, paints.spear, main, sub);
    return { el, x, h, ang, delay, tier };
  });

  // 碎石岩块（地脊抬升时抛飞）
  const rocks = Array.from({ length: 22 }, () => ({
    x: (rand() - 0.5) * 280,
    vx: (rand() - 0.5) * 260,
    vy: -(160 + rand() * 300),
    s: 8 + rand() * 16,
    rot: rand() * 360,
    spin: (rand() - 0.5) * 420,
    el: path(world, 'M-1 -0.6 L0.2 -1 L1 -0.1 L0.4 1 L-0.8 0.7 Z', {
      fill: '#231636', stroke: main, 'stroke-width': 0.08, opacity: 0,
    }),
  }));

  // 顶点圣枪星芒
  const crownStar = glint(world, 0, -235, 36, '#FFF7CC');
  crownStar.setAttribute('opacity', 0);

  // 瞬时耀白闪光
  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFEBA8', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.14, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.96);
    aura.setAttribute('opacity', env * (0.38 + 0.62 * pulse(t, 0.42, 0.52, 0.74, 0.94)));

    // 地面法阵浮现并脉动
    const sealOp = pulse(t, 0.04, 0.18, 0.82, 0.96);
    const sealScale = lerp(0.65, 1.04, easeOutCubic(ramp(0.04, 0.24, t)));
    put(sealGroup, `translate(0 258) scale(${sealScale.toFixed(3)})`, sealOp);

    // 层层枪笼自下方翻起合围
    spearEls.forEach(({ el, x, ang, delay, tier }) => {
      const riseStart = 0.14 + delay;
      const rise = easeOutBack(ramp(riseStart, riseStart + 0.20, t));
      const exit = ramp(0.84 + tier * 0.02, 0.98, t);
      const op = ramp(riseStart, riseStart + 0.08, t) * (1 - exit);
      // 翻起角度：从水平压倒 (+sign*78°) 翻升到竖立合围 (ang)
      const dir = x < 0 ? -1 : 1;
      const foldAng = lerp(dir * 78, ang, clamp(rise, 0, 1.05));
      // Beat 4 略微向外震颤张开
      const tremor = pulse(t, surgeStart, surgeStart + 0.08, 0.62, 0.78) * dir * 6;
      const baseY = lerp(420, 360 - tier * 18, clamp(rise, 0, 1.02)) + exit * 120;
      put(el, `translate(${(x + tremor).toFixed(1)} ${baseY.toFixed(1)}) rotate(${foldAng.toFixed(2)})`, op * (tier === 0 ? 0.66 : tier === 1 ? 0.86 : 1));
    });

    // Beat 3 枪笼锁环收束
    const lockOp = pulse(t, 0.34, 0.42, surgeStart + 0.06, surgeStart + 0.22);
    const lockSc = lerp(1.32, 0.96, easeOutCubic(ramp(0.34, surgeStart, t)));
    put(lockRing, `scale(${lockSc.toFixed(3)})`, lockOp * 0.88);

    // Beat 4 中央地脊（Kur）自冥渊猛烈抬升！
    const rRise = easeOutCubic(ramp(surgeStart, surgeStart + 0.22, t));
    const rSink = ramp(0.86, 1.0, t);
    const rY = lerp(520, 35, rRise) + rSink * 180;
    const rOp = ramp(surgeStart - 0.02, surgeStart + 0.08, t) * (1 - rSink);
    put(ridgeGroup, `translate(0 ${rY.toFixed(1)})`, rOp);

    // 抛飞岩块
    rocks.forEach((rk) => {
      const q = (t - surgeStart) / 0.46;
      if (q <= 0 || q >= 1) {
        rk.el.setAttribute('opacity', 0);
        return;
      }
      const rx = rk.x + rk.vx * q;
      const ry = 230 + rk.vy * q + 380 * q * q;
      put(rk.el, `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) rotate(${(rk.rot + rk.spin * q).toFixed(1)}) scale(${rk.s})`, (1 - q) ** 1.15);
    });

    // 峰顶星芒与爆发闪光
    const cs = pulse(t, surgeStart + 0.08, surgeStart + 0.16, 0.72, 0.90);
    put(crownStar, `translate(0 ${(rY - 235).toFixed(1)}) scale(${lerp(0.3, 2.2, cs)}) rotate(${t * 48})`, cs);
    const fp = pulse(t, surgeStart, surgeStart + 0.015, surgeStart + 0.03, surgeStart + 0.075);
    flash.setAttribute('opacity', fp * 0.36);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.16, 0.86, 1.0);
    const surgePow = pulse(t, surgeStart, surgeStart + 0.06, 0.68, 0.92);

    // 冥界地裂紫金辉光（背层）
    if (env > 0.02) {
      const gW = lerp(140, 420, easeOutCubic(ramp(0.18, surgeStart + 0.16, t)));
      light(back, 0, 260, gW, 95, env * (0.45 + 0.5 * surgePow), false);
    }

    // 枪笼上升时的金色划痕与紫火
    if (t > 0.14 && t < 0.78) {
      for (let i = 0; i < SPEAR_TIERS.length; i += 2) {
        const [x, , , , delay] = SPEAR_TIERS[i];
        const a = pulse(t, 0.14 + delay, 0.24 + delay, 0.52, 0.72);
        if (a > 0.02) light(back, x * 0.85, 60, 48, 175, a * 0.38, i % 4 === 0);
      }
    }

    // Beat 4: 地脊爆发垂直光柱与双重冲击环
    const sAge = (t - surgeStart) / 0.34;
    if (sAge > 0 && sAge < 1) {
      const k = easeOutCubic(sAge);
      const fade = (1 - sAge) ** 1.3;
      // 垂直魂火柱
      front.save();
      const pg = front.createLinearGradient(0, 320, 0, -340);
      pg.addColorStop(0, '#FFFFFF');
      pg.addColorStop(0.28, main);
      pg.addColorStop(0.68, sub);
      pg.addColorStop(1, 'rgba(142,75,255,0)');
      front.globalAlpha = fade * 0.78;
      front.fillStyle = pg;
      const bw = 95 * (1 - sAge * 0.45);
      front.fillRect(-bw, -360, bw * 2, 700);
      front.restore();

      arc(front, 0, 240, 80 + k * 480, 22 + k * 96, 0, tau, main, 4.5 * fade, fade);
      arc(front, 0, 180, 50 + k * 340, 14 + k * 66, 0, tau, sub, 3.2 * fade, fade * 0.9);
      light(front, 0, 80, 160 + k * 190, 220 + k * 140, fade * 0.7, true);
    }

    // 冥府魂火微尘缓缓升起（金灯与紫魄）
    const count = Math.min(pool.length, 280);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      const px = (p.u - 0.5) * 1180 + Math.sin(t * 3.8 + p.a) * 26;
      const speed = surgePow > 0.2 ? 1.8 : 0.7;
      const py = 340 - ((t * speed * (0.45 + p.v * 0.9) + p.w) % 1) * 680;
      const a = env * (0.3 + 0.65 * (0.5 + 0.5 * Math.sin(t * 6 + p.i)));
      spark(px, py, 0, 18 + p.z * 26 * (1 + surgePow), 1.0 + p.z * 2.1, a * 0.85, i % 3 !== 0);
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
