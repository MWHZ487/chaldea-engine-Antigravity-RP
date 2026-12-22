import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 003 · 阿尔托莉雅〔Alter〕 · 黑圣剑（Excalibur Morgan）。
// 7.0s 五幕同轴黑光剑演出（移除贴图剑，纯程序暗黑猩红光剑 + 与光炮 100% 数学共轴 + 平行校准双 003-embers.png 暗焰）：
// 1. 0.00–0.24 黑剑拔起：压暗苍穹，黑紫雷环与猩红魔力逆卷，黑曜暗芯光剑直插苍穹。
// 2. 0.24–0.47 蓄暗后仰：暗紫电弧跳动，剑身拉升至极限，剑格猩红裂隙灼亮。
// 3. 0.47–0.535 挥剑斩落：黑光剑自 -112° 劈落至 -7.5°，黑红冷紫新月剑弧撕开画面。
// 4. 0.51–0.80 同轴解放：剑柄精准回归 origin(-342, 92) 且与光炮同轴 (-7.5°)，黑紫暗芯无平边涌出，上下平行 003-embers.png 暗焰包夹。
// 5. 0.78–1.00 焦焰余烬：束芯先收，暗红焦焰与逆流火星缓缓飘散。
const embersTex = new URL('../media/003-embers.png', import.meta.url).href;
const defaults = { id: 'artoria_alter_morgan', mainColor: '#E01E4A', subColor: '#FF8DA8', durationMs: 7000 };

const tau = Math.PI * 2;
const origin = { x: -342, y: 92 };
const beamAngleDeg = -7.5;
const beamAngle = beamAngleDeg * Math.PI / 180;
const beamLen = 1280;

// 003-embers.png 实测：1344×756，左端尖角 (0.0335w, 0.6786h) → 右端 (0.9665w, 0.4458h)，原生倾角约 -8.0°
// 在已旋转 -7.5° 的 flameAxis 内部再绕尖端顺时针补偿 +8.0°，即可严格水平平行光炮轴线！
const emW = 1040;
const emH = emW * 756 / 1344;
const emApexX = 0.0335 * emW;
const emApexY = 0.6786 * emH;

const windupStart = .38;
const swingStart = .47;
const swingEnd = .535;
const fireStart = .51;
const fireEnd = .795;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawExcaliburMorgan);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= swingEnd - .015 && t < swingEnd + .17) {
    const q = clamp((t - (swingEnd - .015)) / .185);
    amp = 14 * (1 - q) ** 1.4;
  } else if (t >= fireStart + .04 && t < fireEnd) {
    amp = 3.8 * pulse(t, fireStart + .04, fireStart + .09, fireEnd - .05, fireEnd);
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * .6 + Math.sin(t * 401 + 1.4) * .4) * amp,
    sy: (Math.cos(t * 228 + .6) * .58 + Math.sin(t * 349 + 2.5) * .42) * amp
  };
}

// 共享确定性剑身姿态：确保 SVG 黑光剑、暗紫法阵、Canvas 蓄暗鞘与汇聚粒子 100% 同位共轴
function swordPose(t) {
  const windup = ramp(windupStart, swingStart, t);
  const swing = ramp(swingStart, swingEnd, t);
  const hold = pulse(t, .38, .47, .50, .56);
  const tremor = pulse(t, .40, .46, swingStart, swingEnd) * Math.sin(t * 265) * 1.6;
  const deg = lerp(lerp(-90, -108, windup), beamAngleDeg, swing);
  const rad = deg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hx = origin.x - 12 * windup * (1 - swing);
  const hy = origin.y - 8 * windup * (1 - swing) + tremor;
  const bladeScale = lerp(.58, 1.0, ramp(.04, .34, t)) * (1 + .14 * hold);
  const bladeLen = 540 * bladeScale;
  return { windup, swing, hold, deg, rad, cos, sin, hx, hy, bladeScale, bladeLen };
}

