import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 018 · 咒腕哈桑 · 妄想心音（Zabaniya）。
// 5.6s 对标分镜（黑色指影从角落沿弧探入 → 一枚红色虚像被指节围住 → 虚像压成一点，瞬间熄灭）：
// 1. 0.00–0.22 绯红虚像：紫黑荒漠死寂雾霭中，一枚半透明折面晶体绯红以太核心随双搏心跳悬浮中央（告别卡通爱心！）。
// 2. 0.18–0.54 鬼指合围：5 根分段弯折、缠绕泛白绷带与紫红咒脉、尖端生弯钩利爪的漆黑咒腕鬼指**自外角沿弧线缓缓潜行合围**。
// 3. 0.54–0.78 压成一点与瞬间熄灭：五指猛然攥紧将虚像压缩至刺眼手术针尖一点 → t=0.580 瞬间熄灭！迸出 source-over 漆黑魔烟、断绷带飘带与熄灭血烬。
// 4. 0.78–1.00 死寂暗烟：咒雾沉入空无一物的黑夜。
const defaults = { id: 'hassan_zabaniya', mainColor: '#7209B7', subColor: '#FF2A5F', durationMs: 5600 };
const tau = Math.PI * 2;
const crushAt = .58;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawZabaniya);
}

function shake(t) {
  if (t < crushAt || t >= crushAt + .22) return { sx: 0, sy: 0 };
  const amp = 14.5 * (1 - (t - crushAt) / .22) ** 1.5;
  return {
    sx: Math.sin(t * 276) * amp,
    sy: Math.cos(t * 240 + .7) * amp
  };
}

// 精雕分段弯曲漆黑咒腕鬼指（缠带 + 紫红魔脉 + 弯钩血爪）
function makeCursedFinger(fx, parent, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 近端粗掌指节
  path(g, 'M-20 -24 Q100 -28 210 -16 L210 16 Q100 22 -20 24 Z', { fill: '#0b0310', stroke: main, 'stroke-width': 2.0 });
  // 中指节略微向内勾弯
  path(g, 'M202 -15 Q265 -14 316 -4 L310 12 Q260 12 202 15 Z', { fill: '#07020a', stroke: main, 'stroke-width': 1.8 });
  // 泛白咒腕绷带斜缠
  for (let k = 0; k < 6; k++) {
    const bx = 42 + k * 42;
    add(g, 'line', { x1: bx, y1: -18, x2: bx + 16, y2: 14, stroke: '#e2d4f0', 'stroke-width': 3.2, opacity: .62 });
    add(g, 'line', { x1: bx + 8, y1: -17, x2: bx + 20, y2: 13, stroke: '#5a189a', 'stroke-width': 1.4, opacity: .82 });
  }
  // 猩红咒脉沿指背延伸
  path(g, 'M10 0 Q120 -6 218 -2 Q272 2 312 4', { stroke: sub, 'stroke-width': 1.8, fill: 'none', opacity: .88 });
  // 尖锐弯钩黑红鬼爪
  path(g, 'M308 -8 Q348 -8 374 14 Q342 14 304 12 Z', { fill: '#1a020c', stroke: sub, 'stroke-width': 1.5 });
  path(g, 'M312 -4 Q346 -2 368 12', { stroke: '#ffccd5', 'stroke-width': 1.2, fill: 'none' });
  return g;
}

