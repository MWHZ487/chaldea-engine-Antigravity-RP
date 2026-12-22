import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 007 · 卫宫〔Archer〕 · 无限剑制（Unlimited Blade Works）。
// 7.4s 严格保留 focus.jpg 暮色剑丘与巨型齿轮美术品质，并升级为真正四幕战斗宝具演出：
// 1. 0.00–0.24 近剑展开：Trace On 青蓝投影回路微闪，近景英雄大剑拔地显现。
// 2. 0.22–0.46 剑丘全貌：3 座裁切于顶缘的巨型古铜齿轮、4 层金边锯齿山脊、62 把远中景剑群与 3 把双面折光英雄大剑；天幕亮起投影法阵环。
// 3. 0.45–0.83 万剑齐落：26 把多轮廓双面折光投影兵器（阔剑 / 双曲刀 / 螺旋长剑 / 重斩巨刃）分两波自高空齐射劈落，附炽金/青蓝拖尾、弧形斩痕、地波冲击、岩屑飞溅与锁步震屏；t=0.740 巨型终结大剑破空重斩中央。
// 4. 0.83–1.00 落日余烬：战场硝烟与上升余烬中收束回黄昏孤剑剑丘。
const defaults = { id: 'emiya_ubw', mainColor: '#E89B54', subColor: '#FFF3C4', durationMs: 7400 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

const finisherHitT = .740;

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawUbw);
}

// 锁步震屏（同步驱动 SVG root 与 Canvas back/front）
function shake(t) {
  let amp = 0;
  if (t >= .47 && t < .62) {
    amp = 4.6 * pulse(t, .47, .50, .59, .62);
  }
  if (t >= .58 && t < .735) {
    amp = Math.max(amp, 8.2 * pulse(t, .58, .62, .70, .735));
  }
  if (t >= finisherHitT && t < finisherHitT + .14) {
    amp = Math.max(amp, 15.8 * (1 - (t - finisherHitT) / .14) ** 1.55);
  }
  if (amp < .08) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * .64 + Math.sin(t * 431 + 1.2) * .36) * amp,
    sy: (Math.cos(t * 234 + .7) * .58 + Math.sin(t * 367 + 2.4) * .42) * amp
  };
}

// 严格对标 focus.jpg 比例与明暗折面的精雕大剑（剑柄朝上，剑尖插入地面，锚点在剑格中心 (0, 0)）
function makeHeroSword(fx, parent, darkFace, litFace, rimCol, gemCol, hiltCol, isHero = false) {
  const { group, path, add } = fx;
  const g = group(parent);

  path(g, 'M-22 10 L-4 28 L-10 420 L-29 420 Z', { fill: darkFace });
  path(g, 'M22 10 L4 28 L10 420 L29 420 Z', { fill: darkFace });
  path(g, 'M-4 28 L0 12 L22 10 L18 420 L-10 420 Z', { fill: litFace, opacity: isHero ? .92 : .76 });
  path(g, 'M-18 14 L-4 28 L-10 420 L-22 420 Z', { fill: darkFace, opacity: .98 });
  path(g, 'M22 10 L18 420', { stroke: rimCol, 'stroke-width': isHero ? 2.2 : 1.3, opacity: .94 });
  path(g, 'M-22 10 L-29 420', { stroke: rimCol, 'stroke-width': isHero ? 1.1 : .6, opacity: .45 });
  path(g, 'M0 16 L3 420', { stroke: '#2c2224', 'stroke-width': 1.2, opacity: .72 });

  path(g, 'M-68 -6 L-28 -18 L0 -6 L28 -18 L68 -6 L74 14 L26 2 L0 18 L-26 2 L-74 14 Z',
    { fill: hiltCol, stroke: rimCol, 'stroke-width': isHero ? 1.3 : .8 });
  path(g, 'M-68 -6 L-28 -18 L0 -6 L28 -18 L68 -6', { stroke: rimCol, 'stroke-width': isHero ? 1.8 : 1.0, opacity: .88 });

  path(g, 'M0 -14 L12 6 L0 28 L-12 6 Z', { fill: gemCol, stroke: '#fff7dc', 'stroke-width': isHero ? 1.1 : .7 });
  path(g, 'M0 -10 L6 5 L0 22 Z', { fill: '#ffffff', opacity: .72 });

  path(g, 'M-11 -16 L-10 -98 L10 -98 L11 -16 Z', { fill: '#17111a', stroke: rimCol, 'stroke-width': isHero ? 1.1 : .7 });
  for (let i = 0; i < 8; i++) {
    const gy = -24 - i * 9;
    add(g, 'line', { x1: -10, y1: gy, x2: 10, y2: gy - 5, stroke: '#cfc1ab', 'stroke-width': isHero ? 1.8 : 1.1, opacity: .74 });
  }
  path(g, 'M0 -132 L14 -116 L11 -96 L-11 -96 L-14 -116 Z', { fill: hiltCol, stroke: rimCol, 'stroke-width': isHero ? 1.2 : .7 });
  path(g, 'M0 -132 L14 -116 L11 -96 L0 -96 Z', { fill: litFace, opacity: .42 });
  return g;
}

