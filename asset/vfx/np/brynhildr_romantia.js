import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 布伦希尔德 · 直至死亡拆散两人（Brynhildr Romantia）
// 6.2s 五拍编排：极光寒夜卢恩轨 → 银蓝魔枪凝铸与粉红光羽盘旋 → 十字锁定凝滞 → 流星急坠炸裂心形星光与冰棱风暴 → 凄美心痕余羽
const defaults = {
  id: 'brynhildr_romantia',
  mainColor: '#3CE0FF',
  subColor: '#FF6B9C',
  durationMs: 6200
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBrynhildr);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.45 && t < 0.52) {
    amp = 1.9 * ramp(0.45, 0.52, t);
  } else if (t >= 0.54 && t < 0.74) {
    amp = 16.5 * (1 - (t - 0.54) / 0.20) ** 1.4;
  } else if (t >= 0.74 && t < 0.85) {
    amp = 2.6 * (1 - ramp(0.74, 0.85, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * 0.6 + Math.cos(t * 395 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 288 + 0.8) * 0.6 + Math.sin(t * 425 + 1.4) * 0.4) * amp
  };
}

function heartPath(scale = 1, steps = 64) {
  const parts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * tau;
    const x = 16 * Math.sin(a) ** 3 * scale;
    const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale;
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ') + 'Z';
}

