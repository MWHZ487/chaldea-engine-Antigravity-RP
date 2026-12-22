import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 156 · 贞德〔Alter〕 · 咆哮吧，吾之愤怒（La Grondement Du Haine）
// 6.6s 炼狱战旗四幕重制（配新绘 156-flag.png，彻底移除平面红幕、白杆与线条桩）：
// 1. 0.00–0.22 锻铁百合枪旗精准贯地：以实测布筒倾角 atan2(60, 380) = 8.97° 像素级穿插 156-flag.png 左侧卷筒，轰砸入焦裂地面（y=164）。
// 2. 0.20–0.50 六柄 3D 倒角锻铁黑曜刑桩：双面受光钢棱 + 熔金血槽 + 棱面枪尖自四方斜刺钉死处刑核心，逐次激起冲击尘环与熔岩地裂。
// 3. 0.50–0.82 黑红龙焰涡流冲天爆发：Canvas 2D 分层绘制 source-over 焦黑烟云翻卷与 14 条炽金猩红湍流火带（完全围绕前景残旗燃烧，不遮死旗面！）。
// 4. 0.82–1.00 余烬独燃：烈焰退去，焦裂赤纹与飘散火星映照屹立的残破战旗。
const flagTex = new URL('../media/156-flag.png', import.meta.url).href;
const defaults = { id: 'jalter_grondement_du_haine', mainColor: '#FF2A3B', subColor: '#FFD166', durationMs: 6600 };

const tau = Math.PI * 2;
const groundY = 162;
const targetPos = { x: 84, y: 136 };
const fireStart = 0.50;
const fireEnd = 0.82;

// 156-flag.png (1200×675) 实测左卷筒轴线：(192,178) → (252,558)，倾角 atan2(60,380)=8.97°
const flagW = 760;
const flagH = flagW * 675 / 1200; // 427.5
const flagX = -360;
const flagY = -270;
const flagS = flagW / 1200;
const sleeveMidX = flagX + 222 * flagS; // -219.4
const sleeveMidY = flagY + 368 * flagS; // -36.95
const sleeveTiltDeg = -8.97; // SVG rotate(-8.97) maps +Y axis onto (+sin 8.97, +cos 8.97)

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 6 柄斜刺锻铁处刑长桩规格
const stakeSpecs = [
  { tx: 22,  ty: 146, ang: 142, sc: 0.92, start: 0.21 },
  { tx: 148, ty: 142, ang: -140, sc: 0.94, start: 0.255 },
  { tx: -36, ty: 152, ang: 126, sc: 0.86, start: 0.30 },
  { tx: 212, ty: 150, ang: -124, sc: 0.88, start: 0.345 },
  { tx: 64,  ty: 138, ang: 162, sc: 1.04, start: 0.39 },
  { tx: 112, ty: 134, ang: -158, sc: 1.06, start: 0.435 }
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawJalter);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.12 && t < 0.19) {
    amp = 7.5 * (1 - (t - 0.12) / 0.07) ** 1.4;
  }
  for (const st of stakeSpecs) {
    const hitT = st.start + 0.068;
    if (t >= hitT && t < hitT + 0.05) {
      const a = 4.4 * (1 - (t - hitT) / 0.05) ** 1.4;
      if (a > amp) amp = a;
    }
  }
  if (t >= fireStart && t < fireStart + 0.24) {
    const a = 16.0 * (1 - (t - fireStart) / 0.24) ** 1.45;
    if (a > amp) amp = a;
  } else if (t >= fireStart + 0.04 && t < fireEnd) {
    const a = 4.0 * pulse(t, fireStart + 0.04, fireStart + 0.10, fireEnd - 0.06, fireEnd);
    if (a > amp) amp = a;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 262) * 0.62 + Math.sin(t * 401 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 224 + 0.8) * 0.58 + Math.sin(t * 349 + 2.4) * 0.42) * amp
  };
}