// Canvas 2D 蓄暗鞘：严格在实时剑身坐标系下绘制缠绕黑光剑刃的猩红冷紫魔力与微电弧
function drawDarkBladeCharge(ctx, sp, t, charge, main, sub) {
  if (charge <= .01) return;
  ctx.save();
  ctx.translate(sp.hx, sp.hy);
  ctx.rotate(sp.rad);

  const len = sp.bladeLen;
  const halfW = 22 + 28 * charge;
  const sheath = ctx.createLinearGradient(0, -halfW * 1.9, 0, halfW * 1.9);
  sheath.addColorStop(0, 'rgba(130,15,60,0)');
  sheath.addColorStop(.30, '#5a083c');
  sheath.addColorStop(.46, main);
  sheath.addColorStop(.54, sub);
  sheath.addColorStop(.70, main);
  sheath.addColorStop(1, 'rgba(130,15,60,0)');
  ctx.globalAlpha = charge * .66;
  ctx.fillStyle = sheath;
  ctx.beginPath();
  ctx.moveTo(6, -16 * charge);
  ctx.quadraticCurveTo(len * .45, -halfW * 1.9, len * .92, -halfW * .75);
  ctx.lineTo(len + 30 * charge, 0);
  ctx.lineTo(len * .92, halfW * .75);
  ctx.quadraticCurveTo(len * .45, halfW * 1.9, 6, 16 * charge);
  ctx.closePath();
  ctx.fill();

  // 缠绕黑剑双缘的猩红冷紫魔力电弧
  for (let b = 0; b < 4; b++) {
    const side = b % 2 ? 1 : -1;
    ctx.beginPath();
    for (let s = 0; s <= 8; s++) {
      const f = s / 8;
      const x = 14 + f * (len - 18);
      const jit = Math.sin(s * 11.7 + b * 4.1 + Math.floor(t * 20) * 2.3) * (6 + 9 * charge);
      const y = side * (9 + 10 * charge * Math.sin(f * Math.PI)) + jit;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b < 2 ? '#9333ea' : sub;
    ctx.lineWidth = b < 2 ? 3.8 * charge : 1.7 * charge;
    ctx.globalAlpha = charge * (b < 2 ? .68 : .94);
    ctx.stroke();
  }

  // 魔力汇入黑刃时的猩红闪烁点
  for (let k = 0; k < 8; k++) {
    const q = (t * 3.0 + k * .39) % 1;
    const fx = 28 + ((k * 73 + Math.floor(t * 3.0 + k * .39) * 47) % Math.max(80, Math.round(len - 50)));
    const side = k % 2 ? 1 : -1;
    const ga = Math.sin(q * Math.PI) * charge;
    ctx.globalAlpha = ga * .95;
    ctx.fillStyle = '#ffd2e0';
    ctx.beginPath();
    ctx.ellipse(fx, side * (8 + 4 * (1 - q)), 3.2 + 5 * ga, 1.5 + 1.8 * ga, 0, 0, tau);
    ctx.fill();
  }

  const cg = ctx.createRadialGradient(14, 0, 2, 14, 0, 74 * charge);
  cg.addColorStop(0, '#ffe4ec');
  cg.addColorStop(.35, sub);
  cg.addColorStop(.7, main);
  cg.addColorStop(1, 'rgba(224,30,74,0)');
  ctx.globalAlpha = charge * .86;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(14, 0, 74 * charge, 54 * charge, 0, 0, tau); ctx.fill();

  ctx.restore();
}

// 纯 SVG 黑曜猩红黑光剑：剑刃严格沿局部 +X 延伸，剑格中心固定在 (0, 0)
function makeDarkLightSword(fx, parent, obsidian, crimson) {
  const { group, path, ring, main, sub } = fx;
  const sword = group(parent);

  const bladeWrap = group(sword);
  // 洋红冷紫外焰晕
  const bladeAura = path(bladeWrap, 'M6 -30 Q165 -44 470 -28 Q536 -18 578 0 Q536 18 470 28 Q165 44 6 30 Z', {
    fill: '#8c1058', opacity: .42
  });
  // 绯红利刃等离子边缘
  const bladeEdge = path(bladeWrap, 'M8 -15 Q190 -22 478 -14 Q536 -8 566 0 Q536 8 478 14 Q190 22 8 15 Z', {
    fill: main, stroke: sub, 'stroke-width': 1.2, opacity: .94
  });
  // 标志性的漆黑虚空剑芯
  path(bladeWrap, 'M10 -9 L506 -7.5 L552 0 L506 7.5 L10 9 Z', {
    fill: '#0c020c', stroke: '#ff6d94', 'stroke-width': 1.1, opacity: .98
  });
  // 中心猩红魔纹裂隙
  path(bladeWrap, 'M22 0 L120 -2 L195 2 L290 -1.5 L390 1.5 L528 0', {
    stroke: sub, 'stroke-width': 1.4, opacity: .88
  });
  // 逆转暗紫拘束环
  const runeRings = [110, 215, 325, 430].map(rx => {
    const rg = group(bladeWrap, `translate(${rx} 0) scale(.26 1)`);
    ring(rg, 30, main, 2.1, '12 7');
    ring(rg, 38, '#9333ea', 1.1, '4 10');
    return rg;
  });

  // 哥特尖刺黑钢剑柄（x=-90..+10）
  path(sword, 'M-90 0 L-76 -13 L-64 -7 L-64 7 L-76 13 Z', { fill: obsidian, stroke: main, 'stroke-width': 1.2 });
  path(sword, 'M-64 -6.5 L-8 -6 L-8 6 L-64 6.5 Z', { fill: '#120714', stroke: '#4d2240', 'stroke-width': 1.2 });
  for (let i = 0; i < 4; i++) {
    const gx = -56 + i * 12;
    path(sword, `M${gx} -6 L${gx + 6} 6`, { stroke: main, 'stroke-width': 1.6, opacity: .85 });
  }
  // 倒钩尖刺十字黑钢剑格（y=-54..+54）
  path(sword, 'M-18 -54 Q-2 -34 6 -13 L18 0 L6 13 Q-2 34 -18 54 Q-10 30 -8 12 L-16 0 L-8 -12 Q-10 -30 -18 -54 Z',
    { fill: obsidian, stroke: crimson, 'stroke-width': 1.4 });
  path(sword, 'M-7 0 L2 -10 L11 0 L2 10 Z', { fill: '#ff8fb0', stroke: main, 'stroke-width': 1.4 });

  return { sword, bladeWrap, bladeAura, bladeEdge, runeRings };
}

// 黑红冷紫挥剑新月光弧（可见中段 r=292..322，确保整道斩弧完整震撼）
function drawDarkSlashArc(ctx, t, main, sub) {
  const q = (t - swingStart) / (swingEnd - swingStart + .065);
  if (q <= 0 || q >= 1) return;
  const startA = -112 * Math.PI / 180;
  const curA = lerp(startA, beamAngle, ramp(0, .58, q));
  const trailA = lerp(startA, curA, ramp(.28, .95, q));
  const alpha = ramp(0, .08, q) * (1 - ramp(.58, 1, q));
  if (alpha <= .01 || curA <= trailA + .02) return;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha * .86;
  ctx.strokeStyle = '#140210';
  ctx.lineWidth = 82 * (1 - q * .28);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 304, trailA, curA); ctx.stroke();
  ctx.restore();

  for (const [r, w, col, op] of [[292, 68, '#9333ea', .58], [308, 34, main, .92], [322, 14, sub, .99]]) {
    ctx.globalAlpha = alpha * op;
    ctx.strokeStyle = col;
    ctx.lineWidth = w * (1 - q * .28);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r, trailA, curA); ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D 黑红暗焰光炮主束（无平切左端 + source-over 漆黑虚空核心 + 炽热绯红利边）
function drawDarkTorrent(ctx, t, power, surge, main, sub) {
  if (power <= .01 || surge <= .01) return;
  const len = beamLen * surge;
  const tipX = len;
  const maxW = 94 * power + 20 * Math.sin(t * 58) * power;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);

  // 洋红冷紫外晕（从剑格柔和锥扩）
  const outer = ctx.createLinearGradient(0, -maxW * 2.1, 0, maxW * 2.1);
  outer.addColorStop(0, 'rgba(130,15,60,0)');
  outer.addColorStop(.26, '#4a0838');
  outer.addColorStop(.44, main);
  outer.addColorStop(.56, sub);
  outer.addColorStop(.74, main);
  outer.addColorStop(1, 'rgba(130,15,60,0)');
  ctx.globalAlpha = power * .72;
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(4, -22 * power);
  ctx.quadraticCurveTo(96, -maxW * 1.5, 220, -maxW * 1.85);
  ctx.lineTo(tipX, -maxW * 2.1);
  ctx.quadraticCurveTo(tipX + 76, 0, tipX, maxW * 2.1);
  ctx.lineTo(220, maxW * 1.85);
  ctx.quadraticCurveTo(96, maxW * 1.5, 4, 22 * power);
  ctx.closePath();
  ctx.fill();

  // 猩红冷紫狂暴条纹
  for (let b = 0; b < 7; b++) {
    const phase = t * 50 + b * 1.8;
    const spread = (b - 3) * (maxW * .33);
    ctx.beginPath();
    ctx.moveTo(8, spread * .08);
    for (let s = 1; s <= 14; s++) {
      const f = s / 14;
      const dist = 8 + (len - 8) * f;
      const taper = ramp(0, .18, f);
      const wave = Math.cos(f * 11 - phase) * (8 + f * 18) * power * taper;
      ctx.lineTo(dist, spread * (.20 + f * .92) * taper + wave);
    }
    ctx.strokeStyle = b === 3 ? sub : b % 2 ? '#9333ea' : main;
    ctx.lineWidth = (b === 3 ? 26 : 8 + (b % 2) * 6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * .86;
    ctx.stroke();
  }

  // source-over 漆黑暗芯（无缝衔接黑光剑剑芯）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(10, 2, 10, ${power * .93})`;
  ctx.beginPath();
  ctx.moveTo(8, -9 * power);
  ctx.quadraticCurveTo(100, -24 * power, 260, -28 * power);
  ctx.lineTo(tipX, -52 * power);
  ctx.quadraticCurveTo(tipX + 42, 0, tipX, 52 * power);
  ctx.lineTo(260, 28 * power);
  ctx.quadraticCurveTo(100, 24 * power, 8, 9 * power);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 黑芯两侧炙热绯红利边
  for (const sign of [-1, 1]) {
    ctx.globalAlpha = power * .98;
    ctx.strokeStyle = sign > 0 ? '#ffd0de' : '#ff4d7d';
    ctx.lineWidth = 4.2 * power;
    ctx.beginPath();
    ctx.moveTo(8, sign * 9 * power);
    ctx.quadraticCurveTo(100, sign * 24 * power, 260, sign * 28 * power);
    ctx.lineTo(tipX, sign * 52 * power);
    ctx.stroke();
  }

  // 剑格暗红耀斑冠
  const cg = ctx.createRadialGradient(22, 0, 4, 22, 0, 128 * power);
  cg.addColorStop(0, '#ffe4ec');
  cg.addColorStop(.26, sub);
  cg.addColorStop(.60, main);
  cg.addColorStop(1, 'rgba(224,30,74,0)');
  ctx.globalAlpha = power * .90;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(22, 0, 128 * power, 86 * power, 0, 0, tau); ctx.fill();

  ctx.restore();
}

// 分叉猩红紫电弧
function drawDarkArcs(ctx, t, power, surge, main, sub) {
  if (power <= .01 || surge <= .05) return;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);
  const maxSpan = Math.max(120, beamLen * surge - 180);
  for (let i = 0; i < 6; i++) {
    const sign = i % 2 ? 1 : -1;
    const startX = 36 + ((i * 195 + Math.floor(t * 22) * 43) % maxSpan);
    ctx.beginPath();
    ctx.moveTo(startX, sign * 18 * power);
    for (let s = 1; s <= 5; s++) {
      const jit = Math.sin(s * 13.7 + i * 4.3 + Math.floor(t * 18) * 2.3) * (16 + s * 7);
      ctx.lineTo(startX + s * 38, sign * (24 + s * 22) * power + jit);
    }
    ctx.globalAlpha = power * .6;
    ctx.strokeStyle = '#7e22ce';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.globalAlpha = power * .96;
    ctx.strokeStyle = i % 2 ? sub : main;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

function drawExcaliburMorgan(fx) {
  const { scene, svg, group, path, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const linear = (id, stops, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };
  const obsidian = linear('em-obs', [[0, '#3a1a32'], [.48, '#170a18'], [1, '#08030a']]);
  const crimson = linear('em-crm', [[0, '#ff8eb0'], [.5, main], [1, '#640822']]);

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-em-sky`, cx: .5, cy: .5, r: .72 });
  [[0, '#180414', .14], [.55, '#120310', .44], [1, '#060108', .80]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  // 与 flameAxis 局部坐标系同步的暗焰水平展开裁剪区
  const flameClipId = `${prefix}-em-clip`;
  const flameClip = add(defs, 'clipPath', { id: flameClipId });
  const flameClipRect = add(flameClip, 'rect', { x: -20, y: -380, width: 0, height: 760 });

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-em-sky)`, opacity: 0 });
  const sigil = group(root);

  // 同轴轴组（严格旋转 -7.5°，保证上下双暗焰与光炮 100% 平行！）
  const flameAxis = group(root, `translate(${origin.x} ${origin.y}) rotate(${beamAngleDeg})`);
  const flameWrap = group(flameAxis);
  flameWrap.setAttribute('clip-path', `url(#${flameClipId})`);

  // 通过 rotate 抵消 003-embers.png 原生 -8.6° 倾角并紧贴光炮上下边缘（下焰微抬补偿弧背下垂）
  const topFlame = add(flameWrap, 'image', {
    x: 0, y: 0, width: emW, height: emH, href: embersTex,
    transform: `translate(0 -16) scale(1 0.72) rotate(7.5) translate(${-emApexX.toFixed(2)} ${-emApexY.toFixed(2)})`
  });
  const botFlame = add(flameWrap, 'image', {
    x: 0, y: 0, width: emW, height: emH, href: embersTex,
    transform: `translate(0 16) scale(1 -0.62) rotate(11.5) translate(${-emApexX.toFixed(2)} ${-emApexY.toFixed(2)})`
  });
  topFlame.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  botFlame.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  // 同轴 SVG 黑红光炮芯（保证缩略图与仅 SVG 模式下同样震撼）
  const beamAxis = group(root, `translate(${origin.x} ${origin.y}) rotate(${beamAngleDeg})`);
  const svgBeam = group(beamAxis);
  path(svgBeam, `M8 -16 Q160 -56 ${beamLen} -114 Q${beamLen + 40} 0 ${beamLen} 114 Q160 56 8 16 Z`, { fill: main, opacity: .40 });
  path(svgBeam, `M8 -10 Q160 -30 ${beamLen} -62 L${beamLen} 62 Q160 30 8 10 Z`, { fill: sub, opacity: .76 });
  path(svgBeam, `M10 -6 L${beamLen} -32 L${beamLen} 32 L10 6 Z`, { fill: '#12020e', stroke: '#ff5f8d', 'stroke-width': 2.2, opacity: .96 });

  const swordWrap = group(root);
  const { bladeWrap, bladeAura, bladeEdge, runeRings } = makeDarkLightSword(fx, swordWrap, obsidian, crimson);

  ring(sigil, 138, main, 1.5, '22 12 4 12');
  ring(sigil, 174, '#9333ea', 1.0, '5 10');
  ring(sigil, 214, main, .75, '48 16');

  const muzzleGlint = group(beamAxis);
  glint(muzzleGlint, 18, 0, 58, '#ffd4e2');
  muzzleGlint.setAttribute('opacity', '0');

  const crimsonFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#28020f', opacity: 0 });
  const flashScreen = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ffe8ef', opacity: 0 });

  // 预生成 28 块确定性黑曜焦炭碎屑
  const shardRand = randomSource(opts.seed ? opts.seed + 303 : 3031);
  const shards = Array.from({ length: 28 }, (_, k) => ({
    spd: 1.5 + shardRand() * 1.4,
    phase: shardRand(),
    side: k % 2 ? 1 : -1,
    spread: 34 + shardRand() * 92,
    sz: 4.8 + shardRand() * 7.2,
    spin: (shardRand() - .5) * 9
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const { sx, sy } = shake(t);
    const sp = swordPose(t);
    const enter = pulse(t, 0, .20, .86, 1);
    const gather = pulse(t, .08, .22, swingStart, swingEnd + .01);
    const charge = ramp(.06, .48, t) * (1 - ramp(swingStart, swingEnd + .02, t));
    const firePower = pulse(t, fireStart, fireStart + .035, fireEnd - .05, fireEnd + .07);
    const surge = ramp(fireStart, fireStart + .085, t);
    const afterEmber = pulse(t, fireEnd - .04, fireEnd + .04, .89, 1);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const midX = sp.hx + sp.cos * (sp.bladeLen * .46);
    const midY = sp.hy + sp.sin * (sp.bladeLen * .46);
    light(back, midX, midY, 250, 330, enter * (1 - ramp(swingStart, swingEnd, t)) * .44 + charge * .34, false);
    drawDarkBladeCharge(front, sp, t, charge, main, sub);
    drawDarkSlashArc(front, t, main, sub);

    if (firePower > 0) {
      light(back, 160, 22, 620, 220, firePower * .58, false);
      drawDarkTorrent(front, t, firePower, surge, main, sub);
      drawDarkArcs(front, t, firePower, surge, main, sub);

      // 沿同轴高速撕开的猩红暗紫马赫环
      front.save();
      front.translate(origin.x, origin.y);
      front.rotate(beamAngle);
      for (let m = 0; m < 6; m++) {
        const mq = ((t - fireStart - m * .04) % .22) / .22;
        if (t < fireStart + m * .04 || mq <= 0 || mq >= 1) continue;
        const dist = 36 + mq * Math.max(80, beamLen * surge * .88);
        const ry = (58 + mq * 136) * firePower;
        front.globalAlpha = (1 - mq) * firePower * .88;
        front.strokeStyle = m % 2 ? sub : '#9333ea';
        front.lineWidth = (4.8 - mq * 2.8);
        front.beginPath();
        front.ellipse(dist, 0, ry * .22, ry, 0, 0, tau);
        front.stroke();
      }
      front.restore();

      // 黑曜石焦炭碎屑（source-over）
      front.save();
      front.globalCompositeOperation = 'source-over';
      const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
      for (const sh of shards) {
        const prog = ((t - fireStart) * sh.spd + sh.phase) % 1;
        const dist = prog * beamLen * surge * .96;
        const off = sh.side * (sh.spread + prog * 68);
        const px = origin.x + dist * cs - off * sn;
        const py = origin.y + dist * sn + off * cs;
        const sz = sh.sz * (1 - prog * .42);
        front.save();
        front.translate(px, py);
        front.rotate(prog * sh.spin);
        front.globalAlpha = Math.sin(prog * Math.PI) * firePower * .92;
        front.fillStyle = '#12020c';
        front.strokeStyle = main;
        front.lineWidth = 1.0;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .58, -sz * .1); front.lineTo(sz * .22, sz * .85); front.lineTo(-sz * .52, sz * .2);
        front.closePath();
        front.fill();
        front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 粒子池：直汇实时黑光剑刃的猩红冷紫暗流 / 狂暴逆流红屑 / 焦焰余烬
    const nx = -sp.sin, ny = sp.cos;
    for (const { i, u, v, w, z } of pool) {
      if (i % 3 === 0) {
        if (gather <= 0) continue;
        const q = (t * (1.55 + w * 1.15) + z) % 1;
        const side = v > .5 ? 1 : -1;
        const sTarget = 26 + u * (sp.bladeLen * .90);
        const sCur = sTarget + (1 - q) * (z - .5) * 95;
        const dist = (1 - q ** .72) * (125 + 365 * w);
        const px = sp.hx + sp.cos * sCur + nx * (side * dist);
        const py = sp.hy + sp.sin * sCur + ny * (side * dist);
        const tailLen = (15 + 44 * (1 - q * .5)) * (.55 + .6 * charge);
        const tx = nx * side * tailLen + sp.cos * (-(z - .5) * 16 * (1 - q));
        const ty = ny * side * tailLen + sp.sin * (-(z - .5) * 16 * (1 - q));
        spark(px, py, tx, ty, 1.2 + z * 2.1,
          Math.sin(q * Math.PI) * gather * (.56 + .44 * w), z > .42 || q > .68);
      } else if (i % 3 === 1) {
        if (firePower <= 0) continue;
        const prog = (t * (3.4 + u * 2.5) + v) % 1;
        const dist = prog * beamLen * surge;
        const offY = (w - .5) * (170 + prog * 215);
        const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
        const px = origin.x + dist * cs - offY * sn;
        const py = origin.y + dist * sn + offY * cs;
        const streak = 28 + z * 60;
        spark(px, py, -cs * streak, -sn * streak, 1.25 + z * 2.2,
          Math.sin(prog * Math.PI) * firePower * .94, z > .42);
      } else if (afterEmber > 0) {
        const px = origin.x + 80 + u * 990 - t * 48 * w;
        const py = origin.y + 42 - v * 220 + Math.cos(t * 8 + z * 11) * 18;
        spark(px, py, 14 * w, -4, 1.0 + z * 1.6, afterEmber * (.30 + .42 * w), z > .45);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    const sp = swordPose(t);
    put(root, `translate(${sx} ${sy})`);

    const enter = ramp(0, .20, t);
    const surge = ramp(fireStart, fireStart + .085, t);
    const firePower = pulse(t, fireStart, fireStart + .035, fireEnd - .05, fireEnd + .07);
    const fadeOut = 1 - ramp(.88, .99, t);

    skyVeil.setAttribute('opacity', pulse(t, .01, .20, .80, .99).toFixed(3));

    const sigShrink = 1 - .28 * pulse(t, .40, .46, .50, .56);
    const sigX = sp.hx + sp.cos * 85;
    const sigY = sp.hy + sp.sin * 85;
    put(sigil, `translate(${sigX} ${sigY}) rotate(${-t * 46}) scale(${(.65 + .35 * enter) * sigShrink})`,
      pulse(t, .06, .20, .64, .80) * .72);

    // 黑光剑姿态：直立(-90°) → 后仰(-108°) → 劈落至 EXACT -7.5° 且剑柄 EXACT (origin.x, origin.y)
    put(swordWrap, `translate(${sp.hx} ${sp.hy}) rotate(${sp.deg})`,
      pulse(t, .02, .14, .76, .87) * fadeOut);

    put(bladeWrap, `scale(${sp.bladeScale} ${1 + .28 * firePower})`, 1 - .32 * firePower);
    bladeAura.setAttribute('opacity', (.42 + .38 * pulse(t, .22, .46, .52, .72)).toFixed(3));
    bladeEdge.setAttribute('opacity', (.86 + .14 * enter).toFixed(3));
    runeRings.forEach((rg, idx) => {
      put(rg, `translate(${110 + idx * 105 + Math.cos(t * 9 + idx) * 6} 0) scale(.26 ${.85 + .22 * Math.sin(t * 15 + idx)})`,
        pulse(t, .08, .22, swingStart, swingEnd) * .92);
    });

    // 同轴 SVG 光炮与双平行暗焰贴图
    put(svgBeam, `scale(${surge} ${.55 + .45 * firePower})`, firePower * .92);
    flameClipRect.setAttribute('width', (surge * 1120).toFixed(1));
    put(flameWrap, `translate(0 0)`, ramp(fireStart + .005, fireStart + .05, t) * (1 - ramp(.84, .99, t)));

    const mg = pulse(t, fireStart - .005, fireStart + .025, fireEnd - .06, fireEnd + .04) * .72;
    put(muzzleGlint, `translate(18 0) scale(${.45 + .65 * ramp(fireStart, fireStart + .10, t)}) rotate(${t * 18})`, mg);

    // 短促暗红反差帧 + 绯白闪光（0.586 前干净收束）
    crimsonFlash.setAttribute('opacity', (pulse(t, .538, .545, .551, .560) * .56).toFixed(3));
    flashScreen.setAttribute('opacity', (pulse(t, .548, .558, .566, .586) * .68).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
