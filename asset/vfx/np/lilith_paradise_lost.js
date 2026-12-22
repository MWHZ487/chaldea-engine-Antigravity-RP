import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 153 · 莉莉丝 · 虚妄乃黑暗的女儿（Ishá Ra'á）
// 6.6s 暗夜哥特四幕重制（配新绘 153-ink.png 湿墨羽翼，彻底移除廉价霓虹叉）：
// 1. 0.00–0.26 逆卷钟盘与荆棘暗玫瑰：哥特罗马数字齿轮钟盘倒转，双层指针逆跳裂震，暗红黑荆棘自四角缠绕蔓延。
// 2. 0.18–0.54 湿墨羽翼展开与滴落：弧形斜切遮罩丝滑揭开 153-ink.png，Canvas 2D 绘制带紫芒高光的黏稠泪滴状黑墨坠落。
// 3. 0.52–0.80 弯月镰弧裂斩与黑玫瑰奇点坍缩：三道错拍锥形剃刀镰弧划破夜空，暗黑事件视界向内吞噬紫红星带，爆发黑羽玫瑰瓣与双帧暗红闪。
// 4. 0.80–1.00 滞空余墨坠落：残余黏墨悬停半拍后沉寂滑落，暗玫瑰尘雾徐徐消散。
const inkTex = new URL('../media/153-ink.png', import.meta.url).href;
const defaults = { id: 'lilith_paradise_lost', mainColor: '#D64F8C', subColor: '#9C7BFF', durationMs: 6600 };

const tau = Math.PI * 2;
const focusPos = { x: 26, y: -18 };
const riftStart = 0.52;
const collapseStart = 0.57;
const collapseEnd = 0.80;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawLilith);
}

// 确定性锁步震屏：三段镰弧轻震 + 奇点坍缩重震
function shake(t) {
  let amp = 0;
  for (const st of [0.515, 0.545, 0.575]) {
    if (t >= st && t < st + 0.05) {
      const a = 4.6 * (1 - (t - st) / 0.05) ** 1.4;
      if (a > amp) amp = a;
    }
  }
  if (t >= collapseStart && t < collapseStart + 0.22) {
    const a = 12.5 * (1 - (t - collapseStart) / 0.22) ** 1.5;
    if (a > amp) amp = a;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 246) * 0.62 + Math.sin(t * 389 + 1.4) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.6) * 0.58 + Math.sin(t * 343 + 2.1) * 0.42) * amp
  };
}

