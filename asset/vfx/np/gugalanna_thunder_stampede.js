import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 菲莉亚（神灵伊斯塔） · 天之公牛·古伽兰那（Gugalanna）
// 6.8s 五幕编排：
// 1. 0.00–0.20 青金石雷云自高空低垂聚拢，苏美尔金纹天环旋开
// 2. 0.20–0.44 遮天蔽日的黄金巨牛双角与星辉兽首轮廓从云隙俯瞰而下，青蓝神雷在角尖汇聚
// 3. 0.44–0.52 短促凝滞，两道青金石天目骤然睁开
// 4. 0.52–0.80 锁步震屏，巨蹄重踏轰落大地，多道苍蓝黄金叉状天雷劈裂全景与横扫黄金沙尘冲击波
// 5. 0.80–1.00 雷云缓缓退散，残留青金电屑与金星余辉
const defaults = { id: 'gugalanna_thunder_stampede', mainColor: '#FFB82E', subColor: '#4FCEFF', durationMs: 6800 };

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
  return playTemplate(container, opts, defaults, drawGugalanna);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.42 && t < 0.52) amp = 3.0 * ramp(0.42, 0.52, t);
  if (t >= 0.52 && t < 0.80) amp = 16.5 * (1 - (t - 0.52) / 0.28) ** 1.25;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.62 + Math.sin(t * 392 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 214 + 0.7) * 0.56 + Math.sin(t * 342 + 2.0) * 0.44) * amp
  };
}

