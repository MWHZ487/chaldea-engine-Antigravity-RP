import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 151A · 雨之魔女梣 / 救世主 · 圣剑遥远梦之遗痕（Memory of Londinium）。
// 7.4s 完整 FGO 节奏 + 强化 Canvas 2D 多层爆炸/水冠/冲击穹顶/放射水花粒子。
const texture = new URL('../media/151-arcade.png', import.meta.url).href;
const defaults = { id: 'aesc_rain_arcade', mainColor: '#5ED4D8', subColor: '#EBF7FF', durationMs: 7400 };
const waterY = 118;
const impactX = 0, impactY = waterY;
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRainArcade);
}

function makeSword(fx, parent, bladeCool, bladeWarm, hiltGold, isMain = false) {
  const { group, path, main, sub } = fx;
  const g = group(parent);
  path(g, 'M0 -184 L5.5 -172 L0 -162 L-5.5 -172 Z', { fill: hiltGold, stroke: sub, 'stroke-width': .85 });
  path(g, 'M-3.2 -163 L3.2 -163 L3.2 -124 L-3.2 -124 Z', { fill: '#122036', stroke: main, 'stroke-width': .7 });
  if (isMain) {
    for (let i = 0; i < 4; i++) {
      const y = -158 + i * 9;
      path(g, `M-3.8 ${y} L3.8 ${y + 3}`, { stroke: hiltGold, 'stroke-width': 1, opacity: .88 });
    }
  }
  const guardW = isMain ? 48 : 30;
  path(g, `M-${guardW} -112 Q-${guardW * .48} -131 0 -123 Q${guardW * .48} -131 ${guardW} -112 Q${guardW * .54} -106 9 -114 L0 -108 L-9 -114 Q-${guardW * .54} -106 -${guardW} -112 Z`,
    { fill: isMain ? '#1b6d7c' : '#244d63', stroke: hiltGold, 'stroke-width': isMain ? 1.5 : 1.05 });
  if (isMain) {
    path(g, 'M0 -125 L6 -117 L0 -108 L-6 -117 Z', { fill: '#17668a', stroke: sub, 'stroke-width': .9 });
  }
  const halfW = isMain ? 10.5 : 6.2;
  path(g, `M0 -110 L-${halfW} -102 L-${halfW * .72} 112 L0 144 Z`, { fill: bladeCool, opacity: isMain ? .97 : .82 });
  path(g, `M0 -110 L${halfW} -102 L${halfW * .72} 112 L0 144 Z`, { fill: bladeWarm, opacity: isMain ? .95 : .74 });
  path(g, 'M0 -110 L0 144', { stroke: '#ffffff', 'stroke-width': isMain ? 1.45 : .95, opacity: isMain ? .95 : .78 });
  return g;
}

