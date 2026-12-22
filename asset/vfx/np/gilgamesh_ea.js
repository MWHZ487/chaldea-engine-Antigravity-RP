import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 005 · 吉尔伽美什 · 天地乖离开辟之星（Enuma Elish）。
// 8.0s 极致精雕重制：
// 1. 0.00–0.14 黑洞开启：赤金王律涟漪撕开深渊漆黑时空裂口（事件视界）。
// 2. 0.06–0.30 黑洞抽剑：全新精雕乖离剑 Ea（羽翼螺旋金护手 + 红宝石核心 + 3 段立体圆弧黑曜圆柱与裁切逆旋苏美尔楔形铭文 + 钝圆王冠剑尖）自漆黑时空裂隙中被缓缓拖出，裂口边缘扯出暗红熔金电浆丝！
// 3. 0.28–0.54 三段逆旋：黑洞骤然坍缩收拢，Ea 三段圆柱反向狂旋加速，赤金星盘张开，星尘向剑尖压缩至死寂顿拍。
// 4. 0.54–0.85 乖离断层：保留广受好评的 17° 黑曜赤铁世界断层撕裂、深红漆黑旋风、熔金裂线、分叉闪电与飞射玄武岩碎块！
// 5. 0.84–1.00 裂隙收合：断层回正，暗红余烬消散。
const defaults = { id: 'gilgamesh_ea', mainColor: '#E01E36', subColor: '#FFD166', durationMs: 8000 };
const tau = Math.PI * 2;
const faultDeg = -17;
const faultRad = faultDeg * Math.PI / 180;
const riftX = -250;
const riftY = 58;
const tearStart = .54;
const tearEnd = .85;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = x => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawEa);
}

function shake(t) {
  let amp = 0;
  if (t >= .08 && t < .28) {
    amp = 1.8 * pulse(t, .08, .14, .24, .28);
  }
  if (t >= tearStart && t < tearStart + .24) {
    amp = 16.5 * (1 - (t - tearStart) / .24) ** 1.45;
  } else if (t >= tearStart + .04 && t < tearEnd) {
    amp = 4.2 * pulse(t, tearStart + .04, tearStart + .10, tearEnd - .06, tearEnd);
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * .62 + Math.sin(t * 407 + 1.1) * .38) * amp,
    sy: (Math.cos(t * 226 + .8) * .58 + Math.sin(t * 349 + 2.3) * .42) * amp
  };
}