// 4 种双面折光飞射投影剑（剑尖锚点在 (0, 0)，剑柄朝 -Y 方向延伸，方便按速度矢量旋转并准确扎地）
function makeFlyingSword(fx, parent, variant, darkFace, litFace, rimCol, gemCol, hiltCol, isFinisher = false) {
  const { group, path, add } = fx;
  const g = group(parent);
  const edgeW = isFinisher ? 2.6 : 1.5;

  if (variant === 0) {
    // 阔刃重剑（展翼剑格 + 菱形宝玉 + 斜缠柄）
    path(g, 'M0 22 L-13 -32 L-15 -172 L0 -172 Z', { fill: darkFace });
    path(g, 'M0 22 L13 -32 L15 -172 L0 -172 Z', { fill: litFace });
    path(g, 'M0 22 L13 -32 L15 -172', { stroke: rimCol, 'stroke-width': edgeW, opacity: .96 });
    path(g, 'M0 22 L-13 -32 L-15 -172', { stroke: rimCol, 'stroke-width': edgeW * .5, opacity: .55 });
    path(g, 'M0 16 L0 -172', { stroke: '#2c2224', 'stroke-width': 1.2, opacity: .75 });
    path(g, 'M-44 -172 L-18 -182 L0 -172 L18 -182 L44 -172 L48 -158 L16 -166 L0 -154 L-16 -166 L-48 -158 Z',
      { fill: hiltCol, stroke: rimCol, 'stroke-width': isFinisher ? 1.8 : 1.1 });
    path(g, 'M0 -180 L8 -166 L0 -152 L-8 -166 Z', { fill: gemCol, stroke: '#fff7dc', 'stroke-width': 1.0 });
    path(g, 'M-6.5 -180 L-5.5 -236 L5.5 -236 L6.5 -180 Z', { fill: '#17111a', stroke: rimCol, 'stroke-width': .9 });
    for (let i = 0; i < 6; i++) {
      const gy = -188 - i * 8;
      add(g, 'line', { x1: -6, y1: gy, x2: 6, y2: gy - 3.5, stroke: '#d8c8ae', 'stroke-width': 1.2, opacity: .82 });
    }
    path(g, 'M0 -256 L9 -244 L6 -235 L-6 -235 L-9 -244 Z', { fill: hiltCol, stroke: rimCol, 'stroke-width': 1.1 });
  } else if (variant === 1) {
    // 干将莫邪系修长曲刃
    path(g, 'M0 18 Q-12 -52 -6 -168 L4 -168 Q14 -60 0 18 Z', { fill: darkFace });
    path(g, 'M0 18 Q10 -56 2 -168 L9 -168 Q18 -58 0 18 Z', { fill: litFace });
    path(g, 'M0 18 Q18 -58 9 -168', { stroke: '#e8f9ff', 'stroke-width': 1.6, opacity: .94 });
    path(g, 'M0 18 Q-12 -52 -6 -168', { stroke: rimCol, 'stroke-width': .9, opacity: .62 });
    path(g, 'M-18 -164 L18 -170 L14 -158 L-14 -154 Z', { fill: '#1f1822', stroke: rimCol, 'stroke-width': 1.0 });
    path(g, 'M-5 -168 L-4 -226 L5 -224 L4 -168 Z', { fill: '#140f18', stroke: rimCol, 'stroke-width': .8 });
    path(g, 'M0 -238 L6 -225 L-6 -225 Z', { fill: gemCol });
  } else if (variant === 2) {
    // 伪·螺旋剑细长枪剑（青金刃光）
    path(g, 'M0 24 L-7 -28 L-8.5 -186 L0 -186 Z', { fill: darkFace });
    path(g, 'M0 24 L7 -28 L8.5 -186 L0 -186 Z', { fill: litFace });
    for (let s = 0; s < 5; s++) {
      const sy = -18 - s * 32;
      path(g, `M-7 ${sy} L7 ${sy - 14}`, { stroke: '#72e8ff', 'stroke-width': 1.2, opacity: .82 });
    }
    path(g, 'M0 24 L7 -28 L8.5 -186', { stroke: '#ffe7a8', 'stroke-width': 1.4, opacity: .96 });
    path(g, 'M-30 -184 L0 -198 L30 -184 L20 -174 L0 -164 L-20 -174 Z',
      { fill: hiltCol, stroke: '#72e8ff', 'stroke-width': 1.1 });
    path(g, 'M-5 -192 L-5 -246 L5 -246 L5 -192 Z', { fill: '#1a1420', stroke: rimCol, 'stroke-width': .8 });
    path(g, 'M0 -260 L7 -246 L-7 -246 Z', { fill: '#72e8ff' });
  } else {
    // 不对称缺口重斩大剑
    path(g, 'M0 20 L-16 -24 L-19 -110 L-12 -124 L-18 -176 L0 -176 Z', { fill: darkFace });
    path(g, 'M0 20 L16 -28 L20 -138 L13 -150 L18 -176 L0 -176 Z', { fill: litFace });
    path(g, 'M0 20 L16 -28 L20 -138 L13 -150 L18 -176', { stroke: '#ffe8b0', 'stroke-width': 1.9, opacity: .98 });
    path(g, 'M-32 -174 L32 -174 L24 -158 L-24 -158 Z', { fill: '#22141c', stroke: rimCol, 'stroke-width': 1.2 });
    path(g, 'M0 -178 L7 -164 L0 -150 L-7 -164 Z', { fill: '#ffae52', stroke: '#fff7dc', 'stroke-width': .9 });
    path(g, 'M-6.5 -174 L-6.5 -238 L6.5 -238 L6.5 -174 Z', { fill: '#160f16', stroke: rimCol, 'stroke-width': .9 });
    path(g, 'M0 -252 L9 -238 L-9 -238 Z', { fill: hiltCol, stroke: rimCol, 'stroke-width': 1.0 });
  }
  return g;
}

