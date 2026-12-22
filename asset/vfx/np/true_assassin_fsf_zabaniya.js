import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 真暗杀者（FSF）· 妄想幻影·深渊之影（Zabaniya）
// 5.4s 五拍编排：月夜切面骤暗 → 幽影绷带与银白弯刃潜行 → 无声死寂 → 交叉闪斩与三道冷蓝虚空裂痕 → 裂痕缝合归寂
// 1. 0.00–0.20 极简月夜切面：黑白蓝高对比斜切幕降下，悬月冷光勾勒死角阴影
// 2. 0.20–0.44 死角潜行：幽影绷带从四角无声蜿蜒缠向中心，双柄银白弯刃自盲区滑出
// 3. 0.44–0.52 无声死寂：空气凝滞，弯刃尖端与三道待裂虚空线闪起冰白冷芒
// 4. 0.52–0.78 幻影交叉与虚空裂痕：银刃三段交错无声闪现，画面撕裂出三道冷蓝虚空裂痕并爆散断带
// 5. 0.78–1.00 深渊余韵：裂痕收拢为发丝冷线，碎影尘屑静默飘落
const defaults = {
  id: 'true_assassin_fsf_zabaniya',
  mainColor: '#3C5E8A',
  subColor: '#D6E8FF',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInQuart = (x) => clamp(x) ** 4;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawTrueAssassinZabaniya);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.52 && t < 0.58) amp = 13 * (1 - (t - 0.52) / 0.06);
  else if (t >= 0.58 && t < 0.64) amp = 16 * (1 - (t - 0.58) / 0.06);
  else if (t >= 0.64 && t < 0.74) amp = 19 * (1 - (t - 0.64) / 0.10) ** 1.6;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 360) * 0.6 + Math.cos(t * 520 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 410 + 0.9) * 0.6 + Math.sin(t * 590 + 1.4) * 0.4) * amp * 0.85
  };
}

function curvedBladePath() {
  // 银白弯刃（哈桑系弧形短刀）轮廓，原点位于护手
  return 'M-8 0 L-4 -18 Q18 -118 118 -206 Q54 -96 18 0 Z';
}

