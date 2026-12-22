import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 152 · 摩根〔异闻带女王〕 · 已然无法到达的理想乡（Roadless Camelot）。
// 8.8s 极致华丽五幕演出：
// 1. 0.00–0.26 极光开镜与王城浮现：深渊夜幕、五层北极光幕帘、双扇哥特黑银古镜从合缝处华丽劈开并迸溅银紫镜屑，揭示白银卡美洛与玫瑰窗王座星盘。
// 2. 0.22–0.49 八枪圣域跑道：天穹开启 8 座倾斜黑洞法阵门扉，8 柄雕花圣枪错拍贯落，震屏、雷电、裂晶，并点亮通往中心审判点的 8 条翠青灵脉光链。
// 3. 0.48–0.648 苍穹深渊黑洞与王权吸能：天顶巨型相对论吸积盘黑洞展开，8 道弧形灵脉逆卷吸能，极点顿拍压缩并闪出钻石坍缩星芒。
// 4. 0.648–0.86 垂直圣枪巨炮贯落与崩界：双帧暗红/青白反差闪光、重度锁步震屏、通天翡翠黑曜撕裂巨炮、8 重水平马赫环、半球穹顶、12 道熔晶地裂、40 块暗青水晶碎屑、12 道分叉紫青雷电！
// 5. 0.84–1.00 极光与王城余韵：光柱收细消散，留下发光晶裂、极光幕帘与飘落的翡翠菱雪。
const camelotTex = new URL('../media/152-camelot.png', import.meta.url).href;
const mirrorTex = new URL('../media/152-mirror.png', import.meta.url).href;
const lanceTex = new URL('../media/152-rhongomyniad.png', import.meta.url).href;
const defaults = { id: 'morgan_mirror_crown', mainColor: '#14E8D4', subColor: '#C8FFF8', durationMs: 8800 };

const tau = Math.PI * 2;
const portalPos = { x: 0, y: -238 };
const impactPos = { x: 0, y: 128 };
const beamLen = impactPos.y - portalPos.y;
const fireStart = .648;
const fireEnd = .848;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 8 柄左右对称透视「跑道」圣枪数据
const lanceSpecs = [
  { x: -146, y: 42,  scale: .56, tilt:  4.5, drop: .25 },
  { x:  146, y: 42,  scale: .56, tilt: -4.5, drop: .28 },
  { x: -238, y: 74,  scale: .74, tilt:  7.5, drop: .315 },
  { x:  238, y: 74,  scale: .74, tilt: -7.5, drop: .345 },
  { x: -342, y: 112, scale: .92, tilt: 10.5, drop: .38 },
  { x:  342, y: 112, scale: .92, tilt: -10.5, drop: .41 },
  { x: -460, y: 150, scale: 1.08, tilt: 13.5, drop: .445 },
  { x:  460, y: 150, scale: 1.08, tilt: -13.5, drop: .475 }
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRoadlessCamelot);
}

// 确定性锁步震屏：每次圣枪砸地微震 + 巨炮贯落重度长震
function shake(t) {
  let amp = 0;
  for (const p of lanceSpecs) {
    const hitT = p.drop + .046;
    if (t >= hitT && t < hitT + .055) {
      const a = 4.2 * p.scale * (1 - (t - hitT) / .055) ** 1.4;
      if (a > amp) amp = a;
    }
  }
  if (t >= fireStart && t < fireStart + .22) {
    const q = (t - fireStart) / .22;
    const a = 15.5 * (1 - q) ** 1.5;
    if (a > amp) amp = a;
  } else if (t >= fireStart + .04 && t < fireEnd) {
    const a = 3.2 * pulse(t, fireStart + .04, fireStart + .09, fireEnd - .05, fireEnd);
    if (a > amp) amp = a;
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 250) * .62 + Math.sin(t * 397 + 1.2) * .38) * amp,
    sy: (Math.cos(t * 224 + .7) * .58 + Math.sin(t * 341 + 2.3) * .42) * amp
  };
}

// 雕花圣枪 PNG 贴图（756×1344，枪尖在 97.2% 高、49.85% 宽）
function makePillar(fx, parent, opts) {
  const { group, add } = fx;
  const g = group(parent);
  const h = 365;
  const w = h * 756 / 1344;
  const img = add(g, 'image', {
    x: -w * .4985, y: -h * .972, width: w, height: h, href: lanceTex
  });
  img.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  return g;
}