// 精雕乖离剑 Ea（羽翼螺旋金护手 + 红宝石核心 + 3 段立体圆弧黑曜圆柱 + 裁切反向旋转苏美尔楔形铭文 + 钝圆王冠剑尖）
function makeEaSword(fx, parent, defs, prefix, gold, bronze, cyl3d, gemG, crimson) {
  const { group, path, add } = fx;
  const g = group(parent);

  // 1. 矛尾状黄金剑首与暗红嵌石
  path(g, 'M-240 0 L-220 -13 L-204 -18 L-198 -8 L-198 8 L-204 18 L-220 13 Z',
    { fill: gold, stroke: '#fff2be', 'stroke-width': 1.1 });
  path(g, 'M-224 0 L-211 -6 L-204 0 L-211 6 Z', { fill: gemG, stroke: '#ffd984', 'stroke-width': .7 });

  // 2. 棱纹黑曜握柄 + 7 道斜绕金丝
  path(g, 'M-198 -9.5 L-134 -8.5 L-134 8.5 L-198 9.5 Z',
    { fill: '#19060d', stroke: gold, 'stroke-width': 1.3 });
  for (let i = 0; i < 7; i++) {
    const gx = -192 + i * 8.4;
    add(g, 'line', { x1: gx, y1: -9, x2: gx + 5, y2: 9, stroke: gold, 'stroke-width': 1.5, opacity: .88 });
  }
  add(g, 'rect', { x: -140, y: -13, width: 8, height: 26, rx: 2, fill: gold, stroke: '#fff3c4', 'stroke-width': .9 });

  // 3. 标志性巴比伦锐角展翼黄金护手（锋利双翼前掠包夹剑身，彻底告别圆胖爱心形）
  // 后层暗金锐角翼刃
  path(g, 'M-136 -11 L-152 -24 L-128 -54 L-96 -62 L-72 -44 L-88 -38 L-108 -42 L-122 -24 Z',
    { fill: bronze, stroke: '#ffe49e', 'stroke-width': 1.2, 'stroke-linejoin': 'miter' });
  path(g, 'M-136 11 L-152 24 L-128 54 L-96 62 L-72 44 L-88 38 L-108 42 L-122 24 Z',
    { fill: bronze, stroke: '#ffe49e', 'stroke-width': 1.2, 'stroke-linejoin': 'miter' });
  // 主体棱角分明的巴比伦双翼爪护手
  path(g, 'M-138 -9 L-126 -30 L-102 -46 L-64 -40 L-50 -24 L-74 -26 L-94 -20 L-88 -12 L-88 12 L-94 20 L-74 26 L-50 24 L-64 40 L-102 46 L-126 30 L-138 9 Z',
    { fill: gold, stroke: '#fff6d0', 'stroke-width': 1.5, 'stroke-linejoin': 'round' });
  // 内嵌深黑赤金装甲板与锐利折线
  path(g, 'M-126 -14 L-106 -32 L-76 -29 L-88 -16 L-108 -16 Z', { fill: '#22060e', stroke: '#f5be48', 'stroke-width': 1.0 });
  path(g, 'M-126 14 L-106 32 L-76 29 L-88 16 L-108 16 Z', { fill: '#22060e', stroke: '#f5be48', 'stroke-width': 1.0 });
  path(g, 'M-128 -26 L-98 -39 L-68 -34 M-128 26 L-98 39 L-68 34', { stroke: '#693406', 'stroke-width': 1.4, opacity: .78 });
  // 中央六角锐利赤红宝石核心
  path(g, 'M-130 0 L-116 -12 L-98 0 L-116 12 Z', { fill: gemG, stroke: '#ffe8a8', 'stroke-width': 1.4 });
  path(g, 'M-122 -2 L-116 -8 L-108 -1 Z', { fill: '#ffffff', opacity: .88 });

  // 4. 三段立体圆弧黑曜圆柱 + 独立 clipPath 反向滚动苏美尔楔形铭文
  const drumSpecs = [
    { x0: -90, x1: -14, ry0: 24.5, ry1: 21.5, dir: 1 },
    { x0: -6, x1: 68, ry0: 20.5, ry1: 17.2, dir: -1 },
    { x0: 76, x1: 156, ry0: 16.4, ry1: 10.5, dir: 1 }
  ];
  const seamGlows = [];
  const drumScrolls = [];

  drumSpecs.forEach((d, idx) => {
    const barrelD = `M${d.x0} ${-d.ry0} Q${d.x0 - 4} 0 ${d.x0} ${d.ry0} L${d.x1} ${d.ry1} Q${d.x1 + 5} 0 ${d.x1} ${-d.ry1} Z`;
    const clipId = `${prefix}-ea-drum-clip-${idx}`;
    const cp = add(defs, 'clipPath', { id: clipId });
    add(cp, 'path', { d: barrelD });

    // 圆筒本体（3D 垂直高光渐变）
    path(g, barrelD, { fill: cyl3d, stroke: gold, 'stroke-width': 1.4 });

    // 裁切内部滚动楔形铭文带
    const clipped = group(g);
    clipped.setAttribute('clip-path', `url(#${clipId})`);
    const strip = group(clipped);
    const tileH = 18;
    for (let k = -5; k <= 5; k++) {
      const y = k * tileH;
      // 发光赤红楔形主纹
      add(strip, 'line', { x1: d.x0 + 4, y1: y, x2: d.x1 - 4, y2: y + 3.5, stroke: crimson, 'stroke-width': 2.8, 'stroke-dasharray': '14 6 5 6', opacity: .92 });
      // 细金楔刻边
      add(strip, 'line', { x1: d.x0 + 6, y1: y + 7, x2: d.x1 - 6, y2: y + 9.5, stroke: '#ffd670', 'stroke-width': 1.2, 'stroke-dasharray': '8 10 3 7', opacity: .82 });
      // 苏美尔小三角刻痕
      for (let m = 0; m < 3; m++) {
        const mx = d.x0 + 16 + m * ((d.x1 - d.x0 - 32) / 2.2);
        path(strip, `M${mx.toFixed(1)} ${(y - 2).toFixed(1)} L${(mx + 6).toFixed(1)} ${(y + 1).toFixed(1)} L${mx.toFixed(1)} ${(y + 4).toFixed(1)} Z`,
          { fill: idx === 1 ? '#ffae66' : '#ff4d62', opacity: .78 });
      }
    }
    drumScrolls.push({ strip, tileH, dir: d.dir, idx });

    // 固定于圆筒表面的 3D 镜面高光脊线与底部暖红反光（不随铭文旋转！）
    path(g, `M${d.x0 + 2} ${(-d.ry0 * .52).toFixed(1)} L${d.x1 - 2} ${(-d.ry1 * .52).toFixed(1)}`,
      { stroke: '#ffeef0', 'stroke-width': 2.2, opacity: .28, 'stroke-linecap': 'round' });
    path(g, `M${d.x0 + 3} ${(d.ry0 * .78).toFixed(1)} L${d.x1 - 3} ${(d.ry1 * .78).toFixed(1)}`,
      { stroke: '#ff3b5c', 'stroke-width': 2.0, opacity: .48, 'stroke-linecap': 'round' });

    // 两端精雕金环箍
    path(g, `M${d.x0} ${-d.ry0} Q${d.x0 - 3} 0 ${d.x0} ${d.ry0}`, { stroke: gold, 'stroke-width': 3.2, fill: 'none' });
    path(g, `M${d.x1} ${-d.ry1} Q${d.x1 + 3} 0 ${d.x1} ${d.ry1}`, { stroke: gold, 'stroke-width': 3.2, fill: 'none' });

    // 段间炽热赤金接缝辉光（第 0/1 段之后）
    if (idx < 2) {
      const sx0 = d.x1 + 4;
      const sry = (d.ry1 + drumSpecs[idx + 1].ry0) * .5;
      const seam = add(g, 'ellipse', { cx: sx0, cy: 0, rx: 4.5, ry: sry + 2, fill: '#ff2848', stroke: '#fff2b8', 'stroke-width': 1.2, opacity: .55 });
      seamGlows.push(seam);
    }
  });

  // 5. 原典钝圆折面王冠剑尖（绝非平庸尖三角！）
  path(g, 'M156 -11.5 Q172 -10 179 -4 Q183 0 179 4 Q172 10 156 11.5 Q160 0 156 -11.5 Z',
    { fill: cyl3d, stroke: gold, 'stroke-width': 1.6 });
  path(g, 'M158 -6 L176 -2.5 M158 6 L176 2.5', { stroke: '#ffd984', 'stroke-width': 1.2, opacity: .9 });
  const tipSlit = add(g, 'ellipse', { cx: 174, cy: 0, rx: 5.5, ry: 2.2, fill: '#ff3858', stroke: '#fff5cc', 'stroke-width': .8, opacity: .85 });

  return { g, drumScrolls, seamGlows, tipSlit };
}

