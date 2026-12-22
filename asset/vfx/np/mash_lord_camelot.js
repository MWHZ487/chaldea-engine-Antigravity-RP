import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 056 · 玛修·基列莱特 · 如今已遥远的理想之城（Lord Camelot）
// 6.2s 守护演出（严格对标 R2 分镜 056 + 新绘 056-wall.png）：
// 1. 0.00–0.28 圆盾正面接住第一束冷光，十字巨盾钉死中心。
// 2. 0.28–0.64 青紫灰厚石城垛 056-wall.png 自盾后两翼向内接合展开，冷白圣光膜护佑全阵。
// 3. 0.64–1.00 远墙先退，十字盾沿单独留光。
const wallTex = new URL('../media/056-wall.png', import.meta.url).href;
const defaults = { id: 'mash_lord_camelot', mainColor: '#76A8FF', subColor: '#EEFBFF', durationMs: 6200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawLordCamelot);
}

function drawLordCamelot(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-lc-bg-g`, cx: '50%', cy: '48%', r: '74%' });
  for (const [o, c, a] of [[0, '#1B2E58', 0.12], [0.58, '#0B152C', 0.42], [1, '#040814', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const clipL = add(defs, 'clipPath', { id: `${prefix}-lc-clip-l` });
  add(clipL, 'rect', { x: -660, y: -320, width: 660, height: 640 });
  const clipR = add(defs, 'clipPath', { id: `${prefix}-lc-clip-r` });
  add(clipR, 'rect', { x: 0, y: -320, width: 660, height: 640 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-lc-bg-g)` });

  // 后景双翼接合的卡美洛厚石城墙 056-wall.png
  const wallWrapL = group(root);
  wallWrapL.setAttribute('clip-path', `url(#${prefix}-lc-clip-l)`);
  const wallL = add(wallWrapL, 'image', {
    href: wallTex, x: -560, y: -230, width: 1120, height: 630, preserveAspectRatio: 'xMidYMid meet'
  });
  wallL.onerror = () => opts.onTextureError?.();
  const wallWrapR = group(root);
  wallWrapR.setAttribute('clip-path', `url(#${prefix}-lc-clip-r)`);
  const wallR = add(wallWrapR, 'image', {
    href: wallTex, x: -560, y: -230, width: 1120, height: 630, preserveAspectRatio: 'xMidYMid meet'
  });

  // 圣光守护膜
  const shieldAura = ring(root, 260, main, 2.5, '48 14');

  // 最前层：十字圆桌巨盾正面承压
  const shield = group(root, 'translate(0 18)');
  add(shield, 'circle', { r: 128, fill: '#121B30', 'fill-opacity': 0.88, stroke: sub, 'stroke-width': 6 });
  add(shield, 'circle', { r: 108, stroke: main, 'stroke-width': 2.5, 'stroke-dasharray': '16 8' });
  // 标志性四瓣紫银十字盾心
  for (let i = 0; i < 4; i++) {
    path(group(shield, `rotate(${i * 90})`), 'M0 -116 Q32 -56 0 -18 Q-32 -56 0 -116Z', {
      fill: '#9C88E8', stroke: sub, 'stroke-width': 2
    });
  }
  add(shield, 'circle', { r: 18, fill: '#FFFFFF' });
  const impactGlow = halo(shield, 220, 220, 0.45);
  const centerStar = glint(shield, 0, 0, 96, '#FFFFFF');

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // 城垛自两翼向中心接合（盾先在最前承压）
    const join = ramp(0.24, 0.56, t);
    const wOut = 1 - ramp(0.72, 0.86, t);
    const slide = lerp(180, 0, join);
    put(wallL, `translate(${-slide} 0)`, join * wOut * 0.96);
    put(wallR, `translate(${slide} 0)`, join * wOut * 0.96);

    const sOp = pulse(t, 0.04, 0.16, 0.84, 0.98);
    put(shield, `translate(0 18) scale(${lerp(0.78, 1.0, ramp(0.04, 0.24, t))})`, sOp);
    put(shieldAura, `scale(${lerp(0.6, 1.38, ramp(0.20, 0.62, t))}) rotate(${t * 28})`, pulse(t, 0.16, 0.34, 0.76, 0.90) * 0.85);
    impactGlow.setAttribute('opacity', pulse(t, 0.10, 0.22, 0.68, 0.86) * 0.75);
    put(centerStar, `scale(${lerp(0.3, 1.2, pulse(t, 0.14, 0.26, 0.58, 0.74))})`, pulse(t, 0.14, 0.26, 0.58, 0.84));

    for (let i = 0; i < Math.floor(pool.length * 0.38); i++) {
      const p = pool[i];
      const y = 300 - ((t * 115 + p.u * 600) % 600);
      const x = (p.v - 0.5) * 1120;
      light(back, x, y, 4 + p.w * 8, 6 + p.w * 11, env * 0.42, i % 3 === 0);
      if (t >= 0.46 && t < 0.82 && i % 4 === 0) {
        spark(x, y, 0, 18, 1.1 + p.z * 2, pulse(t, 0.46, 0.55, 0.72, 0.82) * 0.55, true);
      }
    }
  });
  return pass;
}
