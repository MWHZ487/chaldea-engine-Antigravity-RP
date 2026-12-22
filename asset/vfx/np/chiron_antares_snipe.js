import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 034 · 喀戎 · 天蝎一射（Antares Snipe）
// 4.6s 极简狙击演出（严格对标 R1 034）：天顶天蝎座星线接通 → 针细垂直星矢先于弦响般光环贯落 → 一颗孤星留亮。
const defaults = { id: 'chiron_antares_snipe', mainColor: '#3FE0B8', subColor: '#FFF0B8', durationMs: 4600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 天蝎座简化星图（顶空）
const scorpio = [
  [-180, -210], [-125, -238], [-70, -218], [0, -195],
  [55, -162], [95, -110], [148, -92], [188, -126], [178, -165]
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawChiron);
}

function drawChiron(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-chi-bg-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#071428', 0.12], [0.65, '#0F2536', 0.42], [1, '#050C14', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-chi-bg-g)` });

  // 天蝎星座连线与心宿二 Antares
  const constGroup = group(root);
  const constLine = path(constGroup, 'M' + scorpio.map(([x, y]) => `${x} ${y}`).join(' L'), {
    stroke: main, 'stroke-width': 2, opacity: 0.75
  });
  scorpio.forEach(([x, y], i) => {
    add(constGroup, 'circle', { cx: x, cy: y, r: i === 3 ? 6 : 3.5, fill: i === 3 ? '#FF758F' : sub });
  });
  const antaresHalo = halo(constGroup, 42, 42, 0.75);
  antaresHalo.setAttribute('cx', '0');
  antaresHalo.setAttribute('cy', '-195');

  // 针细垂直星矢（先落点，后弦响环）
  const beam = path(root, 'M0 -200 V310', { stroke: '#FFFFFF', 'stroke-width': 4.5, opacity: 0 });
  const beamGlow = path(root, 'M0 -200 V310', { stroke: main, 'stroke-width': 22, opacity: 0 });
  const impactRing = add(root, 'ellipse', { cx: 0, cy: 190, rx: 14, ry: 4.5, stroke: sub, 'stroke-width': 3.5, opacity: 0 });
  const skyRing = add(root, 'ellipse', { cx: 0, cy: -195, rx: 14, ry: 4.5, stroke: main, 'stroke-width': 2.5, opacity: 0 });
  const hitStar = glint(root, 0, 190, 145, '#FFFFFF');
  const soloStar = glint(root, 0, -195, 34, '#FFF0B8');

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    constGroup.setAttribute('opacity', pulse(t, 0.04, 0.22, 0.76, 0.90));
    constLine.setAttribute('opacity', pulse(t, 0.08, 0.28, 0.68, 0.84));

    const bOp = pulse(t, 0.42, 0.445, 0.56, 0.72);
    beam.setAttribute('opacity', bOp);
    beamGlow.setAttribute('opacity', bOp * 0.72);
    beamGlow.setAttribute('stroke-width', String(lerp(28, 3, ramp(0.45, 0.72, t))));

    // 弦响光环晚一拍展开
    const sQ = (t - 0.46) / 0.30;
    if (sQ > 0 && sQ < 1) {
      skyRing.setAttribute('opacity', (1 - sQ) * 0.9);
      skyRing.setAttribute('rx', String(18 + sQ * 180));
      skyRing.setAttribute('ry', String(6 + sQ * 48));
    } else skyRing.setAttribute('opacity', 0);

    const iQ = (t - 0.45) / 0.32;
    if (iQ > 0 && iQ < 1) {
      impactRing.setAttribute('opacity', (1 - iQ) * 0.95);
      impactRing.setAttribute('rx', String(22 + iQ * 260));
      impactRing.setAttribute('ry', String(7 + iQ * 56));
    } else impactRing.setAttribute('opacity', 0);

    put(hitStar, `scale(${lerp(0.2, 1.35, pulse(t, 0.43, 0.46, 0.54, 0.68))})`, pulse(t, 0.43, 0.46, 0.54, 0.70));
    put(soloStar, `scale(${lerp(1.2, 0.75, ramp(0.76, 0.96, t))})`, pulse(t, 0.64, 0.76, 0.92, 1.0));

    if (t >= 0.43 && t < 0.88) {
      const q = (t - 0.43) / 0.45;
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const p = pool[i];
        const r = (18 + p.u * 380) * q ** 0.75;
        spark(p.c * r, 190 + p.s * r * 0.38, -p.c * 22, -p.s * 12, 1.1 + p.w * 2.2, (1 - q) * 0.8, i % 2 === 0);
      }
    }
  });
  return pass;
}
