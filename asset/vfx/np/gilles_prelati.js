import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 024 · 吉尔·德·雷〔Caster〕 · 螺湮城教本（Prelati's Spellbook）。
// 6.6s 对标分镜（书页弯成潮线 → 青黑触须从低处错层翻起 → 黏连丝逐根断开）：
// 1. 0.00–0.24 禁书潮线：深渊海绿暗紫雾霭中，精雕翻开的螺湮城教本书页**向外舒展弯成汹涌黑潮海平线**，上方 6 双怪异青金魔眼于黑雾中眨眼睁开。
// 2. 0.22–0.78 百须翻涌：10 条分远/中/近 3 景深错层翻起的湿润漆黑海魔触须（青绿/幽紫湿边高光 + 吸盘剪影 + 动态蛇形扭动），触须与水面间拉扯着粘稠青白「黏连丝」！
// 3. 0.78–1.00 黏丝逐断：黏连丝一根接一根断裂回弹，触须沉回暗墨海渊。
const defaults = { id: 'gilles_prelati', mainColor: '#1E8B6C', subColor: '#95F0D2', durationMs: 6600 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawPrelati);
}

// 精雕翻开的螺湮城禁书（弯页化作潮线）
function makeGrimoire(fx, parent, main, sub) {
  const { group, path } = fx;
  const g = group(parent);
  // 皮革封底
  path(g, 'M-158 18 Q-80 -14 0 28 Q80 -14 158 18 L142 36 Q70 8 0 42 Q-70 8 -142 36 Z',
    { fill: '#122220', stroke: main, 'stroke-width': 2.0 });
  // 左右弯曲掀起的羊皮书页
  path(g, 'M0 24 Q-62 -28 -146 6 Q-92 -12 -18 32 Z', { fill: '#1a3832', stroke: sub, 'stroke-width': 1.4 });
  path(g, 'M0 24 Q62 -28 146 6 Q92 -12 18 32 Z', { fill: '#1a3832', stroke: sub, 'stroke-width': 1.4 });
  // 外扩虚幻书页浪线
  path(g, 'M0 16 Q-90 -64 -260 -12 M0 16 Q90 -64 260 -12',
    { stroke: sub, 'stroke-width': 1.4, 'stroke-dasharray': '18 10', fill: 'none', opacity: .72 });
  return g;
}

// 精雕湿润海魔触须（深墨主体 + 湿润荧光边 + 吸盘剪影）
function makeTentacle(fx, parent, scale, main, sub, isViolet) {
  const { group, path } = fx;
  const g = group(parent);
  path(g, 'M-38 220 C-26 95 -88 30 -32 -78 C24 -180 -28 -255 34 -310 C8 -230 56 -160 12 -52 C-28 52 38 110 42 220Z',
    { fill: '#061210', stroke: isViolet ? '#7c3aed' : main, 'stroke-width': 2.2 });
  path(g, 'M-22 200 C-14 96 -68 34 -20 -68 C22 -162 -16 -232 28 -292',
    { stroke: isViolet ? '#c4b5fd' : sub, 'stroke-width': 2.8, 'stroke-linecap': 'round', opacity: .82, fill: 'none' });
  for (let i = 0; i < 6; i++) {
    const sy = 130 - i * 58;
    const sx = Math.sin(i * 1.1) * 18 - 8;
    path(g, `M${sx - 5} ${sy} a5 8 0 1 0 10 0 a5 8 0 1 0 -10 0`,
      { fill: '#0e2824', stroke: sub, 'stroke-width': .9, opacity: .78 });
  }
  return g;
}

