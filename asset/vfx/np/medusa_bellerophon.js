import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 013 · 美杜莎 · 骑英之缰绳（Bellerophon）。
// 6.2s 对标分镜（两片白翼的负形向后折叠 → 斜向冲锋压出羽状气流 → 细羽逆着冲锋方向飘走）：
// 1. 0.00–0.24 魔眼星盘：紫暮天幕上方掠过双道猩紫石化魔眼寒光，左上角展开希腊黄金缰绳星盘。
// 2. 0.22–0.45 天马折翼：精雕翼马剪影（肌理马身、金色缰绳、两片 10 羽白金巨翼）蓄力后将双翼锐利向后折叠成超音速突击姿！
// 3. 0.44–0.74 彗星俯冲与天马坠轰：天马沿斜向紫白彗星枪轨高速俯冲（6 重羽状音爆锥 + 螺旋金缰），t=0.630 轰裂右下地平线！
// 4. 0.72–1.00 逆风落羽：36 片精雕白羽**逆着冲锋方向向左上方缓缓飘散**。
const defaults = { id: 'medusa_bellerophon', mainColor: '#9D4EDD', subColor: '#F5D0FE', durationMs: 6200 };
const tau = Math.PI * 2;
const startPt = { x: -430, y: -175 };
const endPt = { x: 395, y: 168 };
const ang = Math.atan2(endPt.y - startPt.y, endPt.x - startPt.x);
const deg = ang * 180 / Math.PI;
const chargeStart = .44;
const strike = .63;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBellerophon);
}

function shake(t) {
  let amp = 0;
  if (t >= chargeStart && t < strike) {
    amp = 3.2 * pulse(t, chargeStart, chargeStart + .06, strike - .02, strike);
  }
  if (t >= strike && t < strike + .24) {
    amp = Math.max(amp, 16.5 * (1 - (t - strike) / .24) ** 1.45);
  }
  if (amp < .06) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * .62 + Math.cos(t * 392) * .38) * amp,
    sy: (Math.cos(t * 234 + .6) * .58 + Math.sin(t * 348) * .42) * amp
  };
}

function makeBridleSeal(fx, parent, main, sub) {
  const { group, ring, path } = fx;
  ring(parent, 148, '#ffd166', 2.4, '28 10 8 10');
  ring(parent, 114, sub, 1.5);
  ring(parent, 82, '#ffe89e', 1.1, '8 8');
  for (let i = 0; i < 8; i++) {
    path(group(parent, `rotate(${i * 45})`), 'M0 -114 Q20 -132 0 -154 Q-20 -132 0 -114Z',
      { fill: main, 'fill-opacity': .22, stroke: '#ffe9a8', 'stroke-width': 1.2 });
  }
}

// 精雕天马 Pegasus（可动向后折叠的 10 羽白金双翼 + 金缰 + 流光马身）
function makePegasus(fx, parent, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);

  // 可动双翼（上/下对称负形翼羽，冲锋时向后猛然折叠！）
  const wings = [];
  for (const side of [-1, 1]) {
    const wg = group(g, 'translate(-8 0)');
    for (let i = 0; i < 10; i++) {
      const len = 215 - i * 16;
      const spread = 16 + i * 11;
      path(wg, `M10 0 Q${(-len * .48).toFixed(1)} ${(side * -spread * 1.45).toFixed(1)} ${(-len).toFixed(1)} ${(side * -spread * .62).toFixed(1)} Q${(-len * .58).toFixed(1)} ${(side * -spread * .18).toFixed(1)} -12 ${(side * 8).toFixed(1)} Z`,
        { fill: i % 2 ? '#ffffff' : sub, 'fill-opacity': (.92 - i * .06).toFixed(2), stroke: main, 'stroke-width': 1.1 });
    }
    wings.push({ wg, side });
  }

  // 飞奔天马主体剪影（深紫银边 + 白金受光背线）
  path(g, 'M-64 8 L-34 -16 L24 -14 L62 -24 L88 -42 L112 -22 L104 -8 L78 -6 L56 18 L18 22 L-46 22 Z',
    { fill: '#220b38', stroke: '#f8e6ff', 'stroke-width': 1.6 });
  path(g, 'M-34 -16 L24 -14 L62 -24 L88 -42 L112 -22', { stroke: '#ffffff', 'stroke-width': 2.0, fill: 'none' });
  // 前冲尖角蹄与飘扬长尾
  path(g, 'M42 12 L84 20 L108 32 L92 36 L60 22 Z', { fill: '#f5d0fe', stroke: main, 'stroke-width': .9 });
  path(g, 'M-58 6 Q-108 -4 -142 14 Q-104 20 -132 32 Q-82 28 -48 16 Z', { fill: sub, stroke: main, 'stroke-width': 1.0, opacity: .88 });
  // 黄金骑士缰绳
  path(g, 'M-112 -22 Q-28 -36 58 -24 L98 -18', { stroke: '#ffd166', 'stroke-width': 2.2, fill: 'none' });
  path(g, 'M-104 16 Q-20 4 64 -10 L98 -18', { stroke: '#ffe89e', 'stroke-width': 1.6, fill: 'none', opacity: .85 });
  // 炽亮魔瞳
  add(g, 'circle', { cx: 92, cy: -26, r: 3.4, fill: '#fff5d4' });

  return { g, wings };
}