function drawZabaniya(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-zb-sky`, cx: .5, cy: .5, r: .80 });
  [[0, '#2a0634', .92], [.52, '#12021a', .96], [1, '#040008', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const coreG = add(defs, 'radialGradient', { id: `${prefix}-zb-core`, cx: .42, cy: .38, r: .68 });
  [[0, '#ffe5ec'], [.35, '#ff2a5f'], [.78, '#7a0624'], [1, '#26010c']]
    .forEach(([off, col]) => add(coreG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-zb-sky)`, opacity: 0 });

  // 诅咒荒漠星阵
  const seal = group(root);
  ring(seal, 168, main, 2.0, '24 12');
  ring(seal, 128, sub, 1.3, '6 8');
  for (let i = 0; i < 8; i++) {
    path(group(seal, `rotate(${i * 45})`), 'M0 -128 L9 -146 0 -168 -9 -146 Z', { fill: sub, opacity: .72 });
  }

  // 半透明多面晶化绯红以太核心（绝非卡通爱心！）
  const core = group(root);
  path(core, 'M0 -84 L48 -28 L38 42 L0 86 L-38 42 L-48 -28 Z',
    { fill: `url(#${prefix}-zb-core)`, stroke: '#ffccd5', 'stroke-width': 1.8 });
  // 内部切面与动脉脉络
  path(core, 'M0 -84 L0 86 M-48 -28 L48 -28 M-38 42 L38 42 M-48 -28 L0 0 L48 -28 M-38 42 L0 0 L38 42',
    { stroke: '#ffb3c6', 'stroke-width': 1.1, opacity: .72, fill: 'none' });
  add(core, 'ellipse', { cx: 0, cy: -8, rx: 14, ry: 20, fill: '#fff0f3', opacity: .88 });

  // 5 根鬼指配置（从外角沿弧线缓缓收拢围住核心）
  const fingerSpecs = [
    { startAng: -148, endAng: -132, startDist: 660, endDist: 382 },
    { startAng: -82,  endAng: -92,  startDist: 640, endDist: 378 },
    { startAng: -22,  endAng: -32,  startDist: 660, endDist: 384 },
    { startAng: 38,   endAng: 26,   startDist: 660, endDist: 382 },
    { startAng: 162,  endAng: 148,  startDist: 670, endDist: 386 }
  ].map(sp => ({ ...sp, node: makeCursedFinger(fx, root, main, sub) }));

  // 断绷带飘带数据
  const bRand = randomSource((opts.seed ?? 137) + 1818);
  const strips = Array.from({ length: 14 }, () => ({
    ang: bRand() * tau, spd: 180 + bRand() * 290, len: 36 + bRand() * 44
  }));

  // 极短暗红反差闪光（0.592 前清净！）
  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#140008', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ffccd5', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const alive = 1 - ramp(crushAt - .01, crushAt + .02, t);
    light(back, 0, 0, 230, 230, pulse(t, .04, .18, crushAt, crushAt + .04) * .56 * alive, false);

    // 压成一点的瞬间耀斑（0.53..0.58）
    const pinQ = pulse(t, .50, .565, crushAt, crushAt + .02);
    if (pinQ > 0) {
      light(front, 0, 0, 120 * pinQ + 14, 120 * pinQ + 14, pinQ * .98, true);
    }

    // 瞬间熄灭：爆裂暗烟 + 断绷带飘带 + 3 道暗紫冲击环
    const cq = (t - crushAt) / .38;
    if (cq > 0 && cq < 1) {
      for (let j = 0; j < 3; j++) {
        const rq = clamp((t - crushAt - j * .036) / .24);
        if (rq <= 0 || rq >= 1) continue;
        arc(front, 0, 0, 24 + 310 * Math.sqrt(rq), 24 + 310 * Math.sqrt(rq), 0, tau,
          j === 0 ? '#ff2a5f' : main, 3.8 - 2.4 * rq, (1 - rq) ** 1.3);
      }

      front.save();
      front.globalCompositeOperation = 'source-over';
      // 翻滚魔烟团
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * tau + .2;
        const r = 38 + cq * 215;
        const rad = 58 + (k % 3) * 22;
        const sg = front.createRadialGradient(Math.cos(a) * r, Math.sin(a) * r, 4, Math.cos(a) * r, Math.sin(a) * r, rad);
        sg.addColorStop(0, `rgba(10, 2, 18, ${(1 - cq) * .90})`);
        sg.addColorStop(.6, `rgba(48, 6, 36, ${(1 - cq) * .45})`);
        sg.addColorStop(1, 'rgba(10, 2, 18, 0)');
        front.fillStyle = sg;
        front.beginPath(); front.arc(Math.cos(a) * r, Math.sin(a) * r, rad, 0, tau); front.fill();
      }
      // 飞散断裂咒布
      for (const st of strips) {
        const rx = Math.cos(st.ang) * cq * st.spd;
        const ry = Math.sin(st.ang) * cq * st.spd;
        front.strokeStyle = '#d8c4e8';
        front.lineWidth = 3.2 * (1 - cq * .5);
        front.globalAlpha = (1 - cq) * .85;
        front.beginPath();
        front.moveTo(rx, ry);
        front.quadraticCurveTo(rx - Math.sin(st.ang) * 16, ry + Math.cos(st.ang) * 16,
          rx - Math.cos(st.ang) * st.len, ry - Math.sin(st.ang) * st.len);
        front.stroke();
      }
      front.restore();
    }

    for (const { i, u, v, w, z, c, s } of pool) {
      if (cq > 0 && cq < 1) {
        const q = (t - crushAt - u * .06) / (.18 + v * .22);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (60 + 340 * z);
        spark(c * d, s * d, -c * 24 * (1 - q), -s * 24 * (1 - q), 1.1 + v * 2.0, (1 - q) * .90, w > .45);
      } else if (t < crushAt && i % 3 === 0) {
        const r = 120 + u * 290;
        const a = v * tau + t * 1.4;
        spark(Math.cos(a) * r, Math.sin(a) * r, 0, -8, .9 + z * 1.5, pulse(t, .06, .18, crushAt - .02, crushAt) * .48, w > .5);
      }
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));

    const hb = 1 + .16 * Math.sin(t * 28) ** 6;
    const compress = ramp(.48, crushAt, t);
    const extinct = 1 - ramp(crushAt - .005, crushAt + .018, t);

    put(seal, `rotate(${(t * 32).toFixed(1)}) scale(${(.72 + .34 * ramp(.04, .22, t) - .28 * compress).toFixed(2)})`,
      (pulse(t, .04, .18, .66, .84) * (1 - .4 * ramp(crushAt, .8, t))).toFixed(3));
    // 核心被压缩成一个极小针尖点，于 crushAt 瞬间熄灭！
    put(core, `scale(${(hb * lerp(1.0, .06, compress ** 1.4)).toFixed(3)})`, (pulse(t, .05, .18, crushAt, crushAt + .01) * extinct).toFixed(3));

    // 5 根鬼指沿弧线潜入合围 → 攥紧压灭 → 微微弹退消失
    const approach = ramp(.14, .49, t);
    const clench = ramp(.49, crushAt, t);
    const retreat = ramp(crushAt + .04, .86, t);
    fingerSpecs.forEach(sp => {
      const ang = lerp(sp.startAng, sp.endAng, approach);
      const rad = ang * Math.PI / 180;
      const dist = lerp(sp.startDist, sp.endDist, approach) - clench * 38 + retreat * 145;
      put(sp.node, `translate(${(Math.cos(rad) * dist).toFixed(1)} ${(Math.sin(rad) * dist).toFixed(1)}) rotate(${(ang + 180).toFixed(1)})`,
        pulse(t, .12, .22, .74, .92).toFixed(3));
    });

    darkFlash.setAttribute('opacity', (pulse(t, crushAt - .004, crushAt + .001, crushAt + .005, crushAt + .008) * .56).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, crushAt + .001, crushAt + .004, crushAt + .008, crushAt + .012) * .46).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