// 精雕加长版锻铁哥特百合战矛杆（与 156-flag.png 卷筒轴线像素级重合，长杆直贯苍穹并深插焦土！）
function makeGothicPole(fx, parent, ironGrad, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent, `translate(${sleeveMidX} ${sleeveMidY}) rotate(${sleeveTiltDeg})`);

  // 主长铁杆身：向上延伸至 y=-202（支撑高耸百合战矛），向下大幅加长至 y=+396（深插焦土地面！）
  add(g, 'rect', { x: -5.5, y: -202, width: 11, height: 598, fill: ironGrad, stroke: '#10080C', 'stroke-width': 1 });
  // 两侧高光暗棱
  add(g, 'line', { x1: -2.2, y1: -200, x2: -2.2, y2: 394, stroke: '#DCE4F0', 'stroke-width': 1.3, opacity: 0.65 });
  add(g, 'line', { x1: 3.4, y1: -200, x2: 3.4, y2: 394, stroke: '#23080D', 'stroke-width': 1.4, opacity: 0.8 });

  // 卷筒上下及长杆下段锻铁紧固箍环（增强超长战矛的厚重金属质感）
  for (const cy of [-121, 121, 178, 256, 330]) {
    const isSleeve = Math.abs(cy) === 121;
    add(g, 'rect', { x: isSleeve ? -10.5 : -9, y: cy - (isSleeve ? 6 : 4.5), width: isSleeve ? 21 : 18, height: isSleeve ? 12 : 9, rx: 2, fill: ironGrad, stroke: '#12070A', 'stroke-width': 1 });
    add(g, 'line', { x1: isSleeve ? -9 : -7.5, y1: cy - 1.5, x2: isSleeve ? 9 : 7.5, y2: cy - 1.5, stroke: '#FFE0B0', 'stroke-width': 1, opacity: 0.48 });
    if (isSleeve) {
      add(g, 'circle', { cx: -5, cy, r: 1.4, fill: '#F0D8B8' });
      add(g, 'circle', { cx: 5, cy, r: 1.4, fill: '#F0D8B8' });
    }
  }
  // 矛颈下方垂落的一缕焦边暗红绶带
  path(g, 'M-6 -140 Q-28 -118 -34 -74 Q-20 -88 -12 -118Z', { fill: '#6E0E1D', stroke: '#FF4B5E', 'stroke-width': 0.9, opacity: 0.92 });
  path(g, 'M6 -142 Q26 -116 32 -84 Q18 -96 10 -124Z', { fill: '#4A0813', stroke: '#FF4B5E', 'stroke-width': 0.8, opacity: 0.88 });

  // 矛顶高耸哥特鸢尾花（Fleur-de-lis）三叉战矛刃
  const head = group(g, 'translate(0 -198)');
  // 下托十字横翼
  path(head, 'M-28 -8 Q-14 -20 0 -10 Q14 -20 28 -8 Q14 5 0 0 Q-14 5 -28 -8Z', {
    fill: ironGrad, stroke: '#0E060A', 'stroke-width': 1.2
  });
  // 左右外卷利刃
  path(head, 'M-5 -8 Q-28 -30 -30 -64 Q-14 -42 -6 -18Z', { fill: '#1B1D26', stroke: '#B8C0CE', 'stroke-width': 1.1 });
  path(head, 'M5 -8 Q28 -30 30 -64 Q14 -42 6 -18Z', { fill: '#4A4F5E', stroke: '#E0E6F2', 'stroke-width': 1.1 });
  // 中央双面受光修长戟尖
  path(head, 'M0 -116 L-11 -22 L0 -8Z', { fill: '#C8D0DE', stroke: '#10080C', 'stroke-width': 1 });
  path(head, 'M0 -116 L11 -22 L0 -8Z', { fill: '#313644', stroke: '#10080C', 'stroke-width': 1 });
  path(head, 'M0 -112 L0 -12', { stroke: '#FFF0DC', 'stroke-width': 1.3, opacity: 0.88 });
  // 中心猩红嵌石
  path(head, 'M0 -25 L5 -16 L0 -7 L-5 -16Z', { fill: main, stroke: sub, 'stroke-width': 0.9 });

  // 底部强化刺地铁锥（深埋焦土）
  path(g, 'M-6.5 394 L0 426 L6.5 394Z', { fill: '#2B2E3A', stroke: '#9BA3B4', 'stroke-width': 1 });

  return g;
}

