import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 赫拉克勒斯 · 射杀百头（Nine Lives）。
// 6.0s 狂暴重刃演出：
// 1. 0.00–0.16 斧剑起势：熔岩黑曜暗幕，古老十二试炼裂石刻环亮起赤金脉纹，精雕巨大石造斧剑沉入画面。
// 2. 0.16–0.59 八连狂斩：8 道角度迥异的剃刀锥形炽红重斩弧以递增速度连续撕裂中心（震屏渐强 6 → 13），迸射灼热火星。
// 3. 0.58–0.84 第九终击 · 崩山碎地：t=0.600 巨型斧剑正面重劈入 (18, 22)，爆发地震级震屏（18.5）、12 道熔岩地裂、44 块翻转暗黑玄武岩巨砾、5 重猩红金边冲击波与冲天岩浆火柱！
// 4. 0.84–1.00 热纹封回：炽热裂石逐段冷却闭合。
const defaults = { id: 'heracles_nine_lives', mainColor: '#C9184A', subColor: '#FFB3C1', durationMs: 6000 };
const tau = Math.PI * 2;
const cx = 18, cy = 22;
const strikes = [
  { deg: -158, at: .170 }, { deg: -24, at: .230 }, { deg: 132, at: .290 },
  { deg: -90,  at: .345 }, { deg: 14,  at: .395 }, { deg: 166, at: .440 },
  { deg: -48,  at: .480 }, { deg: 76,  at: .515 }, { deg: -12, at: .600, final: true }
];
const finalAt = strikes[8].at;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawNineLives);
}

function shake(t) {
  let amp = 0;
  strikes.forEach((s, i) => {
    const dur = s.final ? .26 : .055;
    if (t >= s.at && t < s.at + dur) {
      const peak = s.final ? 18.5 : (5.5 + i * 1.0);
      const a = peak * (1 - (t - s.at) / dur) ** 1.45;
      if (a > amp) amp = a;
    }
  });
  if (amp < .06) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 272) * .64 + Math.cos(t * 418) * .36) * amp,
    sy: (Math.cos(t * 238 + .7) * .6 + Math.sin(t * 365) * .4) * amp
  };
}

// 精雕巨型石造斧剑（厚重崩缺的巨大古希腊暗石巨剑 slab，带熔岩裂脉与灼亮斜刃）
function makeAxeSword(fx, parent, stoneFill) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 粗犷暗铁重柄与巨型配重石球
  path(g, 'M-15 -268 L15 -268 L11 -242 L-11 -242 Z', { fill: '#2a1016', stroke: '#ffb3c1', 'stroke-width': 1.4 });
  path(g, 'M-11 -244 L11 -244 L13 -140 L-13 -140 Z', { fill: '#18080c', stroke: '#ff758f', 'stroke-width': 1.3 });
  for (let i = 0; i < 6; i++) {
    add(g, 'line', { x1: -12, y1: -234 + i * 16, x2: 12, y2: -224 + i * 16, stroke: '#9e2a42', 'stroke-width': 2.6 });
  }
  // 宽厚角铁护颈块
  path(g, 'M-56 -144 L56 -144 L48 -114 L-48 -114 Z', { fill: '#220b12', stroke: '#ff90a8', 'stroke-width': 1.6 });
  // 厚重崩缺斧剑巨石刃体（左侧暗面 + 右侧熔热切面）
  path(g, 'M-46 -114 L46 -114 L58 -68 L40 -52 L54 -14 L38 22 L0 58 L-38 20 L-52 -22 L-38 -42 L-56 -78 Z',
    { fill: stoneFill, stroke: '#ff758f', 'stroke-width': 2.2, 'stroke-linejoin': 'bevel' });
  path(g, 'M4 -114 L46 -114 L58 -68 L40 -52 L54 -14 L38 22 L0 58 Z',
    { fill: '#4a1826', opacity: .72 });
  // 内部狂野熔岩龟裂纹（多分支）
  path(g, 'M-6 -108 L-14 -72 L8 -38 L-8 -4 L4 34 L0 54',
    { stroke: '#ff2e55', 'stroke-width': 4.2, fill: 'none', 'stroke-linejoin': 'round' });
  path(g, 'M-6 -108 L-14 -72 L8 -38 L-8 -4 L4 34',
    { stroke: '#ffd166', 'stroke-width': 1.8, fill: 'none', 'stroke-linejoin': 'round' });
  path(g, 'M-14 -72 L-36 -62 M8 -38 L34 -44 M-8 -4 L-32 4 M8 -2 L32 10',
    { stroke: '#ff4d6d', 'stroke-width': 2.2, fill: 'none' });
  // 灼白锋刃高光
  path(g, 'M46 -114 L58 -68 L40 -52 L54 -14 L38 22 L0 58',
    { stroke: '#fff2f5', 'stroke-width': 2.6, fill: 'none' });
  return g;
}

