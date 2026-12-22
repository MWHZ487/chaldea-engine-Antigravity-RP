import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 075 · 安娜（美杜莎 Lancer） · 不死斩断之镰（Harpe · Caress of the Medusa）
// 视觉方向：镰钩折回，切出第二条反向弧
const defaults = {
  id: 'ana_harpe',
  mainColor: '#C26BFF',
  subColor: '#F0E2FF',
  durationMs: 5000,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2;
};
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawHarpe);
}

// 两道斩击曲线（第一弧：右上 → 左下；折回钩咬；第二反向弧：左下 → 右上，精确交叉！）
function arcPoint1(u) {
  // 二次贝塞尔: (420,-220) -> (-120,-80) -> (-390,190)
  const m = 1 - u;
  return {
    x: m * m * 420 + 2 * m * u * (-120) + u * u * (-390),
    y: m * m * (-220) + 2 * m * u * (-80) + u * u * 190,
  };
}

function arcPoint2(u) {
  // 折回反向弧: (-390,190) -> (-30,115) -> (450,-165)
  const m = 1 - u;
  return {
    x: m * m * (-390) + 2 * m * u * (-30) + u * u * 450,
    y: m * m * 190 + 2 * m * u * 115 + u * u * (-165),
  };
}

const s1Start = 0.40;
const s1End = 0.51;
const hookPivot = 0.53;
const s2Start = 0.57;
const s2End = 0.69;

