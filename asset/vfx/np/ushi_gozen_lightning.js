import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 丑御前 · 牛王招雷·天网恢恢（Goou Shourai）
// 6.6s 五拍编排：黑紫雷云压城，牛鬼角影与雷太鼓法阵旋开，十二道金紫分叉天雷编织雷电天网
// 1. 0.00–0.22 雷云压城：黑紫厚云压顶，巨型牛鬼弯角与双瞳自云层浮现
// 2. 0.22–0.46 雷太鼓旋阵：八面三巴雷太鼓环绕天穹旋开，紫金静电丝自地面倒吸
// 3. 0.46–0.51 寂静凝雷：雷云死寂，太鼓骤锁，双角间炸开锋利金白交叉电光
// 4. 0.51–0.84 天网恢恢：十二道粗暴金紫分叉天雷接连劈落，交织横纵雷网撕裂大地
// 5. 0.84–1.00 焦土余电：细碎紫弧渐灭，臭氧星火缓散
const defaults = {
  id: 'ushi_gozen_lightning',
  mainColor: '#A855FF',
  subColor: '#FFEC78',
  durationMs: 6600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGoou);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.51) {
    amp = 3.0 * ramp(0.46, 0.51, t);
  } else if (t >= 0.51 && t < 0.82) {
    // 多道雷击叠加脉冲震颤
    const env = 1 - (t - 0.51) / 0.31;
    const slam = 0.55 + 0.45 * Math.abs(Math.sin((t - 0.51) * 76));
    amp = 18.5 * env * slam;
  } else if (t >= 0.82 && t < 0.90) {
    amp = 2.8 * (1 - ramp(0.82, 0.90, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 292) * 0.55 + Math.cos(t * 450 + 0.5) * 0.45) * amp,
    sy: (Math.cos(t * 336 + 1.0) * 0.55 + Math.sin(t * 488 + 1.7) * 0.45) * amp * 1.15
  };
}

// 确定性分叉闪电路径生成器
function buildBoltPaths(rand, x0, y0, x1, y1, segs, jitter) {
  const pts = [{ x: x0, y: y0 }];
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    pts.push({
      x: lerp(x0, x1, f) + (rand() - 0.5) * jitter * (1 - Math.abs(f - 0.5) * 0.4),
      y: lerp(y0, y1, f) + (rand() - 0.5) * 14
    });
  }
  pts.push({ x: x1, y: y1 });
  const mainD = 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L');
  const branches = [];
  for (let b = 0; b < 3; b++) {
    const idx = Math.floor(2 + rand() * (segs - 3));
    const start = pts[idx];
    const dir = rand() < 0.5 ? -1 : 1;
    let bx = start.x;
    let by = start.y;
    const bPts = [`${bx.toFixed(1)} ${by.toFixed(1)}`];
    for (let s = 0; s < 3; s++) {
      bx += dir * (28 + rand() * 54);
      by += 32 + rand() * 54;
      bPts.push(`${bx.toFixed(1)} ${by.toFixed(1)}`);
    }
    branches.push('M' + bPts.join(' L'));
  }
  return { mainD, branches };
}

