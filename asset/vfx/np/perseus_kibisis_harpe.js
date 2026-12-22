import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 珀耳修斯 · 青铜镜之盾·飞马奇袭（Kibisis & Harpe）
// 5.6s 五拍编排：青铜镜盾亮起冷冽折射波纹 → 偏折敌方暗光与羽靴飞掠 → 弯刃高空凝闪 → 高速斜弧流星残影连斩 → 银白羽痕缓散
const defaults = {
  id: 'perseus_kibisis_harpe',
  mainColor: '#72D6FF',
  subColor: '#FFE09A',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawPerseus);
}

function shake(t) {
  let amp = 0;
  const hitTimes = [0.28, 0.52, 0.575, 0.63, 0.685, 0.74];
  for (const ht of hitTimes) {
    if (t >= ht && t < ht + 0.08) {
      amp = Math.max(amp, (ht === 0.74 ? 14 : 8.5) * (1 - (t - ht) / 0.08) ** 1.4);
    }
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 290) * 0.6 + Math.cos(t * 420 + 0.4) * 0.4) * amp,
    sy: (Math.cos(t * 320 + 0.8) * 0.6 + Math.sin(t * 465 + 1.2) * 0.4) * amp
  };
}

function drawPerseus(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 7042) ^ 0xA9E1);

  const darkRay = '#8E38FF';

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '35%', cy: '45%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#163554', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#091529', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020610', 'stop-opacity': 0.98 });

  // 青铜镜盾镜面金属渐变
  const shieldGrad = add(defs, 'linearGradient', { id: `${prefix}-mirror`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(shieldGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF' });
  add(shieldGrad, 'stop', { offset: '34%', 'stop-color': main });
  add(shieldGrad, 'stop', { offset: '68%', 'stop-color': '#4284B8' });
  add(shieldGrad, 'stop', { offset: '100%', 'stop-color': sub });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 青铜镜之盾 Kibisis（左侧斜置）
  const shieldX = -240;
  const shieldGroup = group(root, `translate(${shieldX} 12)`);
  const shieldHalo = halo(shieldGroup, 195, 220, 0);
  add(shieldGroup, 'ellipse', { rx: 78, ry: 132, fill: `url(#${prefix}-mirror)`, stroke: sub, 'stroke-width': 9 });
  add(shieldGroup, 'ellipse', { rx: 58, ry: 108, stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0.78 });
  // 镜面斜向反光带
  path(shieldGroup, 'M-44 -72 L38 -24 L42 6 L-48 -46 Z', { fill: '#FFFFFF', opacity: 0.62 });
  // 折射波纹椭圆
  const shieldRipples = Array.from({ length: 3 }, () => add(shieldGroup, 'ellipse', {
    rx: 82, ry: 136, stroke: main, 'stroke-width': 3.0, opacity: 0
  }));

  // 袭来的暗光与被镜盾偏折出的星辉射线
  const incomingRay = path(root, `M680 -55 L${shieldX + 68} 10`, { stroke: darkRay, 'stroke-width': 18, 'stroke-linecap': 'round', opacity: 0 });
  const incomingCore = path(root, `M680 -55 L${shieldX + 68} 10`, { stroke: '#F0D0FF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0 });
  const deflectRay = path(root, `M${shieldX + 68} 10 L320 -350`, { stroke: main, 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0 });
  const deflectCore = path(root, `M${shieldX + 68} 10 L320 -350`, { stroke: '#FFFFFF', 'stroke-width': 5.5, 'stroke-linecap': 'round', opacity: 0 });
  const deflectGlint = glint(root, shieldX + 68, 10, 1, '#FFFFFF');
  deflectGlint.setAttribute('opacity', 0);

  // 高速斜弧流星连斩（弯刃哈耳珀 Harpe）
  const slashSpecs = [
    { d: 'M-480 -210 Q40 -40 490 190', start: 0.52, col: main },
    { d: 'M460 -230 Q-10 -20 -460 210', start: 0.575, col: sub },
    { d: 'M-520 120 Q0 -110 530 100', start: 0.63, col: '#FFFFFF' },
    { d: 'M-390 250 Q80 -60 440 -260', start: 0.685, col: main },
    { d: 'M-560 45 Q40 -240 590 -30', start: 0.74, col: sub }
  ];
  const slashes = slashSpecs.map((spec) => {
    const outer = path(root, spec.d, { stroke: spec.col, 'stroke-width': 22, 'stroke-linecap': 'round', fill: 'none', opacity: 0 });
    const core = path(root, spec.d, { stroke: '#FFFFFF', 'stroke-width': 6.5, 'stroke-linecap': 'round', fill: 'none', opacity: 0 });
    return { outer, core, spec };
  });

  // 飞马弯刃剪影（Harpe 突袭核心闪现）
  const harpeGroup = group(root);
  path(harpeGroup, 'M-65 40 Q15 20 55 -38 Q82 -82 32 -118 Q52 -72 18 -36 Q-18 0 -78 18 Z', {
    fill: '#FFFFFF', stroke: sub, 'stroke-width': 2.5
  });
  add(harpeGroup, 'rect', { x: -102, y: 12, width: 42, height: 11, rx: 4, fill: sub, transform: 'rotate(-16 -80 18)' });

  const apexGlint = glint(root, 260, -165, 1, '#FFFFFF');
  apexGlint.setAttribute('opacity', 0);

  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#F0FAFF', opacity: 0 });

  // 确定性飞马羽靴银白光羽（Canvas 2D）
  const feathers = Array.from({ length: 48 }, (_, i) => ({
    x0: -480 + rand() * 960,
    y0: -260 + rand() * 520,
    vx: 140 + rand() * 280,
    vy: (rand() - 0.5) * 160,
    len: 12 + rand() * 22,
    rot: -0.4 + rand() * 0.8,
    gold: i % 3 === 0,
    phase: rand()
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));

    // 青铜镜盾显现并折射波纹
    const shOp = pulse(t, 0.04, 0.18, 0.54, 0.68);
    put(shieldGroup, `translate(${shieldX} 12) scale(${lerp(0.75, 1.0, easeOutCubic(ramp(0.04, 0.24, t))).toFixed(3)})`, shOp.toFixed(3));
    shieldHalo.setAttribute('opacity', (shOp * 0.8).toFixed(2));
    shieldRipples.forEach((el, i) => {
      const q = (t - 0.27 - i * 0.055) / 0.22;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('rx', (82 + q * 165).toFixed(1));
      el.setAttribute('ry', (136 + q * 220).toFixed(1));
      el.setAttribute('opacity', ((1 - q) * 0.88).toFixed(2));
    });

    // 暗光袭来并被偏折
    const inDraw = easeOutCubic(ramp(0.16, 0.28, t));
    const inOp = pulse(t, 0.16, 0.20, 0.34, 0.42);
    incomingRay.setAttribute('opacity', inOp.toFixed(2));
    incomingCore.setAttribute('opacity', inOp.toFixed(2));
    incomingRay.setAttribute('stroke-dasharray', '900');
    incomingRay.setAttribute('stroke-dashoffset', ((1 - inDraw) * 900).toFixed(1));
    incomingCore.setAttribute('stroke-dasharray', '900');
    incomingCore.setAttribute('stroke-dashoffset', ((1 - inDraw) * 900).toFixed(1));

    const defDraw = easeOutCubic(ramp(0.28, 0.38, t));
    const defOp = pulse(t, 0.28, 0.31, 0.44, 0.52);
    deflectRay.setAttribute('opacity', defOp.toFixed(2));
    deflectCore.setAttribute('opacity', defOp.toFixed(2));
    deflectRay.setAttribute('stroke-dasharray', '780');
    deflectRay.setAttribute('stroke-dashoffset', ((1 - defDraw) * 780).toFixed(1));
    deflectCore.setAttribute('stroke-dasharray', '780');
    deflectCore.setAttribute('stroke-dashoffset', ((1 - defDraw) * 780).toFixed(1));
    put(deflectGlint, `translate(${shieldX + 68} 10) scale(${(pulse(t, 0.27, 0.30, 0.38, 0.46) * 145).toFixed(1)})`, pulse(t, 0.27, 0.30, 0.38, 0.48).toFixed(2));

    // Beat 3: 高空弯刃凝闪
    const apexOp = pulse(t, 0.42, 0.47, 0.53, 0.58);
    put(harpeGroup, `translate(260 -165) scale(${lerp(0.75, 1.35, ramp(0.42, 0.50, t)).toFixed(3)})`, apexOp.toFixed(2));
    put(apexGlint, `translate(260 -165) scale(${(apexOp * 115).toFixed(1)})`, apexOp.toFixed(2));

    // Beat 4: 5 道高速斜弧流星残影连斩
    slashes.forEach(({ outer, core, spec }) => {
      const q = (t - spec.start) / 0.22;
      if (q <= 0 || q >= 1) {
        outer.setAttribute('opacity', 0);
        core.setAttribute('opacity', 0);
        return;
      }
      const draw = easeOutCubic(ramp(0, 0.22, q));
      const fade = 1 - ramp(0.45, 1.0, q);
      outer.setAttribute('opacity', (fade * 0.94).toFixed(2));
      core.setAttribute('opacity', (fade * 0.98).toFixed(2));
      outer.setAttribute('stroke-dasharray', '1300');
      outer.setAttribute('stroke-dashoffset', ((1 - draw) * 1300).toFixed(1));
      core.setAttribute('stroke-dasharray', '1300');
      core.setAttribute('stroke-dashoffset', ((1 - draw) * 1300).toFixed(1));
    });

    if (t >= 0.52 && t < 0.84) {
      const bAmt = pulse(t, 0.52, 0.58, 0.76, 0.84);
      light(back, 0, 0, 380 * bAmt, 280 * bAmt, bAmt * 0.36, false);
    }

    flash.setAttribute('opacity', t >= 0.738 && t < 0.772 ? (0.58 * (1 - (t - 0.738) / 0.034)).toFixed(2) : 0);

    // Canvas 2D: 银白光羽掠空
    front.save();
    front.globalCompositeOperation = 'lighter';
    const feathAlpha = pulse(t, 0.26, 0.42, 0.86, 1.0) * 0.72;
    if (feathAlpha > 0.02) {
      feathers.forEach((f) => {
        const q = (t * 1.4 + f.phase) % 1;
        const px = f.x0 + f.vx * q;
        const py = f.y0 + f.vy * q + (t > 0.8 ? (t - 0.8) * 320 : 0);
        front.save();
        front.translate(px, py);
        front.rotate(f.rot);
        front.globalAlpha = feathAlpha * Math.sin(q * Math.PI);
        front.fillStyle = f.gold ? sub : '#FFFFFF';
        front.beginPath();
        front.ellipse(0, 0, f.len, f.len * 0.22, 0, 0, tau);
        front.fill();
        front.restore();
      });
    }
    front.restore();

    // 粒子：偏折火花与斩击流星尾迹
    if (t >= 0.27 && t < 0.46) {
      const df = pulse(t, 0.27, 0.30, 0.38, 0.46);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const r = 18 + (t - 0.27) * 900 * (0.4 + p.u * 0.7);
        spark(shieldX + 68 + p.c * r, 10 + p.s * r, p.c * 24, p.s * 24, 1.0 + p.z * 1.7, df * 0.85, i % 2 === 0);
      }
    } else if (t >= 0.52 && t < 0.86) {
      const sl = pulse(t, 0.52, 0.58, 0.76, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.58); i++) {
        const p = pool[i];
        const x = ((p.u + t * 2.6) % 1) * 1280 - 640;
        const y = (p.v - 0.5) * 480;
        spark(x, y, -46 - p.w * 42, (p.z - 0.5) * 32, 1.0 + p.z * 2.0, sl * 0.82, i % 3 === 0);
      }
    }
  });
}
