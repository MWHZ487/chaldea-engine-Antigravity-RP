import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 151A · 梣〔雨之魔女 / 救世主〕 · 圣剑遥远梦之遗痕（Memory of Londinium）。
// 8.0s 极致华丽五幕演出：
// 1. 0.00–0.28 暴雨长廊与水镜倒影：阴雨雷云暗角、体积感圣殿斜光柱（冷青 → 破晓暖金）、151-arcade.png 清晰倒影、三层视差暴雨与水面涟漪。
// 2. 0.22–0.50 英魂八器降临：4 款差异化精雕兵器（翼刃大剑 / 妖精叶枪 / 圣堂戟杖 / 双槽骑士剑）各从独立天穹光环垂落，溅起透明水柱与爆冠并引发微震。
// 3. 0.46–0.65 雨停奇迹顿拍与玫瑰窗圣剑：动画招牌「雨停凝滞」帧！晶莹雨滴悬停半空，天顶展开 12 瓣哥特玫瑰窗星盘，中央救世主光剑直贯苍穹蓄极。
// 4. 0.65–0.85 圣剑贯水与分水光柱：双帧闪光 + 锁步震屏、通天金青圣光柱（越出视口顶缘）、左右劈开的 twin 分水巨幕、双层水冠与 6 重水波 + 飘散金白妖精羽瓣。
// 5. 0.82–1.00 破晓金雾余韵：暴雨化作暖金斜阳圣光与璀璨棱镜星尘。
const texture = new URL('../media/151-arcade.png', import.meta.url).href;
const defaults = { id: 'aesc_rain_arcade', mainColor: '#5ED4D8', subColor: '#EBF7FF', durationMs: 8000 };
const waterY = 122;
const impactX = 0, impactY = waterY;
const strike = .67;
const tau = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

const allySpecs = [
  { x: -342, y: -154, scale: .48, appear: .22, fall: .505, tilt:  4.5, kind: 0 },
  { x:  336, y: -158, scale: .48, appear: .24, fall: .520, tilt: -4.5, kind: 1 },
  { x: -248, y: -120, scale: .58, appear: .26, fall: .535, tilt:  2.8, kind: 2 },
  { x:  244, y: -124, scale: .58, appear: .28, fall: .550, tilt: -2.8, kind: 3 },
  { x: -164, y: -92,  scale: .68, appear: .30, fall: .565, tilt:  1.6, kind: 1 },
  { x:  162, y: -88,  scale: .68, appear: .32, fall: .580, tilt: -1.6, kind: 0 },
  { x: -86,  y: -136, scale: .74, appear: .35, fall: .595, tilt:  .9, kind: 3 },
  { x:  86,  y: -136, scale: .74, appear: .37, fall: .610, tilt: -.9, kind: 2 }
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRainArcade);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  for (const a of allySpecs) {
    const hitT = a.fall + .064;
    if (t >= hitT && t < hitT + .05) {
      const v = 3.2 * a.scale * (1 - (t - hitT) / .05) ** 1.4;
      if (v > amp) amp = v;
    }
  }
  if (t >= strike && t < strike + .20) {
    const v = 13.5 * (1 - (t - strike) / .20) ** 1.5;
    if (v > amp) amp = v;
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 238) * .6 + Math.sin(t * 383 + 1.1) * .4) * amp,
    sy: (Math.cos(t * 208 + .8) * .58 + Math.sin(t * 329 + 2.4) * .42) * amp
  };
}