// 哥特齿轮与罗马数字逆转钟盘
function makeGothicClock(fx, parent, defs, prefix, main, sub) {
  const { group, path, add, ring } = fx;
  const g = group(parent);

  const dialGrad = add(defs, 'radialGradient', { id: `${prefix}-lil-dial-g`, r: '62%' });
  for (const [o, c, a] of [[0, '#12061A', 0.58], [0.58, '#280D2B', 0.34], [0.88, '#4F143A', 0.22], [1, '#09030F', 0]]) {
    add(dialGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  add(g, 'circle', { r: 274, fill: `url(#${prefix}-lil-dial-g)` });

  // 外缘精雕星环与 60 道分秒刻度
  ring(g, 286, sub, 1.0, '3 11');
  ring(g, 268, main, 2.2, '62 12 8 12');
  ring(g, 256, '#FFE3F2', 0.9);
  ring(g, 212, main, 1.4, '24 10');
  ring(g, 198, sub, 0.9, '2 8');
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    const card = i % 15 === 0;
    add(group(g, `rotate(${i * 6})`), 'line', {
      x1: 0, y1: card ? -266 : major ? -264 : -262,
      x2: 0, y2: card ? -236 : major ? -246 : -254,
      stroke: card ? '#FFE6F4' : major ? main : sub,
      'stroke-width': card ? 2.4 : major ? 1.5 : 0.75,
      opacity: card ? 0.95 : major ? 0.78 : 0.42
    });
  }

  // 四方哥特罗马数字（XII / III / VI / IX）与 8 枚月相暗晶
  const romans = [
    { deg: 0, label: 'XII' }, { deg: 90, label: 'III' },
    { deg: 180, label: 'VI' }, { deg: 270, label: 'IX' }
  ];
  romans.forEach(({ deg, label }) => {
    const tg = group(g, `rotate(${deg}) translate(0 -224)`);
    const txt = add(tg, 'text', {
      'text-anchor': 'middle', 'dominant-baseline': 'central',
      fill: '#FFE8F4', stroke: '#230719', 'stroke-width': 0.8,
      'font-family': 'Georgia, "Times New Roman", serif',
      'font-size': 21, 'font-weight': 700, 'letter-spacing': 1.5,
      opacity: 0.92
    });
    txt.textContent = label;
  });

  // 12 瓣暗玫瑰窗菱格内框
  for (let i = 0; i < 12; i++) {
    const sg = group(g, `rotate(${i * 30})`);
    path(sg, 'M0 -132 Q18 -164 0 -196 Q-18 -164 0 -132Z', {
      fill: i % 2 ? '#1A0724' : '#320B26', 'fill-opacity': 0.28,
      stroke: i % 2 ? sub : main, 'stroke-width': 1.05, opacity: 0.68
    });
    if (i % 3 !== 0) {
      path(sg, 'M-4 -226 L0 -234 L4 -226 L0 -218Z', { fill: sub, opacity: 0.76 });
    }
  }

  // 内层反向旋转齿轮环
  const gear = group(g);
  ring(gear, 130, '#FFD4EA', 1.2, '14 8');
  ring(gear, 92, main, 1.8);
  let gearD = '';
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * tau;
    const a1 = a0 + 0.09;
    const a2 = a0 + 0.19;
    const a3 = a0 + 0.28;
    const p = (r, a) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    gearD += (i === 0 ? `M${p(106, a0)}` : ` L${p(106, a0)}`) +
      ` L${p(126, a1)} L${p(126, a2)} L${p(106, a3)}`;
  }
  path(gear, `${gearD}Z`, {
    fill: '#18061F', 'fill-opacity': 0.42, stroke: sub, 'stroke-width': 1.25, opacity: 0.72
  });

  // 双层哥特雕花指针（逆向跳动后碎裂）
  const hourHand = group(parent, `translate(${focusPos.x} ${focusPos.y})`);
  path(hourHand, 'M0 24 L-7 6 L-4 -88 L-12 -100 L0 -142 L12 -100 L4 -88 L7 6Z', {
    fill: '#1B071C', stroke: '#FFD4EC', 'stroke-width': 1.5
  });
  path(hourHand, 'M0 -132 L4 -102 L0 -94 L-4 -102Z', { fill: main, opacity: 0.9 });

  const minHand = group(parent, `translate(${focusPos.x} ${focusPos.y})`);
  path(minHand, 'M0 32 L-4 12 L-2.4 -168 L-8 -182 L0 -230 L8 -182 L2.4 -168 L4 12Z', {
    fill: '#FFF0F8', stroke: main, 'stroke-width': 1.2
  });
  path(minHand, 'M0 -150 L0 -32', { stroke: '#4A0F30', 'stroke-width': 1.6 });

  return { g, gear, hourHand, minHand };
}

// 四角蔓生的暗红黑玫瑰荆棘
function makeBriars(fx, parent, main, sub) {
  const { group, path } = fx;
  const g = group(parent);
  const vines = [
    { d: 'M-660 -320 C-510 -260 -420 -185 -310 -150 C-240 -128 -185 -148 -148 -118', thorn: [[-480, -242], [-375, -182], [-265, -138], [-192, -138]] },
    { d: 'M660 -300 C510 -248 -40 -220 355 -168 C295 -145 245 -132 195 -108', thorn: [[485, -238], [395, -190], [295, -148], [235, -125]] },
    { d: 'M-660 220 C-520 175 -415 110 -310 88 C-250 75 -200 90 -158 68', thorn: [[-495, 162], [-380, 114], [-275, 86], [-210, 78]] },
    { d: 'M660 210 C520 165 425 118 320 92 C255 78 212 96 168 72', thorn: [[500, 158], [390, 116], [285, 92], [218, 82]] }
  ];
  // Use clean explicit upper-right curve (avoiding any stray control point)
  vines[1].d = 'M660 -300 C535 -252 440 -198 345 -162 C280 -138 228 -142 182 -106';

  const items = vines.map((v, i) => {
    const vg = group(g);
    path(vg, v.d, { stroke: '#0D0312', 'stroke-width': 8.5, 'stroke-linecap': 'round', opacity: 0.92 });
    path(vg, v.d, { stroke: i % 2 ? sub : main, 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.8 });
    v.thorn.forEach(([tx, ty], j) => {
      const ang = (j % 2 ? 42 : -46) + (i % 2 ? 18 : -18);
      path(group(vg, `translate(${tx} ${ty}) rotate(${ang})`), 'M-4 0 L0 -14 L5 0Z', {
        fill: '#14041A', stroke: main, 'stroke-width': 0.9, opacity: 0.9
      });
    });
    return vg;
  });
  return { g, items };
}

