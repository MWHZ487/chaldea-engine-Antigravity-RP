import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 017 · 佐佐木小次郎 · 秘剑·燕返（Tsubame Gaeshi）。
// 5.2s 严格对标 R1 分镜（一笔弯月 → 三道不同曲率刀痕同时相交 → 三线同时断开，无流星拖尾）和风木版画美学重制：
// 1. 0.00–0.28 一笔弯月：冷蓝满月与柳洞寺山门飞檐石阶剪影，银樱缓缓飘坠；单一极锐弯月弧光掠空而出留淡银残痕。
// 2. 0.28–0.44 次元蓄势：靶心 (0, -8) 浮现三道错位空间折射棱镜线，夜色骤然凝寂。
// 3. 0.44–0.68 三闪同交：3 条曲率迥异的剃刀锥形新月刀光（非笨重圆头线！）在 0.065s 内同时贯穿视口并死锁交汇于 (0, -8)，伴 3 柄长刀「物干竿」折射残影、3 只银边飞燕剪影、六芒冰星与次元碎镜！
// 4. 0.68–1.00 三线齐断 · 月下散樱：严格无流星拖尾，三道银白切线同步裂成虚段悄然消散，银樱重归飘坠。
const defaults = { id: 'sasaki_tsubame_gaeshi', mainColor: '#A8DADC', subColor: '#FFFFFF', durationMs: 5200 };
const tau = Math.PI * 2;
const converge = .45;
const focusX = 0, focusY = -8;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 三条曲率迥异且严格共同交汇于 (0, -8) 的二次曲线：
// 在 u = 0.5 处的点 P = 0.25*P0 + 0.5*C + 0.25*P1，反推 C 保证 100% 精准穿心！
function makeCurve(x0, y0, x1, y1, mx, my) {
  const cx = 2 * mx - .5 * (x0 + x1);
  const cy = 2 * my - .5 * (y0 + y1);
  return { x0, y0, cx, cy, x1, y1 };
}
const curves = [
  makeCurve(-640, 290, 640, -105, focusX, focusY),     // 左下→右上昂扬弯月（大弧度）
  makeCurve(-560, -335, 580, 285, focusX, focusY),     // 左上→右下深俯弧斩（大弧度）
  makeCurve(-290, 365, 295, -365, focusX, focusY)      // 下→上竖斜弯月（大弧度）
];
// 通过独立外推控制点强化「弯月弧度」同时保持穿心交汇于 (focusX, focusY)
curves[0].cy += 195; curves[0].cx -= 25;
curves[1].cy -= 185; curves[1].cx += 25;
curves[2].cx += 140;
// 修正中点重新锁定在 (focusX, focusY)：取各自中点偏移并平移终点微调
{
  const m0 = qPt(curves[0], .5);
  curves[0].x0 += focusX - m0.x; curves[0].y0 += focusY - m0.y;
  curves[0].cx += focusX - m0.x; curves[0].cy += focusY - m0.y;
  curves[0].x1 += focusX - m0.x; curves[0].y1 += focusY - m0.y;
  const m1 = qPt(curves[1], .5);
  curves[1].x0 += focusX - m1.x; curves[1].y0 += focusY - m1.y;
  curves[1].cx += focusX - m1.x; curves[1].cy += focusY - m1.y;
  curves[1].x1 += focusX - m1.x; curves[1].y1 += focusY - m1.y;
  const m2 = qPt(curves[2], .5);
  curves[2].x0 += focusX - m2.x; curves[2].y0 += focusY - m2.y;
  curves[2].cx += focusX - m2.x; curves[2].cy += focusY - m2.y;
  curves[2].x1 += focusX - m2.x; curves[2].y1 += focusY - m2.y;
}

