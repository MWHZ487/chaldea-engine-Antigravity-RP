import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 126 · 希耶尔 · 第七圣典·断罪死（Seventh Holy Scripture / Code: Original Sin）
// 6.0s 月姬 Remake / FGO 正统重工业破城弩弓精雕重制（纯矢量程序化机械结构，彻底弃用旧白金象牙弓贴图！）：
// 对标官方 Atlas Academy 2300910（重制版代行者）与 2300920（Star Ciel）实测配色：
// - 主甲色：哑光炭黑 / 暗枪铁钢板（#12161E / #232A36 / #384252）
// - 木托护手：深胡桃木 / 桃花心木战术镶板（#5C2B16 / #7C3D21）
// - 机械滑轨与液压杆：冷锻拉丝银钢（#9CA9BC / #C7D1E0）
// - 教会圣印与内构回路：猩红十字徽记与高热红光缝隙（#E01E30 / #FF4354）
// - 概念弓弦与终极星炮：苍蓝电光 + 铂白炽芯（外缘附微弱暗芯与虹彩 L'arc-en-Ciel 折射晕）
// 四幕编排：
// 1. 0.00–0.24 重型打桩机枪身自左侧滑入，上下两段锯齿黑钢剑刃弓臂伴随银色液压连杆机械展开锁死为巨型破城弩弓；
// 2. 0.24–0.44 装甲缝隙亮起猩红圣堂回路，三层苍蓝电光弓弦像素级锚定上下黑钢弓梢向后拉满，弹匣抛射浮空金字圣典书页；
// 3. 0.44–0.76 液压剧烈后坐与锁步震屏，双轨枪口轰出苍蓝铂白带猩红边裂的贯穿星炮，配 6 重透视马赫音爆环与跃迁速度线；
// 4. 0.76–1.00 液压喷涌火花、黑钢弓臂缓缓收拢，天穹留下一条极细苍蓝星线与远端孤星。
const defaults = { id: 'ciel_seventh_scripture', mainColor: '#4FCEFF', subColor: '#E01E30', durationMs: 6000 };

const tau = Math.PI * 2;
const fireStart = 0.44;
const fireEnd = 0.76;

const bowBaseX = -320;
const muzzleLocalX = 278;

// 弓臂展开时精确挂弦点（相对 bowGroup 原点）
const nockClosed = { u: { x: -92, y: -62 }, l: { x: -92, y: 62 } };
const nockOpen = { u: { x: -124, y: -234 }, l: { x: -124, y: 234 } };

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawCiel);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.36 && t < fireStart) {
    amp = 2.4 * ramp(0.36, fireStart, t);
  }
  if (t >= fireStart && t < fireStart + 0.24) {
    amp = 16.5 * (1 - (t - fireStart) / 0.24) ** 1.45;
  } else if (t >= fireStart + 0.04 && t < fireEnd) {
    amp = 3.4 * pulse(t, fireStart + 0.04, fireStart + 0.09, fireEnd - 0.05, fireEnd);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 264) * 0.6 + Math.sin(t * 412 + 1.1) * 0.4) * amp,
    sy: (Math.cos(t * 222 + 0.7) * 0.56 + Math.sin(t * 351 + 2.1) * 0.44) * amp
  };
}

