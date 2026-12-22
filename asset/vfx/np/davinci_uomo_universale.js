import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 058 · 莱昂纳多·达·芬奇 · 万能之人（Uomo Universale）
// Visual direction: 多层光学透镜校准同一焦点
const defaults = {
  id: 'davinci_uomo_universale',
  mainColor: '#5AD4FF',
  subColor: '#FFE29A',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawUomo);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.56) {
    amp = 1.6 * ramp(0.48, 0.56, t);
  } else if (t >= 0.56 && t < 0.74) {
    amp = 12.5 * (1 - (t - 0.56) / 0.18) ** 1.45;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.6 + Math.cos(t * 412) * 0.4) * amp,
    sy: (Math.cos(t * 224 + 0.6) * 0.58 + Math.sin(t * 360 + 1.9) * 0.42) * amp
  };
}

function drawUomo(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '62%', cy: '48%', r: '78%' });
  for (const [o, c, a] of [
    [0, '#102C42', 0.4],
    [0.52, '#0A1628', 0.68],
    [1, '#040812', 0.9]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const lensGlass = add(defs, 'linearGradient', { id: `${prefix}-glass`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c, a] of [
    [0, '#FFFFFF', 0.34],
    [0.35, main, 0.22],
    [0.75, '#1970A8', 0.18],
    [1, sub, 0.32]
  ]) add(lensGlass, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-beam`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, main, 0.18],
    [0.45, sub, 0.85],
    [0.75, '#FFFFFF', 1],
    [1, main, 0.65]
  ]) add(beamGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const rand = randomSource((opts.seed ?? 5801) + 58);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Vitruvian Renaissance drafting blueprint geometry
  const vitruvian = group(root, 'translate(220 0)');
  add(vitruvian, 'circle', { r: 230, stroke: sub, 'stroke-width': 1.3, 'stroke-dasharray': '6 6', opacity: 0.48 });
  add(vitruvian, 'rect', { x: -190, y: -190, width: 380, height: 380, stroke: sub, 'stroke-width': 1.1, opacity: 0.35 });
  add(vitruvian, 'circle', { r: 146, stroke: main, 'stroke-width': 1.2, opacity: 0.5 });
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 * Math.PI) / 180;
    path(vitruvian, `M${Math.cos(a) * 60} ${Math.sin(a) * 60} L${Math.cos(a) * 255} ${Math.sin(a) * 255}`, {
      stroke: sub,
      'stroke-width': i % 2 === 0 ? 1.1 : 0.7,
      opacity: 0.34
    });
  }
  const axisLine = path(root, 'M-640 0 H640', { stroke: main, 'stroke-width': 1.1, 'stroke-dasharray': '14 8', opacity: 0.5 });

  // Beat 2: 5 layered 3D-perspective optical lenses along optical axis -> converging on (220, 0)
  const lensSpecs = [
    { startX: -540, targetX: -390, ry: 158, rx: 34, brass: true, startY: -120 },
    { startX: -410, targetX: -245, ry: 130, rx: 28, brass: false, startY: 110 },
    { startX: -240, targetX: -115, ry: 102, rx: 22, brass: true, startY: -95 },
    { startX: -110, targetX: 6, ry: 76, rx: 16, brass: false, startY: 75 },
    { startX: 40, targetX: 112, ry: 52, rx: 11, brass: true, startY: -50 }
  ];
  const lenses = lensSpecs.map((spec, i) => {
    const g = group(root);
    // Brass bezel ring + glass ellipse
    add(g, 'ellipse', {
      rx: spec.rx,
      ry: spec.ry,
      fill: `url(#${prefix}-glass)`,
      stroke: spec.brass ? sub : main,
      'stroke-width': 3.2 - i * 0.35
    });
    // Inner vernier ring
    add(g, 'ellipse', {
      rx: spec.rx * 0.74,
      ry: spec.ry * 0.74,
      stroke: spec.brass ? main : sub,
      'stroke-width': 1.2,
      'stroke-dasharray': '8 5',
      opacity: 0.85
    });
    // Caliper mounting ticks top & bottom
    path(g, `M0 ${-spec.ry - 24} V${-spec.ry + 12} M0 ${spec.ry - 12} V${spec.ry + 24}`, {
      stroke: sub,
      'stroke-width': 2
    });
    path(g, `M-14 ${-spec.ry - 14} H14 M-14 ${spec.ry + 14} H14`, {
      stroke: sub,
      'stroke-width': 1.4
    });
    // Specular highlight arc across glass
    path(g, `M${-spec.rx * 0.38} ${-spec.ry * 0.62} Q${-spec.rx * 0.7} 0 ${-spec.rx * 0.32} ${spec.ry * 0.56}`, {
      stroke: '#FFFFFF',
      'stroke-width': 2.1,
      opacity: 0.55
    });
    // Rotating iris tick marks
    const iris = group(g);
    for (let k = 0; k < 6; k++) {
      const a = (k * 60 * Math.PI) / 180;
      const ox = Math.cos(a) * spec.rx * 0.9, oy = Math.sin(a) * spec.ry * 0.9;
      const ix = Math.cos(a) * spec.rx * 0.68, iy = Math.sin(a) * spec.ry * 0.68;
      path(iris, `M${ox.toFixed(1)} ${oy.toFixed(1)} L${ix.toFixed(1)} ${iy.toFixed(1)}`, {
        stroke: '#FFFFFF',
        'stroke-width': 1.3,
        opacity: 0.75
      });
    }
    return { g, iris, spec };
  });

  // Converging optical sightlines from lens edges into focus (220, 0)
  const rayGroup = group(root);
  const sightLines = lensSpecs.map((spec) => {
    const top = path(rayGroup, `M${spec.targetX} ${-spec.ry} L220 0`, { stroke: main, 'stroke-width': 1.4, opacity: 0.8 });
    const bot = path(rayGroup, `M${spec.targetX} ${spec.ry} L220 0`, { stroke: sub, 'stroke-width': 1.4, opacity: 0.8 });
    return { top, bot };
  });

  // Beat 4: Converged laser burst and chromatic dispersion lines
  const burstGroup = group(root, 'translate(220 0)');
  const coreBeam = path(burstGroup, 'M-610 -34 L0 -6 L460 -62 L460 62 L0 6 L-610 34Z', {
    fill: `url(#${prefix}-beam)`,
    opacity: 0.92
  });
  const whiteCore = path(burstGroup, 'M-610 -8 L460 -12 L460 12 L-610 8Z', { fill: '#FFFFFF', opacity: 0.96 });
  const focusStar = glint(burstGroup, 0, 0, 118, '#FFFFFF');
  const focusHalo = halo(burstGroup, 260, 220, 0.75);
  const hexShock = [0, 1, 2].map(() => {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = (i * 60 * Math.PI) / 180;
      return `${i === 0 ? 'M' : 'L'}${(Math.cos(a) * 18).toFixed(1)} ${(Math.sin(a) * 76).toFixed(1)}`;
    }).join(' ') + 'Z';
    return path(burstGroup, pts, { stroke: sub, 'stroke-width': 2.2, opacity: 0 });
  });

  const shards = Array.from({ length: 30 }, () => ({
    ang: (rand() - 0.5) * Math.PI * 1.6,
    spd: 140 + rand() * 440,
    sz: 1.5 + rand() * 2.8,
    warm: rand() > 0.45
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: Vitruvian diagram
    const vitOp = pulse(t, 0.02, 0.18, 0.84, 0.98);
    put(vitruvian, `translate(220 0) rotate(${(t * 24).toFixed(2)}) scale(${lerp(0.68, 1, easeOutCubic(ramp(0.02, 0.30, t))).toFixed(3)})`, vitOp * 0.86);
    axisLine.setAttribute('opacity', (vitOp * 0.55).toFixed(3));

    // Beat 2-3: Multi-layer optical lenses glide into exact focal alignment
    const openOut = easeOutCubic(ramp(0.78, 0.95, t));
    lenses.forEach(({ g, iris, spec }, i) => {
      const enter = easeInOutCubic(ramp(0.14 + i * 0.045, 0.38 + i * 0.045, t));
      const lock = easeOutCubic(ramp(0.42 + i * 0.018, 0.48 + i * 0.018, t));
      const lx = lerp(spec.startX, spec.targetX, enter) - openOut * (30 + (4 - i) * 14);
      const ly = lerp(spec.startY, 0, enter);
      const op = pulse(t, 0.12 + i * 0.03, 0.22 + i * 0.03, 0.82, 0.96);
      const recoil = pulse(t, 0.56, 0.60, 0.68, 0.78) * (5 - i) * 6;
      const sc = lerp(0.84, 1.0, lock) * (1 + 0.05 * pulse(t, 0.46, 0.51, 0.53, 0.58));
      put(g, `translate(${(lx - recoil).toFixed(1)} ${ly.toFixed(1)}) scale(${sc.toFixed(3)})`, op);
      put(iris, `rotate(${(t * (i % 2 === 0 ? 52 : -46)).toFixed(1)})`);
    });

    // Converging sightlines snap sharply onto (220, 0)
    const rayOp = pulse(t, 0.34, 0.46, 0.58, 0.68);
    sightLines.forEach(({ top, bot }, i) => {
      const lit = ramp(0.36 + i * 0.02, 0.44 + i * 0.02, t);
      top.setAttribute('opacity', (rayOp * lit * 0.85).toFixed(3));
      bot.setAttribute('opacity', (rayOp * lit * 0.85).toFixed(3));
    });

    // Beat 4: Focal convergence burst
    const fire = pulse(t, 0.55, 0.58, 0.74, 0.86);
    const chargeStar = pulse(t, 0.42, 0.52, 0.55, 0.58);
    put(coreBeam, `scale(${lerp(0.2, 1.1, easeOutCubic(ramp(0.55, 0.62, t))).toFixed(3)} ${lerp(0.15, 1.18, fire).toFixed(3)})`, fire * 0.95);
    put(whiteCore, `scale(1 ${lerp(0.15, 1.0, fire).toFixed(3)})`, fire);
    focusHalo.setAttribute('opacity', (chargeStar * 0.55 + fire * 0.85).toFixed(3));
    put(focusStar, `scale(${lerp(0.15, 1.7, Math.max(chargeStar * 0.6, fire)).toFixed(3)}) rotate(${(t * 95).toFixed(1)})`, Math.max(chargeStar, pulse(t, 0.55, 0.58, 0.78, 0.92)));

    hexShock.forEach((h, i) => {
      const u = ramp(0.56 + i * 0.035, 0.78 + i * 0.035, t);
      const a = Math.sin(clamp(u) * Math.PI);
      put(h, `translate(${(u * 290 * (0.4 + i * 0.35)).toFixed(1)} 0) scale(${lerp(0.4, 2.2 + i * 0.6, u).toFixed(3)})`, a * 0.82);
    });

    // Chromatic prism rays around focus during climax
    if (fire > 0.02) {
      front.save();
      front.globalAlpha = fire * 0.42;
      for (const [col, dy] of [['#FF7EB6', -22], ['#5AD4FF', 0], ['#FFE29A', 22]]) {
        front.strokeStyle = col;
        front.lineWidth = 5 * fire;
        front.beginPath();
        front.moveTo(-420, dy * 0.2);
        front.lineTo(220, 0);
        front.lineTo(680, dy * 3.1);
        front.stroke();
      }
      front.restore();
      light(front, 220, 0, 320 * fire, 210 * fire, fire * 0.82, true);
    }

    // Converging charge motes (Beat 2-3)
    const ch = pulse(t, 0.24, 0.40, 0.52, 0.57);
    if (ch > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.26); i++) {
        const p = pool[i];
        const u = (p.u + t * 2.2) % 1;
        const x = lerp(-420, 220, u);
        const y = (p.v - 0.5) * 240 * (1 - u);
        spark(x, y, -16, (p.v - 0.5) * -4, 1.3 + p.w * 1.4, ch * Math.sin(u * Math.PI), p.z > 0.5);
      }
    }

    // Geometric burst shards outward from focus (Beat 4-5)
    const bU = ramp(0.56, 0.88, t);
    if (bU > 0 && bU < 1) {
      const a = (1 - bU) ** 1.1;
      for (const s of shards) {
        const dist = easeOutCubic(bU) * s.spd;
        const x = 220 + Math.cos(s.ang) * dist;
        const y = Math.sin(s.ang) * dist * 0.72;
        spark(x, y, Math.cos(s.ang) * 20, Math.sin(s.ang) * 14, s.sz * (1 - bU * 0.4), a * 0.9, s.warm);
      }
    }

    // Beat 5: serene floating gold dust
    const dust = pulse(t, 0.65, 0.78, 0.90, 1);
    if (dust > 0.02) {
      light(back, 220, 0, 160, 160, dust * 0.36, true);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = -280 + p.v * 920;
        const y = (p.u - 0.5) * 380 - (t - 0.65) * 90;
        light(back, x, y, 3 + p.w * 5, 3 + p.w * 5, dust * 0.36, i % 2 === 0);
      }
    }
  });

  return pass;
}
