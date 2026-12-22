import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 138 · 尼禄·卡奥斯 · 兽王之巢（Lair of the Beast King / 666）
// 5.6s 四幕演出（严格对标 R1 138）：漆黑混沌泥海翻涌 → 暗影中次第睁开 22 双猩红琥珀异形兽瞳 → 三景深兽群剪影扑袭撕碎画面 → 退回暗影。
const defaults = { id: 'nero_chaos_beasts', mainColor: '#9B22D6', subColor: '#FF385C', durationMs: 5600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawNero);
}

function drawNero(fx) {
  const { scene, svg, add, group, path, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const seaGrad = add(defs, 'linearGradient', { id: `${prefix}-nero-sea-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#07030A', 0], [0.28, '#0E0414', 0.36], [0.75, '#07020A', 0.56], [1, '#020104', 0.78]]) {
    add(seaGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const mud = add(root, 'rect', { x: -700, y: -220, width: 1400, height: 640, fill: `url(#${prefix}-nero-sea-g)` });

  const rand = randomSource(opts.seed ?? 666);
  // 22 双次第睁开的异形兽瞳
  const eyePairs = Array.from({ length: 22 }, (_, i) => {
    const x = (rand() - 0.5) * 1060;
    const y = -160 + rand() * 340;
    const sc = 0.65 + rand() * 1.15;
    const g = group(root, `translate(${x} ${y}) scale(${sc})`);
    const col = i % 3 === 0 ? '#FFB83C' : sub;
    path(g, 'M-20 0 Q-10 -9 -3 1 Q-10 5 -20 0Z M20 0 Q10 -9 3 1 Q10 5 20 0Z', { fill: col });
    return { g, start: 0.08 + rand() * 0.30 };
  });

  // 三景深兽群扑袭剪影（狼/蛇/巨兽角影）
  const beastPaths = [
    'M-110 80 L-85 10 L-50 30 L-10 -35 L35 -10 L75 -55 L110 80Z',
    'M-95 70 L-60 -20 L-25 -45 L25 -12 L65 -38 L95 70Z',
    'M-130 90 L-75 -30 L-35 5 L5 -65 L55 -20 L105 -45 L130 90Z'
  ];
  const beasts = Array.from({ length: 12 }, (_, i) => {
    const g = group(root);
    path(g, beastPaths[i % beastPaths.length], { fill: '#0A0410', stroke: i % 2 === 0 ? main : sub, 'stroke-width': 2.2 });
    return {
      g,
      x0: -680 + (i % 4) * 420 + (rand() - 0.5) * 120,
      y0: 210 + (i % 3) * 45,
      tx: (rand() - 0.5) * 680,
      ty: -40 + (rand() - 0.5) * 160,
      start: 0.36 + (i % 6) * 0.045,
      sc: 0.8 + (i % 3) * 0.45
    };
  });

  // 终拍混沌爪撕裂闪光
  const clawFlash = path(root, 'M-620 -180 Q0 -40 620 90 M-580 -80 Q0 20 580 180 M-540 10 Q0 95 540 260', {
    stroke: sub, 'stroke-width': 12, opacity: 0, 'stroke-linecap': 'round'
  });

  const pass = luminousPass(fx, ({ back, pool, light }) => (t) => {
    const amp = (t >= 0.44 && t < 0.72) ? 10 * (1 - (t - 0.44) / 0.28) : 0;
    const sx = amp ? Math.sin(t * 230) * amp : 0;
    const sy = amp ? Math.cos(t * 195) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.85, 1);
    mud.setAttribute('opacity', env);

    eyePairs.forEach((ep) => {
      const open = ramp(ep.start, ep.start + 0.08, t);
      const fade = 1 - ramp(0.76, 0.90, t);
      ep.g.setAttribute('opacity', open * fade);
    });

    beasts.forEach((b) => {
      const q = (t - b.start) / 0.34;
      if (q > 0 && q < 1) {
        const px = lerp(b.x0, b.tx, q ** 0.8);
        const py = lerp(b.y0, b.ty, q ** 0.8);
        const sc = b.sc * lerp(0.55, 1.55, q);
        put(b.g, `translate(${px} ${py}) scale(${sc})`, Math.sin(q * Math.PI));
      } else {
        b.g.setAttribute('opacity', 0);
      }
    });

    clawFlash.setAttribute('opacity', pulse(t, 0.54, 0.57, 0.64, 0.78) * 0.9);

    for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
      const p = pool[i];
      const y = 320 - ((t * 110 + p.u * 520) % 520);
      const x = (p.v - 0.5) * 1240 + Math.sin(t * 3 + p.a) * 35;
      light(back, x, y, 7 + p.w * 15, 5 + p.w * 9, env * 0.25, i % 4 === 0);
    }
  });
  return pass;
}