// SVG 妖精女王黑银冠冕与 12 瓣哥特玫瑰窗地面王座星盘
function makeCrownAndSeal(fx, crownParent, sealParent, main, sub) {
  const { group, path, ring, add } = fx;
  // 冠冕轮廓（悬于卡美洛主尖塔上方）
  const crown = group(crownParent);
  path(crown, 'M-112 24 L-96 -28 -58 0 -30 -54 0 -16 30 -54 58 0 96 -28 112 24 Q0 4 -112 24Z',
    { fill: '#081a20', 'fill-opacity': .65, stroke: sub, 'stroke-width': 2.0 });
  path(crown, 'M-104 20 L-88 -16 -54 6 -28 -40 0 -8 28 -40 54 6 88 -16 104 20',
    { stroke: main, 'stroke-width': 1.4, opacity: .88 });
  for (const [cx, cy, r] of [[0, -68, 7], [-30, -54, 4.5], [30, -54, 4.5], [-96, -28, 3.8], [96, -28, 3.8]]) {
    path(crown, `M${cx} ${cy - r * 1.4} L${cx + r * .8} ${cy} L${cx} ${cy + r * 1.4} L${cx - r * .8} ${cy}Z`,
      { fill: '#f2ffff', stroke: main, 'stroke-width': 1 });
  }
  path(crown, 'M-82 28 Q0 12 82 28', { stroke: '#a89cf8', 'stroke-width': 1.2, opacity: .72 });

  // 12 瓣哥特玫瑰窗地面王座星盘
  const plane = group(sealParent, 'scale(1 .28)');
  ring(plane, 382, '#8b7cf8', 1.6, '44 12 8 12');
  ring(plane, 344, main, 2.8, '18 8');
  ring(plane, 312, sub, 1.4);
  ring(plane, 260, main, 1.8, '64 14 4 14');
  ring(plane, 198, '#c8fff8', 1.2, '6 8');
  for (let i = 0; i < 12; i++) {
    const g = group(plane, `rotate(${i * 30})`);
    path(g, 'M0 -198 Q22 -246 0 -308 Q-22 -246 0 -198Z',
      { fill: main, 'fill-opacity': i % 2 ? .05 : .10, stroke: i % 2 ? '#a89cf8' : sub, 'stroke-width': 1.3 });
    add(g, 'line', { x1: 0, y1: -312, x2: 0, y2: -380, stroke: main, 'stroke-width': 1.5, opacity: .7 });
    path(g, 'M-7 -344 0 -362 7 -344 0 -326Z', { fill: sub, opacity: .82 });
  }
}

// 12 道发光翡翠青地裂（位于审判落点）
function makeCrystalFissures(fx, parent, main, sub) {
  const { group, path } = fx;
  const g = group(parent);
  const rand = randomSource(1527);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * tau + (rand() - .5) * .22;
    const maxLen = 210 + rand() * 310;
    let d = 'M0 0';
    for (let s = 1; s <= 5; s++) {
      const f = s / 5;
      const jit = (rand() - .5) * 38 * (1 - f * .32);
      const px = Math.cos(ang) * maxLen * f - Math.sin(ang) * jit;
      const py = (Math.sin(ang) * maxLen * f + Math.cos(ang) * jit) * .25;
      d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    path(g, d, { stroke: '#6c4df8', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .45 });
    path(g, d, { stroke: main, 'stroke-width': 5.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .92 });
    path(g, d, { stroke: '#f0ffff', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .98 });
  }
  return g;
}