// 4 款差异化精雕战友英魂兵器
function makeComradeWeapon(fx, parent, bladeCool, bladeWarm, hiltGold, kind) {
  const { group, path, main, sub } = fx;
  const g = group(parent);
  // 共通柄首宝玉
  path(g, 'M0 -188 L6 -175 0 -164 -6 -175Z', { fill: hiltGold, stroke: sub, 'stroke-width': .9 });
  path(g, 'M-3.4 -165 L3.4 -165 3.4 -124 -3.4 -124Z', { fill: '#102138', stroke: main, 'stroke-width': .75 });
  if (kind === 0) {
    // 翼刃大剑
    path(g, 'M-38 -112 Q-18 -134 0 -122 Q18 -134 38 -112 Q18 -106 8 -114 L0 -106 -8 -114 Q-18 -106 -38 -112Z',
      { fill: '#185468', stroke: hiltGold, 'stroke-width': 1.3 });
    path(g, 'M0 -110 L-12 -98 -8.5 110 0 144Z', { fill: bladeCool, opacity: .9 });
    path(g, 'M0 -110 L12 -98 8.5 110 0 144Z', { fill: bladeWarm, opacity: .82 });
  } else if (kind === 1) {
    // 妖精叶枪
    path(g, 'M-2.8 -124 L2.8 -124 2.8 48 -2.8 48Z', { fill: '#1e425a', stroke: hiltGold, 'stroke-width': .9 });
    path(g, 'M-18 52 Q-4 40 0 32 Q4 40 18 52 Q8 58 0 54 Q-8 58 -18 52Z', { fill: hiltGold });
    path(g, 'M0 44 Q-15 84 0 148Z', { fill: bladeCool, opacity: .92 });
    path(g, 'M0 44 Q15 84 0 148Z', { fill: bladeWarm, opacity: .86 });
  } else if (kind === 2) {
    // 圣堂戟杖
    path(g, 'M-2.6 -124 L2.6 -124 2.6 88 -2.6 88Z', { fill: '#152b44', stroke: hiltGold, 'stroke-width': .9 });
    path(g, 'M0 42 L-28 66 -18 96 0 82Z', { fill: bladeCool, stroke: sub, 'stroke-width': .9 });
    path(g, 'M0 42 L28 66 18 96 0 82Z', { fill: bladeWarm, stroke: hiltGold, 'stroke-width': .9 });
    path(g, 'M0 68 L-7 108 0 148 7 108Z', { fill: '#e8fcff', stroke: main, 'stroke-width': .9 });
  } else {
    // 双槽骑士剑
    path(g, 'M-30 -116 L30 -116 14 -108 -14 -108Z', { fill: '#14445a', stroke: hiltGold, 'stroke-width': 1.2 });
    path(g, 'M0 -108 L-9 -98 -6 116 0 144Z', { fill: bladeCool, opacity: .88 });
    path(g, 'M0 -108 L9 -98 6 116 0 144Z', { fill: bladeWarm, opacity: .82 });
    path(g, 'M-3.2 -96 L-3.2 88 M3.2 -96 L3.2 88', { stroke: '#0c3042', 'stroke-width': .9, opacity: .55 });
  }
  path(g, 'M0 -104 L0 146', { stroke: '#ffffff', 'stroke-width': 1.15, opacity: .88 });
  return g;
}

// 救世主中央光剑（华丽黄金妖精翼剑格 + 海蓝晶核 + 炽金白光刃）
function makeSaviorSword(fx, parent, hiltGold, main, sub) {
  const { group, path, ring } = fx;
  const g = group(parent);
  // 外发光剑身
  path(g, 'M0 -118 L-24 -104 -18 118 0 162 18 118 24 -104Z', { fill: main, opacity: .34 });
  path(g, 'M0 -114 L-13 -100 -9 114 0 152 9 114 13 -100Z', { fill: '#fff8dc', opacity: .94 });
  path(g, 'M0 -112 L-5 -98 -3.5 110 0 146 3.5 110 5 -98Z', { fill: '#ffffff', opacity: .99 });
  // 妖精翼形黄金剑格
  path(g, 'M-68 -108 Q-44 -144 -14 -128 L0 -118 14 -128 Q44 -144 68 -108 Q42 -100 12 -112 L0 -100 -12 -112 Q-42 -100 -68 -108Z',
    { fill: hiltGold, stroke: '#fff7d4', 'stroke-width': 1.5 });
  path(g, 'M-52 -114 Q-32 -134 -12 -122 M52 -114 Q32 -134 12 -122', { stroke: '#ffffff', 'stroke-width': 1.1, opacity: .85 });
  // 海蓝圣晶剑核
  path(g, 'M0 -132 L10 -117 0 -102 -10 -117Z', { fill: '#22c8e8', stroke: '#ffffff', 'stroke-width': 1.2 });
  ring(g, 20, sub, 1.0, '5 5');
  // 剑柄
  path(g, 'M-5 -186 L5 -186 4.5 -128 -4.5 -128Z', { fill: '#122844', stroke: hiltGold, 'stroke-width': 1.1 });
  for (let i = 0; i < 4; i++) path(g, `M-5 ${-176 + i * 11} L5 ${-170 + i * 11}`, { stroke: hiltGold, 'stroke-width': 1.5 });
  path(g, 'M0 -206 L9 -190 0 -178 -9 -190Z', { fill: hiltGold, stroke: '#fff7d4', 'stroke-width': 1.1 });
  return g;
}