// Canvas 2D：黏稠暗靛蓝湿墨泪滴（拉伸贝塞尔半月液滴 + 紫罗兰边缘高光）
function drawViscousInkDrop(ctx, x, y, r, stretch, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  const topY = -r * (1.35 + stretch * 2.4);
  ctx.globalAlpha = Math.min(1, alpha);
  const bodyG = ctx.createLinearGradient(0, topY, 0, r);
  bodyG.addColorStop(0, 'rgba(30, 8, 42, 0.25)');
  bodyG.addColorStop(0.55, '#090312');
  bodyG.addColorStop(1, '#120520');
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(0, topY);
  ctx.bezierCurveTo(r * 0.25, -r * 0.65, r * 1.08, -r * 0.05, r * 0.92, r * 0.42);
  ctx.arc(0, r * 0.28, r * 0.94, 0.14, Math.PI - 0.14, false);
  ctx.bezierCurveTo(-r * 1.08, -r * 0.05, -r * 0.25, -r * 0.65, 0, topY);
  ctx.closePath();
  ctx.fill();

  // 湿墨边缘暗红/紫罗兰反光丝
  ctx.strokeStyle = main;
  ctx.lineWidth = Math.max(0.8, r * 0.18);
  ctx.globalAlpha = alpha * 0.68;
  ctx.stroke();

  // 液面高光月牙点
  ctx.fillStyle = sub;
  ctx.globalAlpha = alpha * 0.82;
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, r * 0.22, r * 0.18, r * 0.36, -0.35, 0, tau);
  ctx.fill();
  ctx.restore();
}

// Canvas 2D：锥形剃刀弯月镰弧裂斩（绝非均宽霓虹直线）
function drawCrescentSlash(ctx, cx, cy, rx, ry, rot, sweepStart, sweepEnd, widthMax, q, main, sub) {
  if (q <= 0 || q >= 1) return;
  const alpha = ramp(0, 0.12, q) * (1 - ramp(0.46, 1, q));
  if (alpha <= 0.01) return;
  const head = lerp(sweepStart, sweepEnd, easeOutCubic(clamp(q * 1.35)));
  const tail = lerp(sweepStart, sweepEnd, clamp((q - 0.18) * 1.25));
  const steps = 28;
  if (head - tail < 0.04) return;

  const buildArcPoly = (scaleW) => {
    const outer = [];
    const inner = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = lerp(tail, head, f);
      const profile = Math.sin(f * Math.PI) ** 0.72 * (0.45 + 0.55 * f);
      const w = widthMax * scaleW * profile * (1 - q * 0.42);
      const ca = Math.cos(a), sa = Math.sin(a);
      outer.push([ca * (rx + w * 0.52), sa * (ry + w * 0.52)]);
      inner.push([ca * (rx - w * 0.48), sa * (ry - w * 0.48)]);
    }
    ctx.beginPath();
    ctx.moveTo(outer[0][0], outer[0][1]);
    for (let i = 1; i <= steps; i++) ctx.lineTo(outer[i][0], outer[i][1]);
    for (let i = steps; i >= 0; i--) ctx.lineTo(inner[i][0], inner[i][1]);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // 暗紫虚空刀痕背底（柔化去漫画描边感）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  buildArcPoly(1.42);
  ctx.fillStyle = `rgba(18, 3, 28, ${alpha * 0.34})`;
  ctx.fill();
  ctx.restore();

  // 暗洋红外焰刃
  buildArcPoly(1.12);
  ctx.globalAlpha = alpha * 0.78;
  ctx.fillStyle = main;
  ctx.fill();

  // 紫罗兰电浆内弧
  buildArcPoly(0.56);
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = sub;
  ctx.fill();

  // 炽白锋芒核心
  buildArcPoly(0.22);
  ctx.globalAlpha = alpha * 0.99;
  ctx.fillStyle = '#FFF5FB';
  ctx.fill();
  ctx.restore();
}

