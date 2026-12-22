import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 060 · 贝狄威尔 · 捉住银之臂（Switch On - Airgetlám）
// Visual direction: 一条银白臂弧向上翻开金色切面
const defaults = {
  id: 'bedivere_airgetlam',
  mainColor: '#D8EEFF',
  subColor: '#FFE088',
  durationMs: 5400
};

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
  return playTemplate(container, opts, defaults, drawAirgetlam);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.52) {
    amp = 2.0 * ramp(0.44, 0.52, t);
  } else if (t >= 0.52 && t < 0.72) {
    amp = 13.5 * (1 - (t - 0.52) / 0.20) ** 1.45;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * 0.62 + Math.cos(t * 392) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.5) * 0.56 + Math.sin(t * 340 + 1.8) * 0.44) * amp
  };
}

function drawAirgetlam(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '45%', cy: '58%', r: '78%' });
  for (const [o, c, a] of [
    [0, '#1B2846', 0.38],
    [0.54, '#0D1428', 0.68],
    [1, '#040712', 0.9]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const silverGrad = add(defs, 'linearGradient', { id: `${prefix}-silver`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c] of [
    [0, '#FFFFFF'],
    [0.36, '#D0E4F8'],
    [0.68, '#7A92B0'],
    [1, '#3D4E66']
  ]) add(silverGrad, 'stop', { offset: o, 'stop-color': c });

  const facetGrad = add(defs, 'linearGradient', { id: `${prefix}-facet`, x1: 0, y1: 1, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, '#FFF8D4', 0.98],
    [0.35, sub, 0.92],
    [0.72, '#F4A62A', 0.68],
    [1, '#B8640E', 0]
  ]) add(facetGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const arcGrad = add(defs, 'linearGradient', { id: `${prefix}-arc`, x1: 0, y1: 1, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, main, 0],
    [0.24, main, 0.72],
    [0.55, '#FFFFFF', 1],
    [0.82, sub, 0.9],
    [1, '#FFFFFF', 0.2]
  ]) add(arcGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const rand = randomSource((opts.seed ?? 6001) + 60);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Subtle vow hairline thread
  const vowLine = path(root, 'M-520 270 Q-20 80 510 -250', {
    stroke: sub,
    'stroke-width': 1.4,
    'stroke-dasharray': '14 10',
    opacity: 0.45
  });

  // Beat 4: Peeled-open golden cross-section facet directly revealed behind the upward silver arm arc
  const facetGroup = group(root);
  const goldFacet = path(facetGroup, 'M-540 280 Q-120 120 560 -270 L560 -130 Q-10 180 -460 310Z', {
    fill: `url(#${prefix}-facet)`,
    opacity: 0
  });
  const facetInner = path(facetGroup, 'M-520 284 Q-110 132 550 -248 L550 -206 Q-60 156 -496 296Z', {
    fill: '#FFFFFF',
    opacity: 0
  });
  const facetEdgeTop = path(facetGroup, 'M-540 280 Q-120 120 560 -270', {
    stroke: '#FFFFFF',
    'stroke-width': 4.8,
    'stroke-linecap': 'round'
  });
  const facetEdgeBot = path(facetGroup, 'M-460 310 Q-10 180 560 -130', {
    stroke: sub,
    'stroke-width': 3.2,
    'stroke-linecap': 'round'
  });

  // Sweeping silver-white upward arm arc leading the peel
  const armArcGroup = group(root);
  const silverArc = path(armArcGroup, 'M-520 275 Q-140 20 490 -268 Q-60 95 -460 302Z', {
    fill: `url(#${prefix}-arc)`,
    opacity: 0.94
  });
  const silverEdge = path(armArcGroup, 'M-520 275 Q-140 20 490 -268', {
    stroke: '#FFFFFF',
    'stroke-width': 6.5,
    'stroke-linecap': 'round'
  });

  // Lingering noble scar line (Beat 5)
  const scar = path(root, 'M-500 272 Q-90 112 520 -258', {
    stroke: '#FFFFFF',
    'stroke-width': 2.2,
    opacity: 0
  });

  // Beat 2: Articulated silver prosthetic arm Airgetlám (layered plates with golden core seams)
  const arm = group(root);
  // Golden inner glow peeking from plate seams
  const seamGlow = halo(arm, 165, 68, 0.52);
  // Cuff collar
  path(arm, 'M-158 -28 L-96 -36 L-92 38 L-154 32Z', { fill: '#4E6380', stroke: main, 'stroke-width': 1.8 });
  // Lower forearm plate
  path(arm, 'M-96 -30 L-12 -24 L4 22 L-92 34Z', { fill: `url(#${prefix}-silver)`, stroke: '#FFFFFF', 'stroke-width': 1.8 });
  // Upper forearm sliding plate (opens outward during Switch On)
  const upperPlate = path(arm, 'M-82 -34 L36 -28 L52 6 L-78 -4Z', { fill: `url(#${prefix}-silver)`, stroke: '#FFFFFF', 'stroke-width': 1.8 });
  const lowerPlate = path(arm, 'M-78 8 L46 12 L34 32 L-82 32Z', { fill: `url(#${prefix}-silver)`, stroke: main, 'stroke-width': 1.5 });
  // Glowing golden seam slit between forearm plates (Excalibur core)
  const coreSlit = path(arm, 'M-86 2 L54 4', { stroke: '#FFF9D8', 'stroke-width': 7.5, 'stroke-linecap': 'round', opacity: 0.9 });
  // Articulated silver gauntlet hand & armored fingers
  path(arm, 'M36 -26 L88 -20 L102 4 L86 22 L38 22Z', { fill: `url(#${prefix}-silver)`, stroke: '#FFFFFF', 'stroke-width': 1.8 });
  // Tapered armored claws/fingers
  const fingers = [
    'M88 -18 L128 -26 L138 -20 L92 -8Z',
    'M96 -8 L142 -12 L148 -4 L98 4Z',
    'M98 4 L138 6 L140 14 L94 14Z',
    'M86 16 L118 24 L114 31 L78 24Z'
  ];
  fingers.forEach((d) => {
    path(arm, d, { fill: '#E8F4FF', stroke: '#FFFFFF', 'stroke-width': 1.2 });
  });
  const knuckleGlint = glint(arm, 118, -6, 62, '#FFFFFF');

  const feathers = Array.from({ length: 28 }, () => ({
    u: rand(),
    spread: (rand() - 0.5) * 90,
    spd: 80 + rand() * 210,
    sz: 1.5 + rand() * 2.8,
    gold: rand() > 0.42
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);
    vowLine.setAttribute('opacity', (pulse(t, 0.04, 0.18, 0.50, 0.62) * 0.55).toFixed(3));

    // Beat 2-3: Airgetlám enters low-left, Switch On opens silver plates revealing golden core
    const enter = easeOutCubic(ramp(0.14, 0.34, t));
    const openSeal = easeOutCubic(ramp(0.32, 0.46, t));
    const holdJitter = t >= 0.44 && t < 0.52 ? Math.sin(t * 235) * 2.6 : 0;
    const sweepU = easeInOutCubic(ramp(0.52, 0.72, t));

    let ax, ay, rot, op;
    if (t < 0.52) {
      ax = lerp(-470, -250, enter) + holdJitter;
      ay = lerp(240, 148, enter);
      rot = lerp(-12, -26, enter);
      op = pulse(t, 0.14, 0.24, 0.72, 0.86);
    } else {
      ax = lerp(-250, 410, sweepU);
      ay = lerp(148, -210, sweepU) - Math.sin(sweepU * Math.PI) * 52;
      rot = lerp(-26, -34, sweepU);
      op = pulse(t, 0.14, 0.24, 0.68, 0.80);
    }
    put(arm, `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${lerp(0.86, 1.12, enter).toFixed(3)})`, op);
    put(upperPlate, `translate(0 ${(-openSeal * 12).toFixed(1)})`);
    put(lowerPlate, `translate(0 ${(openSeal * 10).toFixed(1)})`);
    coreSlit.setAttribute('opacity', lerp(0.18, 1, openSeal).toFixed(3));
    coreSlit.setAttribute('stroke-width', lerp(2, 10.5, openSeal).toFixed(2));
    seamGlow.setAttribute('opacity', (openSeal * 0.72).toFixed(3));
    put(knuckleGlint, `translate(118 -6) scale(${lerp(0.1, 1.5, pulse(t, 0.42, 0.49, 0.52, 0.60)).toFixed(3)})`, pulse(t, 0.38, 0.47, 0.54, 0.62));

    // Beat 4: Single silver-white arm arc sweeps upward & peels open the golden cross-section facet
    const arcOp = pulse(t, 0.51, 0.56, 0.68, 0.80);
    const arcProg = easeOutCubic(ramp(0.51, 0.67, t));
    put(armArcGroup, `translate(${lerp(-120, 0, arcProg).toFixed(1)} ${lerp(80, 0, arcProg).toFixed(1)}) scale(${lerp(0.25, 1.05, arcProg).toFixed(3)})`, arcOp);
    silverArc.setAttribute('opacity', (arcOp * 0.92).toFixed(3));
    silverEdge.setAttribute('opacity', arcOp.toFixed(3));

    const openFacet = easeOutCubic(ramp(0.53, 0.64, t));
    const closeFacet = ramp(0.76, 0.92, t);
    const facetScaleY = openFacet * (1 - closeFacet * 0.94);
    const facetOp = pulse(t, 0.53, 0.58, 0.76, 0.94);
    put(facetGroup, `translate(0 ${((1 - facetScaleY) * 14).toFixed(1)}) scale(1 ${Math.max(0.03, facetScaleY).toFixed(3)})`, facetOp);
    goldFacet.setAttribute('opacity', (facetOp * 0.9).toFixed(3));
    facetInner.setAttribute('opacity', (facetOp * 0.68 * (1 - closeFacet)).toFixed(3));
    facetEdgeTop.setAttribute('opacity', facetOp.toFixed(3));
    facetEdgeBot.setAttribute('opacity', (facetOp * (1 - closeFacet * 0.6)).toFixed(3));

    // Beat 5: Lingering single noble scar
    scar.setAttribute('opacity', (pulse(t, 0.58, 0.66, 0.86, 0.99) * 0.9).toFixed(3));

    // Cool silver vapor exhaling from Switch On seams (Beat 2-3)
    const mist = pulse(t, 0.28, 0.40, 0.48, 0.56);
    if (mist > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.2); i++) {
        const p = pool[i];
        const age = (p.u + t * 1.8) % 1;
        const x = ax + (p.v - 0.5) * 130 - age * 80;
        const y = ay + (p.z - 0.5) * 40 - age * 45;
        light(back, x, y, 16 + p.w * 24, 10 + p.w * 14, mist * (1 - age) * 0.28, i % 3 === 0);
      }
    }

    // Golden-silver sparks spilling along the opened facet (Beat 4-5)
    const burst = pulse(t, 0.52, 0.57, 0.84, 0.99);
    if (burst > 0.02) {
      light(back, 0, 20, 440 * facetScaleY + 120, 140 * facetScaleY + 40, burst * 0.55, true);
      for (const f of feathers) {
        const age = t - 0.52;
        if (age < 0) continue;
        const bx = lerp(-480, 500, f.u);
        const by = lerp(265, -245, f.u) + Math.sin(f.u * Math.PI) * 35;
        const x = bx + age * f.spd * 0.45;
        const y = by + f.spread * (0.4 + age * 1.4) - age * 55;
        spark(x, y, 18, -10, f.sz * burst, burst * 0.85, f.gold);
      }
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const u = (p.u + t * 0.7) % 1;
        const x = lerp(-480, 500, u) + (p.v - 0.5) * 80;
        const y = lerp(265, -245, u) + (p.z - 0.5) * 110 * facetScaleY - (t - 0.52) * 30;
        light(front, x, y, 4 + p.w * 7, 4 + p.w * 7, burst * 0.38, p.v > 0.45);
      }
    }
  });

  return pass;
}
