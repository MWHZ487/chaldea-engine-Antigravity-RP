import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 159B · U-奥尔加玛丽（四分相侧面） · 既已过去的人理之终·四分相（Planet OlgaMarie / Four Quadrants）
// 7.6s 宇宙四元重构演出（复用 159-globe.png 四扇区错位张开，彻底移除 4 条平直色棍与生硬 L 框！）：
// 1. 0.00–0.24 完整地球与阿尼姆斯菲亚十字星标：玫瑰金与天青精密观测环环绕微缩地球，纤细渐细激光准线横纵扫切。
// 2. 0.24–0.54 四象限裂解张开：TL（水 #3CC8FF）/ TR（火 #FF5A7E）/ BL（地 #47E5A8）/ BR（星 #FFD166）沿 45° 对角平滑错开，接缝处溢出柔和等离子光膜而非死板线框，中央浮现白金迦勒底亚斯奇点。
// 3. 0.54–0.82 四元星云洪流爆裂：Canvas 2D 沿 4 条对角通道喷射多股编织星云湍流（宽柔光羽 + 5 条起伏丝带 + 炽白锥形核心 + 同色碎晶星火），伴棱镜扩散环与重度震屏。
// 4. 0.82–1.00 四象限徐徐合拢：星云洪流回卷奇点，余光渐歇。
const globeTex = new URL('../media/159-globe.png', import.meta.url).href;
const defaults = { id: 'olga_anima_animusphere', mainColor: '#FF8AD8', subColor: '#9AF2FF', durationMs: 7600 };

const tau = Math.PI * 2;
const centerPos = { x: 0, y: -24 };
const fireStart = 0.54;
const fireEnd = 0.82;

const globeSize = 388;
const half = globeSize / 2;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawOlgaSplit);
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
    amp = 3.2 * pulse(t, fireStart + 0.04, fireStart + 0.10, fireEnd - 0.05, fireEnd);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.62 + Math.sin(t * 405 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.8) * 0.58 + Math.sin(t * 343 + 2.3) * 0.42) * amp
  };
}

// 宇宙四元玫瑰金与天青星环
function makeSingularityRings(fx, parent, main, sub) {
  const { group, ring, path } = fx;
  const g = group(parent, `translate(${centerPos.x} ${centerPos.y})`);
  const outer = group(g);
  ring(outer, 286, main, 1.6, '52 14 8 14');
  ring(outer, 266, sub, 1.0, '3 10');
  for (let i = 0; i < 16; i++) {
    path(group(outer, `rotate(${i * 22.5})`), 'M0 -296 L4 -286 L0 -276 L-4 -286Z', {
      fill: i % 4 === 0 ? '#FFFFFF' : i % 2 ? sub : main, opacity: 0.86
    });
  }
  const inner = group(g);
  ring(inner, 206, '#FFFFFF', 0.9, '16 10');
  ring(inner, 146, sub, 1.4, '40 12');
  return { g, outer, inner };
}

// Canvas 2D：单道四元宇宙星云洪流（柔宽羽晕 + 5 条编织能量丝带 + 炽白锥芯）
function drawElementTorrent(ctx, cx, cy, ang, length, power, color, t, seedPhase) {
  if (power <= 0.01 || length <= 4) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);

  const wMax = 48 * power;
  // 柔宽星云外羽
  const og = ctx.createLinearGradient(0, -wMax * 2.0, 0, wMax * 2.0);
  og.addColorStop(0, 'rgba(0,0,0,0)');
  og.addColorStop(0.28, color);
  og.addColorStop(0.5, '#FFFFFF');
  og.addColorStop(0.72, color);
  og.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = power * 0.62;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(0, -10 * power);
  ctx.quadraticCurveTo(length * 0.42, -wMax * 1.4, length, -wMax * 1.9);
  ctx.quadraticCurveTo(length + 42, 0, length, wMax * 1.9);
  ctx.quadraticCurveTo(length * 0.42, wMax * 1.4, 0, 10 * power);
  ctx.closePath();
  ctx.fill();

  // 5 条高速起伏编织星云丝带
  for (let b = 0; b < 5; b++) {
    const sp = (b - 2) * (wMax * 0.34);
    const phase = t * 38 + b * 1.5 + seedPhase;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const x = f * length;
      const taper = ramp(0, 0.22, f);
      const y = sp * (0.28 + f * 0.9) + Math.sin(f * 8.5 - phase) * (6 + f * 18) * power * taper;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 2 ? '#FFFFFF' : color;
    ctx.lineWidth = (b === 2 ? 12 : 4.2 + (b % 2) * 3) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 2 ? 0.98 : 0.78);
    ctx.stroke();
  }

  // 尖锐锥形白金核心
  ctx.globalAlpha = power * 0.98;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(4, -5 * power);
  ctx.lineTo(length * 0.92, -16 * power);
  ctx.lineTo(length + 28, 0);
  ctx.lineTo(length * 0.92, 16 * power);
  ctx.lineTo(4, 5 * power);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Canvas 2D：中央白金迦勒底亚斯奇点星核 + 棱镜吸积环
