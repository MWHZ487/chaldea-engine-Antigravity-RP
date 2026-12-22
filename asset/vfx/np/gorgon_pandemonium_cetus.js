import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 076 · 戈尔贡 · 强制封印·万魔神殿（Pandemonium Cetus）
// 视觉方向：扇形视线压向一个窄区
const defaults = {
  id: 'gorgon_pandemonium_cetus',
  mainColor: '#A8247A',
  subColor: '#FF86B8',
  durationMs: 5800,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawCetus);
}

// 左侧大弧线排列的 7 只石化魔眼，全部形成扇形视线强压至右侧窄区 (FOCUS_X, FOCUS_Y)
const FOCUS_X = 335;
const FOCUS_Y = 6;
const EYES = [
  { x: -495, y: -235, scale: 0.90, delay: 0.00 },
  { x: -535, y: -150, scale: 0.98, delay: 0.02 },
  { x: -560, y: -62,  scale: 1.05, delay: 0.035 },
  { x: -568, y: 24,   scale: 1.12, delay: 0.05 },
  { x: -555, y: 112,  scale: 1.05, delay: 0.035 },
  { x: -522, y: 196,  scale: 0.96, delay: 0.02 },
  { x: -475, y: 268,  scale: 0.88, delay: 0.00 },
];

const crushStart = 0.48;
const crushEnd = 0.76;

