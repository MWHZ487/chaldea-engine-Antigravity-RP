import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 124 · 远野志贵 · 直死之魔眼·死线切断（Mystic Eyes of Death Perception）
// 5.2s 标志性演出（严格对标 R1 124）：
// 1. 0.00–0.24 魔眼睁开：苍蓝虹膜骤然亮起并淡出视野背景，世界沉入冰冷灰蓝褪色域。
// 2. 0.22–0.50 死之线与死之点：数条不相交的猩红/冰紫死线沿空间浮现，唯一一颗暗红脉动「死之点」锁死中央。
// 3. 0.50–0.59 极锐七夜短刀孤光：一道极窄苍白弧刃精准贯过死之点，接 2 帧彻底死寂黑白定格！
// 4. 0.59–1.00 沿线崩解：空间沿死线如碎玻璃般彻底错位裂开并化作青蓝光尘飘散。
const defaults = { id: 'shiki_mystic_eyes_death', mainColor: '#36C8FF', subColor: '#FF2D55', durationMs: 5200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawShiki);
}

function drawShiki(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-shiki-bg-g`, r: '72%' });
  for (const [o, c, a] of [[0, '#10283E', 0.12], [0.65, '#070E1A', 0.42], [1, '#020408', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-shiki-bg-g)` });

  // 苍蓝魔眼虹膜剪影（开场特写）
  const eyeGroup = group(root, 'translate(0 -12)');
  const eyeOuter = path(eyeGroup, 'M-210 0 Q0 -96 210 0 Q0 96 -210 0Z', { fill: '#061224', stroke: main, 'stroke-width': 3.5 });
  const iris = add(eyeGroup, 'circle', { r: 62, fill: '#0B5E94', stroke: '#B6F5FF', 'stroke-width': 3 });
  ring(eyeGroup, 42, main, 1.5, '8 5');
  add(eyeGroup, 'circle', { r: 18, fill: '#030812' });
  halo(eyeGroup, 120, 120, 0.55);

  // 不相交的死之线（对标 R1 124）
  const lineSpecs = [
    'M-480 -185 Q-220 -95 40 -22 T490 120',
    'M-420 205 Q-140 80 120 -12 T520 -195',
    'M-180 -290 Q-120 -60 -20 95 T110 310',
    'M220 -280 Q150 -40 240 120 T310 310'
  ];
  const deathLines = lineSpecs.map((d, i) => ({
    glow: path(root, d, { stroke: i === 0 ? sub : '#C44CFF', 'stroke-width': i === 0 ? 7 : 3.5, opacity: 0, 'stroke-linecap': 'round' }),
    core: path(root, d, { stroke: '#FFE6EE', 'stroke-width': i === 0 ? 2 : 1.1, opacity: 0, 'stroke-linecap': 'round' })
  }));

  // 唯一脉动「死之点」
  const dot = group(root, 'translate(40 -22)');
  const dotRing = ring(dot, 22, sub, 2.5);
  add(dot, 'circle', { r: 10, fill: sub });
  add(dot, 'circle', { r: 4, fill: '#FFFFFF' });
  const dotHalo = halo(dot, 54, 54, 0.8);

  // 极窄七夜短刀孤光（精准划断主死线）
  const slashPath = path(root, 'M-490 -188 L40 -22 L510 128', {
    stroke: '#FFFFFF', 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0
  });
  const slashSub = path(root, 'M-490 -188 L40 -22 L510 128', {
    stroke: main, 'stroke-width': 24, 'stroke-linecap': 'round', opacity: 0
  });
  const flashBlack = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#04060A', opacity: 0 });
  const flashWhite = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#EAF9FF', opacity: 0 });
  const shatterStar = glint(root, 40, -22, 160, '#FFFFFF');

  const rand = randomSource(opts.seed ?? 124);
  const shards = Array.from({ length: 44 }, () => ({
    x: (rand() - 0.5) * 920, y: (rand() - 0.5) * 440,
    vx: (rand() - 0.5) * 280, vy: (rand() - 0.3) * 260,
    sz: 8 + rand() * 20, rot: rand() * 6
  }));

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const amp = (t >= 0.59 && t < 0.76) ? 10 * (1 - (t - 0.59) / 0.17) : 0;
    const sx = amp ? Math.sin(t * 260) * amp : 0;
    const sy = amp ? Math.cos(t * 220) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    bg.setAttribute('opacity', pulse(t, 0, 0.12, 0.86, 1));

    // 1. 魔眼睁开
    const eOpen = ramp(0.02, 0.14, t);
    const eOp = pulse(t, 0.02, 0.10, 0.22, 0.30);
    put(eyeGroup, `scale(${lerp(0.85, 1.15, eOpen)} ${lerp(0.08, 1.0, eOpen)})`, eOp);
    eyeOuter.setAttribute('opacity', eOp);
    iris.setAttribute('opacity', eOp);

    // 2. 死线浮现与死之点搏动
    deathLines.forEach((dl, i) => {
      const lOp = pulse(t, 0.22 + i * 0.035, 0.34 + i * 0.035, 0.60, 0.76);
      dl.glow.setAttribute('opacity', lOp * (i === 0 ? 0.92 : 0.65));
      dl.core.setAttribute('opacity', lOp * (i === 0 ? 0.95 : 0.6));
    });
    const dBeat = 1 + 0.22 * Math.sin(t * 38);
    const dOp = pulse(t, 0.26, 0.34, 0.56, 0.62);
    put(dot, `translate(40 -22) scale(${dBeat})`, dOp);
    dotRing.setAttribute('r', String(18 + 8 * (Math.sin(t * 38) * 0.5 + 0.5)));
    dotHalo.setAttribute('opacity', dOp * 0.85);

    // 3. 孤光斩断 + 2帧寂静定格
    const slOp = pulse(t, 0.50, 0.53, 0.56, 0.64);
    slashPath.setAttribute('opacity', slOp);
    slashSub.setAttribute('opacity', slOp * 0.62);
    slashPath.setAttribute('stroke-width', String(lerp(14, 1.5, ramp(0.54, 0.64, t))));

    flashBlack.setAttribute('opacity', (t >= 0.555 && t < 0.585) ? 0.94 : 0);
    flashWhite.setAttribute('opacity', (t >= 0.585 && t < 0.608) ? 0.82 : 0);
    const stOp = pulse(t, 0.585, 0.61, 0.66, 0.80);
    put(shatterStar, `scale(${lerp(0.2, 1.35, stOp)}) rotate(16)`, stOp);

    // 4. 玻璃般崩解碎裂
    if (t >= 0.59 && t < 0.98) {
      const q = (t - 0.59) / 0.39;
      shards.forEach((sh) => {
        const px = sh.x + sh.vx * q;
        const py = sh.y + sh.vy * q + q * q * 160;
        const sz = sh.sz * (1 - q * 0.5);
        front.save();
        front.translate(px, py);
        front.rotate(sh.rot + q * 4.5);
        front.globalAlpha = (1 - q) * 0.82;
        front.fillStyle = sh.sz > 18 ? '#FF5E7E' : '#9CEEFF';
        front.beginPath();
        front.moveTo(-sz, -sz * 0.3);
        front.lineTo(sz * 0.8, -sz * 0.7);
        front.lineTo(sz * 0.4, sz * 0.9);
        front.closePath();
        front.fill();
        front.restore();
      });
      for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
        const p = pool[i];
        const r = (40 + p.u * 480) * q ** 0.75;
        spark(40 + p.c * r, -22 + p.s * r * 0.7, -p.c * 28 * (1 - q), -p.s * 22 * (1 - q), 1.2 + p.w * 2.2, (1 - q) * 0.78, i % 4 === 0);
      }
    }
  });
  return pass;
}
