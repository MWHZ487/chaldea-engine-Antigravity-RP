import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 001 · 阿尔托莉雅 · 誓约胜利之剑（Excalibur）。
// 6.8s 五幕同轴光剑演出（移除贴图剑，纯程序圣光之剑 + 与光炮 100% 数学共轴 + 001-sunwake.png 贴地尘浪）：
// 1. 0.00–0.24 风王解封：夜幕微暗，翠银微风带向外散开，圣洁黄金光剑拔地直插苍穹。
// 2. 0.24–0.47 星光凝聚与后仰顿拍：剑身拉升蓄极，星屑向剑脊螺旋收束，剑格耀白。
// 3. 0.47–0.535 挥剑斩落：光剑自 -112° 劈落至 -7.5°，巨大金白新月剑弧同步斩开夜空。
// 4. 0.51–0.79 同轴解放：剑柄精准回归 origin(-342, 92) 且与光炮同轴 (-7.5°)，无平边锥冠涌出，揭开 001-sunwake.png 尘浪。
// 5. 0.77–1.00 光柱收束与暖尘余韵：束芯先收，贴地金尘与微粒缓缓消散。
const wakeTex = new URL('../media/001-sunwake.png', import.meta.url).href;
const defaults = { id: 'artoria_excalibur', mainColor: '#FFC845', subColor: '#FFF6CE', durationMs: 6800 };

const tau = Math.PI * 2;
const origin = { x: -342, y: 92 };
const beamAngleDeg = -7.5;
const beamAngle = beamAngleDeg * Math.PI / 180;
const beamLen = 1280;

// 001-sunwake.png 实测：1344×756，V 形尖端精确位于 (0.2366w, 0.6521h)
const wakeW = 1260;
const wakeH = wakeW * 756 / 1344;
const wakeApexX = 0.2366;
const wakeApexY = 0.6521;

const windupStart = .38;
const swingStart = .47;
const swingEnd = .535;
const fireStart = .51;
const fireEnd = .785;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawExcalibur);
}

// 确定性锁步震屏：SVG 根组与双层 Canvas 共享完全一致的 (sx, sy)
function shake(t) {
  let amp = 0;
  if (t >= swingEnd - .015 && t < swingEnd + .16) {
    const q = clamp((t - (swingEnd - .015)) / .175);
    amp = 12.5 * (1 - q) ** 1.45;
  } else if (t >= fireStart + .04 && t < fireEnd) {
    const sustain = pulse(t, fireStart + .04, fireStart + .09, fireEnd - .05, fireEnd);
    amp = 3.2 * sustain;
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 240) * .62 + Math.sin(t * 389 + 1.1) * .38) * amp,
    sy: (Math.cos(t * 212 + .8) * .58 + Math.sin(t * 331 + 2.2) * .42) * amp
  };
}

