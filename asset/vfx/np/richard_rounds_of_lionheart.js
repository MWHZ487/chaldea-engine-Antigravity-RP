import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 理查一世 · 圆桌之影·狮心群星（Rounds of Lionheart）
// 6.2s 五幕编排：
// 1. 0.00–0.18 狮心红金纹章与十字军盾环张开
// 2. 0.18–0.40 七道影之从臣虚影（骑士/魔术师/游侠/吟游诗人）沿赤金光带依次具现
// 3. 0.40–0.48 短暂顿拍蓄力，七柄武器锋刃同时闪亮
// 4. 0.48–0.80 锁步震屏，七骑虚影拖曳赤金流光自左侧齐冲贯穿全屏并引爆十字星轰击
// 5. 0.80–1.00 炽热火星飘散，红十字残光缓缓褪去
const defaults = { id: 'richard_rounds_of_lionheart', mainColor: '#FF9838', subColor: '#FFF0B8', durationMs: 6200 };

const tau = Math.PI * 2;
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
  return playTemplate(container, opts, defaults, drawRounds);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.78) {
    amp = 11.5 * pulse(t, 0.48, 0.53, 0.70, 0.78);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * 0.62 + Math.sin(t * 399 + 1.2) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.6) * 0.56 + Math.sin(t * 333 + 2.0) * 0.44) * amp
  };
}

// 不同职业剪影（骑士/枪兵/魔术师/弓手/诗人/重盾/影刺）
const RETAINER_PATHS = [
  'M-18 44 L-12 6 L-24 -8 L-6 -20 L0 -46 L8 -20 L22 -10 L10 8 L18 44 Z M14 -2 L56 -16 L58 -10 L16 6 Z',
  'M-14 46 L-10 8 L-22 -22 L0 -48 L12 -18 L24 4 L12 46 Z M-40 -26 L56 -26 L44 -34 L56 -26 L44 -18',
  'M-22 44 L-10 -4 L-18 -24 L0 -46 L18 -24 L10 -4 L24 44 Z M20 -36 L34 -18 L18 42',
  'M-16 44 L-12 4 L-20 -18 L0 -44 L16 -14 L12 44 Z M18 -34 Q38 -8 18 20 M16 -6 L58 -6',
  'M-18 44 L-14 2 L-22 -14 L0 -42 L20 -14 L10 4 L20 44 Z M-30 -6 Q-40 -24 -20 -24',
  'M-20 46 L-18 -8 L-26 -24 L0 -48 L24 -20 L18 46 Z M10 -26 L36 -20 L38 24 L10 34 Z',
  'M-16 44 L-8 0 L-26 -14 L0 -46 L14 -16 L24 0 L14 44 Z M12 -18 L54 -40 L48 -32 L18 -10 Z'
];