function qPt(c, u) {
  const inv = 1 - u;
  return {
    x: inv * inv * c.x0 + 2 * inv * u * c.cx + u * u * c.x1,
    y: inv * inv * c.y0 + 2 * inv * u * c.cy + u * u * c.y1
  };
}
function qTan(c, u) {
  const tx = 2 * (1 - u) * (c.cx - c.x0) + 2 * u * (c.x1 - c.cx);
  const ty = 2 * (1 - u) * (c.cy - c.y0) + 2 * u * (c.y1 - c.cy);
  const len = Math.hypot(tx, ty) || 1;
  return { x: tx / len, y: ty / len, ang: Math.atan2(ty, tx) };
}

// 生成两侧收尖为针锋的填充新月刀光（告别蠢笨粗圆线条）
function drawTaperedSlash(ctx, c, uEnd, halfW, fillCol, alpha) {
  if (uEnd <= .01 || alpha <= .01) return;
  const steps = 28;
  const top = [], bot = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const u = f * uEnd;
    const p = qPt(c, u);
    const tan = qTan(c, u);
    const nx = -tan.y, ny = tan.x;
    const w = halfW * Math.sin(f * Math.PI) ** .78;
    top.push({ x: p.x + nx * w, y: p.y + ny * w });
    bot.push({ x: p.x - nx * w, y: p.y - ny * w });
  }
  ctx.save();
  ctx.fillStyle = fillCol;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < top.length; i++) ctx.lineTo(top[i].x, top[i].y);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawTsubame);
}

function shake(t) {
  if (t < converge + .035 || t >= converge + .18) return { sx: 0, sy: 0 };
  const amp = 9.5 * (1 - (t - (converge + .035)) / .145) ** 1.5;
  return {
    sx: Math.sin(t * 284) * amp,
    sy: Math.cos(t * 246 + .8) * amp
  };
}

// 精雕备前长船长光（物干竿）轮廓
function makeNodachi(fx, parent, bladeFill, rim) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 极长修长微弯刀身
  path(g, 'M-90 4 Q40 -10 198 -22 L212 -18 Q48 2 -90 10 Z', { fill: bladeFill, stroke: rim, 'stroke-width': 1.0 });
  path(g, 'M-86 9 Q44 -1 206 -18', { stroke: '#ffffff', 'stroke-width': 1.2, opacity: .85, fill: 'none' });
  // 圆形素金刀镡
  add(g, 'ellipse', { cx: -92, cy: 6, rx: 4.5, ry: 12, fill: '#1b2c3e', stroke: '#cbe8f2', 'stroke-width': 1.1 });
  // 深靛缠柄
  path(g, 'M-96 2 L-168 12 L-166 19 L-95 10 Z', { fill: '#0b1420', stroke: '#a8dadc', 'stroke-width': .9 });
  return g;
}

// 极锐银边飞燕剪影（呼应「燕返」主题！）
function makeSwallow(fx, parent, rim) {
  const { group, path } = fx;
  const g = group(parent);
  path(g, 'M30 0 L6 -4 L-26 -24 L-10 -2 L-38 -12 L-18 0 L-38 12 L-10 2 L-26 24 L6 4 Z',
    { fill: '#07121e', stroke: rim, 'stroke-width': 1.4, 'stroke-linejoin': 'round' });
  path(g, 'M10 -2 L30 0 L10 2', { stroke: '#ffffff', 'stroke-width': 1.2, fill: 'none' });
  return g;
}

