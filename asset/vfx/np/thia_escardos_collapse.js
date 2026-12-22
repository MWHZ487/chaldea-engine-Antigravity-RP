import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 费拉特 / 提亚·厄斯克德司 · 轨道崩落·终末解析（Thia Escardos）
// 6.8s 五幕编排：
// 1. 0.00–0.20 漆黑高空展开苍蓝猩红星轨解析网格与卫星准星
// 2. 0.20–0.44 十二座微缩魔术轨道环逐层锁死中央坐标，赤红警报线横扫全屏
// 3. 0.44–0.52 顿拍：一切声音仿佛静止，猩红奇点眸光在天顶中央骤亮
// 4. 0.52–0.80 锁步震屏，高能苍蓝赤红轨道分解炮柱与无数碎裂星体残骸垂直砸落炸开十字星爆
// 5. 0.80–1.00 网格退散，残留数据光尘与极细垂线
const defaults = { id: 'thia_escardos_collapse', mainColor: '#3CE8FF', subColor: '#FF385C', durationMs: 6800 };

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawThia);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.36 && t < 0.50) amp = 2.6 * ramp(0.36, 0.50, t);
  if (t >= 0.52 && t < 0.80) amp = 15.0 * (1 - (t - 0.52) / 0.28) ** 1.3;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.62 + Math.sin(t * 418 + 1.2) * 0.38) * amp,
    sy: (Math.cos(t * 228 + 0.6) * 0.56 + Math.sin(t * 356 + 2.1) * 0.44) * amp
  };
}

function drawThia(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '22%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#102840', 'stop-opacity': 0.82 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#060D1A', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020408', 'stop-opacity': 0.98 });

  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-beam`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(beamGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(beamGrad, 'stop', { offset: '22%', 'stop-color': sub, 'stop-opacity': 0.55 });
  add(beamGrad, 'stop', { offset: '42%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(beamGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(beamGrad, 'stop', { offset: '58%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(beamGrad, 'stop', { offset: '78%', 'stop-color': sub, 'stop-opacity': 0.55 });
  add(beamGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 透视星轨遥测网格
  const grid = group(root);
  for (let i = -5; i <= 5; i++) {
    add(grid, 'line', { x1: i * 110, y1: -360, x2: i * 190, y2: 360, stroke: main, 'stroke-width': 0.9, opacity: 0.25 });
  }
  for (let j = -3; j <= 3; j++) {
    add(grid, 'line', { x1: -680, y1: j * 96, x2: 680, y2: j * 96, stroke: j === 0 ? sub : main, 'stroke-width': j === 0 ? 1.4 : 0.8, 'stroke-dasharray': j === 0 ? '14 8' : '4 10', opacity: 0.3 });
  }

  // 多重轨道解析星盘
  const rings = Array.from({ length: 6 }, (_, i) => {
    const g = group(root);
    ring(g, 92 + i * 44, i % 2 === 0 ? main : sub, 1.8 - i * 0.12, `${22 + i * 12} ${10 + i * 3}`);
    return g;
  });

  // 天顶赤红奇点瞳光
  const eye = group(root, 'translate(0 -190)');
  const eyeRing = add(eye, 'ellipse', { rx: 95, ry: 32, stroke: sub, 'stroke-width': 3.2, opacity: 0.85 });
  const pupil = add(eye, 'circle', { r: 22, fill: sub, stroke: '#FFFFFF', 'stroke-width': 2.2 });
  const eyeStar = glint(eye, 0, 0, 96, '#FFFFFF');

  // 垂直羽化轨道炮柱
  const beam = add(root, 'rect', { x: -240, y: -420, width: 480, height: 840, fill: `url(#${prefix}-beam)`, opacity: 0 });
  const beamCore = add(root, 'rect', { x: -34, y: -420, width: 68, height: 840, fill: '#FFFFFF', opacity: 0 });
  const groundY = 228;
  const hitHalo = halo(root, 620, 120, 0);
  put(hitHalo, `translate(0 ${groundY})`);
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E8FCFF', opacity: 0 });

  // 轨道崩落碎屑
  const rand = randomSource((opts.seed ?? 505) + 999);
  const debris = Array.from({ length: 28 }, (_, i) => ({
    x: (rand() - 0.5) * 900,
    y0: -480 - rand() * 260,
    w: 10 + rand() * 20,
    h: 18 + rand() * 44,
    spd: 1.8 + rand() * 1.4,
    col: i % 3 === 0 ? sub : main
  }));

  return luminousPass(fx, ({ back, front, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1.0);
    bg.setAttribute('opacity', env);
    grid.setAttribute('opacity', pulse(t, 0.04, 0.18, 0.78, 0.94));

    rings.forEach((rg, i) => {
      const rOp = pulse(t, 0.10 + i * 0.03, 0.22 + i * 0.03, 0.62, 0.84);
      const scale = lerp(0.55, 1.0, easeOutCubic(clamp((t - 0.10 - i * 0.03) / 0.22)));
      put(rg, `rotate(${((i % 2 ? -1 : 1) * t * (48 + i * 10)).toFixed(1)}) scale(${scale.toFixed(2)})`, rOp);
    });

    const eyeOp = pulse(t, 0.26, 0.42, 0.74, 0.88);
    put(eye, `translate(0 -190) scale(${lerp(0.5, 1.15, ramp(0.26, 0.52, t))})`, eyeOp);
    eyeRing.setAttribute('rx', (82 + 28 * Math.sin(t * 24) * ramp(0.36, 0.52, t)).toFixed(1));
    pupil.setAttribute('r', (18 + 8 * ramp(0.42, 0.52, t)).toFixed(1));
    eyeStar.setAttribute('opacity', pulse(t, 0.42, 0.50, 0.60, 0.74));

    // 第四幕：垂直轨道炮柱
    const bPow = pulse(t, 0.52, 0.57, 0.74, 0.88);
    beam.setAttribute('opacity', bPow * 0.95);
    beamCore.setAttribute('opacity', bPow * 0.98);
    hitHalo.setAttribute('opacity', bPow * 0.92);
    flash.setAttribute('opacity', (t >= 0.52 && t < 0.548) ? 0.42 : 0);

    // 轨道碎屑崩落
    if (t >= 0.50 && t <= 0.88) {
      const dp = pulse(t, 0.50, 0.56, 0.78, 0.88);
      front.save();
      debris.forEach((db) => {
        const y = lerp(db.y0, 420, clamp((t - 0.48) * db.spd));
        front.globalAlpha = dp * 0.88;
        front.fillStyle = db.col;
        front.fillRect(db.x - db.w / 2, y - db.h / 2, db.w, db.h);
        front.fillStyle = '#FFFFFF';
        front.fillRect(db.x - db.w * 0.22, y - db.h * 0.42, db.w * 0.44, db.h * 0.84);
      });
      front.restore();

      for (let i = 0; i < 32; i++) {
        const x = ((i * 89) % 1080) - 540;
        const y = lerp(-360, 360, (t * 2.8 + i * 0.09) % 1);
        spark(x, y, 0, -56, 2.0, dp * 0.82, i % 3 !== 0);
      }
    } else {
      for (let i = 0; i < 20; i++) {
        light(back, ((i * 127) % 1240) - 620, ((i * 67) % 620) - 310, 4, 4, env * 0.28, i % 2 === 0);
      }
    }
  });
}
