import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 开膛手杰克（伪狂）· 恶魔从地狱归来（From Hell）
// 6.0s 五拍编排：逆转怀表 → 群影眼瞳与齿轮 → 死寂锁针 → 巨兽利爪裂地 → 血雾余烬
// 1. 0.00–0.22 雾都怀表展阵：猩红夜雾弥漫，巨大维多利亚怀表与镂空齿轮浮现并开始逆转
// 2. 0.22–0.47 群影眼瞳凝聚：数百猩红眼瞳于暗雾中睁开，随崩解的齿轮漩涡汇聚为暗红巨兽暗影与高举利爪
// 3. 0.47–0.54 十二点死寂：指针锁死逆跳颤动，巨兽瞳孔与爪尖闪过猩红高光
// 4. 0.54–0.81 恶魔利爪裂地：五道遮天巨爪斜向挥裂全屏，撕开白炽猩红裂隙、碎裂表盘玻璃与爆散齿轮
// 5. 0.81–1.00 雾都余烬：残破指针缓停，猩红爪痕化作细锐光丝与余烬飘散
const defaults = {
  id: 'jack_fsf_from_hell',
  mainColor: '#FF2E3B',
  subColor: '#7B1628',
  durationMs: 6000
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawJackFromHell);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  let biasY = 1;
  if (t >= 0.47 && t < 0.54) {
    amp = 2.6 * ramp(0.47, 0.54, t);
  } else if (t >= 0.54 && t < 0.74) {
    amp = 20 * (1 - (t - 0.54) / 0.20) ** 1.45;
    biasX = 1.45;
    biasY = 1.15;
  } else if (t >= 0.74 && t < 0.86) {
    amp = 4.2 * (1 - ramp(0.74, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 265) * 0.55 + Math.cos(t * 412 + 0.4) * 0.45) * amp * biasX,
    sy: (Math.cos(t * 308 + 0.7) * 0.58 + Math.sin(t * 448 + 1.5) * 0.42) * amp * biasY
  };
}

function gearPath(rIn, rRoot, rTip, teeth) {
  const parts = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * tau;
    const a1 = ((i + 0.18) / teeth) * tau;
    const a2 = ((i + 0.34) / teeth) * tau;
    const a3 = ((i + 0.62) / teeth) * tau;
    const a4 = ((i + 0.78) / teeth) * tau;
    parts.push(
      `${i === 0 ? 'M' : 'L'}${(Math.cos(a0) * rRoot).toFixed(1)} ${(Math.sin(a0) * rRoot).toFixed(1)} ` +
      `L${(Math.cos(a1) * rRoot).toFixed(1)} ${(Math.sin(a1) * rRoot).toFixed(1)} ` +
      `L${(Math.cos(a2) * rTip).toFixed(1)} ${(Math.sin(a2) * rTip).toFixed(1)} ` +
      `L${(Math.cos(a3) * rTip).toFixed(1)} ${(Math.sin(a3) * rTip).toFixed(1)} ` +
      `L${(Math.cos(a4) * rRoot).toFixed(1)} ${(Math.sin(a4) * rRoot).toFixed(1)}`
    );
  }
  parts.push('Z');
  if (rIn > 0) {
    parts.push(`M${rIn.toFixed(1)} 0 A${rIn.toFixed(1)} ${rIn.toFixed(1)} 0 1 0 ${(-rIn).toFixed(1)} 0 A${rIn.toFixed(1)} ${rIn.toFixed(1)} 0 1 0 ${rIn.toFixed(1)} 0 Z`);
  }
  return parts.join(' ');
}

function eyePath(w, h) {
  return `M${(-w).toFixed(1)} 0 Q0 ${(-h).toFixed(1)} ${w.toFixed(1)} 0 Q0 ${h.toFixed(1)} ${(-w).toFixed(1)} 0 Z`;
}

