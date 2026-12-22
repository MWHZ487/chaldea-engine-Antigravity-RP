import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 两仪式 · 无垢识·空之境界 / 唯识·直死之魔眼（Kara no Kyoukai）
// 6.4s 极净和风五幕演出：墨蓝雪夜与飘舞绯红山茶花瓣 → 苍青虹膜与书法般蔓延的青紫死之线 → 刀光一闪彻底寂灭白屏 → 花瓣与碎镜雨缓缓飘落。
const defaults = { id: 'ryougi_kara_no_kyoukai', mainColor: '#3EC4FF', subColor: '#FF4F79', durationMs: 6400 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRyougi);
}

function drawRyougi(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-ryo-bg-g`, r: '74%' });
  for (const [o, c, a] of [[0, '#122645', 0.12], [0.6, '#070E1F', 0.42], [1, '#02040A', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-ryo-bg-g)` });

  // 淡白月轮与空之境界虚圈
  const moon = group(root, 'translate(0 -40)');
  halo(moon, 280, 280, 0.35);
  ring(moon, 210, '#E8F4FF', 1.6, '44 18');
  ring(moon, 175, main, 1.0, '4 14');

  // 书法般蔓延的青紫与猩红死线（5 条）
  const lineData = [
    'M-580 120 Q-260 -10 0 -18 T580 -145',
    'M-460 -240 Q-160 -90 25 -15 T440 245',
    'M-180 300 Q-40 90 120 -60 T290 -310',
    'M-540 -40 Q-180 120 180 30 T560 95'
  ];
  const deathLines = lineData.map((d, i) => ({
    glow: path(root, d, { stroke: i === 0 ? sub : '#8B5CF6', 'stroke-width': i === 0 ? 8 : 4, opacity: 0, 'stroke-linecap': 'round' }),
    core: path(root, d, { stroke: '#FFFFFF', 'stroke-width': i === 0 ? 2.5 : 1.2, opacity: 0 })
  }));

  // 无垢识一闪：横穿天地的月白太刀弧光
  const cutGlow = path(root, 'M-680 150 Q0 -45 680 -175', { stroke: main, 'stroke-width': 48, opacity: 0, 'stroke-linecap': 'round' });
  const cutCore = path(root, 'M-680 150 Q0 -45 680 -175', { stroke: '#FFFFFF', 'stroke-width': 12, opacity: 0 });
  const centerStar = glint(root, 0, -18, 260, '#FFFFFF');
  const whiteVoid = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F8FBFF', opacity: 0 });

  const rand = randomSource(opts.seed ?? 501);
  const petals = Array.from({ length: 48 }, () => ({
    x: (rand() - 0.5) * 1240, y: -400 + rand() * 780,
    vx: -40 - rand() * 80, vy: 35 + rand() * 75,
    sz: 5 + rand() * 9, rot: rand() * 6, pink: rand() < 0.58
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);
    put(moon, `rotate(${t * 22})`, env * 0.78);

    deathLines.forEach((dl, i) => {
      const lOp = pulse(t, 0.16 + i * 0.04, 0.30 + i * 0.04, 0.58, 0.72);
      dl.glow.setAttribute('opacity', lOp * 0.88);
      dl.core.setAttribute('opacity', lOp * 0.92);
    });

    const cutOp = pulse(t, 0.50, 0.535, 0.62, 0.76);
    cutGlow.setAttribute('opacity', cutOp * 0.75);
    cutCore.setAttribute('opacity', cutOp);
    cutCore.setAttribute('stroke-width', String(lerp(18, 1.5, ramp(0.55, 0.74, t))));
    put(centerStar, `scale(${lerp(0.15, 1.5, cutOp)}) rotate(-12)`, cutOp);

    // 标志性「无垢识」纯净雪白瞬闪
    whiteVoid.setAttribute('opacity', pulse(t, 0.53, 0.555, 0.60, 0.76) * 0.88);

    // 飘舞山茶花瓣与白雪
    petals.forEach((pt) => {
      const px = ((pt.x + pt.vx * t * 3.8 + 700) % 1400) - 700;
      const py = ((pt.y + pt.vy * t * 3.8 + 420) % 840) - 420;
      const op = env * (t > 0.55 ? 0.92 : 0.65);
      front.save();
      front.translate(px, py);
      front.rotate(pt.rot + t * 5.2);
      front.globalAlpha = op;
      front.fillStyle = pt.pink ? '#FF4F79' : '#EBF8FF';
      front.beginPath();
      front.ellipse(0, 0, pt.sz * 1.25, pt.sz * 0.55, 0, 0, Math.PI * 2);
      front.fill();
      front.restore();
    });

    if (t >= 0.55 && t < 0.96) {
      const q = (t - 0.55) / 0.41;
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const p = pool[i];
        const r = (40 + p.u * 520) * q ** 0.78;
        spark(p.c * r * 1.25, p.s * r * 0.82, -p.c * 24, -p.s * 16, 1.2 + p.w * 2.2, (1 - q) * 0.78, i % 3 === 0);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
        const p = pool[i];
        light(back, (p.u - 0.5) * 1200, (p.v - 0.5) * 640, 3 + p.w * 6, 3 + p.w * 6, env * 0.35, i % 2 === 0);
      }
    }
  });
  return pass;
}