// Canvas 2D：黑玫瑰虚妄奇点坍缩（source-over 黑核 + 内卷紫红光带）
function drawVoidSingularity(ctx, cx, cy, r, t, alpha, main, sub) {
  if (alpha <= 0.01 || r <= 2) return;
  ctx.save();
  ctx.translate(cx, cy);

  // 背光玫紫晕
  const glow = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 2.5);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(0.32, main);
  glow.addColorStop(0.62, sub);
  glow.addColorStop(1, 'rgba(156,123,255,0)');
  ctx.globalAlpha = alpha * 0.72;
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 2.5, r * 2.2, 0, 0, tau); ctx.fill();

  // 6 道向内吞噬的玫瑰暗紫旋臂
  for (let i = 0; i < 6; i++) {
    const aBase = (i / 6) * tau - t * 5.2;
    ctx.beginPath();
    for (let s = 0; s <= 18; s++) {
      const f = s / 18;
      const rad = lerp(r * 2.6, r * 0.65, f);
      const ang = aBase + f * 1.95;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad * 0.86;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = i % 2 ? sub : main;
    ctx.lineWidth = (4.8 - (i % 2) * 1.6) * Math.min(1.4, r / 48);
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * 0.68;
    ctx.stroke();
  }

  // source-over 纯黑虚妄空洞
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const coreG = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.12);
  coreG.addColorStop(0, `rgba(2, 0, 6, ${Math.min(0.99, alpha * 0.99)})`);
  coreG.addColorStop(0.76, `rgba(18, 4, 24, ${alpha * 0.92})`);
  coreG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = coreG;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.12, r * 1.02, 0, 0, tau); ctx.fill();
  ctx.restore();

  // 月牙蚀环
  ctx.globalAlpha = alpha * 0.96;
  ctx.strokeStyle = '#FFEAF5';
  ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92, r * 0.86, 0, 0, tau); ctx.stroke();
  ctx.restore();
}

// Canvas 2D：黑玫瑰花瓣与漆黑落羽
function drawPetalOrFeather(ctx, x, y, sz, rot, isFeather, alpha, main, sub) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  if (isFeather) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha * 0.92;
    ctx.fillStyle = '#0D0417';
    ctx.strokeStyle = sub;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-sz * 1.4, 0);
    ctx.quadraticCurveTo(-sz * 0.2, -sz * 0.56, sz * 1.5, -sz * 0.12);
    ctx.quadraticCurveTo(sz * 0.3, sz * 0.42, -sz * 1.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha * 0.9;
    const pg = ctx.createLinearGradient(-sz, -sz, sz, sz);
    pg.addColorStop(0, main);
    pg.addColorStop(0.55, '#6B1344');
    pg.addColorStop(1, '#1A0314');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(0, -sz);
    ctx.bezierCurveTo(sz * 1.1, -sz * 0.5, sz * 0.95, sz * 0.85, 0, sz * 0.72);
    ctx.bezierCurveTo(-sz * 0.95, sz * 0.85, -sz * 1.1, -sz * 0.5, 0, -sz);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFD1E6';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
  ctx.restore();
}

