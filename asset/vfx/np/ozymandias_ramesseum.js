import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 065 · 奥斯曼狄斯 · 光辉大复合神殿（Ramesseum Tentyris）
// Visual direction: 上下两座巨大三角轮廓合拢
const defaults = {
  id: 'ozymandias_ramesseum',
  mainColor: '#FFC93B',
  subColor: '#FFF4C4',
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
  return playTemplate(container, opts, defaults, drawRamesseum);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.58) {
    amp = 2.6 * ramp(0.48, 0.58, t);
  } else if (t >= 0.58 && t < 0.82) {
    const p = (t - 0.58) / 0.24;
    amp = 18.5 * (1 - p) ** 1.18;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.6 + Math.cos(t * 398 + 0.7) * 0.4) * amp,
    sy: (Math.cos(t * 226 + 1.2) * 0.64 + Math.sin(t * 364 + 2.3) * 0.36) * amp
  };
}

function drawRamesseum(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '82%' });
  for (const [o, c, a] of [
    [0, '#4E3108', 0.42],
    [0.52, '#211304', 0.72],
    [1, '#080402', 0.92]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const goldLit = add(defs, 'linearGradient', { id: `${prefix}-glit`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c] of [
    [0, '#FFF8D0'],
    [0.42, main],
    [0.85, '#B8720C'],
    [1, '#6E3E04']
  ]) add(goldLit, 'stop', { offset: o, 'stop-color': c });

  const goldShade = add(defs, 'linearGradient', { id: `${prefix}-gshade`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c] of [
    [0, '#8A560B'],
    [0.5, '#4A2B04'],
    [1, '#1F1202']
  ]) add(goldShade, 'stop', { offset: o, 'stop-color': c });

  const seamGrad = add(defs, 'linearGradient', { id: `${prefix}-seam`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, main, 0],
    [0.24, main, 0.7],
    [0.5, '#FFFFFF', 1],
    [0.76, main, 0.7],
    [1, main, 0]
  ]) add(seamGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const rand = randomSource((opts.seed ?? 6501) + 65);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Egyptian Eye-of-Horus solar band & hieroglyphic border ticks
  const sunDisk = group(root);
  const diskGlow = halo(sunDisk, 260, 260, 0.45);
  add(sunDisk, 'circle', { r: 155, stroke: main, 'stroke-width': 2.2, opacity: 0.68 });
  add(sunDisk, 'circle', { r: 126, stroke: sub, 'stroke-width': 1.2, 'stroke-dasharray': '12 8', opacity: 0.72 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const x1 = Math.cos(a) * 158, y1 = Math.sin(a) * 158;
    const x2 = Math.cos(a) * (i % 3 === 0 ? 210 : 182), y2 = Math.sin(a) * (i % 3 === 0 ? 210 : 182);
    path(sunDisk, `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, {
      stroke: i % 3 === 0 ? sub : main,
      'stroke-width': i % 3 === 0 ? 2.2 : 1.1,
      opacity: 0.72
    });
  }

  // Helper to build a monumental faceted pyramid pointing either down (inverted=true) or up
  const makePyramid = (inverted) => {
    const s = inverted ? -1 : 1; // inverted: apex points DOWN (+y is apex=0, base is -340)
    const apexY = 0;
    const baseY = s * 340;
    const hw = 430;
    const ridgeX = -70;
    const pg = group(root);
    // Left sunlit monumental face
    path(pg, `M0 ${apexY} L${-hw} ${baseY} L${ridgeX} ${baseY}Z`, {
      fill: `url(#${prefix}-glit)`,
      stroke: sub,
      'stroke-width': 2.2
    });
    // Right shadowed monumental face
    path(pg, `M0 ${apexY} L${ridgeX} ${baseY} L${hw} ${baseY}Z`, {
      fill: `url(#${prefix}-gshade)`,
      stroke: main,
      'stroke-width': 1.8
    });
    // Stepped temple strata lines etched across both faces
    for (let i = 1; i <= 5; i++) {
      const f = i / 6;
      const ly = lerp(apexY, baseY, f);
      const lx0 = -hw * f, lx1 = ridgeX * f, lx2 = hw * f;
      path(pg, `M${lx0.toFixed(1)} ${ly.toFixed(1)} L${lx1.toFixed(1)} ${ly.toFixed(1)} L${lx2.toFixed(1)} ${ly.toFixed(1)}`, {
        stroke: i % 2 === 0 ? sub : '#FFD970',
        'stroke-width': i === 1 ? 2.4 : 1.3,
        opacity: 0.65
      });
    }
    // Luminous golden capstone (pyramidion) at the apex
    const capY = s * 64;
    path(pg, `M0 ${apexY} L-80 ${capY} L80 ${capY}Z`, {
      fill: '#FFF6CE',
      stroke: '#FFFFFF',
      'stroke-width': 2.5
    });
    // Central obelisk energy seam
    path(pg, `M0 ${apexY} L${ridgeX * 0.85} ${baseY * 0.85}`, { stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0.72 });
    return pg;
  };

  const upperPyramid = makePyramid(true);  // Descends from top, apex points DOWN
  const lowerPyramid = makePyramid(false); // Rises from bottom, apex points UP

  // Flanking obelisk silhouettes framing left & right horizons
  const obelisks = [-510, 510].map((ox) => {
    const og = group(root, `translate(${ox} 0)`);
    path(og, 'M-18 240 L-12 -140 L0 -185 L12 -140 L18 240Z', { fill: '#2B1904', stroke: main, 'stroke-width': 1.8 });
    path(og, 'M-2 -175 V220', { stroke: sub, 'stroke-width': 1.5, opacity: 0.65 });
    return og;
  });

  // Beat 4: Horizontal collision seam blast
  const seamGroup = group(root);
  const seamBeam = add(seamGroup, 'rect', { x: -720, y: -48, width: 1440, height: 96, fill: `url(#${prefix}-seam)`, opacity: 0 });
  const seamCore = path(seamGroup, 'M-720 0 H720', { stroke: '#FFFFFF', 'stroke-width': 10, opacity: 0 });
  const apexStar = glint(seamGroup, 0, 0, 128, '#FFFFFF');
  const shockTriangles = [0, 1, 2].map(() =>
    path(seamGroup, 'M0 -110 L180 0 L0 110 L-180 0Z', { stroke: sub, 'stroke-width': 3, opacity: 0 })
  );

  // Beat 3: Compressed lightning arcs between narrowing apexes
  const arcGroup = group(root);
  const arcs = [0, 1, 2].map(() => path(arcGroup, '', { stroke: '#FFFFFF', 'stroke-width': 2.6, opacity: 0 }));

  const desertSparks = Array.from({ length: 40 }, () => ({
    dir: rand() > 0.5 ? 1 : -1,
    spd: 140 + rand() * 440,
    spread: (rand() - 0.5) * 140,
    sz: 1.5 + rand() * 2.8,
    warm: rand() > 0.35
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.87, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: Egyptian sun disk
    const dOp = pulse(t, 0.02, 0.20, 0.86, 0.99);
    put(sunDisk, `rotate(${(t * 26).toFixed(2)}) scale(${lerp(0.6, 1.15, easeOutCubic(ramp(0.02, 0.38, t))).toFixed(3)})`, dOp * 0.85);
    diskGlow.setAttribute('opacity', (0.35 + 0.45 * pulse(t, 0.52, 0.62, 0.78, 0.92)).toFixed(3));

    // Beat 2-3: Giant upper & lower triangles converge -> hover menacingly -> Beat 4: SLAM SHUT at y=0!
    const emerge = easeOutCubic(ramp(0.12, 0.48, t));
    const slam = easeInCubic(ramp(0.54, 0.60, t));
    const apart = easeOutCubic(ramp(0.78, 0.96, t));
    const holdVib = t >= 0.48 && t < 0.55 ? Math.sin(t * 260) * 3.2 : 0;

    let gap;
    if (t < 0.54) {
      gap = lerp(310, 62, emerge) + holdVib;
    } else if (t < 0.78) {
      gap = lerp(62, 0, slam);
    } else {
      gap = lerp(0, 190, apart);
    }
    const pyrOp = pulse(t, 0.12, 0.26, 0.82, 0.96);
    put(upperPyramid, `translate(0 ${(-gap).toFixed(1)})`, pyrOp);
    put(lowerPyramid, `translate(0 ${gap.toFixed(1)})`, pyrOp);

    // Flanking obelisks rise with lower pyramid
    obelisks.forEach((og, i) => {
      const obOp = pulse(t, 0.18, 0.32, 0.78, 0.92);
      const oy = lerp(220, 0, easeOutCubic(ramp(0.18, 0.44, t))) + apart * 110;
      put(og, `translate(${i === 0 ? -510 : 510} ${oy.toFixed(1)})`, obOp * 0.9);
    });

    // Beat 3: Lightning crackling across narrowing apex gap
    const arcOp = pulse(t, 0.40, 0.48, 0.56, 0.61);
    arcs.forEach((a, i) => {
      if (arcOp < 0.02 || gap < 6) {
        a.setAttribute('opacity', '0');
        return;
      }
      const x1 = Math.sin(t * 95 + i * 2.4) * 32;
      const x2 = Math.cos(t * 115 + i * 1.7) * 38;
      a.setAttribute('d', `M0 ${-gap} L${x1.toFixed(1)} ${(-gap * 0.3).toFixed(1)} L${x2.toFixed(1)} ${(gap * 0.3).toFixed(1)} L0 ${gap}`);
      a.setAttribute('opacity', arcOp.toFixed(3));
    });

    // Beat 4: Colossal golden horizontal seam explosion on apex impact
    const hit = pulse(t, 0.58, 0.61, 0.76, 0.88);
    seamBeam.setAttribute('opacity', (hit * 0.92).toFixed(3));
    put(seamBeam, `scale(1 ${lerp(0.2, 1.85, hit).toFixed(3)})`);
    seamCore.setAttribute('opacity', hit.toFixed(3));
    seamCore.setAttribute('stroke-width', lerp(2, 18, hit).toFixed(1));
    put(apexStar, `scale(${lerp(0.15, 2.0, pulse(t, 0.57, 0.61, 0.70, 0.84)).toFixed(3)}) rotate(${(t * 60).toFixed(1)})`, pulse(t, 0.57, 0.60, 0.76, 0.92));

    shockTriangles.forEach((st, i) => {
      const u = ramp(0.58 + i * 0.04, 0.84 + i * 0.04, t);
      const a = Math.sin(clamp(u) * Math.PI);
      put(st, `scale(${lerp(0.3, 3.8 + i * 0.8, easeOutCubic(u)).toFixed(3)} ${lerp(0.2, 2.2 + i * 0.4, easeOutCubic(u)).toFixed(3)})`, a * 0.8);
    });

    // Canvas god-rays fanning horizontally from collision seam + desert gold ember storm
    if (hit > 0.02) {
      front.save();
      front.globalAlpha = hit * 0.42;
      for (let i = -3; i <= 3; i++) {
        const yOff = i * 68;
        front.fillStyle = i % 2 === 0 ? sub : main;
        front.beginPath();
        front.moveTo(0, 0);
        front.lineTo(-700, yOff - 22);
        front.lineTo(-700, yOff + 22);
        front.closePath();
        front.fill();
        front.beginPath();
        front.moveTo(0, 0);
        front.lineTo(700, yOff - 22);
        front.lineTo(700, yOff + 22);
        front.closePath();
        front.fill();
      }
      front.restore();
      light(front, 0, 0, 480 * hit, 140 * hit, hit * 0.86, true);
    }

    const storm = t - 0.58;
    if (storm >= 0 && storm < 0.42) {
      const sA = 1 - storm / 0.42;
      for (const s of desertSparks) {
        const x = s.dir * easeOutCubic(storm / 0.42) * s.spd;
        const y = s.spread * (0.3 + storm * 2.2);
        spark(x, y, s.dir * 26, 0, s.sz * sA, sA * 0.92, s.warm);
      }
    }

    // Golden floating desert motes across timeline
    if (env > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const x = ((p.v * 1240 + t * 90) % 1240) - 620;
        const y = (p.u - 0.5) * 600;
        light(back, x, y, 4 + p.w * 7, 3 + p.w * 5, env * 0.34, i % 3 === 0);
      }
    }
  });

  return pass;
}
