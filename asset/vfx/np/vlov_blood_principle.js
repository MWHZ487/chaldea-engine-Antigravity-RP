import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 133 · 弗洛夫·阿克汉格尔 · 原理血戒·极寒与狱炎（Idea Blood）
// 5.6s 四幕演出（严格对标 R1 133）：近处赤红狱炎热浪抬升 → 同一轮廓由外向内骤然冻结为绝对零度冰蓝结晶 → 极寒冰枪爆射与冻裂碎霜。
const defaults = { id: 'vlov_blood_principle', mainColor: '#48D4FF', subColor: '#FF4E3A', durationMs: 5600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawVlov);
}

function drawVlov(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgFire = add(defs, 'radialGradient', { id: `${prefix}-vlov-fire-g`, cx: '50%', cy: '72%', r: '72%' });
  for (const [o, c, a] of [[0, '#6E140B', 0.12], [0.55, '#2A0708', 0.42], [1, '#080205', 0.78]]) {
    add(bgFire, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const bgIce = add(defs, 'radialGradient', { id: `${prefix}-vlov-ice-g`, cx: '50%', cy: '48%', r: '74%' });
  for (const [o, c, a] of [[0, '#103D6A', 0.12], [0.55, '#071B36', 0.42], [1, '#020714', 0.78]]) {
    add(bgIce, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const fireBg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-vlov-fire-g)` });
  const iceBg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-vlov-ice-g)` });

  // 狱炎热浪（前半幕）
  const flames = Array.from({ length: 12 }, (_, i) => {
    const x = -540 + i * 98;
    const h = 140 + (i % 3) * 85;
    return path(root, `M${x - 62} 360 Q${x - 24} ${360 - h * 0.65} ${x} ${360 - h} Q${x + 28} ${360 - h * 0.5} ${x + 62} 360Z`, {
      fill: i % 2 === 0 ? sub : '#FF8A32', opacity: 0
    });
  });

  // 原理血戒双环（火焰纹转向绝对零度冰晶阵）
  const crown = group(root, 'translate(0 -12)');
  const fireRing = ring(crown, 235, sub, 3.2, '38 14');
  const iceRing = ring(crown, 235, main, 3.2, '18 10');

  // 由外向内凝结的 14 道极寒冰棱
  const spikes = Array.from({ length: 14 }, (_, i) => {
    const ang = (i / 14) * 360;
    const len = 185 + (i % 3) * 65;
    const g = group(root, `rotate(${ang})`);
    const shard = path(g, `M-14 -390 L0 ${-390 + len} L14 -390Z`, {
      fill: '#C4F2FF', stroke: main, 'stroke-width': 2, opacity: 0
    });
    return { g, shard, ang, i };
  });

  // 中心冻结冰枪与霜爆星芒
  const lance = group(root);
  path(lance, 'M-24 -320 L0 -42 L24 -320 L0 -260Z M-12 290 L0 -32 L12 290Z', { fill: '#E8FCFF', stroke: main, 'stroke-width': 2.5 });
  const freezeStar = glint(root, 0, -10, 220, '#FFFFFF');
  const freezeHalo = halo(root, 290, 260, 0);
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E0F9FF', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const amp = (t >= 0.56 && t < 0.76) ? 12 * (1 - (t - 0.56) / 0.2) ** 1.5 : 0;
    const sx = amp ? Math.sin(t * 245) * amp : 0;
    const sy = amp ? Math.cos(t * 205) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const fOp = pulse(t, 0, 0.14, 0.36, 0.52);
    const iOp = pulse(t, 0.34, 0.52, 0.86, 1);
    fireBg.setAttribute('opacity', fOp);
    iceBg.setAttribute('opacity', iOp);

    flames.forEach((f, i) => {
      const wave = 0.85 + 0.25 * Math.sin(t * 16 + i * 1.3);
      f.setAttribute('opacity', fOp * 0.52);
      f.setAttribute('transform', `scale(1 ${wave})`);
    });

    put(crown, `rotate(${t * 58}) scale(${lerp(1.15, 0.92, ramp(0.32, 0.62, t))})`, pulse(t, 0.04, 0.18, 0.82, 0.96));
    fireRing.setAttribute('opacity', fOp * 0.92);
    iceRing.setAttribute('opacity', iOp * 0.92);

    // 冰棱由外向内凝结锁死中央
    const freezeIn = ramp(0.32, 0.56, t);
    spikes.forEach((sp) => {
      const op = pulse(t, 0.30 + (sp.i % 4) * 0.03, 0.42 + (sp.i % 4) * 0.03, 0.78, 0.94);
      sp.shard.setAttribute('opacity', op * 0.95);
      sp.shard.setAttribute('transform', `translate(0 ${lerp(-80, 155, freezeIn)})`);
    });

    const lOp = pulse(t, 0.54, 0.58, 0.72, 0.88);
    put(lance, `scale(${lerp(0.5, 1.08, lOp)})`, lOp * 0.92);
    put(freezeStar, `scale(${lerp(0.2, 1.45, pulse(t, 0.56, 0.59, 0.64, 0.78))}) rotate(22)`, pulse(t, 0.56, 0.59, 0.64, 0.80));
    freezeHalo.setAttribute('opacity', pulse(t, 0.56, 0.60, 0.72, 0.90) * 0.78);
    flash.setAttribute('opacity', (t >= 0.56 && t < 0.585) ? 0.62 : 0);

    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (t < 0.42) {
        const y = 320 - ((t * 210 + p.u * 620) % 620);
        const x = (p.v - 0.5) * 1160 + Math.sin(t * 7 + p.a) * 28;
        light(back, x, y, 5 + p.w * 11, 8 + p.w * 14, fOp * 0.45, true);
      } else {
        const q = (t - 0.42) / 0.58;
        const r = (25 + p.u * 540) * (t >= 0.56 ? (q ** 0.7) : (1 - q * 0.4));
        spark(p.c * r * 1.15, p.s * r * 0.82, -p.c * 24, -p.s * 18, 1.3 + p.w * 2.3, (1 - q * 0.8) * 0.85, i % 4 === 0);
      }
    }
  });
  return pass;
}
