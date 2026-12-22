import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 帕拉塞尔苏斯 · 元素使的魔剑（Sword of Paracelsus）
// 5.8s 五拍编排：炼金五芒阵与五元素星位启明 → 五色流光沿阿佐特剑刃螺旋汇流 → 贤者之石调和锁定 → 彩虹元素光束横贯 → 炼金铭文缓散
const defaults = {
  id: 'paracelsus_sword',
  mainColor: '#45D4C8',
  subColor: '#FFE078',
  durationMs: 5800
};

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
  return playTemplate(container, opts, defaults, drawParacelsus);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.45 && t < 0.52) {
    amp = 2.0 * ramp(0.45, 0.52, t);
  } else if (t >= 0.52 && t < 0.74) {
    amp = 13.5 * (1 - (t - 0.52) / 0.22) ** 1.35;
  } else if (t >= 0.74 && t < 0.85) {
    amp = 2.5 * (1 - ramp(0.74, 0.85, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 238) * 0.5 + Math.cos(t * 380 + 0.4) * 0.5) * amp * 1.15,
    sy: (Math.cos(t * 295 + 0.6) * 0.55 + Math.sin(t * 422 + 1.1) * 0.45) * amp * 0.72
  };
}

function pentagramPath(r) {
  const order = [0, 2, 4, 1, 3, 0];
  return order.map((idx, i) => {
    const a = -Math.PI / 2 + (idx / 5) * tau;
    return `${i === 0 ? 'M' : 'L'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
}

function drawParacelsus(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 4118) ^ 0xA207);

  // 五大元素色：地、水、火、风、空
  const elements = ['#D9A44C', '#38A2FF', '#FF523B', '#5CF59E', '#DE88FF'];

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '36%', cy: '50%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#10343A', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '56%', 'stop-color': '#06141A', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#02070A', 'stop-opacity': 0.98 });

  // 彩虹元素光束渐变
  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-rainbow`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(beamGrad, 'stop', { offset: '0%', 'stop-color': elements[4], 'stop-opacity': 0 });
  add(beamGrad, 'stop', { offset: '18%', 'stop-color': elements[4], 'stop-opacity': 0.8 });
  add(beamGrad, 'stop', { offset: '34%', 'stop-color': elements[1], 'stop-opacity': 0.92 });
  add(beamGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(beamGrad, 'stop', { offset: '66%', 'stop-color': elements[3], 'stop-opacity': 0.92 });
  add(beamGrad, 'stop', { offset: '82%', 'stop-color': elements[2], 'stop-opacity': 0.8 });
  add(beamGrad, 'stop', { offset: '100%', 'stop-color': elements[0], 'stop-opacity': 0 });

  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': main });
  add(bladeGrad, 'stop', { offset: '45%', 'stop-color': '#F0FFFF' });
  add(bladeGrad, 'stop', { offset: '75%', 'stop-color': sub });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  const pivotX = -265;
  const arrayGroup = group(root, `translate(${pivotX} 0)`);

  // 炼金贤者之石五芒阵与双层刻度外环
  const outerRing = add(arrayGroup, 'circle', { r: 226, stroke: sub, 'stroke-width': 2.6, 'stroke-dasharray': '22 10', opacity: 0 });
  const innerRing = add(arrayGroup, 'circle', { r: 196, stroke: main, 'stroke-width': 1.8, opacity: 0 });
  const pentagram = path(arrayGroup, pentagramPath(192), { stroke: sub, 'stroke-width': 3.0, fill: 'none', opacity: 0 });

  const elemNodes = elements.map((col, i) => {
    const a = -Math.PI / 2 + (i / 5) * tau;
    const g = group(arrayGroup, `translate(${(Math.cos(a) * 192).toFixed(1)} ${(Math.sin(a) * 192).toFixed(1)})`);
    add(g, 'circle', { r: 24, fill: '#06151B', stroke: col, 'stroke-width': 2.8 });
    add(g, 'polygon', { points: '0,-13 11,0 0,13 -11,0', fill: col, opacity: 0.92 });
    return { g, col, i };
  });

  // 阿佐特魔剑本体（悬浮水平朝右）
  const swordGroup = group(root, `translate(${pivotX} 0)`);
  path(swordGroup, 'M-145 -8 L-55 -10 L-55 10 L-145 8 Z', { fill: '#2D1D10', stroke: sub, 'stroke-width': 2 });
  add(swordGroup, 'circle', { cx: -152, cy: 0, r: 14, fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.5 });
  // 护手与贤者之石晶眼
  path(swordGroup, 'M-58 -58 L-28 -18 L-28 18 L-58 58 L-42 16 L-42 -16 Z', { fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  add(swordGroup, 'ellipse', { cx: -40, cy: 0, rx: 14, ry: 20, fill: '#FFFFFF', stroke: main, 'stroke-width': 3 });
  // 宽厚魔剑剑锋
  path(swordGroup, 'M-28 -22 L195 -14 L258 0 L195 14 L-28 22 Z', {
    fill: `url(#${prefix}-blade)`, stroke: '#FFFFFF', 'stroke-width': 1.6
  });
  add(swordGroup, 'line', { x1: -22, y1: 0, x2: 246, y2: 0, stroke: main, 'stroke-width': 2.8, opacity: 0.9 });

  // 五色螺旋汇流弧带
  const spiralGroup = group(root, `translate(${pivotX} 0)`);
  const spirals = elements.map((col, i) => path(spiralGroup,
    `M-120 ${(i - 2) * 38} Q20 ${i % 2 === 0 ? -95 : 95} 140 ${i % 2 === 0 ? 75 : -75} T258 0`, {
      stroke: col, 'stroke-width': 3.4, 'stroke-dasharray': '65 40', opacity: 0
    }
  ));

  const tipHalo = halo(root, 180, 180, 0);
  put(tipHalo, `translate(${pivotX + 258} 0)`);
  const tipGlint = glint(root, pivotX + 258, 0, 1, '#FFFFFF');
  tipGlint.setAttribute('opacity', 0);

  // Beat 4: 彩虹元素光束横贯
  const beamGroup = group(root, `translate(${pivotX + 252} 0)`);
  const beamCore = add(beamGroup, 'rect', { x: 0, y: -152, width: 760, height: 304, fill: `url(#${prefix}-rainbow)`, opacity: 0 });
  const beamWhite = add(beamGroup, 'rect', { x: 0, y: -38, width: 760, height: 76, fill: '#FFFFFF', opacity: 0 });
  const beamRibbons = elements.map((col, i) => {
    const y0 = (i - 2) * 32;
    return path(beamGroup, `M0 0 Q190 ${y0 * 1.4} 380 ${-y0 * 1.2} T760 ${y0}`, {
      stroke: col, 'stroke-width': 6.5, 'stroke-dasharray': '90 30', opacity: 0
    });
  });
  const tunnelRings = Array.from({ length: 5 }, (_, i) => add(beamGroup, 'ellipse', {
    cx: 80 + i * 130, cy: 0, rx: 22, ry: 118,
    stroke: i % 2 === 0 ? sub : elements[i % 5], 'stroke-width': 3.5, opacity: 0
  }));

  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#F0FFFD', opacity: 0 });

  // 确定性元素符号浮粒（Canvas 2D）
  const glyphSparks = Array.from({ length: 55 }, (_, i) => ({
    x: pivotX + 255 + rand() * 680,
    y: (rand() - 0.5) * 320,
    vx: 160 + rand() * 260,
    vy: (rand() - 0.5) * 140,
    r: 5 + rand() * 9,
    col: elements[i % 5],
    phase: rand()
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));

    // Beat 1–5: 五芒阵旋转缩放
    const arrOp = pulse(t, 0.03, 0.20, 0.82, 0.98);
    const arrScale = lerp(0.55, 1.06, easeOutCubic(ramp(0.03, 0.28, t)));
    put(arrayGroup, `translate(${pivotX} 0) scale(${arrScale.toFixed(3)}) rotate(${(t * 42).toFixed(1)})`, arrOp.toFixed(3));
    outerRing.setAttribute('opacity', (arrOp * 0.88).toFixed(2));
    innerRing.setAttribute('opacity', (arrOp * 0.72).toFixed(2));
    pentagram.setAttribute('opacity', (arrOp * 0.92).toFixed(2));
    elemNodes.forEach(({ g, i }) => {
      const lit = ramp(0.08 + i * 0.04, 0.14 + i * 0.04, t);
      g.setAttribute('opacity', lit.toFixed(2));
    });

    // 魔剑显现与共鸣微颤
    const swordOp = pulse(t, 0.14, 0.28, 0.78, 0.94);
    const trem = t >= 0.45 && t < 0.52 ? Math.sin(t * 340) * 2.5 : 0;
    put(swordGroup, `translate(${(pivotX + trem).toFixed(1)} 0) scale(${lerp(0.84, 1.04, ramp(0.14, 0.44, t)).toFixed(3)})`, swordOp.toFixed(3));

    // 五色螺旋汇流
    const spOp = pulse(t, 0.20, 0.34, 0.52, 0.62);
    spirals.forEach((sp, i) => {
      sp.setAttribute('opacity', spOp.toFixed(2));
      sp.setAttribute('stroke-dashoffset', (-((t * 5.2 + i * 0.2) % 1) * 320).toFixed(1));
    });

    // 剑尖调和奇点
    const tipOp = pulse(t, 0.34, 0.48, 0.56, 0.68);
    tipHalo.setAttribute('opacity', (tipOp * 0.95).toFixed(2));
    put(tipGlint, `translate(${pivotX + 258} 0) scale(${(lerp(0.3, 2.0, ramp(0.42, 0.52, t)) * 96).toFixed(1)})`, tipOp.toFixed(2));

    // Beat 4: 彩虹元素光束横贯
    const beamOp = pulse(t, 0.52, 0.555, 0.74, 0.88);
    if (beamOp > 0.01) {
      const syBeam = lerp(1.26, 0.26, ramp(0.70, 0.88, t)) * (1 + 0.14 * Math.sin(t * 92));
      beamCore.setAttribute('opacity', (beamOp * 0.94).toFixed(3));
      beamCore.setAttribute('transform', `scale(1 ${syBeam.toFixed(3)})`);
      beamWhite.setAttribute('opacity', (beamOp * 0.96).toFixed(3));
      beamWhite.setAttribute('transform', `scale(1 ${(syBeam * 0.88).toFixed(3)})`);
      beamRibbons.forEach((rb, i) => {
        rb.setAttribute('opacity', (beamOp * 0.88).toFixed(2));
        rb.setAttribute('stroke-dashoffset', (-((t * 8.5 + i * 0.2) % 1) * 360).toFixed(1));
      });
      tunnelRings.forEach((r, i) => {
        const q = (t - 0.52 - i * 0.032) / 0.24;
        if (q <= 0 || q >= 1) {
          r.setAttribute('opacity', 0);
          return;
        }
        r.setAttribute('cx', (50 + 680 * easeOutCubic(q)).toFixed(1));
        r.setAttribute('ry', (72 + 125 * easeOutCubic(q)).toFixed(1));
        r.setAttribute('opacity', ((1 - q) * 0.9).toFixed(2));
      });
      light(back, 220, 0, 540 * beamOp, 240, beamOp * 0.5, false);
      light(front, pivotX + 258, 0, 220 * beamOp, 220 * beamOp, beamOp * 0.92, true);
    } else {
      beamCore.setAttribute('opacity', 0);
      beamWhite.setAttribute('opacity', 0);
      beamRibbons.forEach((rb) => rb.setAttribute('opacity', 0));
      tunnelRings.forEach((r) => r.setAttribute('opacity', 0));
    }

    flash.setAttribute('opacity', t >= 0.518 && t < 0.552 ? (0.64 * (1 - (t - 0.518) / 0.034)).toFixed(2) : 0);

    // Canvas 2D: 五色元素菱形粒子
    if (beamOp > 0.03) {
      front.save();
      front.globalCompositeOperation = 'lighter';
      glyphSparks.forEach((g) => {
        const q = (t * 2.8 + g.phase) % 1;
        const px = pivotX + 255 + q * 740;
        const py = g.y * (0.4 + q * 0.9) + Math.sin(q * tau * 2 + g.phase * 6) * 28;
        front.save();
        front.translate(px, py);
        front.rotate(q * Math.PI * 2);
        front.globalAlpha = beamOp * (1 - q) * 0.88;
        front.fillStyle = g.col;
        front.beginPath();
        front.moveTo(0, -g.r);
        front.lineTo(g.r * 0.72, 0);
        front.lineTo(0, g.r);
        front.lineTo(-g.r * 0.72, 0);
        front.closePath();
        front.fill();
        front.restore();
      });
      front.restore();
    }

    // 粒子：旋入五芒阵 → 彩虹爆发 → 缓散星尘
    if (t >= 0.14 && t < 0.52) {
      const amt = ramp(0.14, 0.48, t);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.2 + p.u) % 1);
        const r = 24 + f * 240;
        const ang = p.a + f * 2.8;
        spark(pivotX + Math.cos(ang) * r, Math.sin(ang) * r, -Math.cos(ang) * 22, -Math.sin(ang) * 22, 1.0 + p.z * 1.7, amt * (1 - f) * 0.82, i % 2 === 0);
      }
    } else if (t >= 0.52 && t < 0.86) {
      const blast = pulse(t, 0.52, 0.56, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.64); i++) {
        const p = pool[i];
        const x = pivotX + 250 + ((t - 0.52) * 1650 + p.u * 780) % 880;
        const y = (p.v - 0.5) * 320 * (0.4 + p.w * 0.8);
        spark(x, y, -54 - p.w * 40, (p.z - 0.5) * 22, 1.1 + p.z * 2.1, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.89, 0.94, 1.0);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = pivotX + (p.u - 0.2) * 760;
        const y = 180 - ((t - 0.84) * 440 + p.v * 240) % 380;
        light(front, x, y, 2.8 + p.w * 5.0, 2.8 + p.w * 5.0, emb * 0.44, i % 2 === 0);
      }
    }
  });
}
