import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 荒耶宗莲 · 三重结界·六道境界（Spiral Barrier）
// 5.8s 四幕演出：不惧·金刚·蛇蝎·戴天·顶经·王显——三座沉重黑曜金梵文结界环依次轰然叠落压死空间 → 静止金芒微颤 → 古金尘灰消散。
const defaults = { id: 'araya_spiral_barrier', mainColor: '#D4A84E', subColor: '#FFF0C2', durationMs: 5800 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAraya);
}

function drawAraya(fx) {
  const { scene, svg, add, group, path, ring, halo, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-araya-bg-g`, r: '74%' });
  for (const [o, c, a] of [[0, '#2B2112', 0.12], [0.6, '#120D08', 0.42], [1, '#050303', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-araya-bg-g)` });

  // 三重立体曼荼罗结界环（停止・隔绝・封印）
  const layers = [
    { r: 280, start: 0.08, ticks: 24, dash: '36 12', rotSpd: 18 },
    { r: 205, start: 0.26, ticks: 16, dash: '22 10', rotSpd: -26 },
    { r: 128, start: 0.44, ticks: 12, dash: '14 8',  rotSpd: 36 }
  ].map((spec, idx) => {
    const g = group(root);
    ring(g, spec.r, main, 4.5 - idx * 0.6);
    ring(g, spec.r - 14, sub, 1.4, spec.dash);
    for (let i = 0; i < spec.ticks; i++) {
      path(group(g, `rotate(${i * 360 / spec.ticks})`), `M0 ${-spec.r} L0 ${-spec.r + 18}`, {
        stroke: sub, 'stroke-width': 2
      });
    }
    return { g, ...spec };
  });

  // 六道螺旋支柱线条
  const pillars = group(root);
  for (let i = 0; i < 6; i++) {
    path(group(pillars, `rotate(${i * 60})`), 'M0 -340 V-105', { stroke: main, 'stroke-width': 2.2, opacity: 0.65 });
  }

  // 「静止」金芒瞬息锁定
  const lockHalo = halo(root, 260, 260, 0);
  const lockFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFEAB0', opacity: 0 });

  const pass = luminousPass(fx, ({ back, pool, light }) => (t) => {
    let amp = 0;
    for (const l of layers) {
      if (t >= l.start + 0.06 && t < l.start + 0.16) amp = Math.max(amp, 7 * (1 - (t - l.start - 0.06) / 0.1));
    }
    const sx = amp ? Math.sin(t * 220) * amp : 0;
    const sy = amp ? Math.cos(t * 190) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.86, 1);
    bg.setAttribute('opacity', env);

    layers.forEach((l) => {
      const drop = ramp(l.start, l.start + 0.09, t);
      const fade = 1 - ramp(0.80, 0.96, t);
      const sc = lerp(1.55, 1.0, drop);
      put(l.g, `scale(${sc}) rotate(${t * l.rotSpd})`, drop * fade * 0.95);
    });

    pillars.setAttribute('opacity', pulse(t, 0.44, 0.56, 0.78, 0.94));
    lockHalo.setAttribute('opacity', pulse(t, 0.50, 0.58, 0.72, 0.88) * 0.65);
    lockFlash.setAttribute('opacity', (t >= 0.52 && t < 0.545) ? 0.35 : 0);

    // 静止金尘
    const frozen = t >= 0.54 && t <= 0.76;
    for (let i = 0; i < Math.floor(pool.length * 0.35); i++) {
      const p = pool[i];
      const drift = frozen ? 0.54 : t;
      const x = (p.u - 0.5) * 1080 + Math.sin(drift * 3 + p.a) * 28;
      const y = (p.v - 0.5) * 600 - drift * 40;
      light(back, x, y, 3.5 + p.w * 7, 3.5 + p.w * 7, env * 0.35, i % 2 === 0);
    }
  });
  return pass;
}
