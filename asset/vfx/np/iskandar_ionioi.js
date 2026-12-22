import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 021 · 伊斯坎达尔 · 王之军势（Ionioi Hetairoi）。
// 7.6s 保留 focus.jpg 沙漠晴空与深红王旗美学，全面升级为「千军万马穿过去」四幕奔袭演出：
// 1. 0.00–0.20 孤骑探阵：热风拉直红旗，斥候单骑疾驰横穿沙原，地平线 122+ 青铜圆盾长矛方阵破尘而出。
// 2. 0.20–0.44 铁骑突入：远景骑兵洪流连续横卷，先锋重骑兵（平端冲锋骑枪 / 挑旗轻骑）从左缘全速冲入战局。
// 3. 0.40–0.69 王骑穿阵：巨型王骑伊斯坎达尔挥剑高指烈日从左缘疾驰穿阵掠出右缘，身后炸开神威车轮金雷与飞扬沙尘。
// 4. 0.54–0.88 万马践踏：后续巨型近景铁骑压贴镜头接连呼啸掠过右缘，伴随长矛突刺白光、层层滚动沙雾与闷雷震屏。
// 5. 0.84–1.00 旗林余尘：沙尘渐落，唯留七面迎风王旗与无垠盾阵。
const defaults = { id: 'iskandar_ionioi', mainColor: '#E5B264', subColor: '#FFF3C4', durationMs: 7600 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawIonioi);
}

// 锁步蹄雷震屏（随波次起伏）
function shake(t) {
  const base = pulse(t, .20, .30, .78, .88);
  if (base <= .005) return { sx: 0, sy: 0 };
  const hoof = .58 + .42 * Math.sin(t * 92) ** 2;
  const kingBoost = pulse(t, .38, .48, .56, .66) * 3.6;
  const fgBoost = pulse(t, .58, .66, .76, .84) * 3.0;
  const amp = base * (3.0 + hoof * 2.2) + kingBoost + fgBoost;
  return {
    sx: (Math.sin(t * 212) * .6 + Math.cos(t * 340) * .4) * amp,
    sy: (Math.cos(t * 184 + .5) * .65 + Math.sin(t * 290) * .35) * amp
  };
}