// 远中景简约利落剪影剑
function makeSmallSword(fx, parent, fill, rim, scale) {
  const { group, path } = fx;
  const g = group(parent);
  path(g, `M-2.2 0 L-1.8 ${-52 * scale} L1.8 ${-52 * scale} L2.2 0 Z`, { fill });
  path(g, `M${-11 * scale} ${-38 * scale} L${11 * scale} ${-38 * scale} L${7 * scale} ${-35 * scale} L${-7 * scale} ${-35 * scale} Z`, { fill });
  path(g, `M${-1.6 * scale} ${-38 * scale} L${1.6 * scale} ${-38 * scale} L${1.6 * scale} ${-52 * scale} L0 ${-56 * scale} L${-1.6 * scale} ${-52 * scale} Z`, { fill });
  path(g, `M0 ${-39 * scale} L${2.2 * scale} ${-35 * scale} L0 ${-31 * scale} L${-2.2 * scale} ${-35 * scale} Z`, { fill: '#ffe8b5', opacity: .85 });
  path(g, `M${1.8 * scale} 0 L${1.8 * scale} ${-38 * scale}`, { stroke: rim, 'stroke-width': .7, opacity: .75 });
  return g;
}

// 巨大半透明天顶古铜齿轮（裁切于顶缘之上）
function makeMonumentalGear(fx, parent, r, teeth, fill, rim) {
  const { group, path, ring } = fx;
  const g = group(parent);
  ring(g, r * .84, fill, r * .13);
  ring(g, r * .76, rim, 2.2);
  ring(g, r * .92, rim, 1.8);
  for (let s = 0; s < 8; s++) {
    const sp = group(g, `rotate(${s * 45})`);
    path(sp, `M${-r * .07} ${-r * .22} L${-r * .045} ${-r * .78} L${r * .045} ${-r * .78} L${r * .07} ${-r * .22} Z`, { fill });
  }
  for (let i = 0; i < teeth; i++) {
    const tg = group(g, `rotate(${(i / teeth) * 360})`);
    path(tg, `M${-r * .055} ${-r * .90} L${-r * .038} ${-r * 1.04} L${r * .038} ${-r * 1.04} L${r * .055} ${-r * .90} Z`, { fill, stroke: rim, 'stroke-width': .8 });
  }
  return g;
}

// 四芒针尖星耀
function makePinGlint(fx, parent, size, color = '#fffce8') {
  const { group, path } = fx;
  const g = group(parent);
  path(g, `M0 ${-size * 1.15} L${size * .08} ${-size * .08} L${size * 1.65} 0 L${size * .08} ${size * .08} L0 ${size * 1.15} L${-size * .08} ${size * .08} L${-size * 1.65} 0 L${-size * .08} ${-size * .08} Z`, { fill: color });
  path(g, `M0 ${-size * .5} L${size * .18} 0 L0 ${size * .5} L${-size * .18} 0 Z`, { fill: '#ffffff' });
  return g;
}