// 3D 倒角锻铁黑曜刑桩（双棱受光 + 熔红血槽 + 锐利棱面枪尖）
function makeImpalingStake(fx, parent, scale, main, sub) {
  const { group, path } = fx;
  const g = group(parent);
  // 局部坐标：枪尖在 (0, 0)，桩尾在 (0, -340)
  // 暗面右半
  path(g, 'M0 0 L13 -48 L8 -340 L0 -340Z', { fill: '#12080D', stroke: '#090306', 'stroke-width': 0.8 });
  // 亮面左半
  path(g, 'M0 0 L-13 -48 L-8 -340 L0 -340Z', { fill: '#3B3F4E', stroke: '#94A0B4', 'stroke-width': 0.9 });
  // 枪尖倒角高光棱
  path(g, 'M0 -4 L-6 -46 L0 -36Z', { fill: '#DDE4F2', opacity: 0.82 });
  // 中央熔岩猩红血槽
  path(g, 'M0 -18 L-2.2 -54 L-1.8 -310 L1.8 -310 L2.2 -54Z', { fill: main, opacity: 0.78 });
  path(g, 'M0 -24 L0 -260', { stroke: sub, 'stroke-width': 1.0, opacity: 0.65 });
  // 护环铁箍
  for (const ry of [-56, -138, -226]) {
    path(g, `M-10 ${ry} L10 ${ry} L9 ${ry + 9} L-9 ${ry + 9}Z`, { fill: '#24222E', stroke: '#8E95A8', 'stroke-width': 0.8 });
  }
  put(g, `scale(${scale})`);
  return g;
}

// 10 道焦土熔岩地裂
function makeMagmaCracks(fx, parent, main, sub) {
  const { group, path } = fx;
  const g = group(parent, `translate(${targetPos.x} ${groundY})`);
  const rand = randomSource(1564);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * tau + (rand() - 0.5) * 0.24;
    const len = 140 + rand() * 340;
    let d = 'M0 0';
    for (let s = 1; s <= 5; s++) {
      const f = s / 5;
      const jit = (rand() - 0.5) * 28 * (1 - f * 0.28);
      const px = Math.cos(ang) * len * f - Math.sin(ang) * jit;
      const py = (Math.sin(ang) * len * f + Math.cos(ang) * jit) * 0.19;
      d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    path(g, d, { stroke: '#4A040B', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.7 });
    path(g, d, { stroke: main, 'stroke-width': 4.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.92 });
    path(g, d, { stroke: sub, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.98 });
  }
  return g;
}