function drawBellerophon(fx) {
  const { scene, svg, group, path, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-mb-sky`, cx: .32, cy: .32, r: .82 });
  [[0, '#2e0a4c', .92], [.50, '#160428', .96], [1, '#06010e', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-mb-sky)`, opacity: 0 });

  // 远山暮脊与地平线
  path(root, 'M-680 185 Q-320 128 0 165 Q340 120 680 175 L680 380 L-680 380 Z', { fill: '#120320' });
  path(root, 'M-680 185 Q-320 128 0 165 Q340 120 680 175', { stroke: '#c084fc', 'stroke-width': 1.3, fill: 'none', opacity: .55 });

  // 魔眼寒光双掠影（首幕点睛）
  const eyes = group(root);
  path(eyes, 'M-150 -168 Q-95 -186 -42 -162 Q-95 -158 -150 -168 Z', { fill: '#ff5286', stroke: '#fff0f6', 'stroke-width': 1.2 });
  path(eyes, 'M42 -162 Q95 -186 150 -168 Q95 -158 42 -162 Z', { fill: '#ff5286', stroke: '#fff0f6', 'stroke-width': 1.2 });

  const seal = group(root);
  makeBridleSeal(fx, seal, main, sub);

  // 彗星枪轨改为由 Pegasus 实时划出（绝不提前画到终点！）
  const cometTrail = path(root, `M${startPt.x} ${startPt.y} L${endPt.x} ${endPt.y}`,
    { stroke: main, 'stroke-width': 44, 'stroke-linecap': 'round', opacity: 0 });
  const cometGold = path(root, `M${startPt.x} ${startPt.y} L${endPt.x} ${endPt.y}`,
    { stroke: '#ffd166', 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0 });
  const cometCore = path(root, `M${startPt.x} ${startPt.y} L${endPt.x} ${endPt.y}`,
    { stroke: '#ffffff', 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0 });
  const cometLen = Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y);

  const pegasus = makePegasus(fx, root, main, sub);

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#160224', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#f9ebff', opacity: 0 });

  // 36 片逆风漂浮白羽数据
  const fRand = randomSource((opts.seed ?? 137) + 1313);
  const feathers = Array.from({ length: 36 }, () => ({
    u: fRand(), v: fRand(), sz: 7 + fRand() * 9, spd: .20 + fRand() * .26, rot: fRand() * tau, spin: (fRand() - .5) * 3.5
  }));
  // 地表暗岩碎片
  const shards = Array.from({ length: 30 }, () => ({
    vx: (fRand() - .5) * 680, vy: -(180 + fRand() * 360), sz: 6 + fRand() * 12, rot: fRand() * tau, spin: (fRand() - .5) * 12, delay: fRand() * .05
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const flyQ = clamp((t - chargeStart) / (strike - chargeStart));
    const px = lerp(startPt.x, endPt.x, flyQ ** 1.15);
    const py = lerp(startPt.y, endPt.y, flyQ ** 1.15);
    const flying = pulse(t, chargeStart, chargeStart + .04, strike + .05, .78);

    // 羽状音爆光锥（6 重锥形翼浪）
    if (flying > 0) {
      light(front, px, py, 240, 140, flying * .82, true);
      front.save();
      front.translate(px, py);
      front.rotate(ang);
      for (let m = 0; m < 6; m++) {
        const mq = ((t - chargeStart - m * .026) % .16) / .16;
        if (t < chargeStart + m * .026 || mq <= 0 || mq >= 1) continue;
        const r = 34 + mq * 165;
        const bx = -mq * 240;
        front.globalAlpha = (1 - mq) * flying * .92;
        front.strokeStyle = m % 2 ? '#ffffff' : (m === 0 ? '#ffd166' : sub);
        front.lineWidth = 4.6 - mq * 2.8;
        front.beginPath();
        front.moveTo(bx + 26, 0);
        front.quadraticCurveTo(bx - 18, -r * .55, bx - 64, -r);
        front.moveTo(bx + 26, 0);
        front.quadraticCurveTo(bx - 18, r * .55, bx - 64, r);
        front.stroke();
      }
      front.restore();
    }

    // 落点紫金彗星爆裂 + source-over 暗色碎石
    const hq = (t - strike) / .38;
    if (hq > 0 && hq < 1) {
      light(back, endPt.x, endPt.y, 460, 260, (1 - hq) * .84, false);
      light(front, endPt.x, endPt.y, 260, 160, (1 - hq) * .95, true);
      for (let j = 0; j < 5; j++) {
        const rq = clamp((t - strike - j * .032) / .24);
        if (rq <= 0 || rq >= 1) continue;
        const rad = 40 + 440 * Math.sqrt(rq);
        arc(front, endPt.x, endPt.y, rad, rad * .24, 0, tau, j % 2 ? '#ffd166' : sub, 4.4 - 2.9 * rq, (1 - rq) ** 1.2);
      }
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const sh of shards) {
        const q = clamp((t - strike - sh.delay) / .38);
        if (q <= 0 || q >= 1) continue;
        const rx = endPt.x + sh.vx * q, ry = endPt.y + sh.vy * q + .5 * 620 * q * q;
        const sz = sh.sz * (1 - q * .4);
        front.save();
        front.translate(rx, ry);
        front.rotate(sh.rot + q * sh.spin);
        front.globalAlpha = (1 - q) * .94;
        front.fillStyle = '#180528';
        front.strokeStyle = '#ffd166';
        front.lineWidth = 1.1;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .72, 0); front.lineTo(0, sz * .85); front.lineTo(-sz * .65, 0);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 逆着冲锋方向飘散的精雕白羽（右下方 → 左上方）
    const fVis = pulse(t, .48, .64, .88, .99);
    if (fVis > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const f of feathers) {
        const progress = ((t - .48) * f.spd + f.u) % 1;
        const fx0 = lerp(480, -580, progress) + (f.v - .5) * 260;
        const fy0 = lerp(260, -280, progress) + Math.sin(t * 4 + f.rot) * 44;
        front.save();
        front.translate(fx0, fy0);
        front.rotate(ang + Math.sin(t * 3 + f.rot) * .6);
        front.globalAlpha = fVis * Math.sin(progress * Math.PI) * .9;
        front.fillStyle = '#fdf4ff';
        front.strokeStyle = main;
        front.lineWidth = .7;
        front.beginPath();
        front.moveTo(-f.sz * 1.4, 0);
        front.quadraticCurveTo(0, -f.sz * .48, f.sz * 1.3, 0);
        front.quadraticCurveTo(0, f.sz * .48, -f.sz * 1.4, 0);
        front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 拖尾火花
    for (const { i, u, v, w, z, c, s } of pool) {
      if (flying > 0 && i % 2 === 0) {
        spark(px - Math.cos(ang) * u * 360 + (v - .5) * 90, py - Math.sin(ang) * u * 360 + (w - .5) * 90,
          -Math.cos(ang) * (24 + z * 54), -Math.sin(ang) * (24 + z * 54), 1.2 + z * 2.2, flying * (.4 + .5 * w), z > .38);
      } else if (hq > 0 && hq < 1) {
        const q = (t - strike - u * .06) / (.16 + v * .22);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2) * (90 + 380 * z);
        spark(endPt.x + c * d, endPt.y - Math.abs(s) * d * .7 + q * q * 150, -c * 28 * (1 - q), Math.abs(s) * 24 * (1 - q),
          1.3 + v * 2.2, ramp(0, .06, q) * (1 - q) * .95, w > .4);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(eyes, `scale(${(1 + .15 * ramp(0, .2, t)).toFixed(2)} ${(.2 + .8 * pulse(t, .02, .08, .18, .25)).toFixed(2)})`,
      pulse(t, .02, .06, .18, .25));

    const enter = ramp(0, .22, t);
    put(seal, `translate(${startPt.x + 80} ${startPt.y + 40}) rotate(${(t * 54).toFixed(1)}) scale(${(.55 + .55 * enter).toFixed(2)})`,
      (pulse(t, .06, .20, .66, .84) * .85).toFixed(3));

    const flyQ = clamp((t - chargeStart) / (strike - chargeStart));
    const px = lerp(startPt.x, endPt.x, flyQ ** 1.15);
    const py = lerp(startPt.y, endPt.y, flyQ ** 1.15);
    const foldQ = ramp(.28, .44, t);
    put(pegasus.g, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${(.68 + .42 * enter + .18 * pulse(t, chargeStart, strike, strike, .72)).toFixed(2)})`,
      pulse(t, .14, .26, strike + .02, .72).toFixed(3));
    // 两片白翼锐利向后折叠！
    pegasus.wings.forEach(w => {
      put(w.wg, `translate(-8 0) rotate(${(w.side * lerp(-8, 34, foldQ)).toFixed(1)}) scale(${lerp(1.0, 1.15, foldQ).toFixed(2)} ${lerp(1.0, .62, foldQ).toFixed(2)})`);
    });

    const trailA = pulse(t, chargeStart, chargeStart + .05, .74, .88);
    const drawn = (flyQ ** 1.15) * cometLen;
    [cometTrail, cometGold, cometCore].forEach(el => {
      el.setAttribute('stroke-dasharray', `${drawn.toFixed(1)} ${cometLen.toFixed(1)}`);
    });
    cometTrail.setAttribute('opacity', (trailA * .46).toFixed(3));
    cometGold.setAttribute('opacity', (trailA * .72).toFixed(3));
    cometCore.setAttribute('opacity', (trailA * .92).toFixed(3));

    // 极短撞击反差闪光（0.642 前清净！）
    darkFlash.setAttribute('opacity', (pulse(t, strike - .005, strike + .001, strike + .004, strike + .006) * .52).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, strike + .001, strike + .004, strike + .008, strike + .012) * .48).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