function shake(t) {
  let amp = 0;
  if (t >= 0.34 && t < s1Start) amp = 1.8 * ramp(0.34, s1Start, t);
  if (t >= s1Start && t < s1Start + 0.08) amp = Math.max(amp, 9.5 * (1 - (t - s1Start) / 0.08) ** 1.4);
  if (t >= hookPivot && t < hookPivot + 0.07) amp = Math.max(amp, 11.0 * (1 - (t - hookPivot) / 0.07) ** 1.5);
  if (t >= s2Start + 0.03 && t < s2Start + 0.16) amp = Math.max(amp, 14.5 * (1 - (t - (s2Start + 0.03)) / 0.13) ** 1.4);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 285) * 0.6 + Math.cos(t * 432 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 252 + 1.1) * 0.62 + Math.sin(t * 378 + 2.3) * 0.38) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: 0.5, cy: 0.5, r: 0.72 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#231336', 'stop-opacity': 0.84 });
  add(bg, 'stop', { offset: 0.55, 'stop-color': '#10091e', 'stop-opacity': 0.9 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#05030b', 'stop-opacity': 0.97 });

  const blade = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: 0, y1: 0, x2: 1, y2: 1 });
  add(blade, 'stop', { offset: 0, 'stop-color': '#FFFFFF' });
  add(blade, 'stop', { offset: 0.25, 'stop-color': sub });
  add(blade, 'stop', { offset: 0.62, 'stop-color': main });
  add(blade, 'stop', { offset: 1, 'stop-color': '#3e1869' });

  const steel = add(defs, 'linearGradient', { id: `${prefix}-steel`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(steel, 'stop', { offset: 0, 'stop-color': '#f4edff' });
  add(steel, 'stop', { offset: 0.45, 'stop-color': '#8566ad' });
  add(steel, 'stop', { offset: 1, 'stop-color': '#26143b' });

  return {
    bg: `url(#${prefix}-bg)`,
    blade: `url(#${prefix}-blade)`,
    steel: `url(#${prefix}-steel)`,
  };
}

function makeHarpeWeapon(fx, parent, steelFill, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 幽紫链条尾饰
  path(g, 'M-150 28 Q-190 48 -230 22 T-310 30', {
    stroke: sub, 'stroke-width': 3.2, 'stroke-dasharray': '10 6', opacity: 0.85,
  });
  // 裹布长柄
  path(g, 'M-155 24 L-12 0 L-10 10 L-152 34 Z', {
    fill: '#231630', stroke: '#d8baff', 'stroke-width': 1.2,
  });
  // 护手与宝石锚
  path(g, 'M-18 -14 L6 -6 L4 18 L-20 12 Z', {
    fill: steelFill, stroke: '#fff4ff', 'stroke-width': 1.2,
  });
  add(g, 'circle', { cx: -6, cy: 3, r: 4.5, fill: main, stroke: '#fff', 'stroke-width': 1 });
  // 标志性 Harpe 月牙主刃 + 向后折回的倒钩刺！
  path(g,
    'M-2 -4 C42 -58 122 -72 184 -18 ' +
    'C138 -36 74 -34 32 8 ' +
    // 倒钩尖刺（Harpe 的核心辨识结构！）
    'L58 46 L16 20 L-6 12 Z',
    { fill: steelFill, stroke: '#ffffff', 'stroke-width': 1.8 }
  );
  // 刃锋紫晶发光脉
  path(g, 'M4 -2 C46 -50 118 -62 178 -18', {
    stroke: sub, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.96,
  });
  // 倒钩内锋紫光
  path(g, 'M30 8 L54 42 L20 18', {
    stroke: main, 'stroke-width': 2.2, 'stroke-linejoin': 'round', opacity: 0.95,
  });
  return g;
}

function drawHarpe(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `ana_harpe-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(75075);

  const world = group(scene);
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 魔眼微纹圆环（Beat 1–2 氛围锁定）
  const sigilGroup = group(world);
  add(sigilGroup, 'ellipse', { rx: 215, ry: 215, stroke: main, 'stroke-width': 1.6, 'stroke-dasharray': '14 12', opacity: 0.45 });
  add(sigilGroup, 'ellipse', { rx: 148, ry: 148, stroke: sub, 'stroke-width': 1.2, opacity: 0.38 });
  path(sigilGroup, 'M-82 0 Q0 -58 82 0 Q0 58 -82 0 Z', {
    stroke: sub, 'stroke-width': 1.6, fill: 'rgba(194,107,255,0.08)', opacity: 0.72,
  });
  add(sigilGroup, 'ellipse', { rx: 10, ry: 32, fill: main, opacity: 0.65 });

  // 第一道与第二道 SVG 留痕刃scar（余韵阶段留存）
  const scar1 = path(world, 'M420 -220 Q-120 -80 -390 190', {
    stroke: sub, 'stroke-width': 3.6, 'stroke-linecap': 'round', opacity: 0,
  });
  const scar2 = path(world, 'M-390 190 Q-30 115 450 -165', {
    stroke: '#FFFFFF', 'stroke-width': 4.2, 'stroke-linecap': 'round', opacity: 0,
  });

  // 英雄武器：Harpe 镰钩本体
  const harpe = makeHarpeWeapon(fx, world, paints.steel, main, sub);

  // 折回咬合点的闪烁十字星与锁环
  const hookRing = add(world, 'circle', {
    cx: -390, cy: 190, r: 22, stroke: sub, 'stroke-width': 2.8, opacity: 0,
  });
  const hookGlint = glint(world, -390, 190, 32, '#FFFFFF');
  hookGlint.setAttribute('opacity', 0);

  // 双弧交汇处的碎裂十字星爆（不死概念斩断！）
  const crossStar = glint(world, 36, 48, 42, '#FFFFFF');
  crossStar.setAttribute('opacity', 0);

  // 碎裂紫晶“不死封印”碎片
  const shards = Array.from({ length: 18 }, () => {
    const a = rand() * tau;
    const spd = 90 + rand() * 240;
    return {
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: rand() * 360,
      spin: (rand() - 0.5) * 480,
      s: 6 + rand() * 14,
      el: path(world, 'M0 -1 L0.45 0 L0 1 L-0.45 0 Z', {
        fill: rand() > 0.4 ? sub : main, opacity: 0,
      }),
    };
  });

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#F7EAFF', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.14, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.96);

    const sgOp = pulse(t, 0.04, 0.18, 0.72, 0.92);
    const sgScale = lerp(0.75, 1.06, easeOutCubic(ramp(0.04, 0.34, t)));
    put(sigilGroup, `scale(${sgScale.toFixed(3)}) rotate(${(t * 22).toFixed(1)})`, sgOp);

    // 武器运动编排：蓄势 → 第一弧挥斩 → 左下折回 → 第二反向弧斩回 → 隐退
    let hx = 340, hy = -190, hang = -25, hScale = 1.0, hOp = 0;
    if (t < s1Start) {
      const k = easeOutCubic(ramp(0.14, 0.34, t));
      hOp = ramp(0.14, 0.24, t);
      hx = lerp(490, 390, k);
      hy = lerp(-240, -205, k);
      hang = lerp(-62, -18, k) + Math.sin(t * 48) * 2 * ramp(0.32, s1Start, t);
      hScale = lerp(0.82, 1.05, k);
    } else if (t <= s1End) {
      const u = easeInOutCubic((t - s1Start) / (s1End - s1Start));
      const p = arcPoint1(u);
      hx = p.x; hy = p.y;
      hang = lerp(115, 205, u);
      hOp = 1; hScale = 1.12;
    } else if (t < s2Start) {
      // 折回关键动作：镰钩在 (-390,190) 猛然翻转倒扣！
      const u = easeInOutCubic((t - s1End) / (s2Start - s1End));
      hx = lerp(-390, -372, Math.sin(u * Math.PI));
      hy = lerp(190, 178, Math.sin(u * Math.PI));
      hang = lerp(205, -28, u);
      hOp = 1; hScale = 1.16;
    } else if (t <= s2End) {
      const u = easeInOutCubic((t - s2Start) / (s2End - s2Start));
      const p = arcPoint2(u);
      hx = p.x; hy = p.y;
      hang = lerp(-28, -110, u);
      hOp = 1; hScale = 1.18;
    } else {
      const q = ramp(s2End, 0.86, t);
      hx = lerp(450, 520, q);
      hy = lerp(-165, -210, q);
      hang = -110 - q * 18;
      hOp = 1 - q; hScale = 1.05 - q * 0.2;
    }
    put(harpe, `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${hang.toFixed(1)}) scale(${hScale.toFixed(3)})`, hOp);

    // 折回点钩咬闪光
    const hp = pulse(t, hookPivot - 0.015, hookPivot + 0.015, hookPivot + 0.04, hookPivot + 0.11);
    hookRing.setAttribute('r', (16 + easeOutCubic(clamp((t - hookPivot) / 0.12)) * 58).toFixed(1));
    hookRing.setAttribute('opacity', hp * 0.92);
    put(hookGlint, `translate(-390 190) scale(${lerp(0.3, 2.3, hp)}) rotate(${t * 110})`, hp);

    // 余痕剑疤
    const sc1 = pulse(t, s1Start + 0.06, s1End + 0.02, 0.78, 0.98);
    const sc2 = pulse(t, s2Start + 0.06, s2End + 0.02, 0.82, 1.0);
    scar1.setAttribute('opacity', sc1 * 0.65);
    scar2.setAttribute('opacity', sc2 * 0.82);

    // 双弧交汇爆裂
    const crossT = s2Start + 0.055;
    const cp = pulse(t, crossT, crossT + 0.02, crossT + 0.08, crossT + 0.22);
    put(crossStar, `translate(36 48) scale(${lerp(0.2, 2.6, cp)}) rotate(${t * 75})`, cp);

    shards.forEach((s) => {
      const q = (t - crossT) / 0.34;
      if (q <= 0 || q >= 1) { s.el.setAttribute('opacity', 0); return; }
      const d = easeOutCubic(q);
      put(s.el, `translate(${(36 + s.vx * d).toFixed(1)} ${(48 + s.vy * d).toFixed(1)}) rotate(${(s.rot + s.spin * q).toFixed(1)}) scale(${s.s})`, (1 - q) ** 1.15);
    });

    const fPeak = pulse(t, crossT, crossT + 0.012, crossT + 0.022, crossT + 0.055);
    flash.setAttribute('opacity', fPeak * 0.34);
  };

  function drawRibbon(ctx, pointFn, startU, endU, maxW, alpha, primary, highlight) {
    if (alpha <= 0.01 || endU <= startU) return;
    const steps = 28;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const u = lerp(startU, endU, f);
      const p = pointFn(u);
      const pNext = pointFn(Math.min(1, u + 0.01));
      const pPrev = pointFn(Math.max(0, u - 0.01));
      const dx = pNext.x - pPrev.x;
      const dy = pNext.y - pPrev.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const w = maxW * Math.sin(f * Math.PI) ** 0.72;
      leftPts.push({ x: p.x + nx * w, y: p.y + ny * w });
      rightPts.push({ x: p.x - nx * w, y: p.y - ny * w });
    }
    ctx.save();
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = primary;
    ctx.beginPath();
    leftPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
    ctx.closePath();
    ctx.fill();

    // 锋利高光内弧
    ctx.strokeStyle = highlight;
    ctx.lineWidth = Math.max(2, maxW * 0.24);
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * 0.96;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = lerp(startU, endU, i / steps);
      const p = pointFn(u);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.14, 0.86, 1.0);

    // 第一道斩击弧（右上 → 左下）
    const u1 = clamp((t - s1Start) / (s1End - s1Start));
    const a1 = pulse(t, s1Start, s1Start + 0.02, s1End + 0.06, s1End + 0.24);
    if (a1 > 0.01) {
      const startU = Math.max(0, u1 - 0.85);
      drawRibbon(front, arcPoint1, startU, Math.min(1, u1 + 0.02), 34 * a1, a1, main, sub);
    }

    // 折回点紫晶环爆
    const pAge = (t - hookPivot) / 0.18;
    if (pAge > 0 && pAge < 1) {
      const k = easeOutCubic(pAge);
      arc(front, -390, 190, 16 + k * 90, 16 + k * 90, 0, tau, sub, 3.8 * (1 - pAge), 1 - pAge);
      light(front, -390, 190, 85 * (1 - pAge * 0.4), 85 * (1 - pAge * 0.4), (1 - pAge) * 0.9, true);
    }

    // 第二道反向斩击弧（折回！左下 → 右上）
    const u2 = clamp((t - s2Start) / (s2End - s2Start));
    const a2 = pulse(t, s2Start, s2Start + 0.02, s2End + 0.08, s2End + 0.28);
    if (a2 > 0.01) {
      const startU = Math.max(0, u2 - 0.92);
      drawRibbon(front, arcPoint2, startU, Math.min(1, u2 + 0.02), 44 * a2, a2, main, '#FFFFFF');
    }

    // 双弧交汇爆裂光晕
    const crossT = s2Start + 0.055;
    const cAge = (t - crossT) / 0.25;
    if (cAge > 0 && cAge < 1) {
      const fade = (1 - cAge) ** 1.3;
      light(front, 36, 48, 120 + cAge * 160, 120 + cAge * 160, fade * 0.95, true);
      light(back, 36, 48, 190 + cAge * 210, 90 + cAge * 90, fade * 0.6, false);
    }

    // 漂浮紫光刃尘与余辉火花
    const count = Math.min(pool.length, 210);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      if (t >= s1Start && t < 0.85) {
        const pt = i % 2 === 0 ? arcPoint1(p.u) : arcPoint2(p.u);
        const spread = ramp(s1Start, 0.78, t) * (35 + p.w * 80);
        const sx = pt.x + p.c * spread;
        const sy = pt.y + p.s * spread;
        spark(sx, sy, p.c * 14, p.s * 14, 0.9 + p.z * 1.9, env * 0.72 * (1 - ramp(0.68, 0.94, t)), i % 3 === 0);
      } else {
        const x = (p.u - 0.5) * 1200;
        const y = (p.v - 0.5) * 600;
        light(back, x, y, 4 + p.w * 7, 4 + p.w * 7, env * 0.28, i % 2 === 0);
      }
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
