import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 014 · 美杜莎 · 鲜血神殿（Blood Fort Andromeda）
// 视觉方向：暗红经纬线覆盖地面，中心保持透空
// 五幕编排：
// 1. 0.00–0.20 外缘暗红暮幕围合，中心人物区严格保持清澈透空
// 2. 0.20–0.46 透视地面经纬线与外环穹顶肋线自四周向内铺开，中心以遮罩镂空
// 3. 0.46–0.56 蓄势：经纬交点亮起玫粉光点，血雾沿外环地面缓缓游走
// 4. 0.56–0.80 结界全面激活：经纬网格齐脉涌红光，外圈血浪脉冲与微震，中心始终澄澈
// 5. 0.80–1.00 经纬余线由内向外逐格消隐，血色微尘飘散
const defaults = {
  id: 'medusa_blood_fort',
  mainColor: '#C81E4C',
  subColor: '#FF86A6',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBloodFort);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.56 && t < 0.72) amp = 6.5 * (1 - (t - 0.56) / 0.16) ** 1.4;
  else if (t >= 0.46 && t < 0.56) amp = 1.2 * ramp(0.46, 0.56, t);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 195) * 0.65 + Math.cos(t * 310) * 0.35) * amp,
    sy: (Math.cos(t * 180 + 0.8) * 0.6 + Math.sin(t * 285 + 1.9) * 0.4) * amp
  };
}