// 锯齿黑曜赤铁世界断层岩岸
function makeStrataCliff(fx, parent, isUpper, main, sub) {
  const { path, group } = fx;
  const g = group(parent);
  const rand = randomSource(isUpper ? 501 : 502);
  let edge = 'M-780 0';
  for (let x = -720; x <= 780; x += 68) {
    const y = (rand() - .5) * 44;
    edge += ` L${x} ${y.toFixed(1)}`;
  }
  const outerY = isUpper ? -420 : 420;
  path(g, `${edge} L780 ${outerY} L-780 ${outerY}Z`, { fill: isUpper ? '#140308' : '#110207' });
  for (let r = 1; r <= 3; r++) {
    const off = isUpper ? -r * 34 : r * 34;
    path(g, `M-760 ${off} Q-260 ${off + (rand() - .5) * 40} 240 ${off + (rand() - .5) * 40} T760 ${off}`,
      { stroke: r === 1 ? main : '#52101e', 'stroke-width': r === 1 ? 3.2 : 1.8, opacity: r === 1 ? .8 : .5 });
  }
  path(g, edge, { stroke: main, 'stroke-width': 7.5, opacity: .82, 'stroke-linejoin': 'round' });
  path(g, edge, { stroke: sub, 'stroke-width': 2.8, opacity: .98, 'stroke-linejoin': 'round' });
  return g;
}

