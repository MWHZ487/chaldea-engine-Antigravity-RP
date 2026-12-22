import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 019 · 远坂凛 · 宝石魔术·五大元素（Jewel Magecraft）
// 视觉方向：棱镜将一条光线分成数股
// 五幕编排：
// 1. 0.00–0.18 远坂几何红金阵盘浮现，五颗休眠宝石虚影环绕
// 2. 0.18–0.42 多切面水晶棱镜凝结于正中，一道炽白入射光线自左端猛烈打入棱面
// 3. 0.42–0.54 蓄压临界：棱镜内部全反射辉光暴涨、微颤、入射面星芒拉满
// 4. 0.54–0.78 折射高潮：一束光炸裂分化为五大元素彩色魔术光股与疾驰切面宝石射穿右屏！
// 5. 0.78–1.00 彩虹光股渐细为丝线，中央棱镜碎散为晶屑消隐
const defaults = {
  id: 'rin_jewel_magecraft',
  mainColor: '#FF4E6B',
  subColor: '#7BE8FF',
  durationMs: 4600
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

// 五大元素色散光束（火 / 风 / 虚数以太 / 水 / 地）
const ELEMENTS = [
  { color: '#FF3B5C', glow: '#FFB3C2', yEnd: -255, w: 18 }, // Fire (Ruby)
  { color: '#6BFF9E', glow: '#D6FFE3', yEnd: -128, w: 14 }, // Wind (Emerald)
  { color: '#D48CFF', glow: '#F2DCFF', yEnd: 0,    w: 16 }, // Ether (Amethyst)
  { color: '#42D8FF', glow: '#CCF6FF', yEnd: 128,  w: 15 }, // Water (Sapphire)
  { color: '#FFCA52', glow: '#FFF0C2', yEnd: 255,  w: 17 }  // Earth (Topaz)
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRin);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.43 && t < 0.54) amp = 1.6 * ramp(0.43, 0.54, t);
  else if (t >= 0.54 && t < 0.72) amp = 11.0 * (1 - (t - 0.54) / 0.18) ** 1.48;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 285) * 0.62 + Math.sin(t * 440 + 0.9) * 0.38) * amp,
    sy: (Math.cos(t * 245 + 0.5) * 0.58 + Math.sin(t * 375 + 2.0) * 0.42) * amp
  };
}

