import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 稗田阿礼 · 古事记·神代诵传 (Kojiki Recitation)
// 5.6s 五拍编排：绯金和纸卷轴展开 → 八咫镜轮盘与发光墨迹樱瓣 → 结界锁合 → 神代流金笔锋光波 → 金箔樱散
const defaults = {
  id: 'hieda_no_are_kojiki',
  mainColor: '#F2C66D',
  subColor: '#FFEBF5',
  durationMs: 5600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawHieda);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.55) {
    amp = 1.6 * ramp(0.48, 0.55, t);
  } else if (t >= 0.55 && t < 0.72) {
    amp = 9.5 * (1 - (t - 0.55) / 0.17) ** 1.4;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 214) * 0.6 + Math.cos(t * 336 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 238 + 0.9) * 0.6 + Math.sin(t * 380 + 1.4) * 0.4) * amp
  };
}

// 八角神代八咫镜外廓路径
function octagonPath(r, bevel = 0.08) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau - Math.PI / 8;
    const rad = i % 2 === 0 ? r : r * (1 - bevel);
    pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + 'Z';
}

// 樱花单瓣绘制（Canvas 2D）
function drawPetal(ctx, size, fill, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.8);
  ctx.bezierCurveTo(size * 0.85, -size * 0.65, size * 0.85, size * 0.7, 0, size);
  ctx.bezierCurveTo(-size * 0.85, size * 0.7, -size * 0.85, -size * 0.65, 0, -size * 0.8);
  ctx.moveTo(0, -size * 0.45);
  ctx.lineTo(0, -size * 0.88);
  ctx.fill();
}

