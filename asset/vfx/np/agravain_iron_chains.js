import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 064 · 阿格规文 · 铁之律链（Iron Chains of Order）
// Visual direction: 链网向内扣住目标周围空地
const defaults = {
  id: 'agravain_iron_chains',
  mainColor: '#9AAEC4',
  subColor: '#E6F0FA',
  durationMs: 4600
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
  return playTemplate(container, opts, defaults, drawIronChains);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.42 && t < 0.50) {
    amp = 1.8 * ramp(0.42, 0.50, t);
  } else if (t >= 0.50 && t < 0.68) {
    amp = 12.8 * (1 - (t - 0.50) / 0.18) ** 1.5;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 290) * amp * 0.8,
    sy: Math.cos(t * 250 + 1.1) * amp * 0.72
  };
}

function drawIronChains(fx) {
  const { scene, svg, add, group, path, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '52%', r: '78%' });
  for (const [o, c, a] of [
    [0, '#1B2432', 0.36],
    [0.54, '#0D131D', 0.68],
    [1, '#04070D', 0.92]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const steelGrad = add(defs, 'linearGradient', { id: `${prefix}-steel`, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [o, c] of [
    [0, '#EBF3FA'],
    [0.35, '#8FA2B8'],
    [0.7, '#323E4D'],
    [1, '#1A212B']
  ]) add(steelGrad, 'stop', { offset: o, 'stop-color': c });

  const rand = randomSource((opts.seed ?? 6401) + 64);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Cold Round Table law perimeter octagram framing empty center ground
  const tribunal = group(root, 'translate(0 18)');
  const outerOct = Array.from({ length: 8 }, (_, i) => {
    const a = (i * 45 + 22.5) * Math.PI / 180;
    return `${i === 0 ? 'M' : 'L'}${(Math.cos(a) * 210).toFixed(1)} ${(Math.sin(a) * 108).toFixed(1)}`;
  }).join(' ') + 'Z';
  const innerOct = Array.from({ length: 8 }, (_, i) => {
    const a = (i * 45 + 22.5) * Math.PI / 180;
    return `${i === 0 ? 'M' : 'L'}${(Math.cos(a) * 145).toFixed(1)} ${(Math.sin(a) * 74).toFixed(1)}`;
  }).join(' ') + 'Z';
  const outerRing = path(tribunal, outerOct, { stroke: main, 'stroke-width': 2.2, opacity: 0.72 });
  const innerRing = path(tribunal, innerOct, { stroke: sub, 'stroke-width': 1.6, 'stroke-dasharray': '12 8', opacity: 0.75 });
  // Cross-law ruler marks
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 + 22.5) * Math.PI / 180;
    path(tribunal, `M${(Math.cos(a) * 145).toFixed(1)} ${(Math.sin(a) * 74).toFixed(1)} L${(Math.cos(a) * 242).toFixed(1)} ${(Math.sin(a) * 124).toFixed(1)}`, {
      stroke: main,
      'stroke-width': 1.2,
      opacity: 0.55
    });
  }

  // Beat 2: 8 heavy forged-iron chains converging inward from all sides framing the empty center
  const chainAngles = [22, 62, 118, 158, 202, 242, 298, 338];
  const makeChainStrand = (angleDeg) => {
    const cg = group(root, `translate(0 18) rotate(${angleDeg})`);
    const strip = group(cg);
    // 14 interlocking forged-iron oval links along local +X axis
    for (let i = 0; i < 14; i++) {
      const lx = 10 + i * 44;
      if (i % 2 === 0) {
        add(strip, 'rect', {
          x: lx,
          y: -11,
          width: 40,
          height: 22,
          rx: 9,
          fill: 'none',
          stroke: `url(#${prefix}-steel)`,
          'stroke-width': 6.5
        });
        add(strip, 'rect', {
          x: lx + 3,
          y: -8,
          width: 34,
          height: 16,
          rx: 6,
          fill: 'none',
          stroke: '#FFFFFF',
          'stroke-width': 1,
          opacity: 0.48
        });
      } else {
        add(strip, 'rect', {
          x: lx + 2,
          y: -4.5,
          width: 36,
          height: 9,
          rx: 4,
          fill: `url(#${prefix}-steel)`,
          stroke: '#1A212B',
          'stroke-width': 1.2
        });
        path(strip, `M${lx + 6} -1.5 H${lx + 34}`, { stroke: sub, 'stroke-width': 1.1, opacity: 0.72 });
      }
    }
    // Heavy riveted iron clamp head at tip
    path(strip, 'M-6 -16 L22 -14 L26 0 L22 14 L-6 16 L-12 0Z', {
      fill: '#2B3645',
      stroke: sub,
      'stroke-width': 2
    });
    return { cg, strip, angleDeg };
  };
  const chains = chainAngles.map(makeChainStrand);

  // Beat 3-4: Tightening cross-web chain lattice & locking shackle sigils
  const webGroup = group(root, 'translate(0 18)');
  const webBars = chainAngles.map(() => {
    return path(webGroup, '', { stroke: '#7D92AA', 'stroke-width': 5.2, 'stroke-linecap': 'round' });
  });
  const webHighlights = chainAngles.map(() =>
    path(webGroup, '', { stroke: '#FFFFFF', 'stroke-width': 1.3, 'stroke-dasharray': '10 6', opacity: 0.85 })
  );
  const locks = chainAngles.map(() => {
    const lg = group(webGroup);
    add(lg, 'rect', { x: -10, y: -10, width: 20, height: 20, transform: 'rotate(45)', fill: '#222C3A', stroke: sub, 'stroke-width': 2 });
    add(lg, 'circle', { r: 3.5, fill: '#FFFFFF' });
    return lg;
  });
  const lockGlints = chainAngles.map(() => glint(webGroup, 0, 0, 34, '#FFFFFF'));

  const sparks = Array.from({ length: 32 }, () => ({
    idx: Math.floor(rand() * 8),
    ang: (rand() - 0.5) * 1.4,
    spd: 80 + rand() * 210,
    sz: 1.4 + rand() * 2.4
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: Cold tribunal floor perimeter
    const floorOp = pulse(t, 0.02, 0.18, 0.86, 0.98);
    put(tribunal, 'translate(0 18)', floorOp);
    outerRing.setAttribute('stroke-dashoffset', (t * -40).toFixed(1));
    innerRing.setAttribute('stroke-dashoffset', (t * 60).toFixed(1));

    // Beat 2: Chains shoot inward toward outer ring; Beat 3: taut micro-tremor; Beat 4: slam shut into cage web!
    const shootIn = easeOutCubic(ramp(0.12, 0.36, t));
    const clampIn = easeInCubic(ramp(0.49, 0.56, t));
    const retract = easeOutCubic(ramp(0.76, 0.94, t));
    const jitter = t >= 0.40 && t < 0.50 ? Math.sin(t * 250) * 2.8 : 0;

    // Tip radial distance from center
    const tipDist = lerp(660, 232, shootIn) - clampIn * 88 + retract * 380;
    const chainOp = pulse(t, 0.10, 0.20, 0.78, 0.95);

    const nodePts = [];
    chains.forEach(({ strip, angleDeg }, i) => {
      const d = tipDist + (i % 2 === 0 ? 0 : 12) + jitter;
      put(strip, `translate(${d.toFixed(1)} 0)`, chainOp);
      const rad = (angleDeg * Math.PI) / 180;
      nodePts.push({ x: Math.cos(rad) * Math.max(92, d * 0.94), y: Math.sin(rad) * Math.max(54, d * 0.58) });
    });

    // Beat 3-4: Cross-struts tighten & padlock sigils flash on every intersection
    const webOp = pulse(t, 0.32, 0.42, 0.76, 0.90);
    const lockHit = pulse(t, 0.50, 0.54, 0.62, 0.74);
    for (let i = 0; i < nodePts.length; i++) {
      const a = nodePts[i], b = nodePts[(i + 1) % nodePts.length];
      const seg = `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      webBars[i].setAttribute('d', seg);
      webBars[i].setAttribute('opacity', webOp.toFixed(3));
      webHighlights[i].setAttribute('d', seg);
      webHighlights[i].setAttribute('opacity', (webOp * 0.85).toFixed(3));
      put(locks[i], `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) scale(${lerp(0.6, 1.15, clampIn).toFixed(3)})`, webOp);
      put(lockGlints[i], `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) scale(${lerp(0.1, 1.2, lockHit).toFixed(3)})`, lockHit);
    }

    // Impact sparks & cold steel shock-diamond on clamping lock
    const age = t - 0.52;
    if (age >= 0 && age < 0.34) {
      const sA = 1 - age / 0.34;
      for (const s of sparks) {
        const pt = nodePts[s.idx];
        const baseA = (chainAngles[s.idx] * Math.PI) / 180 + s.ang;
        const dist = easeOutCubic(age / 0.34) * s.spd;
        spark(pt.x + Math.cos(baseA) * dist, 18 + pt.y + Math.sin(baseA) * dist * 0.7, Math.cos(baseA) * 14, Math.sin(baseA) * 10, s.sz * sA, sA * 0.92, s.idx % 2 === 0);
      }
      light(front, 0, 18, lerp(80, 340, easeOutCubic(age / 0.34)), lerp(45, 160, easeOutCubic(age / 0.34)), sA * 0.45, true);
    }

    // Beat 4-5: Cold drifting ash/iron filings around locked empty ground
    if (env > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.3); i++) {
        const p = pool[i];
        const ang = p.a + t * 0.25;
        const rad = 160 + p.v * 380;
        const x = Math.cos(ang) * rad;
        const y = 18 + Math.sin(ang) * rad * 0.52 + (t * 28 - 14);
        light(back, x, y, 3 + p.w * 5, 3 + p.w * 5, env * 0.3, i % 4 === 0);
      }
    }
  });

  return pass;
}