function drawTsubame(fx) {
  const { scene, svg, group, path, add, ring, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyG = add(defs, 'linearGradient', { id: `${prefix}-ts-sky`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#040812'], [.34, '#0d1e32'], [.68, '#19354d'], [1, '#060c16']]
    .forEach(([off, col]) => add(skyG, 'stop', { offset: off, 'stop-color': col }));
  const moonHaloG = add(defs, 'radialGradient', { id: `${prefix}-ts-mhalo` });
  [[0, '#f2feff', .96], [.32, '#c8f0f6', .42], [.70, '#5a94b4', .14], [1, '#5a94b4', 0]]
    .forEach(([off, col, op]) => add(moonHaloG, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const bladeG = add(defs, 'linearGradient', { id: `${prefix}-ts-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#5a829c'], [.55, '#c8ecf4'], [1, '#ffffff']].forEach(([off, col]) => add(bladeG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ts-sky)`, opacity: 0 });

  // 寒月与流动夜云
  const moon = group(root);
  add(moon, 'circle', { cx: 0, cy: -118, r: 240, fill: `url(#${prefix}-ts-mhalo)` });
  add(moon, 'circle', { cx: 0, cy: -118, r: 104, fill: '#f2fcff' });
  ring(moon, 126, main, .9, '28 18');
  const clouds = group(root);
  for (let i = 0; i < 6; i++) {
    const cx = -600 + i * 240;
    const cy = -210 + (i % 3) * 58;
    path(clouds, `M${cx} ${cy} L${cx + 420} ${cy - 8} L${cx + 380} ${cy + 14} L${cx - 40} ${cy + 18} Z`,
      { fill: i % 2 ? '#a8dadc' : '#0b1828', opacity: i % 2 ? .08 : .22 });
  }

  // 柳洞寺山门飞檐与石阶剪影（左右低角框景，绝不遮挡中心三闪！）
  const templeLayer = group(root);
  // 左侧飞檐与山门柱
  path(templeLayer, 'M-680 380 L-680 120 L-560 96 L-440 48 L-410 38 L-420 68 L-482 106 L-490 380 Z', { fill: '#060c16' });
  path(templeLayer, 'M-680 120 L-560 96 L-440 48 L-410 38', { stroke: '#a8dadc', 'stroke-width': 1.5, fill: 'none', opacity: .76 });
  path(templeLayer, 'M-680 380 L-680 280 L-360 280 L-310 318 L-240 318 L-190 380 Z', { fill: '#08101c' });
  path(templeLayer, 'M-680 280 L-360 280 L-310 318 L-240 318', { stroke: '#7faab8', 'stroke-width': 1.1, fill: 'none', opacity: .55 });
  // 右侧远松与飞檐角
  path(templeLayer, 'M680 380 L680 112 L552 88 L434 38 L408 30 L422 62 L492 104 L504 380 Z', { fill: '#060c16' });
  path(templeLayer, 'M680 112 L552 88 L434 38 L408 30', { stroke: '#a8dadc', 'stroke-width': 1.5, fill: 'none', opacity: .76 });
  path(templeLayer, 'M680 380 L680 286 L370 286 L316 324 L250 324 L204 380 Z', { fill: '#08101c' });
  path(templeLayer, 'M680 286 L370 286 L316 324 L250 324', { stroke: '#7faab8', 'stroke-width': 1.1, fill: 'none', opacity: .55 });

  // 次元折射蓄势棱镜（二幕）
  const prisms = group(root);
  for (let i = 0; i < 3; i++) {
    const t0 = qTan(curves[i], .5);
    const pg = group(prisms, `translate(${focusX} ${focusY}) rotate(${(t0.ang * 180 / Math.PI).toFixed(1)})`);
    add(pg, 'line', { x1: -210, y1: 0, x2: 210, y2: 0, stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '16 14 4 14', opacity: .7 });
    path(pg, 'M-160 0 L0 -12 L160 0 L0 12 Z', { fill: 'none', stroke: '#d8f6ff', 'stroke-width': .9, opacity: .42 });
  }

  // 尾幕齐断残线（严格遵循 R1 Frame 3：三线同时断裂，绝无流星拖尾！）
  const afterLines = curves.map(c =>
    path(root, `M${c.x0} ${c.y0} Q${c.cx} ${c.cy} ${c.x1} ${c.y1}`, {
      stroke: '#e8fbff', 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'butt', opacity: 0
    })
  );

  // 3 柄长刀「物干竿」折射残影 + 3 只飞燕剪影
  const ghostBlades = curves.map(() => makeNodachi(fx, root, `url(#${prefix}-ts-blade)`, '#d8f6ff'));
  const swallows = curves.map(() => makeSwallow(fx, root, '#d8f6ff'));

  // 交汇六芒冰星
  const star = group(root);
  path(star, 'M0 -138 L7 -9 L142 0 L7 9 L0 138 L-7 9 L-142 0 L-7 -9 Z', { fill: '#ffffff' });
  path(star, 'M-82 -82 L0 -6 L82 82 L6 0 Z M82 -82 L6 0 L-82 82 L0 -6 Z', { fill: '#c8f4ff', opacity: .88 });

  // 木版画靛黑/冰白 2 帧顿拍闪光（0.52 前完全清净！）
  const inkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#061220', opacity: 0 });
  const iceFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#e8fcff', opacity: 0 });

  // 飘落银樱粒子数据 + 次元折射玻璃碎屑
  const pRand = randomSource((opts.seed ?? 137) + 1717);
  const petals = Array.from({ length: 44 }, () => ({
    u: pRand(), v: pRand(), spd: .06 + pRand() * .09, drift: .04 + pRand() * .06,
    sz: 4.5 + pRand() * 5.0, spin: (pRand() - .5) * 4.5, phase: pRand() * tau
  }));
  const shards = Array.from({ length: 18 }, (_, k) => ({
    ang: (k / 18) * tau + (pRand() - .5) * .2,
    spd: 90 + pRand() * 195,
    sz: 12 + pRand() * 18,
    spin: (pRand() - .5) * 3.2
  }));

  const pass = luminousPass(fx, ({ back, front, light }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const draw1 = clamp((t - .15) / .10);
    const triQ = clamp((t - converge) / .062);
    const triVis = pulse(t, converge, converge + .02, .64, .71);
    const starGlow = pulse(t, converge + .04, converge + .07, .60, .74);

    // 1. 首幕「一笔弯月」剃刀新月光弧
    if (draw1 > 0 && t < converge) {
      const fade1 = 1 - ramp(.26, .42, t);
      drawTaperedSlash(front, curves[0], draw1, 18 * fade1, main, .36 * fade1);
      drawTaperedSlash(front, curves[0], draw1, 6 * fade1, '#ffffff', .95 * fade1);
    }

    // 2. 三闪同交：3 条曲率迥异的剃刀锥形刀光同时贯穿！
    if (triVis > 0) {
      curves.forEach((c, idx) => {
        drawTaperedSlash(front, c, triQ, 28 * triVis, main, .34 * triVis);
        drawTaperedSlash(front, c, triQ, 12 * triVis, '#d4f6ff', .72 * triVis);
        drawTaperedSlash(front, c, triQ, 4.2 * triVis, '#ffffff', .98 * triVis);
      });
    }

    // 3. 靶心冷白星耀 + 折射菱晶碎片
    if (starGlow > 0) {
      light(back, focusX, focusY, 260, 260, starGlow * .55, true);
      light(front, focusX, focusY, 165, 165, starGlow * .76, true);
      const sq = clamp((t - (converge + .045)) / .28);
      if (sq > 0 && sq < 1) {
        front.save();
        front.globalCompositeOperation = 'source-over';
        for (const sh of shards) {
          const rx = focusX + Math.cos(sh.ang) * (20 + sq * sh.spd);
          const ry = focusY + Math.sin(sh.ang) * (20 + sq * sh.spd);
          front.save();
          front.translate(rx, ry);
          front.rotate(sh.ang + sq * sh.spin);
          front.globalAlpha = (1 - sq) ** 1.2 * .68;
          front.fillStyle = '#c8f0fa';
          front.strokeStyle = '#ffffff';
          front.lineWidth = 1.1;
          front.beginPath();
          front.moveTo(0, -sh.sz); front.lineTo(sh.sz * .42, 0); front.lineTo(0, sh.sz * .8); front.lineTo(-sh.sz * .42, 0);
          front.closePath(); front.fill(); front.stroke();
          front.restore();
        }
        front.restore();
      }
    }

    // 4. 曲面银樱花瓣（蓄势减速，斩落微散，尾幕重归静飘）
    const slowMul = 1 - .72 * pulse(t, .34, .41, .47, .52);
    const petalVis = pulse(t, .01, .14, .88, .99);
    if (petalVis > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const p of petals) {
        const px = ((p.u + t * p.drift * slowMul) % 1 - .5) * 1300 + Math.sin(t * 2.8 + p.phase) * 28;
        const py = ((p.v + t * p.spd * slowMul) % 1 - .5) * 740;
        const ang = p.phase + t * p.spin;
        front.save();
        front.translate(px, py);
        front.rotate(ang);
        front.globalAlpha = petalVis * (.48 + .38 * Math.sin(t * 3 + p.phase) ** 2);
        front.fillStyle = '#eefcff';
        front.beginPath();
        front.moveTo(0, -p.sz);
        front.quadraticCurveTo(p.sz * .85, -p.sz * .15, 0, p.sz);
        front.quadraticCurveTo(-p.sz * .85, -p.sz * .15, 0, -p.sz);
        front.fill();
        front.restore();
      }
      front.restore();
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(moon, `translate(0 ${(1 - ramp(0, .25, t)) * -12}) scale(${.96 + .04 * ramp(0, .3, t)})`, pulse(t, .02, .16, .86, .99));
    put(clouds, `translate(${(-t * 24).toFixed(1)} 0)`);
    put(templeLayer, '', pulse(t, .02, .14, .88, .99));

    // 次元蓄势棱镜
    put(prisms, '', pulse(t, .28, .37, .44, .49) * .85);

    // 3 柄长刀「物干竿」沿三弧掠影
    const triQ = clamp((t - converge) / .062);
    ghostBlades.forEach((gb, idx) => {
      if (idx === 0 && t < converge) {
        const d1 = clamp((t - .15) / .10);
        const p = qPt(curves[0], d1);
        const tan = qTan(curves[0], d1);
        put(gb, `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(tan.ang * 180 / Math.PI).toFixed(1)}) scale(.92)`,
          pulse(t, .15, .18, .25, .31) * .9);
      } else {
        const p = qPt(curves[idx], triQ);
        const tan = qTan(curves[idx], triQ);
        put(gb, `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(tan.ang * 180 / Math.PI).toFixed(1)}) scale(1.04)`,
          pulse(t, converge, converge + .02, converge + .06, converge + .14) * .88);
      }
    });

    // 3 只飞燕残影自交汇点沿切面飞散
    const swQ = clamp((t - (converge + .035)) / .28);
    swallows.forEach((sw, idx) => {
      const u = clamp(.5 + swQ * .48);
      const p = qPt(curves[idx], u);
      const tan = qTan(curves[idx], u);
      put(sw, `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(tan.ang * 180 / Math.PI).toFixed(1)}) scale(${(.82 + .26 * swQ).toFixed(2)})`,
        pulse(t, converge + .03, converge + .06, .66, .76) * .94);
    });

    // 交汇六芒星
    put(star, `translate(${focusX} ${focusY}) rotate(${(t * 14).toFixed(1)}) scale(${(.25 + 1.05 * ramp(converge + .03, converge + .07, t)).toFixed(2)})`,
      pulse(t, converge + .02, converge + .05, .58, .72));

    // 严格遵守 R1 Frame 3：三线同时齐断（stroke-dasharray 均匀拉开，绝无流星拖尾！）
    const afterVis = pulse(t, .64, .68, .82, .94);
    const breakQ = ramp(.68, .88, t);
    const dashOn = Math.max(1, lerp(92, 6, breakQ));
    const dashOff = lerp(0, 74, breakQ);
    afterLines.forEach(l => {
      l.setAttribute('stroke-dasharray', breakQ > .01 ? `${dashOn.toFixed(1)} ${dashOff.toFixed(1)}` : 'none');
      l.setAttribute('stroke-width', lerp(2.2, .8, breakQ).toFixed(2));
      l.setAttribute('opacity', (afterVis * .9).toFixed(3));
    });

    // 2 帧极短和风反差闪光（0.52 前完全清净！）
    inkFlash.setAttribute('opacity', (pulse(t, converge + .036, converge + .041, converge + .044, converge + .047) * .48).toFixed(3));
    iceFlash.setAttribute('opacity', (pulse(t, converge + .042, converge + .047, converge + .052, converge + .060) * .46).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
