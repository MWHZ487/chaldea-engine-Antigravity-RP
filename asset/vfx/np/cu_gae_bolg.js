import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 011 · 库·丘林 · 刺穿死棘之枪（Gáe Bolg）。
// 5.6s 对标 R1 分镜（红点锁定 → 细刺反向追到枪尖停两帧 → 折返线由粗变细）五幕精雕重制：
// 1. 0.00–0.22 红点锁定：深血夜幕，手术级凯尔特卢恩红靶锁定心脏要害（心跳双搏），死棘魔枪低位架势显现。
// 2. 0.20–0.475 因果倒追与顿拍定格：10 段锯齿猩红因果闪电与倒刺棘影自要害逆流追回枪尖 → 2 帧暗红黑高反差定格凝滞！
// 3. 0.475–0.54 血枪贯穿：魔枪沿反常弯曲因果轨迹突破音障疾射（4 重血色音爆锥 + 暗红尾迹），t=0.520 贯心透出。
// 4. 0.52–0.82 死棘绽裂：16 枝锋利黑曜猩红倒刺荆棘自要害炸裂展开、5 重血色冲击环、黑红碎屑与分叉血雷；锯齿因果线收紧拉直并由粗渐细。
// 5. 0.80–1.00 折返余痕：荆棘化作升腾血烬，唯留发丝般猩红因果折返线最后熄灭。
const defaults = { id: 'cu_gae_bolg', mainColor: '#D90429', subColor: '#FF758F', durationMs: 5600 };
const tau = Math.PI * 2;
const spearStart = { x: -390, y: 120 };
const heartPt = { x: 290, y: -18 };
const dx = heartPt.x - spearStart.x, dy = heartPt.y - spearStart.y;
const baseAng = Math.atan2(dy, dx), baseDeg = baseAng * 180 / Math.PI;
const strike = .52;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGaeBolg);
}

// 锁步震屏（因果拉扯微颤 + 穿刺重震）
function shake(t) {
  let amp = 0;
  if (t >= .34 && t < .44) {
    amp = 2.4 * pulse(t, .34, .39, .42, .44);
  }
  if (t >= strike && t < strike + .24) {
    amp = Math.max(amp, 17.0 * (1 - (t - strike) / .24) ** 1.45);
  }
  if (amp < .06) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 278) * .62 + Math.sin(t * 421 + 1.1) * .38) * amp,
    sy: (Math.cos(t * 242 + .6) * .58 + Math.sin(t * 363 + 2.2) * .42) * amp
  };
}

// 二次因果偏折曲线（打破直线飞行常识，体现「先果后因、必中改道」！）
function curvePt(u) {
  const cX = -40, cY = -128;
  const inv = 1 - u;
  return {
    x: inv * inv * spearStart.x + 2 * inv * u * cX + u * u * heartPt.x,
    y: inv * inv * spearStart.y + 2 * inv * u * cY + u * u * heartPt.y
  };
}
function curveAng(u) {
  const cX = -40, cY = -128;
  const tx = 2 * (1 - u) * (cX - spearStart.x) + 2 * u * (heartPt.x - cX);
  const ty = 2 * (1 - u) * (cY - spearStart.y) + 2 * u * (heartPt.y - cY);
  return Math.atan2(ty, tx);
}