function drawNineLives(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-nl-sky`, cx: .52, cy: .54, r: .80 });
  [[0, '#360814', .92], [.50, '#1a030a', .96], [1, '#060103', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const stoneGrad = add(defs, 'linearGradient', { id: `${prefix}-nl-stone`, x1: 0, y1: 0, x2: 1, y2: 1 });
  [[0, '#381e24'], [.5, '#1d0e14'], [1, '#0e060a']].forEach(([off, col]) => add(stoneGrad, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-nl-sky)`, opacity: 0 });

  // 十二试炼古石刻环（首幕 & 尾幕）
  const laborsRing = group(root);
  ring(laborsRing, 210, '#802034', 3.0, '42 14');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau;
    add(laborsRing, 'circle', { cx: (Math.cos(a) * 210).toFixed(1), cy: (Math.sin(a) * 210).toFixed(1), r: 6.5, fill: main, stroke: '#ffd6e0', 'stroke-width': 1.2 });
  }

  // 12 道熔岩地裂
  const fissures = group(root);
  const fRand = randomSource((opts.seed ?? 137) + 909);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau + (fRand() - .5) * .22;
    const maxLen = 200 + fRand() * 290;
    let d = 'M0 0';
    for (let s = 1; s <= 5; s++) {
      const f = s / 5, jit = (fRand() - .5) * 34;
      d += ` L${(Math.cos(a) * maxLen * f - Math.sin(a) * jit).toFixed(1)} ${((Math.sin(a) * maxLen * f + Math.cos(a) * jit) * .28).toFixed(1)}`;
    }
    path(fissures, d, { stroke: main, 'stroke-width': 7.5, 'stroke-linecap': 'round', opacity: .88 });
    path(fissures, d, { stroke: '#ffb84d', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: .85 });
    path(fissures, d, { stroke: '#fff6f0', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .96 });
  }

  // 9 道锥形狂暴重斩光弧
  const slashes = strikes.map(s => {
    const g = group(root, `translate(${cx} ${cy}) rotate(${s.deg})`);
    const len = s.final ? 620 : 440;
    const w = s.final ? 42 : 20;
    path(g, `M${-len} 0 Q0 ${-w * 1.4} ${len} 0 Q0 ${w * 1.4} ${-len} 0 Z`, { fill: s.final ? '#ff2a55' : main, opacity: .86 });
    path(g, `M${-len * .94} 0 Q0 ${-w * .5} ${len * .94} 0 Q0 ${w * .5} ${-len * .94} 0 Z`, { fill: '#fff0f3' });
    return { ...s, node: g };
  });

  // 精雕巨型斧剑
  const axeSword = makeAxeSword(fx, root, `url(#${prefix}-nl-stone)`, sub);

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#140006', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ffe5ec', opacity: 0 });

  const rRand = randomSource((opts.seed ?? 137) + 9001);
  const rocks = Array.from({ length: 44 }, () => ({
    vx: (rRand() - .5) * 900,
    vy: -(240 + rRand() * 480),
    sz: 6 + rRand() * 16,
    rot: rRand() * tau,
    spin: (rRand() - .5) * 12,
    delay: rRand() * .07
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 前 8 击瞬闪
    for (const s of strikes) {
      if (s.final) continue;
      const sq = (t - s.at) / .13;
      if (sq > 0 && sq < 1) light(front, cx, cy, 135, 95, (1 - sq) * .85, true);
    }

    // 第 9 击崩山碎地爆发
    const fq = (t - finalAt) / .42;
    if (fq > 0 && fq < 1) {
      light(back, cx, cy, 480, 290, (1 - fq) * .84, false);
      light(front, cx, cy, 340, 190, (1 - fq) * .94, true);

      // 冲天火山熔炎柱
      const colH = 380 * Math.sin(Math.min(1, fq * 1.4) * Math.PI * .5);
      const colW = 140 * (1 - fq * .4);
      const colG = front.createLinearGradient(cx, cy, cx, cy - colH);
      colG.addColorStop(0, `rgba(255, 224, 180, ${(1 - fq) * .78})`);
      colG.addColorStop(.5, `rgba(218, 24, 74, ${(1 - fq) * .56})`);
      colG.addColorStop(1, 'rgba(201, 24, 74, 0)');
      front.fillStyle = colG;
      front.beginPath();
      front.moveTo(cx - colW * .7, cy); front.lineTo(cx - colW * .35, cy - colH);
      front.lineTo(cx + colW * .35, cy - colH); front.lineTo(cx + colW * .7, cy);
      front.closePath(); front.fill();

      for (let j = 0; j < 5; j++) {
        const rq = clamp((t - finalAt - j * .032) / .24);
        if (rq <= 0 || rq >= 1) continue;
        const rad = 46 + 480 * Math.sqrt(rq);
        arc(front, cx, cy, rad, rad * .24, 0, tau, j % 2 ? '#ffd166' : main, 4.6 - 3 * rq, (1 - rq) ** 1.18);
      }

      // 44 块翻转暗黑玄武岩巨砾
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const rk of rocks) {
        const q = (t - finalAt - rk.delay) / .42;
        if (q <= 0 || q >= 1) continue;
        const rx = cx + rk.vx * q, ry = cy + rk.vy * q + .5 * 580 * q * q;
        const sz = rk.sz * (1 - q * .38);
        front.save();
        front.translate(rx, ry);
        front.rotate(rk.rot + q * rk.spin);
        front.globalAlpha = ramp(0, .05, q) * (1 - q) * .96;
        front.fillStyle = '#1b070c';
        front.strokeStyle = '#ff98ab';
        front.lineWidth = 1.2;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .74, -sz * .18); front.lineTo(sz * .32, sz * .86); front.lineTo(-sz * .65, sz * .26);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 爆散火星
    for (const { i, u, v, w, z, c, s } of pool) {
      if (fq > 0 && fq < 1) {
        const q = (t - finalAt - u * .08) / (.16 + v * .24);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (95 + 430 * z);
        spark(cx + c * d, cy - Math.abs(s) * d * .75 + q * q * 165, -c * 32 * (1 - q), Math.abs(s) * 26 * (1 - q),
          1.3 + v * 2.4, ramp(0, .06, q) * (1 - q) * .95, w > .4);
      } else if (t > .15 && t < finalAt && i % 4 === 0) {
        const px = cx + (u - .5) * 440, py = cy + (v - .5) * 280;
        spark(px, py, c * 18, s * 18, 1.0 + z * 1.6, .48 * w, z > .5);
      }
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(laborsRing, `translate(${cx} ${cy}) rotate(${(t * 20).toFixed(1)}) scale(${(.8 + .25 * ramp(0, .2, t)).toFixed(2)})`,
      (pulse(t, .02, .14, .56, .66) * .72).toFixed(3));

    put(fissures, `translate(${cx} ${cy}) scale(${(.65 + .45 * ramp(finalAt, finalAt + .08, t)).toFixed(2)})`,
      pulse(t, finalAt, finalAt + .015, .84, .99).toFixed(3));

    for (const s of slashes) {
      const a = pulse(t, s.at - .012, s.at + .012, s.final ? .72 : s.at + .08, s.final ? .88 : s.at + .18);
      put(s.node, `translate(${cx} ${cy}) rotate(${s.deg}) scale(${(.4 + .65 * ramp(s.at - .012, s.at + .035, t)).toFixed(2)} ${(.5 + .5 * a).toFixed(2)})`, a.toFixed(3));
    }

    // 斧剑重劈动作（0.06 沉入 → 0.55 高举蓄力 → 0.60 垂直劈砸入地！）
    const dropIn = ramp(finalAt - .05, finalAt, t);
    const axeVis = pulse(t, .04, .14, .84, .95);
    const axeX = t < finalAt - .05 ? lerp(-190, -110, ramp(.04, .52, t)) : lerp(-110, cx, dropIn);
    const axeY = t < finalAt - .05 ? lerp(-180, -210, ramp(.04, .52, t)) : lerp(-280, cy - 12, dropIn);
    const axeDeg = t < finalAt - .05 ? -28 : lerp(-48, -8, dropIn);
    put(axeSword, `translate(${axeX.toFixed(1)} ${axeY.toFixed(1)}) rotate(${axeDeg.toFixed(1)}) scale(${t >= finalAt - .05 ? '1.28' : '1.08'})`, axeVis.toFixed(3));

    // 极短反差闪光（0.614 前清净！）
    darkFlash.setAttribute('opacity', (pulse(t, finalAt - .005, finalAt + .001, finalAt + .004, finalAt + .006) * .56).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, finalAt + .001, finalAt + .004, finalAt + .008, finalAt + .013) * .48).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