function makeBoltPath(x1, y1, x2, y2, seed, segs = 11) {
  const rand = randomSource(seed);
  let d = `M${x1.toFixed(1)} ${y1.toFixed(1)}`;
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const x = lerp(x1, x2, f) + (rand() - 0.5) * 68;
    const y = lerp(y1, y2, f) + (rand() - 0.5) * 20;
    d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + ` L${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function drawGugalanna(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '28%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#183C78', 'stop-opacity': 0.76 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#0C1732', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#03060E', 'stop-opacity': 0.96 });

  const hornGrad = add(defs, 'linearGradient', { id: `${prefix}-horn`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(hornGrad, 'stop', { offset: '0%', 'stop-color': '#FFF3BE' });
  add(hornGrad, 'stop', { offset: '45%', 'stop-color': main });
  add(hornGrad, 'stop', { offset: '100%', 'stop-color': '#7A4206' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 苏美尔青金石天环
  const skyRing = group(root, 'translate(0 -90)');
  ring(skyRing, 285, main, 2.4, '46 14 10 14');
  ring(skyRing, 232, sub, 2.0, '18 10');
  ring(skyRing, 174, '#FFF2C0', 1.2, '6 10');

  // 巨型天之公牛双角与星辉兽首剪影
  const bull = group(root);
  // 左/右巨型弯角
  path(bull, 'M-90 -70 Q-260 -80 -340 -265 Q-220 -170 -65 -140 Z', {
    fill: `url(#${prefix}-horn)`, stroke: '#FFFFFF', 'stroke-width': 1.8
  });
  path(bull, 'M90 -70 Q260 -80 340 -265 Q220 -170 65 -140 Z', {
    fill: `url(#${prefix}-horn)`, stroke: '#FFFFFF', 'stroke-width': 1.8
  });
  // 牛首装甲剪影
  path(bull, 'M-112 -140 L0 -180 L112 -140 L128 -30 L68 78 L0 108 L-68 78 L-128 -30 Z', {
    fill: '#0A1A36', stroke: main, 'stroke-width': 2.6
  });
  // 眉心青金石神印
  path(bull, 'M0 -132 L26 -92 L0 -52 L-26 -92 Z', { fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  // 青蓝神眼
  const eyeL = add(bull, 'ellipse', { cx: -52, cy: -42, rx: 22, ry: 8, fill: sub, opacity: 0 });
  const eyeR = add(bull, 'ellipse', { cx: 52, cy: -42, rx: 22, ry: 8, fill: sub, opacity: 0 });
  const eyeGlintL = glint(bull, -52, -42, 42, '#FFFFFF');
  const eyeGlintR = glint(bull, 52, -42, 42, '#FFFFFF');
  eyeGlintL.setAttribute('opacity', 0);
  eyeGlintR.setAttribute('opacity', 0);

  // 巨蹄践踏冲击波与天雷群
  const groundY = 230;
  const hoof = group(root);
  path(hoof, 'M-110 -240 H110 L145 -20 H-145 Z', { fill: '#122444', stroke: main, 'stroke-width': 3 });
  path(hoof, 'M-145 -20 H145 L168 38 H-168 Z', { fill: `url(#${prefix}-horn)`, stroke: '#FFFFFF', 'stroke-width': 2 });
  hoof.setAttribute('opacity', 0);

  const bolts = Array.from({ length: 10 }, (_, i) => {
    const bx = -460 + i * 102;
    const outer = path(root, makeBoltPath(bx, -380, bx + (i % 2 ? 42 : -42), groundY + 20, (opts.seed ?? 77) + i * 31), {
      fill: 'none', stroke: i % 2 === 0 ? sub : main, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0
    });
    const inner = path(root, outer.getAttribute('d'), {
      fill: 'none', stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0
    });
    return { outer, inner, delay: 0.50 + (i % 5) * 0.032 };
  });

  const shockRings = Array.from({ length: 5 }, (_, i) => add(root, 'ellipse', {
    cx: 0, cy: groundY, rx: 40, ry: 12,
    stroke: i % 2 === 0 ? main : sub, 'stroke-width': 4.4 - i * 0.6, opacity: 0
  }));
  const impactHalo = halo(root, 580, 120, 0);
  put(impactHalo, `translate(0 ${groundY})`);
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E8F7FF', opacity: 0 });

  return luminousPass(fx, ({ back, front, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.86, 1.0);
    bg.setAttribute('opacity', env);
    put(skyRing, `translate(0 -90) rotate(${t * 24}) scale(${lerp(0.65, 1.15, easeOutCubic(t / 0.25))})`, env * 0.85);

    // 天之公牛首部降临 -> 眼神点亮
    const bEnter = easeOutCubic(clamp((t - 0.12) / 0.24));
    const bOp = pulse(t, 0.10, 0.24, 0.72, 0.88);
    put(bull, `translate(0 ${lerp(-180, -45, bEnter)}) scale(${lerp(0.76, 1.04, bEnter)})`, bOp);
    const eOp = pulse(t, 0.36, 0.44, 0.64, 0.80);
    eyeL.setAttribute('opacity', eOp);
    eyeR.setAttribute('opacity', eOp);
    eyeGlintL.setAttribute('opacity', eOp);
    eyeGlintR.setAttribute('opacity', eOp);

    // 巨蹄坠击
    const slam = easeInCubic(clamp((t - 0.46) / 0.08));
    const hOp = pulse(t, 0.44, 0.48, 0.72, 0.84);
    put(hoof, `translate(0 ${lerp(-420, groundY - 38, slam)})`, hOp);

    // 十道青金神雷劈落
    bolts.forEach((b) => {
      const bp = pulse(t, b.delay, b.delay + 0.025, b.delay + 0.09, b.delay + 0.26);
      b.outer.setAttribute('opacity', bp * 0.85);
      b.inner.setAttribute('opacity', bp * 0.98);
    });

    // 五重地面冲击波环
    shockRings.forEach((el, i) => {
      const q = clamp((t - (0.52 + i * 0.036)) / 0.30);
      if (q <= 0 || q >= 1) { el.setAttribute('opacity', 0); return; }
      el.setAttribute('rx', (80 + easeOutCubic(q) * 620).toFixed(1));
      el.setAttribute('ry', (20 + easeOutCubic(q) * 110).toFixed(1));
      el.setAttribute('opacity', (1 - q) * 0.92);
    });

    const hit = pulse(t, 0.52, 0.57, 0.70, 0.86);
    impactHalo.setAttribute('opacity', hit * 0.92);
    flash.setAttribute('opacity', (t >= 0.52 && t < 0.55) ? 0.42 : 0);

    // Canvas 雷屑与飞尘
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * tau;
      const q = (t * 2.4 + (i % 7) * 0.14) % 1;
      const r = q * 540 * hit;
      if (hit > 0.05) {
        spark(Math.cos(a) * r, groundY - Math.abs(Math.sin(a)) * r * 0.48, Math.cos(a) * 44, -Math.abs(Math.sin(a)) * 28, 2.2, hit * (1 - q), i % 2 === 0);
      } else {
        light(back, ((i * 113) % 1280) - 640, -180 + Math.sin(t * 6 + i) * 140, 6, 6, env * 0.25, i % 2 === 0);
      }
    }
  });
}
