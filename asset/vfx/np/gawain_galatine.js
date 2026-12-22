import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 054 · 高文 · 转轮胜利之剑（Excalibur Galatine）
// Visual direction: 日轮随水平剑弧横扫
const defaults = {
  id: 'gawain_galatine',
  mainColor: '#FF8F1C',
  subColor: '#FFF5B8',
  durationMs: 5800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGalatine);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.52) {
    amp = 2.6 * ramp(0.44, 0.52, t);
  } else if (t >= 0.52 && t < 0.78) {
    const p = (t - 0.52) / 0.26;
    amp = 16.5 * Math.sin(clamp(p * 1.4) * Math.PI * 0.5) * (1 - p) ** 1.25;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 244) * 0.65 + Math.cos(t * 389 + 0.9) * 0.35) * amp,
    sy: (Math.cos(t * 207 + 0.4) * 0.55 + Math.sin(t * 331 + 2.1) * 0.45) * amp
  };
}

function drawGalatine(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-sky`, cx: '72%', cy: '48%', r: '82%' });
  for (const [o, c, a] of [
    [0, '#5A2208', 0.42],
    [0.45, '#2A0F07', 0.64],
    [0.85, '#120605', 0.82],
    [1, '#070204', 0.92]
  ]) add(skyGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const sunGrad = add(defs, 'radialGradient', { id: `${prefix}-sun`, cx: '50%', cy: '50%', r: '50%' });
  for (const [o, c, a] of [
    [0, '#FFFFFF', 1],
    [0.24, sub, 0.98],
    [0.54, main, 0.92],
    [0.78, '#D94308', 0.68],
    [1, '#8F1E00', 0]
  ]) add(sunGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const arcGrad = add(defs, 'linearGradient', { id: `${prefix}-arc`, x1: 1, y1: 0, x2: 0, y2: 0 });
  for (const [o, c, a] of [
    [0, '#FFFFFF', 0.95],
    [0.25, sub, 0.95],
    [0.58, main, 0.78],
    [0.86, '#C83B08', 0.36],
    [1, '#FF6A00', 0]
  ]) add(arcGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c] of [
    [0, '#7A3E0A'],
    [0.28, '#FFD878'],
    [0.5, '#FFFFFF'],
    [0.72, '#FFE08A'],
    [1, '#A3580E']
  ]) add(bladeGrad, 'stop', { offset: o, 'stop-color': c });

  const guardGrad = add(defs, 'linearGradient', { id: `${prefix}-guard`, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [o, c] of [
    [0, '#FFF1B8'],
    [0.45, '#E39A24'],
    [1, '#703806']
  ]) add(guardGrad, 'stop', { offset: o, 'stop-color': c });

  const rand = randomSource((opts.seed ?? 5401) + 54);
  const coronaRays = Array.from({ length: 16 }, (_, i) => ({
    angle: (i / 16) * 360,
    len: 95 + rand() * 88,
    w: 5 + rand() * 7
  }));

  const root = group(scene);
  const sky = add(root, 'rect', { x: -760, y: -440, width: 1520, height: 880, fill: `url(#${prefix}-sky)` });

  // Beat 1: Concentric solar astrolabe behind right flank
  const astrolabe = group(root, 'translate(320 -18)');
  add(astrolabe, 'circle', { r: 215, stroke: main, 'stroke-width': 1.8, 'stroke-dasharray': '14 8', opacity: 0.72 });
  add(astrolabe, 'circle', { r: 178, stroke: sub, 'stroke-width': 1.2, opacity: 0.8 });
  add(astrolabe, 'circle', { r: 138, stroke: main, 'stroke-width': 2.4, 'stroke-dasharray': '4 10', opacity: 0.78 });
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180;
    const x1 = Math.cos(a) * 142, y1 = Math.sin(a) * 142;
    const x2 = Math.cos(a) * (i % 3 === 0 ? 236 : 196), y2 = Math.sin(a) * (i % 3 === 0 ? 236 : 196);
    path(astrolabe, `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, {
      stroke: i % 3 === 0 ? sub : main,
      'stroke-width': i % 3 === 0 ? 2.1 : 1.1,
      opacity: 0.8
    });
  }

  // Beat 4: Wide horizon scorch bands and molten sword sweep trail
  const scorchGroup = group(root);
  const scorchOuter = add(scorchGroup, 'rect', { x: -740, y: -115, width: 1480, height: 230, fill: main, opacity: 0 });
  const scorchCore = add(scorchGroup, 'rect', { x: -740, y: -22, width: 1480, height: 44, fill: sub, opacity: 0 });
  const sweepArc = group(root);
  const arcRibbon = path(sweepArc, 'M-640 -26 Q0 -168 640 -26 L640 26 Q0 -62 -640 26Z', {
    fill: `url(#${prefix}-arc)`,
    opacity: 0.92
  });
  const arcEdge = path(sweepArc, 'M-640 -22 Q0 -164 640 -22', {
    stroke: '#FFFFFF',
    'stroke-width': 5.5,
    'stroke-linecap': 'round'
  });
  const arcUnder = path(sweepArc, 'M-640 16 Q0 -76 640 16', {
    stroke: main,
    'stroke-width': 4,
    'stroke-linecap': 'round',
    opacity: 0.85
  });
  const slashLine = path(root, 'M-680 0 H680', {
    stroke: '#FFFFFF',
    'stroke-width': 3,
    opacity: 0
  });

  // Pseudo-sun orb dragged across the horizontal sweep
  const sunGroup = group(root);
  const sunOuterGlow = halo(sunGroup, 310, 260, 0.72);
  const coronaGroup = group(sunGroup);
  for (const r of coronaRays) {
    const rg = group(coronaGroup, `rotate(${r.angle.toFixed(1)})`);
    path(rg, `M0 ${-r.w} L${r.len.toFixed(1)} 0 L0 ${r.w}Z`, {
      fill: main,
      opacity: 0.72
    });
    path(rg, `M0 ${-r.w * 0.42} L${(r.len * 0.78).toFixed(1)} 0 L0 ${r.w * 0.42}Z`, {
      fill: sub,
      opacity: 0.9
    });
  }
  add(sunGroup, 'circle', { r: 108, fill: `url(#${prefix}-sun)` });
  add(sunGroup, 'circle', { r: 66, fill: '#FFFFFF', opacity: 0.92 });
  const sunRingA = add(sunGroup, 'ellipse', { rx: 146, ry: 44, stroke: sub, 'stroke-width': 2.2, opacity: 0.78 });
  const sunRingB = add(sunGroup, 'ellipse', { rx: 128, ry: 34, stroke: main, 'stroke-width': 1.8, opacity: 0.65, transform: 'rotate(-16)' });

  // Beat 2: Excalibur Galatine layered SVG greatsword
  const sword = group(root);
  // Pommel & hilt
  add(sword, 'circle', { cx: 0, cy: 136, r: 14, fill: `url(#${prefix}-guard)`, stroke: sub, 'stroke-width': 1.6 });
  add(sword, 'circle', { cx: 0, cy: 136, r: 6, fill: '#FFFFFF' });
  path(sword, 'M-7 48 H7 L9 124 H-9Z', { fill: '#542108', stroke: '#FFD880', 'stroke-width': 1.4 });
  for (let y = 58; y < 120; y += 14) {
    path(sword, `M-8 ${y} L8 ${y + 6}`, { stroke: '#FFCE6B', 'stroke-width': 1.5 });
  }
  // Sun-wheel crossguard
  path(sword, 'M-76 38 Q-36 10 0 22 Q36 10 76 38 L64 56 Q28 38 0 50 Q-28 38 -64 56Z', {
    fill: `url(#${prefix}-guard)`,
    stroke: '#FFF4C8',
    'stroke-width': 1.8
  });
  add(sword, 'circle', { cx: 0, cy: 36, r: 24, fill: '#FF9D24', stroke: '#FFF7C8', 'stroke-width': 2.2 });
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 * Math.PI) / 180;
    path(sword, `M${Math.cos(a) * 11} ${36 + Math.sin(a) * 11} L${Math.cos(a) * 28} ${36 + Math.sin(a) * 28}`, {
      stroke: '#FFFFFF',
      'stroke-width': 1.6
    });
  }
  add(sword, 'circle', { cx: 0, cy: 36, r: 9, fill: '#FFFFFF' });
  // Fluted broad solar blade
  path(sword, 'M-24 24 L-19 -230 L0 -296 L19 -230 L24 24Z', {
    fill: `url(#${prefix}-blade)`,
    stroke: '#FFF7C8',
    'stroke-width': 2
  });
  path(sword, 'M-6 20 L-4 -226 L0 -286 L4 -226 L6 20Z', { fill: '#FFFFFF', opacity: 0.9 });
  // Helical solar fire band along blade
  path(sword, 'M-20 -18 C-34 -72 34 -96 18 -148 C4 -198 -28 -216 -10 -258', {
    stroke: main,
    'stroke-width': 4.5,
    'stroke-linecap': 'round',
    opacity: 0.85
  });
  const bladeGlint = glint(sword, 0, -182, 54, '#FFFFFF');

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    sky.setAttribute('opacity', env);

    // Beat 1: Solar astrolabe spins up behind right side
    const astroOp = pulse(t, 0.02, 0.18, 0.56, 0.70);
    const astroScale = lerp(0.55, 1.08, easeOutCubic(ramp(0.02, 0.44, t)));
    put(astrolabe, `translate(320 -18) scale(${astroScale.toFixed(3)}) rotate(${(t * 95).toFixed(2)})`, astroOp);

    // Beat 2-3: Sword rises and locks with solar orb; Beat 4: horizontal sweep right -> left
    const raise = easeOutCubic(ramp(0.14, 0.44, t));
    const holdJitter = t >= 0.44 && t < 0.52 ? Math.sin(t * 210) * 3.5 : 0;
    const sweepU = easeInOutCubic(ramp(0.52, 0.74, t));
    let swordX, swordY, swordRot, swordOp;
    if (t < 0.52) {
      swordX = lerp(420, 320, raise) + holdJitter;
      swordY = lerp(180, 12, raise);
      swordRot = lerp(34, -8, raise);
      swordOp = pulse(t, 0.14, 0.24, 0.72, 0.84);
    } else {
      swordX = lerp(360, -560, sweepU);
      swordY = lerp(12, 18, sweepU) + Math.sin(sweepU * Math.PI) * -28;
      swordRot = lerp(-12, -98, easeOutCubic(ramp(0.52, 0.62, t)));
      swordOp = pulse(t, 0.14, 0.24, 0.70, 0.82);
    }
    put(sword, `translate(${swordX.toFixed(1)} ${swordY.toFixed(1)}) rotate(${swordRot.toFixed(1)}) scale(${lerp(0.82, 1.12, raise).toFixed(3)})`, swordOp);
    put(bladeGlint, `translate(0 -182) scale(${lerp(0.15, 1.85, pulse(t, 0.40, 0.48, 0.50, 0.58)).toFixed(3)})`, pulse(t, 0.36, 0.46, 0.52, 0.60));

    // Pseudo-sun orb position tracks charging hilt -> sweeps across horizon -> lingers left
    const sunCharge = ramp(0.20, 0.46, t);
    let sunX, sunY, sunScale, sunOp;
    if (t < 0.52) {
      sunX = 320 + holdJitter * 0.6;
      sunY = lerp(-40, -18, sunCharge);
      sunScale = lerp(0.18, 0.92, easeOutCubic(sunCharge)) * (1 + 0.08 * pulse(t, 0.44, 0.50, 0.50, 0.52));
      sunOp = pulse(t, 0.18, 0.32, 0.84, 0.98);
    } else {
      sunX = lerp(320, -490, easeOutCubic(ramp(0.52, 0.76, t))) - ramp(0.76, 1, t) * 40;
      sunY = -14 + Math.sin(sweepU * Math.PI) * -18;
      const aftermath = 1 - ramp(0.76, 0.98, t);
      sunScale = lerp(1.32, 0.88, ramp(0.54, 0.76, t)) * lerp(0.32, 1, aftermath);
      sunOp = pulse(t, 0.18, 0.32, 0.80, 0.98);
    }
    put(sunGroup, `translate(${sunX.toFixed(1)} ${sunY.toFixed(1)}) scale(${sunScale.toFixed(3)})`, sunOp);
    put(coronaGroup, `rotate(${(t * 145).toFixed(1)})`);
    put(sunRingA, `rotate(${(t * 68).toFixed(1)})`);
    put(sunRingB, `rotate(${(-t * 92 - 16).toFixed(1)})`);
    sunOuterGlow.setAttribute('opacity', (0.55 + 0.35 * pulse(t, 0.50, 0.56, 0.70, 0.86)).toFixed(3));

    // Beat 4: Molten horizontal arc sweep & scorch wash
    const sweepOp = pulse(t, 0.51, 0.56, 0.70, 0.83);
    const sweepScaleX = lerp(0.1, 1.08, easeOutCubic(ramp(0.51, 0.64, t)));
    put(sweepArc, `translate(${lerp(560, 0, easeOutCubic(ramp(0.51, 0.62, t))).toFixed(1)} 0) scale(${sweepScaleX.toFixed(3)} ${lerp(0.42, 1.25, sweepOp).toFixed(3)})`, sweepOp);
    arcRibbon.setAttribute('opacity', (sweepOp * 0.95).toFixed(3));
    arcEdge.setAttribute('opacity', sweepOp.toFixed(3));
    arcUnder.setAttribute('opacity', (sweepOp * 0.8).toFixed(3));

    const flash = pulse(t, 0.52, 0.55, 0.68, 0.82);
    scorchOuter.setAttribute('opacity', (flash * 0.32).toFixed(3));
    scorchCore.setAttribute('opacity', (flash * 0.56).toFixed(3));
    slashLine.setAttribute('opacity', pulse(t, 0.52, 0.56, 0.84, 0.98) * 0.9);
    slashLine.setAttribute('stroke-width', (lerp(14, 1.6, ramp(0.56, 0.92, t))).toFixed(2));

    // Canvas additive solar rays, shock bands & trailing embers
    if (flash > 0.02) {
      front.save();
      const grad = front.createLinearGradient(sunX, 0, 680, 0);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.28, sub);
      grad.addColorStop(0.7, main);
      grad.addColorStop(1, 'rgba(255,143,28,0)');
      front.globalAlpha = flash * 0.72;
      front.fillStyle = grad;
      front.fillRect(Math.max(-680, sunX - 24), -72 * flash, 1400, 144 * flash);
      front.restore();
      light(front, sunX, sunY, 340 * flash, 220 * flash, flash * 0.8, true);
    }

    // Converging charge filaments (Beat 2-3)
    const ch = pulse(t, 0.22, 0.38, 0.48, 0.53);
    if (ch > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
        const p = pool[i];
        const phase = (p.u + t * 2.4) % 1;
        const rad = lerp(290, 26, phase);
        const ang = p.a + phase * 1.4;
        const x = 320 + Math.cos(ang) * rad;
        const y = -18 + Math.sin(ang) * rad;
        spark(x, y, Math.cos(ang) * 18, Math.sin(ang) * 18, 1.4 + p.w * 1.8, ch * Math.sin(phase * Math.PI), p.v > 0.55);
      }
    }

    // Horizontal blazing wake embers (Beat 4-5)
    const wake = pulse(t, 0.52, 0.58, 0.84, 0.99);
    if (wake > 0.01) {
      for (let i = 0; i < Math.floor(pool.length * 0.65); i++) {
        const p = pool[i];
        const speed = 180 + p.w * 560;
        const age = (t - 0.52 + p.u * 0.18);
        if (age < 0) continue;
        const x = sunX + age * speed * (0.45 + p.v * 0.9) + (p.z - 0.5) * 180;
        const y = (p.u - 0.5) * 230 * (1 + age * 0.65) - Math.sin(age * 7 + p.a) * 18;
        if (x < -700 || x > 700) continue;
        const alpha = wake * (1 - p.u * 0.35) * (0.4 + 0.6 * Math.sin(t * 22 + p.i));
        if (i % 3 === 0) {
          spark(x, y, 22 + p.w * 36, (p.v - 0.5) * 6, 1.2 + p.z * 2.4, alpha * 0.88, p.v > 0.45);
        } else {
          light(back, x, y, 10 + p.w * 20, 4 + p.z * 8, alpha * 0.36, p.u > 0.6);
        }
      }
    }

    // Heat haze glow left along center during Beat 5
    const linger = pulse(t, 0.72, 0.80, 0.90, 1);
    if (linger > 0.02) {
      light(back, -120, 0, 560, 48, linger * 0.45, false);
      light(front, sunX, sunY, 130, 130, linger * 0.5, true);
    }
  });

  return pass;
}