// 共享确定性剑身姿态：确保 SVG 光剑、风王环、法阵、Canvas 蓄光与汇聚粒子 100% 同位共轴
function swordPose(t) {
  const windup = ramp(windupStart, swingStart, t);
  const swing = ramp(swingStart, swingEnd, t);
  const hold = pulse(t, .38, .47, .50, .56);
  const tremor = pulse(t, .40, .46, swingStart, swingEnd) * Math.sin(t * 250) * 1.4;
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

// Canvas 2D 蓄光鞘：严格在实时剑身坐标系下绘制直包剑刃的炽金白魔力流
function drawBladeCharge(ctx, sp, t, charge, main, sub) {
  if (charge <= .01) return;
  ctx.save();
  ctx.translate(sp.hx, sp.hy);
  ctx.rotate(sp.rad);

  const len = sp.bladeLen;
  const halfW = 20 + 26 * charge;
  const sheath = ctx.createLinearGradient(0, -halfW * 1.8, 0, halfW * 1.8);
  sheath.addColorStop(0, 'rgba(255,200,69,0)');
  sheath.addColorStop(.32, main);
  sheath.addColorStop(.5, '#ffffff');
  sheath.addColorStop(.68, main);
  sheath.addColorStop(1, 'rgba(255,200,69,0)');
  ctx.globalAlpha = charge * .62;
  ctx.fillStyle = sheath;
  ctx.beginPath();
  ctx.moveTo(6, -16 * charge);
  ctx.quadraticCurveTo(len * .45, -halfW * 1.9, len * .92, -halfW * .7);
  ctx.lineTo(len + 28 * charge, 0);
  ctx.lineTo(len * .92, halfW * .7);
  ctx.quadraticCurveTo(len * .45, halfW * 1.9, 6, 16 * charge);
  ctx.closePath();
  ctx.fill();

  // 沿剑刃两侧自剑格涌向剑尖的沸腾金白光脉
  for (let b = 0; b < 5; b++) {
    const spread = (b - 2) * (6 + 9 * charge);
    const phase = t * 26 + b * 1.3;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const x = 10 + f * len;
      const env = Math.sin(f * Math.PI * .92);
      const y = spread * (.35 + .75 * env) + Math.sin(f * 10 - phase) * (4 + 7 * charge) * env;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 2 ? '#ffffff' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 2 ? 9 : 4.2) * (.55 + .6 * charge);
    ctx.lineCap = 'round';
    ctx.globalAlpha = charge * (b === 2 ? .95 : .78);
    ctx.stroke();
  }

  // 星光汇入剑刃时的吸附亮点
  for (let k = 0; k < 8; k++) {
    const q = (t * 2.8 + k * .37) % 1;
    const fx = 28 + ((k * 71 + Math.floor(t * 2.8 + k * .37) * 53) % Math.max(80, Math.round(len - 50)));
    const side = k % 2 ? 1 : -1;
    const ga = Math.sin(q * Math.PI) * charge;
    ctx.globalAlpha = ga * .92;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(fx, side * (8 + 4 * (1 - q)), 3.2 + 5 * ga, 1.5 + 1.8 * ga, 0, 0, tau);
    ctx.fill();
  }

  // 剑格星核高光
  const cg = ctx.createRadialGradient(14, 0, 2, 14, 0, 72 * charge);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(.35, sub);
  cg.addColorStop(.7, main);
  cg.addColorStop(1, 'rgba(255,200,69,0)');
  ctx.globalAlpha = charge * .88;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(14, 0, 72 * charge, 52 * charge, 0, 0, tau); ctx.fill();

  ctx.restore();
}

// 纯 SVG 圣洁黄金光剑：剑刃严格沿局部 +X 延伸，剑格中心固定在 (0, 0)
function makeLightSword(fx, parent, gold, goldDark, cobalt) {
  const { group, path, add, ring, main, sub } = fx;
  const sword = group(parent);

  // 光剑剑身（局部 +X 轴，从 x=+8 延伸至 x=+560）
  const bladeWrap = group(sword);
  const bladeAura = path(bladeWrap, 'M6 -28 Q160 -42 465 -26 Q532 -18 574 0 Q532 18 465 26 Q160 42 6 28 Z', {
    fill: main, opacity: .34
  });
  const bladeMid = path(bladeWrap, 'M8 -14 Q190 -21 475 -13 Q534 -8 564 0 Q534 8 475 13 Q190 21 8 14 Z', {
    fill: sub, opacity: .88
  });
  // 炽白剑脊（锐利双刃菱形轮廓）
  path(bladeWrap, 'M10 -8 L508 -7 L556 0 L508 7 L10 8 Z', { fill: '#ffffff', opacity: .98 });
  path(bladeWrap, 'M10 0 L556 0', { stroke: '#fffdf2', 'stroke-width': 2.2, opacity: 1 });
  // 圣剑铭光符文环（套在光刃上）
  const runeRings = [110, 210, 320, 425].map(rx => {
    const rg = group(bladeWrap, `translate(${rx} 0) scale(.26 1)`);
    ring(rg, 28, sub, 2.0, '10 6');
    ring(rg, 36, main, 1.0, '3 9');
    return rg;
  });

  // 皇家深蓝与铸金 Excalibur 剑柄（x=-88..+10）
  path(sword, 'M-88 0 L-76 -11 L-64 -6 L-64 6 L-76 11 Z', { fill: gold, stroke: '#fff4c4', 'stroke-width': 1 });
  path(sword, 'M-79 0 L-73 -5 L-67 0 L-73 5 Z', { fill: cobalt });
  path(sword, 'M-64 -6 L-8 -5.5 L-8 5.5 L-64 6 Z', { fill: cobalt, stroke: goldDark, 'stroke-width': 1.2 });
  for (let i = 0; i < 4; i++) {
    const gx = -56 + i * 12;
    path(sword, `M${gx} -6 L${gx + 6} 6`, { stroke: gold, 'stroke-width': 2.0 });
  }
  // 展翼式直立黄金十字剑格（y=-50..+50，居中于 (0, 0)）
  path(sword, 'M-10 -50 Q2 -34 6 -12 L16 0 L6 12 Q2 34 -10 50 Q-13 32 -8 12 L-13 0 L-8 -12 Q-13 -32 -10 -50 Z',
    { fill: gold, stroke: '#fff7d4', 'stroke-width': 1.4 });
  path(sword, 'M-7 -38 L-1 -12 L5 0 L-1 12 L-7 38 L-8 10 L-8 -10 Z', { fill: cobalt, opacity: .95 });
  // 剑格星核菱晶
  path(sword, 'M-6 0 L2 -9 L10 0 L2 9 Z', { fill: '#ffffff', stroke: main, 'stroke-width': 1.4 });

  return { sword, bladeWrap, bladeAura, bladeMid, runeRings };
}