// 精雕魔枪 Gáe Bolg（倒刺死棘双面折光绯红枪头 + 暗红绑革长杆 + 尖刺尾椎）
function makeGaeBolgSpear(fx, parent, shaftFill, bladeFill, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);

  // 尾部尖刺配重
  path(g, 'M-342 0 L-314 -9 L-304 0 L-314 9 Z', { fill: '#2c040c', stroke: sub, 'stroke-width': 1.1 });
  // 暗红长杆 + 斜绑革纹
  path(g, 'M-312 -5.5 L-42 -6.5 L-42 6.5 L-312 5.5 Z', { fill: shaftFill, stroke: '#ff4d6d', 'stroke-width': .9 });
  for (let i = 0; i < 11; i++) {
    const lx = -290 + i * 21;
    add(g, 'line', { x1: lx, y1: -5.5, x2: lx + 9, y2: 5.5, stroke: '#7a0a1e', 'stroke-width': 2.0, opacity: .88 });
    add(g, 'line', { x1: lx + 9, y1: -5.5, x2: lx, y2: 5.5, stroke: '#ff758f', 'stroke-width': .9, opacity: .55 });
  }
  // 骨红铭文枪颈箍环
  path(g, 'M-52 -10 L-40 -14 L-34 0 L-40 14 L-52 10 Z', { fill: '#3d0510', stroke: '#ffd6e0', 'stroke-width': 1.1 });
  path(g, 'M-34 -8 L-18 -16 L-12 0 L-18 16 L-34 8 Z', { fill: '#68061a', stroke: sub, 'stroke-width': 1.1 });

  // 4 根凶戾向后钩弯的死棘倒刺（上下两对！）
  const barbs = [
    'M16 -6 L-28 -36 L-8 -10 Z',
    'M16 6 L-28 36 L-8 10 Z',
    'M66 -5 L26 -29 L44 -7 Z',
    'M66 5 L26 29 L44 7 Z'
  ];
  for (const d of barbs) {
    path(g, d, { fill: '#220209', stroke: '#ff4d6d', 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
    path(g, d, { fill: main, opacity: .42 });
  }

  // 双面折光锯齿中央枪刃（上半受光绯红，下半暗黑铁红，尖端白热！）
  path(g, 'M-14 -12 L26 -14 L68 -11 L156 0 L-14 0 Z', { fill: bladeFill, stroke: '#ffccd5', 'stroke-width': 1.2 });
  path(g, 'M-14 12 L26 14 L68 11 L156 0 L-14 0 Z', { fill: '#2e020a', stroke: main, 'stroke-width': 1.1 });
  // 枪刃中央血脉光脊与锋利亮边
  path(g, 'M-10 0 L152 0', { stroke: '#fff0f3', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  path(g, 'M-10 -10 L26 -12 L68 -9 L154 0', { stroke: '#ffffff', 'stroke-width': 1.1, opacity: .78 });
  // 螺旋卢恩环
  path(g, 'M2 -16 Q10 0 2 16 M46 -13 Q54 0 46 13', { stroke: '#ffd1dc', 'stroke-width': 1.1, opacity: .75, fill: 'none' });
  return g;
}

// 16 枝黑曜猩红爆裂倒刺荆棘
function makeThornBurst(fx, parent, main, sub, seed) {
  const { group, path } = fx;
  const g = group(parent);
  const rand = randomSource(seed);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * tau + (rand() - .5) * .16;
    const isMajor = i % 2 === 0;
    const len = isMajor ? (185 + rand() * 88) : (115 + rand() * 72);
    const bend = (rand() - .5) * 44;
    const tg = group(g, `rotate(${(a * 180 / Math.PI).toFixed(1)})`);
    const baseW = isMajor ? 10.5 : 6.2;
    // 尖锐锥形黑曜主棘
    path(tg, `M0 ${-baseW} Q${(len * .48).toFixed(1)} ${(bend - baseW * .5).toFixed(1)} ${len.toFixed(1)} 0 Q${(len * .48).toFixed(1)} ${(bend + baseW * .5).toFixed(1)} 0 ${baseW} Z`,
      { fill: '#190208', stroke: isMajor ? sub : main, 'stroke-width': isMajor ? 1.5 : 1.0 });
    // 棘脊猩红灼痕
    path(tg, `M0 0 Q${(len * .48).toFixed(1)} ${bend.toFixed(1)} ${len.toFixed(1)} 0`,
      { stroke: isMajor ? '#ffccd5' : main, 'stroke-width': isMajor ? 2.2 : 1.2, fill: 'none', opacity: .92 });
    // 两侧小倒刺
    for (let k = 1; k <= (isMajor ? 3 : 2); k++) {
      const f = .22 + k * .22;
      const bx = len * f;
      const by = 2 * (1 - f) * f * bend;
      const dir = (k + i) % 2 ? -1 : 1;
      path(tg, `M${(bx - 5).toFixed(1)} ${by.toFixed(1)} L${(bx - 16).toFixed(1)} ${(by + dir * (16 + rand() * 12)).toFixed(1)} L${(bx + 7).toFixed(1)} ${by.toFixed(1)} Z`,
        { fill: '#22020a', stroke: sub, 'stroke-width': .9 });
    }
  }
  return g;
}

function drawGaeBolg(fx) {
  const { scene, svg, group, path, add, ring, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-gb-sky`, cx: .68, cy: .46, r: .80 });
  [[0, '#360410', .92], [.44, '#1a0208', .95], [1, '#050104', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const shaftGrad = add(defs, 'linearGradient', { id: `${prefix}-gb-shaft`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#8e0a24'], [.4, '#420310'], [1, '#180106']].forEach(([off, col]) => add(shaftGrad, 'stop', { offset: off, 'stop-color': col }));
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-gb-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#5a0214'], [.48, '#d90429'], [.86, '#ff4d6d'], [1, '#fff0f3']].forEach(([off, col]) => add(bladeGrad, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-gb-sky)`, opacity: 0 });

  // 远景微弱血雾斜光带
  const mistGroup = group(root);
  for (let i = 0; i < 4; i++) {
    path(mistGroup, `M-680 ${-260 + i * 165} L680 ${-360 + i * 175} L680 ${-270 + i * 175} L-680 ${-165 + i * 165} Z`,
      { fill: '#5e0618', opacity: .10 + (i % 2) * .05 });
  }

  // 手术级凯尔特卢恩红靶（绝非卡通爱心！）
  const target = group(root);
  const tOuter = group(target);
  ring(tOuter, 88, main, 2.2, '26 12 6 12');
  ring(tOuter, 62, sub, 1.4, '8 6');
  const tInner = group(target);
  ring(tInner, 36, '#ffccd5', 1.8);
  // 4 把向内收束的十字狙击刃
  for (let i = 0; i < 4; i++) {
    const cg = group(tInner, `rotate(${i * 90})`);
    path(cg, 'M-4 -116 L4 -116 L0 -46 Z', { fill: main, stroke: '#ffe0e6', 'stroke-width': .9 });
    path(cg, 'M-14 -72 L0 -80 L14 -72', { stroke: sub, 'stroke-width': 1.5, fill: 'none' });
  }
  const vitalDot = add(target, 'circle', { r: 8, fill: '#ffffff', stroke: main, 'stroke-width': 3.5 });

  // 锯齿因果折返线（10 段，严格从 heartPt 倒追至枪尖）
  const sRand = randomSource((opts.seed ?? 137) + 1107);
  const spearTipInit = {
    x: spearStart.x + Math.cos(baseAng) * 145,
    y: spearStart.y + Math.sin(baseAng) * 145
  };
  const scarPts = [{ x: heartPt.x, y: heartPt.y }];
  const segs = 10;
  for (let s = 1; s < segs; s++) {
    const f = s / segs;
    const jit = (sRand() - .5) * 92 * Math.sin(f * Math.PI) + (s % 2 ? 28 : -28) * Math.sin(f * Math.PI);
    scarPts.push({
      x: lerp(heartPt.x, spearTipInit.x, f) - Math.sin(baseAng) * jit,
      y: lerp(heartPt.y, spearTipInit.y, f) + Math.cos(baseAng) * jit
    });
  }
  scarPts.push(spearTipInit);
  const scarD = scarPts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  // SVG 主折返直痕（起点统一为 spearStart，命中后由粗渐细，对标 R1 Frame 3）
  const thinLineOuter = path(root, `M${spearStart.x} ${spearStart.y} Q-40 -128 ${heartPt.x} ${heartPt.y}`,
    { stroke: main, 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round', opacity: 0 });
  const thinLineCore = path(root, `M${spearStart.x} ${spearStart.y} Q-40 -128 ${heartPt.x} ${heartPt.y}`,
    { stroke: '#fff0f3', 'stroke-width': 3.0, fill: 'none', 'stroke-linecap': 'round', opacity: 0 });

  // 16 枝黑曜猩红倒刺荆棘
  const thorns = makeThornBurst(fx, root, main, sub, (opts.seed ?? 137) + 1111);

  // 精雕死棘魔枪
  const spear = makeGaeBolgSpear(fx, root, `url(#${prefix}-gb-shaft)`, `url(#${prefix}-gb-blade)`, main, sub);

  // 暗红高反差顿拍遮罩 + 极短穿刺闪光（<=0.020，0.54 前完全清净！）
  const freezeStrobe = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#120004', opacity: 0 });
  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#140004', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ffe5ec', opacity: 0 });

  // 飞射暗棘碎屑
  const spRand = randomSource((opts.seed ?? 137) + 1199);
  const splinters = Array.from({ length: 28 }, () => ({
    ang: spRand() * tau,
    spd: 240 + spRand() * 440,
    sz: 5 + spRand() * 9,
    spin: (spRand() - .5) * 14,
    delay: spRand() * .05
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 心脏目标脉动辉光
    const heartPulse = 1 + .22 * (Math.sin(t * 28) > .65 ? 1 : 0);
    light(back, heartPt.x, heartPt.y, 175 * heartPulse, 175 * heartPulse, pulse(t, .03, .16, .80, .95) * .48, false);

    // 2. 因果倒追：10 段锯齿红电与细棘自 heartPt 逆流追回枪尖（0.20..0.475）
    const revProg = clamp((t - .20) / .23);
    const revVis = pulse(t, .20, .23, .47, .52);
    if (revVis > 0 && revProg > 0) {
      const totalSegs = scarPts.length - 1;
      const reached = revProg * totalSegs;
      const fullSegs = Math.floor(reached);
      const frac = reached - fullSegs;

      front.save();
      front.lineJoin = 'round';
      front.lineCap = 'round';
      // 锯齿外焰 + 白热芯
      for (const [col, w, al] of [[main, 12, .62], ['#ff4d6d', 6.5, .86], ['#fff0f3', 2.4, .98]]) {
        front.strokeStyle = col;
        front.lineWidth = w * revVis;
        front.globalAlpha = al * revVis;
        front.beginPath();
        front.moveTo(scarPts[0].x, scarPts[0].y);
        for (let i = 1; i <= fullSegs && i < scarPts.length; i++) {
          front.lineTo(scarPts[i].x, scarPts[i].y);
        }
        if (fullSegs < totalSegs) {
          const p0 = scarPts[fullSegs], p1 = scarPts[fullSegs + 1];
          front.lineTo(lerp(p0.x, p1.x, frac), lerp(p0.y, p1.y, frac));
        }
        front.stroke();
      }
      // 沿倒追轨迹两侧炸出的细小倒刺
      for (let i = 1; i <= fullSegs && i < scarPts.length - 1; i++) {
        const p = scarPts[i];
        const side = i % 2 ? 1 : -1;
        front.strokeStyle = '#ff758f';
        front.lineWidth = 2.0;
        front.globalAlpha = revVis * .88;
        front.beginPath();
        front.moveTo(p.x, p.y);
        front.lineTo(p.x + side * 14, p.y - side * 26);
        front.stroke();
      }
      // 逆流先导星点
      if (fullSegs < totalSegs) {
        const p0 = scarPts[fullSegs], p1 = scarPts[fullSegs + 1];
        const lx = lerp(p0.x, p1.x, frac), ly = lerp(p0.y, p1.y, frac);
        light(front, lx, ly, 62, 62, revVis * .95, true);
      }
      front.restore();
    }

    // 3. 血枪贯穿尾迹与 4 重血色音爆锥（0.475..0.58）
    const flyQ = clamp((t - .475) / (strike - .475));
    const wakeVis = pulse(t, .475, .49, .54, .63);
    if (wakeVis > 0) {
      front.save();
      front.lineCap = 'round';
      for (const [col, w, al] of [[main, 28, .54], ['#ff4d6d', 12, .85], ['#fff0f3', 4.2, .98]]) {
        front.strokeStyle = col;
        front.lineWidth = w * wakeVis;
        front.globalAlpha = al * wakeVis;
        front.beginPath();
        const steps = 16;
        for (let s = 0; s <= steps; s++) {
          const u = (s / steps) * flyQ;
          const p = curvePt(u);
          if (s === 0) front.moveTo(p.x, p.y); else front.lineTo(p.x, p.y);
        }
        front.stroke();
      }
      // 音爆锥环
      for (let m = 0; m < 4; m++) {
        const u = clamp(flyQ - m * .16);
        if (u <= 0) continue;
        const p = curvePt(u);
        const ca = curveAng(u);
        front.save();
        front.translate(p.x, p.y);
        front.rotate(ca);
        const rx = 14 + m * 8, ry = 38 + m * 16;
        front.strokeStyle = m === 0 ? '#ffffff' : sub;
        front.lineWidth = 3.2 - m * .5;
        front.globalAlpha = wakeVis * (.9 - m * .18);
        front.beginPath(); front.ellipse(0, 0, rx, ry, 0, 0, tau); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 4. 命中绽棘：5 重猩红冲击环 + 分叉血雷 + source-over 暗棘碎屑
    const hq = (t - strike) / .38;
    if (hq > 0 && hq < 1) {
      const fade = (1 - hq) ** 1.3;
      light(back, heartPt.x, heartPt.y, 430, 320, fade * .76, false);
      light(front, heartPt.x, heartPt.y, 260, 180, fade * .92, true);
      for (let j = 0; j < 5; j++) {
        const rq = clamp((t - strike - j * .030) / .24);
        if (rq <= 0 || rq >= 1) continue;
        const rad = 32 + 340 * Math.sqrt(rq);
        arc(front, heartPt.x, heartPt.y, rad, rad * .86, 0, tau,
          j % 2 ? '#fff0f3' : main, 4.4 - 2.9 * rq, (1 - rq) ** 1.2);
      }
      // 8 道爆裂血雷
      for (let b = 0; b < 8; b++) {
        const ba = (b / 8) * tau + .3;
        front.beginPath();
        front.moveTo(heartPt.x, heartPt.y);
        for (let s = 1; s <= 4; s++) {
          const dist = s * (58 * Math.sqrt(hq) + 18);
          const jit = Math.sin(s * 12.1 + b * 4.7 + Math.floor(t * 22) * 2.3) * 18;
          front.lineTo(heartPt.x + Math.cos(ba) * dist - Math.sin(ba) * jit, heartPt.y + Math.sin(ba) * dist + Math.cos(ba) * jit);
        }
        front.strokeStyle = b % 2 ? '#ffccd5' : main;
        front.lineWidth = 2.6 * fade;
        front.globalAlpha = fade * .9;
        front.stroke();
      }
      // source-over 暗黑血棘碎片
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const sp of splinters) {
        const q = clamp((t - strike - sp.delay) / .34);
        if (q <= 0 || q >= 1) continue;
        const rx = heartPt.x + Math.cos(sp.ang) * q * sp.spd;
        const ry = heartPt.y + Math.sin(sp.ang) * q * sp.spd;
        front.save();
        front.translate(rx, ry);
        front.rotate(sp.ang + q * sp.spin);
        front.globalAlpha = (1 - q) * .94;
        front.fillStyle = '#180207';
        front.strokeStyle = sub;
        front.lineWidth = 1.0;
        front.beginPath();
        front.moveTo(sp.sz * 1.4, 0); front.lineTo(-sp.sz * .7, -sp.sz * .48); front.lineTo(-sp.sz * .3, sp.sz * .52);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 5. 粒子池：逆流因果血尘 / 爆裂火星
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 3 === 0 && revVis > 0) {
        const prog = (t * 3.0 + u) % 1;
        const p = scarPts[Math.min(scarPts.length - 1, Math.floor(prog * revProg * (scarPts.length - 1)))];
        spark(p.x + (v - .5) * 42, p.y + (w - .5) * 42, Math.cos(baseAng) * 26, Math.sin(baseAng) * 26,
          1.2 + z * 2.0, Math.sin(prog * Math.PI) * revVis * .9, w > .45);
      } else if (hq > 0 && hq < 1) {
        const q = (t - strike - u * .06) / (.18 + v * .22);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (80 + 410 * z);
        spark(heartPt.x + c * d, heartPt.y + s * d, -c * 34 * (1 - q), -s * 34 * (1 - q),
          1.3 + v * 2.2, ramp(0, .06, q) * (1 - q) * .95, w > .42);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(mistGroup, `translate(${(Math.sin(t * 2.2) * 18).toFixed(1)} 0)`, pulse(t, .02, .16, .84, .98));

    // 红靶锁定与心跳缩张
    const hb = 1 + .16 * Math.sin(t * 30) ** 6;
    const tLock = ramp(.03, .16, t);
    const tFade = 1 - ramp(.78, .90, t);
    const tContract = 1 - .38 * pulse(t, .42, .47, .50, .54);
    put(target, `translate(${heartPt.x} ${heartPt.y}) scale(${(.65 + .35 * tLock) * tContract * hb})`, tLock * tFade);
    put(tOuter, `rotate(${(t * 52).toFixed(1)})`);
    put(tInner, `rotate(${(-t * 88).toFixed(1)})`);
    vitalDot.setAttribute('r', (6 + 3.5 * Math.sin(t * 30) ** 4).toFixed(1));

    // 死棘魔枪运动：架势 → 顿拍震颤 → 沿弯曲因果轨迹疾射贯穿 → 穿出停留
    const flyQ = clamp((t - .475) / (strike - .475));
    const overQ = ramp(strike, strike + .035, t);
    let sxNow = spearStart.x, syNow = spearStart.y, sAng = baseDeg;
    if (t >= .475) {
      const p = curvePt(flyQ);
      const ca = curveAng(flyQ);
      sxNow = p.x + Math.cos(ca) * overQ * 62;
      syNow = p.y + Math.sin(ca) * overQ * 62;
      sAng = ca * 180 / Math.PI;
    } else {
      const stance = ramp(.04, .18, t);
      sxNow = lerp(-470, spearStart.x, stance);
      syNow = lerp(165, spearStart.y, stance);
      if (t >= .42 && t < .475) {
        sxNow += Math.sin(t * 280) * 2.5;
      }
    }
    put(spear, `translate(${sxNow.toFixed(1)} ${syNow.toFixed(1)}) rotate(${sAng.toFixed(1)}) scale(${(.92 + .18 * flyQ).toFixed(2)})`,
      pulse(t, .04, .16, .80, .94));

    // 折返主线命中后由粗渐细（对标 R1 Frame 3）
    const thinT = ramp(strike, .96, t);
    const thinA = pulse(t, strike, strike + .02, .88, .99);
    thinLineOuter.setAttribute('stroke-width', lerp(12, 1.0, thinT).toFixed(2));
    thinLineCore.setAttribute('stroke-width', lerp(3.8, .4, thinT).toFixed(2));
    thinLineOuter.setAttribute('opacity', (thinA * .84).toFixed(3));
    thinLineCore.setAttribute('opacity', (thinA * .96).toFixed(3));

    // 16 枝黑曜猩红荆棘爆发
    const thornGrow = ramp(strike, strike + .085, t);
    put(thorns, `translate(${heartPt.x} ${heartPt.y}) rotate(${(thinT * 6).toFixed(1)}) scale(${(.12 + .98 * thornGrow).toFixed(3)})`,
      pulse(t, strike, strike + .02, .76, .94));

    // 2 帧暗红定格凝滞（0.435..0.475）+ 极短穿刺闪光（0.533 前清净）
    freezeStrobe.setAttribute('opacity', (pulse(t, .435, .445, .465, .475) * .36).toFixed(3));
    darkFlash.setAttribute('opacity', (pulse(t, strike - .005, strike + .001, strike + .004, strike + .006) * .56).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, strike + .001, strike + .004, strike + .007, strike + .013) * .48).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