// 生成带锯齿颗粒感与暖金逆光脊线的山丘剪影
function buildRidge(fx, parent, pts, fill, rimColor, rimW, seed) {
  const { path } = fx;
  const rand = randomSource(seed);
  let ridge = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const segs = 14;
    for (let s = 0; s < segs; s++) {
      const f = s / segs;
      const x = lerp(x0, x1, f);
      const y = lerp(y0, y1, f) + (rand() - .5) * 9.5 + Math.sin(x * .022) * 5;
      ridge += `${i === 0 && s === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  const [lx, ly] = pts[pts.length - 1];
  ridge += ` L${lx} ${ly}`;
  path(parent, `${ridge} L760 440 L-760 440 Z`, { fill });
  path(parent, ridge, { stroke: rimColor, 'stroke-width': rimW, opacity: .86, 'stroke-linejoin': 'round' });
}

function drawUbw(fx) {
  const { scene, svg, group, path, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const grad = (id, stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1, y1, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };
  const skyFill = grad('ubw-sky', [[0, '#140c18'], [.26, '#3c2530'], [.52, '#8b5b44'], [.66, '#d99e68'], [.76, '#f2cc8c'], [1, '#26141a']]);
  const sunHalo = add(defs, 'radialGradient', { id: `${prefix}-ubw-sun-halo` });
  [[0, '#fffce6', .95], [.18, '#ffe3a2', .55], [.48, '#e39452', .18], [1, '#e39452', 0]]
    .forEach(([off, col, op]) => add(sunHalo, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const darkFace = grad('ubw-df', [[0, '#18141c'], [1, '#0c0910']]);
  const litFace = grad('ubw-lf', [[0, '#d0bc9f'], [.42, '#87786c'], [1, '#32282a']]);
  const hiltCol = grad('ubw-hc', [[0, '#261d24'], [1, '#0f0b12']]);
  const gemCol = grad('ubw-gem', [[0, '#fffce2'], [.55, '#f0be74'], [1, '#8c5a32']]);

  const root = group(scene);
  add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: skyFill });
  const clouds = group(root);
  for (let i = 0; i < 9; i++) {
    const cy = -280 + i * 38;
    const cx = -520 + (i * 235) % 860;
    path(clouds, `M${cx} ${cy} L${cx + 420 + (i % 3) * 140} ${cy - 8} L${cx + 380 + (i % 3) * 140} ${cy + 14} L${cx - 60} ${cy + 18} Z`,
      { fill: i % 2 ? '#e6ac72' : '#4a2b34', opacity: i % 2 ? .10 : .16 });
  }

  // 巨型裁切天顶古铜齿轮层
  const gearLayer = group(root);
  const gearRight = makeMonumentalGear(fx, gearLayer, 370, 32, 'rgba(54,32,38,.44)', 'rgba(205,152,102,.28)');
  const gearLeft = makeMonumentalGear(fx, gearLayer, 310, 26, 'rgba(48,28,34,.38)', 'rgba(195,142,96,.24)');
  const gearFar = makeMonumentalGear(fx, gearLayer, 200, 20, 'rgba(42,26,32,.30)', 'rgba(182,130,86,.18)');

  // 远山谷口低位烈日与斜向耶稣光束
  const sunGroup = group(root);
  add(sunGroup, 'circle', { cx: 192, cy: 36, r: 295, fill: `url(#${prefix}-ubw-sun-halo)` });
  add(sunGroup, 'circle', { cx: 192, cy: 36, r: 54, fill: '#fff8db' });
  const sunRays = group(root);
  for (let i = 0; i < 6; i++) {
    const spread = i * 42;
    path(sunRays, `M192 36 L${-680} ${-380 + spread * 1.1} L${-680} ${-340 + spread * 1.1} Z`,
      { fill: '#ffe8b2', opacity: .07 + (i % 2) * .045 });
  }
  const valleyGlint = makePinGlint(fx, root, 56, '#fffce8');

  // 4 层锯齿山脊 + 62 把远中景剑群
  const farHill = group(root);
  buildRidge(fx, farHill, [[-760, 72], [-460, 34], [-180, 56], [100, 48], [260, 24], [480, 12], [760, 58]], '#6e3a38', '#e2aa72', 1.2, 701);
  const farRand = randomSource(711);
  for (let i = 0; i < 38; i++) {
    const x = -650 + i * 35 + (farRand() - .5) * 20;
    const y = 44 + Math.sin(x * .006) * 18 + (farRand() - .5) * 24;
    if (Math.abs(x - 192) < 62) continue;
    const sw = makeSmallSword(fx, farHill, '#462229', '#e8af74', .45 + farRand() * .35);
    put(sw, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((farRand() - .5) * 34).toFixed(1)})`, .82);
  }

  const midHill = group(root);
  buildRidge(fx, midHill, [[-760, 118], [-520, 72], [-290, 96], [-40, 82], [220, 118], [460, 88], [760, 134]], '#3f202c', '#cc8e5c', 1.3, 702);
  const midRand = randomSource(722);
  for (let i = 0; i < 24; i++) {
    const x = -610 + i * 52 + (midRand() - .5) * 26;
    const y = 98 + Math.sin(x * .007 + .9) * 20 + (midRand() - .5) * 22;
    const sw = makeSmallSword(fx, midHill, '#24141d', '#eab478', .85 + midRand() * .65);
    put(sw, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((midRand() - .5) * 36).toFixed(1)})`, .94);
  }

  const nearHill = group(root);
  buildRidge(fx, nearHill, [[-760, 178], [-460, 132], [-170, 168], [90, 144], [380, 172], [760, 138]], '#21131e', '#b87f52', 1.35, 703);

  // 中景剑雨齐射层（插在 nearHill 与 fgHill 之间，剑尖自然被前景山坡遮挡）
  const midBarrageLayer = group(root);

  // 3 把近景英雄级双面折光大剑
  const heroGroup = group(root);
  const leftEdgeSword = makeHeroSword(fx, heroGroup, darkFace, litFace, '#f5c786', gemCol, hiltCol, true);
  const mainHeroSword = makeHeroSword(fx, heroGroup, darkFace, litFace, '#ffe0a2', gemCol, hiltCol, true);
  const rightHeroSword = makeHeroSword(fx, heroGroup, darkFace, litFace, '#f5c786', gemCol, hiltCol, true);
  const heroGlint = makePinGlint(fx, heroGroup, 36, '#fffce8');
  const heroGlintR = makePinGlint(fx, heroGroup, 26, '#fff4cf');

  // 最前景黑曜山坡遮住剑底
  const fgHill = group(root);
  buildRidge(fx, fgHill, [[-760, 276], [-480, 240], [-140, 286], [200, 232], [520, 282], [760, 244]], '#120b14', '#9a6a4a', 1.2, 704);

  // 前景剑雨强袭层（包含 4 把近景大剑 + 1 把终结巨剑）
  const fgBarrageLayer = group(root);

  // 确定性剑雨波次配置（两波齐射共 25 把 + 第 26 把终结巨剑）
  const bRand = randomSource((opts.seed ?? 137) + 777);
  const barrage = [];
  // Wave 1: 10 把
  for (let i = 0; i < 10; i++) {
    const fromRight = i % 2 === 0;
    const tx = -470 + i * 102 + (bRand() - .5) * 44;
    const ty = 148 + bRand() * 98;
    const sx = tx + (fromRight ? 220 + bRand() * 140 : -220 - bRand() * 140);
    const sy = -360 - bRand() * 140;
    const isMid = i < 6;
    const variant = i % 4;
    barrage.push({
      isMid, isFinisher: false, variant,
      sx, sy, tx, ty,
      ang: Math.atan2(ty - sy, tx - sx) * 180 / Math.PI - 90,
      scale: isMid ? (.62 + bRand() * .24) : (.88 + bRand() * .26),
      launchT: .455 + i * .013 + bRand() * .008,
      flightDur: .056 + bRand() * .018,
      cyanAccent: variant === 2 || i % 3 === 0,
      wave: 1,
      node: makeFlyingSword(fx, isMid ? midBarrageLayer : fgBarrageLayer, variant, darkFace, litFace, variant === 2 ? '#8cefff' : '#ffd890', gemCol, hiltCol, false)
    });
  }
  // Wave 2: 15 把密集强袭
  for (let i = 0; i < 15; i++) {
    const fromRight = i % 3 !== 1;
    const tx = -530 + i * 74 + (bRand() - .5) * 46;
    const ty = 158 + bRand() * 124;
    const sx = tx + (fromRight ? 240 + bRand() * 170 : -240 - bRand() * 170);
    const sy = -380 - bRand() * 170;
    const isMid = i < 6;
    const isClose = i >= 11;
    const variant = (i + 1) % 4;
    barrage.push({
      isMid, isFinisher: false, variant,
      sx, sy, tx, ty,
      ang: Math.atan2(ty - sy, tx - sx) * 180 / Math.PI - 90,
      scale: isMid ? (.68 + bRand() * .22) : isClose ? (1.22 + bRand() * .28) : (.92 + bRand() * .24),
      launchT: .560 + i * .0095 + bRand() * .006,
      flightDur: .048 + bRand() * .018,
      cyanAccent: variant === 2 || i % 4 === 0,
      wave: 2,
      node: makeFlyingSword(fx, isMid ? midBarrageLayer : fgBarrageLayer, variant, darkFace, litFace, variant === 2 ? '#8cefff' : '#ffe3a2', gemCol, hiltCol, false)
    });
  }
  // 终结巨剑（t=0.705 发射 → 0.740 破空重斩中央前景）
  const fin = {
    isMid: false, isFinisher: true, variant: 0,
    sx: 380, sy: -520, tx: -24, ty: 192,
    ang: Math.atan2(192 - (-520), -24 - 380) * 180 / Math.PI - 90,
    scale: 1.72,
    launchT: .705, flightDur: .035,
    cyanAccent: false, wave: 3,
    node: makeFlyingSword(fx, fgBarrageLayer, 0, darkFace, litFace, '#fff0c2', gemCol, hiltCol, true)
  };
  barrage.push(fin);

  // 飞溅岩屑与钢铁碎片（source-over 暗面 + 金边）
  const shRand = randomSource((opts.seed ?? 137) + 888);
  const debris = Array.from({ length: 42 }, (_, k) => ({
    originX: k < 20 ? -24 : barrage[k % 25].tx,
    originY: k < 20 ? 192 : barrage[k % 25].ty,
    hitT: k < 20 ? finisherHitT : (barrage[k % 25].launchT + barrage[k % 25].flightDur),
    vx: (shRand() - .5) * (k < 20 ? 540 : 220),
    vy: -(130 + shRand() * (k < 20 ? 360 : 180)),
    sz: (k < 20 ? 8 : 4.5) + shRand() * (k < 20 ? 11 : 6),
    rot: shRand() * tau,
    spin: (shRand() - .5) * 12,
    dur: .22 + shRand() * .18
  }));

  // Trace On 青蓝投影回路微闪（开场点题）
  const traceGrid = group(root);
  for (let i = 0; i < 6; i++) {
    add(traceGrid, 'line', { x1: -640, y1: -220 + i * 86, x2: 640, y2: -220 + i * 86, stroke: '#5ce6ff', 'stroke-width': 1.1, 'stroke-dasharray': '48 26 8 18' });
  }

  // 双帧高对比终斩闪光（严格 ≤0.025 时长，避免画面发白发灰）
  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#180c08', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fff1cc', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const sunPow = pulse(t, .04, .22, .86, .99);
    const barragePow = pulse(t, .44, .50, .82, .94);
    const finHit = pulse(t, finisherHitT - .005, finisherHitT + .018, finisherHitT + .14, .96);

    light(back, 192, 36, 360, 240, sunPow * .42, true);
    light(front, 192, 36, 210, 14, pulse(t, .28, .44, .60, .74) * .68, true);

    // 剑雨高空蓄势环 + 炽烈拖尾 + 弧形斩痕 + 落地爆裂冲击
    for (const b of barrage) {
      const hitT = b.launchT + b.flightDur;
      // 发射前 Trace On 投影环
      if (t >= b.launchT - .08 && t < b.launchT + .02) {
        const rq = clamp((t - (b.launchT - .08)) / .08);
        const rAlpha = ramp(0, .25, rq) * (1 - ramp(b.launchT, b.launchT + .02, t));
        const px = b.sx + (b.tx - b.sx) * .06;
        const py = Math.max(-325, b.sy + 140);
        arc(front, px, py, (b.isFinisher ? 54 : 26) * (.5 + .7 * rq), (b.isFinisher ? 16 : 9) * (.5 + .7 * rq),
          0, tau, b.cyanAccent ? '#6beeff' : '#ffd984', b.isFinisher ? 2.8 : 1.5, rAlpha * .88);
        light(front, px, py, b.isFinisher ? 68 : 30, b.isFinisher ? 68 : 30, rAlpha * .62, !b.cyanAccent);
      }

      // 飞行中的高速燃烧拖尾
      const rawQ = (t - b.launchT) / b.flightDur;
      if (rawQ > 0 && rawQ < 1.35) {
        const q = Math.min(1, rawQ) ** 1.65;
        const cx = lerp(b.sx, b.tx, q);
        const cy = lerp(b.sy, b.ty, q);
        const tailQ = clamp(rawQ - .45) ** 1.4;
        const tx0 = lerp(b.sx, b.tx, tailQ);
        const ty0 = lerp(b.sy, b.ty, tailQ);
        const tailFade = rawQ < 1 ? 1 : clamp(1 - (rawQ - 1) / .35);

        front.save();
        front.lineCap = 'round';
        // 外层炽金 / 青蓝辉光带
        front.strokeStyle = b.isFinisher ? '#ffae42' : (b.cyanAccent ? '#5ce6ff' : '#ff9d3c');
        front.lineWidth = (b.isFinisher ? 34 : 11 * b.scale) * tailFade;
        front.globalAlpha = .58 * tailFade;
        front.beginPath(); front.moveTo(tx0, ty0); front.lineTo(cx, cy); front.stroke();
        // 中层暖亮芯
        front.strokeStyle = '#ffe9a8';
        front.lineWidth = (b.isFinisher ? 14 : 4.8 * b.scale) * tailFade;
        front.globalAlpha = .88 * tailFade;
        front.beginPath(); front.moveTo(tx0, ty0); front.lineTo(cx, cy); front.stroke();
        // 白热刃锋芯
        front.strokeStyle = '#ffffff';
        front.lineWidth = (b.isFinisher ? 5.5 : 2.0 * b.scale) * tailFade;
        front.globalAlpha = .98 * tailFade;
        front.beginPath(); front.moveTo(lerp(tx0, cx, .35), lerp(ty0, cy, .35)); front.lineTo(cx, cy); front.stroke();
        front.restore();
      }

      // 落地斩击弧光 + 冲击地波 + 火花爆裂
      const hitQ = (t - hitT) / (b.isFinisher ? .20 : .15);
      if (hitQ > 0 && hitQ < 1) {
        const fade = (1 - hitQ) ** 1.35;
        const rad = (b.isFinisher ? 90 + 360 * Math.sqrt(hitQ) : (26 + 96 * Math.sqrt(hitQ)) * b.scale);
        arc(front, b.tx, b.ty, rad, rad * .24, 0, tau, hitQ < .35 ? '#ffffff' : '#ffbe55',
          (b.isFinisher ? 5.2 : 2.6) * (1 - hitQ * .6), fade * .95);
        light(front, b.tx, b.ty, b.isFinisher ? 290 * fade + 60 : 88 * b.scale, b.isFinisher ? 120 * fade + 30 : 34 * b.scale,
          fade * (b.isFinisher ? .95 : .78), true);

        // 锋利交叉冲击星痕（替代对称小拱弧，更具爆发张力）
        front.save();
        front.translate(b.tx, b.ty - (b.isFinisher ? 18 : 6));
        front.rotate((b.ang * Math.PI / 180));
        const spike = (b.isFinisher ? 145 : 44 * b.scale) * (1 - hitQ * .4);
        front.strokeStyle = b.cyanAccent ? '#8cf0ff' : '#fff6d0';
        front.lineWidth = (b.isFinisher ? 5.5 : 2.6) * (1 - hitQ);
        front.globalAlpha = fade * .92;
        front.beginPath();
        front.moveTo(-spike * .78, -spike * .55); front.lineTo(spike * .78, spike * .25);
        front.moveTo(spike * .78, -spike * .55); front.lineTo(-spike * .78, spike * .25);
        front.stroke();
        front.restore();
      }
    }

    // 终结巨剑贯落（0.740）：共轴尖锐斩裂 + 炽烈爆发火冠 + 4 层扩散冲击环
    if (finHit > 0) {
      const fq = clamp((t - finisherHitT) / .24);
      const sharpFade = (1 - fq) ** 1.15;
      front.save();
      front.translate(fin.tx, fin.ty);
      front.rotate(fin.ang * Math.PI / 180);
      // 外层炽金锥形斩裂光刃（严格与终结巨剑共轴 fin.ang，绝不偏角！）
      front.fillStyle = '#ff9a38';
      front.globalAlpha = sharpFade * .58;
      front.beginPath();
      front.moveTo(0, -640);
      front.quadraticCurveTo(32 * sharpFade + 6, -140, 0, 120);
      front.quadraticCurveTo(-32 * sharpFade - 6, -140, 0, -640);
      front.closePath();
      front.fill();
      // 内芯白热锋刃
      front.fillStyle = '#fff9e0';
      front.globalAlpha = sharpFade * .95;
      front.beginPath();
      front.moveTo(0, -580);
      front.quadraticCurveTo(10 * sharpFade + 2, -120, 0, 72);
      front.quadraticCurveTo(-10 * sharpFade - 2, -120, 0, -580);
      front.closePath();
      front.fill();
      front.restore();

      // 爆点冲天烈焰扇冠
      const crownA = sharpFade * .9;
      for (let k = -2; k <= 2; k++) {
        front.save();
        front.translate(fin.tx, fin.ty);
        front.rotate((k * 22 + (k === 0 ? 0 : Math.sin(k * 7) * 5)) * Math.PI / 180);
        const h = (k === 0 ? 290 : 190 - Math.abs(k) * 28) * (.55 + .55 * fq);
        const w = (k === 0 ? 28 : 16) * (1 - fq * .4);
        front.fillStyle = k === 0 ? '#fff5c8' : '#ffad45';
        front.globalAlpha = crownA * (k === 0 ? .78 : .52);
        front.beginPath();
        front.moveTo(-w, 0); front.lineTo(0, -h); front.lineTo(w, 0); front.closePath();
        front.fill();
        front.restore();
      }
      light(front, fin.tx, fin.ty - 20, 320 * sharpFade + 60, 110 * sharpFade + 25, sharpFade * .95, true);

      for (let j = 0; j < 4; j++) {
        const rq = clamp((t - finisherHitT - j * .026) / .22);
        if (rq <= 0 || rq >= 1) continue;
        const rad = 58 + 520 * Math.sqrt(rq);
        arc(front, fin.tx, fin.ty, rad, rad * .22, 0, tau, j % 2 ? '#ffffff' : '#ffae42',
          4.8 - 3.2 * rq, (1 - rq) ** 1.25 * .95);
      }
    }

    // source-over 暗色碎石与钢屑飞溅
    front.save();
    front.globalCompositeOperation = 'source-over';
    for (const d of debris) {
      const q = (t - d.hitT) / d.dur;
      if (q <= 0 || q >= 1) continue;
      const rx = d.originX + d.vx * q;
      const ry = d.originY + d.vy * q + .5 * 780 * q * q;
      const sz = d.sz * (1 - q * .35);
      front.save();
      front.translate(rx, ry);
      front.rotate(d.rot + q * d.spin);
      front.globalAlpha = ramp(0, .06, q) * (1 - q) * .96;
      front.fillStyle = '#1b1116';
      front.strokeStyle = '#ffd58a';
      front.lineWidth = 1.1;
      front.beginPath();
      front.moveTo(0, -sz); front.lineTo(sz * .72, -sz * .1); front.lineTo(sz * .25, sz * .82); front.lineTo(-sz * .65, sz * .3);
      front.closePath(); front.fill(); front.stroke();
      front.restore();
    }
    front.restore();

    // 粒子池：黄昏金屑 + 剑雨撞击狂飙余烬
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 2 === 0) {
        const px = ((u - t * (.08 + w * .12) + 2) % 1 - .5) * 1280;
        const py = ((v - t * (.12 + z * .16) + 2) % 1 - .5) * 720;
        const len = 10 + z * 24;
        spark(px, py, len * .85, len * .48, .85 + z * 1.35, sunPow * (.26 + .44 * w), z > .38);
      } else if (barragePow > 0 || finHit > 0) {
        const q = (t * (1.8 + w * 1.6) + v) % 1;
        const px = (u - .5) * 1160;
        const py = 260 - q * 540;
        spark(px, py, (c * 14), 22 + z * 34, 1.1 + z * 1.9,
          Math.sin(q * Math.PI) * Math.max(barragePow * .72, finHit * .95), w > .34);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    const reveal = ramp(.18, .36, t);
    const outro = ramp(.83, .95, t);
    const fadeIn = ramp(0, .10, t);
    const fadeOut = 1 - ramp(.93, 1.0, t);

    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`, fadeIn * fadeOut);
    put(traceGrid, '', pulse(t, .005, .04, .11, .20) * .55);

    const gearAlpha = pulse(t, .12, .30, .82, .97) * (1 - .45 * outro);
    put(gearRight, `translate(290 ${lerp(-355, -248, reveal)}) rotate(${t * 18})`, gearAlpha);
    put(gearLeft, `translate(-240 ${lerp(-390, -280, reveal)}) rotate(${-t * 22})`, gearAlpha * .9);
    put(gearFar, `translate(-520 ${lerp(-310, -205, reveal)}) rotate(${t * 28})`, gearAlpha * .75);

    put(clouds, `translate(${(-t * 36).toFixed(1)} 0)`);
    put(sunGroup, `translate(0 ${(1 - reveal) * -22 + outro * 12}) scale(${.92 + .12 * reveal})`);
    put(sunRays, '', pulse(t, .14, .32, .84, .99));
    put(valleyGlint, `translate(248 92) scale(${(.5 + .6 * pulse(t, .28, .44, .74, .88)) * (1 - .5 * outro)})`, pulse(t, .22, .38, .78, .94));

    put(farHill, `translate(${(1 - reveal) * 18} ${(1 - reveal) * 14})`);
    put(midHill, `translate(${(1 - reveal) * 32} ${(1 - reveal) * 24})`);
    put(nearHill, `translate(${(1 - reveal) * 48} ${(1 - reveal) * 32})`);
    put(fgHill, `translate(${(1 - reveal) * 60} ${(1 - reveal) * 40})`);

    // 3 把近景英雄大剑（剑雨期间略微向两侧拉开让出中央斩击区，尾幕留孤剑）
    const spreadOut = pulse(t, .44, .56, .80, .92);
    const sideVis = reveal * (1 - outro);
    put(leftEdgeSword, `translate(${(-548 - spreadOut * 48).toFixed(1)} 64) rotate(-6.5) scale(1.16)`, sideVis);
    put(rightHeroSword, `translate(${(430 + spreadOut * 56).toFixed(1)} 112) rotate(-14) scale(.96)`, sideVis);
    put(heroGlintR, `translate(${(430 + spreadOut * 56).toFixed(1)} 112) scale(${.65 + .35 * Math.sin(t * 9)})`, sideVis * .75);

    const mx = lerp(-128, -242, reveal) - spreadOut * 110 + outro * 246;
    const my = lerp(-12, 34, reveal) + outro * 26;
    const mDeg = lerp(8, 12.5, reveal) - outro * 22;
    const mScale = lerp(1.18, 1.0, reveal) * (1 - .14 * outro);
    put(mainHeroSword, `translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${mDeg.toFixed(1)}) scale(${mScale.toFixed(3)})`, 1);
    put(heroGlint, `translate(${(mx + Math.sin(mDeg * Math.PI / 180) * 6).toFixed(1)} ${(my + 6 * mScale).toFixed(1)}) scale(${(.75 + .35 * Math.sin(t * 11 + 1)).toFixed(2)})`, .96);

    // 26 把投影兵器齐射：蓄势显现 → 加速俯冲 → 精准插地微颤 → 尾幕淡出
    const swordFadeOut = 1 - ramp(.88, .96, t);
    for (const b of barrage) {
      const hitT = b.launchT + b.flightDur;
      if (t < b.launchT - .07) {
        put(b.node, 'translate(0 -900)', 0);
        continue;
      }
      if (t < b.launchT) {
        const fq = (t - (b.launchT - .07)) / .07;
        put(b.node, `translate(${b.sx.toFixed(1)} ${(b.sy + 90).toFixed(1)}) rotate(${b.ang.toFixed(1)}) scale(${(b.scale * (.75 + .25 * fq)).toFixed(3)})`, (fq * .95).toFixed(3));
      } else if (t < hitT) {
        const q = ((t - b.launchT) / b.flightDur) ** 1.65;
        const cx = lerp(b.sx, b.tx, q);
        const cy = lerp(b.sy, b.ty, q);
        put(b.node, `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${b.ang.toFixed(1)}) scale(${b.scale.toFixed(3)})`, 1);
      } else {
        const age = t - hitT;
        const vib = Math.sin(age * 280) * Math.exp(-age * 28) * (b.isFinisher ? 5.2 : 2.6);
        put(b.node, `translate(${b.tx.toFixed(1)} ${b.ty.toFixed(1)}) rotate(${(b.ang + vib).toFixed(2)}) scale(${b.scale.toFixed(3)})`, swordFadeOut.toFixed(3));
      }
    }

    // 双帧高对比终斩闪光（0.748 前完全收束，保住 0.750「重刃终斩」极高反差与暮色剑丘！）
    darkFlash.setAttribute('opacity', (pulse(t, finisherHitT - .005, finisherHitT + .001, finisherHitT + .003, finisherHitT + .005) * .48).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, finisherHitT + .001, finisherHitT + .004, finisherHitT + .006, finisherHitT + .009) * .44).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