// 挥剑新月光弧（追踪剑身可见中段 r=250..355，确保整道斩弧完整落在 1280×720 视口内）
function drawSlashArc(ctx, t, main, sub) {
  const q = (t - swingStart) / (swingEnd - swingStart + .065);
  if (q <= 0 || q >= 1) return;
  const startA = -112 * Math.PI / 180;
  const curA = lerp(startA, beamAngle, ramp(0, .58, q));
  const trailA = lerp(startA, curA, ramp(.28, .95, q));
  const alpha = ramp(0, .08, q) * (1 - ramp(.58, 1, q));
  if (alpha <= .01 || curA <= trailA + .02) return;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  for (const [r, w, col, op] of [[288, 92, main, .48], [308, 48, sub, .86], [322, 18, '#ffffff', .99]]) {
    ctx.globalAlpha = alpha * op;
    ctx.strokeStyle = col;
    ctx.lineWidth = w * (1 - q * .28);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r, trailA, curA);
    ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D 同轴黄金光炮主束（从 x=+8 无缝锥冠涌出，无左端平切矩形）
function drawGoldenTorrent(ctx, t, power, surge, main, sub) {
  if (power <= .01 || surge <= .01) return;
  const len = beamLen * surge;
  const tipX = len;
  const maxW = 92 * power + 16 * Math.sin(t * 56) * power;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);

  // 1. 柔边宽幅外晕（左端从剑格柔和锥扩，右端弧形前沿）
  const outer = ctx.createLinearGradient(0, -maxW * 2.1, 0, maxW * 2.1);
  outer.addColorStop(0, 'rgba(255,200,69,0)');
  outer.addColorStop(.28, 'rgba(255,180,45,.55)');
  outer.addColorStop(.5, sub);
  outer.addColorStop(.72, 'rgba(255,180,45,.55)');
  outer.addColorStop(1, 'rgba(255,200,69,0)');
  ctx.globalAlpha = power * .68;
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(4, -22 * power);
  ctx.quadraticCurveTo(96, -maxW * 1.45, 220, -maxW * 1.78);
  ctx.lineTo(tipX, -maxW * 2.05);
  ctx.quadraticCurveTo(tipX + 72, 0, tipX, maxW * 2.05);
  ctx.lineTo(220, maxW * 1.78);
  ctx.quadraticCurveTo(96, maxW * 1.45, 4, 22 * power);
  ctx.closePath();
  ctx.fill();

  // 2. 7 道高速湍流黄金与炽白能量带（从剑尖根部平滑散开）
  for (let b = 0; b < 7; b++) {
    const phase = t * 46 + b * 1.5;
    const spread = (b - 3) * (maxW * .30);
    ctx.beginPath();
    ctx.moveTo(8, spread * .08);
    for (let s = 1; s <= 14; s++) {
      const f = s / 14;
      const dist = 8 + (len - 8) * f;
      const taper = ramp(0, .18, f);
      const wave = Math.sin(f * 10 - phase) * (5 + f * 16) * power * taper;
      ctx.lineTo(dist, spread * (.18 + f * .92) * taper + wave);
    }
    ctx.strokeStyle = b % 3 === 0 ? '#ffffff' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 3 ? 28 : 7 + (b % 2) * 6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 3 ? .98 : .76);
    ctx.stroke();
  }

  // 3. 炽白核心光枪（锥形包裹光剑，前端圆润炽亮）
  ctx.globalAlpha = power * .98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, -9 * power);
  ctx.quadraticCurveTo(100, -24 * power, 260, -28 * power);
  ctx.lineTo(tipX, -52 * power);
  ctx.quadraticCurveTo(tipX + 46, 0, tipX, 52 * power);
  ctx.lineTo(260, 28 * power);
  ctx.quadraticCurveTo(100, 24 * power, 6, 9 * power);
  ctx.closePath();
  ctx.fill();

  // 剑格前缘炽白星冠
  const cg = ctx.createRadialGradient(22, 0, 4, 22, 0, 128 * power);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(.26, sub);
  cg.addColorStop(.62, main);
  cg.addColorStop(1, 'rgba(255,200,69,0)');
  ctx.globalAlpha = power * .94;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(22, 0, 128 * power, 86 * power, 0, 0, tau); ctx.fill();

  ctx.restore();
}

