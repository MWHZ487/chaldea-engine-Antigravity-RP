import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 日本武尊 · 天丛云剑·八岐怒涛（Ame-no-Murakumo）
// 6.8s 五拍编排：浮世绘狂涛卷涌，八道水龙随古神剑拔鞘升腾，挥斩破海裂云的苍白水龙剑压
// 1. 0.00–0.22 墨蓝风暴聚涌：浮世绘卷浪从左右翻起，古老水纹阵印展开
// 2. 0.22–0.48 古神剑拔鞘＆八岐水龙升腾：天丛云剑破浪升空，八道蜿蜒水龙光带盘绕奔涌
// 3. 0.48–0.55 静默凝势：狂涛悬停微颤，剑锋偏转锁死斩角，十字衍射寒光骤亮
// 4. 0.55–0.82 裂海破云斩：巨型苍白水龙剑压横贯天幕，劈开乌云显露苍天，八龙随斩势炸裂
// 5. 0.82–1.00 沧海余波：云缝留下一道银青细痕，水雾与青蓝余辉缓散
const defaults = {
  id: 'yamato_takeru_kusanagi',
  mainColor: '#28A8FF',
  subColor: '#E6F8FF',
  durationMs: 6800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawKusanagi);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  let biasY = 1;
  if (t >= 0.48 && t < 0.55) {
    amp = 2.6 * ramp(0.48, 0.55, t);
  } else if (t >= 0.55 && t < 0.74) {
    amp = 16.5 * (1 - (t - 0.55) / 0.19) ** 1.35;
    biasX = 1.45;
    biasY = 0.9;
  } else if (t >= 0.74 && t < 0.85) {
    amp = 3.2 * (1 - ramp(0.74, 0.85, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 260) * 0.55 + Math.cos(t * 412 + 0.4) * 0.45) * amp * biasX,
    sy: (Math.cos(t * 305 + 1.1) * 0.6 + Math.sin(t * 440 + 2.1) * 0.4) * amp * biasY
  };
}

// 浮世绘卷浪轮廓（底部宽阔，顶部卷曲成尖钩浪冠）
function ukiyoWavePath(side, baseW, height, curl) {
  const s = side;
  return [
    `M${(-s * baseW * 0.55).toFixed(1)} 160`,
    `L${(s * baseW * 0.55).toFixed(1)} 160`,
    `C${(s * baseW * 0.48).toFixed(1)} ${(160 - height * 0.55).toFixed(1)}, ${(s * baseW * 0.15).toFixed(1)} ${(160 - height * 0.98).toFixed(1)}, ${(s * curl).toFixed(1)} ${(160 - height).toFixed(1)}`,
    `C${(-s * curl * 0.5).toFixed(1)} ${(160 - height * 1.05).toFixed(1)}, ${(-s * curl * 1.15).toFixed(1)} ${(160 - height * 0.68).toFixed(1)}, ${(-s * curl * 0.62).toFixed(1)} ${(160 - height * 0.46).toFixed(1)}`,
    `C${(-s * curl * 0.25).toFixed(1)} ${(160 - height * 0.34).toFixed(1)}, ${(-s * curl * 0.35).toFixed(1)} ${(160 - height * 0.62).toFixed(1)}, ${(-s * curl * 0.08).toFixed(1)} ${(160 - height * 0.62).toFixed(1)}`,
    `C${(-s * baseW * 0.18).toFixed(1)} ${(160 - height * 0.55).toFixed(1)}, ${(-s * baseW * 0.35).toFixed(1)} ${(160 - height * 0.18).toFixed(1)}, ${(-s * baseW * 0.55).toFixed(1)} 160Z`
  ].join(' ');
}

