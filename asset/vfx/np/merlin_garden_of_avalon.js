import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 074 · 梅林 · 永世隔绝的理想乡（Garden of Avalon）
// 6.4s 梦幻守护演出（严格对标 R1 074）：一朵白花低处开放 → 远处洁白阿瓦隆之塔缓缓显影 → 温柔花潮绕开人物中心脸部区向镜外漫溢。
const defaults = { id: 'merlin_garden_of_avalon', mainColor: '#FF9CE3', subColor: '#FFF7FA', durationMs: 6400 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGardenOfAvalon);
}

function drawGardenOfAvalon(fx) {
  const { scene, svg, add, group, path, ring, halo, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-mer-bg-g`, cx: '50%', cy: '38%', r: '78%' });
  for (const [o, c, a] of [[0, '#3C2D5E', 0.12], [0.58, '#1B1A38', 0.42], [1, '#0B1024', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-mer-bg-g)` });

  // 远景洁白细高阿瓦隆之塔
  const tower = group(root, 'translate(295 160)');
  path(tower, 'M-36 120 L-22 -180 L0 -255 L22 -180 L36 120Z', { fill: '#F0F6FF', stroke: '#C8B8FF', 'stroke-width': 2 });
  path(tower, 'M-52 120 H52 M-28 -60 H28 M-20 -130 H20', { stroke: '#B6A8E8', 'stroke-width': 2.5 });
  halo(tower, 160, 220, 0.42);

  // 低处初绽圣洁白花
  const firstFlower = group(root, 'translate(-120 195)');
  for (let i = 0; i < 6; i++) {
    path(group(firstFlower, `rotate(${i * 60})`), 'M0 0 Q14 -24 0 -42 Q-14 -24 0 0Z', {
      fill: '#FFF7FA', stroke: main, 'stroke-width': 1.2
    });
  }
  add(firstFlower, 'circle', { r: 7, fill: '#FFE29C' });

  // 温柔花环光纹
  const auraRing = ring(root, 240, sub, 1.5, '24 14');

  // 绕开人物中心脸部区（|x|<140 && -140<y<40）向外漫溢的花潮
  const rand = randomSource(opts.seed ?? 74);
  const petals = Array.from({ length: 68 }, () => {
    const side = rand() < 0.5 ? -1 : 1;
    return {
      x: side * (160 + rand() * 480),
      y: 260 + rand() * 140,
      vx: side * (45 + rand() * 120),
      vy: -95 - rand() * 165,
      sz: 6 + rand() * 11,
      rot: rand() * 6,
      delay: rand() * 0.28,
      pink: rand() < 0.58
    };
  });

  const pass = luminousPass(fx, ({ back, front, pool, light }) => (t) => {
    const env = pulse(t, 0, 0.14, 0.88, 1);
    bg.setAttribute('opacity', env);

    const ff = ramp(0.06, 0.26, t);
    put(firstFlower, `translate(-120 195) scale(${lerp(0.15, 1.15, ff)})`, pulse(t, 0.04, 0.18, 0.72, 0.90));
    put(tower, `translate(295 ${lerp(220, 160, ramp(0.18, 0.48, t))})`, pulse(t, 0.18, 0.42, 0.84, 0.98) * 0.92);
    put(auraRing, `scale(${lerp(0.7, 1.45, ramp(0.14, 0.78, t))}) rotate(${t * 16})`, pulse(t, 0.14, 0.34, 0.76, 0.92) * 0.65);

    petals.forEach((pt) => {
      const q = (t - 0.20 - pt.delay) / 0.68;
      if (q > 0 && q < 1) {
        const px = pt.x + pt.vx * q + Math.sin(q * 6 + pt.rot) * 28;
        const py = pt.y + pt.vy * q * 1.45;
        front.save();
        front.translate(px, py);
        front.rotate(pt.rot + q * 4.8);
        front.globalAlpha = Math.sin(q * Math.PI) * 0.92;
        front.fillStyle = pt.pink ? main : sub;
        front.beginPath();
        front.ellipse(0, 0, pt.sz * 1.25, pt.sz * 0.58, 0, 0, Math.PI * 2);
        front.fill();
        front.restore();
      }
    });

    for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
      const p = pool[i];
      const y = 320 - ((t * 95 + p.u * 640) % 660);
      const x = (p.v - 0.5) * 1180 + Math.sin(t * 2.5 + p.a) * 32;
      if (Math.abs(x) < 130 && y > -130 && y < 30) continue; // 严守留空人物脸部区
      light(back, x, y, 4 + p.w * 9, 4 + p.w * 9, env * 0.38, i % 2 === 0);
    }
  });
  return pass;
}