// Canvas 2D 水花爆冠与弹道弧线（纯确定性，支持 seek）
function drawSplashCrown(ctx, cx, cy, q, power, main, sub) {
  if (q <= 0 || q >= 1) return;
  const alpha = ramp(0, .06, q) * (1 - q) ** 1.35;
  ctx.save();
  const spokes = power > 1 ? 18 : 7;
  for (let i = 0; i < spokes; i++) {
    const f = i / (spokes - 1) - .5;
    const spread = f * (power > 1 ? 2.15 : 1.45);
    const vx = Math.sin(spread) * (115 + 145 * Math.cos(f * 2.4)) * power;
    const vy = -(185 + 110 * Math.cos(f * 3.1)) * power;
    const grav = 420 * power;
    const tEnd = q * .92;
    const tStart = Math.max(0, tEnd - .26);
    const x0 = cx + vx * tStart, y0 = cy + vy * tStart + .5 * grav * tStart * tStart;
    const x1 = cx + vx * tEnd, y1 = cy + vy * tEnd + .5 * grav * tEnd * tEnd;
    ctx.globalAlpha = alpha * (i % 2 ? .65 : .92);
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : i % 2 ? sub : main;
    ctx.lineWidth = (power > 1 ? 2.6 : 1.7) * (1 - q * .72);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // 尖端水珠高光
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = alpha * .9;
    ctx.beginPath();
    ctx.arc(x1, y1, (power > 1 ? 2.4 : 1.5) * (1 - q * .55), 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

function drawShockDome(ctx, cx, cy, q, maxR, main, sub) {
  if (q <= 0 || q >= 1) return;
  const r = maxR * (1 - (1 - q) ** 2.6);
  const a = (1 - q) ** 1.45;
  ctx.save();
  // 半球状冲击光穹
  const grad = ctx.createRadialGradient(cx, cy, r * .2, cx, cy, r);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(.68, main);
  grad.addColorStop(.92, sub);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = a * .52;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * .58, 0, Math.PI, tau);
  ctx.closePath();
  ctx.fill();
  // 边缘锐白冲击弧
  ctx.globalAlpha = a * .88;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2 * (1 - q * .75);
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * .58, 0, Math.PI, tau);
  ctx.stroke();
  ctx.restore();
}

function drawRainArcade(fx) {
  const { scene, svg, group, path, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const grad = (id, stops, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };

  const bladeCool = grad('ar-cool', [[0, '#d8f6ff'], [.35, '#76cad8'], [1, '#2f7f9e']], 1, 0);
  const bladeWarm = grad('ar-warm', [[0, '#fffdf7'], [.4, '#f0e7d4'], [1, '#9ab9c6']], 1, 0);
  const hiltGold = grad('ar-gold', [[0, '#fff1ca'], [.55, '#c7a467'], [1, '#6f5a38']]);
  const waterGrad = grad('ar-water', [[0, main, 0], [.5, sub, .76], [1, main, 0]], 1, 0);

  const reflClip = add(defs, 'clipPath', { id: `${prefix}-refl-clip` });
  add(reflClip, 'rect', { x: -640, y: waterY, width: 1280, height: 142 });

  const arches = group(scene);
  const water = group(scene);
  const circles = group(scene);
  const allyLayer = group(scene);
  const mainBladeWrap = group(scene);
  const fore = group(scene);

  const horizonLine = add(water, 'rect', { x: -580, y: waterY - 1, width: 1160, height: 2, fill: waterGrad, opacity: .65 });
  path(water, `M-460 ${waterY + 12} Q0 ${waterY + 18} 460 ${waterY + 12}`, { stroke: main, 'stroke-width': .9, opacity: .3 });
  path(water, `M-310 ${waterY + 26} Q0 ${waterY + 30} 310 ${waterY + 26}`, { stroke: sub, 'stroke-width': .75, opacity: .24 });

  const imgW = 1180, imgH = imgW * 756 / 1344;
  const imgY = waterY - imgH * 0.745;
  const reflWrap = group(arches);
  reflWrap.setAttribute('clip-path', `url(#${prefix}-refl-clip)`);
  const reflImg = add(reflWrap, 'image', {
    x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture,
    transform: `translate(0 ${waterY * 2}) scale(1 -0.50)`, opacity: .28
  });
  const mainImg = add(arches, 'image', { x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture });
  mainImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  reflImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  ring(circles, 84, main, 1.15, '12 6');
  ring(circles, 122, sub, .85, '46 5 2 5');
  ring(circles, 168, main, .65, '3 9');
  for (let i = 0; i < 4; i++) {
    const a = group(circles, `rotate(${i * 90})`);
    path(a, 'M0 -132 L0 -110', { stroke: sub, 'stroke-width': 1.25, opacity: .82 });
    path(a, 'M-6 -121 L0 -128 L6 -121', { stroke: main, 'stroke-width': .9, opacity: .7 });
  }

  const allies = [
    { x: -330, y: -158, scale: .42, appear: .26, fall: .565, tilt: 4 },
    { x:  325, y: -162, scale: .42, appear: .28, fall: .580, tilt: -4 },
    { x: -242, y: -124, scale: .52, appear: .30, fall: .595, tilt: 2.5 },
    { x:  238, y: -128, scale: .52, appear: .32, fall: .608, tilt: -2.5 },
    { x: -162, y: -96,  scale: .62, appear: .35, fall: .622, tilt: 1.5 },
    { x:  160, y: -92,  scale: .62, appear: .37, fall: .634, tilt: -1.5 },
    { x: -88,  y: -136, scale: .68, appear: .40, fall: .648, tilt: .8 },
    { x:  88,  y: -136, scale: .68, appear: .42, fall: .658, tilt: -.8 }
  ].map(a => ({ ...a, node: makeSword(fx, allyLayer, bladeCool, bladeWarm, hiltGold, false) }));

  const mainSword = makeSword(fx, mainBladeWrap, bladeCool, bladeWarm, hiltGold, true);
  const flare = group(fore);
  glint(flare, 0, 0, 118, '#ffffff');
  ring(flare, 46, sub, 1.6);

  const strike = .69;

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const mistIn = pulse(t, 0, .18, .85, 1);
    const rainAlpha = pulse(t, .05, .18, .84, .99) * (1 - .42 * pulse(t, .49, .53, .56, .60));
    const charge = pulse(t, .48, .55, .64, .71);
    const hit = pulse(t, strike - .015, strike + .02, strike + .06, .92);

    light(back, 0, -45, 340, 250, mistIn * .44 + charge * .22, true);
    light(back, 0, waterY, 440, 66, mistIn * .36, false);

    // 8 柄战友兵器：下坠光尾 + 独立水冠爆溅 + 涟漪
    for (const a of allies) {
      const glowA = pulse(t, a.appear, a.appear + .06, a.fall + .04, a.fall + .08);
      if (glowA > 0) {
        const dropQ = ramp(a.fall, a.fall + .068, t);
        const tipY = lerp(a.y + 144 * a.scale, waterY, dropQ);
        light(front, a.x, tipY - 40 * a.scale, 18 * a.scale, 90 * a.scale, glowA * (.35 + .45 * charge), true);
      }
      const q = (t - (a.fall + .064)) / .21;
      if (q > 0 && q < 1) {
        const rx = 16 + 125 * Math.sqrt(q);
        arc(front, a.x, waterY, rx, rx * .20, 0, tau, sub, 2.2 - 1.5 * q, (1 - q) ** 1.3 * .8);
        light(front, a.x, waterY, 44 * (1 - q * .6), 14 * (1 - q * .6), (1 - q) * .78, true);
        drawSplashCrown(front, a.x, waterY, q, .58, main, sub);
      }
    }

    // 中央主圣剑下落光柱
    const mainGlow = pulse(t, .38, .54, strike + .04, .92);
    if (mainGlow > 0) {
      const drop = ramp(.62, strike, t);
      const sy = lerp(-196, waterY - 144, drop);
      light(back, 0, sy + 50, 64, 265, mainGlow * (.45 + .35 * charge), true);
      light(front, 0, sy + 144, 34, 34, mainGlow * .86, true);
    }

    // 中央主剑高潮爆发：闪光白屏脉冲 + 冲击穹顶 + 巨大水冠 + 多重椭圆波纹
    if (hit > 0) {
      const fq = (t - strike) / .24;
      // 短促全屏中心爆闪
      const flashA = pulse(t, strike - .008, strike + .012, strike + .022, strike + .075);
      if (flashA > 0) {
        light(front, impactX, impactY, 560, 320, flashA * .62, true);
      }
      light(front, impactX, impactY, 460, 18, hit * .98, true);
      light(front, impactX, impactY, 26, 250, hit * .85, true);
      light(back, impactX, impactY, 340, 118, hit * .76, false);

      drawShockDome(front, impactX, impactY, fq, 310, main, sub);
      drawSplashCrown(front, impactX, impactY, fq, 1.32, main, sub);
      drawSplashCrown(back, impactX, impactY, Math.max(0, fq - .08), .96, sub, main);

      for (let j = 0; j < 4; j++) {
        const q = (t - strike - j * .032) / .25;
        if (q > 0 && q < 1) {
          const rx = 34 + 420 * Math.sqrt(q);
          arc(front, impactX, impactY, rx, rx * .18, 0, tau, j % 2 ? main : sub, 3.3 - 2.4 * q, (1 - q) ** 1.25 * hit);
        }
      }
      // 横向扩散水雾气浪
      for (let side of [-1, 1]) {
        const mq = Math.max(0, Math.min(1, fq * 1.15));
        light(back, impactX + side * (60 + mq * 320), impactY - 12 - mq * 18, 120 + mq * 110, 28 + mq * 24, (1 - mq) * hit * .48, false);
      }
    }

    // 粒子池：斜雨丝 / 命名前水环 / 爆发高速拉伸粒子与菱形光屑
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 4 === 0 || i % 4 === 1) {
        if (rainAlpha <= 0) continue;
        const speed = 1.4 + u * 1.3;
        const prog = (t * speed + v) % 1;
        const rx = (w - .5) * 1200 + (prog - .5) * 58;
        const ry = -335 + prog * (waterY + 335);
        const len = 18 + z * 30;
        spark(rx, ry, -len * .16, -len, .75 + z * .95, rainAlpha * (.18 + .27 * u), z > .82);
      } else if (t < strike - .04) {
        const q = (t * 2.4 + u) % 1;
        if (q < .52) {
          const rad = 6 + q * 48;
          arc(front, (w - .5) * 840, waterY + (v - .35) * 44, rad, rad * .19, 0, tau, sub, .8, rainAlpha * (1 - q / .52) * .28);
        }
      } else {
        // 爆发飞散水珠与高速拉伸光尾
        const q = (t - strike - u * .07) / (.16 + v * .21);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (80 + 380 * z);
        const vx = c * 1.15, vy = -Math.abs(s) * (.68 + .72 * w) - .2;
        const px = impactX + vx * d, py = impactY + vy * d + q * q * 165;
        const streak = (1 - q) ** 1.5 * (24 + 54 * v);
        spark(px, py, -vx * streak, -vy * streak, 1.2 + v * 2.1, ramp(0, .07, q) * (1 - q) * hit, w > .4);
        if (i % 8 === 2) {
          // 额外菱形水光碎屑
          front.save();
          front.translate(px, py);
          front.rotate(q * 3 + u * 6);
          front.globalAlpha = ramp(0, .06, q) * (1 - q) * hit * .85;
          front.fillStyle = w > .5 ? '#ffffff' : sub;
          const sz = (3.5 + z * 4.5) * (1 - q * .6);
          front.beginPath();
          front.moveTo(0, -sz); front.lineTo(sz * .45, 0); front.lineTo(0, sz); front.lineTo(-sz * .45, 0);
          front.closePath();
          front.fill();
          front.restore();
        }
      }
    }
  });

  return t => {
    const enter = ramp(0, .20, t);
    const fadeOut = 1 - ramp(.84, .98, t);
    const archScale = .94 + .06 * ramp(0, .88, t);
    put(arches, `scale(${archScale})`, enter * fadeOut);
    put(water, `scale(${.84 + .16 * enter} 1)`, pulse(t, .04, .20, .82, .98));
    put(horizonLine, '', pulse(t, .02, .16, .84, .98) * .74);

    const ringTight = 1 - .14 * pulse(t, .49, .55, .64, .70);
    put(circles, `translate(0 -32) rotate(${t * 38}) scale(${(.65 + .35 * ramp(.14, .44, t)) * ringTight})`,
      pulse(t, .14, .32, .72, .88) * .64);

    for (const a of allies) {
      const appear = ramp(a.appear, a.appear + .07, t);
      const drop = ramp(a.fall, a.fall + .068, t);
      const vanish = 1 - ramp(a.fall + .09, a.fall + .16, t);
      const yNow = lerp(a.y - 26, a.y, appear) + drop * (waterY - a.y - 120 * a.scale);
      put(a.node, `translate(${a.x} ${yNow}) rotate(${a.tilt * (1 - drop * .6)}) scale(${a.scale * (.85 + .15 * appear)})`,
        appear * vanish * .88);
    }

    const mainIn = ramp(.38, .48, t);
    const mainDrop = ramp(.62, strike, t);
    const mainY = lerp(-205, waterY - 144, mainDrop);
    put(mainBladeWrap, `translate(0 ${mainY}) scale(${.92 + .08 * mainDrop})`, mainIn * (1 - ramp(.78, .94, t)));
    put(mainSword, '', 1);

    const fl = pulse(t, strike - .015, strike + .02, strike + .05, .86);
    put(flare, `translate(${impactX} ${impactY}) scale(${.32 + 1.2 * ramp(strike - .015, strike + .11, t)}) rotate(${12 * t})`, fl);

    return pass?.(t) ?? 0;
  };
}
