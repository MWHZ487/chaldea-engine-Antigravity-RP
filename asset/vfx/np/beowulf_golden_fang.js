import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 147 · 鲁格·贝奥武夫 · 黄金人狼（Lugh Beowulf / 幻想种）
// 5.2s 四幕演出：漆黑兽影中亮起猩金兽瞳 → 狂暴黄金三爪撕裂斜穿全屏 → 熔金冲击波与飞溅金火星 → 余烬。
const defaults = { id: 'beowulf_golden_fang', mainColor: '#FFB82E', subColor: '#FFF2B8', durationMs: 5200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBeowulf);
}

function drawBeowulf(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-beo-bg-g`, r: '72%' });
  for (const [o, c, a] of [[0, '#2C1B06', 0.12], [0.65, '#120A04', 0.42], [1, '#040202', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const clawGrad = add(defs, 'linearGradient', { id: `${prefix}-beo-claw-g`, x1: '0', y1: '0', x2: '1', y2: '0' });
  for (const [o, c, a] of [[0, main, 0], [0.25, main, 0.95], [0.6, sub, 1], [0.85, '#FFFFFF', 1], [1, main, 0]]) {
    add(clawGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-beo-bg-g)` });

  // 兽影双瞳（冷冽威慑）
  const eyes = group(root, 'translate(0 -95)');
  const eyeL = path(eyes, 'M-92 0 Q-58 -24 -26 2 Q-56 14 -92 0Z', { fill: '#FFE26A' });
  const eyeR = path(eyes, 'M92 0 Q58 -24 26 2 Q56 14 92 0Z', { fill: '#FFE26A' });
  const eyeHL = halo(eyes, 85, 32, 0.65);

  // 三重撕裂黄金巨爪（右上→左下，再左下→右上，最后双爪正交撕碎）
  const slashes = [
    { rot: -26, offsets: [-75, 0, 75], start: 0.34, end: 0.56 },
    { rot: 22,  offsets: [-65, 0, 65], start: 0.48, end: 0.70 },
    { rot: -4,  offsets: [-92, -30, 30, 92], start: 0.62, end: 0.88 }
  ].map((spec) => {
    const g = group(root, `rotate(${spec.rot})`);
    const items = spec.offsets.map((oy) => ({
      body: path(g, `M-620 ${oy} Q0 ${oy - 26} 620 ${oy + 4} Q0 ${oy + 28} -620 ${oy}Z`, { fill: `url(#${prefix}-beo-claw-g)`, opacity: 0 }),
      core: path(g, `M-520 ${oy} Q0 ${oy - 8} 520 ${oy + 2} Q0 ${oy + 9} -520 ${oy}Z`, { fill: '#FFFFFF', opacity: 0 })
    }));
    return { g, items, ...spec };
  });

  const centerBlast = halo(root, 320, 260, 0);
  const centerStar = glint(root, 0, 0, 220, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF2B8', opacity: 0 });

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    let amp = 0;
    for (const s of slashes) {
      if (t >= s.start && t < s.start + 0.14) amp = Math.max(amp, 12 * (1 - (t - s.start) / 0.14));
    }
    const sx = amp ? Math.sin(t * 260) * amp : 0;
    const sy = amp ? Math.cos(t * 215) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    bg.setAttribute('opacity', pulse(t, 0, 0.12, 0.86, 1));
    const eyeOp = pulse(t, 0.06, 0.18, 0.34, 0.48);
    put(eyes, `scale(${lerp(0.8, 1.15, ramp(0.06, 0.38, t))})`, eyeOp);
    eyeHL.setAttribute('opacity', eyeOp * 0.75);
    eyeL.setAttribute('opacity', eyeOp);
    eyeR.setAttribute('opacity', eyeOp);

    slashes.forEach((s) => {
      const q = (t - s.start) / (s.end - s.start);
      const op = q > 0 && q < 1 ? Math.sin(q * Math.PI) ** 0.55 : 0;
      const sxScale = q > 0 && q < 1 ? lerp(0.15, 1.08, Math.min(1, q * 3.5)) : 0;
      const syScale = q > 0 && q < 1 ? lerp(1.3, 0.18, Math.max(0, (q - 0.3) / 0.7)) : 0;
      s.items.forEach((it) => {
        it.body.setAttribute('opacity', op * 0.96);
        it.body.setAttribute('transform', `scale(${sxScale} ${syScale})`);
        it.core.setAttribute('opacity', op);
        it.core.setAttribute('transform', `scale(${sxScale} ${syScale * 0.75})`);
      });
    });

    const bOp = pulse(t, 0.62, 0.66, 0.70, 0.86);
    centerBlast.setAttribute('opacity', bOp * 0.78);
    put(centerStar, `scale(${lerp(0.2, 1.35, bOp)})`, bOp);
    flash.setAttribute('opacity', (t >= 0.62 && t < 0.642) ? 0.55 : 0);

    // 黄金兽火火星
    if (t >= 0.34 && t < 0.98) {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const q = (t - 0.34) / 0.64;
        const r = (40 + p.u * 560) * q ** 0.8;
        const x = p.c * r;
        const y = p.s * r * 0.78;
        spark(x, y, -p.c * 42 * (1 - q), -p.s * 30 * (1 - q), 1.4 + p.w * 2.8, (1 - q) * 0.85, i % 3 !== 0);
      }
    }
  });
  return pass;
}