// Canvas 2D：五层极光幕帘（翡翠青 / 冰蓝 / 妖精紫竖向辉纹）
function drawAuroraCurtains(ctx, t, alpha, main, sub) {
  if (alpha <= .01) return;
  ctx.save();
  const colors = ['#14e8d4', '#56f4e8', '#8b6cf8', '#14c8dc', '#c8fff8'];
  for (let c = 0; c < 5; c++) {
    const baseY = -285 + c * 32;
    const amp = 26 + c * 8;
    const height = 105 + c * 24;
    const phase = t * (2.6 + c * .7) + c * 1.4;
    ctx.beginPath();
    ctx.moveTo(-680, baseY - 120);
    for (let x = -680; x <= 680; x += 64) {
      const y = baseY + Math.sin(x * .0046 + phase) * amp + Math.cos(x * .009 - phase * .7) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(680, baseY + height);
    for (let x = 680; x >= -680; x -= 64) {
      const y = baseY + height + Math.sin(x * .0046 + phase) * amp * .7;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, baseY - 50, 0, baseY + height);
    g.addColorStop(0, 'rgba(20,232,212,0)');
    g.addColorStop(.45, colors[c]);
    g.addColorStop(.82, c % 2 ? sub : main);
    g.addColorStop(1, 'rgba(20,232,212,0)');
    ctx.globalAlpha = alpha * (c % 2 ? .14 : .18);
    ctx.fillStyle = g;
    ctx.fill();

    // 竖向极光辉丝
    ctx.strokeStyle = c === 2 ? '#b79cff' : sub;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = alpha * .14;
    for (let r = -6; r <= 6; r++) {
      const rx = r * 98 + Math.sin(t * 2 + r + c) * 32;
      const ry = baseY + Math.sin(rx * .0046 + phase) * amp;
      ctx.beginPath();
      ctx.moveTo(rx, ry - 48);
      ctx.lineTo(rx + (r * 3), ry + height * .82);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Canvas 2D：相对论吸积盘黑洞漩涡（黑核 + 翡翠/青白/妖精紫多环旋转涡盘）
function drawSingularity(ctx, cx, cy, rx, ry, rot, t, alpha, main, sub) {
  if (alpha <= .01 || rx <= 2) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // 吸积盘背光辉环
  const disk = ctx.createRadialGradient(0, 0, rx * .25, 0, 0, rx * 1.9);
  disk.addColorStop(0, 'rgba(0,0,0,0)');
  disk.addColorStop(.38, main);
  disk.addColorStop(.55, '#8b5cf6');
  disk.addColorStop(.78, 'rgba(20,232,212,.22)');
  disk.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha * .74;
  ctx.fillStyle = disk;
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.9, ry * 1.55, 0, 0, tau); ctx.fill();

  // source-over 纯黑事件视界
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const darkG = ctx.createRadialGradient(0, 0, rx * .08, 0, 0, rx * 1.05);
  darkG.addColorStop(0, `rgba(1, 5, 10, ${Math.min(.98, alpha * .98)})`);
  darkG.addColorStop(.68, `rgba(4, 18, 28, ${alpha * .88})`);
  darkG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = darkG;
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.05, ry * 1.05, 0, 0, tau); ctx.fill();
  ctx.restore();

  // 6 道高速错相旋转吸积弧
  for (let i = 0; i < 6; i++) {
    const a0 = t * (3.8 + i * 1.05) + i * (tau / 6);
    const sc = .82 + i * .12;
    ctx.globalAlpha = alpha * (.46 + .18 * (i % 2));
    ctx.strokeStyle = i % 3 === 0 ? '#b79cff' : i % 2 ? sub : main;
    ctx.lineWidth = (5.2 - i * .55);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, 0, rx * sc, ry * sc, 0, a0, a0 + 2.1); ctx.stroke();
  }
  // 炽白光子环
  ctx.globalAlpha = alpha * .95;
  ctx.strokeStyle = '#f2ffff';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 0, rx * .86, ry * .86, 0, 0, tau); ctx.stroke();
  ctx.restore();
}

