import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 151B · 梣〔水镜分案〕 · 孵化希望夏之水镜（Summer Pool Dozmary）。
// 7.8s 完整 FGO 节奏 + 强化 Canvas 2D 聚光旋涡、8芒衍射耀斑、多重冲击锥与棱镜飞羽粒子。
const texture = new URL('../media/151-lake.png', import.meta.url).href;
const defaults = { id: 'aesc_summer_mirror', mainColor: '#3BC8E8', subColor: '#FFF2C6', durationMs: 7800 };
const waterCenterY = 96;
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSummerMirror);
}

function makeBlade(fx, parent, fillMain, fillEdge, isRefl = false) {
  const { group, path, add, sub } = fx;
  const g = group(parent);
  path(g, 'M0 -180 L9 -148 L6.4 -10 L0 -10 Z', { fill: fillMain, opacity: isRefl ? .36 : .95 });
  path(g, 'M0 -180 L-9 -148 L-6.4 -10 L0 -10 Z', { fill: fillEdge, opacity: isRefl ? .28 : .9 });
  path(g, 'M0 -178 L0 -12', { stroke: '#ffffff', 'stroke-width': isRefl ? .7 : 1.35, opacity: isRefl ? .35 : .94 });
  path(g, 'M-24 -8 L-11 -16 L11 -16 L24 -8 L10 0 L-10 0 Z', { fill: sub, opacity: isRefl ? .22 : .92 });
  add(g, 'rect', { x: -2.2, y: 0, width: 4.4, height: 28, fill: '#225878', opacity: isRefl ? .2 : .85 });
  return g;
}

// Canvas 2D 八芒星衍射爆斑与横向变形光条
function drawStarburst(ctx, cx, cy, q, size, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .1, q) * (1 - q) ** 1.25;
  ctx.save();
  ctx.translate(cx, cy);
  // 宽横变形光带
  const w = size * (1.6 + q * 2.2), h = (10 - q * 7);
  ctx.globalAlpha = a * .92;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(.35, main);
  g.addColorStop(.5, '#ffffff');
  g.addColorStop(.65, sub);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h / 2, w * 2, h);

  // 旋转 8 芒尖锐星刺
  ctx.rotate(q * .35);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = (i % 2 ? size * .62 : size * 1.15) * (.55 + q * .85);
    const base = (i % 2 ? 3.5 : 6.5) * (1 - q * .6);
    ctx.fillStyle = i % 2 ? sub : '#ffffff';
    ctx.globalAlpha = a * (i % 2 ? .72 : .95);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(base, 0);
    ctx.lineTo(0, len);
    ctx.lineTo(-base, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Canvas 2D 齐射光锥冲击波
function drawShockCone(ctx, x, y, angleDeg, q, maxR, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = (1 - q) ** 1.35;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * Math.PI / 180);
  const r = 14 + maxR * Math.sqrt(q);
  ctx.globalAlpha = a * .85;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6 * (1 - q * .7);
  ctx.beginPath();
  ctx.ellipse(0, -40 - q * 85, r, r * .24, 0, 0, tau);
  ctx.stroke();
  ctx.globalAlpha = a * .55;
  ctx.strokeStyle = main;
  ctx.lineWidth = 4.5 * (1 - q * .7);
  ctx.beginPath();
  ctx.ellipse(0, -22 - q * 50, r * .72, r * .18, 0, 0, tau);
  ctx.stroke();
  ctx.restore();
}