function shake(t) {
  let amp = 0;
  if (t >= 0.36 && t < crushStart) amp = 3.6 * ramp(0.36, crushStart, t);
  if (t >= crushStart && t < crushStart + 0.14) amp = Math.max(amp, 14.5 * (1 - (t - crushStart) / 0.14) ** 1.4);
  else if (t >= crushStart + 0.08 && t < crushEnd) amp = Math.max(amp, 5.2 * pulse(t, crushStart + 0.08, crushStart + 0.14, crushEnd - 0.06, crushEnd));
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.56 + Math.cos(t * 428 + 0.6) * 0.44) * amp,
    sy: (Math.cos(t * 238 + 1.3) * 0.64 + Math.sin(t * 360 + 1.9) * 0.36) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: 0.72, cy: 0.5, r: 0.85 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#2b0b24', 'stop-opacity': 0.88 });
  add(bg, 'stop', { offset: 0.55, 'stop-color': '#140514', 'stop-opacity': 0.94 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#050108', 'stop-opacity': 0.98 });

  const iris = add(defs, 'radialGradient', { id: `${prefix}-iris`, cx: 0.5, cy: 0.5, r: 0.5 });
  add(iris, 'stop', { offset: 0, 'stop-color': '#FFFFFF' });
  add(iris, 'stop', { offset: 0.28, 'stop-color': sub });
  add(iris, 'stop', { offset: 0.72, 'stop-color': main });
  add(iris, 'stop', { offset: 1, 'stop-color': '#2a0620' });

  const beam = add(defs, 'linearGradient', { id: `${prefix}-beam`, x1: 0, y1: 0, x2: 1, y2: 0 });
  add(beam, 'stop', { offset: 0, 'stop-color': main, 'stop-opacity': 0.12 });
  add(beam, 'stop', { offset: 0.45, 'stop-color': sub, 'stop-opacity': 0.72 });
  add(beam, 'stop', { offset: 0.92, 'stop-color': '#FFFFFF', 'stop-opacity': 0.95 });
  add(beam, 'stop', { offset: 1, 'stop-color': sub, 'stop-opacity': 0.9 });

  return {
    bg: `url(#${prefix}-bg)`,
    iris: `url(#${prefix}-iris)`,
    beam: `url(#${prefix}-beam)`,
  };
}

function makeMysticEye(fx, parent, irisFill, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 蛇发阴影包框
  path(g, 'M-48 -24 Q-18 -46 18 -34 Q52 -20 60 0 Q48 26 16 34 Q-20 44 -48 22 Q-28 0 -48 -24 Z', {
    fill: '#1b0718', stroke: main, 'stroke-width': 1.8, opacity: 0.9,
  });
  // 眼裂轮廓
  const lid = path(g, 'M-32 0 Q0 -26 38 0 Q0 26 -32 0 Z', {
    fill: '#10030e', stroke: sub, 'stroke-width': 2.0,
  });
  // 虹膜与竖瞳
  const irisEl = add(g, 'circle', { cx: 6, cy: 0, r: 16, fill: irisFill });
  const pupil = add(g, 'ellipse', { cx: 8, cy: 0, rx: 3.4, ry: 14, fill: '#0b0109' });
  const glintDot = add(g, 'circle', { cx: 12, cy: -5, r: 3.2, fill: '#FFFFFF', opacity: 0.95 });
  return { g, lid, irisEl, pupil, glintDot };
}

function drawCetus(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `gorgon_pandemonium_cetus-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(76076);

  const world = group(scene);
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 压迫扇形底膜（宽左侧 → 窄右侧压缩）
  const fanShape = path(world, `M-560 -290 L${FOCUS_X} ${FOCUS_Y - 26} L${FOCUS_X} ${FOCUS_Y + 26} L-560 310 Z`, {
    fill: main, opacity: 0,
  });

  // 7 道独立扇形视线锥束（压缩向窄区）
  const beamLayer = group(world);
  const beamEls = EYES.map((e) => {
    const el = path(beamLayer, '', { fill: paints.beam, opacity: 0 });
    return { el, e };
  });

  // 上下蛇牙封锁边框（将窄区夹紧）
  const topJaw = path(world, `M-620 -340 Q-120 -260 ${FOCUS_X - 40} -92 L${FOCUS_X + 180} -46 L-620 -390 Z`, {
    fill: '#140412', stroke: main, 'stroke-width': 2.0, opacity: 0,
  });
  const botJaw = path(world, `M-620 350 Q-120 270 ${FOCUS_X - 40} 104 L${FOCUS_X + 180} 58 L-620 400 Z`, {
    fill: '#140412', stroke: main, 'stroke-width': 2.0, opacity: 0,
  });

  // 右侧窄区封印框（受压石化裂缝）
  const zoneGroup = group(world, `translate(${FOCUS_X} ${FOCUS_Y})`);
  const bracketTop = path(zoneGroup, 'M-42 -118 H42 L26 -96 H-26 Z', { fill: sub, opacity: 0.9 });
  const bracketBot = path(zoneGroup, 'M-42 118 H42 L26 96 H-26 Z', { fill: sub, opacity: 0.9 });
  const zoneCore = add(zoneGroup, 'ellipse', { rx: 36, ry: 74, stroke: sub, 'stroke-width': 2.4, opacity: 0.9 });
  const crackGroup = group(zoneGroup);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10 + (rand() - 0.5) * 0.25;
    const len = 62 + rand() * 88;
    const mx = Math.cos(a) * len * 0.52 + (rand() - 0.5) * 18;
    const my = Math.sin(a) * len * 0.52 + (rand() - 0.5) * 18;
    path(crackGroup, `M0 0 L${mx.toFixed(1)} ${my.toFixed(1)} L${(Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len).toFixed(1)}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : sub, 'stroke-width': 1.8, 'stroke-linecap': 'round',
    });
  }
  const sealCross = glint(zoneGroup, 0, 0, 38, '#FFFFFF');

  // 魔眼群
  const eyeLayer = group(world);
  const eyeEls = EYES.map((e) => ({ ...makeMysticEye(fx, eyeLayer, paints.iris, main, sub), e }));

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFD1E6', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.16, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.96);

    // 扇形视线压迫窄区进度
    const squeeze = easeInCubic(ramp(0.20, crushStart, t));
    const crushActive = pulse(t, crushStart - 0.04, crushStart + 0.06, crushEnd - 0.08, crushEnd + 0.12);
    const fanHalfY = lerp(195, 22, squeeze) + (t > crushStart ? Math.sin(t * 95) * 3 : 0);
    fanShape.setAttribute('d', `M-560 -290 L${FOCUS_X} ${(FOCUS_Y - fanHalfY).toFixed(1)} L${FOCUS_X} ${(FOCUS_Y + fanHalfY).toFixed(1)} L-560 310 Z`);
    fanShape.setAttribute('opacity', pulse(t, 0.18, 0.34, crushEnd, 0.92) * (0.12 + 0.24 * crushActive));

    // 上下蛇牙向中心压拢
    const jawClose = easeOutCubic(ramp(0.14, crushStart, t));
    const jawExit = ramp(0.84, 1.0, t);
    put(topJaw, `translate(0 ${(1 - jawClose) * -140 + jawClose * 26 - jawExit * 140})`, env * 0.9);
    put(botJaw, `translate(0 ${(1 - jawClose) * 140 - jawClose * 26 + jawExit * 140})`, env * 0.9);

    // 每只魔眼逐次睁开并收束瞳孔
    eyeEls.forEach(({ g, pupil, e }, i) => {
      const open = easeOutCubic(ramp(0.12 + e.delay, 0.28 + e.delay, t));
      const exit = 1 - ramp(0.82, 0.96, t);
      const ang = (Math.atan2(FOCUS_Y - e.y, FOCUS_X - e.x) * 180) / Math.PI;
      const tremor = t >= crushStart && t < crushEnd ? Math.sin(t * 80 + i) * 1.4 : 0;
      put(g, `translate(${(e.x + tremor).toFixed(1)} ${e.y}) rotate(${ang.toFixed(1)}) scale(${e.scale} ${(e.scale * Math.max(0.05, open)).toFixed(3)})`, open * exit);
      pupil.setAttribute('rx', lerp(5.4, 1.6, squeeze).toFixed(2));
    });

    // 7 道独立视线光束：随 squeeze 全部精准压进右侧窄区！
    beamEls.forEach(({ el, e }, i) => {
      const bOp = pulse(t, 0.22 + e.delay, 0.36 + e.delay, crushEnd, 0.90);
      const targetSpread = lerp(145, 16, squeeze);
      const ty = FOCUS_Y + ((i - 3) / 3) * targetSpread;
      const halfStart = lerp(22, 11, crushActive);
      const halfEnd = lerp(34, 4.5, squeeze);
      el.setAttribute('d', `M${e.x + 18} ${e.y - halfStart} L${FOCUS_X + 18} ${(ty - halfEnd).toFixed(1)} L${FOCUS_X + 18} ${(ty + halfEnd).toFixed(1)} L${e.x + 18} ${e.y + halfStart} Z`);
      el.setAttribute('opacity', bOp * (0.42 + 0.52 * crushActive));
    });

    // 窄区受压括弧与石化裂纹
    const zOp = pulse(t, 0.24, 0.40, 0.84, 0.98);
    const pinchY = lerp(115, 24, easeOutCubic(ramp(0.28, crushStart, t)));
    put(bracketTop, `translate(0 ${(pinchY - 115).toFixed(1)})`);
    put(bracketBot, `translate(0 ${(115 - pinchY).toFixed(1)})`);
    zoneCore.setAttribute('ry', lerp(96, 32, squeeze).toFixed(1));
    zoneCore.setAttribute('rx', lerp(44, 18, squeeze).toFixed(1));
    put(zoneGroup, `translate(${FOCUS_X} ${FOCUS_Y})`, zOp);

    const crOp = pulse(t, crushStart + 0.02, crushStart + 0.12, 0.82, 0.98);
    const crSc = lerp(0.25, 1.48, easeOutCubic(clamp((t - crushStart) / 0.22)));
    put(crackGroup, `scale(${crSc.toFixed(3)})`, crOp);
    put(sealCross, `scale(${lerp(0.2, 2.5, crushActive)}) rotate(${t * 50})`, crushActive);

    const fp = pulse(t, crushStart, crushStart + 0.015, crushStart + 0.028, crushStart + 0.068);
    flash.setAttribute('opacity', fp * 0.32);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.16, 0.86, 1.0);
    const crushActive = pulse(t, crushStart, crushStart + 0.05, crushEnd - 0.08, crushEnd + 0.08);
    const squeeze = easeInCubic(ramp(0.20, crushStart, t));

    // 窄区受压聚光核心
    if (env > 0.02) {
      light(back, FOCUS_X, FOCUS_Y, 95 + crushActive * 165, 130 + crushActive * 120, env * (0.28 + 0.72 * crushActive), false);
    }

    // 扇形高速压迫光丝
    if (t >= 0.22 && t < crushEnd + 0.14) {
      for (let i = 0; i < EYES.length; i++) {
        const e = EYES[i];
        const targetSpread = lerp(145, 14, squeeze);
        const ty = FOCUS_Y + ((i - 3) / 3) * targetSpread;
        const stream = (t * 2.8 + i * 0.17) % 1;
        const px = lerp(e.x + 24, FOCUS_X, stream);
        const py = lerp(e.y, ty, stream);
        spark(px, py, -(FOCUS_X - e.x) * 0.08, -(ty - e.y) * 0.08, 1.8 + crushActive * 1.4, (0.4 + 0.55 * crushActive) * env, i % 2 === 0);
      }
    }

    // Beat 4: 窄区爆发冲击环与垂直剪切压浪
    const cAge = (t - crushStart) / 0.26;
    if (cAge > 0 && cAge < 1) {
      const k = easeOutCubic(cAge);
      const fade = (1 - cAge) ** 1.25;
      arc(front, FOCUS_X, FOCUS_Y, 16 + k * 58, 36 + k * 210, 0, tau, '#FFFFFF', 4.2 * fade, fade);
      arc(front, FOCUS_X, FOCUS_Y, 12 + k * 140, 26 + k * 140, 0, tau, sub, 3.0 * fade, fade * 0.9);
      light(front, FOCUS_X, FOCUS_Y, 85 + k * 90, 125 + k * 120, fade * 0.92, true);
    }

    // 压迫尘屑向窄区急速抽吸再向外崩碎
    const count = Math.min(pool.length, 240);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      if (t < crushStart) {
        const u = (p.u + t * 0.9) % 1;
        const e = EYES[i % EYES.length];
        const x = lerp(e.x, FOCUS_X, u);
        const y = lerp(e.y, FOCUS_Y, u) + (p.v - 0.5) * 32 * (1 - u);
        spark(x, y, -22, 0, 0.9 + p.z * 1.3, env * 0.55 * ramp(0.18, 0.34, t), i % 3 === 0);
      } else {
        const q = (t - crushStart) / 0.45;
        if (q < 1) {
          const dist = easeOutCubic(q) * (110 + p.w * 280);
          const x = FOCUS_X + p.c * dist * 0.55;
          const y = FOCUS_Y + p.s * dist * 1.15;
          spark(x, y, -p.c * 10, -p.s * 18, 1.0 + p.z * 1.8, (1 - q) * 0.86, i % 2 === 0);
        }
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
