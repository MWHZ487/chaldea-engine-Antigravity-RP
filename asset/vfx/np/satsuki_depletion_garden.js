import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 131 · 弓冢五月 · 枯竭庭园（Depletion Garden）
// 5.2s 四幕演出（严格对标 R1 131）：发光微粒成片悬浮 → 苍白紫银枯竭圆界无声扩张 → 所过之处光点骤然凝固、褪色熄灭的虚无压迫感。
const defaults = { id: 'satsuki_depletion_garden', mainColor: '#9E78D8', subColor: '#FFE0F0', durationMs: 5200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSatsuki);
}

function drawSatsuki(fx) {
  const { scene, svg, add, group, path, ring, halo, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const voidGrad = add(defs, 'radialGradient', { id: `${prefix}-sat-void-g`, r: '62%' });
  for (const [o, c, a] of [[0, '#0C0818', 0.88], [0.72, '#1E1130', 0.72], [0.94, '#9E78D8', 0.45], [1, '#9E78D8', 0]]) {
    add(voidGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const voidCircle = add(root, 'circle', { r: 10, fill: `url(#${prefix}-sat-void-g)`, opacity: 0 });
  const rim = ring(root, 10, sub, 3, '28 12');
  const rim2 = ring(root, 10, main, 1.5);
  const core = halo(root, 160, 160, 0.35);

  // 枯萎花枝剪影环
  const vines = group(root);
  for (let i = 0; i < 8; i++) {
    path(group(vines, `rotate(${i * 45})`), 'M0 -95 Q28 -165 0 -245 Q-18 -190 0 -130', {
      stroke: '#3A2852', 'stroke-width': 4.5, fill: 'none'
    });
  }

  const pass = luminousPass(fx, ({ back, front, pool, light }) => (t) => {
    const expand = ramp(0.18, 0.74, t) ** 0.85;
    const fade = 1 - ramp(0.84, 1.0, t);
    const radius = lerp(24, 620, expand);

    voidCircle.setAttribute('r', String(radius));
    voidCircle.setAttribute('opacity', pulse(t, 0.08, 0.24, 0.82, 1));
    rim.setAttribute('r', String(radius));
    rim.setAttribute('opacity', pulse(t, 0.16, 0.26, 0.72, 0.90) * 0.88);
    rim.setAttribute('transform', `rotate(${t * 28})`);
    rim2.setAttribute('r', String(radius * 0.92));
    rim2.setAttribute('opacity', pulse(t, 0.20, 0.30, 0.70, 0.88) * 0.55);
    vines.setAttribute('opacity', pulse(t, 0.24, 0.42, 0.76, 0.94) * 0.75);
    vines.setAttribute('transform', `scale(${lerp(0.6, 1.5, expand)})`);
    core.setAttribute('opacity', pulse(t, 0.04, 0.2, 0.35, 0.6) * 0.5);

    // 核心意象：圆界外的光点明亮鲜活；一旦被扩张的「枯竭庭园」扫过，瞬间凝固熄灭！
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const baseX = (p.u - 0.5) * 1180;
      const baseY = (p.v - 0.5) * 620;
      const dist = Math.hypot(baseX, baseY);
      const drained = dist < radius;
      const x = baseX + (drained ? 0 : Math.sin(t * 4 + p.a) * 18);
      const y = baseY + (drained ? 0 : Math.cos(t * 3.5 + p.a) * 14);
      if (drained) {
        const dimT = ramp(radius - 90, radius, dist);
        light(back, x, y, 2.5 + p.w * 4, 2.5 + p.w * 4, fade * dimT * 0.18, false);
      } else {
        light(front, x, y, 6 + p.w * 11, 6 + p.w * 11, fade * (0.48 + 0.35 * Math.sin(t * 9 + i)), i % 2 === 0);
      }
    }
  });
  return pass;
}