function drawTrueAssassinZabaniya(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 9042) + 7);

  // 极简黑白蓝月夜背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '72%', cy: '18%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#1B2D45', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '42%', 'stop-color': '#090F1A', 'stop-opacity': 0.98 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020408', 'stop-opacity': 0.99 });

  // 银白弯刃渐变
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': '#1E2F47' });
  add(bladeGrad, 'stop', { offset: '44%', 'stop-color': '#9CBCE0' });
  add(bladeGrad, 'stop', { offset: '78%', 'stop-color': '#EDF6FF' });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF' });

  // 冷蓝虚空裂痕内部深渊渐变
  const riftGrad = add(defs, 'linearGradient', { id: `${prefix}-rift`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(riftGrad, 'stop', { offset: '0%', 'stop-color': '#0B1626' });
  add(riftGrad, 'stop', { offset: '45%', 'stop-color': main });
  add(riftGrad, 'stop', { offset: '50%', 'stop-color': '#E8F4FF' });
  add(riftGrad, 'stop', { offset: '55%', 'stop-color': main });
  add(riftGrad, 'stop', { offset: '100%', 'stop-color': '#040912' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 高对比月夜几何切面与冷月
  const moonGroup = group(root);
  const moonHalo = halo(moonGroup, 260, 260, 0.42);
  put(moonHalo, 'translate(330 -185)');
  add(moonGroup, 'circle', { cx: 330, cy: -185, r: 86, fill: sub, opacity: 0.92 });
  add(moonGroup, 'circle', { cx: 306, cy: -202, r: 78, fill: '#0A111D', opacity: 0.95 });

  // 黑白蓝对角月夜切面
  const leftFacet = path(root, 'M-740 -440 L180 -440 L-220 440 L-740 440 Z', { fill: '#030509', opacity: 0.88 });
  const rightFacet = path(root, 'M740 -440 L310 -440 L740 160 Z', { fill: '#0D1726', opacity: 0.6 });
  const sliceLine = add(root, 'line', { x1: 180, y1: -440, x2: -220, y2: 440, stroke: sub, 'stroke-width': 1.2, opacity: 0.35 });

  // Beat 2: 四角无声蔓延的幽影绷带
  const bandageGroup = group(root);
  const bandageSpecs = [
    { d: 'M-680 -220 C-420 -180 -310 -40 -60 -15 C140 10 310 -90 660 -140', w: 18, len: 1500 },
    { d: 'M680 210 C420 190 290 60 20 20 C-190 -10 -340 110 -680 185', w: 22, len: 1540 },
    { d: 'M-640 320 C-410 170 -200 120 35 -10 C220 -110 390 -240 650 -310', w: 12, len: 1520 },
    { d: 'M-520 -360 C-330 -190 -150 -80 40 35 C220 140 410 210 660 290', w: 14, len: 1480 },
    { d: 'M690 -40 C480 -25 250 80 0 18 C-250 -44 -480 -10 -690 45', w: 9, len: 1420 },
    { d: 'M-680 65 C-430 95 -240 -70 -10 -40 C220 -10 410 115 690 70', w: 11, len: 1450 }
  ];
  const bandages = bandageSpecs.map((b, i) => {
    const outer = path(bandageGroup, b.d, {
      stroke: i % 2 === 0 ? '#0C1524' : '#182840',
      'stroke-width': b.w,
      'stroke-linecap': 'butt',
      'stroke-dasharray': b.len,
      'stroke-dashoffset': b.len
    });
    const edge = path(bandageGroup, b.d, {
      stroke: i % 2 === 0 ? sub : '#7DA6D6',
      'stroke-width': 1.2,
      opacity: 0.72,
      'stroke-dasharray': b.len,
      'stroke-dashoffset': b.len
    });
    return { outer, edge, len: b.len, delay: 0.14 + i * 0.032 };
  });

  // Beat 2-4: 双柄银白弯刃
  const makeDagger = (parent) => {
    const g = group(parent);
    path(g, curvedBladePath(), { fill: `url(#${prefix}-blade)`, stroke: '#FFFFFF', 'stroke-width': 1.0 });
    path(g, 'M10 -16 Q28 -96 96 -178', { stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0.85, 'stroke-linecap': 'round' });
    path(g, 'M-18 -2 L20 -4 L16 6 L-14 8 Z', { fill: '#2D415E', stroke: sub, 'stroke-width': 1.0 });
    path(g, 'M-7 6 L9 5 L12 68 L-10 70 Z', { fill: '#0C1320', stroke: '#6E8FB5', 'stroke-width': 1.2 });
    return g;
  };
  const daggerL = makeDagger(root);
  const daggerR = makeDagger(root);
  const daggerC = makeDagger(root);

  // Beat 4: 三道冷蓝虚空裂痕（非规则锯齿撕裂形状）
  const riftGroup = group(root);
  const riftDefs = [
    {
      delay: 0.52,
      d: 'M-520 -260 L-290 -140 L-230 -162 L-40 -52 L90 -12 L240 65 L320 48 L560 190 L300 84 L210 92 L45 14 L-90 -24 L-255 -126 L-330 -108 Z',
      line: 'M-520 -260 L-290 -140 L-230 -162 L-40 -52 L90 -12 L240 65 L320 48 L560 190'
    },
    {
      delay: 0.575,
      d: 'M480 -290 L260 -150 L215 -112 L28 -18 L-70 30 L-245 128 L-340 164 L-540 286 L-315 190 L-215 152 L-40 62 L58 14 L245 -80 L292 -128 Z',
      line: 'M480 -290 L260 -150 L215 -112 L28 -18 L-70 30 L-245 128 L-340 164 L-540 286'
    },
    {
      delay: 0.625,
      d: 'M-70 -350 L-26 -170 L18 -115 L-18 15 L22 92 L-12 225 L14 350 L-28 210 L-8 84 L-44 10 L-10 -120 L-52 -180 Z',
      line: 'M-70 -350 L-26 -170 L18 -115 L-18 15 L22 92 L-12 225 L14 350'
    }
  ];
  const rifts = riftDefs.map((r) => {
    const g = group(riftGroup);
    const outer = path(g, r.d, { fill: '#030812', stroke: main, 'stroke-width': 8, opacity: 0.9 });
    const mid = path(g, r.d, { fill: `url(#${prefix}-rift)`, stroke: sub, 'stroke-width': 2.2 });
    const core = path(g, r.line, { stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linejoin': 'bevel' });
    const hair = path(g, r.line, { stroke: sub, 'stroke-width': 1.2, opacity: 0.8 });
    return { g, outer, mid, core, hair, delay: r.delay };
  });

  // 刀锋闪斩轨迹
  const slashArcs = [
    path(root, 'M-640 -290 Q-10 -65 620 215', { stroke: '#FFFFFF', 'stroke-width': 4.5, 'stroke-linecap': 'round' }),
    path(root, 'M620 -310 Q40 -40 -610 270', { stroke: '#E5F2FF', 'stroke-width': 4.0, 'stroke-linecap': 'round' }),
    path(root, 'M-90 -370 Q15 0 -10 370', { stroke: '#FFFFFF', 'stroke-width': 5.0, 'stroke-linecap': 'round' })
  ];

  // 死寂闪光星芒
  const holdGlints = [
    { el: glint(root, -220, -110, 1, '#FFFFFF'), x: -220, y: -110 },
    { el: glint(root, 235, 95, 1, '#D6E8FF'), x: 235, y: 95 },
    { el: glint(root, -12, -16, 1, '#FFFFFF'), x: -12, y: -16 }
  ];

  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#E8F3FF', opacity: 0 });

  // 断带碎条（Canvas 2D）
  const strips = Array.from({ length: 42 }, () => {
    const ang = rand() * tau;
    const spd = 190 + rand() * 520;
    return {
      x: (rand() - 0.5) * 380,
      y: (rand() - 0.5) * 260,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd + 30,
      len: 28 + rand() * 68,
      w: 3 + rand() * 6,
      rot: rand() * tau,
      spin: (rand() - 0.5) * 8,
      delay: 0.52 + rand() * 0.14
    };
  });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0, 0.09, 0.88, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    moonGroup.setAttribute('opacity', (bgOp * (1 - ramp(0.50, 0.66, t) * 0.65)).toFixed(3));
    const facetShift = lerp(-120, 0, easeOutCubic(clamp(t / 0.2)));
    put(leftFacet, `translate(${facetShift.toFixed(1)} 0)`, (bgOp * 0.86).toFixed(3));
    put(rightFacet, `translate(${(-facetShift).toFixed(1)} 0)`, (bgOp * 0.64).toFixed(3));
    sliceLine.setAttribute('opacity', (pulse(t, 0.02, 0.16, 0.72, 0.94) * 0.48).toFixed(3));

    // Beat 2: 幽影绷带无声收束
    const bandOp = pulse(t, 0.12, 0.26, 0.58, 0.76);
    bandages.forEach((b) => {
      const p = easeOutCubic(clamp((t - b.delay) / 0.26));
      const dashOff = (1 - p) * b.len;
      b.outer.setAttribute('stroke-dashoffset', dashOff.toFixed(1));
      b.edge.setAttribute('stroke-dashoffset', dashOff.toFixed(1));
      b.outer.setAttribute('opacity', (bandOp * 0.92).toFixed(3));
      b.edge.setAttribute('opacity', (bandOp * 0.74).toFixed(3));
    });

    // Beat 2-4: 弯刃潜行与交错闪斩
    const dLOp = pulse(t, 0.20, 0.32, 0.57, 0.66);
    const dROp = pulse(t, 0.25, 0.36, 0.62, 0.71);
    const dCOp = pulse(t, 0.46, 0.52, 0.67, 0.76);
    const lungeL = easeInQuart(clamp((t - 0.48) / 0.08));
    const lungeR = easeInQuart(clamp((t - 0.53) / 0.08));
    const lungeC = easeInQuart(clamp((t - 0.58) / 0.08));
    put(daggerL,
      `translate(${lerp(-390, 320, lungeL).toFixed(1)} ${lerp(-180, 140, lungeL).toFixed(1)}) rotate(${lerp(122, 112, lungeL).toFixed(1)}) scale(1.18)`,
      dLOp.toFixed(3)
    );
    put(daggerR,
      `translate(${lerp(385, -310, lungeR).toFixed(1)} ${lerp(-205, 165, lungeR).toFixed(1)}) rotate(${lerp(-124, -116, lungeR).toFixed(1)}) scale(1.15)`,
      dROp.toFixed(3)
    );
    put(daggerC,
      `translate(${lerp(-40, 10, lungeC).toFixed(1)} ${lerp(-290, 260, lungeC).toFixed(1)}) rotate(172) scale(1.26)`,
      dCOp.toFixed(3)
    );

    // 死寂凝缩闪芒
    holdGlints.forEach((hg, idx) => {
      const gOp = pulse(t, 0.43 + idx * 0.015, 0.475 + idx * 0.01, 0.505, 0.545);
      put(hg.el, `translate(${hg.x} ${hg.y}) scale(${(gOp * (idx === 2 ? 48 : 34)).toFixed(1)})`, (gOp * 0.95).toFixed(3));
    });

    // 银刃闪线
    slashArcs.forEach((ln, idx) => {
      const t0 = 0.515 + idx * 0.055;
      const op = pulse(t, t0, t0 + 0.018, t0 + 0.06, t0 + 0.14);
      ln.setAttribute('opacity', (op * 0.95).toFixed(3));
      ln.setAttribute('stroke-width', (lerp(11, 1.2, ramp(t0, t0 + 0.12, t))).toFixed(2));
    });

    // 三道冷蓝虚空裂痕撕开 → 缓慢闭合
    rifts.forEach((r) => {
      const open = easeOutCubic(clamp((t - r.delay) / 0.05));
      const hold = pulse(t, r.delay, r.delay + 0.03, 0.72, 0.90);
      const hairOp = pulse(t, r.delay + 0.18, r.delay + 0.25, 0.88, 1);
      if (hold <= 0.01 && hairOp <= 0.01) {
        r.g.setAttribute('opacity', 0);
        return;
      }
      r.g.setAttribute('opacity', 1);
      const sc = lerp(0.15, 1.04, open) * lerp(1, 0.86, ramp(0.76, 0.96, t));
      put(r.g, `scale(${lerp(0.6, 1, open).toFixed(3)} ${sc.toFixed(3)})`);
      r.outer.setAttribute('opacity', (hold * 0.95).toFixed(3));
      r.mid.setAttribute('opacity', (hold * 0.92).toFixed(3));
      r.core.setAttribute('opacity', (hold * 0.98).toFixed(3));
      r.hair.setAttribute('opacity', (hairOp * 0.75).toFixed(3));
    });

    // 冷白瞬间反转闪光
    const f1 = t >= 0.52 && t < 0.545 ? 0.52 * (1 - (t - 0.52) / 0.025) : 0;
    const f2 = t >= 0.575 && t < 0.60 ? 0.44 * (1 - (t - 0.575) / 0.025) : 0;
    const f3 = t >= 0.625 && t < 0.66 ? 0.62 * (1 - (t - 0.625) / 0.035) : 0;
    flash.setAttribute('opacity', Math.max(f1, f2, f3).toFixed(3));

    // Canvas 2D 锁步震屏
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // 断带飘散
    if (t >= 0.52 && t < 0.98) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      strips.forEach((s) => {
        const q = (t - s.delay) / 0.36;
        if (q <= 0 || q >= 1) return;
        const px = s.x + s.vx * q;
        const py = s.y + s.vy * q + 140 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(s.rot + s.spin * q);
        front.globalAlpha = (1 - q) ** 1.3 * 0.78;
        front.fillStyle = q < 0.25 ? sub : '#16263D';
        front.fillRect(-s.len / 2, -s.w / 2, s.len, s.w);
        front.strokeStyle = sub;
        front.lineWidth = 0.7;
        front.strokeRect(-s.len / 2, -s.w / 2, s.len, s.w);
        front.restore();
      });
      front.restore();
    }

    // 极简冷蓝光尘粒子
    if (t >= 0.08 && t < 0.52) {
      const mOp = pulse(t, 0.08, 0.22, 0.44, 0.52);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1240;
        const y = ((p.v + t * 0.25) % 1 - 0.5) * 700;
        light(front, x, y, 2.2 + p.w * 4.5, 2.2 + p.w * 4.5, mOp * 0.36, i % 3 === 0);
      }
    } else if (t >= 0.52 && t < 0.84) {
      const burst = pulse(t, 0.52, 0.55, 0.68, 0.84);
      light(back, 0, 0, 520 * burst, 320 * burst, burst * 0.48, false);
      light(front, 0, 0, 260 * burst, 180 * burst, burst * 0.42, true);
      for (let i = 0; i < Math.floor(pool.length * 0.52); i++) {
        const p = pool[i];
        const dist = ((t - 0.52) * 1180 + p.v * 260) % 680;
        const x = p.c * dist * 1.15;
        const y = p.s * dist * 0.72;
        spark(x, y, -p.c * 38, -p.s * 26, 0.9 + p.z * 2.0, burst * 0.84, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const aft = pulse(t, 0.82, 0.86, 0.93, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.18); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 900;
        const y = ((p.v + t * 0.42) % 1 - 0.5) * 620;
        light(front, x, y, 2.0 + p.w * 4.0, 2.0 + p.w * 4.0, aft * 0.35, i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });
}