// Canvas 2D：黑红龙焰涡流（source-over 焦黑烟云 + lighter 14 道狂暴螺旋猩红炽金火带）
function drawDragonInferno(ctx, cx, baseY, t, power, main, sub) {
  if (power <= 0.01) return;
  const height = 515 * (0.42 + 0.58 * power);
  const spread = 135 + 165 * power;

  ctx.save();
  ctx.translate(cx, baseY);

  // 1. source-over 翻卷焦黑龙烟（包裹火焰外缘，制造厚重黑炎质感！）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (let s = 0; s < 16; s++) {
    const f = ((s * 0.13 + t * 1.45) % 1);
    const side = s % 2 ? 1 : -1;
    const sway = Math.sin(f * 7.5 + t * 12 + s * 1.7) * (24 + f * 52);
    const px = side * (spread * (0.42 + f * 0.62)) + sway;
    const py = -f * height * 1.05;
    const r = (42 + f * 66) * power;
    const sg = ctx.createRadialGradient(px, py, r * 0.1, px, py, r);
    sg.addColorStop(0, `rgba(18, 4, 8, ${Math.sin(f * Math.PI) * power * 0.72})`);
    sg.addColorStop(0.6, `rgba(38, 6, 12, ${Math.sin(f * Math.PI) * power * 0.44})`);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(px, py, r * 1.25, r * 0.92, 0, 0, tau); ctx.fill();
  }
  ctx.restore();

  // 2. 宽幅地狱熔炉背晕
  const bgG = ctx.createRadialGradient(0, -height * 0.34, 18, 0, -height * 0.32, spread * 1.85);
  bgG.addColorStop(0, '#FFF2B2');
  bgG.addColorStop(0.22, sub);
  bgG.addColorStop(0.48, main);
  bgG.addColorStop(0.76, 'rgba(130, 6, 22, 0.34)');
  bgG.addColorStop(1, 'rgba(255,42,59,0)');
  ctx.globalAlpha = power * 0.74;
  ctx.fillStyle = bgG;
  ctx.beginPath(); ctx.ellipse(0, -height * 0.36, spread * 1.8, height * 0.72, 0, 0, tau); ctx.fill();

  // 3. 14 道高速螺旋上升的猩红/橙金/炽白火舌丝带
  for (let b = 0; b < 14; b++) {
    const u = (b / 13) * 2 - 1; // -1..1
    const phase = t * (28 + (b % 3) * 7) + b * 1.35;
    const ribbonLen = height * (0.68 + 0.32 * Math.sin(b * 2.1 + 1.2) ** 2);
    const widthBase = (b % 4 === 0 ? 34 : b % 2 ? 18 : 26) * power;
    ctx.beginPath();
    const steps = 16;
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const y = -f * ribbonLen;
      const twist = Math.sin(f * 6.5 - phase) * (24 + f * 58) * power;
      const pinch = Math.sin(f * Math.PI * 0.85) * 0.65 + 0.45 * (1 - f * 0.55);
      const x = u * spread * 0.62 * pinch + twist;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 6 || b === 7 ? '#FFF7D6' : b % 3 === 0 ? sub : main;
    ctx.lineWidth = widthBase;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 6 || b === 7 ? 0.92 : 0.62);
    ctx.stroke();
  }

  // 4. 炙热白金地基炉芯
  const coreG = ctx.createRadialGradient(0, -18, 6, 0, -48, spread * 0.76);
  coreG.addColorStop(0, '#FFFFFF');
  coreG.addColorStop(0.32, '#FFF1AA');
  coreG.addColorStop(0.68, main);
  coreG.addColorStop(1, 'rgba(255,42,59,0)');
  ctx.globalAlpha = power * 0.96;
  ctx.fillStyle = coreG;
  ctx.beginPath(); ctx.ellipse(0, -32, spread * 0.78, 128 * power, 0, 0, tau); ctx.fill();

  ctx.restore();
}

