import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 159A · U-奥尔加玛丽（地球总统侧面） · 既已过去的人理之终（Planet OlgaMarie）
// 7.4s 星球总统降临四幕重制（配新绘 159-globe.png，彻底移除塑料巨环与贯穿字幕的平直光条）：
// 1. 0.00–0.28 深空星海与阿尼姆斯菲亚天球卡尺仪：Canvas 2D 星云微光，多重黄金天球观测刻度环精准锁向中央。
// 2. 0.18–0.54 迦勒底亚斯行星镇压与前后分层 3D 轨道：159-globe.png 伴随蓝白瑞利大气散射光晕沉降于 (0,-38)，黄金倾斜轨道环严格分“背半环/前半环”真实绕行地球！
// 3. 0.54–0.82 引力透镜耀斑与星光审判锥柱：赤道绽放相对论金白引力透镜弧，南极下方轰落锥形行星神罚光柱至审判平面 y=154（严格避开字幕！），激起 6 重倾斜黄金马赫环、行星级冲击波与重度震屏。
// 4. 0.82–1.00 光柱收归星球：天球仪缓停余韵。
const globeTex = new URL('../media/159-globe.png', import.meta.url).href;
const defaults = { id: 'olga_planet_olga', mainColor: '#3CC8FF', subColor: '#FFE09E', durationMs: 7400 };

const tau = Math.PI * 2;
const globePos = { x: 0, y: -38 };
const impactY = 154;
const fireStart = 0.54;
const fireEnd = 0.82;

// 159-globe.png (960×960) 实测：球心 (480,480)，球半径 360px
const globeSize = 376;
const globeR = globeSize * (360 / 960); // 141px

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawPlanetOlga);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < fireStart) {
    amp = 2.0 * ramp(0.48, fireStart, t);
  }
  if (t >= fireStart && t < fireStart + 0.24) {
    amp = 15.0 * (1 - (t - fireStart) / 0.24) ** 1.45;
  } else if (t >= fireStart + 0.04 && t < fireEnd) {
    amp = 3.2 * pulse(t, fireStart + 0.04, fireStart + 0.09, fireEnd - 0.05, fireEnd);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 248) * 0.62 + Math.sin(t * 395 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 214 + 0.7) * 0.58 + Math.sin(t * 337 + 2.2) * 0.42) * amp
  };
}

// 阿尼姆斯菲亚黄金天球观测仪与星图节点
function makeAstrolabe(fx, parent, defs, prefix, main, sub) {
  const { group, path, ring, add } = fx;
  const goldG = add(defs, 'linearGradient', { id: `${prefix}-olg-gold-g`, x1: '0', y1: '0', x2: '1', y2: '1' });
  for (const [o, c] of [[0, '#FFF7CC'], [0.45, '#F5C45A'], [0.8, '#9A6818'], [1, '#FFE8A6']]) {
    add(goldG, 'stop', { offset: o, 'stop-color': c });
  }
  const gold = `url(#${prefix}-olg-gold-g)`;
  const g = group(parent, `translate(${globePos.x} ${globePos.y})`);

  const outer = group(g);
  ring(outer, 272, gold, 1.8, '58 14 8 14');
  ring(outer, 250, main, 1.5, '6 10');
  ring(outer, 224, gold, 2.2);
  for (let i = 0; i < 36; i++) {
    const major = i % 3 === 0;
    add(group(outer, `rotate(${i * 10})`), 'line', {
      x1: 0, y1: -224, x2: 0, y2: major ? -246 : -234,
      stroke: major ? gold : main, 'stroke-width': major ? 1.8 : 0.85, opacity: major ? 0.9 : 0.45
    });
  }
  // 星座卡尺菱标
  for (let i = 0; i < 8; i++) {
    path(group(outer, `rotate(${i * 45})`), 'M0 -284 L5 -272 L0 -260 L-5 -272Z', {
      fill: i % 2 ? '#FFFFFF' : sub, stroke: gold, 'stroke-width': 0.8
    });
  }

  const inner = group(g);
  ring(inner, 186, '#FFFFFF', 0.9, '3 10');
  ring(inner, 166, main, 1.3, '28 12');
  return { g, outer, inner };
}