function drawBloodFort(fx) {
  const { scene, svg, add, group, path, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  // 严格中心透空暗红径向幕：center(0–36%) 完全透明！
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '48%', r: '62%' });
  for (const [o, c, a] of [
    [0.0, '#10030A', 0.0],
    [0.36, '#14030D', 0.0],
    [0.62, '#2B0615', 0.52],
    [0.84, '#18020A', 0.80],
    [1.0, '#090105', 0.94]
  ]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  // 中心透空遮罩：供地面经纬网格与穹顶肋线使用，保证头像与中心区始终透空！
  const maskGrad = add(defs, 'radialGradient', {
    id: `${prefix}-hole-g`, gradientUnits: 'userSpaceOnUse', cx: 0, cy: -14, r: 560
  });
  add(maskGrad, 'stop', { offset: 0.0, 'stop-color': 'black' });
  add(maskGrad, 'stop', { offset: 0.38, 'stop-color': 'black' });
  add(maskGrad, 'stop', { offset: 0.56, 'stop-color': 'white' });
  add(maskGrad, 'stop', { offset: 1.0, 'stop-color': 'white' });
  const holeMask = add(defs, 'mask', {
    id: `${prefix}-hole-mask`, maskUnits: 'userSpaceOnUse', x: -700, y: -420, width: 1400, height: 840
  });
  add(holeMask, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-hole-g)` });

  // 地面透视暗红底辉
  const floorGrad = add(defs, 'linearGradient', { id: `${prefix}-floor`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(floorGrad, 'stop', { offset: 0, 'stop-color': main, 'stop-opacity': 0.0 });
  add(floorGrad, 'stop', { offset: 0.45, 'stop-color': '#4F081F', 'stop-opacity': 0.36 });
  add(floorGrad, 'stop', { offset: 1, 'stop-color': '#9E123B', 'stop-opacity': 0.62 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 受到中心透空 mask 保护的主结界层
  const fortLayer = group(root);
  fortLayer.setAttribute('mask', `url(#${prefix}-hole-mask)`);

  // 地面透视红雾底面
  const floorGlow = add(fortLayer, 'rect', { x: -700, y: 20, width: 1400, height: 420, fill: `url(#${prefix}-floor)`, opacity: 0 });

  // 地面经纬线网络（透视地平线在 y = 30，向外辐射经线 + 透视纬线椭圆弧）
  const groundGrid = group(fortLayer);
  const horizonY = 18;
  const latLines = [];
  for (let i = 1; i <= 7; i++) {
    const f = i / 7;
    const rx = 260 + f * 590;
    const ry = 42 + f * f * 260;
    const cy = horizonY + 86 + f * f * 120;
    const el = add(groundGrid, 'ellipse', {
      cx: 0, cy, rx, ry,
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 1.2 + f * 1.6,
      'stroke-dasharray': i === 4 ? '28 10 4 10' : 'none',
      opacity: 0.85
    });
    latLines.push({ el, idx: i });
  }

  const lonLines = [];
  const lonCount = 14;
  for (let i = 0; i < lonCount; i++) {
    const ang = -Math.PI * 0.96 + (i / (lonCount - 1)) * Math.PI * 0.92;
    const ex = Math.cos(ang) * 920;
    const ey = horizonY + Math.sin(ang) * -460 + 380;
    const sx0 = Math.cos(ang) * 195;
    const sy0 = horizonY + 42 + Math.sin(ang) * -60;
    const el = path(groundGrid, `M${sx0.toFixed(1)} ${sy0.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`, {
      stroke: i % 2 === 0 ? main : sub,
      'stroke-width': i % 3 === 0 ? 2.0 : 1.15,
      opacity: 0.82
    });
    el.setAttribute('stroke-dasharray', '960');
    el.setAttribute('stroke-dashoffset', '960');
    lonLines.push({ el, idx: i });
  }

  // 外环穹顶经纬拱肋（包抄两侧与顶部，中心完全镂空）
  const domeRibs = group(fortLayer);
  const archXs = [-560, -455, -355, 355, 455, 560];
  archXs.forEach((ax, i) => {
    const ctrlX = ax * 1.18;
    const d = `M${ax} 360 Q${ctrlX} -20 ${ax * 0.52} -375`;
    path(domeRibs, d, { stroke: i % 2 === 0 ? main : sub, 'stroke-width': 1.4, opacity: 0.65 });
  });
  // 上方纬线拱弧
  for (let r = 0; r < 3; r++) {
    const ry = 230 + r * 58;
    path(domeRibs, `M${-620} ${-160 - r * 36} Q0 ${-ry - 70} 620 ${-160 - r * 36}`, {
      stroke: r === 1 ? sub : main, 'stroke-width': 1.3 + r * 0.35, 'stroke-dasharray': r === 1 ? '18 10' : 'none', opacity: 0.58
    });
  }

  // 交点玫瑰光节（仅在透空边缘之外闪烁）
  const rand = randomSource((opts.seed ?? 14) + 514);
  const nodes = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * tau;
    const rx = 310 + (i % 3) * 115 + rand() * 35;
    const ry = 185 + (i % 3) * 58 + rand() * 20;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry + 20;
    const g = group(fortLayer, `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    add(g, 'polygon', { points: '0,-7 4,0 0,7 -4,0', fill: sub, opacity: 0.92 });
    return { g, x, y, phase: rand() * tau };
  });

  // 外缘锐利结界边框刻度
  const frameTicks = group(root);
  for (let k = -5; k <= 5; k++) {
    if (Math.abs(k) < 2) continue;
    path(frameTicks, `M${k * 95} -332 V-312 M${k * 95} 312 V332`, { stroke: sub, 'stroke-width': 1.4, opacity: 0.65 });
  }

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);
    floorGlow.setAttribute('opacity', pulse(t, 0.16, 0.32, 0.82, 0.98) * 0.95);

    // 经纬线逐道铺开
    const gridBuild = easeOutCubic(clamp((t - 0.16) / 0.28));
    const gridFade = 1 - ramp(0.80, 0.98, t);
    const surge = pulse(t, 0.54, 0.60, 0.72, 0.86);

    latLines.forEach(({ el, idx }) => {
      const local = easeOutCubic(clamp((gridBuild - idx * 0.06) / 0.62));
      const pulseWave = 0.7 + 0.3 * Math.sin(t * 14 - idx * 0.8);
      el.setAttribute('opacity', local * gridFade * (0.58 + surge * 0.42) * pulseWave);
    });
    lonLines.forEach(({ el, idx }) => {
      const local = easeOutCubic(clamp((gridBuild - (idx % 7) * 0.05) / 0.68));
      el.setAttribute('stroke-dashoffset', `${(1 - local) * 960}`);
      el.setAttribute('opacity', (0.55 + surge * 0.45) * gridFade);
    });

    domeRibs.setAttribute('opacity', pulse(t, 0.22, 0.38, 0.78, 0.95) * (0.58 + 0.42 * surge));
    frameTicks.setAttribute('opacity', pulse(t, 0.12, 0.24, 0.80, 0.96));

    // 外环光节闪烁
    const nodeBase = pulse(t, 0.36, 0.48, 0.78, 0.95);
    nodes.forEach((n) => {
      const flick = 0.45 + 0.55 * Math.sin(t * 18 + n.phase);
      const sc = 0.75 + 0.55 * surge + 0.25 * flick;
      put(n.g, `translate(${n.x.toFixed(1)} ${n.y.toFixed(1)}) scale(${sc})`, nodeBase * flick);
    });

    // Canvas 2D：严格避开中心透空区的血色外环光雾与脉冲波
    const waveAlpha = pulse(t, 0.20, 0.34, 0.82, 0.98);
    if (waveAlpha > 0.02) {
      front.save();
      if (surge > 0.04) {
        const rq = ((t - 0.54) / 0.28) % 1;
        for (let w = 0; w < 2; w++) {
          const wq = (rq + w * 0.45) % 1;
          front.strokeStyle = w === 0 ? sub : main;
          front.lineWidth = Math.max(1.0, 6.0 * (1 - wq));
          front.globalAlpha = (1 - wq) * surge * 0.72;
          front.beginPath();
          front.ellipse(0, 125, 290 + wq * 360, 72 + wq * 150, 0, 0, tau);
          front.stroke();
        }
      }
      front.restore();

      // 血雾颗粒严格分布于中心椭球 (rx: 260, ry: 210) 以外
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const rx = 285 + p.v * 335;
        const ry = 205 + p.v * 145;
        const ang = p.a + t * (0.28 + p.w * 0.42) * (i % 2 === 0 ? 1 : -1);
        const px = Math.cos(ang) * rx;
        const py = Math.sin(ang) * ry + 18;
        if (p.z > 0.55) {
          spark(px, py, -Math.sin(ang) * 14, Math.cos(ang) * 10 - 8, 0.9 + p.w * 1.8, waveAlpha * (0.42 + surge * 0.5), i % 3 === 0);
        } else {
          light(back, px, py, 16 + p.w * 28, 12 + p.w * 20, waveAlpha * (0.22 + surge * 0.34), i % 4 === 0);
        }
      }
    }
  });
  return pass;
}
