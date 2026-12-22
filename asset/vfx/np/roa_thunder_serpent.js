import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 132 · 米海尔·罗亚 · 阿卡夏之蛇·电磁雷火（Overload）
// 5.2s 四幕演出（严格对标 R1 132）：不闭合炼金折角回路拼接 → 白紫高能电弧自折角间跳跃劈裂全屏 → 蛇形落雷爆轰 → 残余电花。
const defaults = { id: 'roa_thunder_serpent', mainColor: '#A86BFF', subColor: '#F5E8FF', durationMs: 5200 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

function makeBolt(points) {
  return 'M' + points.map(([x, y]) => `${x} ${y}`).join(' L');
}

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRoa);
}

function drawRoa(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-roa-bg-g`, r: '74%' });
  for (const [o, c, a] of [[0, '#2B154D', 0.12], [0.6, '#100720', 0.42], [1, '#04020A', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-roa-bg-g)` });

  // 不闭合的折角炼金回路网
  const circuitData = [
    'M-520 -180 L-360 -180 L-300 -90 L-120 -90 L-60 -160 L80 -160',
    'M520 -150 L340 -150 L270 -40 L120 -40 L60 -120',
    'M-490 150 L-310 150 L-230 60 L-40 60 L20 140 L180 140',
    'M490 160 L320 160 L240 40 L90 40 L10 110'
  ];
  const circuits = circuitData.map((d) => ({
    base: path(root, d, { stroke: main, 'stroke-width': 2.2, opacity: 0, 'stroke-linejoin': 'miter' }),
    glow: path(root, d, { stroke: sub, 'stroke-width': 1.2, opacity: 0 })
  }));

  // 6 组白紫蛇形跃迁闪电
  const boltDefs = [
    [[-460, -280], [-360, -180], [-300, -90], [-140, -10], [0, 0], [180, -35], [340, -150], [490, -240]],
    [[-480, 220], [-310, 150], [-200, 40], [-40, 60], [0, 0], [160, 80], [320, 160], [490, 210]],
    [[-80, -360], [-30, -210], [45, -130], [-20, -40], [18, 45], [-40, 160], [28, 340]],
    [[-240, -340], [-170, -170], [-90, -105], [0, 0], [140, 120], [260, 290]],
    [[260, -320], [180, -180], [110, -70], [0, 0], [-160, 120], [-280, 310]]
  ];
  const bolts = boltDefs.map((pts, i) => {
    const d = makeBolt(pts);
    return {
      outer: path(root, d, { stroke: main, 'stroke-width': 14 - i, opacity: 0, 'stroke-linejoin': 'bevel' }),
      inner: path(root, d, { stroke: '#FFFFFF', 'stroke-width': 4 - i * 0.4, opacity: 0 }),
      pts
    };
  });

  const coreHalo = halo(root, 260, 260, 0);
  const coreStar = glint(root, 0, 0, 210, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0E0FF', opacity: 0 });

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const amp = (t >= 0.44 && t < 0.72) ? 14 * (1 - (t - 0.44) / 0.28) ** 1.4 : 0;
    const sx = amp ? Math.sin(t * 285) * amp : 0;
    const sy = amp ? Math.cos(t * 240) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.86, 1);
    bg.setAttribute('opacity', env);

    circuits.forEach((c, i) => {
      const op = pulse(t, 0.06 + i * 0.04, 0.18 + i * 0.04, 0.72, 0.88);
      c.base.setAttribute('opacity', op * 0.85);
      c.glow.setAttribute('opacity', op * (0.4 + 0.6 * Math.abs(Math.sin(t * 26 + i))));
    });

    bolts.forEach((b, i) => {
      const on = (t >= 0.30 + i * 0.035 && t <= 0.82)
        ? (0.35 + 0.65 * (Math.sin(t * 68 + i * 2.1) > -0.15 ? 1 : 0)) * (1 - ramp(0.68, 0.82, t))
        : 0;
      const peak = (t >= 0.46 && t <= 0.64) ? 1 : on;
      b.outer.setAttribute('opacity', peak * 0.85);
      b.inner.setAttribute('opacity', peak);
    });

    const bOp = pulse(t, 0.46, 0.49, 0.58, 0.76);
    coreHalo.setAttribute('opacity', bOp * 0.88);
    put(coreStar, `scale(${lerp(0.2, 1.4, bOp)}) rotate(${t * 80})`, bOp);
    flash.setAttribute('opacity', (t >= 0.46 && t < 0.482) ? 0.65 : (t >= 0.54 && t < 0.556) ? 0.35 : 0);

    if (t >= 0.36 && t < 0.94) {
      const q = (t - 0.36) / 0.58;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const r = (20 + p.u * 520) * q ** 0.75;
        spark(p.c * r * 1.25, p.s * r * 0.82, -p.c * 32, -p.s * 24, 1.2 + p.w * 2.3, (1 - q) * 0.85, i % 3 === 0);
      }
    }
  });
  return pass;
}