function drawPrelati(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-gp-sky`, cx: .5, cy: .7, r: .84 });
  [[0, '#0d362e', .92], [.50, '#061c1a', .96], [1, '#02080a', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-gp-sky)`, opacity: 0 });

  // 拉莱耶禁书星盘
  const starSeal = group(root);
  ring(starSeal, 195, main, 2.2, '32 10');
  ring(starSeal, 150, '#8b5cf6', 1.6, '6 8');
  for (let i = 0; i < 7; i++) {
    path(group(starSeal, `rotate(${(i * 360 / 7).toFixed(1)})`), 'M0 -195 L12 -122 0 -64 -12 -122 Z',
      { fill: '#123830', 'fill-opacity': .42, stroke: sub, 'stroke-width': 1.2 });
  }

  // 怪异深海邪眼（6 只在雾中睁开）
  const eyesData = [[-360, -140, 1.0], [-180, -210, .8], [160, -195, .9], [380, -120, 1.1], [-480, -40, .75], [490, -25, .85]];
  const eyes = eyesData.map(([ex, ey, sc]) => {
    const eg = group(root, `translate(${ex} ${ey}) scale(${sc})`);
    path(eg, 'M-26 0 Q0 -16 26 0 Q0 16 -26 0 Z', { fill: '#0b241e', stroke: sub, 'stroke-width': 1.4 });
    add(eg, 'ellipse', { rx: 6, ry: 11, fill: '#95f0d2' });
    add(eg, 'ellipse', { rx: 2, ry: 10, fill: '#020a08' });
    return eg;
  });

  // 10 条三景深错层海魔触须
  const tentSpecs = [
    // 远景
    { x: -560, s: .72, tilt: 34, delay: .14, flip: 1, v: true, depth: 0 },
    { x: 560,  s: .72, tilt: -34, delay: .16, flip: -1, v: false, depth: 0 },
    { x: 0,    s: .66, tilt: -4, delay: .18, flip: 1, v: true, depth: 0 },
    // 中景
    { x: -410, s: .92, tilt: 22, delay: .20, flip: 1, v: false, depth: 1 },
    { x: 410,  s: .92, tilt: -22, delay: .22, flip: -1, v: true, depth: 1 },
    { x: -165, s: .86, tilt: 9, delay: .24, flip: 1, v: true, depth: 1 },
    { x: 165,  s: .86, tilt: -9, delay: .26, flip: -1, v: false, depth: 1 },
    // 近景巨触
    { x: -295, s: 1.15, tilt: 14, delay: .28, flip: 1, v: true, depth: 2 },
    { x: 295,  s: 1.15, tilt: -14, delay: .30, flip: -1, v: false, depth: 2 },
    { x: -480, s: 1.05, tilt: 28, delay: .32, flip: 1, v: false, depth: 2 }
  ].map(sp => ({ ...sp, node: makeTentacle(fx, root, sp.s, main, sub, sp.v) }));

  // 底部汹涌黑潮海面 + 翻开禁书
  const tideWave = path(root, 'M-680 228 Q-360 194 0 218 Q360 242 680 206 L680 380 L-680 380 Z', { fill: '#041210' });
  const tideRim = path(root, 'M-680 228 Q-360 194 0 218 Q360 242 680 206', { stroke: sub, 'stroke-width': 2.4, fill: 'none', opacity: .72 });
  const book = makeGrimoire(fx, root, main, sub);

  // 黏连丝连接对（尾幕逐根断开！）
  const slimeRand = randomSource((opts.seed ?? 137) + 2424);
  const slimes = [
    { a: 3, b: 5, snapT: .74 }, { a: 5, b: 6, snapT: .77 }, { a: 6, b: 4, snapT: .80 },
    { a: 7, b: 3, snapT: .82 }, { a: 8, b: 4, snapT: .85 }, { a: 7, b: 5, snapT: .87 },
    { a: 8, b: 6, snapT: .89 }, { a: 9, b: 7, snapT: .91 }
  ].map(s => ({ ...s, yFrac: .35 + slimeRand() * .3 }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const sea = pulse(t, .04, .20, .88, .99);
    light(back, 0, 140, 520, 180, sea * .46, false);
    light(back, 0, -40, 260, 220, sea * .34, true);

    // 暗潮涟漪
    for (let j = 0; j < 4; j++) {
      const rq = ((t * 1.3 + j * .25) % 1);
      arc(front, 0, 215, 90 + rq * 480, 18 + rq * 54, 0, tau, j % 2 ? '#8b5cf6' : sub, 2.2 - 1.4 * rq, (1 - rq) * sea * .65);
    }

    // 粘稠青白「黏连丝」跨接触须之间，尾幕逐根断开回缩！
    const slimeVis = pulse(t, .32, .44, .92, .99);
    if (slimeVis > 0) {
      front.save();
      slimeSpecs: for (const sl of slimes) {
        const tA = tentSpecs[sl.a], tB = tentSpecs[sl.b];
        const riseA = ramp(tA.delay, tA.delay + .22, t);
        const riseB = ramp(tB.delay, tB.delay + .22, t);
        if (riseA < .5 || riseB < .5) continue;
        const ax = tA.x + Math.sin(t * 7 + tA.x * .02) * 26;
        const bx = tB.x + Math.sin(t * 7 + tB.x * .02) * 26;
        const ay = lerp(340, 110, riseA) - 180 * sl.yFrac * tA.s;
        const by = lerp(340, 110, riseB) - 180 * sl.yFrac * tB.s;
        const snapQ = clamp((t - sl.snapT) / .08);

        if (snapQ <= .01) {
          front.strokeStyle = 'rgba(149, 240, 210, .68)';
          front.lineWidth = 2.0 * slimeVis;
          front.beginPath();
          front.moveTo(ax, ay);
          front.quadraticCurveTo((ax + bx) * .5, (ay + by) * .5 + 52, bx, by);
          front.stroke();
        } else if (snapQ < 1) {
          // 断开两截回弹滴落
          front.strokeStyle = 'rgba(149, 240, 210, .68)';
          front.lineWidth = 1.8 * (1 - snapQ);
          front.beginPath();
          front.moveTo(ax, ay);
          front.lineTo(lerp(ax, (ax + bx) * .5, .4 * (1 - snapQ)), ay + snapQ * 38);
          front.moveTo(bx, by);
          front.lineTo(lerp(bx, (ax + bx) * .5, .4 * (1 - snapQ)), by + snapQ * 38);
          front.stroke();
        }
      }
      front.restore();
    }

    // 浮升幽绿紫渊气泡与飞墨
    for (const { i, u, v, w, z } of pool) {
      if (!sea) continue;
      const px = -580 + u * 1160 + Math.sin(t * 5 + z * 9) * 26;
      const py = 240 - ((v + t * (.22 + w * .26)) % 1) * 520;
      spark(px, py, 0, -10 * z, 1.0 + z * 2.0, sea * (.28 + .44 * w), z > .55);
    }
  });

  return t => {
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    const open = ramp(.04, .26, t);
    put(starSeal, `translate(0 -52) rotate(${(t * 26).toFixed(1)}) scale(${(.65 + .4 * open).toFixed(2)})`, (pulse(t, .04, .18, .80, .96) * .78).toFixed(3));
    put(book, `translate(0 ${lerp(20, 148, ramp(.04, .24, t)).toFixed(1)}) scale(${lerp(.92, 1.45, ramp(.04, .28, t)).toFixed(2)})`,
      pulse(t, .02, .16, .84, .96).toFixed(3));

    // 邪眼逐只眨眼睁开
    eyes.forEach((eg, i) => {
      const eo = pulse(t, .18 + i * .035, .26 + i * .035, .74, .88);
      put(eg, `translate(${eyesData[i][0]} ${eyesData[i][1]}) scale(${eyesData[i][2]} ${(eo * eyesData[i][2]).toFixed(2)})`, (eo * .92).toFixed(3));
    });

    // 10 条触须错层异步破浪翻起 → 尾幕下沉
    for (const sp of tentSpecs) {
      const rise = ramp(sp.delay, sp.delay + .22, t);
      const sink = ramp(.80 + (2 - sp.depth) * .03, .98, t);
      const sway = Math.sin(t * 8.5 + sp.x * .02) * 9;
      const y = lerp(420, 195 + (2 - sp.depth) * 18, rise * (1 - sink));
      put(sp.node, `translate(${sp.x} ${y.toFixed(1)}) rotate(${(sp.tilt + sway).toFixed(1)}) scale(${(sp.flip * sp.s).toFixed(2)} ${sp.s.toFixed(2)})`,
        pulse(t, sp.delay, sp.delay + .08, .86, .99).toFixed(3));
    }

    const waveBob = Math.sin(t * 5) * 6;
    put(tideWave, `translate(0 ${waveBob.toFixed(1)})`);
    put(tideRim, `translate(0 ${waveBob.toFixed(1)})`);
    return pass?.(t) ?? 0;
  };
}