// 精雕三变体可动四肢奔腾重骑兵（'king' | 'lancer' | 'standard'）
function makeCavalry(fx, parent, rimCol, variant = 'lancer') {
  const { group, path, add } = fx;
  const isKing = variant === 'king';
  const g = group(parent);

  // 4 条可动奔跑马腿（后/前铰接）
  const legHL = group(g, 'translate(-44 24)');
  path(legHL, 'M0 0 L-22 22 L-48 58 L-36 62 L-8 26 L12 4 Z', { fill: '#1e1316', stroke: rimCol, 'stroke-width': .9 });
  const legHR = group(g, 'translate(-26 26)');
  path(legHR, 'M0 0 L-10 26 L-30 56 L-18 58 L4 26 L12 4 Z', { fill: '#2c1c1e' });
  const legFL = group(g, 'translate(40 20)');
  path(legFL, 'M0 0 L30 14 L50 50 L38 54 L14 22 L-6 8 Z', { fill: '#1c1215', stroke: rimCol, 'stroke-width': 1.1 });
  const legFR = group(g, 'translate(54 16)');
  path(legFR, 'M0 0 L36 8 L62 38 L50 44 L24 18 L-2 8 Z', { fill: '#28181b' });

  // 分叉飘扬马尾
  const tail = group(g, 'translate(-66 10)');
  path(tail, 'M0 0 L-46 4 L-70 32 L-44 26 L-58 44 L-18 26 L4 12 Z', { fill: '#1a1114', stroke: rimCol, 'stroke-width': .8 });

  // 雄健战马躯干 + 昂首弧颈 + 迎风鬃毛
  path(g, 'M-64 12 L-44 -14 L18 -14 L50 -26 L76 -52 L88 -46 L98 -62 L108 -42 L122 -14 L106 2 L84 -6 L68 24 L26 32 L-42 32 Z',
    { fill: '#1c1216', stroke: rimCol, 'stroke-width': isKing ? 1.8 : 1.0 });
  // 飘扬鬃毛
  path(g, 'M52 -24 L42 -36 L58 -36 L48 -46 L66 -44 L62 -56 L82 -52', { fill: '#28161a', stroke: rimCol, 'stroke-width': .7 });
  // 深红金边马鞍布与胸铠金带
  path(g, 'M-46 -6 L-18 -8 L-8 24 L-50 24 Z', { fill: isKing ? '#7a1420' : '#4e141c', stroke: rimCol, 'stroke-width': 1.5 });
  path(g, 'M36 -18 L66 -28 L76 -44 M56 18 L80 -4', { stroke: rimCol, 'stroke-width': 1.4, opacity: .92 });

  // 迎风狂舞的赤红披风
  const cloak = group(g, 'translate(-12 -46)');
  path(cloak, isKing
    ? 'M0 0 L-68 4 L-134 22 L-172 6 L-138 34 L-184 52 L-100 48 L-24 38 L4 14 Z'
    : 'M0 0 L-56 6 L-106 24 L-134 12 L-108 34 L-142 46 L-82 42 L-22 34 L4 14 Z',
    { fill: isKing ? '#bd1f30' : '#961e2c', stroke: isKing ? '#ffd584' : '#e8b26a', 'stroke-width': isKing ? 1.5 : 1.0 });

  // 骑手躯干与羽盔（前倾冲锋姿态）
  path(g, 'M-14 -4 L-12 -46 L4 -66 L-4 -84 L18 -74 L22 -56 L14 -4 Z',
    { fill: '#181014', stroke: rimCol, 'stroke-width': isKing ? 1.8 : 1.0 });
  path(g, 'M-4 -84 L18 -74 L22 -64', { stroke: isKing ? '#ffefab' : '#e5bd78', 'stroke-width': isKing ? 2.4 : 1.7 });

  // 青铜圆盾（Hoplon）
  const shield = group(g, 'translate(-30 -18)');
  add(shield, 'ellipse', { rx: isKing ? 24 : 21, ry: isKing ? 29 : 25, fill: '#3c2414', stroke: '#ffd984', 'stroke-width': 2.2 });
  add(shield, 'ellipse', { rx: isKing ? 17 : 15, ry: isKing ? 21 : 19, fill: 'none', stroke: '#b87d38', 'stroke-width': 1.4 });
  add(shield, 'circle', { r: 4.5, fill: '#ffe89c' });

  // 变体武装：王剑 / 平端冲锋长矛 / 骑兵三角旗
  let pennon = null;
  if (isKing) {
    path(g, 'M10 -34 L42 -58 L54 -124 L78 -164', { stroke: '#1d1416', 'stroke-width': 6.0, 'stroke-linecap': 'round' });
    path(g, 'M10 -34 L42 -58 L54 -124 L78 -164', { stroke: '#ffe8a2', 'stroke-width': 1.8, 'stroke-linecap': 'round' });
    path(g, 'M68 -154 L78 -164 L88 -152 L78 -144 Z', { fill: '#fff8d6', stroke: rimCol, 'stroke-width': 1.1 });
  } else if (variant === 'lancer') {
    // 水平前指的冲锋骑枪
    path(g, 'M-12 -18 L166 -26', { stroke: '#1d1416', 'stroke-width': 3.6, 'stroke-linecap': 'round' });
    path(g, 'M-12 -18 L166 -26', { stroke: rimCol, 'stroke-width': 1.0, 'stroke-linecap': 'round' });
    path(g, 'M158 -26 L184 -27 L160 -32 L160 -21 Z', { fill: '#fff7d4', stroke: rimCol, 'stroke-width': .7 });
  } else {
    // 高挑骑兵军旗
    add(g, 'line', { x1: 12, y1: -10, x2: -4, y2: -148, stroke: '#1c1215', 'stroke-width': 3.2 });
    pennon = group(g, 'translate(-3 -140)');
    path(pennon, 'M0 0 L-72 6 L-56 18 L-84 30 L-10 24 Z', { fill: '#a41c2c', stroke: '#f0c472', 'stroke-width': 1.1 });
  }

  return { g, legHL, legHR, legFL, legFR, tail, cloak, pennon, variant };
}