function drawHieda(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 812) + 37);

  // 绯金漆夜背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '48%', r: '84%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#4F1B26', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#230C14', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#0E0508', 'stop-opacity': 0.97 });

  // 和纸卷轴渐变
  const paperGrad = add(defs, 'linearGradient', { id: `${prefix}-paper`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(paperGrad, 'stop', { offset: '0%', 'stop-color': '#7A2029', 'stop-opacity': 0.86 });
  add(paperGrad, 'stop', { offset: '12%', 'stop-color': '#3D151A', 'stop-opacity': 0.88 });
  add(paperGrad, 'stop', { offset: '50%', 'stop-color': '#2A1214', 'stop-opacity': 0.82 });
  add(paperGrad, 'stop', { offset: '88%', 'stop-color': '#3D151A', 'stop-opacity': 0.88 });
  add(paperGrad, 'stop', { offset: '100%', 'stop-color': '#7A2029', 'stop-opacity': 0.86 });

  // 卷轴金木轴杆渐变
  const rodGrad = add(defs, 'linearGradient', { id: `${prefix}-rod`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(rodGrad, 'stop', { offset: '0%', 'stop-color': '#6E4214' });
  add(rodGrad, 'stop', { offset: '40%', 'stop-color': '#FFE29E' });
  add(rodGrad, 'stop', { offset: '70%', 'stop-color': main });
  add(rodGrad, 'stop', { offset: '100%', 'stop-color': '#52300D' });

  // 裁剪区让卷轴内部墨迹随开卷显现
  const clipRect = add(add(defs, 'clipPath', { id: `${prefix}-scroll-clip` }), 'rect', {
    x: -10, y: -210, width: 20, height: 420
  });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1-2: 绯金和纸卷轴横向徐徐展开
  const scrollGroup = group(root);
  const scrollInner = add(scrollGroup, 'g', { 'clip-path': `url(#${prefix}-scroll-clip)` });
  add(scrollInner, 'rect', { x: -560, y: -176, width: 1120, height: 352, fill: `url(#${prefix}-paper)`, stroke: main, 'stroke-width': 2.2 });
  // 上下金边与朱砂细线
  [-158, -148, 148, 158].forEach((yy, i) => {
    add(scrollInner, 'line', {
      x1: -560, y1: yy, x2: 560, y2: yy,
      stroke: i === 1 || i === 2 ? '#FF8095' : main,
      'stroke-width': i === 0 || i === 3 ? 2.2 : 1.0,
      opacity: 0.85
    });
  });
  // 绘卷金云纹 (Suyarigasumi)
  path(scrollInner, 'M-520 -110 H-280 Q-250 -110 -250 -92 Q-250 -74 -280 -74 H-390 Q-410 -74 -410 -60 H-520', {
    stroke: main, 'stroke-width': 1.6, opacity: 0.45
  });
  path(scrollInner, 'M520 112 H270 Q240 112 240 94 Q240 76 270 76 H380 Q405 76 405 60 H520', {
    stroke: main, 'stroke-width': 1.6, opacity: 0.45
  });
  // 竖排发光古籍墨痕几何列（纯矢量笔触条，不依赖外部字体）
  for (let col = -8; col <= 8; col++) {
    const cx = col * 58;
    const h0 = -112 + (Math.abs(col) % 3) * 14;
    const count = 4 + (Math.abs(col * 3) % 4);
    for (let k = 0; k < count; k++) {
      const cy = h0 + k * 28;
      const w = 10 + ((col * 7 + k * 5) & 7);
      add(scrollInner, 'line', {
        x1: cx - w * 0.4, y1: cy, x2: cx + w * 0.4, y2: cy + ((k % 2) * 3 - 1.5),
        stroke: Math.abs(col) <= 2 ? sub : main,
        'stroke-width': Math.abs(col) <= 2 ? 2.4 : 1.6,
        'stroke-linecap': 'round',
        opacity: 0.34 + 0.25 * (1 - Math.abs(col) / 9)
      });
      if ((col + k) % 2 === 0) {
        add(scrollInner, 'line', {
          x1: cx, y1: cy - 6, x2: cx, y2: cy + 10,
          stroke: main, 'stroke-width': 1.2, opacity: 0.42
        });
      }
    }
  }
  // 左右卷轴木柄
  const leftRod = group(scrollGroup);
  add(leftRod, 'rect', { x: -12, y: -206, width: 24, height: 412, rx: 6, fill: `url(#${prefix}-rod)`, stroke: '#3D2206', 'stroke-width': 1 });
  add(leftRod, 'rect', { x: -16, y: -214, width: 32, height: 14, rx: 3, fill: main, stroke: '#FFF0C2', 'stroke-width': 0.8 });
  add(leftRod, 'rect', { x: -16, y: 200, width: 32, height: 14, rx: 3, fill: main, stroke: '#FFF0C2', 'stroke-width': 0.8 });
  const rightRod = group(scrollGroup);
  add(rightRod, 'rect', { x: -12, y: -206, width: 24, height: 412, rx: 6, fill: `url(#${prefix}-rod)`, stroke: '#3D2206', 'stroke-width': 1 });
  add(rightRod, 'rect', { x: -16, y: -214, width: 32, height: 14, rx: 3, fill: main, stroke: '#FFF0C2', 'stroke-width': 0.8 });
  add(rightRod, 'rect', { x: -16, y: 200, width: 32, height: 14, rx: 3, fill: main, stroke: '#FFF0C2', 'stroke-width': 0.8 });

  // Beat 2-4: 天照八咫镜轮盘
  const mirrorGroup = group(root);
  const mirrorHalo = halo(mirrorGroup, 260, 260, 0.72);
  const outerOct = path(mirrorGroup, octagonPath(188, 0.06), { stroke: main, 'stroke-width': 3.2, fill: 'none', opacity: 0.92 });
  const midOct = path(mirrorGroup, octagonPath(146, 0.09), { stroke: sub, 'stroke-width': 1.8, opacity: 0.82 });
  // 八咫镜十六日芒刻度
  const raysGroup = group(mirrorGroup);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * tau;
    const r0 = i % 2 === 0 ? 96 : 112;
    const r1 = i % 2 === 0 ? 228 : 196;
    add(raysGroup, 'line', {
      x1: Math.cos(a) * r0, y1: Math.sin(a) * r0,
      x2: Math.cos(a) * r1, y2: Math.sin(a) * r1,
      stroke: i % 2 === 0 ? main : sub,
      'stroke-width': i % 2 === 0 ? 2.4 : 1.3,
      opacity: 0.85
    });
  }
  // 中心三巴纹勾玉意象
  const tomoeGroup = group(mirrorGroup);
  add(tomoeGroup, 'circle', { r: 74, stroke: '#FFFFFF', 'stroke-width': 2.0, opacity: 0.85 });
  for (let i = 0; i < 3; i++) {
    const deg = i * 120;
    path(tomoeGroup, 'M0 -52 C24 -52 38 -28 24 -8 C14 8 -2 2 2 -14 C6 -28 -6 -36 -18 -28 C-26 -22 -24 -52 0 -52Z', {
      transform: `rotate(${deg})`,
      fill: i === 0 ? sub : main, opacity: 0.88
    });
  }
  add(mirrorGroup, 'circle', { r: 22, fill: '#FFFFFF', opacity: 0.92 });

  // Beat 4: 流金笔锋光波与神代八角结界扩散
  const waveGroup = group(root);
  const brushRibbons = [
    { d: 'M-680 65 Q-300 -140 0 0 T680 -65', w: 22, c: main },
    { d: 'M-680 -52 Q-260 120 0 -10 T680 58', w: 14, c: sub },
    { d: 'M-680 12 Q-180 -65 0 22 T680 -18', w: 8, c: '#FFFFFF' }
  ].map((rb) => path(waveGroup, rb.d, {
    stroke: rb.c, 'stroke-width': rb.w, 'stroke-linecap': 'round', opacity: 0.86
  }));

  const barrierOcts = [0, 1, 2, 3].map((i) =>
    path(root, octagonPath(120, 0.05), {
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 4.2 - i * 0.7, opacity: 0
    })
  );

  const lockStar = glint(root, 0, 0, 220, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF4DC', opacity: 0 });
  const horizonLine = add(root, 'line', { x1: -620, y1: 0, x2: 620, y2: 0, stroke: main, 'stroke-width': 1.6, opacity: 0 });

  // 樱瓣池
  const petals = Array.from({ length: 48 }, () => ({
    a0: rand() * tau,
    r0: 80 + rand() * 190,
    spd: 0.8 + rand() * 1.4,
    driftX: (rand() - 0.5) * 420,
    driftY: -120 + rand() * 340,
    size: 5 + rand() * 8,
    spin: (rand() - 0.5) * 8,
    rot0: rand() * tau,
    tint: rand() > 0.35 ? '#FFC7DF' : rand() > 0.5 ? '#FFEBF5' : '#FFE099'
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));

    // Beat 1-2: 卷轴横向徐徐展开
    const open = easeInOutCubic(clamp((t - 0.02) / 0.24));
    const close = ramp(0.84, 0.99, t);
    const halfW = lerp(12, 540, open) * lerp(1, 0.06, close);
    const scrollOp = pulse(t, 0.01, 0.08, 0.84, 0.98);
    clipRect.setAttribute('x', (-halfW).toFixed(1));
    clipRect.setAttribute('width', (halfW * 2).toFixed(1));
    put(leftRod, `translate(${(-halfW).toFixed(1)} 0)`);
    put(rightRod, `translate(${halfW.toFixed(1)} 0)`);
    scrollGroup.setAttribute('opacity', (scrollOp * 0.94).toFixed(3));

    // Beat 2-4: 八咫镜显现旋转
    const mirOp = pulse(t, 0.14, 0.30, 0.78, 0.90);
    const mirSc = lerp(0.55, 1.0, easeOutCubic(clamp((t - 0.14) / 0.22))) * lerp(1, 1.32, easeOutCubic(clamp((t - 0.55) / 0.25)));
    const holdTrem = t >= 0.48 && t < 0.55 ? Math.sin(t * 280) * 1.4 : 0;
    put(mirrorGroup, `translate(${holdTrem.toFixed(1)} 0) scale(${mirSc.toFixed(3)})`, mirOp.toFixed(3));
    outerOct.setAttribute('transform', `rotate(${(t * 24).toFixed(1)})`);
    midOct.setAttribute('transform', `rotate(${(-t * 38).toFixed(1)})`);
    raysGroup.setAttribute('transform', `rotate(${(t * 16).toFixed(1)})`);
    tomoeGroup.setAttribute('transform', `rotate(${(t * 68 * (1 + ramp(0.4, 0.56, t) * 1.4)).toFixed(1)})`);
    mirrorHalo.setAttribute('opacity', (0.65 + 0.35 * pulse(t, 0.52, 0.58, 0.68, 0.82)).toFixed(2));

    // Beat 3-4: 辉光星芒与神代笔锋光波
    const starOp = pulse(t, 0.46, 0.54, 0.66, 0.78);
    put(lockStar, `rotate(${(t * 22).toFixed(1)}) scale(${(220 * lerp(0.35, 1.35, starOp)).toFixed(1)})`, starOp.toFixed(3));

    const waveOp = pulse(t, 0.54, 0.59, 0.74, 0.88);
    if (waveOp > 0.01) {
      waveGroup.setAttribute('opacity', waveOp.toFixed(3));
      brushRibbons.forEach((rb, i) => {
        const dash = easeOutCubic(clamp((t - 0.54 - i * 0.025) / 0.16));
        rb.setAttribute('stroke-dasharray', '1600');
        rb.setAttribute('stroke-dashoffset', (1600 * (1 - dash)).toFixed(1));
        rb.setAttribute('transform', `translate(0 ${(Math.sin(t * 9 + i) * 8).toFixed(1)})`);
      });
      light(back, 0, 0, 560 * waveOp, 180 * waveOp, waveOp * 0.55, false);
      light(front, 0, 0, 280 * waveOp, 110 * waveOp, waveOp * 0.78, true);
    } else {
      waveGroup.setAttribute('opacity', 0);
    }

    // 八角神代结界波
    barrierOcts.forEach((el, i) => {
      const q = (t - 0.548 - i * 0.044) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      put(el, `rotate(${(i * 22.5 + q * 24).toFixed(1)}) scale(${(0.7 + 4.4 * ez).toFixed(3)})`, ((1 - q) ** 1.25 * 0.9).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.55 && t < 0.585 ? (0.5 * (1 - (t - 0.55) / 0.035)).toFixed(2) : 0);

    // Beat 5: 流金细线余晖
    const horOp = pulse(t, 0.80, 0.86, 0.94, 1);
    horizonLine.setAttribute('opacity', (horOp * 0.78).toFixed(2));

    // Canvas 2D: 樱瓣沿镜轮流转 → 绽放散逸
    front.save();
    front.globalCompositeOperation = 'source-over';
    petals.forEach((pt) => {
      const op = pulse(t, 0.14, 0.26, 0.84, 0.99);
      if (op <= 0.01) return;
      let px, py;
      if (t < 0.55) {
        const ang = pt.a0 + t * pt.spd * 3.1;
        const r = pt.r0 * lerp(1.25, 0.88, ramp(0.2, 0.54, t));
        px = Math.cos(ang) * r * 1.18;
        py = Math.sin(ang) * r * 0.86;
      } else {
        const q = clamp((t - 0.55) / 0.45);
        const ang = pt.a0 + 0.55 * pt.spd * 3.1 + q * 0.6;
        const baseX = Math.cos(ang) * pt.r0 * 1.04;
        const baseY = Math.sin(ang) * pt.r0 * 0.76;
        px = baseX + (Math.cos(ang) * 320 + pt.driftX * 0.5) * easeOutCubic(q);
        py = baseY + (Math.sin(ang) * 210 + pt.driftY * 0.5 + 80 * q) * easeOutCubic(q);
      }
      front.save();
      front.translate(px, py);
      front.rotate(pt.rot0 + t * pt.spin * 3.2);
      drawPetal(front, pt.size, pt.tint, op * 0.88);
      front.restore();
    });
    front.restore();

    // 金箔微尘粒子
    if (t < 0.55) {
      const m = pulse(t, 0.06, 0.24, 0.50, 0.56);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const ang = p.a + t * 1.8 * (p.w > 0.5 ? 1 : -1);
        const r = 85 + p.v * 230;
        light(front, Math.cos(ang) * r * 1.25, Math.sin(ang) * r * 0.75, 2.5 + p.z * 4.5, 2.5 + p.z * 4.5, m * 0.65, i % 3 === 0);
      }
    } else {
      const burst = pulse(t, 0.55, 0.60, 0.82, 0.99);
      for (let i = 0; i < Math.floor(pool.length * 0.52); i++) {
        const p = pool[i];
        const prog = clamp((t - 0.55) / 0.45);
        const r = 40 + easeOutCubic(prog) * (200 + p.v * 460);
        spark(p.c * r * 1.25, p.s * r * 0.78, -p.c * 24, -p.s * 18, 0.8 + p.z * 1.9, burst * 0.72, i % 2 === 0);
      }
    }
  });
}