function drawLilith(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  // 中心微透暗夜背景幕
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-lil-bg-g`, cx: '48%', cy: '44%', r: '78%' });
  for (const [o, c, a] of [[0, '#360E2E', 0.14], [0.52, '#14061E', 0.46], [1, '#040108', 0.82]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  // 弧形斜扫羽毛翼遮罩（由左上向右下展开，曲线边缘自然契合羽形）
  const wingClip = add(defs, 'clipPath', { id: `${prefix}-lil-wing-clip` });
  const clipPoly = add(wingClip, 'path', { d: 'M-700 -420 L-700 420 L-700 420 L-700 -420Z' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-lil-bg-g)` });

  // 第一幕：哥特罗马数字钟盘 + 四角荆棘
  const clockWrap = group(root, `translate(${focusPos.x} ${focusPos.y})`);
  const clock = makeGothicClock(fx, clockWrap, defs, prefix, main, sub);
  const briars = makeBriars(fx, root, main, sub);

  // 第二幕：弧形遮罩揭开 153-ink.png 湿墨羽翼（略微上移，给底部字幕留出净空）
  const wingWrap = group(root);
  wingWrap.setAttribute('clip-path', `url(#${prefix}-lil-wing-clip)`);
  const wingMover = group(wingWrap);
  const wingImg = add(wingMover, 'image', {
    href: inkTex, x: -570, y: -348, width: 1140, height: 641,
    preserveAspectRatio: 'xMidYMid meet'
  });
  wingImg.onerror = () => opts.onTextureError?.();

  // 坍缩耀斑与双帧暗红闪
  const hitHalo = halo(root, 260, 260, 0);
  const hitStar = glint(root, focusPos.x, focusPos.y, 210, '#FFEBF6');
  const darkFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#260318', opacity: 0 });
  const pinkFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFD8EC', opacity: 0 });

  // 确定性种子数据：黏稠泪滴墨水 + 黑羽玫瑰瓣
  const rand = randomSource((opts.seed ?? 153) + 911);
  const drops = Array.from({ length: 24 }, () => ({
    x: -280 + rand() * 580,
    y: -140 + rand() * 210,
    r: 4.5 + rand() * 7.5,
    vy: 140 + rand() * 220,
    delay: 0.24 + rand() * 0.42
  }));
  const petals = Array.from({ length: 42 }, (_, i) => ({
    ang: rand() * tau,
    dist: 120 + rand() * 440,
    sz: 6 + rand() * 11,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 9,
    isFeather: i % 3 === 0,
    delay: rand() * 0.06
  }));

  // 3 道错拍剃刀弯月镰弧参数
  const slashes = [
    { start: 0.505, dur: 0.14, rx: 320, ry: 122, rot: -24 * Math.PI / 180, a0: 2.35, a1: 4.18, w: 34 },
    { start: 0.535, dur: 0.14, rx: 365, ry: 112, rot: 20 * Math.PI / 180, a0: -0.92, a1: 1.05, w: 38 },
    { start: 0.568, dur: 0.16, rx: 410, ry: 148, rot: -8 * Math.PI / 180, a0: 0.25, a1: 2.85, w: 46 }
  ];

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.87, 1);
    bg.setAttribute('opacity', env);

    // 逆卷钟盘与齿轮（第三幕后裂解退暗）
    const cOp = env * (1 - ramp(0.76, 0.94, t) * 0.72);
    const clkScale = lerp(0.84, 1.06, ramp(0, 0.52, t)) * (1 - 0.16 * ramp(collapseStart, collapseEnd, t));
    put(clockWrap, `translate(${focusPos.x} ${focusPos.y}) rotate(${-t * 58}) scale(${clkScale})`, cOp * 0.86);
    put(clock.gear, `rotate(${t * 105})`);

    // 指针逆跳并在 0.56 崩裂飞偏
    const handFade = pulse(t, 0.03, 0.14, 0.56, 0.68);
    const breakOff = ramp(0.56, 0.68, t);
    put(clock.hourHand, `translate(${focusPos.x - breakOff * 36} ${focusPos.y - breakOff * 22}) rotate(${lerp(90, -250, ramp(0.03, 0.56, t) ** 1.2) - breakOff * 42})`, handFade * 0.95);
    put(clock.minHand, `translate(${focusPos.x + breakOff * 48} ${focusPos.y + breakOff * 18}) rotate(${lerp(180, -720, ramp(0.03, 0.56, t) ** 1.35) + breakOff * 54})`, handFade * 0.95);

    // 四角荆棘攀爬
    const bOp = pulse(t, 0.06, 0.24, 0.78, 0.94);
    briars.items.forEach((el, i) => {
      const k = ramp(0.05 + i * 0.03, 0.24 + i * 0.03, t);
      put(el, `scale(${lerp(1.12, 1.0, k)})`, bOp * k * 0.92);
    });

    // 湿墨羽翼弧形斜扫展开（0.18–0.52）
    const reveal = easeOutCubic(clamp((t - 0.16) / 0.34));
    const wOut = 1 - ramp(0.76, 0.95, t);
    const leadX = lerp(-680, 960, reveal);
    clipPoly.setAttribute('d', `M-700 -420 L${(leadX + 180).toFixed(1)} -420 Q${(leadX + 60).toFixed(1)} -40 ${(leadX - 180).toFixed(1)} 420 L-700 420Z`);
    const hoverY = Math.sin(t * 4.4) * 7 - 12 * ramp(0.56, 0.78, t);
    const breathe = 1 + 0.04 * pulse(t, 0.52, 0.60, 0.66, 0.78);
    put(wingMover, `translate(0 ${hoverY}) scale(${breathe})`, wOut * 0.98);

    // 第三幕：Canvas 2D 弯月镰弧裂斩 + 黑玫瑰奇点坍缩
    slashes.forEach((sl) => {
      const q = (t - sl.start) / sl.dur;
      drawCrescentSlash(front, focusPos.x, focusPos.y, sl.rx, sl.ry, sl.rot, sl.a0, sl.a1, sl.w, q, main, sub);
    });

    const singIn = ramp(0.47, 0.58, t);
    const singOut = 1 - ramp(0.66, 0.84, t);
    const singR = lerp(136, 38, ramp(0.47, 0.62, t) ** 1.35) + 46 * ramp(0.62, 0.74, t);
    drawVoidSingularity(front, focusPos.x, focusPos.y, singR, t, singIn * singOut, main, sub);

    // Canvas 2D 衰减涟漪冲击环（绝不使用缩放 SVG 圆）
    for (let k = 0; k < 2; k++) {
      const rq = (t - (collapseStart + k * 0.04)) / 0.28;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.35 * 0.88;
        front.strokeStyle = k === 0 ? '#FFE8F4' : sub;
        front.lineWidth = Math.max(0.8, (1 - rq) * (k === 0 ? 5.2 : 3.2));
        front.beginPath();
        front.ellipse(focusPos.x, focusPos.y, lerp(34, 480 + k * 65, easeOutCubic(rq)), lerp(28, 340 + k * 42, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    // 坍缩中心耀斑与双帧暗红反差闪
    const stOp = pulse(t, collapseStart - 0.01, collapseStart + 0.02, collapseStart + 0.08, collapseStart + 0.22);
    hitHalo.setAttribute('opacity', stOp * 0.85);
    put(hitHalo, `translate(${focusPos.x} ${focusPos.y}) scale(${lerp(0.5, 1.35, stOp)})`);
    put(hitStar, `translate(${focusPos.x} ${focusPos.y}) scale(${lerp(0.18, 1.55, stOp)}) rotate(${t * 32})`, stOp);
    darkFlash.setAttribute('opacity', (t >= collapseStart - 0.012 && t < collapseStart) ? 0.44 : 0);
    pinkFlash.setAttribute('opacity', (t >= collapseStart && t < collapseStart + 0.014) ? 0.34 : 0);

    // 黏稠泪滴墨水：第四幕短暂滞空再缓慢坠落
    drops.forEach((d) => {
      const q = (t - d.delay) / 0.46;
      if (q > 0 && q < 1) {
        const freeze = pulse(t, 0.72, 0.78, 0.84, 0.90) * 0.65;
        const py = d.y + d.vy * q * (q * 0.88) * (1 - freeze * 0.25);
        const stretch = 0.25 + q * 1.15;
        drawViscousInkDrop(front, d.x, py, d.r, stretch, (1 - q) * 0.92, main, sub);
      }
    });

    // 爆发后的黑羽与暗红玫瑰花瓣
    if (t >= collapseStart && t < 0.96) {
      petals.forEach((pt) => {
        const q = (t - collapseStart - pt.delay) / 0.36;
        if (q <= 0 || q >= 1) return;
        const rad = easeOutCubic(q) * pt.dist;
        const px = focusPos.x + Math.cos(pt.ang) * rad * 1.15;
        const py = focusPos.y + Math.sin(pt.ang) * rad * 0.82 + q * q * 64;
        drawPetalOrFeather(front, px, py, pt.sz, pt.rot0 + pt.spin * q, pt.isFeather, (1 - q) ** 1.1, main, sub);
      });
    }

    // 细腻浮光粒子与紫玫逆卷星屑
    for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
      const p = pool[i];
      if (t >= riftStart && t < collapseStart + 0.05) {
        // 坍缩前向中心吸聚
        const q = ramp(riftStart, collapseStart, t);
        const rad = lerp(260 + p.u * 300, 18, q ** 1.2);
        const ang = p.a - t * 3.8;
        const x = focusPos.x + Math.cos(ang) * rad * 1.2;
        const y = focusPos.y + Math.sin(ang) * rad * 0.82;
        spark(x, y, Math.cos(ang) * 26, Math.sin(ang) * 18, 1.2 + p.w * 2.1, q * 0.78, i % 2 === 0);
      } else if (t >= collapseStart && t < 0.92) {
        const q = (t - collapseStart) / 0.35;
        const r = (36 + p.u * 520) * q ** 0.72;
        spark(focusPos.x + p.c * r * 1.2, focusPos.y + p.s * r * 0.84, -p.c * 24, -p.s * 18, 1.1 + p.w * 2.1, (1 - q) * 0.8, i % 3 === 0);
      } else {
        const y = 260 - ((t * 78 + p.u * 540) % 540);
        const x = (p.v - 0.5) * 1160 + Math.sin(t * 2.2 + p.a) * 26;
        light(back, x, y, 3.5 + p.w * 7.5, 3.5 + p.w * 7.5, env * 0.28, i % 3 === 0);
      }
    }
  });
  return pass;
}