function drawJackFromHell(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 6661) + 19);

  // 雾都深红黑雾背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '46%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#380710', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#140308', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#050103', 'stop-opacity': 0.99 });

  // 怀表金属边渐变
  const brassGrad = add(defs, 'linearGradient', { id: `${prefix}-brass`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(brassGrad, 'stop', { offset: '0%', 'stop-color': '#FFD1D6' });
  add(brassGrad, 'stop', { offset: '34%', 'stop-color': main });
  add(brassGrad, 'stop', { offset: '70%', 'stop-color': sub });
  add(brassGrad, 'stop', { offset: '100%', 'stop-color': '#2B050B' });

  // 巨爪暗红熔芯渐变
  const clawGrad = add(defs, 'linearGradient', { id: `${prefix}-claw`, x1: '100%', y1: '0%', x2: '0%', y2: '100%' });
  add(clawGrad, 'stop', { offset: '0%', 'stop-color': '#180206', 'stop-opacity': 0.95 });
  add(clawGrad, 'stop', { offset: '55%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(clawGrad, 'stop', { offset: '86%', 'stop-color': main, 'stop-opacity': 0.98 });
  add(clawGrad, 'stop', { offset: '100%', 'stop-color': '#FFF0F0', 'stop-opacity': 1 });

  // 撕裂痕光芯渐变
  const slashGrad = add(defs, 'linearGradient', { id: `${prefix}-slash`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(slashGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(slashGrad, 'stop', { offset: '20%', 'stop-color': '#FF646E', 'stop-opacity': 0.9 });
  add(slashGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(slashGrad, 'stop', { offset: '82%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(slashGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  // 雾带渐变
  const fogGrad = add(defs, 'radialGradient', { id: `${prefix}-fog`, cx: '50%', cy: '50%', r: '50%' });
  add(fogGrad, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0.62 });
  add(fogGrad, 'stop', { offset: '55%', 'stop-color': '#25040B', 'stop-opacity': 0.35 });
  add(fogGrad, 'stop', { offset: '100%', 'stop-color': '#090104', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const fogBack = group(root);
  const fogPuffs = Array.from({ length: 10 }, (_, i) => {
    const x = (rand() - 0.5) * 1160;
    const y = (rand() - 0.5) * 520 + (i % 2 === 0 ? 110 : -80);
    const rx = 210 + rand() * 220;
    const ry = 85 + rand() * 90;
    const el = add(fogBack, 'ellipse', { cx: 0, cy: 0, rx, ry, fill: `url(#${prefix}-fog)`, opacity: 0.72 });
    return { el, x, y, speed: (rand() - 0.5) * 70, ph: rand() * tau };
  });

  const coreHalo = halo(root, 460, 420, 0);

  // Beat 1-2: 伦敦雾都怀表与镂空齿轮
  const clockGroup = group(root);
  const outerGears = [
    { x: -165, y: -110, rIn: 48, rRoot: 74, rTip: 88, teeth: 14, dir: -1, spd: 2.2 },
    { x: 182, y: 120, rIn: 36, rRoot: 58, rTip: 70, teeth: 12, dir: 1, spd: -2.9 },
    { x: 195, y: -135, rIn: 22, rRoot: 42, rTip: 52, teeth: 10, dir: -1, spd: 3.6 },
    { x: -195, y: 142, rIn: 30, rRoot: 52, rTip: 62, teeth: 11, dir: 1, spd: -3.2 },
    { x: 0, y: 0, rIn: 145, rRoot: 162, rTip: 174, teeth: 24, dir: -1, spd: 1.4 }
  ].map((g, idx) => {
    const el = path(clockGroup, gearPath(g.rIn, g.rRoot, g.rTip, g.teeth), {
      fill: idx === 4 ? 'none' : sub,
      'fill-opacity': idx === 4 ? 0 : 0.34,
      'fill-rule': 'evenodd',
      stroke: idx % 2 === 0 ? main : '#FF9AA2',
      'stroke-width': idx === 4 ? 1.8 : 1.4
    });
    return { el, ...g };
  });

  // 怀表外圈与挂环
  const watchFrame = group(clockGroup);
  add(watchFrame, 'path', { d: 'M-24 -226 L-18 -260 L18 -260 L24 -226 Z', fill: `url(#${prefix}-brass)`, stroke: '#FFCFD4', 'stroke-width': 1.2 });
  add(watchFrame, 'circle', { cx: 0, cy: -282, r: 24, stroke: `url(#${prefix}-brass)`, 'stroke-width': 6 });
  add(watchFrame, 'circle', { r: 226, stroke: `url(#${prefix}-brass)`, 'stroke-width': 9 });
  add(watchFrame, 'circle', { r: 211, stroke: '#FFE1E4', 'stroke-width': 1.2, 'stroke-opacity': 0.65 });
  add(watchFrame, 'circle', { r: 196, stroke: main, 'stroke-width': 2.2, 'stroke-dasharray': '10 6' });
  add(watchFrame, 'circle', { r: 132, stroke: '#FF707B', 'stroke-width': 1, 'stroke-opacity': 0.55 });

  // 罗马数字刻度
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 60; i++) {
    const ang = (i / 60) * tau - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const r0 = isMajor ? 182 : 190;
    const r1 = 196;
    add(watchFrame, 'line', {
      x1: (Math.cos(ang) * r0).toFixed(1),
      y1: (Math.sin(ang) * r0).toFixed(1),
      x2: (Math.cos(ang) * r1).toFixed(1),
      y2: (Math.sin(ang) * r1).toFixed(1),
      stroke: isMajor ? '#FFF0F0' : main,
      'stroke-width': isMajor ? 2.4 : 1.0,
      opacity: isMajor ? 0.92 : 0.55
    });
  }
  romans.forEach((txt, i) => {
    const ang = (i / 12) * tau - Math.PI / 2;
    const tx = Math.cos(ang) * 164;
    const ty = Math.sin(ang) * 164 + 6;
    const tEl = add(watchFrame, 'text', {
      x: tx.toFixed(1),
      y: ty.toFixed(1),
      fill: '#FFE5E8',
      'font-size': i % 3 === 0 ? 22 : 15,
      'font-family': 'Georgia, "Times New Roman", serif',
      'font-weight': 'bold',
      'text-anchor': 'middle',
      opacity: 0.9
    });
    tEl.textContent = txt;
  });

  // 怀表逆转指针
  const hourHand = group(watchFrame);
  path(hourHand, 'M0 24 L-7 0 L-3 -104 L0 -122 L3 -104 L7 0 Z', { fill: '#FFE7EA', stroke: main, 'stroke-width': 1.2 });
  const minHand = group(watchFrame);
  path(minHand, 'M0 32 L-5 0 L-2 -162 L0 -184 L2 -162 L5 0 Z', { fill: main, stroke: '#FFF0F0', 'stroke-width': 1.0 });
  const secHand = group(watchFrame);
  path(secHand, 'M-1.4 36 L1.4 36 L0.8 -196 L-0.8 -196 Z', { fill: '#FFFFFF' });
  add(watchFrame, 'circle', { r: 9, fill: '#FFF0F0', stroke: sub, 'stroke-width': 3 });

  // Beat 2-3: 群影与巨兽剪影、中心巨瞳
  const beastGroup = group(root);
  path(beastGroup,
    'M-360 320 C-390 120 -310 -80 -210 -210 C-260 -130 -205 -125 -150 -168 ' +
    'C-115 -245 -50 -310 0 -330 C50 -310 115 -245 150 -168 C205 -125 260 -130 210 -210 ' +
    'C310 -80 390 120 360 320 Z',
    { fill: '#120206', stroke: main, 'stroke-width': 2.0, 'stroke-opacity': 0.52 }
  );
  // 中心恶魔双瞳
  const heroEyes = [
    { x: -78, y: -74, rot: 14 },
    { x: 78, y: -74, rot: -14 }
  ].map((e) => {
    const g = group(beastGroup);
    put(g, `translate(${e.x} ${e.y}) rotate(${e.rot})`);
    path(g, eyePath(46, 20), { fill: '#2D040C', stroke: main, 'stroke-width': 2.2 });
    path(g, eyePath(28, 12), { fill: main });
    path(g, 'M0 -13 L5 0 L0 13 L-5 0 Z', { fill: '#140105' });
    add(g, 'circle', { cx: -7, cy: -4, r: 2.8, fill: '#FFFFFF' });
    return g;
  });

  // 巨型恶魔五趾利爪（Beat 2蓄势 / Beat 4挥裂）
  const clawSweepGroup = group(root);
  const talonSpecs = [
    { dy: -158, len: 590, w: 38, curve: -64 },
    { dy: -82, len: 680, w: 48, curve: -32 },
    { dy: 0, len: 740, w: 54, curve: 0 },
    { dy: 86, len: 675, w: 46, curve: 34 },
    { dy: 164, len: 580, w: 34, curve: 62 }
  ];
  const clawBlades = talonSpecs.map((s) => {
    const g = group(clawSweepGroup);
    const d = `M320 ${s.dy - s.w * 0.5} ` +
      `Q${320 - s.len * 0.45} ${s.dy + s.curve * 0.65 - s.w * 0.68} ${320 - s.len} ${s.dy + s.curve} ` +
      `Q${320 - s.len * 0.45} ${s.dy + s.curve * 0.45 + s.w * 0.25} 320 ${s.dy + s.w * 0.48} Z`;
    path(g, d, { fill: `url(#${prefix}-claw)`, stroke: '#FF9EA5', 'stroke-width': 1.5 });
    path(g,
      `M260 ${s.dy - s.w * 0.08} Q${260 - s.len * 0.46} ${s.dy + s.curve * 0.58 - s.w * 0.16} ${320 - s.len * 0.96} ${s.dy + s.curve * 0.96}`,
      { stroke: '#FFFFFF', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.78 }
    );
    return g;
  });

  // Beat 4: 挥裂全屏的猩红裂隙与白炽爪痕
  const slashGroup = group(root);
  const slashSpecs = [
    { x1: 680, y1: -340, x2: -690, y2: 140, w: 38, delay: 0.54 },
    { x1: 710, y1: -230, x2: -660, y2: 240, w: 56, delay: 0.555 },
    { x1: 720, y1: -115, x2: -650, y2: 330, w: 66, delay: 0.568 },
    { x1: 650, y1: 10, x2: -640, y2: 410, w: 48, delay: 0.582 },
    { x1: 590, y1: 120, x2: -580, y2: 440, w: 32, delay: 0.596 }
  ];
  const slashes = slashSpecs.map((s) => {
    const g = group(slashGroup);
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (s.x1 + s.x2) * 0.5;
    const my = (s.y1 + s.y2) * 0.5;
    const outerD = `M${s.x1} ${s.y1} Q${(mx + nx * s.w).toFixed(1)} ${(my + ny * s.w).toFixed(1)} ${s.x2} ${s.y2} ` +
      `Q${(mx - nx * s.w).toFixed(1)} ${(my - ny * s.w).toFixed(1)} ${s.x1} ${s.y1} Z`;
    const coreD = `M${s.x1} ${s.y1} Q${(mx + nx * s.w * 0.3).toFixed(1)} ${(my + ny * s.w * 0.3).toFixed(1)} ${s.x2} ${s.y2} ` +
      `Q${(mx - nx * s.w * 0.3).toFixed(1)} ${(my - ny * s.w * 0.3).toFixed(1)} ${s.x1} ${s.y1} Z`;
    const outer = path(g, outerD, { fill: '#120104', stroke: main, 'stroke-width': 3.5 });
    const glowFill = path(g, outerD, { fill: `url(#${prefix}-slash)`, opacity: 0.85 });
    const core = path(g, coreD, { fill: '#FFFFFF' });
    const hair = add(g, 'line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: '#FFD4D8', 'stroke-width': 1.4, opacity: 0.9 });
    return { g, outer, glowFill, core, hair, ...s };
  });

  // 死寂闪光星芒
  const holdGlint = glint(root, 0, -72, 1, '#FFF2F2');
  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#FFD8DC', opacity: 0 });

  // 预生成数百点猩红群影眼瞳（确定性）
  const swarmEyes = Array.from({ length: 130 }, () => {
    const ang = rand() * tau;
    const dist = 110 + Math.pow(rand(), 0.72) * 520;
    return {
      x0: Math.cos(ang) * dist * 1.15,
      y0: Math.sin(ang) * dist * 0.72,
      ang,
      w: 5 + rand() * 14,
      h: 2.5 + rand() * 6,
      delay: 0.16 + rand() * 0.24,
      tilt: (rand() - 0.5) * 0.45,
      blinkPh: rand() * tau
    };
  });

  // 预生成爆裂齿轮与表盘碎玻璃（确定性）
  const debris = Array.from({ length: 64 }, () => {
    const ang = rand() * tau;
    const spd = 240 + rand() * 640;
    return {
      x: (rand() - 0.5) * 260,
      y: (rand() - 0.5) * 200,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 90,
      size: 6 + rand() * 18,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 14,
      isGear: rand() < 0.34,
      teeth: 6 + Math.floor(rand() * 5),
      delay: 0.54 + rand() * 0.08
    };
  });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    // 背景黑雾与中心光晕
    const bgOp = pulse(t, 0, 0.08, 0.88, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    fogPuffs.forEach((p) => {
      const fxPos = p.x + Math.sin(t * 2.2 + p.ph) * 45 + p.speed * t;
      put(p.el, `translate(${fxPos.toFixed(1)} ${p.y.toFixed(1)})`, (bgOp * (0.45 + 0.35 * pulse(t, 0, 0.15, 0.8, 0.98))).toFixed(3));
    });
    const haloOp = pulse(t, 0.08, 0.32, 0.78, 0.96);
    coreHalo.setAttribute('opacity', (haloOp * 0.65).toFixed(3));

    // Beat 1-3: 怀表与齿轮逆转
    const clockOp = pulse(t, 0.01, 0.14, 0.53, 0.62);
    const clockCollapse = easeInCubic(clamp((t - 0.38) / 0.16));
    const clockScale = lerp(0.86, 1.06, ramp(0, 0.24, t)) * lerp(1, 0.72, clockCollapse);
    const clockShake = t >= 0.46 && t < 0.54 ? Math.sin(t * 340) * 3.2 : 0;
    put(clockGroup, `translate(${clockShake.toFixed(1)} 0) scale(${clockScale.toFixed(3)})`, clockOp.toFixed(3));

    // 逆转加速后刹停
    const revT = clamp(t / 0.47);
    const revAngle = -(revT ** 1.8) * 920;
    outerGears.forEach((g) => {
      put(g.el, `translate(${g.x} ${g.y}) rotate(${(revAngle * g.spd * 0.16).toFixed(1)})`);
    });
    const tickBack = t < 0.47 ? revAngle : revAngle + Math.sin((t - 0.47) * 280) * 2.4;
    put(hourHand, `rotate(${(tickBack * 0.22).toFixed(1)})`);
    put(minHand, `rotate(${(tickBack * 1.15).toFixed(1)})`);
    put(secHand, `rotate(${(tickBack * 2.85).toFixed(1)})`);

    // Beat 2-3: 恶魔巨影浮现
    const beastOp = pulse(t, 0.28, 0.44, 0.68, 0.84);
    const beastSc = lerp(0.76, 1.14, easeOutCubic(clamp((t - 0.28) / 0.28)));
    put(beastGroup, `translate(0 ${lerp(60, -18, ramp(0.28, 0.52, t)).toFixed(1)}) scale(${beastSc.toFixed(3)})`, (beastOp * 0.92).toFixed(3));
    const eyeGlow = pulse(t, 0.32, 0.46, 0.70, 0.86);
    heroEyes.forEach((g, idx) => {
      const sY = 0.2 + 0.95 * easeOutCubic(clamp((t - 0.32) / 0.12));
      put(g, `translate(${idx === 0 ? -78 : 78} -74) rotate(${idx === 0 ? 14 : -14}) scale(1 ${sY.toFixed(2)})`, eyeGlow.toFixed(3));
    });

    // 巨兽利爪蓄势与斜向挥斩
    const clawShow = pulse(t, 0.34, 0.46, 0.68, 0.80);
    const swing = easeInCubic(clamp((t - 0.53) / 0.085));
    const clawX = lerp(380, -490, swing);
    const clawY = lerp(-190, 145, swing);
    const clawRot = lerp(26, -18, swing);
    put(clawSweepGroup, `translate(${clawX.toFixed(1)} ${clawY.toFixed(1)}) rotate(${clawRot.toFixed(1)}) scale(${lerp(0.92, 1.38, swing).toFixed(3)})`, (clawShow * 0.96).toFixed(3));
    clawBlades.forEach((b, i) => {
      const spread = (i - 2) * lerp(2, 14, swing);
      put(b, `translate(0 ${spread.toFixed(1)})`);
    });

    // 死寂高光闪耀
    const glintOp = pulse(t, 0.47, 0.505, 0.525, 0.555);
    put(holdGlint, `translate(-78 -74) scale(${(glintOp * 44).toFixed(1)})`, (glintOp * 0.95).toFixed(3));

    // Beat 4-5: 撕裂大地的五道猩红爪痕
    slashes.forEach((s) => {
      const active = pulse(t, s.delay, s.delay + 0.032, 0.72, 0.90);
      const hairOp = pulse(t, s.delay + 0.16, s.delay + 0.24, 0.88, 1);
      const wipe = easeOutCubic(clamp((t - s.delay) / 0.055));
      if (active <= 0.01 && hairOp <= 0.01) {
        s.g.setAttribute('opacity', 0);
        return;
      }
      s.g.setAttribute('opacity', 1);
      s.outer.setAttribute('opacity', (active * 0.95).toFixed(3));
      s.glowFill.setAttribute('opacity', (active * 0.88).toFixed(3));
      s.core.setAttribute('opacity', (active * 0.96 * (1 - ramp(0.64, 0.84, t))).toFixed(3));
      s.hair.setAttribute('opacity', (hairOp * 0.75).toFixed(3));
      put(s.g, `scale(${lerp(0.4, 1, wipe).toFixed(3)})`);
    });

    flash.setAttribute('opacity', t >= 0.54 && t < 0.575 ? (0.65 * (1 - (t - 0.54) / 0.035)).toFixed(3) : 0);

    // Canvas 2D 锁步震屏绘制
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // 数百猩红眼瞳群影（Beat 2 开眼 → Beat 3 坍缩汇聚）
    const swarmOp = pulse(t, 0.17, 0.30, 0.48, 0.56);
    if (swarmOp > 0.01) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      const pull = easeInCubic(clamp((t - 0.36) / 0.17));
      swarmEyes.forEach((e) => {
        const localOp = swarmOp * ramp(e.delay, e.delay + 0.08, t);
        if (localOp < 0.02) return;
        const ex = lerp(e.x0, 0, pull * 0.88);
        const ey = lerp(e.y0, -68, pull * 0.88);
        const open = Math.max(0.15, Math.sin(t * 9 + e.blinkPh) * 0.3 + 0.72);
        front.save();
        front.translate(ex, ey);
        front.rotate(e.tilt);
        front.globalAlpha = localOp * 0.88;
        front.fillStyle = '#FF2E3B';
        front.beginPath();
        front.moveTo(-e.w, 0);
        front.quadraticCurveTo(0, -e.h * open, e.w, 0);
        front.quadraticCurveTo(0, e.h * open, -e.w, 0);
        front.fill();
        front.fillStyle = '#180105';
        front.beginPath();
        front.ellipse(0, 0, Math.max(1.2, e.w * 0.14), Math.max(1.5, e.h * 0.55 * open), 0, 0, tau);
        front.fill();
        front.restore();
        light(front, ex, ey, e.w * 1.6, e.h * 1.9, localOp * 0.32, false);
      });
      front.restore();
    }

    // 爆裂齿轮与碎玻璃（Beat 4）
    if (t >= 0.54 && t < 0.96) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      debris.forEach((d) => {
        const q = (t - d.delay) / 0.38;
        if (q <= 0 || q >= 1) return;
        const px = d.x + d.vx * q;
        const py = d.y + d.vy * q + 420 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(d.rot0 + d.spin * q);
        front.globalAlpha = (1 - q) ** 1.3 * 0.9;
        if (d.isGear) {
          front.strokeStyle = '#FF7E88';
          front.lineWidth = 2;
          front.beginPath();
          front.arc(0, 0, d.size * 0.65, 0, tau);
          front.stroke();
          for (let k = 0; k < d.teeth; k++) {
            const a = (k / d.teeth) * tau;
            front.beginPath();
            front.moveTo(Math.cos(a) * d.size * 0.65, Math.sin(a) * d.size * 0.65);
            front.lineTo(Math.cos(a) * d.size, Math.sin(a) * d.size);
            front.stroke();
          }
        } else {
          front.fillStyle = q < 0.3 ? '#FFE4E7' : main;
          front.beginPath();
          front.moveTo(-d.size * 0.7, -d.size * 0.25);
          front.lineTo(d.size * 0.9, -d.size * 0.12);
          front.lineTo(d.size * 0.15, d.size * 0.65);
          front.closePath();
          front.fill();
        }
        front.restore();
      });
      front.restore();
    }

    // 爆发加色粒子：向内吸入 → 挥爪炸散 → 雾都余烬
    if (t >= 0.22 && t < 0.54) {
      const pullAmt = ramp(0.22, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const f = 1 - ((t * 1.9 + p.u) % 1);
        const r = 38 + f * 390;
        const x = p.c * r * 1.25;
        const y = p.s * r * 0.78 - 30;
        spark(x, y, -p.c * 30, -p.s * 24, 1.0 + p.z * 1.9, pullAmt * (1 - f) * 0.72, i % 4 === 0);
      }
    } else if (t >= 0.54 && t < 0.86) {
      const blast = pulse(t, 0.54, 0.57, 0.70, 0.86);
      light(back, 0, 20, 480 * blast, 210 * blast, blast * 0.68, false);
      light(front, -40, 40, 340 * blast, 140 * blast, blast * 0.55, true);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const diag = (p.u - 0.5) * 1120;
        const drift = ((t - 0.54) * 1240 + p.v * 340) % 720;
        const x = 420 - drift * 1.4 + diag * 0.25;
        const y = -280 + drift * 0.78 + diag * 0.35;
        spark(x, y, -46, 26, 1.1 + p.z * 2.4, blast * 0.86, i % 3 === 0);
      }
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1020;
        const y = 320 - ((t - 0.84) * 460 + p.v * 420) % 580;
        light(front, x, y, 2.8 + p.w * 4.8, 2.8 + p.w * 4.8, emb * 0.45, i % 3 === 0);
      }
    }

    front.restore();
    back.restore();
  });
}
