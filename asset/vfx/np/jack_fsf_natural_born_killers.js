import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 开膛手杰克〔伪狂〕 · 群影众生（Natural Born Killers）
// 5.6s 五幕编排：
// 1. 0.00–0.18 伦敦雾夜沉落，古董银怀表齿轮浮现并开始逆转
// 2. 0.18–0.44 雾气撕裂，16 道不同轮廓的诡异暗影（礼帽绅士/兽影/短刃/绷带）错位合围
// 3. 0.44–0.52 短促凝滞，所有暗影同时亮起猩红眼眸
// 4. 0.52–0.78 锁步震屏，十余道猩红银白弯刃从四面八方高速向中心交叉切割
// 5. 0.78–1.00 幻影散入浓雾，唯留怀表指针静止于零点
const defaults = { id: 'jack_fsf_natural_born_killers', mainColor: '#D83858', subColor: '#A8C4D8', durationMs: 5600 };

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
  return playTemplate(container, opts, defaults, drawNBK);
}

function shake(t) {
  if (t < 0.52 || t > 0.76) return { sx: 0, sy: 0 };
  const amp = 10.5 * pulse(t, 0.52, 0.56, 0.68, 0.76);
  return {
    sx: (Math.sin(t * 288) * 0.6 + Math.sin(t * 432 + 1.3) * 0.4) * amp,
    sy: (Math.cos(t * 246 + 0.4) * 0.58 + Math.sin(t * 365 + 2.0) * 0.42) * amp
  };
}

const SHADOW_SHAPES = [
  'M-12 36 L-10 0 L-16 -12 L-10 -26 L-18 -26 L-12 -40 L12 -40 L18 -26 L10 -26 L16 -12 L10 0 L12 36 Z',
  'M-18 36 L-14 -4 L-26 -24 L-8 -36 L0 -26 L12 -38 L24 -20 L14 4 L18 36 Z',
  'M-10 38 L-6 -14 L0 -46 L8 -14 L12 38 Z',
  'M-16 34 L-22 -2 L-10 -32 L10 -32 L22 -2 L16 34 Z'
];

function drawNBK(fx) {
  const { scene, svg, add, group, path, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '80%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#182433', 'stop-opacity': 0.78 });
  add(bgGrad, 'stop', { offset: '62%', 'stop-color': '#0A1018', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#030508', 'stop-opacity': 0.96 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 中央古董银怀表盘
  const watch = group(root);
  ring(watch, 152, sub, 2.2, '6 10');
  ring(watch, 118, sub, 1.4);
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * tau;
    add(watch, 'line', {
      x1: Math.cos(a) * 104, y1: Math.sin(a) * 104,
      x2: Math.cos(a) * 118, y2: Math.sin(a) * 118,
      stroke: sub, 'stroke-width': h % 3 === 0 ? 3 : 1.4
    });
  }
  const handH = add(watch, 'line', { x1: 0, y1: 0, x2: 0, y2: -62, stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linecap': 'round' });
  const handM = add(watch, 'line', { x1: 0, y1: 0, x2: 0, y2: -94, stroke: main, 'stroke-width': 2.0, 'stroke-linecap': 'round' });

  // 16 道群影众生剪影
  const rand = randomSource((opts.seed ?? 303) + 555);
  const shades = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * tau + (rand() - 0.5) * 0.25;
    const r = 195 + (i % 3) * 85;
    const g = group(root);
    path(g, SHADOW_SHAPES[i % SHADOW_SHAPES.length], { fill: '#05080D', stroke: sub, 'stroke-width': 1.2, opacity: 0.92 });
    const eye1 = add(g, 'circle', { cx: -4, cy: -22, r: 2.6, fill: main, opacity: 0 });
    const eye2 = add(g, 'circle', { cx: 4, cy: -22, r: 2.6, fill: main, opacity: 0 });
    g.setAttribute('opacity', 0);
    return { g, eye1, eye2, a, r, delay: 0.16 + i * 0.015, scale: 0.8 + (i % 3) * 0.22 };
  });

  // 12 道交叉斩击弯刃
  const slashes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 180 + (rand() - 0.5) * 28;
    const g = group(root, `rotate(${a.toFixed(1)})`);
    const outer = path(g, 'M-480 0 Q0 -18 480 0 Q0 18 -480 0 Z', { fill: i % 2 === 0 ? main : sub, opacity: 0 });
    const inner = path(g, 'M-460 0 Q0 -4 460 0 Q0 4 -460 0 Z', { fill: '#FFFFFF', opacity: 0 });
    return { g, outer, inner, delay: 0.50 + i * 0.018 };
  });

  const centerStar = glint(root, 0, 0, 145, '#FFFFFF');
  centerStar.setAttribute('opacity', 0);

  return luminousPass(fx, ({ back, front, light }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.86, 1.0);
    bg.setAttribute('opacity', env);

    // 怀表逆转 -> 零点停顿
    const wOp = pulse(t, 0.02, 0.14, 0.48, 0.62) + pulse(t, 0.78, 0.86, 0.94, 1.0) * 0.65;
    put(watch, `scale(${lerp(0.85, 1.06, easeOutCubic(t / 0.22))})`, wOp);
    const spinBack = t < 0.78 ? -t * 540 : 0;
    put(handM, `rotate(${spinBack.toFixed(1)})`);
    put(handH, `rotate(${(spinBack * 0.18).toFixed(1)})`);

    // 群影显现与红瞳觉醒
    shades.forEach((sh) => {
      const enter = easeOutCubic(clamp((t - sh.delay) / 0.16));
      const rush = easeOutCubic(clamp((t - 0.50) / 0.14));
      const fade = 1 - ramp(0.68, 0.84, t);
      const dist = lerp(sh.r * 1.45, sh.r, enter) * (1 - rush * 0.65);
      const x = Math.cos(sh.a) * dist;
      const y = Math.sin(sh.a) * dist * 0.62;
      put(sh.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sh.scale})`, enter * fade);
      const eyeOp = pulse(t, 0.40, 0.45, 0.62, 0.72);
      sh.eye1.setAttribute('opacity', eyeOp);
      sh.eye2.setAttribute('opacity', eyeOp);
    });

    // 交叉猩红银白刃光齐切
    slashes.forEach((sl) => {
      const sp = pulse(t, sl.delay, sl.delay + 0.02, sl.delay + 0.06, sl.delay + 0.18);
      sl.outer.setAttribute('opacity', sp * 0.78);
      sl.inner.setAttribute('opacity', sp * 0.96);
    });
    put(centerStar, `scale(${lerp(0.3, 1.5, pulse(t, 0.54, 0.60, 0.66, 0.76))}) rotate(${t * 30})`, pulse(t, 0.54, 0.60, 0.68, 0.78));

    // 浓雾微光颗粒
    for (let i = 0; i < 24; i++) {
      const x = ((i * 97 - t * 48) % 1280 + 1280) % 1280 - 640;
      const y = ((i * 53) % 440) - 220;
      light(back, x, y, 28, 10, env * 0.08, i % 3 === 0);
    }
  });
}
