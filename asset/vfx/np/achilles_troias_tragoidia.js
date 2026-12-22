import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 041 · 阿喀琉斯 · 疾风怒涛的不死战车（Troias Tragoidia）
// 5.4s 五拍编排：车轮擦过前景，尾迹压成流星
// 1. 0.00–0.18 苍蓝疾风隧道：斜向希腊回纹风轨开启，音爆气浪前涌
// 2. 0.18–0.34 战车疾驰逼近：青铜金饰战车轮与双神骏流光从远端斜向切入
// 3. 0.34–0.40 极速掠影瞬停：巨大战车轮边缘抵近前景，金属冷锋闪烁
// 4. 0.40–0.76 车轮擦过前景，尾迹压成流星：巨型透视车轮高速横切前景，背后拖拽高度压缩的苍蓝流金流星尾迹与马赫音爆环，锁步震屏
// 5. 0.76–1.00 流星余痕：尾迹收细为一缕苍银长痕与渐散星尘
const defaults = {
  id: 'achilles_troias_tragoidia',
  mainColor: '#3CC6FF',
  subColor: '#FFF09A',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawTroias);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.40 && t < 0.62) {
    amp = 15.0 * Math.sin(clamp((t - 0.40) / 0.22) * Math.PI);
  } else if (t >= 0.62 && t < 0.78) {
    amp = 4.2 * (1 - ramp(0.62, 0.78, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 280) * 0.68 + Math.cos(t * 425) * 0.32) * amp,
    sy: (Math.cos(t * 212 + 0.9) * 0.52 + Math.sin(t * 340) * 0.48) * amp * 0.72
  };
}