function drawRin(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '46%', cy: '50%', r: '74%' });
  for (const [o, c, a] of [[0, '#29122A', 0.28], [0.55, '#12081C', 0.64], [1, '#04020B', 0.90]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const prismGrad = add(defs, 'linearGradient', { id: `${prefix}-prism`, x1: 0, y1: 0, x2: 1, y2: 1 });
  add(prismGrad, 'stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': 0.92 });
  add(prismGrad, 'stop', { offset: 0.42, 'stop-color': '#9CF0FF', 'stop-opacity': 0.58 });
  add(prismGrad, 'stop', { offset: 0.78, 'stop-color': '#FF6488', 'stop-opacity': 0.52 });
  add(prismGrad, 'stop', { offset: 1, 'stop-color': '#FFE29E', 'stop-opacity': 0.72 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 远坂红金五芒校准魔术阵
  const circle = group(root, 'translate(-30 0)');
  ring(circle, 205, main, 1.6, '30 10 6 10');
  ring(circle, 168, sub, 1.1, '5 8');
  const starPts = [];
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + ((i * 2) % 5) * (tau / 5);
    starPts.push(`${(Math.cos(a) * 165).toFixed(1)},${(Math.sin(a) * 165).toFixed(1)}`);
  }
  add(circle, 'polygon', { points: starPts.join(' '), stroke: '#FFE29E', 'stroke-width': 1.25, opacity: 0.62 });

  // 左侧入射单束白光
  const incidentGroup = group(root);
  const incGlow = path(incidentGroup, 'M-680 0 L-72 0', { stroke: sub, 'stroke-width': 28, opacity: 0 });
  const incMid = path(incidentGroup, 'M-680 0 L-72 0', { stroke: '#FFF7E6', 'stroke-width': 10, opacity: 0 });
  const incCore = path(incidentGroup, 'M-680 0 L-72 0', { stroke: '#FFFFFF', 'stroke-width': 4.2, opacity: 0 });

  // 五股折射元素光束 + 飞出切面宝石
  const outGroup = group(root);
  const beams = ELEMENTS.map((el) => {
    const startX = 18;
    const endX = 680;
    const glow = path(outGroup, `M${startX} 0 L${endX} ${el.yEnd}`, {
      stroke: el.color, 'stroke-width': el.w * 1.9, 'stroke-linecap': 'round', opacity: 0
    });
    const mid = path(outGroup, `M${startX} 0 L${endX} ${el.yEnd}`, {
      stroke: el.glow, 'stroke-width': el.w * 0.62, 'stroke-linecap': 'round', opacity: 0
    });
    const core = path(outGroup, `M${startX} 0 L${endX} ${el.yEnd}`, {
      stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0
    });
    const len = 760;
    [glow, mid, core].forEach((p) => {
      p.setAttribute('stroke-dasharray', `${len}`);
      p.setAttribute('stroke-dashoffset', `${len}`);
    });
    // 沿每束折射光线疾飞的切面宝石菱晶
    const gem = group(outGroup);
    add(gem, 'polygon', { points: '0,-16 14,-5 10,13 -10,13 -14,-5', fill: el.color, stroke: '#FFFFFF', 'stroke-width': 1.2 });
    add(gem, 'polygon', { points: '0,-16 6,-2 0,13 -6,-2', fill: '#FFFFFF', opacity: 0.45 });
    return { el, glow, mid, core, gem, len };
  });

  // 中央多切面水晶棱镜
  const prism = group(root, 'translate(-30 0)');
  // 棱镜主体（正三角形外轮廓 + 多重内部折面）
  add(prism, 'polygon', { points: '0,-108 98,64 -98,64', fill: `url(#${prefix}-prism)`, stroke: '#FFFFFF', 'stroke-width': 2.2 });
  path(prism, 'M0 -108 L-10 8 L-98 64 M0 -108 L18 14 L98 64 M-10 8 L18 14 M-98 64 L0 26 L98 64 M-10 8 L0 26', {
    stroke: '#FFFFFF', 'stroke-width': 1.35, opacity: 0.85
  });
  add(prism, 'polygon', { points: '0,-108 -10,8 -98,64', fill: '#7BE8FF', opacity: 0.24 });
  add(prism, 'polygon', { points: '0,-108 18,14 98,64', fill: '#FF4E6B', opacity: 0.24 });
  add(prism, 'polygon', { points: '-10,8 18,14 0,26', fill: '#FFFFFF', opacity: 0.52 });
  // 内部色散彩虹三角形微影
  path(prism, 'M-48 0 L18 -26 M-48 0 L28 0 M-48 0 L24 24', { stroke: '#FFFFFF', 'stroke-width': 1.6, opacity: 0.72 });

  const entryStar = glint(root, -74, 0, 145, '#FFFFFF');
  const exitStar = glint(root, 20, 0, 190, '#FFFFFF');
  const prismHalo = halo(root, 170, 150, 0);
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF4FA', opacity: 0 });

  const rand = randomSource((opts.seed ?? 19) + 419);
  const shards = Array.from({ length: 16 }, () => ({
    ang: rand() * tau,
    dist: 40 + rand() * 260,
    size: 5 + rand() * 11,
    rot: rand() * 360,
    color: ELEMENTS[Math.floor(rand() * ELEMENTS.length)].color
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.1, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 魔术阵入场旋转
    put(circle, `translate(-30 0) rotate(${t * 36}) scale(${lerp(0.84, 1.0, easeOutCubic(clamp(t / 0.22)))})`, pulse(t, 0.02, 0.16, 0.78, 0.94) * 0.78);

    // 中央棱镜浮现、微颤、退场碎裂前隐去
    const prismIn = easeOutCubic(clamp((t - 0.12) / 0.20));
    const tremor = (t >= 0.42 && t < 0.54) ? Math.sin(t * 230) * 2.2 * ramp(0.42, 0.54, t) : 0;
    const prismOp = pulse(t, 0.10, 0.22, 0.80, 0.92);
    put(prism, `translate(${-30 + tremor} 0) scale(${lerp(0.35, 1.0, prismIn) * (1 + 0.04 * pulse(t, 0.52, 0.56, 0.64, 0.72))})`, prismOp);

    // 左侧单束入射光线
    const incIn = easeOutCubic(clamp((t - 0.20) / 0.14));
    const incOp = pulse(t, 0.20, 0.28, 0.76, 0.88);
    incGlow.setAttribute('opacity', incOp * 0.42 * incIn);
    incMid.setAttribute('opacity', incOp * 0.88 * incIn);
    incCore.setAttribute('opacity', incOp * 0.98 * incIn);
    put(entryStar, `translate(-74 0) rotate(${t * 30}) scale(${145 * lerp(0.2, 1.15, pulse(t, 0.30, 0.48, 0.66, 0.80))})`, incOp);

    // 五大元素色散折射高潮！
    const splitSurge = easeOutCubic(clamp((t - 0.53) / 0.14));
    const splitPow = pulse(t, 0.53, 0.57, 0.72, 0.92);
    beams.forEach((b, i) => {
      const local = easeOutCubic(clamp((splitSurge - i * 0.05) / 0.75));
      const dashOff = (1 - local) * b.len;
      b.glow.setAttribute('stroke-dashoffset', `${dashOff}`);
      b.mid.setAttribute('stroke-dashoffset', `${dashOff}`);
      b.core.setAttribute('stroke-dashoffset', `${dashOff}`);
      b.glow.setAttribute('opacity', splitPow * 0.52);
      b.mid.setAttribute('opacity', splitPow * 0.88);
      b.core.setAttribute('opacity', splitPow * 0.96);

      // 切面宝石沿各元素光线飞驰
      const gq = clamp((t - 0.54 - i * 0.02) / 0.24);
      const gx = lerp(18, 635, easeOutCubic(gq));
      const gy = lerp(0, b.el.yEnd * 0.93, easeOutCubic(gq));
      const gOp = pulse(t, 0.54 + i * 0.02, 0.57 + i * 0.02, 0.74, 0.88);
      put(b.gem, `translate(${gx} ${gy}) rotate(${t * 280 + i * 60}) scale(${lerp(0.7, 1.25, gq)})`, gOp);
    });

    prismHalo.setAttribute('opacity', (incOp * 0.35 + splitPow * 0.65) * 0.82);
    put(exitStar, `translate(20 0) rotate(${t * -42}) scale(${190 * lerp(0.1, 1.4, pulse(t, 0.53, 0.56, 0.64, 0.78))})`, splitPow);
    flash.setAttribute('opacity', (t >= 0.535 && t < 0.565) ? 0.42 * (1 - (t - 0.535) / 0.03) : 0);

    // Canvas 2D：入射与棱镜色散光尘
    if (splitPow > 0.04) {
      for (let i = 0; i < Math.floor(pool.length * 0.7); i++) {
        const p = pool[i];
        const el = ELEMENTS[i % ELEMENTS.length];
        const q = (p.u + (t - 0.53) * 3.0) % 1;
        const px = lerp(18, 640, q);
        const py = lerp(0, el.yEnd, q) + (p.v - 0.5) * 28;
        front.save();
        front.globalAlpha = splitPow * (1 - q * 0.65) * 0.82;
        front.fillStyle = p.w > 0.5 ? '#FFFFFF' : el.color;
        front.beginPath();
        front.arc(px, py, 1.3 + p.z * 2.4, 0, tau);
        front.fill();
        front.restore();
      }
      light(front, -30, 0, 120, 120, splitPow * 0.65, true);
    } else if (incOp > 0.04) {
      for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
        const p = pool[i];
        const q = (p.u + t * 2.6) % 1;
        const px = lerp(-640, -72, q);
        const py = (p.v - 0.5) * 24;
        spark(px, py, -26, 0, 0.9 + p.z * 1.4, incOp * 0.68, i % 2 === 0);
      }
    }

    // 退场飘散晶屑
    const shOp = pulse(t, 0.76, 0.84, 0.92, 1.0);
    if (shOp > 0.02) {
      const sq = clamp((t - 0.76) / 0.24);
      front.save();
      shards.forEach((sh) => {
        const sx2 = -30 + Math.cos(sh.ang) * sh.dist * easeOutCubic(sq);
        const sy2 = Math.sin(sh.ang) * sh.dist * 0.82 * easeOutCubic(sq) + sq * sq * 30;
        front.save();
        front.translate(sx2, sy2);
        front.rotate((sh.rot + sq * 120) * Math.PI / 180);
        front.globalAlpha = shOp * (1 - sq * 0.7);
        front.fillStyle = sh.color;
        front.beginPath();
        front.moveTo(0, -sh.size);
        front.lineTo(sh.size * 0.65, 0);
        front.lineTo(0, sh.size);
        front.lineTo(-sh.size * 0.65, 0);
        front.closePath();
        front.fill();
        front.restore();
      });
      front.restore();
    }
  });
  return pass;
}