function drawRounds(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '36%', cy: '52%', r: '82%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3D1908', 'stop-opacity': 0.56 });
  add(bgGrad, 'stop', { offset: '56%', 'stop-color': '#180B09', 'stop-opacity': 0.78 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#060306', 'stop-opacity': 0.94 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 狮心红十字圆桌纹章
  const crest = group(root, 'translate(-310 0)');
  ring(crest, 185, main, 2.2, '42 12 8 12');
  ring(crest, 146, sub, 1.4, '10 10');
  path(crest, 'M-14 -128 H14 V-14 H128 V14 H14 V128 H-14 V14 H-128 V-14 H-14 Z', {
    fill: '#D92626', opacity: 0.34, stroke: sub, 'stroke-width': 1.8
  });

  // 地面金色速度带
  const roadGlow = add(root, 'rect', { x: -700, y: 120, width: 1400, height: 120, fill: main, opacity: 0 });

  // 七位影之从臣虚影
  const lanes = [-170, -112, -56, 0, 56, 112, 168];
  const retainers = RETAINER_PATHS.map((d, i) => {
    const g = group(root);
    const trail = add(g, 'path', { d: 'M-260 -18 L-10 -24 L-10 24 L-260 18 Z', fill: i % 2 === 0 ? main : '#E6382E', opacity: 0.45 });
    const body = path(g, d, { fill: '#120808', stroke: i % 2 === 0 ? sub : main, 'stroke-width': 2.0 });
    const eye = add(g, 'circle', { cx: 4, cy: -28, r: 3.4, fill: sub });
    const bladeFlash = glint(g, 42, -16, 46, '#FFFFFF');
    bladeFlash.setAttribute('opacity', 0);
    g.setAttribute('opacity', 0);
    return { g, trail, body, eye, bladeFlash, laneY: lanes[i], delay: 0.14 + i * 0.032, chargeDelay: 0.46 + i * 0.022 };
  });

  const impactStar = glint(root, 340, 0, 240, '#FFFFFF');
  const impactRing1 = add(root, 'ellipse', { cx: 340, cy: 0, rx: 20, ry: 40, stroke: main, 'stroke-width': 4, opacity: 0 });
  const impactRing2 = add(root, 'ellipse', { cx: 340, cy: 0, rx: 14, ry: 28, stroke: sub, 'stroke-width': 2.4, opacity: 0 });
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF4D8', opacity: 0 });

  const rand = randomSource((opts.seed ?? 101) + 404);
  const embers = Array.from({ length: 42 }, () => ({
    x0: -640 + rand() * 1100,
    y0: (rand() - 0.5) * 440,
    vx: 120 + rand() * 420,
    vy: (rand() - 0.5) * 80 - 20,
    s: 1.8 + rand() * 3.8,
    phase: rand() * tau
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.86, 1.0);
    bg.setAttribute('opacity', env);
    const crestOp = pulse(t, 0.02, 0.14, 0.48, 0.72);
    put(crest, `translate(-310 0) rotate(${t * 28}) scale(${lerp(0.65, 1.08, easeOutCubic(t / 0.25))})`, crestOp);
    roadGlow.setAttribute('opacity', pulse(t, 0.44, 0.54, 0.74, 0.88) * 0.12);

    retainers.forEach((rt, i) => {
      const form = ramp(rt.delay, rt.delay + 0.12, t);
      const chg = easeInCubic(clamp((t - rt.chargeDelay) / 0.22));
      const fade = 1 - ramp(0.76 + i * 0.015, 0.90, t);
      const x = lerp(-430 - (i % 3) * 32, 680 + i * 48, chg);
      const y = rt.laneY + Math.sin(t * 9 + i) * 5 * (1 - chg);
      const sc = lerp(0.72, 1.12, form) * (i === 3 ? 1.24 : 1.0);
      put(rt.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(2)})`, form * fade);
      rt.trail.setAttribute('opacity', ramp(rt.chargeDelay - 0.04, rt.chargeDelay + 0.08, t) * 0.78);
      const gleam = pulse(t, 0.36 + i * 0.014, 0.41 + i * 0.014, 0.45 + i * 0.014, 0.50 + i * 0.014);
      rt.bladeFlash.setAttribute('opacity', gleam);
    });

    // 第四幕齐冲交叉十字星爆发
    const burst = pulse(t, 0.56, 0.62, 0.72, 0.86);
    put(impactStar, `translate(340 0) scale(${lerp(0.3, 1.75, burst)}) rotate(${t * 32})`, burst);
    const rq = clamp((t - 0.56) / 0.26);
    if (rq > 0 && rq < 1) {
      impactRing1.setAttribute('rx', (40 + rq * 220).toFixed(1));
      impactRing1.setAttribute('ry', (70 + rq * 310).toFixed(1));
      impactRing1.setAttribute('opacity', (1 - rq) * 0.85);
      impactRing2.setAttribute('rx', (24 + rq * 160).toFixed(1));
      impactRing2.setAttribute('ry', (48 + rq * 230).toFixed(1));
      impactRing2.setAttribute('opacity', (1 - rq) * 0.72);
    } else {
      impactRing1.setAttribute('opacity', 0);
      impactRing2.setAttribute('opacity', 0);
    }
    flash.setAttribute('opacity', (t >= 0.56 && t < 0.585) ? 0.36 : 0);

    // Canvas 赤金星雨与拖尾速度线
    if (t >= 0.46 && t <= 0.82) {
      const p = pulse(t, 0.46, 0.52, 0.72, 0.82);
      for (let i = 0; i < Math.min(pool.length, 46); i++) {
        const pt = pool[i];
        const x = lerp(-640, 640, (pt.u + t * 2.8) % 1);
        const y = (pt.v - 0.5) * 420;
        spark(x, y, -(42 + pt.w * 74), 0, 1.2 + pt.z * 2.4, p * 0.78, i % 3 !== 0);
      }
    }
    embers.forEach((eb, i) => {
      const a = env * (0.28 + 0.52 * (0.5 + 0.5 * Math.sin(t * 10 + eb.phase)));
      const ex = ((eb.x0 + eb.vx * t + 640) % 1280) - 640;
      const ey = eb.y0 + eb.vy * t;
      light(front, ex, ey, eb.s * 2.4, eb.s * 2.4, a * 0.65, i % 2 === 0);
    });
  });
}
