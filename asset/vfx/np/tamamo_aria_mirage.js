import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 玉藻艾莉亚 · 回眸一笑·空吞海麒 (Hazy Sea Mirage)
// 5.6s 五拍编排：粉蓝海雾波纹荡开 → 折扇展开与金色狐尾光弧旋舞 → 柔光停顿 → 浮世彩泡与涟漪冲击波 → 虹彩余波
const defaults = {
  id: 'tamamo_aria_mirage',
  mainColor: '#FF8EC8',
  subColor: '#7CE8FF',
  durationMs: 5600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const q = clamp(x) - 1;
  return 1 + c3 * q ** 3 + c1 * q ** 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawTamamoAria);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.55 && t < 0.72) {
    amp = 7.5 * (1 - (t - 0.55) / 0.17) ** 1.35;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 195) * amp * 0.85,
    sy: Math.cos(t * 228 + 0.7) * amp
  };
}

// 折扇扇叶路径
function fanBladePath(rIn, rOut, a0, a1) {
  const x0 = Math.cos(a0) * rIn, y0 = Math.sin(a0) * rIn;
  const x1 = Math.cos(a0) * rOut, y1 = Math.sin(a0) * rOut;
  const x2 = Math.cos(a1) * rOut, y2 = Math.sin(a1) * rOut;
  const x3 = Math.cos(a1) * rIn, y3 = Math.sin(a1) * rIn;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} ` +
    `A${rOut} ${rOut} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} ` +
    `L${x3.toFixed(1)} ${y3.toFixed(1)} A${rIn} ${rIn} 0 0 0 ${x0.toFixed(1)} ${y0.toFixed(1)}Z`;
}

function drawTamamoAria(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 914) + 53);

  // 粉蓝海雾蜃楼背景
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#211133', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#35173B', 'stop-opacity': 0.88 });
  add(bgGrad, 'stop', { offset: '66%', 'stop-color': '#10364D', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#091827', 'stop-opacity': 0.96 });

  // 折扇渐变
  const fanGrad = add(defs, 'linearGradient', { id: `${prefix}-fan`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(fanGrad, 'stop', { offset: '0%', 'stop-color': '#FFE9A8', 'stop-opacity': 0.92 });
  add(fanGrad, 'stop', { offset: '50%', 'stop-color': main, 'stop-opacity': 0.94 });
  add(fanGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0.95 });

  // 狐尾金粉光弧渐变
  const tailGrad = add(defs, 'linearGradient', { id: `${prefix}-tail`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(tailGrad, 'stop', { offset: '0%', 'stop-color': '#FFE6A0', 'stop-opacity': 0.98 });
  add(tailGrad, 'stop', { offset: '50%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(tailGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const waterY = 128;

  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 海面地平线与蜃楼倒影波纹
  const horizonGlow = halo(root, 620, 72, 0);
  put(horizonGlow, `translate(0 ${waterY})`);
  const mirageRipples = Array.from({ length: 6 }, (_, i) =>
    add(root, 'ellipse', {
      cx: 0, cy: waterY + i * 24, rx: 140 + i * 85, ry: 8 + i * 5,
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 2.0 - i * 0.2,
      'stroke-dasharray': i % 2 === 0 ? '48 16' : 'none',
      opacity: 0
    })
  );

  // Beat 2-4: 狐尾金粉光弧（四条交叉旋舞）
  const tailsGroup = group(root);
  const tailPaths = [
    'M-440 160 C-360 -20 -160 -220 40 -140 C190 -80 280 20 410 -120',
    'M440 160 C360 -20 160 -220 -40 -140 C-190 -80 -280 20 -410 -120',
    'M-500 30 C-310 190 -100 -180 120 -60 C270 25 360 130 500 -20',
    'M500 30 C310 190 100 -180 -120 -60 C-270 25 -360 130 -500 -20'
  ].map((d, i) => ({
    glow: path(tailsGroup, d, {
      stroke: i < 2 ? `url(#${prefix}-tail)` : sub, 'stroke-width': 22 - i * 3,
      'stroke-linecap': 'round', opacity: 0.44
    }),
    core: path(tailsGroup, d, {
      stroke: i < 2 ? '#FFF3D0' : '#FFFFFF', 'stroke-width': 4.2,
      'stroke-linecap': 'round', opacity: 0.92
    })
  }));

  // Beat 2: 精美日式折扇 (Sensu)
  const fanGroup = group(root);
  const blades = 9;
  const fanBlades = Array.from({ length: blades }, (_, i) => {
    const bgItem = group(fanGroup);
    const span = (132 * Math.PI) / 180 / blades;
    const a0 = -Math.PI / 2 - span / 2;
    const a1 = -Math.PI / 2 + span / 2;
    path(bgItem, fanBladePath(58, 224, a0, a1), {
      fill: `url(#${prefix}-fan)`, stroke: '#FFF7DF', 'stroke-width': 1.2, opacity: 0.92
    });
    // 金色扇骨
    add(bgItem, 'line', { x1: 0, y1: 0, x2: Math.cos(a0) * 224, y2: Math.sin(a0) * 224, stroke: '#FFE6A0', 'stroke-width': 2.0 });
    return { g: bgItem, idx: i };
  });
  add(fanGroup, 'circle', { r: 10, fill: '#FFE299', stroke: '#FFFFFF', 'stroke-width': 1.5 });
  // 扇面装饰海浪弧
  const fanDecor = path(fanGroup, 'M-112 -128 Q-56 -170 0 -132 T112 -128', {
    stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.85
  });

  // Beat 3: 回眸星芒
  const winkStar = glint(root, 0, -96, 155, '#FFFFFF');
  const haloRing = add(root, 'circle', { r: 170, stroke: sub, 'stroke-width': 2.2, 'stroke-dasharray': '16 12', opacity: 0 });

  // Beat 4: 柔光涟漪冲击波
  const shockRings = [0, 1, 2, 3].map((i) =>
    add(root, 'ellipse', {
      cx: 0, cy: 0, rx: 10, ry: 10,
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? main : sub,
      'stroke-width': 4.8 - i * 0.9, opacity: 0
    })
  );

  // 折扇虹彩射线
  const rayGroup = group(root);
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * tau;
    return add(rayGroup, 'line', {
      x1: Math.cos(a) * 65, y1: Math.sin(a) * 65,
      x2: Math.cos(a) * 520, y2: Math.sin(a) * 520,
      stroke: i % 2 === 0 ? main : sub, 'stroke-width': i % 3 === 0 ? 4.2 : 2.2,
      opacity: 0.68
    });
  });

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFEBF7', opacity: 0 });

  // 预烘焙浮世彩泡
  const bubbles = Array.from({ length: 42 }, () => ({
    a: rand() * tau,
    dist: 120 + rand() * 440,
    x0: (rand() - 0.5) * 900,
    y0: waterY + rand() * 90,
    r: 8 + rand() * 24,
    spd: 0.4 + rand() * 0.9,
    hue: rand() > 0.5 ? main : rand() > 0.35 ? sub : '#FFE6A8'
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));
    horizonGlow.setAttribute('opacity', (env * (0.48 + 0.35 * pulse(t, 0.52, 0.58, 0.72, 0.86))).toFixed(2));

    // 海面蜃楼波纹
    mirageRipples.forEach((el, i) => {
      const wave = 1 + 0.08 * Math.sin(t * 9 + i * 1.1);
      const rOp = env * (0.35 + 0.42 * (1 - i / 7));
      el.setAttribute('rx', ((120 + i * 82) * wave + ramp(0.55, 0.82, t) * 180).toFixed(1));
      el.setAttribute('opacity', rOp.toFixed(3));
    });

    // Beat 2-4: 狐尾金粉光弧交错旋舞
    const tailOp = pulse(t, 0.14, 0.28, 0.74, 0.88);
    if (tailOp > 0.01) {
      tailsGroup.setAttribute('opacity', tailOp.toFixed(3));
      tailPaths.forEach((tp, i) => {
        const draw = easeOutCubic(clamp((t - 0.14 - i * 0.04) / 0.24));
        const shift = 1350 * (1 - draw);
        tp.glow.setAttribute('stroke-dasharray', '1350');
        tp.glow.setAttribute('stroke-dashoffset', shift.toFixed(1));
        tp.core.setAttribute('stroke-dasharray', '1350');
        tp.core.setAttribute('stroke-dashoffset', shift.toFixed(1));
      });
    } else {
      tailsGroup.setAttribute('opacity', 0);
    }

    // 折扇展开 → 俏皮微倾 → 挥击扩散
    const fanOp = pulse(t, 0.12, 0.24, 0.72, 0.86);
    const fanSpread = easeOutBack(clamp((t - 0.16) / 0.22));
    const fanTilt = t < 0.48 ? lerp(-16, 4, ramp(0.18, 0.46, t)) : lerp(4, -22, ramp(0.52, 0.64, t));
    const fanSc = lerp(0.75, 1.02, ramp(0.16, 0.36, t)) * lerp(1, 1.24, ramp(0.55, 0.72, t));
    put(fanGroup, `translate(0 78) rotate(${fanTilt.toFixed(1)}) scale(${fanSc.toFixed(3)})`, fanOp.toFixed(3));
    fanBlades.forEach(({ g, idx }) => {
      const targetDeg = (idx - (blades - 1) / 2) * 14.2;
      g.setAttribute('transform', `rotate(${(targetDeg * fanSpread).toFixed(2)})`);
    });
    fanDecor.setAttribute('opacity', (ramp(0.28, 0.40, t) * fanOp).toFixed(2));

    // Beat 3: 回眸星芒凝视
    const winkOp = pulse(t, 0.44, 0.51, 0.58, 0.68);
    put(winkStar, `translate(0 -96) rotate(${(t * 28).toFixed(1)}) scale(${(155 * lerp(0.3, 1.25, winkOp)).toFixed(1)})`, winkOp.toFixed(3));

    const hrOp = pulse(t, 0.26, 0.44, 0.56, 0.66);
    put(haloRing, `rotate(${(-t * 42).toFixed(1)}) scale(${lerp(0.8, 1.15, ramp(0.26, 0.54, t)).toFixed(3)})`, (hrOp * 0.72).toFixed(3));

    // Beat 4: 涟漪冲击波与虹彩光束
    shockRings.forEach((el, i) => {
      const q = (t - 0.548 - i * 0.044) / 0.29;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (36 + 610 * ez).toFixed(1));
      el.setAttribute('ry', (24 + 340 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.2 * 0.9).toFixed(3));
    });

    const rayOp = pulse(t, 0.548, 0.585, 0.68, 0.80);
    if (rayOp > 0.01) {
      put(rayGroup, `rotate(${(t * 32).toFixed(1)}) scale(${lerp(0.4, 1.25, rayOp).toFixed(2)})`, (rayOp * 0.72).toFixed(3));
      light(back, 0, 0, 380 * rayOp, 260 * rayOp, rayOp * 0.58, false);
      light(front, 0, -20, 220 * rayOp, 180 * rayOp, rayOp * 0.84, true);
    } else {
      rayGroup.setAttribute('opacity', 0);
    }

    flash.setAttribute('opacity', t >= 0.55 && t < 0.582 ? (0.48 * (1 - (t - 0.55) / 0.032)).toFixed(2) : 0);

    // Canvas 2D: 浮世彩泡（海雾升起 → 爆发散开）
    front.save();
    front.globalCompositeOperation = 'source-over';
    bubbles.forEach((b) => {
      let px, py, rad, op;
      if (t < 0.55) {
        op = pulse(t, 0.06, 0.24, 0.52, 0.56) * 0.75;
        px = b.x0 + Math.sin(t * 6 + b.a) * 28;
        py = b.y0 - ((t * b.spd * 340) % 340);
        rad = b.r * (0.75 + 0.25 * Math.sin(t * 8 + b.a));
      } else {
        const q = clamp((t - 0.55) / 0.42);
        op = (1 - q) ** 1.1 * 0.85;
        const dist = easeOutCubic(q) * b.dist;
        px = Math.cos(b.a) * dist * 1.15;
        py = Math.sin(b.a) * dist * 0.78 - q * 45;
        rad = b.r * lerp(0.85, 1.35, q);
      }
      if (op <= 0.02) return;
      front.globalAlpha = op;
      front.strokeStyle = b.hue;
      front.lineWidth = 2.0;
      front.beginPath();
      front.arc(px, py, rad, 0, tau);
      front.stroke();
      front.fillStyle = '#FFFFFF';
      front.globalAlpha = op * 0.65;
      front.beginPath();
      front.arc(px - rad * 0.32, py - rad * 0.32, Math.max(1.5, rad * 0.22), 0, tau);
      front.fill();
    });
    front.restore();

    // 柔和海雾辉光粒子
    const mist = pulse(t, 0.04, 0.20, 0.86, 1);
    for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
      const p = pool[i];
      if (t >= 0.55 && t < 0.84) {
        const q = clamp((t - 0.55) / 0.29);
        const r = 30 + easeOutCubic(q) * (180 + p.v * 440);
        spark(p.c * r * 1.2, p.s * r * 0.8, p.c * 20, p.s * 14, 0.9 + p.z * 1.9, (1 - q) * 0.72, i % 2 === 0);
      } else {
        const x = (p.u - 0.5) * 1160;
        const y = 120 - ((t * 0.9 + p.v) % 1) * 380;
        light(front, x, y, 4 + p.w * 11, 4 + p.w * 11, mist * 0.34, i % 2 === 0);
      }
    }
  });
}