function drawGoou(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 黑紫雷云天穹渐变
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '28%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#2B0E4D', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#10041E', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#05010B', 'stop-opacity': 0.99 });

  const groundGrad = add(defs, 'linearGradient', { id: `${prefix}-ground`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(groundGrad, 'stop', { offset: '0%', 'stop-color': '#1D0936', 'stop-opacity': 0.9 });
  add(groundGrad, 'stop', { offset: '100%', 'stop-color': '#05010A', 'stop-opacity': 0.98 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 压城雷云轮廓
  const cloudsTop = group(root);
  path(cloudsTop, 'M-740 -420 L740 -420 L740 -145 Q590 -90 450 -145 Q310 -75 160 -130 Q0 -55 -165 -130 Q-320 -75 -470 -140 Q-610 -90 -740 -145Z', {
    fill: '#0A0314', stroke: '#4A1F7D', 'stroke-width': 2.4
  });
  path(cloudsTop, 'M-740 -360 L740 -360 L740 -210 Q560 -150 380 -210 Q180 -135 0 -205 Q-200 -140 -390 -205 Q-570 -150 -740 -215Z', {
    fill: '#18082E', opacity: 0.88
  });

  // 地面暗影与焦裂
  const groundY = 212;
  const ground = add(root, 'rect', { x: -720, y: groundY, width: 1440, height: 220, fill: `url(#${prefix}-ground)`, opacity: 0 });
  const groundGlow = halo(root, 620, 72, 0);
  put(groundGlow, `translate(0 ${groundY})`);

  // 巨型牛鬼角影＆雷目
  const demonGroup = group(root);
  // 左牛角
  path(demonGroup, 'M-68 -95 Q-180 -95 -275 -195 Q-325 -265 -260 -325 Q-270 -245 -195 -195 Q-120 -150 -48 -148Z', {
    fill: '#07010E', stroke: main, 'stroke-width': 3.2
  });
  // 右牛角
  path(demonGroup, 'M68 -95 Q180 -95 275 -195 Q325 -265 260 -325 Q270 -245 195 -195 Q120 -150 48 -148Z', {
    fill: '#07010E', stroke: main, 'stroke-width': 3.2
  });
  // 额冠雷纹
  path(demonGroup, 'M-52 -140 L0 -210 L52 -140 L0 -158Z', { fill: '#120424', stroke: sub, 'stroke-width': 2.0 });
  // 燃烧金瞳
  add(demonGroup, 'polygon', { points: '-86,-110 -34,-94 -46,-82 -78,-94', fill: sub });
  add(demonGroup, 'polygon', { points: '86,-110 34,-94 46,-82 78,-94', fill: sub });

  // Beat 2: 雷太鼓法阵（8面太鼓环绕三巴印记）
  const drumRingGroup = group(root);
  add(drumRingGroup, 'circle', { r: 196, stroke: main, 'stroke-width': 4.5, opacity: 0.78 });
  add(drumRingGroup, 'circle', { r: 184, stroke: sub, 'stroke-width': 1.8, 'stroke-dasharray': '14 8', opacity: 0.85 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau;
    const dx = Math.cos(a) * 196;
    const dy = Math.sin(a) * 196;
    const dg = group(drumRingGroup, `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
    add(dg, 'circle', { r: 28, fill: '#1A062E', stroke: sub, 'stroke-width': 3.2 });
    add(dg, 'circle', { r: 21, fill: '#0A0214', stroke: main, 'stroke-width': 1.8 });
    // 三つ巴简化弧纹
    for (let k = 0; k < 3; k++) {
      const ka = (k / 3) * tau;
      const kx = Math.cos(ka) * 8;
      const ky = Math.sin(ka) * 8;
      add(dg, 'circle', { cx: kx.toFixed(1), cy: ky.toFixed(1), r: 4.5, fill: sub });
      path(dg, `M${kx.toFixed(1)} ${ky.toFixed(1)} Q${(Math.cos(ka + 1.1) * 14).toFixed(1)} ${(Math.sin(ka + 1.1) * 14).toFixed(1)} ${(Math.cos(ka + 1.7) * 6).toFixed(1)} ${(Math.sin(ka + 1.7) * 6).toFixed(1)}`, {
        stroke: sub, 'stroke-width': 2.2, 'stroke-linecap': 'round'
      });
    }
  }

  // Beat 3: 双角间蓄雷星芒
  const chargeGlint = glint(root, 0, -148, 1.0, '#FFFFFF');
  chargeGlint.setAttribute('opacity', 0);

  // Beat 4: 十二道粗暴金紫分叉天雷（确定性生成）
  const rand = randomSource(opts.seed ?? 7712);
  const boltGroup = group(root);
  const bolts = Array.from({ length: 12 }, (_, i) => {
    const targetX = -560 + i * (1120 / 11) + (rand() - 0.5) * 38;
    const startX = targetX * 0.65 + (rand() - 0.5) * 90;
    const { mainD, branches } = buildBoltPaths(rand, startX, -320, targetX, groundY + 12, 9, 68);
    const g = group(boltGroup);
    const outer = path(g, mainD, { stroke: main, 'stroke-width': 18, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.72 });
    const mid = path(g, mainD, { stroke: sub, 'stroke-width': 7.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.96 });
    const core = path(g, mainD, { stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    branches.forEach((bd) => {
      path(g, bd, { stroke: main, 'stroke-width': 6.5, 'stroke-linejoin': 'round', opacity: 0.75 });
      path(g, bd, { stroke: sub, 'stroke-width': 2.2, 'stroke-linejoin': 'round', opacity: 0.95 });
    });
    const imp = add(g, 'ellipse', { cx: targetX.toFixed(1), cy: groundY, rx: 46, ry: 12, fill: sub, opacity: 0.85 });
    return { g, outer, mid, core, imp, targetX, delay: 0.51 + i * 0.017 };
  });

  // 天网恢恢：交错横斜雷电锁链网格
  const netGroup = group(root);
  for (let row = 0; row < 4; row++) {
    const y = -180 + row * 112;
    const pts = [];
    for (let c = 0; c <= 12; c++) {
      pts.push(`${(-640 + c * (1280 / 12)).toFixed(1)} ${(y + (rand() - 0.5) * 28).toFixed(1)}`);
    }
    const d = 'M' + pts.join(' L');
    path(netGroup, d, { stroke: main, 'stroke-width': 8, opacity: 0.65 });
    path(netGroup, d, { stroke: sub, 'stroke-width': 2.6, opacity: 0.95 });
  }

  // 雷击强闪
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#F3E8FF', opacity: 0 });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    ground.setAttribute('opacity', (bgOp * 0.95).toFixed(3));

    const cloudIn = easeOutCubic(ramp(0, 0.22, t));
    const cloudFade = 1 - ramp(0.86, 1, t);
    put(cloudsTop, `translate(0 ${lerp(-140, 0, cloudIn).toFixed(1)})`, (cloudIn * cloudFade).toFixed(3));

    // 牛鬼角影显现
    const demonIn = easeOutCubic(ramp(0.08, 0.28, t));
    const demonFade = 1 - ramp(0.80, 0.94, t);
    const demonScale = lerp(0.82, 1.12, demonIn) + ramp(0.51, 0.72, t) * 0.1;
    put(demonGroup, `translate(0 ${lerp(-60, 0, demonIn).toFixed(1)}) scale(${demonScale.toFixed(3)})`, (demonIn * demonFade * 0.95).toFixed(3));

    // 雷太鼓法阵旋开
    const ringIn = easeOutCubic(ramp(0.20, 0.36, t));
    const ringFade = 1 - ramp(0.78, 0.92, t);
    const ringRot = t * 55 + ramp(0.51, 0.75, t) * 90;
    put(drumRingGroup, `translate(0 -92) scale(${lerp(0.35, 1.0, ringIn).toFixed(3)}) rotate(${ringRot.toFixed(1)})`, (ringIn * ringFade).toFixed(3));

    // Beat 3 双角蓄雷星芒
    const cgOp = pulse(t, 0.455, 0.495, 0.525, 0.555);
    put(chargeGlint, `translate(0 -148) scale(${lerp(20, 175, cgOp).toFixed(1)}) rotate(${(t * 140).toFixed(1)})`, (cgOp * 0.98).toFixed(3));

    // Beat 4 十二道天雷劈落
    let flashPeak = 0;
    bolts.forEach((b, idx) => {
      const q = (t - b.delay) / 0.22;
      if (q <= 0 || q >= 1) {
        b.g.setAttribute('opacity', '0');
        return;
      }
      const strike = ramp(0, 0.08, q) * (1 - ramp(0.32, 1, q));
      const flicker = 0.72 + 0.28 * Math.sin(t * 180 + idx * 2.1);
      b.g.setAttribute('opacity', (strike * flicker).toFixed(3));
      b.imp.setAttribute('rx', (28 + q * 82).toFixed(1));
      if (q > 0 && q < 0.09) flashPeak = Math.max(flashPeak, 0.36 * (1 - q / 0.09));
    });

    // 天网恢恢横网连接
    const netOp = pulse(t, 0.56, 0.63, 0.76, 0.88);
    const netFlick = 0.78 + 0.22 * Math.sin(t * 140);
    netGroup.setAttribute('opacity', (netOp * netFlick).toFixed(3));

    groundGlow.setAttribute('opacity', (pulse(t, 0.48, 0.58, 0.76, 0.94) * 0.88).toFixed(3));
    flash.setAttribute('opacity', flashPeak.toFixed(3));

    // 叠加辉光粒子：升腾静电 → 爆裂电火花 → 臭氧残火
    if (t >= 0.16 && t < 0.51) {
      const charge = ramp(0.16, 0.48, t);
      for (let i = 0; i < Math.floor(pool.length * 0.38); i++) {
        const p = pool[i];
        const f = ((t * 1.9 + p.u) % 1);
        const x = (p.u - 0.5) * 980;
        const y = groundY - f * 480;
        spark(x, y, (p.w - 0.5) * 16, -24 - p.z * 28, 0.9 + p.z * 1.6, charge * (1 - f) * 0.78, i % 3 === 0);
      }
    } else if (t >= 0.51 && t < 0.86) {
      const storm = pulse(t, 0.51, 0.55, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.72); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160 + Math.sin(t * 48 + i) * 18;
        const y = -280 + ((t - 0.51) * 1480 + p.v * 520) % 510;
        spark(x, y, (p.w - 0.5) * 24, 48 + p.z * 68, 1.0 + p.z * 2.2, storm * 0.88, i % 2 === 0);
      }
      light(back, 0, -90, 520, 260, storm * 0.42, false);
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1000;
        const y = groundY - ((t - 0.84) * 380 + p.v * 260) % 360;
        light(front, x, y, 2.5 + p.w * 4.8, 2.5 + p.w * 4.8, emb * 0.42, i % 2 === 0);
      }
    }
  });
}