// Canvas 2D：正中垂直狂暴审判圣枪巨炮（双螺旋翠紫等离子流 + 黑曜撕裂带 + 8 重马赫环）
function drawJudgmentTorrent(ctx, t, power, surge, main, sub) {
  if (power <= .01 || surge <= .01) return;
  const maxW = 86 * power + 22 * Math.sin(t * 58) * power;
  const curLen = beamLen * surge + 44;

  ctx.save();
  ctx.translate(portalPos.x, portalPos.y);

  // 宽幅翡翠紫羽晕
  const og = ctx.createLinearGradient(-maxW * 2.2, 0, maxW * 2.2, 0);
  og.addColorStop(0, 'rgba(20,232,212,0)');
  og.addColorStop(.26, 'rgba(124,78,248,.46)');
  og.addColorStop(.42, main);
  og.addColorStop(.5, sub);
  og.addColorStop(.58, main);
  og.addColorStop(.74, 'rgba(124,78,248,.46)');
  og.addColorStop(1, 'rgba(20,232,212,0)');
  ctx.globalAlpha = power * .78;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(-maxW * 1.15, -18);
  ctx.lineTo(-maxW * 2.3, curLen);
  ctx.lineTo(maxW * 2.3, curLen);
  ctx.lineTo(maxW * 1.15, -18);
  ctx.closePath();
  ctx.fill();

  // 9 条高速螺旋翡翠/冰白/紫光带
  for (let b = 0; b < 9; b++) {
    const phase = t * 44 + b * 1.3;
    const spread = (b - 4) * (maxW * .26);
    ctx.beginPath();
    for (let s = 0; s <= 14; s++) {
      const f = s / 14;
      const y = f * curLen;
      const wave = Math.sin(f * 9.5 - phase) * (12 + f * 26) * power;
      const x = spread * (.52 + f * .98) + wave;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 4 ? '#ffffff' : b % 3 === 0 ? '#a78bfa' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 4 ? 26 : 6 + (b % 2) * 6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 4 ? .98 : .74);
    ctx.stroke();
  }

  // source-over 深黑虚空撕裂暗带
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (let d = 0; d < 6; d++) {
    const phase = t * 38 + d * 2.1;
    const sign = d % 2 ? 1 : -1;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const y = f * curLen;
      const x = sign * (maxW * (.48 + f * .72) + Math.cos(f * 10 - phase) * 20);
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(2, 12, 18, ${power * .82})`;
    ctx.lineWidth = (5.2 + d * 1.3) * power;
    ctx.stroke();
  }
  ctx.restore();

  // 炽白核心光柱
  ctx.globalAlpha = power * .98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-14 * power, -10);
  ctx.lineTo(-34 * power, curLen);
  ctx.lineTo(34 * power, curLen);
  ctx.lineTo(14 * power, -10);
  ctx.closePath();
  ctx.fill();

  // 8 道下冲水平马赫环
  for (let m = 0; m < 8; m++) {
    const mq = ((t - fireStart - m * .03) % .20) / .20;
    if (t < fireStart + m * .03 || mq <= 0 || mq >= 1) continue;
    const my = mq * curLen;
    const rx = (56 + mq * 145) * power;
    ctx.globalAlpha = (1 - mq) * power * .90;
    ctx.strokeStyle = m % 3 === 0 ? '#a78bfa' : m % 2 ? '#ffffff' : sub;
    ctx.lineWidth = 4.6 - mq * 2.8;
    ctx.beginPath(); ctx.ellipse(0, my, rx, rx * .22, 0, 0, tau); ctx.stroke();
  }

  ctx.restore();
}

// Canvas 2D 分叉青紫裂地电弧
function drawLightning(ctx, cx, cy, q, count, maxLen, main, sub, seedOffset = 0) {
  if (q <= 0 || q >= 1) return;
  const alpha = ramp(0, .06, q) * (1 - q) ** 1.25;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const f = i / Math.max(1, count - 1) - .5;
    const baseAng = -Math.PI / 2 + f * 2.65 + Math.sin(i * 6.7 + seedOffset) * .14;
    const len = maxLen * (.55 + .45 * Math.abs(Math.sin(i * 4.3 + seedOffset))) * (1 - (1 - q) ** 2.4);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 1; s <= 5; s++) {
      const jit = Math.sin(s * 12.1 + i * 5.7 + seedOffset + Math.floor(q * 14) * 2.1) * (15 + s * 6);
      const dist = (len / 5) * s;
      ctx.lineTo(cx + Math.cos(baseAng) * dist + Math.cos(baseAng + Math.PI / 2) * jit,
        cy + Math.sin(baseAng) * dist + Math.sin(baseAng + Math.PI / 2) * jit * .62);
    }
    ctx.globalAlpha = alpha * .62;
    ctx.strokeStyle = i % 3 === 0 ? '#8b5cf6' : main;
    ctx.lineWidth = 4.8 * (1 - q * .55);
    ctx.stroke();
    ctx.globalAlpha = alpha * .98;
    ctx.strokeStyle = i % 2 ? '#ffffff' : sub;
    ctx.lineWidth = 1.7 * (1 - q * .55);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoadlessCamelot(fx) {
  const { scene, svg, group, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-mg-sky`, cx: .5, cy: .42, r: .76 });
  [[0, '#061a24', .10], [.52, '#04121b', .46], [1, '#02080f', .86]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const seamPx = 667, srcW = 864, srcH = 1152;
  const frameH = 490, scalePx = frameH / srcH;
  const frameW = srcW * scalePx, seamOffset = -seamPx * scalePx;

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-mg-sky)`, opacity: 0 });
  const castleWrap = group(root);
  const crownWrap = group(root);
  const throneRing = group(root);
  const fissures = makeCrystalFissures(fx, root, main, sub);
  const mirrorWrap = group(root);
  const leftGate = group(mirrorWrap);
  const rightGate = group(mirrorWrap);
  const runwayLayer = group(root);
  const fore = group(root);

  const cW = 980, cH = cW * 756 / 1344;
  const castleImg = add(castleWrap, 'image', { x: -cW / 2, y: 128 - cH * .76, width: cW, height: cH, href: camelotTex });
  castleImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  makeCrownAndSeal(fx, crownWrap, throneRing, main, sub);

  const leftImg = add(leftGate, 'image', { x: seamOffset, y: -frameH / 2, width: frameW, height: frameH, href: mirrorTex });
  const rightImg = add(rightGate, 'image', { x: seamOffset, y: -frameH / 2, width: frameW, height: frameH, href: mirrorTex, transform: 'scale(-1 1)' });
  leftImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  rightImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  const pillars = lanceSpecs.map(p => ({ ...p, node: makePillar(fx, runwayLayer, opts) }));

  // 缩略图与仅 SVG 模式的中央光柱芯
  const svgPillar = group(fore);
  add(svgPillar, 'polygon', {
    points: `-18,${portalPos.y} 18,${portalPos.y} 42,${impactPos.y} -42,${impactPos.y}`,
    fill: '#ffffff', opacity: .94
  });
  add(svgPillar, 'polygon', {
    points: `-52,${portalPos.y} 52,${portalPos.y} 118,${impactPos.y} -118,${impactPos.y}`,
    fill: main, opacity: .34
  });

  const impactFlare = group(fore);
  glint(impactFlare, 0, 0, 88, '#ffffff');
  ring(impactFlare, 44, main, 1.8);

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#02121a', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ecffff', opacity: 0 });

  // 预生成 40 块暗青水晶碎石数据
  const shardRand = randomSource(opts.seed ? opts.seed + 152 : 1521);
  const shards = Array.from({ length: 40 }, (_, k) => {
    const ang = (k / 40) * tau + (shardRand() - .5) * .18;
    const spd = 190 + shardRand() * 460;
    return {
      vx: Math.cos(ang) * spd * 1.32,
      vy: -(210 + Math.abs(Math.sin(ang)) * spd * .95),
      sz: 6 + shardRand() * 11,
      rot: shardRand() * tau,
      spin: (shardRand() - .5) * 10,
      delay: shardRand() * .07,
      dur: .32 + shardRand() * .26,
      lit: k % 2 === 0
    };
  });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    const aurora = pulse(t, 0, .18, .88, 1);
    const siphon = pulse(t, .44, .54, fireStart - .01, fireStart + .03);
    const compress = pulse(t, .60, .635, .646, .66);
    const firePower = pulse(t, fireStart, fireStart + .03, fireEnd - .04, fireEnd + .06);
    const surge = ramp(fireStart, fireStart + .055, t);
    const climax = pulse(t, fireStart + .008, fireStart + .035, fireEnd - .02, .94);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 1. 五层北极光幕帘
    drawAuroraCurtains(back, t, aurora, main, sub);
    light(back, 0, 118, 560, 82, aurora * .30 + firePower * .46, false);
    light(back, 0, -140, 460, 190, aurora * .24, false);

    // 2. 双镜开启中缝银紫炫光
    const seamGlow = pulse(t, .02, .08, .18, .28);
    if (seamGlow > 0) {
      light(front, 0, -12, 22, 250, seamGlow * .9, true);
      light(front, 0, -12, 120, 48, seamGlow * .48, false);
    }

    // 3. 8 座独立圣枪天门、落点爆环、电弧与地面灵脉导流线
    for (const p of pillars) {
      const gateA = pulse(t, p.drop - .08, p.drop - .02, p.drop + .12, p.drop + .20);
      if (gateA > 0) {
        const gx = p.x + Math.sin(p.tilt * Math.PI / 180) * 145;
        const gy = p.y - 255 * p.scale - 60;
        drawSingularity(back, gx, gy, 54 * p.scale, 18 * p.scale, p.tilt * Math.PI / 180, t, gateA * .9, main, sub);
      }
      const hitQ = (t - (p.drop + .046)) / .22;
      if (hitQ > 0 && hitQ < 1) {
        const rx = (34 + 178 * Math.sqrt(hitQ)) * p.scale;
        arc(front, p.x, p.y, rx, rx * .24, 0, tau, hitQ < .35 ? '#ffffff' : main,
          3.4 * (1 - hitQ * .65), (1 - hitQ) ** 1.3 * .9);
        light(front, p.x, p.y, 88 * p.scale * (1 - hitQ * .4), 26 * p.scale, (1 - hitQ) * .9, true);
        if (hitQ < .65) drawLightning(front, p.x, p.y, hitQ / .65, 4, 118 * p.scale, main, sub, p.x);
      }
      // 地面灵脉导流线 + 弧形升空吸能流
      const ley = pulse(t, p.drop + .05, p.drop + .12, fireEnd, fireEnd + .06);
      if (ley > 0) {
        front.save();
        front.globalAlpha = ley * .52;
        front.strokeStyle = main;
        front.lineWidth = 2.4;
        front.beginPath(); front.moveTo(p.x, p.y); front.lineTo(impactPos.x, impactPos.y); front.stroke();
        front.globalAlpha = ley * .86;
        front.strokeStyle = '#ffffff';
        front.lineWidth = 1.0;
        front.beginPath(); front.moveTo(p.x, p.y); front.lineTo(impactPos.x, impactPos.y); front.stroke();
        front.restore();
      }
      if (siphon > 0 && t > p.drop + .06) {
        front.save();
        const ctrlX = p.x * .62;
        const ctrlY = lerp(p.y, portalPos.y, .55) - 40;
        front.globalAlpha = siphon * .62;
        front.strokeStyle = Math.abs(p.x) > 300 ? '#a78bfa' : main;
        front.lineWidth = 3.2 * siphon;
        front.beginPath();
        front.moveTo(p.x, p.y - 16 * p.scale);
        front.quadraticCurveTo(ctrlX, ctrlY, portalPos.x, portalPos.y);
        front.stroke();
        front.globalAlpha = siphon * .9;
        front.strokeStyle = '#f2ffff';
        front.lineWidth = 1.1 * siphon;
        front.stroke();
        front.restore();
      }
    }

    // 4. 正中天顶巨型相对论黑洞漩涡 + 坍缩钻石闪光
    const bigPortalA = pulse(t, .46, .55, fireEnd - .01, .94);
    if (bigPortalA > 0) {
      const pScale = (.56 + .52 * ramp(.46, .60, t)) * (1 - .28 * compress) + .22 * firePower;
      drawSingularity(front, portalPos.x, portalPos.y, 195 * pScale, 74 * pScale, 0, t, bigPortalA, main, sub);
    }
    if (compress > 0) {
      light(front, portalPos.x, portalPos.y, 260 * compress, 14, compress, true);
      light(front, portalPos.x, portalPos.y, 14, 180 * compress, compress * .9, true);
    }

    // 5. 正中垂直狂暴审判圣枪巨炮
    drawJudgmentTorrent(front, t, firePower, surge, main, sub);

    // 6. 崩界地面爆裂：source-over 暗渊烟领 + 穹顶 + 12 道雷电 + 6 重地波 + 40 块水晶碎石
    if (climax > 0) {
      const fq = clamp((t - fireStart) / .24);
      // 暗渊烟领
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let s = 0; s < 12; s++) {
        const side = s % 2 ? 1 : -1;
        const px = impactPos.x + side * (110 + (s >> 1) * 72 + fq * 90);
        const py = impactPos.y - 10 - (s % 3) * 28;
        const rad = (54 + (s % 4) * 18) * (.65 + .5 * fq);
        const sg = front.createRadialGradient(px, py, rad * .1, px, py, rad);
        sg.addColorStop(0, `rgba(2, 14, 20, ${climax * .84})`);
        sg.addColorStop(.55, `rgba(12, 42, 54, ${climax * .54})`);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        front.fillStyle = sg;
        front.beginPath(); front.ellipse(px, py, rad * 1.28, rad * .72, 0, 0, tau); front.fill();
      }
      for (const sh of shards) {
        const q = (t - fireStart - sh.delay) / sh.dur;
        if (q <= 0 || q >= 1) continue;
        const rx = impactPos.x + sh.vx * q;
        const ry = impactPos.y - 18 + sh.vy * q + .5 * 520 * q * q;
        const sz = sh.sz * (1 - q * .44);
        front.save();
        front.translate(rx, ry);
        front.rotate(sh.rot + q * sh.spin);
        front.globalAlpha = ramp(0, .05, q) * (1 - q) * .94;
        front.fillStyle = sh.lit ? '#0a3a46' : '#04161c';
        front.strokeStyle = sh.lit ? sub : main;
        front.lineWidth = sh.lit ? 1.4 : .9;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .65, -sz * .18); front.lineTo(sz * .28, sz * .85); front.lineTo(-sz * .54, sz * .24);
        front.closePath();
        front.fill();
        front.stroke();
        front.restore();
      }
      front.restore();

      light(front, impactPos.x, impactPos.y, 560, 32, climax * .98, true);
      light(back, impactPos.x, impactPos.y - 52, 460, 220, climax * .78, false);
      drawLightning(front, impactPos.x, impactPos.y, (t - fireStart) / .20, 12, 340, main, sub, 5.1);
      drawLightning(front, impactPos.x, impactPos.y, ((t - fireStart - .05) % .14) / .14, 7, 250, '#a78bfa', sub, 11.4);

      // 半球冲击光穹
      const dr = 85 + 560 * (1 - (1 - fq) ** 2.2);
      const da = (1 - fq) ** 1.4 * climax;
      if (da > .01) {
        const dg = front.createRadialGradient(impactPos.x, impactPos.y, dr * .28, impactPos.x, impactPos.y, dr);
        dg.addColorStop(0, 'rgba(255,255,255,0)');
        dg.addColorStop(.70, main);
        dg.addColorStop(.92, sub);
        dg.addColorStop(1, 'rgba(255,255,255,0)');
        front.globalAlpha = da * .46;
        front.fillStyle = dg;
        front.beginPath(); front.ellipse(impactPos.x, impactPos.y, dr, dr * .56, 0, Math.PI, tau); front.closePath(); front.fill();
        front.globalAlpha = da * .92;
        front.strokeStyle = '#ffffff';
        front.lineWidth = 4.0 * (1 - fq * .7);
        front.beginPath(); front.ellipse(impactPos.x, impactPos.y, dr, dr * .56, 0, Math.PI, tau); front.stroke();
      }

      for (let j = 0; j < 6; j++) {
        const rq = ((t - fireStart - j * .036) % .24) / .24;
        if (t < fireStart + j * .036 || rq <= 0 || rq >= 1) continue;
        const rad = 54 + 540 * Math.sqrt(rq);
        arc(front, impactPos.x, impactPos.y, rad, rad * .20, 0, tau,
          j % 3 === 0 ? '#a78bfa' : j % 2 ? '#ffffff' : main, 4.4 - 2.9 * rq, (1 - rq) ** 1.18 * climax);
      }
    }

    // 7. 粒子池：翡翠菱雪 / 黑洞吸积流 / 崩界火花
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 4 === 0) {
        if (aurora <= 0) continue;
        const px = ((w + t * (.18 + u * .16)) % 1 - .5) * 1260;
        const py = ((v + t * (.16 + z * .22)) % 1 - .5) * 700;
        spark(px, py, -10 * z, -5 * z, .9 + z * 1.3, aurora * (.22 + .34 * u), z > .55);
      } else if (i % 4 === 1) {
        if (siphon <= 0) continue;
        const q = (t * (1.8 + u * 1.2) + v) % 1;
        const rad = (1 - q ** .75) * (160 + 380 * w);
        const ang = z * tau + t * 3.4 + q * 2.2;
        spark(portalPos.x + Math.cos(ang) * rad, portalPos.y + Math.sin(ang) * rad * .50,
          Math.cos(ang) * 26, Math.sin(ang) * 14, 1.2 + z * 1.8, Math.sin(q * Math.PI) * siphon * .92, z > .42);
      } else if (climax > 0) {
        const q = (t - fireStart - u * .11) / (.16 + v * .20);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.2) * (120 + 520 * z);
        const vx = c * 1.25, vy = -Math.abs(s) * (.70 + .74 * w) - .16;
        const streak = (1 - q) ** 1.45 * (28 + 66 * v);
        spark(impactPos.x + vx * d, impactPos.y + vy * d + q * q * 165, -vx * streak, -vy * streak,
          1.35 + v * 2.4, ramp(0, .06, q) * (1 - q) * climax, w > .38);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);

    const enter = ramp(0, .20, t);
    const open = ramp(.06, .24, t);
    const fadeOut = 1 - ramp(.88, .99, t);
    const firePower = pulse(t, fireStart, fireStart + .03, fireEnd - .04, fireEnd + .06);
    const surge = ramp(fireStart, fireStart + .055, t);

    skyVeil.setAttribute('opacity', pulse(t, .01, .16, .86, .99).toFixed(3));
    put(castleWrap, `scale(${.94 + .08 * ramp(0, .82, t)})`, pulse(t, .04, .20, .70, .92) * .68);
    put(crownWrap, `translate(0 ${lerp(-185, -162, enter)}) scale(${.82 + .20 * enter})`,
      pulse(t, .08, .22, .62, .78) * .90);
    put(throneRing, `translate(0 124) rotate(${t * 8}) scale(${.84 + .20 * enter})`,
      pulse(t, .04, .22, .74, .92) * .80);
    put(fissures, `translate(${impactPos.x} ${impactPos.y}) scale(${.25 + .85 * ramp(fireStart, fireStart + .14, t)})`,
      pulse(t, fireStart, fireStart + .02, .82, .99));

    // 双扇哥特古镜从合缝处华丽向左右劈开
    const gateSpread = 248 * open;
    const gateAlpha = pulse(t, .01, .09, .54, .74) * .82;
    put(leftGate, `translate(${-gateSpread} -24) scale(${.92 + .10 * enter})`, gateAlpha);
    put(rightGate, `translate(${gateSpread} -24) scale(${.92 + .10 * enter})`, gateAlpha);

    // 8 柄贴图圣枪错拍贯落
    for (const p of pillars) {
      const drop = ramp(p.drop, p.drop + .046, t);
      const vis = ramp(p.drop - .015, p.drop + .01, t) * fadeOut;
      const yNow = lerp(-435, p.y, drop);
      const xNow = p.x + Math.sin(p.tilt * Math.PI / 180) * (p.y - yNow) * .24;
      put(p.node, `translate(${xNow} ${yNow}) rotate(${p.tilt}) scale(${p.scale})`, vis);
    }

    put(svgPillar, `scale(${.4 + .6 * firePower} 1)`, firePower * .78 * (surge > .05 ? 1 : 0));

    const fl = pulse(t, fireStart, fireStart + .03, fireEnd - .03, .90) * .82;
    put(impactFlare, `translate(${impactPos.x} ${impactPos.y}) scale(${.45 + .95 * ramp(fireStart, fireStart + .12, t)}) rotate(${t * 18})`, fl);

    // 双帧反差闪光（0.674 前收束，保证 0.71「巨炮贯落」高对比通透）
    darkFlash.setAttribute('opacity', (pulse(t, fireStart - .006, fireStart + .002, fireStart + .008, fireStart + .015) * .60).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, fireStart + .004, fireStart + .011, fireStart + .018, fireStart + .036) * .76).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
