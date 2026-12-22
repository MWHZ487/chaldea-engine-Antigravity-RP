import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 055 · 玛修·基列莱特 · 拟似展开·人理之础（Mold Camelot）
// Visual direction: 低矮屏障沿盾面向外推开
const defaults = {
  id: 'mash_mold_camelot',
  mainColor: '#B884FF',
  subColor: '#E6F4FF',
  durationMs: 4600
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const c1 = 1.4, c3 = c1 + 1, u = clamp(x);
  return 1 + c3 * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawMoldCamelot);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.22 && t < 0.30) {
    amp = 8.5 * (1 - (t - 0.22) / 0.08) ** 1.5;
  } else if (t >= 0.48 && t < 0.64) {
    amp = 6.2 * (1 - (t - 0.48) / 0.16) ** 1.4;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 280) * amp * 0.7,
    sy: Math.cos(t * 240 + 0.8) * amp
  };
}

function drawMoldCamelot(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '66%', r: '78%' });
  for (const [o, c, a] of [
    [0, '#2B2254', 0.34],
    [0.52, '#13132E', 0.62],
    [1, '#060714', 0.88]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const barrierGrad = add(defs, 'linearGradient', { id: `${prefix}-bar`, x1: 0, y1: 0, x2: 0, y2: 1 });
  for (const [o, c, a] of [
    [0, sub, 0.9],
    [0.24, main, 0.58],
    [0.72, '#5C44B8', 0.36],
    [1, '#2D2066', 0.06]
  ]) add(barrierGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const wingGrad = add(defs, 'linearGradient', { id: `${prefix}-wing`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, sub, 0.95],
    [0.5, main, 0.62],
    [1, sub, 0.28]
  ]) add(wingGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const rand = randomSource((opts.seed ?? 5501) + 55);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Grounded tactical foundation plane
  const floor = group(root, 'translate(0 164)');
  path(floor, 'M-640 0 H640', { stroke: main, 'stroke-width': 2.2, opacity: 0.72 });
  path(floor, 'M-560 22 H560', { stroke: sub, 'stroke-width': 1.1, 'stroke-dasharray': '18 10', opacity: 0.45 });
  path(floor, 'M-420 46 H420', { stroke: main, 'stroke-width': 1, opacity: 0.32 });
  for (let i = -5; i <= 5; i++) {
    const tx = i * 96;
    path(floor, `M${tx} -6 L${tx * 1.18} 54`, { stroke: main, 'stroke-width': 1, opacity: 0.28 });
  }
  const floorEllipse = add(floor, 'ellipse', { rx: 310, ry: 38, stroke: sub, 'stroke-width': 1.8, 'stroke-dasharray': '22 10', opacity: 0.68 });

  // Beat 4: Low, wide bastion barrier wings pushing outward horizontally from shield plane
  const makeWing = (dir) => {
    const wg = group(root);
    const panels = [];
    for (let i = 0; i < 4; i++) {
      const x0 = 62 + i * 130;
      const x1 = x0 + 124;
      const h0 = 152 - i * 14;
      const h1 = h0 - 11;
      const yBase = 166;
      const pg = group(wg);
      // Translucent low barrier facet (hex-chamfered top)
      path(
        pg,
        `M${dir * x0} ${yBase} L${dir * x0} ${yBase - h0 + 18} L${dir * (x0 + 18)} ${yBase - h0} L${dir * (x1 - 14)} ${yBase - h1} L${dir * x1} ${yBase - h1 + 16} L${dir * x1} ${yBase}Z`,
        { fill: `url(#${prefix}-bar)`, stroke: sub, 'stroke-width': 2.2 }
      );
      // Beveled lower armor skirt
      path(
        pg,
        `M${dir * (x0 + 6)} ${yBase - 6} L${dir * (x0 + 14)} ${yBase - 34} L${dir * (x1 - 12)} ${yBase - 30} L${dir * (x1 - 6)} ${yBase - 6}Z`,
        { fill: '#1A173B', 'fill-opacity': 0.56, stroke: main, 'stroke-width': 1.2 }
      );
      // Diagonal crystalline refraction strut
      path(pg, `M${dir * (x0 + 22)} ${yBase - h0 + 18} L${dir * (x1 - 24)} ${yBase - 42}`, {
        stroke: sub,
        'stroke-width': 1.4,
        opacity: 0.65
      });
      // Top luminous ridge cap
      path(pg, `M${dir * (x0 + 16)} ${yBase - h0} L${dir * (x1 - 14)} ${yBase - h1}`, {
        stroke: '#FFFFFF',
        'stroke-width': 3.2,
        'stroke-linecap': 'round'
      });
      panels.push(pg);
    }
    // Sweeping front energy lip
    const lip = path(wg, `M${dir * 54} 170 L${dir * 66} 88 L${dir * 58} 6`, {
      stroke: sub,
      'stroke-width': 6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    });
    return { wg, panels, lip };
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);

  // Horizontal ground push shock-fin along the low barrier crest
  const crestLine = path(root, 'M-610 18 H610', { stroke: '#FFFFFF', 'stroke-width': 3.2, opacity: 0 });

  // Beat 2: Mash's grounded cruciform Round Table shield
  const shield = group(root, 'translate(0 74)');
  const shieldGlow = halo(shield, 175, 165, 0.45);
  // Heavy outer steel octagon-roundel shield body
  path(shield, 'M0 -106 L74 -74 L106 0 L78 88 L0 102 L-78 88 L-106 0 L-74 -74Z', {
    fill: '#191C36',
    'fill-opacity': 0.94,
    stroke: sub,
    'stroke-width': 4.5
  });
  path(shield, 'M0 -92 L64 -64 L92 0 L68 76 L0 88 L-68 76 L-92 0 L-64 -64Z', {
    fill: '#232046',
    stroke: main,
    'stroke-width': 2
  });
  // Iconic four-petal lilac-silver cross plate
  const petals = [];
  for (let i = 0; i < 4; i++) {
    const p = path(group(shield, `rotate(${i * 90})`), 'M0 -88 Q26 -42 0 -14 Q-26 -42 0 -88Z', {
      fill: main,
      'fill-opacity': 0.9,
      stroke: sub,
      'stroke-width': 1.8
    });
    petals.push(p);
  }
  add(shield, 'circle', { r: 22, fill: '#2B245A', stroke: '#FFFFFF', 'stroke-width': 2.5 });
  add(shield, 'circle', { r: 10, fill: '#FFFFFF' });
  // Rivets around lower base
  for (const [rx, ry] of [[-58, 66], [58, 66], [-80, 0], [80, 0], [-56, -54], [56, -54]]) {
    add(shield, 'circle', { cx: rx, cy: ry, r: 3.2, fill: sub });
  }
  const specBar = path(shield, 'M-96 14 H96', { stroke: '#FFFFFF', 'stroke-width': 4.2, 'stroke-linecap': 'round', opacity: 0 });
  const impactStar = glint(shield, 0, -6, 78, '#FFFFFF');

  const shards = Array.from({ length: 18 }, () => ({
    ang: (rand() - 0.5) * Math.PI * 1.1 - Math.PI * 0.5,
    spd: 140 + rand() * 340,
    sz: 3 + rand() * 6
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: Foundation plane
    const fOp = pulse(t, 0.02, 0.16, 0.84, 0.98);
    put(floor, `translate(0 164)`, fOp);
    put(floorEllipse, `scale(${lerp(0.25, 1.38, easeOutCubic(ramp(0.02, 0.45, t))).toFixed(3)} 1)`, fOp * 0.72);

    // Beat 2: Shield drops and slams into the ground
    const drop = easeOutBack(ramp(0.10, 0.25, t));
    const shieldY = lerp(-150, 74, drop);
    const bracedShake = t >= 0.38 && t < 0.47 ? Math.sin(t * 230) * 2.1 : 0;
    const shieldOp = pulse(t, 0.10, 0.18, 0.86, 0.99);
    put(shield, `translate(${bracedShake.toFixed(1)} ${shieldY.toFixed(1)}) scale(${lerp(0.84, 1, ramp(0.10, 0.24, t)).toFixed(3)})`, shieldOp);
    shieldGlow.setAttribute('opacity', (0.35 + 0.45 * pulse(t, 0.42, 0.52, 0.74, 0.88)).toFixed(3));

    // Sequential petal ignition during Beat 2-3
    petals.forEach((p, i) => {
      const lit = ramp(0.26 + i * 0.035, 0.34 + i * 0.035, t);
      p.setAttribute('fill-opacity', lerp(0.35, 0.96, lit).toFixed(3));
    });
    put(specBar, `translate(0 ${lerp(-60, 42, ramp(0.38, 0.46, t)).toFixed(1)})`, pulse(t, 0.38, 0.42, 0.45, 0.49) * 0.9);

    // Beat 4: Low barrier pushes outward horizontally along shield face
    const push = easeOutCubic(ramp(0.47, 0.72, t));
    const retract = ramp(0.78, 0.94, t);
    const activeW = push * (1 - retract * 0.55);
    const wOp = pulse(t, 0.46, 0.52, 0.78, 0.94);

    for (const { wg, panels, lip } of [leftWing, rightWing]) {
      const dir = wg === leftWing.wg ? -1 : 1;
      put(wg, 'translate(0 0)', wOp);
      panels.forEach((pg, i) => {
        const local = easeOutCubic(ramp(0.47 + i * 0.045, 0.62 + i * 0.045, t));
        const tx = dir * lerp(-95 - i * 120, 0, local) - dir * retract * (40 + i * 65);
        put(pg, `translate(${tx.toFixed(1)} 0) scale(1 ${lerp(0.2, 1, local).toFixed(3)})`, local * (1 - retract));
      });
      put(lip, `translate(${(dir * activeW * 520).toFixed(1)} 0)`, pulse(t, 0.47, 0.52, 0.68, 0.76));
    }

    crestLine.setAttribute('opacity', (pulse(t, 0.47, 0.52, 0.66, 0.78) * 0.85).toFixed(3));
    put(impactStar, `translate(0 -6) scale(${lerp(0.2, 1.45, pulse(t, 0.47, 0.52, 0.58, 0.70)).toFixed(3)})`, pulse(t, 0.47, 0.51, 0.60, 0.76));

    // Ground slam dust ring on Beat 2
    const slam = pulse(t, 0.22, 0.25, 0.34, 0.42);
    if (slam > 0.02) {
      const rx = lerp(40, 260, ramp(0.22, 0.38, t));
      light(back, 0, 164, rx, 26, slam * 0.6, true);
    }

    // Horizontal expanding barrier aura + deflect sparks
    if (wOp > 0.02) {
      light(back, 0, 108, 180 + push * 510, 86, wOp * 0.36, false);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (70 + ((t * 420 + p.u * 540) % (Math.max(40, push * 540))));
        const y = 160 - p.v * 135;
        light(front, x, y, 3 + p.w * 7, 3 + p.w * 7, wOp * 0.38, i % 3 === 0);
      }
    }

    // Deflected spark burst off shield center (Beat 4)
    const burst = ramp(0.48, 0.74, t);
    if (burst > 0 && burst < 1) {
      const a = 1 - burst;
      for (const s of shards) {
        const dist = easeOutCubic(burst) * s.spd * 0.85;
        const x = Math.cos(s.ang) * dist;
        const y = 68 + Math.sin(s.ang) * dist * 0.7;
        spark(x, y, Math.cos(s.ang) * 16, Math.sin(s.ang) * 12, s.sz * a * 0.75, a * 0.9, true);
      }
    }

    // Beat 5: ascending violet-silver motes
    const moteEnv = pulse(t, 0.16, 0.28, 0.88, 1);
    if (moteEnv > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.v - 0.5) * 1100;
        const y = 190 - ((t * 95 + p.u * 290) % 290);
        light(back, x, y, 4 + p.w * 6, 6 + p.w * 9, moteEnv * 0.34, i % 4 === 0);
      }
    }
  });

  return pass;
}
