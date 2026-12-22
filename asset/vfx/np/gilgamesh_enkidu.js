import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 006 · 吉尔伽美什 / 恩奇都 · 天之锁（Enkidu）。
// 5.8s 对标 R1 分镜（四角只露第一节链 → 近大远小的链环交叉锁紧 → 张力反弹一次，棱光依次熄灭）全程序 3D 透视金属锁链重制：
// 1. 0.00–0.22 四角现链：6 座巴比伦黄金涟漪门扉开启，近景巨大金锥链首自四角微露，蓄积窒息压迫感。
// 2. 0.20–0.52 链群奔袭与交叉锁紧：两波共 8 条真 3D 近大远小金属锻造锁链（正面扁环 + 侧面扣杆 + 高光铜影 + 四面棱锥链首）呼啸交叉穿过中央 (0, 10)，再叠 3 道空间缠绕锁环与对神性六角黄金翡翠封印阵。
// 3. 0.54–0.74 张力反弹：t=0.560 所有锁链骤然拉直绷紧并引发弓弦式阻尼弹震！爆发金白闪耀、翡翠波环与自中心向外沿链环接力熄亮的菱晶棱光。
// 4. 0.74–1.00 棱光逐熄：高光与链环由外门向内依次黯淡，金屑轻落。
const defaults = { id: 'gilgamesh_enkidu', mainColor: '#F5C038', subColor: '#FFF6C4', durationMs: 5800 };
const tau = Math.PI * 2;
const snapT = .56;
const cx0 = 0, cy0 = 10;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawEnkidu);
}

// 锁步震屏（绷紧反弹瞬间强烈金属一震！）
function shake(t) {
  if (t < snapT || t >= snapT + .22) return { sx: 0, sy: 0 };
  const amp = 13.8 * (1 - (t - snapT) / .22) ** 1.5;
  return {
    sx: (Math.sin(t * 265) * .6 + Math.cos(t * 390) * .4) * amp,
    sy: (Math.cos(t * 238 + .6) * .65 + Math.sin(t * 345) * .35) * amp
  };
}

// 8 条近大远小交叉锁链配置（4 角主力 + 4 翼封锁）
const chainSpecs = [
  // Wave 1: 四角主力链（0.02 微露 → 0.20..0.36 交叉奔袭贯穿）
  { sx: -620, sy: -345, ex: 480, ey: 295, bend: -115, links: 24, launchT: .20, dur: .145, s0: 2.35, s1: .82, wave: 1 },
  { sx: 620, sy: -345, ex: -480, ey: 295, bend: 115, links: 24, launchT: .22, dur: .145, s0: 2.35, s1: .82, wave: 1 },
  { sx: -620, sy: 345, ex: 495, ey: -285, bend: 110, links: 24, launchT: .24, dur: .145, s0: 2.30, s1: .82, wave: 1 },
  { sx: 620, sy: 345, ex: -495, ey: -285, bend: -110, links: 24, launchT: .26, dur: .145, s0: 2.30, s1: .82, wave: 1 },
  // Wave 2: 侧翼与天顶封锁链（0.32..0.48 合围）
  { sx: -650, sy: -10, ex: 540, ey: 42, bend: -92, links: 22, launchT: .32, dur: .135, s0: 2.05, s1: .78, wave: 2 },
  { sx: 650, sy: 24, ex: -540, ey: -26, bend: 92, links: 22, launchT: .34, dur: .135, s0: 2.05, s1: .78, wave: 2 },
  { sx: -165, sy: -365, ex: 175, ey: 365, bend: 135, links: 22, launchT: .36, dur: .135, s0: 1.95, s1: .84, wave: 2 },
  { sx: 165, sy: -365, ex: -175, ey: 365, bend: -135, links: 22, launchT: .38, dur: .135, s0: 1.95, s1: .84, wave: 2 }
];

// 3 条立体缠绕中央目标的 3D 环链（加大半径舒展层次，清晰露出六角翡翠封印！）
const haloSpecs = [
  { rx: 178, ry: 54, deg: -18, links: 32, delay: .38 },
  { rx: 162, ry: 48, deg: 28, links: 28, delay: .41 },
  { rx: 204, ry: 62, deg: 82, links: 36, delay: .44 }
];

function qPt(sx, sy, cx, cy, ex, ey, u) {
  const inv = 1 - u;
  return {
    x: inv * inv * sx + 2 * inv * u * cx + u * u * ex,
    y: inv * inv * sy + 2 * inv * u * cy + u * u * ey
  };
}
function qAng(sx, sy, cx, cy, ex, ey, u) {
  const tx = 2 * (1 - u) * (cx - sx) + 2 * u * (ex - cx);
  const ty = 2 * (1 - u) * (cy - sy) + 2 * u * (ey - cy);
  return Math.atan2(ty, tx);
}