function drawEa(fx) {
  const { scene, svg, group, path, add, ring, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const goldG = add(defs, 'linearGradient', { id: `${prefix}-ea-gold`, x1: 0, y1: 0, x2: 1, y2: 1 });
  [[0, '#fff7cc'], [.36, '#f3b838'], [.72, '#a86410'], [1, '#ffe28a']].forEach(([off, col]) => add(goldG, 'stop', { offset: off, 'stop-color': col }));
  const bronzeG = add(defs, 'linearGradient', { id: `${prefix}-ea-bronze`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#b5721a'], [.5, '#683808'], [1, '#3b1d04']].forEach(([off, col]) => add(bronzeG, 'stop', { offset: off, 'stop-color': col }));
  const cyl3dG = add(defs, 'linearGradient', { id: `${prefix}-ea-cyl3d`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#0c0206'], [.18, '#3d1422'], [.34, '#6a2838'], [.52, '#1d060d'], [.82, '#070104'], [1, '#6e1824']]
    .forEach(([off, col]) => add(cyl3dG, 'stop', { offset: off, 'stop-color': col }));
  const gemG = add(defs, 'radialGradient', { id: `${prefix}-ea-gem`, cx: .38, cy: .35, r: .65 });
  [[0, '#ffd8d8'], [.35, '#ff1e42'], [1, '#620014']].forEach(([off, col]) => add(gemG, 'stop', { offset: off, 'stop-color': col }));
  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-ea-sky`, cx: .5, cy: .5, r: .76 });
  [[0, '#22030c', .14], [.54, '#140208', .50], [1, '#060003', .90]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  // 半平面出鞘裁剪（严格只露出黑洞裂口 x >= 0 右侧的剑体！）
  const riftClip = add(defs, 'clipPath', { id: `${prefix}-ea-rift-clip` });
  add(riftClip, 'rect', { x: 0, y: -240, width: 980, height: 480 });
  // 黑洞视界内部漩涡裁剪（防止虚线环旋转溢出黑洞边界！）
  const voidClip = add(defs, 'clipPath', { id: `${prefix}-ea-void-clip` });
  add(voidClip, 'ellipse', { cx: 0, cy: 0, rx: 45, ry: 147 });

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ea-sky)`, opacity: 0 });

  // 苏美尔赤金星盘（二幕蓄压展开）
  const seal = group(root);
  ring(seal, 248, main, 2.4, '42 12 8 12');
  ring(seal, 206, sub, 1.4, '6 8');
  for (let i = 0; i < 8; i++) {
    path(group(seal, `rotate(${i * 45})`), 'M-18 -64 L0 -238 18 -64 0 -22Z',
      { fill: main, 'fill-opacity': .12, stroke: sub, 'stroke-width': 1.4 });
  }

  // 斜向 17° 乖离断层轴组（三幕断层爆炸）
  const faultAxis = group(root, `rotate(${faultDeg})`);
  const chasmCore = group(faultAxis);
  add(chasmCore, 'rect', { x: -780, y: -120, width: 1560, height: 240, fill: main, opacity: .45 });
  add(chasmCore, 'rect', { x: -780, y: -48, width: 1560, height: 96, fill: '#fff1b8', opacity: .88 });
  const upperCliff = makeStrataCliff(fx, faultAxis, true, main, sub);
  const lowerCliff = makeStrataCliff(fx, faultAxis, false, main, sub);

  // 黑洞抽剑轴组（沿 -17° 轴精确滑出，使 Ea 抽完恰好锁定断层发力轴！）
  const eaAxisGroup = group(root, `translate(${riftX} ${riftY}) rotate(${faultDeg})`);
  // 后景漆黑时空黑洞裂口（SVG source-over 实黑底）
  const riftVoidGroup = group(eaAxisGroup);
  add(riftVoidGroup, 'ellipse', { cx: 0, cy: 0, rx: 64, ry: 174, fill: '#4d0816', opacity: .45 });
  add(riftVoidGroup, 'ellipse', { cx: 0, cy: 0, rx: 46, ry: 148, fill: '#030005', stroke: '#f5b841', 'stroke-width': 2.2 });
  const riftSwirlClip = group(riftVoidGroup);
  riftSwirlClip.setAttribute('clip-path', `url(#${prefix}-ea-void-clip)`);
  const riftSwirl = [];
  for (let i = 0; i < 4; i++) {
    const el = add(riftSwirlClip, 'ellipse', {
      cx: 0, cy: 0, rx: 12 + i * 9.5, ry: 38 + i * 32,
      fill: 'none', stroke: i % 2 ? '#ff2a4d' : '#ffd166',
      'stroke-width': i === 0 ? 2.4 : 1.7,
      'stroke-dasharray': `${22 + i * 16} ${14 + i * 10}`,
      opacity: .84 - i * .08
    });
    riftSwirl.push(el);
  }

  // 裁剪容器 + 乖离剑本体
  const eaClipWrap = group(eaAxisGroup);
  eaClipWrap.setAttribute('clip-path', `url(#${prefix}-ea-rift-clip)`);
  const ea = makeEaSword(fx, eaClipWrap, defs, prefix,
    `url(#${prefix}-ea-gold)`, `url(#${prefix}-ea-bronze)`, `url(#${prefix}-ea-cyl3d)`, `url(#${prefix}-ea-gem)`, main);

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#1a0006', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#ffe8d6', opacity: 0 });

  const rockRand = randomSource((opts.seed ?? 137) + 5051);
  const rocks = Array.from({ length: 34 }, (_, k) => ({
    x: (rockRand() - .5) * 1080,
    side: k % 2 ? 1 : -1,
    spd: 120 + rockRand() * 340,
    sz: 7 + rockRand() * 14,
    rot: rockRand() * tau,
    spin: (rockRand() - .5) * 8,
    delay: rockRand() * .08
  }));

  // 辅助计算 Ea 当前局部 X（缩放 1.32×，供剑尖汇聚光与电浆丝精确锁步）
  const eaScale = 1.32;
  function eaState(t) {
    const drawQ = easeOutCubic((t - .06) / .22);
    const baseLocalX = lerp(-236, 266, drawQ);
    const chargeBack = pulse(t, .32, .50, .54, .60) * 18;
    const recoil = ramp(tearStart, tearStart + .05, t) * 28;
    const localX = baseLocalX - chargeBack - recoil;
    const tipLocalX = localX + 176 * eaScale;
    const cs = Math.cos(faultRad), sn = Math.sin(faultRad);
    return {
      localX,
      tipWorldX: riftX + tipLocalX * cs,
      tipWorldY: riftY + tipLocalX * sn
    };
  }

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const { sx, sy } = shake(t);
    const riftOpen = pulse(t, .01, .09, .28, .36);
    const charge = pulse(t, .22, .42, tearStart, tearStart + .04);
    const tearPow = pulse(t, tearStart, tearStart + .05, tearEnd - .06, .95);
    const split = ramp(tearStart, tearStart + .10, t) * (1 - ramp(tearEnd, .96, t));
    const { tipWorldX, tipWorldY } = eaState(t);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 1. 黑洞边缘漩涡吸积光膜与抽出电浆丝（画在裂口前缘 x=0 遮住裁剪线！）
    if (riftOpen > 0) {
      front.save();
      front.translate(riftX, riftY);
      front.rotate(faultRad);
      // 裂口外溢赤金光晕
      light(back, 0, 0, 145 * riftOpen, 225 * riftOpen, riftOpen * .74, false);
      // 事件视界前缘右弧吸积光带（紧贴 x=0 遮盖剑身滑出切口）
      for (let r = 0; r < 3; r++) {
        front.strokeStyle = r === 0 ? '#ffffff' : r === 1 ? sub : main;
        front.lineWidth = (r === 0 ? 3.8 : r === 1 ? 7.5 : 14) * riftOpen;
        front.globalAlpha = riftOpen * (r === 0 ? .95 : r === 1 ? .72 : .42);
        front.beginPath();
        front.ellipse(0, 0, (44 + r * 5) * riftOpen, (146 + r * 8) * riftOpen, 0, -Math.PI * .52, Math.PI * .52);
        front.stroke();
      }
      // 抽剑时自刃体扯离的赤金电浆丝
      if (t >= .06 && t <= .31) {
        for (let s = 0; s < 7; s++) {
          const yy = -34 + s * 11 + Math.sin(t * 60 + s * 1.9) * 8;
          front.strokeStyle = s % 2 ? sub : main;
          front.lineWidth = 2.0 * riftOpen;
          front.globalAlpha = riftOpen * .86;
          front.beginPath();
          front.moveTo(0, yy);
          front.quadraticCurveTo(38, yy + Math.sin(t * 48 + s) * 14, 78 + (s % 3) * 26, yy * .45);
          front.stroke();
        }
      }
      front.restore();
    }

    // 2. 二幕蓄压：星尘强引力卷向 Ea 剑尖奇点
    if (charge > 0) {
      light(back, tipWorldX, tipWorldY, 340, 220, charge * .56, false);
      const focusPulse = pulse(t, .44, .51, tearStart, tearStart + .03);
      if (focusPulse > 0) {
        light(front, tipWorldX, tipWorldY, 210 * focusPulse, 14, focusPulse * .95, true);
        light(front, tipWorldX, tipWorldY, 14, 150 * focusPulse, focusPulse * .85, true);
      }
    }

    // 3. 三幕乖离断层撕裂（完整保留原获赞效果！）
    if (tearPow > 0) {
      light(back, 0, 0, 420, 260, tearPow * .62, false);
      front.save();
      front.rotate(faultRad);
      const halfGap = 112 * split;

      for (let b = 0; b < 9; b++) {
        const phase = t * 44 + b * 1.4;
        const off = (b - 4) * halfGap * .24;
        front.beginPath();
        for (let s = 0; s <= 16; s++) {
          const f = s / 16;
          const x = lerp(-760, 760, f);
          const y = off + Math.sin(f * 12 - phase) * (14 + 26 * split) * tearPow;
          if (s === 0) front.moveTo(x, y); else front.lineTo(x, y);
        }
        front.strokeStyle = b === 4 ? '#ffffff' : b % 3 === 0 ? sub : main;
        front.lineWidth = (b === 4 ? 18 : 6 + (b % 2) * 5) * tearPow;
        front.lineCap = 'round';
        front.globalAlpha = tearPow * (b === 4 ? .96 : .78);
        front.stroke();
      }

      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let d = 0; d < 5; d++) {
        const phase = t * 34 + d * 2.1;
        front.beginPath();
        for (let s = 0; s <= 14; s++) {
          const f = s / 14;
          const x = lerp(-740, 740, f);
          const y = (d - 2) * halfGap * .42 + Math.cos(f * 11 - phase) * 18;
          if (s === 0) front.moveTo(x, y); else front.lineTo(x, y);
        }
        front.strokeStyle = `rgba(12, 1, 6, ${tearPow * .88})`;
        front.lineWidth = (8 + d * 2.2) * tearPow;
        front.stroke();
      }
      for (const rk of rocks) {
        const q = clamp((t - tearStart - rk.delay) / .38);
        if (q <= 0 || q >= 1) continue;
        const rx = rk.x + rk.side * q * 160;
        const ry = rk.side * (halfGap * .45 + q * rk.spd);
        const sz = rk.sz * (1 - q * .35);
        front.save();
        front.translate(rx, ry);
        front.rotate(rk.rot + q * rk.spin);
        front.globalAlpha = ramp(0, .06, q) * (1 - q) * .95;
        front.fillStyle = '#140308';
        front.strokeStyle = sub;
        front.lineWidth = 1.4;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .8, -sz * .15); front.lineTo(sz * .32, sz * .85); front.lineTo(-sz * .66, sz * .28);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();

      for (let i = 0; i < 8; i++) {
        const sx0 = -560 + i * 160;
        const sign = i % 2 ? 1 : -1;
        front.beginPath();
        front.moveTo(sx0, 0);
        for (let s = 1; s <= 5; s++) {
          const jit = Math.sin(s * 13.3 + i * 5.1 + Math.floor(t * 20) * 2.1) * 24;
          front.lineTo(sx0 + s * 46, sign * s * 22 * split + jit);
        }
        front.strokeStyle = i % 2 ? sub : main;
        front.lineWidth = 2.6 * tearPow;
        front.globalAlpha = tearPow * .92;
        front.stroke();
      }
      front.restore();
    }

    // 4. 粒子池：黑洞吸入星屑 / 剑尖蓄压旋流 / 断层狂暴火花
    for (const { i, u, v, w, z } of pool) {
      if (i % 4 === 0 && riftOpen > 0) {
        const q = (t * (1.8 + w) + z) % 1;
        const rad = (1 - q ** .8) * (80 + 210 * u);
        const ang = v * tau - t * 4.2;
        spark(riftX + Math.cos(ang) * rad * .55, riftY + Math.sin(ang) * rad * 1.15,
          Math.cos(ang) * 18, Math.sin(ang) * 24, 1.1 + z * 1.8, Math.sin(q * Math.PI) * riftOpen * .86, z > .45);
      } else if (i % 3 === 0 && charge > 0) {
        const q = (t * (1.8 + w) + z) % 1;
        const rad = (1 - q ** .75) * (120 + 420 * u);
        const ang = v * tau + t * 3.8;
        spark(tipWorldX + Math.cos(ang) * rad, tipWorldY + Math.sin(ang) * rad * .55,
          Math.cos(ang) * 26, Math.sin(ang) * 16, 1.2 + z * 2.0, Math.sin(q * Math.PI) * charge * .92, z > .42);
      } else if (tearPow > 0) {
        const prog = (t * (2.6 + u * 2.0) + v) % 1;
        const lx = (prog - .5) * 1380;
        const ly = (w - .5) * (240 * split + 40);
        const cs = Math.cos(faultRad), sn = Math.sin(faultRad);
        spark(lx * cs - ly * sn, lx * sn + ly * cs, -cs * (30 + z * 54), -sn * (30 + z * 54),
          1.25 + z * 2.2, Math.sin(prog * Math.PI) * tearPow * .95, w > .44);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .16, .88, .99).toFixed(3));

    const riftOpen = pulse(t, .01, .09, .28, .36);
    const enter = ramp(.18, .34, t);
    const split = ramp(tearStart, tearStart + .10, t) * (1 - ramp(tearEnd, .96, t));
    const tearPow = pulse(t, tearStart, tearStart + .04, tearEnd - .05, .95);

    // 黑洞裂口开合与内部同心漩涡流动（严格裁切于视界椭圆内，绝不溢出！）
    put(riftVoidGroup, `scale(${Math.max(.02, riftOpen).toFixed(3)} ${(.55 + .45 * riftOpen).toFixed(3)})`, riftOpen.toFixed(3));
    riftSwirl.forEach((el, i) => {
      const dir = i % 2 ? -1 : 1;
      el.setAttribute('stroke-dashoffset', (t * (180 + i * 70) * dir).toFixed(1));
    });

    // 苏美尔赤金星盘
    put(seal, `rotate(${t * 36}) scale(${(.65 + .45 * enter) * (1 - .22 * pulse(t, .44, .52, .56, .62))})`,
      pulse(t, .20, .34, .60, .78) * .74);

    // 乖离剑自黑洞滑出 + 三段圆柱无缝反向旋转
    const { localX } = eaState(t);
    const eaVis = pulse(t, .04, .08, .64, .74);
    const eaVib = t >= tearStart ? Math.sin(t * 310) * 3.2 : 0;
    put(ea.g, `translate(${localX.toFixed(1)} ${eaVib.toFixed(1)}) scale(${eaScale})`, eaVis.toFixed(3));
    const spinRate = .8 + 10.5 * ramp(.24, tearStart, t);
    ea.drumScrolls.forEach(d => {
      const off = (((t * spinRate * d.dir + d.idx * .33) % 1) + 1) % 1;
      const yShift = (off - .5) * d.tileH;
      put(d.strip, `translate(0 ${yShift.toFixed(2)})`);
    });
    const seamGlow = .42 + .58 * ramp(.22, tearStart, t);
    ea.seamGlows.forEach(s => s.setAttribute('opacity', seamGlow.toFixed(2)));
    ea.tipSlit.setAttribute('opacity', (.55 + .45 * ramp(.22, tearStart, t)).toFixed(2));

    // 上下世界岩层反向错开撕裂
    put(chasmCore, `scale(1 ${.15 + .95 * split})`, tearPow);
    put(upperCliff, `translate(${-92 * split} ${-118 * split})`, ramp(tearStart - .02, tearStart + .03, t) * (1 - ramp(.90, .99, t)));
    put(lowerCliff, `translate(${92 * split} ${118 * split})`, ramp(tearStart - .02, tearStart + .03, t) * (1 - ramp(.90, .99, t)));

    // 双帧高对比闪光（严格 <=0.04 时长）
    darkFlash.setAttribute('opacity', (pulse(t, tearStart - .006, tearStart + .002, tearStart + .008, tearStart + .016) * .64).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, tearStart + .004, tearStart + .012, tearStart + .020, tearStart + .038) * .78).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
