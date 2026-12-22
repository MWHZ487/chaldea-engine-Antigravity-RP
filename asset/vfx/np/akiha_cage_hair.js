import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 128 · 远野秋叶 · 槛发·红赤朱（Vermilion Akiha / Caged Hair）
// 5.2s 四幕演出（严格对标 R1 128）：
// 1. 0.00–0.22 孤丝横空：一根细长绯红发丝横掠夜空，温度悄然凝结。
// 2. 0.18–0.54 万丝绷紧：16 缕不同曲率的绯红发束自四周掠出，骤然向中央焦点极速绞紧！
// 3. 0.54–0.78 热量逆流与赤焰涡旋：灼热橙金热色沿发丝疯狂逆流返卷，爆发出赤红炎漩与猩红花瓣。
// 4. 0.78–1.00 余烬归寂：发丝松弛消退，留少量上升暖红火星。
const defaults = { id: 'akiha_cage_hair', mainColor: '#FF2A4A', subColor: '#FFC27A', durationMs: 5200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAkiha);
}

function drawAkiha(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-akiha-bg-g`, r: '72%' });
  for (const [o, c, a] of [[0, '#3C0814', 0.12], [0.6, '#140308', 0.42], [1, '#060104', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-akiha-bg-g)` });

  // 16 缕不同曲率的猩红发束（从四周边缘扑向中央焦点）
  const strands = Array.from({ length: 16 }, (_, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const y0 = ((Math.floor(i / 2) - 3.5) * 95);
    const cpX = side * (220 + (i % 3) * 85);
    const cpY = y0 * (i % 3 === 0 ? -0.9 : 1.15);
    const d = `M${side * 680} ${y0} Q${cpX} ${cpY} 0 0`;
    return {
      base: path(root, d, { stroke: main, 'stroke-width': i === 0 ? 4.5 : 2.6 + (i % 3) * 1.1, 'stroke-linecap': 'round', opacity: 0 }),
      heat: path(root, d, { stroke: sub, 'stroke-width': i === 0 ? 2.4 : 1.4, 'stroke-linecap': 'round', 'stroke-dasharray': '140 900', opacity: 0 }),
      i, side, y0
    };
  });

  // 中央掠夺焦点与赤炎旋涡环
  const vortex = group(root);
  ring(vortex, 145, main, 3, '48 16');
  ring(vortex, 96, sub, 2, '20 12');
  const coreHalo = halo(root, 260, 260, 0);
  const coreStar = glint(root, 0, 0, 145, '#FFE8B8');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FF5468', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const amp = (t >= 0.54 && t < 0.72) ? 9 * (1 - (t - 0.54) / 0.18) : 0;
    const sx = amp ? Math.sin(t * 240) * amp : 0;
    const sy = amp ? Math.cos(t * 200) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.86, 1);
    bg.setAttribute('opacity', env);

    // 1. 孤丝横空 → 万丝绷紧 → 热色逆流
    const tighten = ramp(0.22, 0.54, t);
    strands.forEach((s) => {
      const start = s.i === 0 ? 0.04 : 0.16 + s.i * 0.015;
      const op = pulse(t, start, start + 0.12, 0.76, 0.92);
      const cpX = s.side * lerp(260 + (s.i % 3) * 80, 140, tighten);
      const cpY = s.y0 * lerp(1.15, 0.28, tighten) * (s.i % 3 === 0 ? -1 : 1);
      const d = `M${s.side * 680} ${s.y0} Q${cpX} ${cpY} 0 0`;
      s.base.setAttribute('d', d);
      s.base.setAttribute('opacity', op * 0.92);
      s.heat.setAttribute('d', d);
      const hOp = pulse(t, 0.50, 0.56, 0.72, 0.88);
      s.heat.setAttribute('opacity', hOp);
      // 热量自焦点逆流向外缘！
      s.heat.setAttribute('stroke-dashoffset', String(lerp(-780, 260, ramp(0.50, 0.80, t))));
    });

    const vOp = pulse(t, 0.44, 0.56, 0.72, 0.88);
    put(vortex, `rotate(${t * 185}) scale(${lerp(0.35, 1.45, ramp(0.44, 0.78, t))})`, vOp);
    coreHalo.setAttribute('opacity', pulse(t, 0.50, 0.58, 0.70, 0.88) * 0.82);
    put(coreStar, `scale(${lerp(0.2, 1.25, vOp)})`, vOp);
    flash.setAttribute('opacity', (t >= 0.54 && t < 0.562) ? 0.38 : 0);

    // 逆流赤金火星与暖红余烬
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (t >= 0.52 && t < 0.94) {
        const q = (t - 0.52) / 0.42;
        const r = (24 + p.u * 520) * q ** 0.72;
        const a = p.a + q * 1.4;
        spark(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.78, -Math.cos(a) * 28, -Math.sin(a) * 20, 1.2 + p.w * 2.5, (1 - q) * 0.86, i % 3 === 0);
      } else {
        const y = 300 - ((t * 120 + p.u * 600) % 600);
        const x = (p.v - 0.5) * 1080 + Math.sin(t * 4 + p.a) * 32;
        light(back, x, y, 4 + p.w * 9, 4 + p.w * 9, env * 0.32, i % 2 === 0);
      }
    }
  });
  return pass;
}