// 深红金边燕尾王旗
function makeBanner(fx, parent, scale = 1, flip = 1) {
  const { group, path, add } = fx;
  const g = group(parent);
  add(g, 'line', { x1: 0, y1: -210 * scale, x2: 0, y2: 185 * scale, stroke: '#1c1215', 'stroke-width': 5.2 * scale });
  path(g, `M0 ${-226 * scale} L${-4.5 * scale} ${-208 * scale} L${4.5 * scale} ${-208 * scale} Z`, { fill: '#fff4c8' });
  const cloth = group(g, `translate(0 ${-188 * scale}) scale(${flip * scale} ${scale})`);
  path(cloth, 'M0 0 L86 -10 L176 8 L138 36 L174 68 L84 62 L0 58 Z',
    { fill: '#8e182c', stroke: '#f0c472', 'stroke-width': 1.6 });
  add(cloth, 'circle', { cx: 66, cy: 30, r: 16, fill: 'none', stroke: '#e8b664', 'stroke-width': 1.6 });
  return { g, cloth };
}

function makePinGlint(fx, parent, size) {
  const { path } = fx;
  return path(parent, `M0 ${-size} L${size * .08} ${-size * .08} L${size * 1.45} 0 L${size * .08} ${size * .08} L0 ${size} L${-size * .08} ${size * .08} L${-size * 1.45} 0 L${-size * .08} ${-size * .08} Z`,
    { fill: '#fffde8' });
}