// 绘制单枚 3D 锻造金属链环（even = 正面扁环，odd = 侧面咬合厚杆）
function drawLink(ctx, x, y, ang, sc, isFlat, dimFactor, glintAlpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const lw = 15 * sc, lh = 8.4 * sc;

  if (isFlat) {
    // 暗铜外接触影
    ctx.strokeStyle = `rgba(38, 18, 4, ${.92 * dimFactor})`;
    ctx.lineWidth = 6.2 * sc;
    ctx.beginPath(); ctx.ellipse(0, 1.2 * sc, lw, lh, 0, 0, tau); ctx.stroke();
    // 黄金锻造环身
    ctx.strokeStyle = `rgba(218, 158, 36, ${dimFactor})`;
    ctx.lineWidth = 4.6 * sc;
    ctx.beginPath(); ctx.ellipse(0, 0, lw, lh, 0, 0, tau); ctx.stroke();
    // 顶部受光锐利金白高光脊
    ctx.strokeStyle = `rgba(255, 245, 196, ${.92 * dimFactor})`;
    ctx.lineWidth = 1.6 * sc;
    ctx.beginPath(); ctx.ellipse(0, -0.8 * sc, lw * .96, lh * .92, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    // 侧面咬合金属连杆（厚实圆角金柱）
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(46, 22, 4, ${.92 * dimFactor})`;
    ctx.lineWidth = 7.4 * sc;
    ctx.beginPath(); ctx.moveTo(-lw * .86, 1.1 * sc); ctx.lineTo(lw * .86, 1.1 * sc); ctx.stroke();
    ctx.strokeStyle = `rgba(232, 174, 48, ${dimFactor})`;
    ctx.lineWidth = 5.0 * sc;
    ctx.beginPath(); ctx.moveTo(-lw * .86, 0); ctx.lineTo(lw * .86, 0); ctx.stroke();
    ctx.strokeStyle = `rgba(255, 248, 210, ${.9 * dimFactor})`;
    ctx.lineWidth = 1.5 * sc;
    ctx.beginPath(); ctx.moveTo(-lw * .72, -1.2 * sc); ctx.lineTo(lw * .72, -1.2 * sc); ctx.stroke();
  }

  // 反弹瞬间接力闪耀的四芒菱晶棱光
  if (glintAlpha > .04) {
    const gs = 14 * sc * glintAlpha;
    ctx.fillStyle = `rgba(255, 252, 224, ${glintAlpha})`;
    ctx.beginPath();
    ctx.moveTo(0, -gs * 1.2); ctx.lineTo(gs * .22, -gs * .22); ctx.lineTo(gs * 1.5, 0);
    ctx.lineTo(gs * .22, gs * .22); ctx.lineTo(0, gs * 1.2); ctx.lineTo(-gs * .22, gs * .22);
    ctx.lineTo(-gs * 1.5, 0); ctx.lineTo(-gs * .22, -gs * .22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 链首四面棱锥巴比伦金锥
function drawSpearTip(ctx, x, y, ang, sc, alpha) {
  if (alpha <= .01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const L = 38 * sc, W = 12 * sc;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#a86c14';
  ctx.strokeStyle = '#fff3be';
  ctx.lineWidth = 1.4 * sc;
  ctx.beginPath();
  ctx.moveTo(L, 0); ctx.lineTo(-L * .28, -W); ctx.lineTo(-L * .52, 0); ctx.lineTo(-L * .28, W);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // 上受光亮面
  ctx.fillStyle = '#ffe99e';
  ctx.beginPath();
  ctx.moveTo(L, 0); ctx.lineTo(-L * .28, -W); ctx.lineTo(-L * .52, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// 巴比伦金色水纹门扉（SVG）
function makeGateRipple(fx, parent, main, sub) {
  const { group, ring, add } = fx;
  const g = group(parent);
  add(g, 'ellipse', { rx: 46, ry: 46, fill: '#f5b700', opacity: .16 });
  ring(g, 42, sub, 2.0);
  ring(g, 32, main, 1.4, '10 6');
  ring(g, 20, '#ffffff', 1.1, '5 7');
  return g;
}

function drawEnkidu(fx) {
  const { scene, svg, group, path, add, ring, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-ek-sky`, cx: .5, cy: .5, r: .78 });
  [[0, '#1e1520', .90], [.52, '#100b14', .95], [1, '#050308', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ek-sky)`, opacity: 0 });

  // 四角 + 侧翼 6 座黄金门扉
  const gatePos = [
    [-590, -320, 48], [590, -320, -48], [-590, 320, -48], [590, 320, 48],
    [-620, 0, 90], [620, 0, -90]
  ];
  const gates = gatePos.map(([gx, gy]) => {
    const g = makeGateRipple(fx, root, main, sub);
    put(g, `translate(${gx} ${gy})`, 0);
    return { g, gx, gy };
  });

  // 中央对神性六角黄金翡翠封印阵
  const bindSeal = group(root);
  ring(bindSeal, 128, main, 2.2, '28 10 8 10');
  ring(bindSeal, 102, '#7ef2c8', 1.5, '10 8');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * tau;
    const x1 = Math.cos(a) * 116, y1 = Math.sin(a) * 116;
    const a2 = ((i + 2) / 6) * tau;
    const x2 = Math.cos(a2) * 116, y2 = Math.sin(a2) * 116;
    add(bindSeal, 'line', { x1, y1, x2, y2, stroke: i % 2 ? sub : '#7ef2c8', 'stroke-width': 1.4, opacity: .82 });
  }

  // 反弹瞬间 2 帧极短金白闪光（0.585 前完全清净！）
  const flash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fff8dc', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const lockGlow = pulse(t, .40, .52, .76, .92);
    const snapQ = clamp((t - snapT) / .30);
    const dimOut = ramp(.76, .98, t);

    if (lockGlow > 0) {
      light(back, cx0, cy0, 290, 250, lockGlow * .42, false);
    }

    // 1. 8 条 3D 透视金属锁链
    front.save();
    front.globalCompositeOperation = 'source-over';
    chainSpecs.forEach((sp, idx) => {
      // 0.02..0.20 四角只露第一节链！0.20 起高速穿刺锁紧！
      const peek = ramp(.02 + idx * .012, .12 + idx * .012, t) * (sp.wave === 1 ? .14 : .05);
      const rush = ramp(sp.launchT, sp.launchT + sp.dur, t) ** .72;
      const prog = sp.wave === 1 ? lerp(peek, 1.0, rush) : (t < sp.launchT - .03 ? 0 : lerp(.04, 1.0, rush));
      if (prog <= .01) return;

      // 计算控制点：平时弯曲如鞭，t >= snapT 骤然拉直并产生弓弦式阻尼弹震！
      const dx = sp.ex - sp.sx, dy = sp.ey - sp.sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      let curBend = sp.bend * (1 - ramp(.44, snapT, t) * .65);
      if (t >= snapT) {
        const age = t - snapT;
        curBend = Math.sin(age * 145 + idx * .9) * Math.exp(-age * 11) * (sp.bend > 0 ? 48 : -48);
      }
      const ctrlX = (sp.sx + sp.ex) * .5 + nx * curBend;
      const ctrlY = (sp.sy + sp.ey) * .5 + ny * curBend;

      // 按透视缩放弧长自适应步进，保证 giant 前景环与远端细环全部严丝合缝咬合（零悬浮空隙！）
      const approxLen = Math.hypot(dx, dy) + Math.abs(curBend) * .65;
      let u = 0;
      let idxLink = 0;
      while (u <= prog && idxLink < 68) {
        const p = qPt(sp.sx, sp.sy, ctrlX, ctrlY, sp.ex, sp.ey, u);
        const ang = qAng(sp.sx, sp.sy, ctrlX, ctrlY, sp.ex, sp.ey, u);
        const sc = lerp(sp.s0, sp.s1, u);

        // 棱光外熄波（从 u=0 外门开始逐步熄暗）
        const fadeEdge = clamp(1 - (dimOut * 1.45 - u * .65));
        const dimFactor = (.24 + .76 * fadeEdge) * (1 - ramp(.92, 1.0, t));

        // 张力反弹时自中心 u=0.5 向两端奔涌的棱晶闪光！
        let glintA = 0;
        if (t >= snapT && t <= snapT + .34) {
          const distFromCenter = Math.abs(u - .5) * 2;
          const wavePos = ((t - snapT) / .24);
          glintA = Math.max(0, 1 - Math.abs(distFromCenter - wavePos) * 5.2) * (1 - snapQ * .5);
        }
        drawLink(front, p.x, p.y, ang, sc, idxLink % 2 === 0, dimFactor, glintA);
        u += (20.5 * sc) / approxLen;
        idxLink++;
      }

      // 链首棱锥（飞行中耀眼，锁紧后隐于远端门外）
      const tipP = qPt(sp.sx, sp.sy, ctrlX, ctrlY, sp.ex, sp.ey, prog);
      const tipA = qAng(sp.sx, sp.sy, ctrlX, ctrlY, sp.ex, sp.ey, prog);
      const tipVis = (1 - ramp(.88, .98, t)) * (1 - ramp(.92, 1.0, prog) * .35);
      drawSpearTip(front, tipP.x, tipP.y, tipA, lerp(sp.s0, sp.s1, prog) * 1.08, tipVis);
    });

    // 2. 中央 3 道 3D 缠绕环链（紧缚核心）
    haloSpecs.forEach(h => {
      const hProg = clamp((t - h.delay) / .11);
      if (hProg <= 0) return;
      const rad = h.deg * Math.PI / 180;
      const tighten = 1 - .22 * ramp(snapT - .03, snapT + .04, t);
      const rx = h.rx * tighten, ry = h.ry * tighten;
      const dim = 1 - ramp(.82, .99, t);
      for (let i = 0; i < h.links; i++) {
        const frac = i / h.links;
        if (frac > hProg) break;
        const a = frac * tau + t * (h.deg > 0 ? .65 : -.65);
        const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry;
        const wx = cx0 + lx * Math.cos(rad) - ly * Math.sin(rad);
        const wy = cy0 + lx * Math.sin(rad) + ly * Math.cos(rad);
        const tx = -Math.sin(a) * rx, ty = Math.cos(a) * ry;
        const tang = Math.atan2(tx * Math.sin(rad) + ty * Math.cos(rad), tx * Math.cos(rad) - ty * Math.sin(rad));
        const depthSc = .82 + .36 * (Math.sin(a) * .5 + .5);
        const glintA = t >= snapT && t <= snapT + .22 ? (1 - (t - snapT) / .22) * .85 : 0;
        drawLink(front, wx, wy, tang, depthSc, i % 2 === 0, dim, i % 3 === 0 ? glintA : 0);
      }
    });
    front.restore();

    // 3. 张力反弹冲击环（金白 + 翡翠反神性光环）
    if (t >= snapT && t < snapT + .32) {
      const sq = (t - snapT) / .32;
      light(front, cx0, cy0, 320 * (1 - sq) + 60, 220 * (1 - sq) + 40, (1 - sq) * .92, true);
      for (let j = 0; j < 4; j++) {
        const rq = clamp((t - snapT - j * .032) / .22);
        if (rq <= 0 || rq >= 1) continue;
        const rad = 36 + 380 * Math.sqrt(rq);
        arc(front, cx0, cy0, rad, rad * .62, 0, tau, j % 2 ? '#7ef2c8' : '#fff3b8', 4.0 - 2.6 * rq, (1 - rq) ** 1.25);
      }
    }

    // 4. 金屑火花（锁链交叉碰撞与反弹溅射）
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 3 === 0) {
        const crossPow = pulse(t, .28, .38, .50, .58);
        if (crossPow > 0) {
          const px = (u - .5) * 420, py = (v - .5) * 280;
          spark(px, py, c * 18, s * 18, 1.1 + z * 1.9, crossPow * (.32 + .48 * w), z > .4);
        }
      } else if (t >= snapT && t < snapT + .34) {
        const q = (t - snapT - u * .06) / (.16 + v * .18);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2) * (70 + 380 * z);
        spark(cx0 + c * d, cy0 + s * d * .78, -c * 28 * (1 - q), -s * 22 * (1 - q),
          1.2 + v * 2.1, (1 - q) * .94, w > .38);
      } else if (dimOut > 0) {
        const px = (u - .5) * 1180;
        const py = ((v + t * .18) % 1 - .5) * 680;
        spark(px, py, 0, 12 * z, .8 + z * 1.2, (1 - dimOut * .7) * (.2 + .3 * w), true);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));

    // 6 座门扉开启与收拢
    gates.forEach((gt, i) => {
      const open = pulse(t, .01 + i * .015, .12 + i * .015, .82, .96);
      put(gt.g, `translate(${gt.gx} ${gt.gy}) rotate(${(t * (i % 2 ? -32 : 32)).toFixed(1)}) scale(${(.35 + .85 * open).toFixed(2)})`, open.toFixed(3));
    });

    // 中央六角封印阵收束
    const sealVis = pulse(t, .36, .48, .74, .90);
    const sealTight = 1 - .28 * ramp(snapT - .03, snapT + .04, t);
    put(bindSeal, `translate(${cx0} ${cy0}) rotate(${(t * 28).toFixed(1)}) scale(${(1.15 - .25 * ramp(.36, .52, t)) * sealTight})`, (sealVis * .88).toFixed(3));

    // 极短反弹金白闪光（0.585 前完全清净！）
    flash.setAttribute('opacity', (pulse(t, snapT - .004, snapT + .003, snapT + .009, snapT + .020) * .46).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