function drawSingularityCore(ctx, cx, cy, r, t, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.2);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.24, '#FFF2C8');
  g.addColorStop(0.52, main);
  g.addColorStop(0.78, sub);
  g.addColorStop(1, 'rgba(154,242,255,0)');
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, tau); ctx.fill();

  const cols = ['#3CC8FF', '#FF5A7E', '#47E5A8', '#FFD166'];
  for (let i = 0; i < 4; i++) {
    const rot = (i * Math.PI) / 4;
    const a0 = t * (2.6 + i * 0.35) + i * 1.1;
    ctx.globalAlpha = alpha * 0.82;
    ctx.strokeStyle = cols[i];
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.92, r * 0.36, rot, a0, a0 + 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOlgaSplit(fx) {
  const { scene, svg, add, group, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-olgs-bg-g`, cx: '50%', cy: '46%', r: '78%' });
  for (const [o, c, a] of [[0, '#2C134C', 0.14], [0.54, '#0C0B2A', 0.44], [1, '#02040C', 0.84]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  // 四象限规格（水/火/地/星）
  const quadSpecs = [
    { id: `${prefix}-olgs-q0`, x: -240, y: -240, dx: -1, dy: -1, col: '#3CC8FF', ang: Math.atan2(-340, -520) },
    { id: `${prefix}-olgs-q1`, x: 0,    y: -240, dx: 1,  dy: -1, col: '#FF5A7E', ang: Math.atan2(-340, 520) },
    { id: `${prefix}-olgs-q2`, x: -240, y: 0,    dx: -1, dy: 1,  col: '#47E5A8', ang: Math.atan2(320, -520) },
    { id: `${prefix}-olgs-q3`, x: 0,    y: 0,    dx: 1,  dy: 1,  col: '#FFD166', ang: Math.atan2(320, 520) }
  ];

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-olgs-bg-g)` });

  const rings = makeSingularityRings(fx, root, main, sub);

  // 4 扇区地球切片（位于中心奇点之下/两侧，不压死星云洪流）
  const quadRoot = group(root, `translate(${centerPos.x} ${centerPos.y})`);
  const quads = quadSpecs.map((q, i) => {
    const cp = add(defs, 'clipPath', { id: q.id });
    add(cp, 'rect', { x: q.x, y: q.y, width: 240, height: 240 });
    const wrap = group(quadRoot);
    const clipG = group(wrap);
    clipG.setAttribute('clip-path', `url(#${q.id})`);
    const img = add(clipG, 'image', {
      href: globeTex, x: -half, y: -half, width: globeSize, height: globeSize,
      preserveAspectRatio: 'xMidYMid meet'
    });
    if (i === 0) img.onerror = () => opts.onTextureError?.();
    return { wrap, q };
  });

  // 中央白金星芒与双帧白粉闪
  const coreStar = glint(root, centerPos.x, centerPos.y, 235, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF4FF', opacity: 0 });

  const rand = randomSource((opts.seed ?? 159) + 211);
  const shards = Array.from({ length: 28 }, (_, i) => ({
    ang: quadSpecs[i % 4].ang + (rand() - 0.5) * 0.45,
    dist: 180 + rand() * 380,
    sz: 6 + rand() * 12,
    col: quadSpecs[i % 4].col,
    delay: rand() * 0.08
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    put(rings.g, `translate(${centerPos.x} ${centerPos.y}) scale(${lerp(0.86, 1.12, ramp(0.18, 0.64, t))})`, env * 0.88);
    put(rings.outer, `rotate(${-t * 26})`);
    put(rings.inner, `rotate(${t * 42})`);

    // 第一幕：渐细光学十字准线扫切地球
    const crossOp = pulse(t, 0.10, 0.24, 0.56, 0.72);
    if (crossOp > 0.01) {
      front.save();
      const hg = front.createLinearGradient(-460, centerPos.y, 460, centerPos.y);
      hg.addColorStop(0, 'rgba(255,255,255,0)');
      hg.addColorStop(0.5, '#FFFFFF');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      front.globalAlpha = crossOp * 0.85;
      front.fillStyle = hg;
      front.fillRect(-460, centerPos.y - 1.2, 920, 2.4);
      const vg = front.createLinearGradient(0, centerPos.y - 290, 0, centerPos.y + 290);
      vg.addColorStop(0, 'rgba(255,255,255,0)');
      vg.addColorStop(0.5, '#FFFFFF');
      vg.addColorStop(1, 'rgba(255,255,255,0)');
      front.fillStyle = vg;
      front.fillRect(-1.2, centerPos.y - 290, 2.4, 580);
      front.restore();
    }

    // 第二幕：四扇区对角错位张开 → 终幕微合
    const split = easeOutCubic(clamp((t - 0.24) / 0.30)) * (1 - ramp(0.82, 0.97, t) * 0.72);
    const enter = easeOutCubic(clamp((t - 0.05) / 0.18));
    const exit = 1 - ramp(0.88, 1.0, t);
    const off = split * 72;
    quads.forEach(({ wrap, q }) => {
      put(wrap, `translate(${q.dx * off} ${q.dy * off}) scale(${lerp(0.76, 1.0, enter)})`, enter * exit);
    });

    // 柔和等离子缝隙光晕（取代生硬直角边框）
    const seamOp = ramp(0.24, 0.44, t) * (1 - ramp(0.84, 0.96, t));
    if (seamOp > 0.02) {
      quadSpecs.forEach((q) => {
        const sg = back.createRadialGradient(centerPos.x + q.dx * off * 0.9, centerPos.y + q.dy * off * 0.9, 6, centerPos.x + q.dx * off * 0.9, centerPos.y + q.dy * off * 0.9, 130);
        sg.addColorStop(0, q.col);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        back.save();
        back.globalAlpha = seamOp * 0.44;
        back.fillStyle = sg;
        back.beginPath(); back.arc(centerPos.x + q.dx * off * 0.9, centerPos.y + q.dy * off * 0.9, 130, 0, tau); back.fill();
        back.restore();
      });
    }

    // 中央白金迦勒底亚斯奇点星核
    const singOp = pulse(t, 0.28, 0.52, 0.74, 0.89);
    const singR = lerp(18, 66, singOp) * (1 + 0.15 * Math.sin(t * 18));
    drawSingularityCore(front, centerPos.x, centerPos.y, singR, t, singOp, main, sub);

    // 第三幕：4 道多股编织四元宇宙星云洪流！
    const tPow = pulse(t, fireStart, fireStart + 0.04, fireEnd - 0.12, fireEnd + 0.04);
    const tLen = lerp(60, 620, easeOutCubic(clamp((t - fireStart) / 0.10)));
    quadSpecs.forEach((q, idx) => {
      drawElementTorrent(front, centerPos.x, centerPos.y, q.ang, tLen, tPow, q.col, t, idx * 1.6);
    });

    // 棱镜扩散环
    for (let k = 0; k < 3; k++) {
      const rq = (t - (fireStart + k * 0.048)) / 0.30;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.28 * 0.86;
        front.strokeStyle = k === 0 ? '#FFFFFF' : quadSpecs[k].col;
        front.lineWidth = Math.max(0.8, (1 - rq) * 5.0);
        front.beginPath();
        front.ellipse(centerPos.x, centerPos.y, lerp(36, 480 + k * 60, easeOutCubic(rq)), lerp(28, 340 + k * 40, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    // 飞射同色星屑菱晶
    if (t >= fireStart && t < 0.94) {
      shards.forEach((sh) => {
        const q = (t - fireStart - sh.delay) / 0.34;
        if (q <= 0 || q >= 1) return;
        const r = lerp(24, sh.dist, easeOutCubic(q));
        front.save();
        front.translate(centerPos.x + Math.cos(sh.ang) * r, centerPos.y + Math.sin(sh.ang) * r);
        front.rotate(sh.ang);
        front.globalAlpha = (1 - q) * 0.92;
        front.fillStyle = sh.col;
        front.beginPath();
        front.moveTo(sh.sz * 1.3, 0);
        front.lineTo(0, -sh.sz * 0.4);
        front.lineTo(-sh.sz * 0.8, 0);
        front.lineTo(0, sh.sz * 0.4);
        front.closePath();
        front.fill();
        front.restore();
      });
    }

    put(coreStar, `translate(${centerPos.x} ${centerPos.y}) scale(${lerp(0.18, 1.52, tPow)}) rotate(${t * 36})`, singOp * 0.96);
    flash.setAttribute('opacity', (t >= fireStart && t < fireStart + 0.024) ? 0.50 : 0);

    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (t >= fireStart && t < 0.94) {
        const q = (t - fireStart) / 0.40;
        const r = (28 + p.u * 550) * q ** 0.72;
        spark(centerPos.x + p.c * r * 1.24, centerPos.y + p.s * r * 0.82, -p.c * 30, -p.s * 20, 1.2 + p.w * 2.4, (1 - q) * 0.86, i % 2 === 0);
      } else {
        const ang = p.a + t * 1.0;
        const rad = 170 + p.u * 290;
        light(back, Math.cos(ang) * rad, centerPos.y + Math.sin(ang) * rad * 0.68, 3.2 + p.w * 6.5, 3.2 + p.w * 6.5, env * 0.32, i % 2 === 0);
      }
    }
  });
  return pass;
}