function drawJalter(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-jal-bg-g`, cx: '48%', cy: '60%', r: '78%' });
  for (const [o, c, a] of [[0, '#5E1118', 0.14], [0.55, '#20050A', 0.46], [1, '#070104', 0.84]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const ironGrad = add(defs, 'linearGradient', { id: `${prefix}-jal-iron-g`, x1: '0', y1: '0', x2: '1', y2: '0' });
  for (const [o, c] of [[0, '#1C1E26'], [0.3, '#8D95A6'], [0.52, '#DCE2EC'], [0.76, '#3B3F4D'], [1, '#121016']]) {
    add(ironGrad, 'stop', { offset: o, 'stop-color': c });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-jal-bg-g)` });

  // 焦土熔岩地裂（处刑落点）
  const cracks = makeMagmaCracks(fx, root, main, sub);

  // 6 柄斜刺锻铁处刑长桩（后排在旗布后，制造立体景深）
  const stakesBack = group(root);
  const stakesFront = group(root);
  const stakeNodes = stakeSpecs.map((s, idx) => ({
    s,
    el: makeImpalingStake(fx, idx < 3 ? stakesBack : stakesFront, s.sc, main, sub)
  }));

  // ★ 前景核心：精准穿杆的 156-flag.png 残破炭黑战旗
  const bannerWrap = group(root);
  // 旗杆主杆放在旗面下方，上方矛头和下方箍环清晰衔接
  makeGothicPole(fx, bannerWrap, `url(#${prefix}-jal-iron-g)`, main, sub);
  const flagImg = add(bannerWrap, 'image', {
    href: flagTex, x: flagX, y: flagY, width: flagW, height: flagH,
    preserveAspectRatio: 'xMidYMid meet'
  });
  flagImg.onerror = () => opts.onTextureError?.();

  // 龙焰中心耀斑与双帧赤炎反差闪
  const burstHalo = halo(root, 320, 220, 0);
  const burstStar = glint(root, targetPos.x, targetPos.y - 26, 220, '#FFF2C0');
  const darkFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#220004', opacity: 0 });
  const fireFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FF7048', opacity: 0 });

  // 旗布焦边逸出火星池
  const rand = randomSource((opts.seed ?? 156) + 733);
  const tearEmbers = Array.from({ length: 34 }, () => ({
    x0: -60 + rand() * 340,
    y0: -190 + rand() * 210,
    vx: 110 + rand() * 190,
    vy: -60 - rand() * 160,
    phase: rand()
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 第一幕：加长战旗高耸猎猎展空，长杆深插进焦裂地面（y=220..248，绝不悬浮半空！）
    const slam = easeOutCubic(clamp((t - 0.03) / 0.105));
    const bX = -112;
    const bY = lerp(-340, -68, slam);
    const flutter = Math.sin(t * 14.5) * 1.05 + Math.sin(t * 27) * 0.4;
    put(bannerWrap, `translate(${bX} ${bY}) rotate(${flutter * 0.3})`, pulse(t, 0.02, 0.10, 0.88, 1));

    // 旗杆砸地尘环与焦裂爆闪（精确落在长杆插地处 x≈-274, y≈226）
    const landQ = (t - 0.125) / 0.24;
    if (landQ > 0 && landQ < 1) {
      front.save();
      const poleGroundX = bX + sleeveMidX + 41 * 0.95;
      const poleGroundY = 216;
      front.globalAlpha = (1 - landQ) * 0.88;
      front.strokeStyle = sub;
      front.lineWidth = Math.max(0.8, (1 - landQ) * 4.8);
      front.beginPath();
      front.ellipse(poleGroundX, poleGroundY, lerp(20, 175, easeOutCubic(landQ)), lerp(6, 32, easeOutCubic(landQ)), 0, 0, tau);
      front.stroke();
      front.globalAlpha = (1 - landQ) * 0.52;
      front.strokeStyle = main;
      front.lineWidth = Math.max(0.8, (1 - landQ) * 3.0);
      front.beginPath();
      front.ellipse(poleGroundX, poleGroundY, lerp(12, 118, easeOutCubic(landQ)), lerp(4, 20, easeOutCubic(landQ)), 0, 0, tau);
      front.stroke();
      front.restore();
    }

    // 第二幕：6 柄 3D 锻铁刑桩依次斜刺贯入地面
    const crackOp = ramp(0.26, 0.56, t) * (1 - ramp(0.84, 0.99, t));
    cracks.setAttribute('opacity', crackOp * 0.95);
    stakeNodes.forEach(({ s, el }) => {
      const q = ramp(s.start, s.start + 0.072, t);
      const fade = 1 - ramp(0.82, 0.95, t);
      if (t >= s.start && t <= 0.95) {
        const rad = (s.ang - 90) * Math.PI / 180;
        const sx0 = s.tx - Math.cos(rad) * 480;
        const sy0 = s.ty - Math.sin(rad) * 480;
        put(el, `translate(${lerp(sx0, s.tx, easeOutCubic(q))} ${lerp(sy0, s.ty, easeOutCubic(q))}) rotate(${s.ang}) scale(${s.sc})`, fade);

        const rq = (t - s.start - 0.068) / 0.20;
        if (rq > 0 && rq < 1) {
          front.save();
          front.globalAlpha = (1 - rq) * 0.82;
          front.strokeStyle = main;
          front.lineWidth = Math.max(0.8, (1 - rq) * 4.0);
          front.beginPath();
          front.ellipse(s.tx, groundY - 4, lerp(14, 118, easeOutCubic(rq)), lerp(4, 22, easeOutCubic(rq)), 0, 0, tau);
          front.stroke();
          front.restore();
        }
      } else {
        el.setAttribute('opacity', 0);
      }
    });

    // 第三幕：黑红龙焰涡流在后景（围绕残旗）狂暴喷涌
    const fOp = pulse(t, fireStart, fireStart + 0.06, fireEnd - 0.14, fireEnd + 0.06);
    drawDragonInferno(back, targetPos.x, groundY + 4, t, fOp, main, sub);
    // 前景少量舔舐火星光晕强化环绕层次
    if (fOp > 0.05) {
      drawDragonInferno(front, targetPos.x + 28, groundY + 2, t + 0.04, fOp * 0.34, main, sub);
    }

    // 地面冲击波环（柔化避免像准星靶环）
    for (let k = 0; k < 2; k++) {
      const rq = (t - (fireStart + k * 0.055)) / 0.30;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.45 * 0.52;
        front.strokeStyle = k === 0 ? '#FFF0B8' : main;
        front.lineWidth = Math.max(0.8, (1 - rq) * 4.2);
        front.beginPath();
        front.ellipse(targetPos.x, groundY, lerp(36, 440 + k * 65, easeOutCubic(rq)), lerp(10, 72 + k * 12, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    burstHalo.setAttribute('opacity', fOp * 0.72);
    put(burstHalo, `translate(${targetPos.x} ${targetPos.y - 36})`);
    put(burstStar, `translate(${targetPos.x} ${targetPos.y - 26}) scale(${lerp(0.2, 1.45, fOp)})`, fOp * 0.92);
    darkFlash.setAttribute('opacity', (t >= fireStart - 0.015 && t < fireStart) ? 0.52 : 0);
    fireFlash.setAttribute('opacity', (t >= fireStart && t < fireStart + 0.024) ? 0.44 : 0);

    // 旗布焦边持续逸出的活体火星
    tearEmbers.forEach((em) => {
      const q = (t * 2.1 + em.phase) % 1;
      const px = bX + em.x0 + em.vx * q * (t >= fireStart ? 1.55 : 1);
      const py = bY + em.y0 + em.vy * q * (t >= fireStart ? 1.45 : 1) + Math.sin(q * 9 + em.phase * 10) * 12;
      spark(px, py, -16, 8, 1.1 + q * 1.4, (1 - q) * env * 0.82, q < 0.45);
    });

    // 全场逆卷火星与焦焰尘光
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const spd = t >= fireStart ? 360 : 145;
      const y = 260 - ((t * spd + p.u * 640) % 660);
      const x = (p.v - 0.5) * (t >= fireStart ? 1060 : 820) + Math.sin(t * 7 + p.a) * 38;
      if (i % 3 === 0) {
        spark(x, y, 0, 24 + p.w * 28, 1.3 + p.z * 2.4, env * (t >= fireStart ? 0.88 : 0.42), i % 2 === 0);
      } else {
        light(back, x, y, 7 + p.w * 14, 10 + p.w * 18, env * (t >= fireStart ? 0.36 : 0.18), i % 4 === 0);
      }
    }
  });
  return pass;
}
