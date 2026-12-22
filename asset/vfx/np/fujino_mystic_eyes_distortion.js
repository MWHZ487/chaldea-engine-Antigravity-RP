import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 浅上藤乃 · 唯识·歪曲之魔眼（Mystic Eyes of Distortion）
// 5.6s 四幕演出：左旋翠绿、右旋猩红双螺旋扭转轴锁死中央 → 空间剧烈拧断坍缩 → 崩裂碎岩飞溅与赤绿灵视涟漪。
const defaults = { id: 'fujino_mystic_eyes_distortion', mainColor: '#FF2A55', subColor: '#2EE59D', durationMs: 5600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawFujino);
}

function drawFujino(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-fuji-bg-g`, r: '72%' });
  for (const [o, c, a] of [[0, '#2B0A18', 0.12], [0.6, '#0E0710', 0.42], [1, '#040206', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-fuji-bg-g)` });

  // 双眼扭转轴（左翠绿，右猩红）
  const leftTwist = group(root, 'translate(-155 0)');
  const rightTwist = group(root, 'translate(155 0)');
  [0, 1, 2, 3].forEach((i) => {
    ring(leftTwist, 68 + i * 34, sub, 3.2 - i * 0.5, '42 14');
    ring(rightTwist, 68 + i * 34, main, 3.2 - i * 0.5, '42 14');
  });
  halo(leftTwist, 110, 110, 0.45);
  halo(rightTwist, 110, 110, 0.45);

  // 螺旋绞断空间带
  const spiralGroup = group(root);
  const spirals = Array.from({ length: 6 }, (_, i) => {
    const col = i % 2 === 0 ? main : sub;
    return path(spiralGroup, 'M-420 0 Q-210 -150 0 0 T420 0', {
      stroke: col, 'stroke-width': 6 - (i % 3), opacity: 0, transform: `rotate(${i * 30})`
    });
  });

  const snapFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFD8E2', opacity: 0 });
  const snapStar = glint(root, 0, 0, 220, '#FFFFFF');

  const rand = randomSource(opts.seed ?? 211);
  const rocks = Array.from({ length: 34 }, () => ({
    a: rand() * Math.PI * 2, sp: 160 + rand() * 380, sz: 8 + rand() * 18, rot: rand() * 6
  }));

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const twistProg = ramp(0.14, 0.56, t);
    const amp = (t >= 0.46 && t < 0.74) ? 16 * (1 - (t - 0.46) / 0.28) ** 1.4 : 0;
    const sx = amp ? Math.sin(t * 275) * amp : 0;
    const sy = amp ? Math.cos(t * 225) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.86, 1);
    bg.setAttribute('opacity', env);

    // 双眼旋向中央合拢绞杀
    const lX = lerp(-240, -18, twistProg);
    const rX = lerp(240, 18, twistProg);
    const eyeOp = pulse(t, 0.04, 0.16, 0.74, 0.90);
    put(leftTwist, `translate(${lX} 0) rotate(${-t * 260}) scale(${lerp(0.8, 1.15, twistProg)})`, eyeOp);
    put(rightTwist, `translate(${rX} 0) rotate(${t * 260}) scale(${lerp(0.8, 1.15, twistProg)})`, eyeOp);

    const spOp = pulse(t, 0.28, 0.46, 0.68, 0.84);
    put(spiralGroup, `rotate(${t * 320}) scale(${lerp(1.25, 0.35, ramp(0.28, 0.60, t))})`, spOp);
    spirals.forEach((s) => s.setAttribute('opacity', spOp * 0.92));

    snapFlash.setAttribute('opacity', (t >= 0.54 && t < 0.564) ? 0.58 : 0);
    put(snapStar, `scale(${lerp(0.2, 1.4, pulse(t, 0.54, 0.57, 0.62, 0.76))})`, pulse(t, 0.54, 0.57, 0.62, 0.78));

    if (t >= 0.54 && t < 0.96) {
      const q = (t - 0.54) / 0.42;
      rocks.forEach((rk) => {
        const d = rk.sp * q ** 0.72;
        const rx = Math.cos(rk.a) * d * 1.25;
        const ry = Math.sin(rk.a) * d * 0.85;
        front.save();
        front.translate(rx, ry);
        front.rotate(rk.rot + q * 6.5);
        front.globalAlpha = (1 - q) * 0.9;
        front.fillStyle = '#18141E';
        front.strokeStyle = (rk.sz > 16) ? main : sub;
        front.lineWidth = 1.6;
        front.beginPath();
        front.moveTo(-rk.sz, -rk.sz * 0.4);
        front.lineTo(rk.sz * 0.8, -rk.sz * 0.7);
        front.lineTo(rk.sz, rk.sz * 0.5);
        front.lineTo(-rk.sz * 0.4, rk.sz * 0.9);
        front.closePath();
        front.fill();
        front.stroke();
        front.restore();
      });
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const p = pool[i];
        const r = (30 + p.u * 480) * q ** 0.72;
        spark(p.c * r, p.s * r * 0.8, -p.c * 30, -p.s * 22, 1.3 + p.w * 2.2, (1 - q) * 0.8, i % 2 === 0);
      }
    }
  });
  return pass;
}