// Canvas 2D：3D 前后分层倾斜黄金轨道环（back 半环在球后，front 半环在球前！）
function drawSplitOrbit(ctx, cx, cy, rx, ry, rotDeg, isFront, t, speed, alpha, col, nodeCol) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotDeg * Math.PI / 180);
  const a0 = isFront ? 0 : Math.PI;
  const a1 = isFront ? Math.PI : tau;

  // 外辉光轨
  ctx.globalAlpha = alpha * (isFront ? 0.52 : 0.28);
  ctx.strokeStyle = col;
  ctx.lineWidth = isFront ? 5.2 : 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
  ctx.stroke();

  // 锐利金线
  ctx.globalAlpha = alpha * (isFront ? 0.95 : 0.58);
  ctx.strokeStyle = isFront ? '#FFF3C4' : col;
  ctx.lineWidth = isFront ? 2.0 : 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
  ctx.stroke();

  // 绕行微星节点（严格判断前/后半椭圆）
  for (let k = 0; k < 2; k++) {
    const theta = ((t * speed + k * Math.PI) % tau + tau) % tau;
    const onFront = theta >= 0 && theta <= Math.PI;
    if (onFront !== isFront) continue;
    const px = Math.cos(theta) * rx;
    const py = Math.sin(theta) * ry;
    const ng = ctx.createRadialGradient(px, py, 0, px, py, 14);
    ng.addColorStop(0, '#FFFFFF');
    ng.addColorStop(0.4, nodeCol);
    ng.addColorStop(1, 'rgba(255,224,158,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ng;
    ctx.beginPath(); ctx.arc(px, py, 14, 0, tau); ctx.fill();
  }
  ctx.restore();
}

// Canvas 2D：瑞利散射大气圈 + 相对论赤道引力透镜耀斑
function drawAtmosphereAndLens(ctx, cx, cy, r, lensPow, main, sub) {
  ctx.save();
  // 大气蓝白散射光冕
  const ag = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, r * 1.24);
  ag.addColorStop(0, 'rgba(60,200,255,0)');
  ag.addColorStop(0.36, 'rgba(90,214,255,0.46)');
  ag.addColorStop(0.56, 'rgba(255,248,214,0.52)');
  ag.addColorStop(1, 'rgba(60,200,255,0)');
  ctx.fillStyle = ag;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.24, 0, tau); ctx.fill();

  // 爆发期横向引力透镜弧光
  if (lensPow > 0.02) {
    const lg = ctx.createLinearGradient(cx - 480, cy, cx + 480, cy);
    lg.addColorStop(0, 'rgba(60,200,255,0)');
    lg.addColorStop(0.35, main);
    lg.addColorStop(0.5, '#FFFFFF');
    lg.addColorStop(0.65, sub);
    lg.addColorStop(1, 'rgba(255,224,158,0)');
    ctx.globalAlpha = lensPow * 0.86;
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 480 * lensPow, 10 + 18 * lensPow, 0, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

// Canvas 2D：锥形行星星光神罚光柱（止于审判平面 impactY=154，绝不压字幕！）
function drawPlanetaryDescentBeam(ctx, t, power, surge, main, sub) {
  if (power <= 0.01 || surge <= 0.01) return;
  const startY = globePos.y + globeR * 0.62;
  const len = (impactY - startY) * surge;
  const maxW = 72 * power + 16 * Math.sin(t * 58) * power;

  ctx.save();
  ctx.translate(globePos.x, startY);

  // 宽幅苍蓝炽金羽晕
  const og = ctx.createLinearGradient(-maxW * 2.3, 0, maxW * 2.3, 0);
  og.addColorStop(0, 'rgba(60,200,255,0)');
  og.addColorStop(0.24, 'rgba(60,200,255,0.48)');
  og.addColorStop(0.42, sub);
  og.addColorStop(0.5, '#FFFFFF');
  og.addColorStop(0.58, sub);
  og.addColorStop(0.76, 'rgba(60,200,255,0.48)');
  og.addColorStop(1, 'rgba(60,200,255,0)');
  ctx.globalAlpha = power * 0.82;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(-maxW * 0.65, -24);
  ctx.quadraticCurveTo(-maxW * 1.4, len * 0.45, -maxW * 2.25, len);
  ctx.lineTo(maxW * 2.25, len);
  ctx.quadraticCurveTo(maxW * 1.4, len * 0.45, maxW * 0.65, -24);
  ctx.closePath();
  ctx.fill();

  // 7 条湍流螺旋光脉
  for (let b = 0; b < 7; b++) {
    const phase = t * 44 + b * 1.4;
    const sp = (b - 3) * (maxW * 0.28);
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const y = f * len;
      const x = sp * (0.45 + f * 0.9) + Math.sin(f * 8 - phase) * (8 + f * 18) * power;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 3 ? '#FFFFFF' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 3 ? 22 : 6 + (b % 2) * 5) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 3 ? 0.98 : 0.72);
    ctx.stroke();
  }

  // 炽白核心锥柱（适度收细，保留蓝金光带层次）
  ctx.globalAlpha = power * 0.88;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-7 * power, -10);
  ctx.lineTo(-16 * power, len);
  ctx.lineTo(16 * power, len);
  ctx.lineTo(7 * power, -10);
  ctx.closePath();
  ctx.fill();

  // 6 道下冲黄金透视马赫环
  for (let m = 0; m < 6; m++) {
    const mq = ((t - fireStart - m * 0.032) % 0.19) / 0.19;
    if (t < fireStart + m * 0.032 || mq <= 0 || mq >= 1) continue;
    const my = mq * len;
    const rx = (48 + mq * 138) * power;
    ctx.globalAlpha = (1 - mq) * power * 0.92;
    ctx.strokeStyle = m % 2 === 0 ? '#FFFFFF' : sub;
    ctx.lineWidth = Math.max(0.8, 4.0 - mq * 2.4);
    ctx.beginPath(); ctx.ellipse(0, my, rx, rx * 0.22, 0, 0, tau); ctx.stroke();
  }
  ctx.restore();
}