function drawBrynhildr(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 3051) ^ 0xB891);

  // 寒夜极光背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '65%', cy: '25%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#162F4A', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#091124', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#03050C', 'stop-opacity': 0.98 });

  // 魔枪银蓝渐变
  const lanceGrad = add(defs, 'linearGradient', { id: `${prefix}-lance`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(lanceGrad, 'stop', { offset: '0%', 'stop-color': '#E8FAFF' });
  add(lanceGrad, 'stop', { offset: '36%', 'stop-color': main });
  add(lanceGrad, 'stop', { offset: '70%', 'stop-color': '#1A6298' });
  add(lanceGrad, 'stop', { offset: '100%', 'stop-color': '#08203B' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 流星急坠轨迹起点 → 贯刺中心
  const startX = 430, startY = -235;
  const hitX = -95, hitY = 72;
  const trajDeg = (Math.atan2(hitY - startY, hitX - startX) * 180) / Math.PI; // ~149.7°

  // 轨迹卢恩指引线
  const railLine = add(root, 'line', {
    x1: 680, y1: -380, x2: -620, y2: 378,
    stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '14 10', opacity: 0
  });

  // 贯刺点卢恩靶环
  const targetGroup = group(root, `translate(${hitX} ${hitY})`);
  const targetRings = [96, 62, 34].map((r, i) => add(targetGroup, 'circle', {
    r, stroke: i === 1 ? sub : main, 'stroke-width': i === 0 ? 2.4 : 1.6,
    'stroke-dasharray': i === 0 ? '20 12' : 'none', opacity: 0
  }));
  const targetGlint = glint(targetGroup, 0, 0, 1, '#FFFFFF');
  targetGlint.setAttribute('opacity', 0);

  // 巨型银蓝魔枪 Brynhildr Romantia
  const lanceGroup = group(root);
  // 枪尖光翼
  path(lanceGroup, 'M-155 -28 Q-65 -72 -12 -14 L-12 14 Q-65 72 -155 28 L-90 0 Z', {
    fill: sub, opacity: 0.42
  });
  // 长枪锋刃
  path(lanceGroup, 'M240 0 L105 -20 L80 -42 L-30 -18 L-280 -6 L-280 6 L-30 18 L80 42 L105 20 Z', {
    fill: `url(#${prefix}-lance)`, stroke: '#FFFFFF', 'stroke-width': 1.5
  });
  // 枪身镂空铭文芯
  path(lanceGroup, 'M228 0 L-220 0', { stroke: '#FFFFFF', 'stroke-width': 2.6, opacity: 0.9 });
  path(lanceGroup, 'M95 -14 L30 -4 L95 14 L132 0 Z', { fill: sub, opacity: 0.85 });

  // 沿枪身盘旋的粉红光带
  const spiralRibbons = [0, 1].map((i) => path(lanceGroup,
    `M-240 ${i === 0 ? -18 : 18} Q-120 ${i === 0 ? 44 : -44} 0 ${i === 0 ? -24 : 24} Q120 ${i === 0 ? 32 : -32} 225 0`, {
      stroke: i === 0 ? sub : '#C8F4FF', 'stroke-width': 3.2, opacity: 0.85
    }
  ));

  // 音爆锥环
  const cones = Array.from({ length: 4 }, (_, i) => add(root, 'ellipse', {
    rx: 28, ry: 95, stroke: i % 2 === 0 ? '#FFFFFF' : main,
    'stroke-width': i === 0 ? 5.5 : 2.8, opacity: 0
  }));

  // 贯刺点心形星光爆发（双层参数化心形曲线）
  const heartGroup = group(root, `translate(${hitX} ${hitY})`);
  const heartHalo = halo(heartGroup, 260, 260, 0);
  const heartOuter = path(heartGroup, heartPath(12), {
    stroke: sub, 'stroke-width': 8.5, fill: 'none', opacity: 0
  });
  const heartMid = path(heartGroup, heartPath(9.6), {
    stroke: '#FFFFFF', 'stroke-width': 4.2, fill: sub, 'fill-opacity': 0.14, opacity: 0
  });
  const heartInner = path(heartGroup, heartPath(6.2), {
    stroke: main, 'stroke-width': 3.0, fill: 'none', opacity: 0
  });
  const heartStar = glint(heartGroup, 0, 0, 1, '#FFFFFF');
  heartStar.setAttribute('opacity', 0);

  // 爆发冰棱与星光闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF0F6', opacity: 0 });

  // 确定性冰晶碎瓣与粉红光羽数据（Canvas 2D）
  const feathers = Array.from({ length: 54 }, (_, i) => ({
    x0: hitX + (rand() - 0.5) * 900,
    y0: hitY + (rand() - 0.5) * 420,
    vx: (rand() - 0.5) * 180,
    vy: -60 - rand() * 140,
    size: 8 + rand() * 16,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 5,
    pink: i % 2 === 0,
    phase: rand() * tau
  }));

  const iceShards = Array.from({ length: 62 }, (_, i) => {
    const a = rand() * tau;
    const spd = 220 + rand() * 520;
    return {
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      len: 16 + rand() * 34,
      wid: 4 + rand() * 8,
      ang: a,
      delay: rand() * 0.05,
      pink: i % 4 === 0
    };
  });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));
    railLine.setAttribute('opacity', (pulse(t, 0.08, 0.22, 0.52, 0.66) * 0.58).toFixed(2));
    railLine.setAttribute('stroke-dashoffset', (-t * 260).toFixed(1));

    // 靶环旋转收缩锁定
    const tgtOp = pulse(t, 0.10, 0.24, 0.52, 0.62);
    const tgtScale = lerp(1.6, 0.72, ramp(0.18, 0.50, t));
    targetRings.forEach((c, i) => {
      c.setAttribute('opacity', (tgtOp * (i === 0 ? 0.85 : 0.72)).toFixed(2));
      c.setAttribute('transform', `scale(${tgtScale.toFixed(3)}) rotate(${(t * (i % 2 === 0 ? 90 : -110)).toFixed(1)})`);
    });
    put(targetGlint, `scale(${(lerp(0.2, 1.6, ramp(0.42, 0.52, t)) * 68).toFixed(1)})`, pulse(t, 0.44, 0.50, 0.54, 0.60).toFixed(2));

    // 魔枪沿流星轨道凝现 → 静默微颤 → 急坠贯刺
    const lanceOp = pulse(t, 0.18, 0.34, 0.62, 0.76);
    const plunge = easeInCubic(clamp((t - 0.515) / 0.045));
    const lx = lerp(startX, hitX - 42, plunge);
    const ly = lerp(startY, hitY + 24, plunge);
    const trem = t >= 0.45 && t < 0.515 ? Math.sin(t * 320) * 3.5 : 0;
    put(lanceGroup, `translate(${(lx + trem).toFixed(1)} ${(ly - trem * 0.6).toFixed(1)}) rotate(${trajDeg.toFixed(1)}) scale(${lerp(0.82, 1.18, plunge).toFixed(3)})`, lanceOp.toFixed(3));
    spiralRibbons.forEach((rb, i) => {
      rb.setAttribute('stroke-dasharray', '90 36');
      rb.setAttribute('stroke-dashoffset', (((t * 4.5 + i * 0.5) % 1) * 320).toFixed(1));
    });

    // 音爆锥环
    cones.forEach((c, i) => {
      const q = (t - 0.52 - i * 0.028) / 0.18;
      if (q <= 0 || q >= 1) {
        c.setAttribute('opacity', 0);
        return;
      }
      const cx = lerp(startX, hitX, i * 0.28 + 0.18);
      const cy = lerp(startY, hitY, i * 0.28 + 0.18);
      const e = easeOutCubic(q);
      c.setAttribute('rx', (18 + 38 * e).toFixed(1));
      c.setAttribute('ry', (48 + 145 * e).toFixed(1));
      put(c, `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${trajDeg.toFixed(1)})`, ((1 - q) * 0.9).toFixed(3));
    });

    // 心形星光炸裂与凄美心痕残留
    const boomOp = pulse(t, 0.54, 0.575, 0.78, 0.95);
    const heartScale = lerp(0.18, 1.55, easeOutCubic(ramp(0.54, 0.72, t)));
    heartHalo.setAttribute('opacity', (pulse(t, 0.54, 0.58, 0.72, 0.88) * 0.92).toFixed(2));
    put(heartOuter, `scale(${heartScale.toFixed(3)})`, (boomOp * 0.9).toFixed(3));
    put(heartMid, `scale(${(heartScale * 0.94).toFixed(3)})`, (boomOp * 0.95).toFixed(3));
    put(heartInner, `scale(${(heartScale * 0.82).toFixed(3)})`, (pulse(t, 0.55, 0.60, 0.74, 0.88) * 0.85).toFixed(3));
    put(heartStar, `scale(${(lerp(0.5, 2.1, pulse(t, 0.54, 0.565, 0.62, 0.72)) * 185).toFixed(1)})`, pulse(t, 0.54, 0.565, 0.62, 0.74).toFixed(2));

    if (boomOp > 0.02) {
      light(back, hitX, hitY, 340 * boomOp, 310 * boomOp, boomOp * 0.45, true);
      light(front, hitX, hitY, 210 * boomOp, 210 * boomOp, boomOp * 0.72, false);
    }

    flash.setAttribute('opacity', t >= 0.538 && t < 0.572 ? (0.68 * (1 - (t - 0.538) / 0.034)).toFixed(2) : 0);

    // Canvas 2D: 粉红光羽与冰棱风暴
    front.save();
    front.globalCompositeOperation = 'source-over';
    const fAlpha = pulse(t, 0.06, 0.18, 0.86, 1.0) * 0.75;
    if (fAlpha > 0.02) {
      feathers.forEach((f) => {
        const px = f.x0 + f.vx * t + Math.sin(t * 7 + f.phase) * 28;
        const py = f.y0 + f.vy * t;
        front.save();
        front.translate(px, py);
        front.rotate(f.rot0 + f.spin * t);
        front.globalAlpha = fAlpha;
        front.fillStyle = f.pink ? sub : '#D8F8FF';
        front.beginPath();
        front.ellipse(0, 0, f.size, f.size * 0.28, 0, 0, tau);
        front.fill();
        front.restore();
      });
    }
    if (t >= 0.54 && t < 0.88) {
      iceShards.forEach((sh) => {
        const q = (t - 0.54 - sh.delay) / 0.30;
        if (q <= 0 || q >= 1) return;
        const dist = easeOutCubic(q);
        const px = hitX + sh.vx * dist;
        const py = hitY + sh.vy * dist;
        front.save();
        front.translate(px, py);
        front.rotate(sh.ang);
        front.globalAlpha = (1 - q) ** 1.15 * 0.9;
        front.fillStyle = sh.pink ? sub : '#D8FAFF';
        front.beginPath();
        front.moveTo(sh.len, 0);
        front.lineTo(0, -sh.wid);
        front.lineTo(-sh.len * 0.5, 0);
        front.lineTo(0, sh.wid);
        front.closePath();
        front.fill();
        front.restore();
      });
    }
    front.restore();

    // 粒子：汇聚卢恩星尘 → 粉蓝冰雾爆散 → 温柔漂浮余芒
    if (t >= 0.16 && t < 0.53) {
      const amt = ramp(0.16, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.1 + p.u) % 1);
        const r = 20 + f * 260;
        spark(startX + p.c * r, startY + p.s * r * 0.75, -p.c * 22, -p.s * 22, 1.0 + p.z * 1.6, amt * (1 - f) * 0.8, i % 2 === 0);
      }
    } else if (t >= 0.53 && t < 0.86) {
      const blast = pulse(t, 0.53, 0.57, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.65); i++) {
        const p = pool[i];
        const q = (t - 0.53) * (1.2 + p.w * 1.4);
        const r = 35 + easeOutCubic(Math.min(1, q)) * (260 + p.v * 340);
        spark(hitX + p.c * r, hitY + p.s * r, p.c * 32, p.s * 32, 1.1 + p.z * 2.1, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.89, 0.94, 1.0);
      for (let i = 0; i < Math.floor(pool.length * 0.26); i++) {
        const p = pool[i];
        const x = hitX + (p.u - 0.5) * 620;
        const y = hitY + 120 - ((t - 0.84) * 420 + p.v * 240) % 380;
        light(front, x, y, 2.6 + p.w * 4.8, 2.6 + p.w * 4.8, emb * 0.45, i % 2 === 0);
      }
    }
  });
}
