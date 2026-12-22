import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 061 · 狮子王 · 闪耀于终焉之枪（Rhongomyniad）
// Visual direction: 螺旋光柱由天向地压入
const defaults = {
  id: 'lion_king_rhongomyniad',
  mainColor: '#FFF0B0',
  subColor: '#7CD6FF',
  durationMs: 6800
};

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
  return playTemplate(container, opts, defaults, drawRhongomyniad);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.54) {
    amp = 2.2 * ramp(0.46, 0.54, t);
  } else if (t >= 0.54 && t < 0.80) {
    const p = (t - 0.54) / 0.26;
    amp = 18.0 * (1 - p) ** 1.15;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 262) * 0.58 + Math.cos(t * 418 + 1.1) * 0.42) * amp,
    sy: (Math.cos(t * 234 + 0.5) * 0.62 + Math.sin(t * 372 + 2.4) * 0.38) * amp
  };
}

function drawRhongomyniad(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '18%', r: '88%' });
  for (const [o, c, a] of [
    [0, '#28416E', 0.46],
    [0.48, '#0D1833', 0.72],
    [1, '#03060F', 0.92]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const pillarGrad = add(defs, 'linearGradient', { id: `${prefix}-pillar`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, sub, 0],
    [0.2, sub, 0.6],
    [0.42, main, 0.92],
    [0.5, '#FFFFFF', 1],
    [0.58, main, 0.92],
    [0.8, sub, 0.6],
    [1, sub, 0]
  ]) add(pillarGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const lanceGrad = add(defs, 'linearGradient', { id: `${prefix}-lance`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c] of [
    [0, '#72B8DF'],
    [0.32, '#FFF9DE'],
    [0.5, '#FFFFFF'],
    [0.68, '#FFE8A0'],
    [1, '#589AC4']
  ]) add(lanceGrad, 'stop', { offset: o, 'stop-color': c });

  const rand = randomSource((opts.seed ?? 6101) + 61);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Sacred celestial sealing halo overhead (13 restraint marks)
  const skyHalo = group(root, 'translate(0 -248)');
  add(skyHalo, 'ellipse', { rx: 280, ry: 46, stroke: main, 'stroke-width': 2.2, opacity: 0.78 });
  add(skyHalo, 'ellipse', { rx: 224, ry: 34, stroke: sub, 'stroke-width': 1.6, 'stroke-dasharray': '16 8', opacity: 0.8 });
  add(skyHalo, 'ellipse', { rx: 145, ry: 22, stroke: '#FFFFFF', 'stroke-width': 1.4, opacity: 0.9 });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const x1 = Math.cos(a) * 150, y1 = Math.sin(a) * 23;
    const x2 = Math.cos(a) * 290, y2 = Math.sin(a) * 48;
    path(skyHalo, `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, {
      stroke: i % 2 === 0 ? main : sub,
      'stroke-width': 1.6,
      opacity: 0.75
    });
  }

  // Beat 4: Colossal downward spiral pillar of light
  const pillarGroup = group(root);
  const pillarOuter = add(pillarGroup, 'rect', { x: -138, y: -400, width: 276, height: 675, fill: `url(#${prefix}-pillar)`, opacity: 0.92 });
  const pillarCore = add(pillarGroup, 'rect', { x: -34, y: -400, width: 68, height: 675, fill: '#FFFFFF', opacity: 0.96 });
  // Triple helical spiral ribbons coiled around the vertical light tower
  const buildHelix = (phase, amp, col, w) => {
    let d = '';
    for (let y = -390; y <= 265; y += 14) {
      const x = Math.sin(y * 0.025 + phase) * amp;
      d += `${y === -390 ? 'M' : 'L'}${x.toFixed(1)} ${y}`;
    }
    return path(pillarGroup, d, { stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', opacity: 0.88 });
  };
  const helices = [
    buildHelix(0, 88, main, 9),
    buildHelix(2.09, 76, sub, 7),
    buildHelix(4.18, 96, '#FFFFFF', 5)
  ];

  // Ground impact shock-ellipses at (0, +245)
  const groundRings = [0, 1, 2, 3, 4].map(() =>
    add(root, 'ellipse', { cx: 0, cy: 245, rx: 40, ry: 12, stroke: sub, 'stroke-width': 3, opacity: 0 })
  );
  const groundFlash = halo(root, 420, 92, 0);
  groundFlash.setAttribute('cy', '245');
  const zenithStar = glint(root, 0, -252, 96, '#FFFFFF');

  // Plumb targeting line during Beat 3
  const plumb = path(root, 'M0 -280 V255', { stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0 });

  // Beat 2: Towering spiral-tower sacred lance Rhongomyniad
  const lance = group(root);
  // Wide winged gothic cross-guard
  path(lance, 'M-76 -110 Q-32 -148 0 -132 Q32 -148 76 -110 L42 -84 Q0 -106 -42 -84Z', {
    fill: '#E8F6FF',
    stroke: main,
    'stroke-width': 2.2
  });
  // Helical conical lance spire pointing straight down
  path(lance, 'M-34 -96 L0 218 L34 -96 L18 -245 L0 -298 L-18 -245Z', {
    fill: `url(#${prefix}-lance)`,
    stroke: '#FFFFFF',
    'stroke-width': 2
  });
  path(lance, 'M-7 -260 L0 210 L7 -260Z', { fill: '#FFFFFF', opacity: 0.92 });
  // Spiral restraint grooves etched down the lance cone
  for (let i = 0; i < 6; i++) {
    const y = -82 + i * 44;
    const hw = lerp(33, 8, i / 5.5);
    path(lance, `M${(-hw).toFixed(1)} ${y} Q0 ${y + 18} ${hw.toFixed(1)} ${y - 6}`, {
      stroke: i % 2 === 0 ? sub : '#D8AA34',
      'stroke-width': 3.2,
      'stroke-linecap': 'round'
    });
  }

  // Restraint rings along descent path that unseal one by one
  const seals = [0, 1, 2, 3].map((i) => {
    const sg = group(root, `translate(0 ${-160 + i * 95})`);
    add(sg, 'ellipse', { rx: 92 + i * 16, ry: 20 + i * 3, stroke: i % 2 === 0 ? main : sub, 'stroke-width': 2.4 });
    add(sg, 'ellipse', { rx: 68 + i * 12, ry: 14 + i * 2, stroke: '#FFFFFF', 'stroke-width': 1.2, 'stroke-dasharray': '10 6' });
    return sg;
  });

  const dustSparks = Array.from({ length: 42 }, () => ({
    x: (rand() - 0.5) * 440,
    spd: 90 + rand() * 340,
    drift: (rand() - 0.5) * 160,
    sz: 1.4 + rand() * 2.6,
    warm: rand() > 0.45
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.87, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: Sky sealing halo
    const hOp = pulse(t, 0.02, 0.18, 0.84, 0.98);
    put(skyHalo, `translate(0 -248) scale(${lerp(0.42, 1.08, easeOutCubic(ramp(0.02, 0.34, t))).toFixed(3)} 1)`, hOp);

    // Beat 2: Lance manifests and descends slowly from heaven
    const manifest = easeOutCubic(ramp(0.14, 0.42, t));
    const pressDown = easeInCubic(ramp(0.50, 0.62, t));
    const holdVib = t >= 0.46 && t < 0.54 ? Math.sin(t * 260) * 2.2 : 0;
    const ly = lerp(-240, -18, manifest) + pressDown * 128;
    const lanceOp = pulse(t, 0.14, 0.24, 0.72, 0.86);
    put(lance, `translate(${holdVib.toFixed(1)} ${ly.toFixed(1)}) scale(${lerp(0.76, 1.04, manifest).toFixed(3)})`, lanceOp);

    // Restraint seals unlock & expand sequentially
    seals.forEach((sg, i) => {
      const unlock = easeOutCubic(ramp(0.28 + i * 0.055, 0.52 + i * 0.055, t));
      const op = pulse(t, 0.18 + i * 0.04, 0.26 + i * 0.04, 0.52 + i * 0.05, 0.64 + i * 0.05);
      put(sg, `translate(0 ${-160 + i * 95}) scale(${lerp(0.7, 2.2, unlock).toFixed(3)} 1)`, op);
    });

    // Beat 3: Unsealing zenith star & targeting plumb line
    put(zenithStar, `translate(0 -252) scale(${lerp(0.2, 1.65, pulse(t, 0.42, 0.53, 0.64, 0.78)).toFixed(3)})`, pulse(t, 0.38, 0.48, 0.72, 0.88));
    plumb.setAttribute('opacity', pulse(t, 0.44, 0.52, 0.56, 0.94) * (t < 0.56 ? 0.85 : 0.68));
    plumb.setAttribute('stroke-width', (t >= 0.54 ? lerp(6.5, 1.8, ramp(0.54, 0.95, t)) : 2.2).toFixed(2));

    // Beat 4: Colossal spiral light pillar presses down from sky to earth
    const pStart = 0.53;
    const pDrop = easeInCubic(ramp(pStart, pStart + 0.07, t));
    const pOp = pulse(t, pStart, pStart + 0.05, 0.78, 0.92);
    const pScaleX = lerp(0.18, 1.12, pulse(t, pStart, pStart + 0.08, 0.66, 0.84)) * (1 - 0.86 * ramp(0.82, 0.96, t));
    put(pillarGroup, `translate(0 ${lerp(-380, 0, pDrop).toFixed(1)}) scale(${Math.max(0.06, pScaleX).toFixed(3)} ${pDrop.toFixed(3)})`, pOp);
    pillarOuter.setAttribute('opacity', (pOp * 0.9).toFixed(3));
    pillarCore.setAttribute('opacity', (pOp * 0.96).toFixed(3));

    // Counter-rotating wave translation inside helices
    helices.forEach((h, i) => {
      const shift = Math.sin(t * 28 + i * 2.1) * 26;
      put(h, `translate(${shift.toFixed(1)} 0) scale(${(i % 2 === 0 ? 1 : -1) * Math.cos(t * 14 + i).toFixed(2)} 1)`);
    });

    // Impact shock-ellipses expanding across the ground plane
    groundRings.forEach((r, i) => {
      const u = ramp(0.58 + i * 0.036, 0.86 + i * 0.036, t);
      const a = Math.sin(clamp(u) * Math.PI);
      r.setAttribute('rx', lerp(48, 620, easeOutCubic(u)).toFixed(1));
      r.setAttribute('ry', lerp(14, 96, easeOutCubic(u)).toFixed(1));
      r.setAttribute('opacity', (a * 0.88).toFixed(3));
      r.setAttribute('stroke', i % 2 === 0 ? main : sub);
    });

    const gf = pulse(t, 0.56, 0.60, 0.78, 0.92);
    groundFlash.setAttribute('opacity', (gf * 0.86).toFixed(3));

    // Canvas additive cathedral rays & upward helical embers
    if (pOp > 0.02) {
      front.save();
      front.globalAlpha = pOp * 0.34;
      for (let i = -3; i <= 3; i++) {
        const ang = i * 0.22;
        front.fillStyle = i % 2 === 0 ? main : sub;
        front.beginPath();
        front.moveTo(0, 245);
        front.lineTo(Math.sin(ang - 0.05) * 680, -390);
        front.lineTo(Math.sin(ang + 0.05) * 680, -390);
        front.closePath();
        front.fill();
      }
      front.restore();
      light(front, 0, 245, 390 * pOp, 110 * pOp, pOp * 0.88, true);
    }

    // Helical rising embers wrapped around the tower pillar
    const emb = pulse(t, 0.52, 0.60, 0.86, 0.99);
    if (emb > 0.01) {
      for (let i = 0; i < Math.floor(pool.length * 0.55); i++) {
        const p = pool[i];
        const phase = (p.u + t * 1.45) % 1;
        const y = lerp(255, -360, phase);
        const rad = 60 + p.v * 150 * (1 + (1 - phase) * 0.45);
        const ang = phase * Math.PI * 5 + p.a;
        const x = Math.cos(ang) * rad;
        spark(x, y, Math.sin(ang) * 14, -22, 1.2 + p.w * 2.2, emb * Math.sin(phase * Math.PI) * 0.82, p.z > 0.45);
      }
      for (const s of dustSparks) {
        const age = t - 0.58;
        if (age < 0) continue;
        const x = s.x + s.drift * age * 2.2;
        const y = 245 - age * s.spd * 0.95;
        spark(x, y, s.drift * 0.08, -16, s.sz * emb, emb * 0.9, s.warm);
      }
    }

    // Beat 5: serene floating sky-earth motes
    const linger = pulse(t, 0.78, 0.86, 0.92, 1);
    if (linger > 0.02) {
      light(back, 0, 0, 90, 340, linger * 0.42, true);
    }
  });

  return pass;
}