// 构建单侧多段锯齿黑钢剑刃弓臂（side: -1 上臂 / +1 下臂）
function buildBladeLimb(fx, parent, side, prefix) {
  const { group, path, add } = fx;
  const g = group(parent, `translate(-24 ${side * 30}) scale(1 ${side})`);

  // 主甲黑钢折面轮廓（重制版第三死因「出血死」大剑分片感）
  path(g, 'M-8 -8 L56 -16 L104 28 L88 128 L-28 212 L-100 204 L-76 162 L24 96 L40 34 Z', {
    fill: `url(#${prefix}-steel-g)`, stroke: '#0B0E14', 'stroke-width': 2.2
  });
  // 内侧切角次甲板
  path(g, 'M10 18 L76 42 L68 118 L-22 184 L-52 174 L30 108 L44 52 Z', {
    fill: '#232A36', stroke: '#4A5568', 'stroke-width': 1.1
  });
  // 深胡桃木战术护板镶嵌
  path(g, 'M8 12 L42 26 L36 68 L6 52 Z', {
    fill: `url(#${prefix}-wood-g)`, stroke: '#2A1208', 'stroke-width': 1.2
  });
  // 冷锻银钢前缘锋刃与背齿
  path(g, 'M56 -16 L104 28 L88 128 L-28 212 L-100 204 L-86 192 L-22 198 L76 122 L90 32 L48 -6 Z', {
    fill: '#9CA9BC', opacity: 0.72
  });
  path(g, 'M82 58 L108 72 L86 92 Z M62 128 L84 148 L50 158 Z', {
    fill: '#384252', stroke: '#0B0E14', 'stroke-width': 1.4
  });
  // 铆钉细节
  for (const [rx, ry] of [[18, 8], [62, 34], [58, 92], [12, 146], [-46, 184]]) {
    add(g, 'circle', { cx: rx, cy: ry, r: 2.3, fill: '#C7D1E0', stroke: '#0B0E14', 'stroke-width': 0.9 });
  }
  // 猩红圣堂回路缝隙（蓄能点亮）
  const seam = path(g, 'M20 26 L60 44 L54 110 L-22 172 L-82 194', {
    fill: 'none', stroke: '#E01E30', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.45
  });
  const seamCore = path(g, 'M20 26 L60 44 L54 110 L-22 172 L-82 194', {
    fill: 'none', stroke: '#FF9DA8', 'stroke-width': 0.9, 'stroke-linecap': 'round', opacity: 0.35
  });
  // 弓梢猩红圣徽锁扣
  add(g, 'circle', { cx: -92, cy: 198, r: 7.5, fill: '#12161E', stroke: '#C7D1E0', 'stroke-width': 1.8 });
  add(g, 'circle', { cx: -92, cy: 198, r: 3.6, fill: '#E01E30' });

  // 外侧小型银色圣堂十字
  path(g, 'M28 84 H44 M36 76 V100', { stroke: '#E01E30', 'stroke-width': 2.2, 'stroke-linecap': 'square' });

  return { g, seam, seamCore };
}