function drawIonioi(fx) {
  const { scene, svg, group, path, add, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyG = add(defs, 'linearGradient', { id: `${prefix}-ih-sky`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#24181c'], [.26, '#584136'], [.48, '#a8895c'], [.60, '#e6cf98'], [.70, '#b57b4a'], [1, '#683520']]
    .forEach(([off, col]) => add(skyG, 'stop', { offset: off, 'stop-color': col }));
  const groundG = add(defs, 'linearGradient', { id: `${prefix}-ih-gnd`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#c89a64'], [.24, '#a6683c'], [.62, '#7f4428'], [1, '#4c2214']]
    .forEach(([off, col]) => add(groundG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ih-sky)` });
  const clouds = group(root);
  for (let i = 0; i < 8; i++) {
    const cy = -290 + i * 36;
    const cx = -620 + (i * 210) % 720;
    path(clouds, `M${cx} ${cy} L${cx + 560} ${cy - 22} L${cx + 520} ${cy - 4} L${cx - 40} ${cy + 14} Z`,
      { fill: i % 2 ? '#e6cc92' : '#3a2420', opacity: .13 });
  }

  // 苍金巨日与沙山剪影
  const sun = group(root);
  add(sun, 'circle', { cx: 224, cy: -52, r: 190, fill: '#ffe8a8', opacity: .20 });
  add(sun, 'circle', { cx: 224, cy: -52, r: 102, fill: '#fff5c8' });
  path(root, 'M-680 86 Q-340 52 -120 76 Q140 58 265 -26 Q420 26 680 78 L680 180 L-680 180 Z', { fill: '#b88552', opacity: .82 });

  // 辽阔沙地与透视速度线
  add(root, 'rect', { x: -660, y: 78, width: 1320, height: 300, fill: `url(#${prefix}-ih-gnd)` });
  const speedLines = group(root);
  for (let i = -14; i <= 14; i++) {
    add(speedLines, 'line', {
      x1: i * 16, y1: 78, x2: i * 74, y2: 380,
      stroke: '#ffe3a8', 'stroke-width': i % 3 === 0 ? 2.2 : 1.0, opacity: i % 3 === 0 ? .34 : .16
    });
  }

  // 地平线 122+ 重装青铜新月圆盾与长矛军阵
  const phalanxBack = group(root);
  const phRand = randomSource(2107);
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 64 : 58;
    const baseY = row === 0 ? 78 : 96;
    const sc = row === 0 ? .76 : 1.02;
    for (let i = 0; i < count; i++) {
      const x = -650 + i * (1300 / count) + (phRand() - .5) * 14;
      const sy = baseY + (phRand() - .5) * 10;
      const soldier = group(phalanxBack, `translate(${x.toFixed(1)} ${sy.toFixed(1)}) scale(${sc})`);
      const tilt = (phRand() - .42) * 14;
      add(soldier, 'line', { x1: 0, y1: -62 - phRand() * 24, x2: tilt * .4, y2: 14, stroke: row === 0 ? '#5c3c28' : '#2a1610', 'stroke-width': 1.4 });
      add(soldier, 'ellipse', { cx: 0, cy: -8, rx: 6, ry: 7.5, fill: row === 0 ? '#785032' : '#42261c' });
      add(soldier, 'circle', { cx: 3, cy: 10, r: 12.5, fill: row === 0 ? '#684028' : '#3d2218' });
      path(soldier, 'M6 -2 A12.5 12.5 0 0 1 6 22', { stroke: '#f0ca82', 'stroke-width': 1.3, opacity: .82 });
    }
  }

  // 稀疏远方枪尖（孤骑初幕专用）
  const sparseSpears = group(root);
  for (let i = 0; i < 24; i++) {
    const x = -620 + i * 54 + (phRand() - .5) * 24;
    add(sparseSpears, 'line', { x1: x, y1: 30 + (i % 3) * 12, x2: x + 2, y2: 86, stroke: '#2c1812', 'stroke-width': 1.8 });
  }

  // 连续向前奔流的地平线微缩骑兵洪流（46 骑循环穿行，营造真正的千军万马压迫感！）
  const farStreamLayer = group(root);
  const fRand = randomSource(2199);
  const streamUnits = Array.from({ length: 46 }, (_, i) => {
    const sg = group(farStreamLayer);
    const col = i % 2 ? '#341c14' : '#48281c';
    path(sg, 'M-14 4 L-6 -4 L8 -4 L18 -14 L22 -4 L16 8 L-10 8 Z', { fill: col });
    path(sg, 'M-4 -4 L0 -18 L6 -14 L4 -4 Z', { fill: col });
    add(sg, 'line', { x1: 0, y1: -10, x2: 34, y2: -14, stroke: '#f2c87e', 'stroke-width': 1.1, opacity: .72 });
    path(sg, 'M-12 8 L-18 18 M10 8 L18 16', { stroke: col, 'stroke-width': 2.0 });
    return { node: sg, x0: (i / 46) * 1680, y: 102 + (i % 3) * 7 + (fRand() - .5) * 4, sc: .56 + (i % 3) * .10, spd: 1220 + (i % 3) * 160 };
  });

  // 远景 4 面燕尾王旗
  const bannerMidLayer = group(root);
  const bannersMid = [
    makeBanner(fx, bannerMidLayer, .52, 1),
    makeBanner(fx, bannerMidLayer, .48, -1),
    makeBanner(fx, bannerMidLayer, .64, 1),
    makeBanner(fx, bannerMidLayer, .58, -1)
  ];
  const bMidPos = [[-510, 48], [-210, 56], [280, 48], [520, 58]];

  // 3 景深连续穿阵骑兵层（全部自左缘彻底跑穿画面至右缘！）
  const farCavLayer = group(root);
  const midCavLayer = group(root);
  const fgCavLayer = group(root);

  const riders = [];
  // 孤骑斥候（0.01..0.21 疾驰横穿）
  riders.push({
    unit: makeCavalry(fx, midCavLayer, '#f0c474', 'standard'),
    startT: .01, endT: .21, startX: -790, endX: 840, y: 118, scale: .62, phase: 0, isKing: false, layer: 'scout'
  });

  // 远景骑兵潮（8 骑连续贯穿 0.18..0.88）
  for (let i = 0; i < 8; i++) {
    const startT = .18 + i * .068;
    riders.push({
      unit: makeCavalry(fx, farCavLayer, '#cfa056', i % 3 === 0 ? 'standard' : 'lancer'),
      startT, endT: startT + .32, startX: -820, endX: 860,
      y: 112 + (i % 3) * 8, scale: .42 + (i % 2) * .08, phase: i * 1.1, isKing: false, layer: 'far'
    });
  }

  // 中景铁骑洪流（8 骑交错冲锋 0.20..0.86）
  for (let i = 0; i < 8; i++) {
    const startT = .20 + i * .062;
    riders.push({
      unit: makeCavalry(fx, midCavLayer, '#e4b364', i % 3 === 1 ? 'standard' : 'lancer'),
      startT, endT: startT + .28, startX: -860, endX: 900,
      y: 136 + (i % 3) * 18, scale: .68 + (i % 3) * .09, phase: i * 1.55 + .4, isKing: false, layer: 'mid'
    });
  }

  // 前景先锋（2 骑 0.22..0.51）
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#efc478', 'lancer'),
    startT: .22, endT: .49, startX: -880, endX: 920, y: 162, scale: 1.04, phase: .8, isKing: false, layer: 'fg'
  });
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#efc478', 'standard'),
    startT: .27, endT: .55, startX: -900, endX: 940, y: 178, scale: 1.14, phase: 2.1, isKing: false, layer: 'fg'
  });

  // 中央王骑伊斯坎达尔（0.29..0.69 破空穿阵，t=0.50 掠过中心正对烈日）
  const kingSpec = {
    unit: makeCavalry(fx, fgCavLayer, '#ffe89c', 'king'),
    startT: .29, endT: .69, startX: -900, endX: 940, y: 162, scale: 1.38, phase: 0, isKing: true, layer: 'king'
  };
  riders.push(kingSpec);
  const lanceGlint = makePinGlint(fx, fgCavLayer, 38);

  // 后续践踏重骑（2 中前景 + 2 超近景压贴镜头掠过）
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#f2ca7e', 'lancer'),
    startT: .42, endT: .71, startX: -900, endX: 940, y: 172, scale: 1.12, phase: 3.1, isKing: false, layer: 'fg'
  });
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#f2ca7e', 'lancer'),
    startT: .48, endT: .77, startX: -900, endX: 940, y: 186, scale: 1.24, phase: 1.2, isKing: false, layer: 'fg'
  });
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#ffda8c', 'lancer'),
    startT: .54, endT: .82, startX: -920, endX: 960, y: 210, scale: 1.48, phase: 2.7, isKing: false, layer: 'close'
  });
  riders.push({
    unit: makeCavalry(fx, fgCavLayer, '#ffda8c', 'standard'),
    startT: .60, endT: .88, startX: -920, endX: 960, y: 222, scale: 1.54, phase: .5, isKing: false, layer: 'close'
  });

  // 前景夹道燕尾王旗
  const bannerFgLayer = group(root);
  const bannerFgL = makeBanner(fx, bannerFgLayer, 1.0, -1);
  const bannerFgR = makeBanner(fx, bannerFgLayer, .96, -1);

  // 前景滚动沙尘光斑
  const dustLayer = group(root);
  const dRand = randomSource(2121);
  const dusts = Array.from({ length: 18 }, () => ({
    x: (dRand() - .5) * 1360, y: 175 + dRand() * 185,
    rx: 65 + dRand() * 105, ry: 20 + dRand() * 32, spd: 520 + dRand() * 440
  })).map(d => ({ ...d, node: add(dustLayer, 'ellipse', { rx: d.rx, ry: d.ry, fill: '#f0cc96', opacity: .13 }) }));

  // 长矛突刺爆闪位置（确定性）
  const thrustRand = randomSource((opts.seed ?? 137) + 2150);
  const thrusts = Array.from({ length: 16 }, (_, k) => ({
    hitT: .30 + k * .030 + thrustRand() * .012,
    x: 70 + thrustRand() * 440,
    y: 112 + thrustRand() * 135,
    len: 120 + thrustRand() * 150
  }));

  function animateHorse(u, t, phase, spdMul = 1) {
    const ph = t * 28 * spdMul + phase;
    put(u.legFL, `translate(40 20) rotate(${(Math.sin(ph) * 28).toFixed(1)})`);
    put(u.legFR, `translate(54 16) rotate(${(Math.sin(ph + .8) * 30).toFixed(1)})`);
    put(u.legHL, `translate(-44 24) rotate(${(-Math.sin(ph + .4) * 30).toFixed(1)})`);
    put(u.legHR, `translate(-26 26) rotate(${(-Math.sin(ph + 1.1) * 28).toFixed(1)})`);
    put(u.tail, `translate(-66 10) rotate(${(Math.sin(ph * 1.15) * 12).toFixed(1)})`);
    put(u.cloak, `translate(-12 -46) skewY(${(Math.sin(t * 17 + phase) * 6).toFixed(1)})`);
    if (u.pennon) {
      put(u.pennon, `translate(-3 -140) skewY(${(Math.sin(t * 16 + phase) * 7).toFixed(1)})`);
    }
  }

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const dustVis = pulse(t, .02, .16, .88, .99);
    const chargePow = pulse(t, .18, .30, .80, .92);
    light(back, 224, -52, 340, 260, dustVis * .36, true);

    // source-over 多层翻滚黄金沙尘墙（贴蹄高速向右卷动）
    if (chargePow > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 12; i++) {
        const px = (((i * 180 + t * (920 + (i % 3) * 220)) % 1560) - 780);
        const py = 185 + (i % 4) * 44;
        const rad = 95 + (i % 3) * 36;
        const dg = front.createRadialGradient(px, py, rad * .12, px, py, rad);
        dg.addColorStop(0, `rgba(218, 166, 102, ${chargePow * .26})`);
        dg.addColorStop(.6, `rgba(148, 86, 44, ${chargePow * .14})`);
        dg.addColorStop(1, 'rgba(120, 62, 30, 0)');
        front.fillStyle = dg;
        front.beginPath(); front.ellipse(px, py, rad * 1.65, rad * .56, 0, 0, tau); front.fill();
      }
      front.restore();
    }

    // 骑枪突刺穿阵闪光（右侧战区连续迸发白金锋芒）
    for (const th of thrusts) {
      const q = (t - th.hitT) / .085;
      if (q <= 0 || q >= 1) continue;
      const fa = (1 - q) ** 1.3;
      front.save();
      front.strokeStyle = q < .35 ? '#ffffff' : '#ffe294';
      front.lineWidth = (4.5 - 3.0 * q);
      front.globalAlpha = fa * .92;
      front.beginPath();
      front.moveTo(th.x - th.len * .65, th.y + 4);
      front.lineTo(th.x + th.len * .35 * (1 + q * .5), th.y - 4);
      front.stroke();
      front.restore();
      light(front, th.x, th.y, 44 * fa + 12, 16 * fa + 4, fa * .85, true);
    }

    // 神威车轮（Gordius Wheel）金色残雷，紧随王骑穿阵！
    const gordius = pulse(t, .40, .48, .58, .66);
    if (gordius > 0) {
      const u = clamp((t - kingSpec.startT) / (kingSpec.endT - kingSpec.startT));
      const kx = lerp(kingSpec.startX, kingSpec.endX, u + .34 * Math.sin(u * tau) / tau);
      for (let b = 0; b < 3; b++) {
        front.beginPath();
        const xStart = kx - 140 - b * 42;
        front.moveTo(xStart, 182 - b * 18);
        for (let s = 1; s <= 5; s++) {
          const jit = Math.sin(s * 11.4 + b * 4.2 + Math.floor(t * 24) * 2.1) * 18;
          front.lineTo(xStart - s * 56, 178 - b * 18 + jit);
        }
        front.strokeStyle = b === 0 ? '#fff6c8' : '#ffd166';
        front.lineWidth = b === 0 ? 3.0 : 1.8;
        front.globalAlpha = gordius * .85;
        front.stroke();
      }
    }

    // 横向高速疾风金屑
    for (const { i, u, v, w, z } of pool) {
      if (i % 2 !== 0) continue;
      const spd = .45 + .95 * chargePow;
      const px = ((u + t * (spd + w * .38)) % 1 - .5) * 1340;
      const py = -120 + v * 480;
      spark(px, py, -(26 + z * 42) * (1 + spd * .6), 4, .85 + z * 1.45, dustVis * (.24 + .38 * w), z > .40);
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    const fadeIn = ramp(0, .09, t);
    const fadeOut = 1 - ramp(.92, 1.0, t);
    const phalanxIn = ramp(.14, .28, t);
    const chargePow = pulse(t, .18, .28, .80, .90);

    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`, fadeIn * fadeOut);
    put(clouds, `translate(${(-t * 48).toFixed(1)} 0)`);
    put(sun, `translate(0 ${(1 - phalanxIn) * 14})`);

    put(sparseSpears, '', (1 - phalanxIn) * .9);
    put(phalanxBack, `translate(0 ${(1 - phalanxIn) * 28})`, phalanxIn);
    put(speedLines, '', chargePow * .95);

    // 地平线微缩骑兵流连续横卷
    put(farStreamLayer, '', chargePow * .92);
    for (const st of streamUnits) {
      const sxNow = ((st.x0 + t * st.spd) % 1680) - 840;
      const bob = Math.sin(t * 28 + st.x0 * .05) * 2.2;
      put(st.node, `translate(${sxNow.toFixed(1)} ${(st.y + bob).toFixed(1)}) scale(${st.sc})`);
    }

    // 6 面王旗迎风翻卷
    bannersMid.forEach((b, i) => {
      const [bx, by] = bMidPos[i];
      const sc = i === 0 ? .52 : i === 1 ? .48 : i === 2 ? .64 : .58;
      put(b.g, `translate(${bx} ${by})`);
      put(b.cloth, `translate(0 ${-188 * sc}) scale(${(i % 2 ? -1 : 1) * sc} ${sc}) skewY(${(Math.sin(t * 14 + i * 1.4) * 5).toFixed(1)})`);
    });
    put(bannerMidLayer, '', ramp(.10, .24, t));

    put(bannerFgL.g, `translate(${lerp(-420, -356, phalanxIn)} 104)`, phalanxIn * (1 - .25 * chargePow));
    put(bannerFgL.cloth, `translate(0 -188) scale(-1 1) skewY(${(Math.sin(t * 13 + .6) * 5).toFixed(1)})`);
    put(bannerFgR.g, `translate(${lerp(560, 514, phalanxIn)} 114)`, phalanxIn * (1 - .25 * chargePow));
    put(bannerFgR.cloth, `translate(0 -180) scale(-.96 .96) skewY(${(Math.sin(t * 14 + 1.8) * 5).toFixed(1)})`);

    // 所有骑兵全员物理贯穿画面左→右
    let kingX = -999, kingY = 162;
    for (const r of riders) {
      if (t < r.startT || t > r.endT) {
        put(r.unit.g, 'translate(-1200 180)', 0);
        continue;
      }
      const u = clamp((t - r.startT) / (r.endT - r.startT));
      // 王骑经过中央时略微舒缓节奏（仍保持正向高速推进，绝不停留！）
      const progress = r.isKing ? (u + .34 * Math.sin(u * tau) / tau) : u;
      const rx = lerp(r.startX, r.endX, progress);
      const ry = r.y + Math.sin(t * 28 + r.phase) * (r.isKing ? 6.0 : 4.2);
      const alpha = r.layer === 'far' ? .82 : r.layer === 'mid' ? .95 : 1;
      put(r.unit.g, `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) scale(${r.scale.toFixed(3)})`, alpha);
      animateHorse(r.unit, t, r.phase, r.layer === 'close' ? 1.15 : 1);
      if (r.isKing) { kingX = rx; kingY = ry; }
    }

    // 王骑剑尖四芒星耀
    const kingVis = t >= kingSpec.startT && t <= kingSpec.endT ? 1 : 0;
    put(lanceGlint, `translate(${(kingX + 78 * kingSpec.scale).toFixed(1)} ${(kingY - 164 * kingSpec.scale).toFixed(1)}) scale(${(.65 + .45 * Math.sin(t * 15)).toFixed(2)})`, kingVis * .96);

    // 高速滚动沙雾
    dusts.forEach(d => {
      const dx = ((d.x + t * d.spd + 1360) % 1440) - 720;
      put(d.node, `translate(${dx.toFixed(1)} ${d.y})`);
    });

    return pass?.(t) ?? 0;
  };
}