function drawTroias(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 苍青疾风深空渐变
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#031224', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#041E36', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020B16', 'stop-opacity': 0.96 });

  // 流星压缩尾迹渐变
  const cometGrad = add(defs, 'linearGradient', { id: `${prefix}-comet`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(cometGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(cometGrad, 'stop', { offset: '35%', 'stop-color': main, 'stop-opacity': 0.78 });
  add(cometGrad, 'stop', { offset: '78%', 'stop-color': sub, 'stop-opacity': 0.95 });
  add(cometGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });

  // 战车青铜金轮金属渐变
  const bronzeGrad = add(defs, 'linearGradient', { id: `${prefix}-bronze`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(bronzeGrad, 'stop', { offset: '0%', 'stop-color': '#FFF3B0' });
  add(bronzeGrad, 'stop', { offset: '48%', 'stop-color': '#D9A441' });
  add(bronzeGrad, 'stop', { offset: '100%', 'stop-color': '#6E470B' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 整体斜向动态轴（从左下冲向右上，-9° 疾驰角）
  const track = group(root, 'rotate(-9)');

  // Beat 1: 苍蓝疾风流线底纹与希腊风轨
  const windGroup = group(track);
  const windLines = Array.from({ length: 18 }, (_, i) => {
    const y = (i - 8.5) * 34;
    return add(windGroup, 'line', {
      x1: -760, y1: y, x2: 760, y2: y,
      stroke: i % 4 === 0 ? sub : main,
      'stroke-width': i % 4 === 0 ? 2.0 : 1.1,
      'stroke-dasharray': `${120 + (i % 5) * 65} ${90 + (i % 3) * 45}`,
      opacity: 0.45
    });
  });

  // Beat 4: 高度压缩的流星尾迹层
  const cometGroup = group(track);
  path(cometGroup, 'M-760 -52 L180 -18 L240 0 L180 18 L-760 52Z', { fill: main, opacity: 0.28 });
  const cometMid = path(cometGroup, 'M-740 -28 L180 -9 L235 0 L180 9 L-740 28Z', { fill: `url(#${prefix}-comet)`, opacity: 0.96 });
  const cometCore = path(cometGroup, 'M-680 -7 L210 -2 L245 0 L210 2 L-680 7Z', { fill: '#FFFFFF', opacity: 1 });

  // 马赫音爆环
  const machRings = [0, 1, 2, 3, 4].map((i) =>
    add(track, 'ellipse', {
      cx: 0, cy: 0, rx: 14, ry: 48,
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 3.2 - i * 0.45,
      opacity: 0
    })
  );

  // 精雕战车轮（巨型前景透视轮）
  const wheelWrap = group(track);
  const wheelSpin = group(wheelWrap);
  // 外轮发光气旋
  add(wheelWrap, 'circle', { r: 214, stroke: main, 'stroke-width': 8, opacity: 0.34 });
  // 青铜厚轮辋
  add(wheelSpin, 'circle', { r: 196, stroke: `url(#${prefix}-bronze)`, 'stroke-width': 22 });
  add(wheelSpin, 'circle', { r: 207, stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0.92 });
  add(wheelSpin, 'circle', { r: 185, stroke: sub, 'stroke-width': 1.5, 'stroke-dasharray': '18 10', opacity: 0.85 });
  // 8 根流线青铜轮辐与装饰环
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau;
    const x2 = Math.cos(a) * 186;
    const y2 = Math.sin(a) * 186;
    add(wheelSpin, 'line', { x1: 0, y1: 0, x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: `url(#${prefix}-bronze)`, 'stroke-width': 12 });
    add(wheelSpin, 'line', { x1: 0, y1: 0, x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: '#FFF7C8', 'stroke-width': 2.2, opacity: 0.85 });
  }
  // 锋利刀刃车轴毂
  path(wheelSpin, 'M0 -42 L14 -14 L42 0 L14 14 L0 42 L-14 14 L-42 0 L-14 -14Z', {
    fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.5
  });
  add(wheelSpin, 'circle', { r: 22, fill: '#FFFFFF' });
  const wheelHalo = halo(wheelWrap, 220, 220, 0.45);
  put(wheelHalo, 'translate(0 0)');

  // 车体疾风剪影（轮后上方）
  const rimFlash = glint(track, 0, 0, 145, '#FFFFFF');
  // 尾迹细流星痕（Beat 5）
  const afterStreak = add(track, 'line', { x1: -760, y1: 0, x2: 760, y2: 0, stroke: '#FFFFFF', 'stroke-width': 2.4, opacity: 0 });
  const afterHalo = add(track, 'line', { x1: -760, y1: 0, x2: 760, y2: 0, stroke: main, 'stroke-width': 10, opacity: 0 });
  const farStar = glint(track, 510, 0, 62, sub);

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8F9FF', opacity: 0 });

  const rand = randomSource((opts.seed ?? 41) + 412);
  const gusts = Array.from({ length: 24 }, () => ({
    y: (rand() - 0.5) * 380,
    len: 120 + rand() * 240,
    spd: 1.6 + rand() * 2.2,
    phase: rand(),
    thick: 1.2 + rand() * 2.6,
    isGold: rand() < 0.35
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.09, 0.88, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: 疾风流线不断加速
    const windOp = pulse(t, 0.02, 0.14, 0.78, 0.94);
    windGroup.setAttribute('opacity', (windOp * (0.55 + 0.45 * pulse(t, 0.36, 0.44, 0.65, 0.80))).toFixed(2));
    windLines.forEach((ln, i) => {
      const spd = 1200 + (i % 4) * 380;
      ln.setAttribute('stroke-dashoffset', (t * spd).toFixed(1));
    });

    // Beat 2-4: 战车轮由远小拉近 → 剧烈放大擦过前景！
    let wx = -540;
    let wy = 45;
    let wSc = 0.25;
    let wOp = 0;
    if (t < 0.34) {
      const q = easeOutCubic(clamp((t - 0.14) / 0.20));
      wx = lerp(-760, -290, q);
      wy = lerp(65, 18, q);
      wSc = lerp(0.18, 0.56, q);
      wOp = pulse(t, 0.14, 0.20, 0.95, 1);
    } else if (t < 0.40) {
      // 瞬停拉满张力
      const q = (t - 0.34) / 0.06;
      wx = lerp(-290, -245, q);
      wy = lerp(18, 12, q);
      wSc = lerp(0.56, 0.66, q);
      wOp = 1;
    } else {
      // 猛然横切擦过前景放大
      const q = easeInOutCubic(clamp((t - 0.40) / 0.24));
      wx = lerp(-245, 920, q);
      wy = lerp(12, 8, q);
      wSc = lerp(0.66, 1.48, easeOutCubic(clamp((t - 0.40) / 0.16)));
      wOp = 1 - ramp(0.60, 0.68, t);
    }
    const rot = t * (t >= 0.40 ? 1850 : 980);
    // 压扁透视感让车轮像斜侧擦过镜头
    put(wheelWrap, `translate(${wx.toFixed(1)} ${wy.toFixed(1)}) scale(${(wSc * 0.72).toFixed(3)} ${wSc.toFixed(3)})`, wOp.toFixed(3));
    put(wheelSpin, `rotate(${rot.toFixed(1)})`);

    // 轮缘锐利冷锋 glint
    const glintOp = pulse(t, 0.34, 0.39, 0.42, 0.50);
    put(rimFlash, `translate(${(wx + 95 * wSc).toFixed(1)} ${(wy - 8 * wSc).toFixed(1)}) scale(${(0.3 + 1.15 * glintOp).toFixed(2)})`, glintOp.toFixed(2));

    // Beat 4: 尾迹压成极速流星
    const cometOp = pulse(t, 0.39, 0.44, 0.68, 0.82);
    if (cometOp > 0.01) {
      const sweep = easeOutCubic(clamp((t - 0.40) / 0.14));
      const squeeze = lerp(1.65, 0.28, ramp(0.46, 0.78, t));
      const tipX = lerp(-220, 620, sweep);
      put(cometGroup, `translate(${tipX.toFixed(1)} 0) scale(${lerp(0.6, 1.35, sweep).toFixed(3)} ${squeeze.toFixed(3)})`, cometOp.toFixed(3));
      light(front, tipX - 180, 0, 420, 68 * squeeze, cometOp * 0.68, true);
    } else {
      cometGroup.setAttribute('opacity', 0);
    }

    // 马赫音爆环沿轨炸开
    machRings.forEach((el, i) => {
      const q = (t - 0.42 - i * 0.036) / 0.24;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      el.setAttribute('cx', (-220 + i * 175).toFixed(1));
      el.setAttribute('rx', (14 + 36 * ease).toFixed(1));
      el.setAttribute('ry', (48 + 195 * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.92).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.42 && t < 0.445 ? (0.48 * (1 - (t - 0.42) / 0.025)).toFixed(2) : 0);

    // Beat 5: 尾迹收细为流星长痕与孤星
    const afterOp = pulse(t, 0.68, 0.76, 0.92, 1);
    afterStreak.setAttribute('opacity', (afterOp * 0.92).toFixed(2));
    afterHalo.setAttribute('opacity', (afterOp * 0.48).toFixed(2));
    put(farStar, `translate(510 0) scale(${lerp(1.25, 0.45, ramp(0.76, 0.96, t)).toFixed(2)})`, afterOp.toFixed(2));

    // Canvas 2D 斜向高速风切线
    if (t >= 0.20 && t <= 0.86) {
      const gOp = pulse(t, 0.20, 0.36, 0.72, 0.86);
      front.save();
      front.rotate((-9 * Math.PI) / 180);
      gusts.forEach((g) => {
        const fxPos = lerp(820, -820, (t * g.spd + g.phase) % 1);
        front.globalAlpha = gOp * 0.56;
        front.strokeStyle = g.isGold ? sub : main;
        front.lineWidth = g.thick;
        front.beginPath();
        front.moveTo(fxPos, g.y);
        front.lineTo(fxPos + g.len, g.y);
        front.stroke();
      });
      front.restore();
    }

    // 疾风与金火星粒子
    if (t >= 0.36 && t < 0.84) {
      const pOp = pulse(t, 0.36, 0.44, 0.70, 0.84);
      for (let i = 0; i < Math.floor(pool.length * 0.58); i++) {
        const p = pool[i];
        const x = lerp(-640, 660, (t * 2.8 + p.u) % 1);
        const y = (p.v - 0.5) * (120 + 210 * pOp) - x * 0.16;
        spark(x, y, -(38 + p.w * 84), 6 + p.w * 12, 1.1 + p.z * 2.0, pOp * 0.85, i % 3 === 0);
      }
    } else if (t >= 0.80) {
      const emb = pulse(t, 0.80, 0.85, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.2); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160;
        const y = (p.v - 0.5) * 440;
        light(front, x, y, 2.6 + p.w * 5.0, 2.6 + p.w * 5.0, emb * 0.4, i % 2 === 0);
      }
    }
  });
}