// 4 座 3D 透视圣典校准星盘（苍蓝 + 猩红细刻）
function makeCalibrationRings(fx, parent, main) {
  const { group, add, path } = fx;
  const xs = [-18, 152, 326, 498];
  return xs.map((cx, i) => {
    const g = group(parent, `translate(${cx} 0)`);
    const ry = 112 - i * 14;
    const rx = 26 - i * 3;
    add(g, 'ellipse', { rx, ry, stroke: i % 2 === 0 ? main : '#E01E30', 'stroke-width': 2.0 - i * 0.2, opacity: 0.92 });
    add(g, 'ellipse', { rx: rx * 0.68, ry: ry * 0.68, stroke: '#C7D1E0', 'stroke-width': 1.0, 'stroke-dasharray': '12 7', opacity: 0.68 });
    path(g, `M0 ${-ry - 14} V${-ry + 12} M0 ${ry - 12} V${ry + 14} M${-rx - 6} 0 H${-rx + 6} M${rx - 6} 0 H${rx + 6}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : '#FF4354', 'stroke-width': 1.5
    });
    return { g, cx };
  });
}

// Canvas 2D：第七圣典抛壳特效——浮空金字圣典书页
function drawScripturePage(ctx, x, y, w, h, rot, tilt, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(Math.max(0.24, Math.abs(Math.cos(tilt))), 1);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = '#F6F2E8';
  ctx.strokeStyle = '#7A1C24';
  ctx.lineWidth = 1.0;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#384252';
  ctx.lineWidth = 0.7;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, i * h * 0.16);
    ctx.lineTo(w * 0.34, i * h * 0.16);
    ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D：断罪死概念轨道星炮（苍蓝电光 + 铂白炽芯 + 暗芯猩红边缘 + 微弱虹彩折射）
function drawRailTorrent(ctx, startX, t, power, surge, main, sub) {
  if (power <= 0.01 || surge <= 0.01) return;
  const len = 980 * surge;
  const maxW = 68 * power + 13 * Math.sin(t * 64) * power;

  ctx.save();
  ctx.translate(startX, 0);

  // 1. 外层苍蓝与微弱猩红/虹彩大气折射羽
  const og = ctx.createLinearGradient(0, -maxW * 2.3, 0, maxW * 2.3);
  og.addColorStop(0, 'rgba(79,206,255,0)');
  og.addColorStop(0.14, 'rgba(224,30,48,0.28)');
  og.addColorStop(0.28, 'rgba(79,206,255,0.52)');
  og.addColorStop(0.5, '#FFFFFF');
  og.addColorStop(0.72, 'rgba(79,206,255,0.52)');
  og.addColorStop(0.86, 'rgba(224,30,48,0.28)');
  og.addColorStop(1, 'rgba(79,206,255,0)');
  ctx.globalAlpha = power * 0.84;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(0, -14 * power);
  ctx.quadraticCurveTo(len * 0.22, -maxW * 1.55, len, -maxW * 1.92);
  ctx.lineTo(len, maxW * 1.92);
  ctx.quadraticCurveTo(len * 0.22, maxW * 1.55, 0, 14 * power);
  ctx.closePath();
  ctx.fill();

  // 2. 10 条高速螺旋湍流光带（苍蓝、炽白、猩红裂纹、微虹彩）
  for (let b = 0; b < 10; b++) {
    const sp = (b - 4.5) * (maxW * 0.24);
    const phase = t * 56 + b * 1.18;
    ctx.beginPath();
    for (let s = 0; s <= 15; s++) {
      const f = s / 15;
      const x = f * len;
      const taper = ramp(0, 0.16, f);
      const y = sp * (0.24 + f * 0.94) + Math.sin(f * 11 - phase) * (4 + f * 15) * power * taper;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 4 || b === 5 ? '#FFFFFF' : b === 0 || b === 9 ? sub : b === 2 ? '#FF9CE0' : main;
    ctx.lineWidth = (b === 4 || b === 5 ? 16 : 4.2 + (b % 2) * 3.6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 4 || b === 5 ? 0.98 : 0.78);
    ctx.stroke();
  }

  // 3. 暗钴概念内核细刃线 + 炽白外芯
  ctx.globalAlpha = power * 0.96;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -7 * power);
  ctx.lineTo(len, -22 * power);
  ctx.lineTo(len, 22 * power);
  ctx.lineTo(0, 7 * power);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = power * 0.36;
  ctx.fillStyle = '#091B3A';
  ctx.beginPath();
  ctx.moveTo(0, -1.5 * power);
  ctx.lineTo(len, -4.5 * power);
  ctx.lineTo(len, 4.5 * power);
  ctx.lineTo(0, 1.5 * power);
  ctx.closePath();
  ctx.fill();

  // 4. 6 重透视马赫音爆环（白/苍蓝/猩红交替）
  for (let m = 0; m < 6; m++) {
    const mq = ((t - fireStart - m * 0.025) % 0.18) / 0.18;
    if (t < fireStart + m * 0.025 || mq <= 0 || mq >= 1) continue;
    const mx = mq * len;
    const ry = (54 + mq * 142) * power;
    ctx.globalAlpha = (1 - mq) * power * 0.92;
    ctx.strokeStyle = m % 3 === 0 ? '#FFFFFF' : m % 3 === 1 ? main : sub;
    ctx.lineWidth = Math.max(0.8, 4.4 - mq * 2.6);
    ctx.beginPath(); ctx.ellipse(mx, 0, ry * 0.21, ry, 0, 0, tau); ctx.stroke();
  }
  ctx.restore();
}

function drawCiel(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 背景夜幕渐变（深钢夜蓝 + 猩红远缘微光）
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg-g`, cx: '28%', cy: '50%', r: '80%' });
  for (const [o, c, a] of [[0, '#102446', 0.22], [0.55, '#070C18', 0.56], [1, '#02040A', 0.90]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  // 哑光枪铁黑钢渐变
  const steelGrad = add(defs, 'linearGradient', { id: `${prefix}-steel-g`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  for (const [o, c] of [[0, '#384252'], [0.42, '#232A36'], [0.78, '#12161E'], [1, '#0B0E14']]) {
    add(steelGrad, 'stop', { offset: o, 'stop-color': c });
  }
  // 深胡桃木枪托护板渐变
  const woodGrad = add(defs, 'linearGradient', { id: `${prefix}-wood-g`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  for (const [o, c] of [[0, '#7C3D21'], [0.5, '#5C2B16'], [1, '#36170B']]) {
    add(woodGrad, 'stop', { offset: o, 'stop-color': c });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg-g)` });

  // 背景埋葬机关星盘（冷钢 + 苍蓝 + 猩红刻度）
  const astro = group(root, `translate(${bowBaseX} 0)`);
  ring(astro, 274, main, 1.3, '48 16 10 16');
  ring(astro, 238, sub, 1.2, '6 12');
  ring(astro, 188, '#9CA9BC', 1.4, '28 8');

  const calRings = makeCalibrationRings(fx, root, main);

  // ★ 正统月姬 Remake / FGO 第七圣典·破城弩弓（纯矢量黑钢/胡桃木/银轨/猩红圣徽）
  const bowGroup = group(root, `translate(${bowBaseX} 0)`);

  // 后置银色液压连杆（连接主枪身与上下折叠弓臂）
  const strutU = path(bowGroup, '', { stroke: '#9CA9BC', 'stroke-width': 6, 'stroke-linecap': 'round' });
  const strutL = path(bowGroup, '', { stroke: '#9CA9BC', 'stroke-width': 6, 'stroke-linecap': 'round' });
  const strutUHi = path(bowGroup, '', { stroke: '#E2E9F2', 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  const strutLHi = path(bowGroup, '', { stroke: '#E2E9F2', 'stroke-width': 1.6, 'stroke-linecap': 'round' });

  // 上下锯齿黑钢剑刃弓臂
  const limbU = buildBladeLimb(fx, bowGroup, -1, prefix);
  const limbL = buildBladeLimb(fx, bowGroup, 1, prefix);

  // 中央重型打桩机主体（黑钢机匣 + 胡桃木枪托/护手 + 双冷锻银轨 + 猩红圣堂十字）
  const chassis = group(bowGroup);
  // 1. 后置深胡桃木重托与缓冲抵肩板
  path(chassis, 'M-266 -26 L-184 -32 L-168 -16 L-168 16 L-184 32 L-266 26 L-276 34 L-276 -34 Z', {
    fill: `url(#${prefix}-wood-g)`, stroke: '#0B0E14', 'stroke-width': 2.2
  });
  path(chassis, 'M-276 -34 H-262 V34 H-276 Z', { fill: '#232A36', stroke: '#9CA9BC', 'stroke-width': 1.1 });
  // 2. 重型炭黑机匣与弹匣井
  path(chassis, 'M-184 -42 L-34 -46 L26 -30 L122 -26 L122 26 L26 30 L-34 46 L-184 42 Z', {
    fill: `url(#${prefix}-steel-g)`, stroke: '#0B0E14', 'stroke-width': 2.4
  });
  // 3. 机匣胡桃木侧护片
  path(chassis, 'M-162 -20 H-98 V20 H-162 Z', {
    fill: `url(#${prefix}-wood-g)`, stroke: '#2A1208', 'stroke-width': 1.2
  });
  // 4. 机匣中央圣堂十字圣印（猩红发光）
  const crossGlow = halo(group(chassis, 'translate(-56 0)'), 34, 24, 0.45);
  path(chassis, 'M-68 -6 H-44 V6 H-68 Z M-60 -22 H-52 V22 H-60 Z', {
    fill: sub, stroke: '#0B0E14', 'stroke-width': 1.0
  });
  // 5. 前置双冷锻银钢电磁导轨与黑钢散热护罩
  const barrelGroup = group(chassis);
  path(barrelGroup, 'M118 -26 H276 L284 -18 V-8 H118 Z M118 8 H284 V18 L276 26 H118 Z', {
    fill: '#384252', stroke: '#0B0E14', 'stroke-width': 2.0
  });
  path(barrelGroup, 'M122 -20 H272 V-13 H122 Z M122 13 H272 V20 H122 Z', {
    fill: '#9CA9BC'
  });
  // 散热槽
  for (let s = 0; s < 5; s++) {
    const sx = 136 + s * 24;
    add(barrelGroup, 'rect', { x: sx, y: -24, width: 9, height: 5, fill: '#0B0E14' });
    add(barrelGroup, 'rect', { x: sx, y: 19, width: 9, height: 5, fill: '#0B0E14' });
  }
  // 导轨中缝苍蓝电弧槽
  const coreSlot = add(barrelGroup, 'rect', { x: -16, y: -6, width: 292, height: 12, rx: 3, fill: '#06142A', stroke: '#1E3A5F', 'stroke-width': 1.2 });
  const coreBeam = add(barrelGroup, 'rect', { x: -12, y: -3.5, width: 284, height: 7, rx: 2, fill: main, opacity: 0.35 });
  // 机匣外沿装甲铆钉与银线倒角
  path(chassis, 'M-178 -36 L-36 -40 L24 -25 L118 -22', { fill: 'none', stroke: '#9CA9BC', 'stroke-width': 1.2, opacity: 0.65 });
  path(chassis, 'M-178 36 L-36 40 L24 25 L118 22', { fill: 'none', stroke: '#5C6B82', 'stroke-width': 1.2, opacity: 0.65 });
  // 猩红内构电路线
  const bodySeam = path(chassis, 'M-170 -30 H-40 L18 -14 H116 M-170 30 H-40 L18 14 H116', {
    fill: 'none', stroke: sub, 'stroke-width': 2.0, opacity: 0.45
  });

  // 苍蓝概念炉核晕光（中央枪膛）
  const coreHalo = halo(group(chassis, 'translate(4 0)'), 48, 30, 0.55);

  // 三层苍蓝电光概念弓弦（像素级锚定展开后的上下黑钢弓梢）
  const strGlow = path(bowGroup, '', { stroke: main, 'stroke-width': 7.0, opacity: 0.35 });
  const strMid = path(bowGroup, '', { stroke: '#FF6B78', 'stroke-width': 2.0, opacity: 0.72 });
  const strCore = path(bowGroup, '', { stroke: '#FFFFFF', 'stroke-width': 1.5, opacity: 0.99 });

  // 独角兽角概念箭芯（双导轨内凝聚蓄能）
  const arrow = group(bowGroup);
  path(arrow, 'M-90 -4 L212 -7.5 L268 0 L212 7.5 L-90 4 Z', { fill: '#FFFFFF', stroke: main, 'stroke-width': 1.3 });
  path(arrow, 'M172 -18 L228 0 L172 18 L190 0 Z', { fill: sub, opacity: 0.85 });
  halo(arrow, 92, 24, 0.85);

  const muzzleStar = glint(root, bowBaseX + muzzleLocalX, 0, 185, '#FFFFFF');
  const farStar = glint(root, 566, 0, 46, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FCFF', opacity: 0 });

  // 确定性抛射圣典书页池
  const rand = randomSource((opts.seed ?? 126) + 777);
  const pages = Array.from({ length: 20 }, (_, i) => ({
    delay: 0.27 + (i < 9 ? i * 0.018 : 0.16 + (i - 9) * 0.016),
    vx: -(85 + rand() * 165) + (i % 3) * 32,
    vy: (i % 2 ? -1 : 1) * (112 + rand() * 145),
    w: 14 + rand() * 9,
    h: 21 + rand() * 10,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 6.5,
    tiltSpd: 4 + rand() * 6
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env);
    put(astro, `translate(${bowBaseX} 0) rotate(${t * 26})`, env * 0.72);

    // 1. 弩弓进场、液压后坐与回座
    const enter = easeOutCubic(clamp((t - 0.01) / 0.18));
    const recoilX = -52 * pulse(t, fireStart, fireStart + 0.032, 0.56, 0.84);
    const curBowX = bowBaseX + lerp(-120, 0, enter) + recoilX;
    const bowSc = lerp(0.86, 1.0, enter) * (1 + 0.03 * pulse(t, 0.34, fireStart, fireStart, fireStart + 0.04));
    put(bowGroup, `translate(${curBowX} 0) scale(${bowSc})`, env);

    // 2. 上下黑钢剑刃弓臂机械展开/微收（0.08–0.24 展开锁定！）
    const unfold = easeInOutCubic(clamp((t - 0.07) / 0.17));
    const relax = easeInOutCubic(clamp((t - 0.80) / 0.16));
    const openAmt = unfold * (1 - relax * 0.52);
    const limbAng = lerp(-56, 0, openAmt); // 从前收拢状态展开为巨型破城弩弓
    put(limbU.g, `translate(-24 -30) scale(1 -1) rotate(${limbAng.toFixed(2)})`);
    put(limbL.g, `translate(-24 30) scale(1 1) rotate(${limbAng.toFixed(2)})`);

    // 银色液压撑杆随弓臂同步联动
    const rad = (limbAng * Math.PI) / 180;
    const cosA = Math.cos(rad), sinA = Math.sin(rad);
    const ax = 46, ay = 62;
    const px = -24 + ax * cosA - ay * sinA;
    const py = 30 + ax * sinA + ay * cosA;
    strutU.setAttribute('d', `M68 -18 L${px.toFixed(1)} ${(-py).toFixed(1)}`);
    strutL.setAttribute('d', `M68 18 L${px.toFixed(1)} ${py.toFixed(1)}`);
    strutUHi.setAttribute('d', `M68 -18 L${px.toFixed(1)} ${(-py).toFixed(1)}`);
    strutLHi.setAttribute('d', `M68 18 L${px.toFixed(1)} ${py.toFixed(1)}`);

    // 3. 猩红回路与苍蓝炉核蓄能点亮
    const chg = ramp(0.18, fireStart, t) * (1 - ramp(fireEnd, 0.94, t));
    const pulseHi = 0.78 + 0.22 * Math.sin(t * 32);
    const seamOp = 0.35 + chg * 0.65 * pulseHi;
    limbU.seam.setAttribute('opacity', seamOp);
    limbL.seam.setAttribute('opacity', seamOp);
    limbU.seamCore.setAttribute('opacity', chg * 0.92 * pulseHi);
    limbL.seamCore.setAttribute('opacity', chg * 0.92 * pulseHi);
    bodySeam.setAttribute('opacity', seamOp);
    crossGlow.setAttribute('opacity', 0.28 + chg * 0.72 * pulseHi);
    coreHalo.setAttribute('opacity', 0.30 + chg * 0.70 * pulseHi);
    coreBeam.setAttribute('opacity', 0.28 + chg * 0.72);
    coreSlot.setAttribute('opacity', env);

    // 枪管双导轨击发微震后坐
    const bRecoil = -14 * pulse(t, fireStart, fireStart + 0.025, 0.52, 0.72);
    put(barrelGroup, `translate(${bRecoil.toFixed(1)} 0)`);

    // 4. 三层发光概念弓弦（挂点随展开插值精确锁死黑钢弓梢！）
    const ux = lerp(nockClosed.u.x, nockOpen.u.x, openAmt);
    const uy = lerp(nockClosed.u.y, nockOpen.u.y, openAmt);
    const lx = lerp(nockClosed.l.x, nockOpen.l.x, openAmt);
    const ly = lerp(nockClosed.l.y, nockOpen.l.y, openAmt);
    const pull = ramp(0.19, 0.42, t) * (1 - ramp(fireStart, fireStart + 0.024, t));
    const pullX = lerp(ux + 12, ux - 118, pull);
    const dStr = `M${ux.toFixed(1)} ${uy.toFixed(1)} L${pullX.toFixed(1)} 0 L${lx.toFixed(1)} ${ly.toFixed(1)}`;
    strGlow.setAttribute('d', dStr);
    strMid.setAttribute('d', dStr);
    strCore.setAttribute('d', dStr);
    const strOp = ramp(0.12, 0.24, t) * (1 - ramp(0.84, 0.96, t));
    strGlow.setAttribute('opacity', strOp * (0.35 + 0.42 * pull));
    strMid.setAttribute('opacity', strOp * (0.55 + 0.35 * pull));
    strCore.setAttribute('opacity', strOp);

    // 5. 独角兽概念箭芯
    const aOp = pulse(t, 0.22, 0.34, fireStart, fireStart + 0.03);
    put(arrow, `translate(${lerp(30, -86, pull)} 0)`, aOp);

    // 6. 校准星盘锁定与穿透扩张
    calRings.forEach((cr, i) => {
      const cOp = pulse(t, 0.14 + i * 0.04, 0.28 + i * 0.04, 0.72, 0.87);
      const pop = 1 + 0.38 * pulse(t, fireStart + i * 0.015, fireStart + 0.04 + i * 0.015, 0.56, 0.74);
      put(cr.g, `translate(${cr.cx} 0) scale(${pop})`, cOp);
    });

    // 7. 第三幕：Canvas 2D 断罪死虹彩苍蓝星炮贯射全屏
    const curMuzzleX = curBowX + (muzzleLocalX + bRecoil) * bowSc;
    const bSurge = easeOutCubic(clamp((t - fireStart) / 0.04));
    const bPow = pulse(t, fireStart, fireStart + 0.022, fireEnd - 0.13, fireEnd + 0.02);
    drawRailTorrent(front, curMuzzleX - 24, t, bPow, bSurge, main, sub);
    put(muzzleStar, `translate(${curMuzzleX} 0) scale(${lerp(0.2, 1.56, bPow)}) rotate(${t * 28})`, bPow);
    flash.setAttribute('opacity', (t >= fireStart && t < fireStart + 0.022) ? 0.50 : 0);

    // 8. 浮空圣典书页抛射
    pages.forEach((pg) => {
      const q = (t - pg.delay) / 0.44;
      if (q <= 0 || q >= 1) return;
      const px = curBowX - 28 + pg.vx * easeOutCubic(q);
      const py = pg.vy * easeOutCubic(q) + q * q * 52;
      drawScripturePage(front, px, py, pg.w, pg.h, pg.rot0 + pg.spin * q, q * pg.tiltSpd, (1 - q) ** 1.15);
    });

    // 9. 第四幕：天穹极细苍蓝星线与远端孤星
    const lineOp = pulse(t, 0.68, 0.76, 0.93, 1);
    if (lineOp > 0.01) {
      front.save();
      const lg = front.createLinearGradient(-640, 0, 640, 0);
      lg.addColorStop(0, 'rgba(79,206,255,0)');
      lg.addColorStop(0.22, sub);
      lg.addColorStop(0.45, main);
      lg.addColorStop(0.62, '#FFFFFF');
      lg.addColorStop(1, 'rgba(255,255,255,0.2)');
      front.globalAlpha = lineOp * 0.90;
      front.fillStyle = lg;
      front.fillRect(-640, -1.4, 1280, 2.8);
      front.restore();
    }
    put(farStar, `translate(566 0) scale(${lerp(1.35, 0.65, ramp(0.76, 0.96, t))})`, lineOp);

    // 10. 速度线与蓄能光尘
    if (bPow > 0.05) {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const x = lerp(curMuzzleX, 640, (p.u + t * 3.0) % 1);
        const y = (p.v - 0.5) * (160 + 180 * bPow);
        spark(x, y, -(38 + p.w * 82), 0, 1.0 + p.z * 2.0, bPow * 0.84, i % 3 !== 0);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        light(back, (p.u - 0.5) * 1240, (p.v - 0.5) * 620, 2.6 + p.w * 6.0, 2.6 + p.w * 6.0, env * 0.34 * (0.4 + 0.6 * Math.sin(t * 7 + i)), i % 3 === 0);
      }
    }
  });
  return pass;
}