function drawSummerMirror(fx) {
  const { scene, svg, group, path, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const grad = (id, stops, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };

  const fillMain = grad('sm-m', [[0, '#ffffff'], [.38, '#a6eeff'], [1, '#2694bc']]);
  const fillEdge = grad('sm-e', [[0, '#fffdf3'], [.45, '#ffe7a8'], [1, '#5cb9d6']]);
  const rayGrad = grad('sm-ray', [[0, '#ffffff', 0], [.22, '#fff8dc', .92], [.65, main, .62], [1, '#ffffff', 0]]);

  const reflClip = add(defs, 'clipPath', { id: `${prefix}-lake-clip` });
  add(reflClip, 'ellipse', { cx: 0, cy: waterCenterY, rx: 530, ry: 116 });

  const backRing = group(scene);
  const lakeGroup = group(scene);
  const reflLayer = group(scene);
  reflLayer.setAttribute('clip-path', `url(#${prefix}-lake-clip)`);
  const rayLayer = group(scene);
  const bladeLayer = group(scene);
  const foreGlint = group(scene);

  const imgW = 1150, imgH = imgW * 756 / 1344;
  const imgY = waterCenterY - imgH * 0.656;
  const lakeImg = add(lakeGroup, 'image', { x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture });
  lakeImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  ring(backRing, 245, sub, .95, '22 10 3 10');
  ring(backRing, 290, main, .7, '6 10');
  path(backRing, 'M-390 12 Q0 -230 390 12', { stroke: sub, 'stroke-width': 1.15, opacity: .6 });

  const slots = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => {
    const absK = Math.abs(k);
    const delay = absK * .032;
    const baseX = k * 42;
    const targetX = k * 84;
    const targetAngle = k * 13;
    const scale = 1 - absK * .078;
    const blade = makeBlade(fx, bladeLayer, fillMain, fillEdge, false);
    const refl = makeBlade(fx, reflLayer, fillMain, fillEdge, true);
    const ray = add(rayLayer, 'rect', {
      x: -11, y: -560, width: 22, height: 540, rx: 11, fill: rayGrad, opacity: 0
    });
    return { k, absK, delay, baseX, targetX, targetAngle, scale, blade, refl, ray, fire: .62 + absK * .022 };
  });

  const crownFlare = group(foreGlint);
  glint(crownFlare, 0, 0, 108, '#fffdf0');
  ring(crownFlare, 42, sub, 1.45);

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const lakeIn = pulse(t, 0, .18, .85, .99);
    const gather = pulse(t, .40, .54, .61, .66);
    const volley = pulse(t, .61, .66, .74, .93);

    light(back, 0, -52, 410, 240, lakeIn * .32 + gather * .28 + volley * .48, true);
    light(back, 0, waterCenterY, 490, 78, lakeIn * .30, false);

    // 聚光阶段的旋转金色光弧旋涡
    if (gather > 0) {
      front.save();
      front.translate(0, -48);
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const pull = ramp(.40, .61, t);
        const rad = (1 - pull * .64) * (155 + rIdx * 82);
        front.strokeStyle = rIdx === 1 ? '#ffffff' : rIdx === 0 ? sub : main;
        front.lineWidth = (2.4 - rIdx * .5);
        front.globalAlpha = gather * (.48 + .25 * pull);
        front.beginPath();
        const a0 = t * (4 + rIdx * 1.4) + rIdx * 2.1;
        front.ellipse(0, 0, rad, rad * .42, 0, a0, a0 + 1.85);
        front.stroke();
      }
      front.restore();
    }

    // 各剑破水涟漪 + 齐射光锥冲击波
    for (const slot of slots) {
      const emerge = .16 + slot.delay;
      const q = (t - emerge) / .24;
      if (q > 0 && q < 1) {
        const rx = 16 + 115 * Math.sqrt(q);
        arc(front, slot.baseX, waterCenterY, rx, rx * .24, 0, tau, sub, 2.1 - 1.5 * q, (1 - q) ** 1.3 * .82);
      }
      const fq = (t - slot.fire) / .20;
      if (fq > 0 && fq < 1) {
        const sx = lerp(slot.baseX, slot.targetX, ramp(.36, .56, t));
        const sy = waterCenterY - 120 * slot.scale;
        light(front, sx, sy, 48 * (1 - fq * .4), 68 * (1 - fq * .4), (1 - fq) * .88, true);
        drawShockCone(front, sx, sy, slot.targetAngle, fq, slot.k === 0 ? 96 : 52, main, sub);
      }
    }

    // 齐射高潮爆发：全屏瞬闪 + 八芒星耀斑 + 冲击波水环
    if (volley > 0) {
      const vq = (t - .615) / .28;
      const flashA = pulse(t, .615, .635, .65, .705);
      if (flashA > 0) light(front, 0, -45, 580, 340, flashA * .58, true);
      drawStarburst(front, 0, -68, vq, 235, main, sub);
      light(front, 0, -68, 410, 18, volley * .95, true);
      light(front, 0, -68, 22, 225, volley * .8, true);
      for (let j = 0; j < 3; j++) {
        const q = (t - .625 - j * .04) / .26;
        if (q > 0 && q < 1) {
          const rx = 60 + 490 * Math.sqrt(q);
          arc(front, 0, waterCenterY, rx, rx * .20, 0, tau, j % 2 ? sub : main, 3.0 - 2.2 * q, (1 - q) ** 1.2 * .84);
        }
      }
    }

    // 粒子池：湖缘星尘 / 聚光飞弧 / 剑尖滴水 / 棱镜羽片爆炸碎片
    for (const { i, u, v, w, z } of pool) {
      if (i % 4 === 0) {
        if (lakeIn <= 0) continue;
        const side = w > .5 ? 1 : -1;
        spark(side * (100 + u * 380), waterCenterY + (v - .5) * 64 - t * 44 * z,
          0, -9 * z, .9 + v * 1.4, lakeIn * (.22 + .42 * Math.sin(t * 14 + u * 9) ** 2), z > .4);
      } else if (i % 4 === 1) {
        if (gather <= 0) continue;
        const pull = ramp(.40, .61, t);
        const rad = (1 - pull * .75) * (150 + 360 * u);
        const ang = -Math.PI * (0.06 + 0.88 * v);
        spark(Math.cos(ang) * rad, waterCenterY - 60 + Math.sin(ang) * rad * .72,
          Math.cos(ang) * (24 + 28 * pull), Math.sin(ang) * (18 + 20 * pull),
          1.2 + z * 1.8, gather * (.45 + .5 * w), z > .38);
      } else if (i % 4 === 2) {
        const slot = slots[i % slots.length];
        const q = ((t - .30 - slot.delay - u * .12) * 2.1) % 1;
        if (t < .30 || t > .88 || q <= 0 || q >= 1) continue;
        const sx = lerp(slot.baseX, slot.targetX, ramp(.36, .56, t));
        const sy = waterCenterY - 140 * slot.scale + q * (145 * slot.scale);
        spark(sx + (v - .5) * 14, sy, 0, -10, .85 + z * .95, Math.sin(q * Math.PI) * .6, false);
      } else if (volley > 0) {
        const q = (t - .615 - u * .08) / (.22 + v * .18);
        if (q <= 0 || q >= 1) continue;
        const ang = -Math.PI * (0.04 + 0.92 * w);
        const dist = (1 - (1 - q) ** 2.1) * (110 + 420 * z);
        const px = Math.cos(ang) * dist, py = -42 + Math.sin(ang) * dist * .74;
        const streak = (1 - q) ** 1.4 * (26 + 46 * v);
        spark(px, py, -Math.cos(ang) * streak, -Math.sin(ang) * streak,
          1.3 + v * 2.0, ramp(0, .08, q) * (1 - q) * volley, z > .3);
        // 棱镜星屑多边形
        if (i % 8 === 3) {
          front.save();
          front.translate(px, py);
          front.rotate(ang + q * 4);
          front.globalAlpha = ramp(0, .06, q) * (1 - q) * volley * .9;
          front.fillStyle = z > .5 ? '#ffffff' : sub;
          const sz = (4 + v * 5) * (1 - q * .55);
          front.beginPath();
          front.moveTo(0, -sz); front.lineTo(sz * .42, 0); front.lineTo(0, sz); front.lineTo(-sz * .42, 0);
          front.closePath();
          front.fill();
          front.restore();
        }
      }
    }
  });

  return t => {
    const expand = ramp(0, .18, t);
    const fan = ramp(.36, .56, t);
    const fadeOut = 1 - ramp(.84, .98, t);
    const lakeIn = pulse(t, 0, .18, .84, .99);

    put(lakeGroup, `scale(${.42 + .58 * expand} ${.75 + .25 * expand})`, lakeIn);
    put(backRing, `translate(0 ${waterCenterY - 96}) scale(${.65 + .35 * fan}) rotate(${t * 14})`,
      pulse(t, .28, .48, .74, .94) * .68);

    for (const slot of slots) {
      const emerge = ramp(.16 + slot.delay, .36 + slot.delay, t);
      const bladeVis = pulse(t, .16 + slot.delay, .26 + slot.delay, .78, .96);
      const x = lerp(slot.baseX, slot.targetX, fan);
      const angle = slot.targetAngle * fan;
      const yLift = lerp(waterCenterY + 138, waterCenterY + 2, emerge);
      const s = slot.scale * (.65 + .35 * emerge);
      put(slot.blade, `translate(${x} ${yLift}) rotate(${angle}) scale(${s})`, bladeVis);
      put(slot.refl, `translate(${x} ${waterCenterY * 2 - yLift + 16}) rotate(${-angle}) scale(${s} ${-s * .66})`, bladeVis * .52 * fadeOut);

      const rayOn = pulse(t, slot.fire - .012, slot.fire + .02, slot.fire + .08, slot.fire + .16);
      const rayW = (slot.k === 0 ? 1.85 : 1.0 - slot.absK * .1) * (.45 + .55 * rayOn);
      put(slot.ray, `translate(${x} ${yLift - 12 * s}) rotate(${angle}) scale(${rayW} 1)`, rayOn * .94);
    }

    const fl = pulse(t, .61, .66, .72, .90);
    put(crownFlare, `translate(0 -72) scale(${.32 + 1.15 * ramp(.61, .73, t)}) rotate(${t * 20})`, fl);

    return pass?.(t) ?? 0;
  };
}