function drawPlanetOlga(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-olg-bg-g`, cx: '50%', cy: '44%', r: '78%' });
  for (const [o, c, a] of [[0, '#132C5C', 0.14], [0.54, '#07122B', 0.44], [1, '#02040C', 0.84]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-olg-bg-g)` });

  // 阿尼姆斯菲亚天球卡尺仪
  const astro = makeAstrolabe(fx, root, defs, prefix, main, sub);

  // ★ 完整微缩地球行星核 159-globe.png（处于前后分层 3D 轨道环正中！）
  const globeWrap = group(root, `translate(${globePos.x} ${globePos.y})`);
  const globeHalo = halo(globeWrap, 240, 240, 0.5);
  const globeImg = add(globeWrap, 'image', {
    href: globeTex, x: -globeSize / 2, y: -globeSize / 2, width: globeSize, height: globeSize,
    preserveAspectRatio: 'xMidYMid meet'
  });
  globeImg.onerror = () => opts.onTextureError?.();

  // 核心星芒与双帧金白闪
  const coreStar = glint(root, globePos.x, globePos.y, 240, '#FFFFFF');
  const groundHalo = halo(root, 290, 110, 0);
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0F9FF', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 深空微尘星海
    for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
      const p = pool[i];
      const ang = p.a + t * 0.18;
      const rad = 180 + p.u * 460;
      light(back, Math.cos(ang) * rad * 1.25, Math.sin(ang) * rad * 0.72, 2.5 + p.w * 5.2, 2.5 + p.w * 5.2, env * 0.32 * (0.5 + 0.5 * Math.sin(t * 5 + i)), i % 3 === 0);
    }

    // 天球卡尺仪
    put(astro.g, `translate(${globePos.x} ${globePos.y}) scale(${lerp(1.24, 0.98, ramp(0.06, 0.54, t))})`, env * 0.92);
    put(astro.outer, `rotate(${t * 20})`);
    put(astro.inner, `rotate(${-t * 36})`);

    // 3D 分层轨道后半环（在球体之后）
    const orbitOp = pulse(t, 0.18, 0.36, 0.80, 0.95);
    const squeeze = lerp(1.0, 0.84, pulse(t, 0.44, 0.54, 0.62, 0.76));
    drawSplitOrbit(back, globePos.x, globePos.y, 268 * squeeze, 68 * squeeze, -16, false, t, 1.5, orbitOp, sub, main);
    drawSplitOrbit(back, globePos.x, globePos.y, 242 * squeeze, 58 * squeeze, 22, false, t, -1.9, orbitOp, main, sub);

    // 地球核沉降微旋
    const gIn = easeOutCubic(clamp((t - 0.08) / 0.28));
    const gOut = 1 - ramp(0.85, 0.99, t);
    const gSc = lerp(0.58, 1.0, gIn) * (1 + 0.06 * pulse(t, fireStart, fireStart + 0.08, 0.72, 0.86));
    put(globeWrap, `translate(${globePos.x} ${globePos.y}) scale(${gSc}) rotate(${t * 10})`, gIn * gOut);
    globeHalo.setAttribute('opacity', lerp(0.32, 0.92, pulse(t, 0.42, 0.58, 0.72, 0.88)));

    // 3D 分层轨道前半环（在球体之前）+ 瑞利大气层与赤道引力透镜弧
    const lensPow = pulse(t, 0.48, fireStart + 0.04, 0.72, 0.84);
    drawAtmosphereAndLens(front, globePos.x, globePos.y, globeR * gSc, lensPow, main, sub);
    drawSplitOrbit(front, globePos.x, globePos.y, 268 * squeeze, 68 * squeeze, -16, true, t, 1.5, orbitOp, sub, main);
    drawSplitOrbit(front, globePos.x, globePos.y, 242 * squeeze, 58 * squeeze, 22, true, t, -1.9, orbitOp, main, sub);

    // 第三幕：星光神罚光柱（止于 y=154）
    const bSurge = easeOutCubic(clamp((t - fireStart) / 0.05));
    const bPow = pulse(t, fireStart, fireStart + 0.03, fireEnd - 0.12, fireEnd + 0.04);
    drawPlanetaryDescentBeam(front, t, bPow, bSurge, main, sub);

    // 审判落点穹顶与透视行星冲击波
    if (bPow > 0.04) {
      const dg = front.createRadialGradient(0, impactY, 6, 0, impactY, 195 * bPow);
      dg.addColorStop(0, '#FFFFFF');
      dg.addColorStop(0.26, 'rgba(255,224,158,0.68)');
      dg.addColorStop(0.64, 'rgba(60,200,255,0.32)');
      dg.addColorStop(1, 'rgba(60,200,255,0)');
      front.save();
      front.globalAlpha = bPow * 0.56;
      front.fillStyle = dg;
      front.beginPath();
      front.ellipse(0, impactY, 235 * bPow, 96 * bPow, 0, Math.PI, tau);
      front.closePath();
      front.fill();
      front.restore();
    }
    for (let k = 0; k < 3; k++) {
      const rq = (t - (fireStart + 0.02 + k * 0.045)) / 0.30;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.3 * 0.88;
        front.strokeStyle = k === 0 ? '#FFFFFF' : sub;
        front.lineWidth = Math.max(0.8, (1 - rq) * 5.2);
        front.beginPath();
        front.ellipse(0, impactY, lerp(48, 490 + k * 65, easeOutCubic(rq)), lerp(10, 92 + k * 14, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    put(groundHalo, `translate(0 ${impactY})`);
    groundHalo.setAttribute('opacity', bPow * 0.78);
    put(coreStar, `translate(${globePos.x} ${globePos.y}) scale(${lerp(0.2, 1.48, bPow)}) rotate(${t * 28})`, bPow * 0.94);
    flash.setAttribute('opacity', (t >= fireStart && t < fireStart + 0.024) ? 0.50 : 0);

    // 爆发星爆射线
    if (t >= fireStart && t < 0.94) {
      const q = (t - fireStart) / 0.40;
      for (let i = 0; i < Math.floor(pool.length * 0.56); i++) {
        const p = pool[i];
        const r = (40 + p.u * 520) * q ** 0.72;
        spark(globePos.x + p.c * r * 1.24, globePos.y + p.s * r * 0.82, -p.c * 30, -p.s * 20, 1.2 + p.w * 2.3, (1 - q) * 0.85, i % 2 === 0);
      }
    }
  });
  return pass;
}