// 12 瓣哥特玫瑰窗星盘
function makeRoseWindow(fx, parent, hiltGold, main, sub) {
  const { group, path, ring } = fx;
  ring(parent, 188, hiltGold, 2.2, '32 10 4 10');
  ring(parent, 152, sub, 1.3);
  ring(parent, 118, main, 1.5, '6 8');
  for (let i = 0; i < 12; i++) {
    const g = group(parent, `rotate(${i * 30})`);
    path(g, 'M0 -118 Q18 -148 0 -184 Q-18 -148 0 -118Z',
      { fill: i % 2 ? main : hiltGold, 'fill-opacity': .12, stroke: i % 2 ? sub : hiltGold, 'stroke-width': 1.2 });
    path(g, 'M0 -102 L0 -68', { stroke: sub, 'stroke-width': .9, opacity: .7 });
  }
}

// Canvas 2D：体积感教堂斜光柱（冷青阴雨光 → 破晓暖金圣光）
function drawGodRays(ctx, t, alpha, warmMix) {
  if (alpha <= .01) return;
  ctx.save();
  const r = Math.round(lerp(130, 255, warmMix));
  const g = Math.round(lerp(220, 224, warmMix));
  const b = Math.round(lerp(235, 148, warmMix));
  for (let i = 0; i < 5; i++) {
    const x0 = -480 + i * 240 + Math.sin(t * 2 + i) * 18;
    const w = 90 + (i % 2) * 55;
    const grad = ctx.createLinearGradient(x0, -360, x0 + 180, waterY);
    grad.addColorStop(0, `rgba(${r},${g},${b},${alpha * .20})`);
    grad.addColorStop(.55, `rgba(${r},${g},${b},${alpha * .09})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0 - w * .6, -360);
    ctx.lineTo(x0 + w * .6, -360);
    ctx.lineTo(x0 + 220 + w, waterY + 20);
    ctx.lineTo(x0 + 220 - w, waterY + 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Canvas 2D：左右劈开的透明水幕巨墙
function drawWaterCurtains(ctx, q, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .10, q) * (1 - q) ** 1.3;
  ctx.save();
  for (const side of [-1, 1]) {
    const baseX = side * (48 + q * 460);
    const h = (180 + 180 * Math.sin(q * Math.PI)) * (1 - q * .32);
    const w = 92 + q * 160;
    const wg = ctx.createLinearGradient(baseX, waterY - h, baseX, waterY);
    wg.addColorStop(0, 'rgba(255,255,255,0)');
    wg.addColorStop(.28, sub);
    wg.addColorStop(.72, main);
    wg.addColorStop(1, 'rgba(40,140,165,0)');
    ctx.globalAlpha = a * .54;
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(baseX - side * w * .2, waterY + 6);
    ctx.quadraticCurveTo(baseX + side * w * .3, waterY - h * .9, baseX + side * w * .95, waterY - h * .55);
    ctx.quadraticCurveTo(baseX + side * w * .55, waterY - h * .15, baseX + side * w * .72, waterY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = a * .88;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6 * (1 - q * .5);
    ctx.beginPath();
    ctx.moveTo(baseX - side * w * .15, waterY + 2);
    ctx.quadraticCurveTo(baseX + side * w * .3, waterY - h * .9, baseX + side * w * .92, waterY - h * .52);
    ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D：水花爆冠
function drawSplashCrown(ctx, cx, cy, q, power, main, sub) {
  if (q <= 0 || q >= 1) return;
  const alpha = ramp(0, .06, q) * (1 - q) ** 1.3;
  ctx.save();
  const spokes = power > 1 ? 22 : 9;
  for (let i = 0; i < spokes; i++) {
    const f = i / (spokes - 1) - .5;
    const spread = f * (power > 1 ? 2.25 : 1.5);
    const vx = Math.sin(spread) * (115 + 165 * Math.cos(f * 2.4)) * power;
    const vy = -(195 + 125 * Math.cos(f * 3.1)) * power;
    const grav = 420 * power;
    const tEnd = q * .94, tStart = Math.max(0, tEnd - .26);
    ctx.globalAlpha = alpha * (i % 2 ? .68 : .94);
    ctx.strokeStyle = i % 3 === 0 ? '#fff6d6' : i % 2 ? sub : main;
    ctx.lineWidth = (power > 1 ? 2.8 : 1.8) * (1 - q * .7);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + vx * tStart, cy + vy * tStart + .5 * grav * tStart * tStart);
    ctx.lineTo(cx + vx * tEnd, cy + vy * tEnd + .5 * grav * tEnd * tEnd);
    ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D：通天金青圣光柱（越出视口顶缘 y = -440，绝无平顶截断）
function drawHolyPillar(ctx, t, q, main, sub) {
  if (q <= 0 || q >= 1) return;
  const pillarA = ramp(0, .06, q) * (1 - ramp(.45, .98, q));
  const w = lerp(96, 46, ramp(.30, .98, q));
  const topY = -440;
  ctx.save();
  const og = ctx.createLinearGradient(-w * 2.4, 0, w * 2.4, 0);
  og.addColorStop(0, 'rgba(94,212,216,0)');
  og.addColorStop(.28, main);
  og.addColorStop(.45, '#fff3c4');
  og.addColorStop(.5, '#ffffff');
  og.addColorStop(.55, '#fff3c4');
  og.addColorStop(.72, main);
  og.addColorStop(1, 'rgba(94,212,216,0)');
  ctx.globalAlpha = pillarA * .84;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(-w * 2.2, waterY + 18);
  ctx.quadraticCurveTo(-w * 1.4, -140, -w * 1.55, topY);
  ctx.lineTo(w * 1.55, topY);
  ctx.quadraticCurveTo(w * 1.4, -140, w * 2.2, waterY + 18);
  ctx.closePath();
  ctx.fill();

  for (let b = 0; b < 6; b++) {
    const off = (b - 2.5) * w * .30;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const y = lerp(waterY + 8, topY, f);
      const x = off + Math.sin(f * 10 - t * 32 + b * 1.4) * (10 + f * 12) * pillarA;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 2 || b === 3 ? '#ffffff' : b % 2 ? '#ffe9a8' : sub;
    ctx.lineWidth = (b === 2 || b === 3 ? 13 : 5) * pillarA;
    ctx.lineCap = 'round';
    ctx.globalAlpha = pillarA * (b === 2 || b === 3 ? .96 : .72);
    ctx.stroke();
  }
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
  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-ar-sky`, cx: .5, cy: .38, r: .76 });
  [[0, '#0a1e2e', .12], [.56, '#071624', .46], [1, '#040a14', .82]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const bladeCool = grad('ar-cool', [[0, '#dcf8ff'], [.35, '#72cadc'], [1, '#2a7b9c']], 1, 0);
  const bladeWarm = grad('ar-warm', [[0, '#fffdf5'], [.4, '#f4e8ca'], [1, '#98b8c8']], 1, 0);
  const hiltGold = grad('ar-gold', [[0, '#fff5cc'], [.5, '#d6b066'], [1, '#6f5528']]);
  const waterGrad = grad('ar-water', [[0, main, 0], [.5, '#fff4cf', .78], [1, main, 0]], 1, 0);

  const reflClip = add(defs, 'clipPath', { id: `${prefix}-refl-clip` });
  add(reflClip, 'rect', { x: -640, y: waterY, width: 1280, height: 185 });

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ar-sky)`, opacity: 0 });
  const arches = group(root);
  const water = group(root);
  const roseWrap = group(root);
  const allyLayer = group(root);
  const mainBladeWrap = group(root);
  const fore = group(root);

  add(water, 'rect', { x: -600, y: waterY - 1, width: 1200, height: 2.5, fill: waterGrad, opacity: .78 });
  for (let i = 0; i < 4; i++) {
    path(water, `M${-520 + i * 70} ${waterY + 14 + i * 16} Q0 ${waterY + 20 + i * 18} ${520 - i * 70} ${waterY + 14 + i * 16}`,
      { stroke: i % 2 ? '#ffeab0' : main, 'stroke-width': .9, opacity: .28 });
  }

  const imgW = 1220, imgH = imgW * 756 / 1344;
  const imgY = waterY - imgH * .745;
  const reflWrap = group(arches);
  reflWrap.setAttribute('clip-path', `url(#${prefix}-refl-clip)`);
  const reflImg = add(reflWrap, 'image', {
    x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture,
    transform: `translate(0 ${waterY * 2}) scale(1 -0.52)`, opacity: .34
  });
  const mainImg = add(arches, 'image', { x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture });
  mainImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  reflImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  makeRoseWindow(fx, roseWrap, hiltGold, main, sub);

  const allies = allySpecs.map(a => ({
    ...a,
    node: makeComradeWeapon(fx, allyLayer, bladeCool, bladeWarm, hiltGold, a.kind)
  }));
  makeSaviorSword(fx, mainBladeWrap, hiltGold, main, sub);

  const flare = group(fore);
  glint(flare, 0, 0, 76, '#fffdf2');
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#f6fffe', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    const mistIn = pulse(t, 0, .18, .86, 1);
    const warmMix = ramp(.58, .76, t);
    const rainAlpha = pulse(t, .03, .16, .80, .96);
    const rainFreeze = 1 - .90 * pulse(t, .47, .52, .58, .63);
    const charge = pulse(t, .44, .56, strike, strike + .04);
    const hit = pulse(t, strike - .01, strike + .02, strike + .08, .94);
    const hitQ = (t - strike) / (1 - strike);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 1. 远方雷闪 & 圣殿体积斜光柱
    const thunder = pulse(t, .11, .12, .13, .16) + pulse(t, .31, .32, .33, .36) * .7;
    if (thunder > 0) light(back, -220, -180, 480, 260, thunder * .48, true);
    drawGodRays(back, t, mistIn * (.68 + .32 * warmMix), warmMix);
    light(back, 0, -68, 380, 260, mistIn * .42 + charge * .32, true);
    light(back, 0, waterY, 520, 76, mistIn * .36, false);

    // 2. 8 柄英魂兵器：天顶光环门扉 + 垂直光柱 + 水柱与爆冠
    for (const a of allies) {
      const gateA = pulse(t, a.appear - .05, a.appear + .02, a.fall + .04, a.fall + .12);
      if (gateA > 0) {
        arc(back, a.x, a.y - 105 * a.scale, 36 * a.scale, 11 * a.scale, 0, tau, '#ffeab0', 1.8, gateA * .82);
        light(back, a.x, a.y - 60 * a.scale, 28 * a.scale, 120 * a.scale, gateA * .46, true);
      }
      const q = (t - (a.fall + .064)) / .22;
      if (q > 0 && q < 1) {
        const rx = 20 + 145 * Math.sqrt(q);
        arc(front, a.x, waterY, rx, rx * .20, 0, tau, sub, 2.5 - 1.7 * q, (1 - q) ** 1.3 * .86);
        light(front, a.x, waterY - 40 * (1 - q), 32 * a.scale, 110 * (1 - q * .5), (1 - q) * .80, true);
        drawSplashCrown(front, a.x, waterY, q, .68, main, sub);
      }
    }

    // 3. 中央救世主圣剑蓄光与下落柱
    const mainGlow = pulse(t, .34, .48, strike + .04, .92);
    if (mainGlow > 0) {
      const drop = ramp(.60, strike, t);
      const sySword = lerp(-196, waterY - 148, drop);
      light(back, 0, sySword + 40, 88, 300, mainGlow * (.52 + .36 * charge), true);
      light(front, 0, sySword + 150, 42, 42, mainGlow * .92, true);
    }

    // 4. 圣剑贯水高潮：通天金青光柱 + 左右分水巨幕 + 双水冠 + 6 重水波
    if (hit > 0 && hitQ > 0) {
      const fq = clamp((t - strike) / .24);
      drawHolyPillar(front, t, hitQ, main, sub);
      drawWaterCurtains(front, fq, main, sub);
      drawSplashCrown(front, impactX, impactY, fq, 1.48, main, sub);
      drawSplashCrown(back, impactX, impactY, Math.max(0, fq - .07), 1.08, '#ffeab0', main);
      light(front, impactX, impactY, 520, 24, hit * .96, true);

      // 半球冲击光穹
      const dr = 75 + 390 * (1 - (1 - fq) ** 2.4);
      const da = (1 - fq) ** 1.4 * hit;
      if (da > .01) {
        front.globalAlpha = da * .9;
        front.strokeStyle = '#ffffff';
        front.lineWidth = 3.6 * (1 - fq * .7);
        front.beginPath(); front.ellipse(impactX, impactY, dr, dr * .58, 0, Math.PI, tau); front.stroke();
      }
      for (let j = 0; j < 6; j++) {
        const q = (t - strike - j * .03) / .25;
        if (q <= 0 || q >= 1) continue;
        const rx = 38 + 520 * Math.sqrt(q);
        arc(front, impactX, impactY, rx, rx * .18, 0, tau, j % 2 ? '#ffe9a8' : sub, 3.6 - 2.6 * q, (1 - q) ** 1.2 * hit);
      }
    }

    // 5. 粒子池：三层视差斜雨（雨停期悬停凝滞！） / 涟漪 / 破晓金羽与飞散水珠
    const effRainT = t * (t < .47 ? 1 : t < .63 ? .14 + .86 * Math.abs(t - .55) / .08 : 1);
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 4 === 0 || i % 4 === 1) {
        if (rainAlpha <= 0) continue;
        const speed = (1.3 + u * 1.4) * (i % 4 === 0 ? 1.0 : .62);
        const prog = (effRainT * speed + v) % 1;
        const rx = (w - .5) * 1260 + (prog - .5) * 52;
        const ry = -355 + prog * (waterY + 355);
        const len = (14 + z * 30) * (.18 + .82 * rainFreeze);
        spark(rx, ry, -len * .15, -len, .7 + z * 1.05, rainAlpha * (.20 + .34 * u), rainFreeze < .35 || z > .80);
      } else if (t < strike - .03) {
        const q = (t * 2.4 + u) % 1;
        if (q < .52) {
          const rad = 6 + q * 54;
          arc(front, (w - .5) * 920, waterY + (v - .35) * 52, rad, rad * .19, 0, tau, sub, .9, rainAlpha * (1 - q / .52) * .32);
        }
      } else {
        const q = (t - strike - u * .09) / (.18 + v * .26);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (95 + 430 * z);
        const vx = c * 1.2, vy = -Math.abs(s) * (.70 + .75 * w) - .18;
        const px = impactX + vx * d, py = impactY + vy * d + q * q * 160;
        const streak = (1 - q) ** 1.5 * (24 + 58 * v);
        spark(px, py, -vx * streak, -vy * streak, 1.25 + v * 2.2, ramp(0, .07, q) * (1 - q) * hit, w > .38);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);

    const enter = ramp(0, .20, t);
    const fadeOut = 1 - ramp(.86, .99, t);
    skyVeil.setAttribute('opacity', pulse(t, .01, .18, .86, .99).toFixed(3));
    put(arches, `scale(${.94 + .06 * ramp(0, .88, t)})`, enter * fadeOut);
    put(water, `scale(${.84 + .16 * enter} 1)`, pulse(t, .03, .18, .84, .99));

    const ringTight = 1 - .18 * pulse(t, .47, .55, .64, .70);
    put(roseWrap, `translate(0 -128) rotate(${t * 32}) scale(${(.60 + .46 * ramp(.12, .44, t)) * ringTight})`,
      pulse(t, .12, .30, .74, .90) * .84);

    for (const a of allies) {
      const appear = ramp(a.appear, a.appear + .07, t);
      const drop = ramp(a.fall, a.fall + .064, t);
      const vanish = 1 - ramp(a.fall + .09, a.fall + .16, t);
      const yNow = lerp(a.y - 26, a.y, appear) + drop * (waterY - a.y - 120 * a.scale);
      put(a.node, `translate(${a.x} ${yNow}) rotate(${a.tilt * (1 - drop * .6)}) scale(${a.scale * (.85 + .15 * appear)})`,
        appear * vanish * .92);
    }

    const mainIn = ramp(.34, .46, t);
    const mainDrop = ramp(.60, strike, t);
    const mainY = lerp(-205, waterY - 148, mainDrop);
    put(mainBladeWrap, `translate(0 ${mainY}) scale(${.92 + .12 * mainDrop})`, mainIn * (1 - ramp(.80, .94, t)));

    const fl = pulse(t, strike - .01, strike + .02, strike + .06, .88) * .85;
    put(flare, `translate(${impactX} ${impactY}) scale(${.36 + .95 * ramp(strike, strike + .12, t)}) rotate(${t * 14})`, fl);

    // 短促金青白闪（0.70 前干净收束，保住「圣剑落水」通透高对比）
    whiteout.setAttribute('opacity', (pulse(t, strike - .004, strike + .008, strike + .015, strike + .034) * .72).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