// 蜿蜒水龙光带路径
function dragonRibbonPath(side, index, spread) {
  const s = side;
  const xStart = s * (16 + index * 10);
  const yStart = 210;
  const c1x = s * (90 + index * 58 + spread * 40);
  const c1y = 65 - index * 24;
  const c2x = s * (32 + index * 22 - spread * 35);
  const c2y = -115 - index * 16;
  const endX = s * (175 + index * 92 + spread * 85);
  const endY = -230 - (index % 2) * 58;
  return `M${xStart.toFixed(1)} ${yStart.toFixed(1)} C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}

// 龙头剪切剪影（简洁有力的神兽侧影）
function dragonHeadPath(scale) {
  return `M${-24 * scale} 0 L${-6 * scale} ${-16 * scale} L${24 * scale} ${-24 * scale} L${14 * scale} ${-8 * scale} L${36 * scale} ${-2 * scale} L${12 * scale} ${10 * scale} L${-12 * scale} ${12 * scale} L${-4 * scale} ${4 * scale}Z`;
}

function drawKusanagi(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 暴风雨海天背景渐变
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '44%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0C3B66', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#061B33', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020912', 'stop-opacity': 0.98 });

  // 劈开乌云的苍白天隙光渐变
  const skySplitGrad = add(defs, 'linearGradient', { id: `${prefix}-skysplit`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(skySplitGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(skySplitGrad, 'stop', { offset: '22%', 'stop-color': '#78D4FF', 'stop-opacity': 0.65 });
  add(skySplitGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.98 });
  add(skySplitGrad, 'stop', { offset: '78%', 'stop-color': '#78D4FF', 'stop-opacity': 0.65 });
  add(skySplitGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 浮世绘靛蓝浪身渐变
  const waveGrad = add(defs, 'linearGradient', { id: `${prefix}-wave`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(waveGrad, 'stop', { offset: '0%', 'stop-color': '#5CC4FF', 'stop-opacity': 0.95 });
  add(waveGrad, 'stop', { offset: '36%', 'stop-color': '#0D4E8A', 'stop-opacity': 0.96 });
  add(waveGrad, 'stop', { offset: '100%', 'stop-color': '#041A36', 'stop-opacity': 0.98 });

  // 水龙剑压渐变
  const slashGrad = add(defs, 'linearGradient', { id: `${prefix}-slash`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(slashGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(slashGrad, 'stop', { offset: '24%', 'stop-color': '#5CC8FF', 'stop-opacity': 0.85 });
  add(slashGrad, 'stop', { offset: '62%', 'stop-color': sub, 'stop-opacity': 0.98 });
  add(slashGrad, 'stop', { offset: '84%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(slashGrad, 'stop', { offset: '100%', 'stop-color': '#B8ECFF', 'stop-opacity': 0 });

  // 天丛云剑剑身玉青银白渐变
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': '#18649A' });
  add(bladeGrad, 'stop', { offset: '35%', 'stop-color': '#B8F0FF' });
  add(bladeGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF' });
  add(bladeGrad, 'stop', { offset: '65%', 'stop-color': '#7ED2FF' });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': '#0E4068' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 劈裂乌云露出的苍白光带
  const skySplit = add(root, 'polygon', {
    points: '-680,120 680,-165 680,-85 -680,200',
    fill: `url(#${prefix}-skysplit)`,
    opacity: 0
  });

  // 上方乌云层（左右两翼在 Beat 4 被剑压劈开）
  const cloudLeft = group(root);
  path(cloudLeft, 'M-740 -400 L140 -400 L90 -210 Q-80 -145 -220 -185 Q-390 -130 -540 -195 L-740 -150Z', {
    fill: '#071526', stroke: '#1D5282', 'stroke-width': 2.5, opacity: 0.94
  });
  path(cloudLeft, 'M-740 -330 L40 -330 Q-120 -230 -280 -265 Q-460 -200 -640 -260 L-740 -230Z', {
    fill: '#0C2540', opacity: 0.85
  });

  const cloudRight = group(root);
  path(cloudRight, 'M740 -400 L-80 -400 L-30 -205 Q140 -140 280 -185 Q450 -125 600 -190 L740 -140Z', {
    fill: '#071526', stroke: '#1D5282', 'stroke-width': 2.5, opacity: 0.94
  });
  path(cloudRight, 'M740 -320 L-20 -320 Q150 -220 310 -255 Q490 -195 660 -250 L740 -220Z', {
    fill: '#0C2540', opacity: 0.85
  });

  // 远海地平线银青水光
  const horizonGlow = halo(root, 640, 68, 0);
  put(horizonGlow, 'translate(0 185)');

  // 古老青海波法阵（水面展开）
  const sealGroup = group(root);
  const sealRings = [
    { r: 230, w: 1.8, dash: '22 10', color: main },
    { r: 175, w: 2.4, dash: 'none', color: sub },
    { r: 122, w: 1.5, dash: '10 8', color: '#78D4FF' }
  ].map((s) => {
    const el = add(sealGroup, 'circle', { r: s.r, stroke: s.color, 'stroke-width': s.w, 'stroke-dasharray': s.dash, opacity: 0.78 });
    return { el, s };
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau;
    add(sealGroup, 'line', {
      x1: (Math.cos(a) * 122).toFixed(1), y1: (Math.sin(a) * 122).toFixed(1),
      x2: (Math.cos(a) * 230).toFixed(1), y2: (Math.sin(a) * 230).toFixed(1),
      stroke: sub, 'stroke-width': 1.4, opacity: 0.55
    });
  }

  // 八道蜿蜒水龙光带（4 左 4 右）
  const dragonsGroup = group(root);
  const dragons = [];
  for (let side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const g = group(dragonsGroup);
      const d = dragonRibbonPath(side, i, 0.35 + i * 0.14);
      const outer = path(g, d, {
        stroke: main, 'stroke-width': 18 - i * 2.2, 'stroke-linecap': 'round', opacity: 0.52
      });
      const core = path(g, d, {
        stroke: sub, 'stroke-width': 6 - i * 0.7, 'stroke-linecap': 'round', opacity: 0.94
      });
      const crest = path(g, d, {
        stroke: '#FFFFFF', 'stroke-width': 2.0, 'stroke-dasharray': '26 18', 'stroke-linecap': 'round', opacity: 0.85
      });
      const endX = side * (175 + i * 92 + (0.35 + i * 0.14) * 85);
      const endY = -230 - (i % 2) * 58;
      const head = path(g, dragonHeadPath(0.85 + (3 - i) * 0.1), {
        fill: sub, stroke: main, 'stroke-width': 2,
        transform: `translate(${endX.toFixed(1)} ${endY.toFixed(1)}) rotate(${side < 0 ? -135 : -45})`,
        opacity: 0.95
      });
      const len = outer.getTotalLength ? outer.getTotalLength() : 620;
      [outer, core, crest].forEach((p) => {
        p.style.strokeDasharray = `${len.toFixed(1)} ${len.toFixed(1)}`;
      });
      dragons.push({ g, outer, core, crest, head, side, i, len });
    }
  }

  // 浮世绘青蓝狂涛（多层左右对涌）
  const waveLeftFar = group(root);
  path(waveLeftFar, ukiyoWavePath(-1, 560, 310, 120), { fill: '#0A335C', stroke: '#4EB8FF', 'stroke-width': 2.2, opacity: 0.9 });
  const waveRightFar = group(root);
  path(waveRightFar, ukiyoWavePath(1, 560, 310, 120), { fill: '#0A335C', stroke: '#4EB8FF', 'stroke-width': 2.2, opacity: 0.9 });

  const waveLeft = group(root);
  path(waveLeft, ukiyoWavePath(-1, 520, 360, 170), { fill: `url(#${prefix}-wave)`, stroke: sub, 'stroke-width': 3.2 });
  path(waveLeft, 'M-150 -165 Q-190 -195 -240 -175 Q-205 -165 -175 -140', { stroke: '#FFFFFF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.92 });
  const waveRight = group(root);
  path(waveRight, ukiyoWavePath(1, 520, 360, 170), { fill: `url(#${prefix}-wave)`, stroke: sub, 'stroke-width': 3.2 });
  path(waveRight, 'M150 -165 Q190 -195 240 -175 Q205 -165 175 -140', { stroke: '#FFFFFF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.92 });

  // 底部水平暗潮条带
  const seaBase = add(root, 'rect', { x: -720, y: 185, width: 1440, height: 220, fill: '#041428', opacity: 0 });

  // 天丛云剑（精雕古神剑矢量 silhouette：直刃玉钢、波纹剑鍔、勾玉环首）
  const swordGroup = group(root);
  const swordGlow = halo(swordGroup, 70, 260, 0.72);
  // 剑柄与环首
  add(swordGroup, 'rect', { x: -7.5, y: 105, width: 15, height: 88, rx: 3, fill: '#0B2B4A', stroke: '#8CE0FF', 'stroke-width': 1.8 });
  for (let i = 0; i < 6; i++) {
    add(swordGroup, 'line', { x1: -7, y1: 116 + i * 12, x2: 7, y2: 122 + i * 12, stroke: sub, 'stroke-width': 1.6, opacity: 0.78 });
  }
  add(swordGroup, 'circle', { cx: 0, cy: 204, r: 11, fill: '#0B2B4A', stroke: '#C8F4FF', 'stroke-width': 2.6 });
  add(swordGroup, 'circle', { cx: 0, cy: 204, r: 4.5, fill: main });
  // 波涛护手（剑鍔）
  path(swordGroup, 'M-42 104 Q-24 88 -12 100 L12 100 Q24 88 42 104 Q24 114 0 110 Q-24 114 -42 104Z', {
    fill: '#134A78', stroke: sub, 'stroke-width': 2.2
  });
  // 双刃直身古神剑身
  path(swordGroup, 'M0 -248 L15 -195 L11 100 L-11 100 L-15 -195Z', {
    fill: `url(#${prefix}-blade)`, stroke: '#FFFFFF', 'stroke-width': 1.6
  });
  // 剑脊铭光
  add(swordGroup, 'line', { x1: 0, y1: -236, x2: 0, y2: 96, stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0.92 });
  // 勾玉波光纹饰
  for (let y = -135; y <= 65; y += 50) {
    path(swordGroup, `M-5 ${y} Q0 ${y - 12} 5 ${y} Q0 ${y + 12} -5 ${y}Z`, { fill: main, opacity: 0.65 });
  }

  // Beat 3: 尖锋十字衍射星芒
  const tipGlint = glint(root, 0, -210, 1.0, '#FFFFFF');
  tipGlint.setAttribute('opacity', 0);

  // Beat 4: 破开海天与乌云的巨型苍白水龙剑压
  const slashGroup = group(root);
  const slashAura = path(slashGroup, 'M-740 165 Q-100 -40 740 -195 L740 -75 Q-80 65 -740 260Z', {
    fill: `url(#${prefix}-slash)`, opacity: 0
  });
  const slashCore = path(slashGroup, 'M-740 198 Q-80 -12 740 -142 Q-60 20 -740 225Z', {
    fill: '#FFFFFF', opacity: 0
  });
  const slashArcs = [
    'M-700 200 Q-40 -55 700 -185',
    'M-680 232 Q-60 35 720 -115',
    'M-640 165 Q-120 -95 660 -215'
  ].map((d, i) => path(slashGroup, d, {
    stroke: i === 0 ? '#FFFFFF' : sub,
    'stroke-width': i === 0 ? 5.5 : 2.8,
    'stroke-linecap': 'round',
    opacity: 0
  }));

  // 冲击闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E8FAFF', opacity: 0 });

  // Beat 5: 云隙残存银青细线
  const lingerLine = path(root, 'M-680 185 Q-40 -18 680 -142', {
    stroke: sub, 'stroke-width': 2.0, opacity: 0
  });

  // 确定性飞沫池（Canvas 2D 绘制）
  const rand = randomSource(opts.seed ?? 9401);
  const sprays = Array.from({ length: 68 }, () => ({
    x: (rand() - 0.5) * 1160,
    y: 165 + rand() * 80,
    vx: (rand() - 0.35) * 420,
    vy: -(190 + rand() * 420),
    r: 2.2 + rand() * 6.5,
    delay: 0.53 + rand() * 0.16,
    life: 0.24 + rand() * 0.18
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    seaBase.setAttribute('opacity', (bgOp * 0.92).toFixed(3));

    // 乌云压境并在 Beat 4 被剑压劈开
    const cloudIn = ramp(0, 0.22, t);
    const splitAmt = easeOutCubic(ramp(0.55, 0.72, t));
    const cloudFade = 1 - ramp(0.84, 1, t);
    put(cloudLeft, `translate(${lerp(-180, 0, cloudIn) - splitAmt * 145} ${lerp(-140, 0, cloudIn) - splitAmt * 88})`, (cloudIn * cloudFade).toFixed(3));
    put(cloudRight, `translate(${lerp(180, 0, cloudIn) + splitAmt * 145} ${lerp(-140, 0, cloudIn) - splitAmt * 62})`, (cloudIn * cloudFade).toFixed(3));

    const skySplitOp = pulse(t, 0.548, 0.60, 0.78, 0.96);
    skySplit.setAttribute('opacity', (skySplitOp * 0.92).toFixed(3));
    put(horizonGlow, 'translate(0 185)', (pulse(t, 0.08, 0.26, 0.80, 0.98) * 0.72).toFixed(3));

    // 水面法阵旋转
    const sealOp = pulse(t, 0.04, 0.18, 0.52, 0.62);
    const sealScale = lerp(0.55, 1.05, ramp(0.04, 0.30, t)) + ramp(0.50, 0.60, t) * 0.35;
    put(sealGroup, `translate(0 165) scale(${sealScale.toFixed(3)} ${(sealScale * 0.32).toFixed(3)}) rotate(${(t * 95).toFixed(1)})`, (sealOp * 0.88).toFixed(3));

    // 浮世绘狂涛翻涌 & 挥斩炸散
    const waveIn = easeOutCubic(ramp(0.06, 0.36, t));
    const waveSurge = pulse(t, 0.20, 0.48, 0.66, 0.90);
    const wavePush = easeOutCubic(ramp(0.55, 0.78, t)) * 220;
    const waveOp = ramp(0.05, 0.18, t) * (1 - ramp(0.84, 1, t));
    put(waveLeftFar, `translate(${lerp(-640, -340, waveIn) - wavePush * 0.6} ${lerp(180, 35, waveIn) + wavePush * 0.15}) scale(${(0.95 + waveSurge * 0.12).toFixed(3)})`, (waveOp * 0.85).toFixed(3));
    put(waveRightFar, `translate(${lerp(640, 340, waveIn) + wavePush * 0.6} ${lerp(180, 35, waveIn) + wavePush * 0.15}) scale(${(0.95 + waveSurge * 0.12).toFixed(3)})`, (waveOp * 0.85).toFixed(3));
    put(waveLeft, `translate(${lerp(-660, -255, waveIn) - wavePush} ${lerp(200, 42, waveIn) + wavePush * 0.22}) rotate(${(waveSurge * 4).toFixed(1)})`, waveOp.toFixed(3));
    put(waveRight, `translate(${lerp(660, 255, waveIn) + wavePush} ${lerp(200, 42, waveIn) + wavePush * 0.22}) rotate(${(-waveSurge * 4).toFixed(1)})`, waveOp.toFixed(3));

    // 古神剑拔鞘升空 → Beat 3 倾角蓄斩 → Beat 4 挥掠破屏
    const rise = easeInOutCubic(ramp(0.18, 0.46, t));
    const drawRot = lerp(0, -32, easeInOutCubic(ramp(0.42, 0.54, t)));
    const swing = easeOutCubic(ramp(0.545, 0.64, t));
    const swX = lerp(0, 62, swing);
    const swY = lerp(240, -10, rise) + lerp(0, 25, swing);
    const swRot = drawRot + lerp(0, 118, swing);
    const swTremor = t >= 0.48 && t < 0.55 ? Math.sin(t * 280) * 1.8 : 0;
    const swOp = ramp(0.18, 0.28, t) * (1 - ramp(0.76, 0.88, t));
    put(swordGroup, `translate(${(swX + swTremor).toFixed(1)} ${swY.toFixed(1)}) rotate(${swRot.toFixed(1)}) scale(${lerp(0.78, 1.08, rise).toFixed(3)})`, swOp.toFixed(3));
    swordGlow.setAttribute('opacity', (0.55 + 0.4 * pulse(t, 0.44, 0.54, 0.62, 0.72)).toFixed(2));

    // 八道水龙光带升腾 & 随剑压奔泻
    dragons.forEach((d) => {
      const appear = ramp(0.22 + d.i * 0.032, 0.48 + d.i * 0.025, t);
      const flare = pulse(t, 0.545, 0.60, 0.74, 0.88);
      const op = appear * (1 - ramp(0.78, 0.94, t));
      const offset = d.len * (1 - easeOutCubic(appear));
      [d.outer, d.core, d.crest].forEach((el) => {
        el.style.strokeDashoffset = (offset - flare * 160).toFixed(1);
      });
      const pushX = d.side * easeOutCubic(ramp(0.55, 0.78, t)) * (70 + d.i * 28);
      put(d.g, `translate(${pushX.toFixed(1)} ${(-flare * 26).toFixed(1)}) scale(${(1 + flare * 0.08).toFixed(3)})`, op.toFixed(3));
      d.head.setAttribute('opacity', (ramp(0.36 + d.i * 0.03, 0.46 + d.i * 0.03, t) * (1 - ramp(0.78, 0.90, t))).toFixed(3));
    });

    // Beat 3 剑锋十字寒芒
    const gOp = pulse(t, 0.48, 0.525, 0.555, 0.59);
    const gx = Math.sin(drawRot * Math.PI / 180) * 240;
    const gy = swY - Math.cos(drawRot * Math.PI / 180) * 225;
    put(tipGlint, `translate(${gx.toFixed(1)} ${gy.toFixed(1)}) scale(${lerp(20, 145, gOp).toFixed(1)}) rotate(${(t * 90).toFixed(1)})`, (gOp * 0.98).toFixed(3));

    // Beat 4 巨型苍白水龙剑压
    const sRise = easeOutCubic(ramp(0.55, 0.61, t));
    const sFade = 1 - ramp(0.68, 0.84, t);
    const sOp = sRise * sFade;
    slashAura.setAttribute('opacity', (sOp * 0.95).toFixed(3));
    slashCore.setAttribute('opacity', (sOp * 0.98).toFixed(3));
    const syScale = lerp(0.18, 1.38, easeOutCubic(ramp(0.55, 0.66, t)));
    put(slashGroup, `translate(0 0) rotate(-13.5) scale(1 ${syScale.toFixed(3)}) rotate(13.5)`);
    slashArcs.forEach((arc, i) => {
      arc.setAttribute('opacity', (sOp * (0.95 - i * 0.22)).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.548 && t < 0.585 ? (0.66 * (1 - (t - 0.548) / 0.037)).toFixed(3) : '0');

    // Beat 5 银青剑痕余迹
    lingerLine.setAttribute('opacity', (pulse(t, 0.78, 0.84, 0.92, 1) * 0.75).toFixed(3));

    // Canvas 2D: 飞沫浪珠
    front.save();
    front.globalCompositeOperation = 'source-over';
    sprays.forEach((sp) => {
      const q = (t - sp.delay) / sp.life;
      if (q <= 0 || q >= 1) return;
      const px = sp.x + sp.vx * q;
      const py = sp.y + sp.vy * q + 520 * q * q;
      front.globalAlpha = ((1 - q) ** 1.15 * 0.85);
      front.fillStyle = sp.r > 5 ? '#FFFFFF' : sub;
      front.beginPath();
      front.arc(px, py, sp.r * (1 - q * 0.4), 0, tau);
      front.fill();
    });
    front.restore();

    // 叠加辉光粒子：聚浪水珠 → 剑压裂空喷涌 → 缓散水雾
    if (t >= 0.14 && t < 0.55) {
      const build = ramp(0.14, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const f = ((t * 1.65 + p.u) % 1);
        const angle = p.a + f * 1.8;
        const r = 45 + (1 - f) * 290;
        const x = Math.cos(angle) * r * 1.25;
        const y = 60 + Math.sin(angle) * r * 0.68 - f * 90;
        spark(x, y, -Math.sin(angle) * 24, -18, 0.9 + p.z * 1.7, build * (1 - f) * 0.72, i % 3 === 0);
      }
    } else if (t >= 0.55 && t < 0.86) {
      const blast = pulse(t, 0.55, 0.59, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const dist = ((t - 0.55) * 1450 + p.v * 640) % 740;
        const x = -560 + (p.u * 1120 + dist * 0.65) % 1260 - 630;
        const y = 180 - (p.u * 1120 + dist * 0.65) * 0.25 + (p.w - 0.5) * 260;
        spark(x, y, 36 + p.z * 48, -12 + (p.w - 0.5) * 18, 1.0 + p.z * 2.2, blast * 0.86, i % 2 === 0);
      }
      light(back, 0, -10, 560, 200, blast * 0.45, true);
    } else if (t >= 0.84) {
      const mist = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1080;
        const y = -180 + ((t - 0.84) * 320 + p.v * 420) % 420;
        light(front, x, y, 3.2 + p.w * 5.8, 3.2 + p.w * 5.8, mist * 0.36, i % 3 === 0);
      }
    }
  });
}