// 剑口八芒星耀斑
function drawMuzzleStar(ctx, q, size, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .08, q) * (1 - q) ** 1.15;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = (i % 2 ? size * .58 : size * 1.24) * (.6 + q * .68);
    const w = (i % 2 ? 4.5 : 8) * (1 - q * .48);
    ctx.fillStyle = i % 2 ? sub : '#ffffff';
    ctx.globalAlpha = a * (i % 2 ? .76 : .98);
    ctx.beginPath();
    ctx.moveTo(0, -len); ctx.lineTo(w, 0); ctx.lineTo(0, len); ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawExcalibur(fx) {
  const { scene, svg, group, path, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const linear = (id, stops, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };
  const gold = linear('ex-gold', [[0, '#fff7cc'], [.42, main], [.78, '#c78a22'], [1, '#6e4512']], 0, 1);
  const goldDark = linear('ex-gold-d', [[0, '#8a591a'], [1, '#472a0b']], 0, 1);
  const cobalt = linear('ex-cobalt', [[0, '#2a56b5'], [.52, '#132a66'], [1, '#081230']], 0, 1);

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-ex-sky`, cx: .5, cy: .5, r: .72 });
  [[0, '#0a1228', .08], [.55, '#081022', .36], [1, '#040712', .74]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  // 尘浪贴图横向展开裁剪区（随光炮前沿同步推进）
  const wakeClipId = `${prefix}-wake-clip`;
  const wakeClip = add(defs, 'clipPath', { id: wakeClipId });
  const wakeClipRect = add(wakeClip, 'rect', { x: origin.x - 40, y: -380, width: 0, height: 760 });

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ex-sky)`, opacity: 0 });
  const sigil = group(root);
  const wakeWrap = group(root);
  wakeWrap.setAttribute('clip-path', `url(#${wakeClipId})`);

  // 001-sunwake.png 像素级对齐尖端 (0.2366w, 0.6521h) -> origin(-342, 92)
  const wakeImg = add(wakeWrap, 'image', {
    x: origin.x - wakeW * wakeApexX,
    y: origin.y - wakeH * wakeApexY,
    width: wakeW, height: wakeH, href: wakeTex
  });
  wakeImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  // 同轴圣剑与同轴 SVG 光炮芯（确保无 Canvas 的缩略图也极度震撼）
  const beamAxis = group(root, `translate(${origin.x} ${origin.y}) rotate(${beamAngleDeg})`);
  const svgBeam = group(beamAxis);
  path(svgBeam, `M8 -16 Q160 -52 ${beamLen} -108 Q${beamLen + 40} 0 ${beamLen} 108 Q160 52 8 16 Z`, { fill: main, opacity: .38 });
  path(svgBeam, `M8 -9 Q160 -28 ${beamLen} -56 L${beamLen} 56 Q160 28 8 9 Z`, { fill: sub, opacity: .82 });
  path(svgBeam, `M10 -5 L${beamLen} -28 L${beamLen} 28 L10 5 Z`, { fill: '#ffffff', opacity: .96 });

  const swordWrap = group(root);
  // 风王结界退散环（挂载在 swordWrap 内沿 +X 排列，随剑身实时倾角精准包裹！）
  const airRings = group(swordWrap);
  for (let i = 0; i < 4; i++) {
    const ag = group(airRings, `translate(${92 + i * 96} 0) scale(.26 1)`);
    ring(ag, 70 + i * 20, '#c8f7ea', 2.4, `${44 + i * 8} 18`);
    ring(ag, 96 + i * 18, '#86e2d1', 1.2, '16 14 4 14');
  }
  const { bladeWrap, bladeAura, bladeMid, runeRings } = makeLightSword(fx, swordWrap, gold, goldDark, cobalt);

  // 圣剑术式环（围绕垂直圣剑展开）
  ring(sigil, 138, main, 1.5, '30 12 4 12');
  ring(sigil, 174, sub, 1.0, '5 10');
  ring(sigil, 214, main, .75, '56 14');

  const muzzleGlint = group(beamAxis);
  glint(muzzleGlint, 18, 0, 58, '#ffffff');
  muzzleGlint.setAttribute('opacity', '0');

  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fffdf2', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const { sx, sy } = shake(t);
    const sp = swordPose(t);
    const enter = pulse(t, 0, .20, .86, 1);
    const gather = pulse(t, .08, .22, swingStart, swingEnd + .01);
    const charge = ramp(.06, .48, t) * (1 - ramp(swingStart, swingEnd + .02, t));
    const firePower = pulse(t, fireStart, fireStart + .035, fireEnd - .05, fireEnd + .07);
    const surge = ramp(fireStart, fireStart + .085, t);
    const afterDust = pulse(t, fireEnd - .04, fireEnd + .04, .88, 1);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 实时锁定剑身中段的柔和圣光底晕与蓄光鞘
    const midX = sp.hx + sp.cos * (sp.bladeLen * .46);
    const midY = sp.hy + sp.sin * (sp.bladeLen * .46);
    light(back, midX, midY, 240, 320, enter * (1 - ramp(swingStart, swingEnd, t)) * .46 + charge * .34, true);
    drawBladeCharge(front, sp, t, charge, main, sub);

    // 挥剑新月光弧
    drawSlashArc(front, t, main, sub);

    if (firePower > 0) {
      light(back, 160, 22, 620, 220, firePower * .62, false);
      drawGoldenTorrent(front, t, firePower, surge, main, sub);

      // 沿同轴光炮推进的 6 道马赫冲击环
      front.save();
      front.translate(origin.x, origin.y);
      front.rotate(beamAngle);
      for (let m = 0; m < 6; m++) {
        const mq = ((t - fireStart - m * .04) % .22) / .22;
        if (t < fireStart + m * .04 || mq <= 0 || mq >= 1) continue;
        const dist = 36 + mq * Math.max(80, beamLen * surge * .88);
        const ry = (54 + mq * 130) * firePower;
        front.globalAlpha = (1 - mq) * firePower * .88;
        front.strokeStyle = m % 2 ? '#ffffff' : sub;
        front.lineWidth = (4.8 - mq * 2.8);
        front.beginPath();
        front.ellipse(dist, 0, ry * .22, ry, 0, 0, tau);
        front.stroke();
      }
      front.restore();

      drawMuzzleStar(front, (t - fireStart) / .24, 224, main, sub);
    }

    // 粒子池：直汇实时剑刃的星光流 / 奔流飞屑 / 贴地暖尘
    const nx = -sp.sin, ny = sp.cos;
    for (const { i, u, v, w, z } of pool) {
      if (i % 3 === 0) {
        if (gather <= 0) continue;
        // 每颗星光瞄准实时旋转剑脊上的固定点 s，从垂直两侧直接压缩撞入剑刃！
        const q = (t * (1.45 + w * 1.15) + z) % 1;
        const side = v > .5 ? 1 : -1;
        const sTarget = 26 + u * (sp.bladeLen * .90);
        const sCur = sTarget + (1 - q) * (z - .5) * 90;
        const dist = (1 - q ** .72) * (120 + 360 * w);
        const px = sp.hx + sp.cos * sCur + nx * (side * dist);
        const py = sp.hy + sp.sin * sCur + ny * (side * dist);
        const tailLen = (14 + 42 * (1 - q * .5)) * (.55 + .6 * charge);
        // 拖尾指向外侧（远离剑刃），确保亮头飞向剑脊！
        const tx = nx * side * tailLen + sp.cos * (-(z - .5) * 14 * (1 - q));
        const ty = ny * side * tailLen + sp.sin * (-(z - .5) * 14 * (1 - q));
        spark(px, py, tx, ty, 1.15 + z * 2.1,
          Math.sin(q * Math.PI) * gather * (.56 + .44 * w), z > .30 || q > .65);
      } else if (i % 3 === 1) {
        if (firePower <= 0) continue;
        const prog = (t * (3.2 + u * 2.4) + v) % 1;
        const dist = prog * beamLen * surge;
        const offY = (w - .5) * (160 + prog * 210);
        const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
        const px = origin.x + dist * cs - offY * sn;
        const py = origin.y + dist * sn + offY * cs;
        const streak = 28 + z * 58;
        spark(px, py, -cs * streak, -sn * streak, 1.2 + z * 2.2,
          Math.sin(prog * Math.PI) * firePower * .94, w > .38);
      } else if (afterDust > 0) {
        const px = origin.x + 90 + u * 990 + t * 58 * w;
        const py = origin.y + 42 - v * 210 + Math.sin(t * 7 + z * 9) * 18;
        spark(px, py, -16 * w, -4 * u, 1.0 + z * 1.5, afterDust * (.28 + .42 * w), w > .46);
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

    // 风王结界解封环（已置于 swordWrap 内，随剑身同步旋转；此处控制沿刃展散）
    const airOpen = ramp(0, .38, t);
    put(airRings, `scale(${.85 + .18 * airOpen} ${.65 + .95 * airOpen})`,
      pulse(t, .01, .14, .34, .49) * .84);

    // 剑周术式环锁定在实时剑柄/下刃轴线上
    const sigShrink = 1 - .28 * pulse(t, .40, .46, .50, .56);
    const sigX = sp.hx + sp.cos * 85;
    const sigY = sp.hy + sp.sin * 85;
    put(sigil, `translate(${sigX} ${sigY}) rotate(${t * 42}) scale(${(.65 + .35 * enter) * sigShrink})`,
      pulse(t, .06, .20, .64, .80) * .68);

    // 光剑姿态：直立(-90°) → 后仰(-108°) → 劈落至 EXACT -7.5° 且剑柄 EXACT (origin.x, origin.y)
    const swordVis = pulse(t, .02, .14, .75, .86) * fadeOut;
    put(swordWrap, `translate(${sp.hx} ${sp.hy}) rotate(${sp.deg})`, swordVis);

    // 剑身拔起拉长，解放时无缝融入光炮
    put(bladeWrap, `scale(${sp.bladeScale} ${1 + .28 * firePower})`, 1 - .35 * firePower);
    bladeAura.setAttribute('opacity', (.34 + .42 * pulse(t, .22, .46, .52, .72)).toFixed(3));
    bladeMid.setAttribute('opacity', (.82 + .18 * enter).toFixed(3));
    runeRings.forEach((rg, idx) => {
      put(rg, `translate(${110 + idx * 105 + Math.sin(t * 8 + idx) * 6} 0) scale(.26 ${.85 + .22 * Math.sin(t * 14 + idx)})`,
        pulse(t, .08, .22, swingStart, swingEnd) * .9);
    });

    // 同轴 SVG 光炮（缩略图与仅 SVG 模式下同样清晰利落）
    put(svgBeam, `scale(${surge} ${.55 + .45 * firePower})`, firePower * .92);

    // 001-sunwake.png 尘浪随光炮前沿同步揭开，光束收束后留暖尘余韵
    wakeClipRect.setAttribute('width', (surge * 1060).toFixed(1));
    put(wakeWrap, `translate(0 0)`, ramp(fireStart + .005, fireStart + .05, t) * (1 - ramp(.84, .99, t)));

    // 剑口轻巧星芒（不遮挡黄金剑格）
    const mg = pulse(t, fireStart - .005, fireStart + .025, fireEnd - .06, fireEnd + .04) * .72;
    put(muzzleGlint, `translate(18 0) scale(${.45 + .65 * ramp(fireStart, fireStart + .10, t)}) rotate(${t * 16})`, mg);

    // 短促高潮白闪（在 0.585 前干净收束，确保 0.62「解放」画面极度通透）
    const flash = pulse(t, .545, .556, .564, .586);
    whiteout.setAttribute('opacity', (flash * .74).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
