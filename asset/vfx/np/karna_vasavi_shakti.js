import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 039 · 迦尔纳 · 日轮啊，顺从死亡（Vasavi Shakti）
// 6.8s 五拍编排：层层日轮收为一点，再纵向贯落
// 注：039-vasavi-spear.png 未就绪，以精雕多层矢量日轮神枪 Vasavi Shakti 完整呈现
// 1. 0.00–0.22 灼天日轮展阵：5 重古印度几何日轮与日冕光环逐层浮现于天穹
// 2. 0.22–0.46 日轮收束于一点：黄金甲片微尘剥落，所有日轮向高空中心剧烈压缩为耀眼奇点，神枪垂直显现
// 3. 0.46–0.52 死寂凝缩：奇点高频微颤，细锐十字衍射星芒锁死天顶
// 4. 0.52–0.80 纵向贯落：杀神枪携带熔金白炽光柱垂直轰穿大地，横向激波环与热浪柱炸开，强力竖向震屏
// 5. 0.80–1.00 灼热余烬：光柱收细为颤动的白金光线，焦土余晖缓散
const defaults = {
  id: 'karna_vasavi_shakti',
  mainColor: '#FF9A1F',
  subColor: '#FFF6C8',
  durationMs: 6800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawKarna);
}

function shake(t) {
  let amp = 0;
  let biasY = 1;
  if (t >= 0.45 && t < 0.52) {
    amp = 2.4 * ramp(0.45, 0.52, t);
  } else if (t >= 0.52 && t < 0.72) {
    amp = 18.0 * (1 - (t - 0.52) / 0.20) ** 1.4;
    biasY = 1.65;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 3.5 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 244) * 0.55 + Math.cos(t * 392 + 0.6) * 0.45) * amp * 0.78,
    sy: (Math.cos(t * 290 + 0.8) * 0.6 + Math.sin(t * 428 + 1.9) * 0.4) * amp * biasY
  };
}

// 绘制尖角太阳光芒环 SVG 路径
function sunCrownPath(rIn, rOut, rays) {
  const parts = [];
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * tau;
    const a1 = ((i + 0.5) / rays) * tau;
    const a2 = ((i + 1) / rays) * tau;
    const p0x = Math.cos(a0) * rIn, p0y = Math.sin(a0) * rIn;
    const p1x = Math.cos(a1) * rOut, p1y = Math.sin(a1) * rOut;
    const p2x = Math.cos(a2) * rIn, p2y = Math.sin(a2) * rIn;
    parts.push(`M${p0x.toFixed(1)} ${p0y.toFixed(1)} L${p1x.toFixed(1)} ${p1y.toFixed(1)} L${p2x.toFixed(1)} ${p2y.toFixed(1)}Z`);
  }
  return parts.join(' ');
}

function drawKarna(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 炽金灼天背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '22%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#522200', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#1F0B00', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#080300', 'stop-opacity': 0.97 });

  // 纵向神枪光柱渐变
  const pillarGrad = add(defs, 'linearGradient', { id: `${prefix}-pillar`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(pillarGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(pillarGrad, 'stop', { offset: '22%', 'stop-color': '#FF6B00', 'stop-opacity': 0.58 });
  add(pillarGrad, 'stop', { offset: '42%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(pillarGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(pillarGrad, 'stop', { offset: '58%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(pillarGrad, 'stop', { offset: '78%', 'stop-color': '#FF6B00', 'stop-opacity': 0.58 });
  add(pillarGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 神枪金白金属渐变
  const spearMetal = add(defs, 'linearGradient', { id: `${prefix}-metal`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(spearMetal, 'stop', { offset: '0%', 'stop-color': '#B84A00' });
  add(spearMetal, 'stop', { offset: '38%', 'stop-color': '#FFE58A' });
  add(spearMetal, 'stop', { offset: '52%', 'stop-color': '#FFFFFF' });
  add(spearMetal, 'stop', { offset: '66%', 'stop-color': '#FFAF30' });
  add(spearMetal, 'stop', { offset: '100%', 'stop-color': '#7A2700' });

  const root = group(scene);
  const skyY = -188;
  const groundY = 232;

  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 地平线焦土光晕
  const groundHalo = halo(root, 580, 90, 0);
  put(groundHalo, `translate(0 ${groundY})`);

  // Beat 1-2: 5 重层层日轮
  const solarGroup = group(root);
  const ringSpecs = [
    { r: 245, rays: 24, rOut: 278, stroke: main, w: 2.2, speed: 12, dash: '24 10' },
    { r: 192, rays: 18, rOut: 224, stroke: sub, w: 1.8, speed: -18, dash: 'none' },
    { r: 144, rays: 12, rOut: 170, stroke: main, w: 3.0, speed: 26, dash: '14 8' },
    { r: 98, rays: 16, rOut: 118, stroke: '#FFFFFF', w: 1.6, speed: -38, dash: 'none' },
    { r: 58, rays: 8, rOut: 82, stroke: sub, w: 2.4, speed: 52, dash: 'none' }
  ];
  const solarRings = ringSpecs.map((spec, idx) => {
    const g = group(solarGroup);
    add(g, 'circle', { r: spec.r, stroke: spec.stroke, 'stroke-width': spec.w, 'stroke-dasharray': spec.dash, opacity: 0.9 });
    path(g, sunCrownPath(spec.r, spec.rOut, spec.rays), { fill: idx % 2 === 0 ? main : sub, opacity: idx === 3 ? 0.85 : 0.65 });
    return { g, spec };
  });

  // 压缩奇点
  const corePointHalo = halo(root, 96, 96, 0);
  const corePointStar = glint(root, 0, skyY, 155, '#FFFFFF');

  // Beat 4: 纵向毁灭光柱
  const pillarOuter = add(root, 'rect', { x: -165, y: -420, width: 330, height: 840, fill: `url(#${prefix}-pillar)`, opacity: 0 });
  const pillarCore = add(root, 'rect', { x: -34, y: -420, width: 68, height: 840, fill: '#FFFFFF', opacity: 0 });

  // 纵向速度热纹与贯穿闪电
  const streaksGroup = group(root);
  const streakLines = Array.from({ length: 14 }, (_, i) => {
    const x = (i - 6.5) * 28;
    return add(streaksGroup, 'line', {
      x1: x, y1: -420, x2: x, y2: groundY + 120,
      stroke: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? sub : main,
      'stroke-width': i % 3 === 0 ? 2.6 : 1.5,
      opacity: 0.72
    });
  });

  // 精雕多层矢量日轮神枪 Vasavi Shakti（垂直向下）
  const spearGroup = group(root);
  // 枪柄雷纹长杆
  add(spearGroup, 'rect', { x: -6.5, y: -320, width: 13, height: 295, fill: `url(#${prefix}-metal)`, stroke: sub, 'stroke-width': 0.9 });
  // 枪柄饰环
  for (let i = 0; i < 6; i++) {
    add(spearGroup, 'rect', { x: -12, y: -275 + i * 38, width: 24, height: 5.5, rx: 2, fill: '#FFE799', stroke: '#9E3800', 'stroke-width': 0.8 });
  }
  // 莲座护翼与日轮双翼
  path(spearGroup, 'M-62 -28 L-24 -62 L0 -42 L24 -62 L62 -28 L34 -12 L0 -26 L-34 -12Z', {
    fill: '#FFCC57',
    stroke: '#FFFFFF',
    'stroke-width': 1.2
  });
  path(spearGroup, 'M-82 -44 L-36 -20 L-16 -26 L-28 -52Z M82 -44 L36 -20 L16 -26 L28 -52Z', {
    fill: main,
    stroke: sub,
    'stroke-width': 1.0
  });
  // 枪颈浮空光环
  add(spearGroup, 'ellipse', { cx: 0, cy: -52, rx: 42, ry: 9, stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0.92 });
  // 双层烈焰阶梯枪锋
  path(spearGroup, 'M0 165 L-26 32 L-16 -14 L0 -28 L16 -14 L26 32Z', { fill: main, opacity: 0.52 });
  path(spearGroup, 'M0 154 L-19 26 L-12 -16 L0 -24 L12 -16 L19 26Z', { fill: `url(#${prefix}-metal)`, stroke: '#FFFFFF', 'stroke-width': 1.3 });
  path(spearGroup, 'M0 152 L0 -22', { stroke: '#FFFFFF', 'stroke-width': 2.2 });
  const spearTipHalo = halo(spearGroup, 36, 95, 0.72);
  put(spearTipHalo, 'translate(0 72)');

  // 地面横向激波环
  const shockGroup = group(root);
  const shockRings = [0, 1, 2, 3].map((i) =>
    add(shockGroup, 'ellipse', {
      cx: 0, cy: groundY, rx: 10, ry: 4,
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 4.5 - i * 0.8,
      opacity: 0
    })
  );

  // 高空日冕贯穿爆闪
  const impactStar = glint(root, 0, groundY, 260, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF7DA', opacity: 0 });

  // 余烬细针
  const needleLine = add(root, 'line', { x1: 0, y1: -420, x2: 0, y2: 420, stroke: '#FFFFFF', 'stroke-width': 2.0, opacity: 0 });

  // 剥落黄金甲片碎片（Kavacha & Kundala 意象）
  const rand = randomSource((opts.seed ?? 39) + 521);
  const shards = Array.from({ length: 28 }, () => ({
    x: (rand() - 0.5) * 460,
    y: skyY + (rand() - 0.5) * 180,
    vx: (rand() - 0.5) * 260,
    vy: -60 - rand() * 140,
    w: 7 + rand() * 11,
    h: 4 + rand() * 7,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 7,
    delay: 0.16 + rand() * 0.22
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env);

    // Beat 1-2: 5 重日轮展开 → 剧烈收束为一点
    const collapse = easeInCubic(clamp((t - 0.22) / 0.24));
    const ringEnv = pulse(t, 0.02, 0.18, 0.45, 0.52);
    solarRings.forEach(({ g, spec }, idx) => {
      const openIn = easeOutCubic(clamp((t - idx * 0.028) / 0.16));
      const sc = lerp(1.25, 1.0, openIn) * lerp(1.0, 0.055, collapse ** (1 + idx * 0.08));
      const rot = t * spec.speed * (1 + collapse * 2.4);
      put(g, `translate(0 ${skyY}) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(3)})`, (ringEnv * (0.65 + 0.35 * openIn)).toFixed(3));
    });

    // Beat 2-3: 压缩奇点脉动与死寂瞬停
    const pointOp = pulse(t, 0.28, 0.45, 0.52, 0.62);
    const pointTrem = t >= 0.44 && t < 0.52 ? Math.sin(t * 320) * 2.5 : 0;
    const pointSc = lerp(0.18, 1.25, ramp(0.28, 0.46, t)) * (1 + 0.18 * Math.sin(t * 75));
    put(corePointHalo, `translate(${pointTrem.toFixed(1)} ${skyY}) scale(${(0.5 + pointSc * 1.4).toFixed(2)})`, (pointOp * 0.92).toFixed(2));
    put(corePointStar, `translate(${pointTrem.toFixed(1)} ${skyY}) scale(${(pointSc * 1.15).toFixed(2)}) rotate(${t * 18})`, pointOp.toFixed(2));

    // 日轮神枪：Beat 2 现身 → Beat 3 凝滞 → Beat 4 垂直贯落
    const spearAppear = pulse(t, 0.24, 0.36, 0.72, 0.86);
    const plunge = easeInCubic(clamp((t - 0.515) / 0.058));
    const spearY = lerp(-245, groundY - 125, plunge);
    const spearTremX = t >= 0.44 && t < 0.515 ? Math.sin(t * 300) * 2.0 : 0;
    put(spearGroup, `translate(${spearTremX.toFixed(1)} ${spearY.toFixed(1)}) scale(${lerp(0.88, 1.12, plunge).toFixed(3)})`, spearAppear.toFixed(3));

    // Beat 4: 纵向毁灭光柱与横向激波环
    const colOp = pulse(t, 0.52, 0.545, 0.70, 0.86);
    if (colOp > 0.01) {
      const colW = 1 + 0.22 * Math.sin(t * 90);
      put(pillarOuter, `scale(${(colW * lerp(1.35, 0.55, ramp(0.64, 0.86, t))).toFixed(3)} 1)`, (colOp * 0.95).toFixed(3));
      put(pillarCore, `scale(${(lerp(1.45, 0.28, ramp(0.56, 0.86, t))).toFixed(3)} 1)`, (colOp * 0.98).toFixed(3));
      streaksGroup.setAttribute('opacity', (colOp * 0.88).toFixed(2));
      streakLines.forEach((ln, i) => {
        const shift = ((t * 6.5 + i * 0.13) % 1) * 140;
        ln.setAttribute('stroke-dasharray', `${55 + (i % 3) * 35} 40`);
        ln.setAttribute('stroke-dashoffset', (-shift * 3.5).toFixed(1));
      });
      groundHalo.setAttribute('opacity', (colOp * 0.92).toFixed(2));
      light(back, 0, 0, 290 * colOp, 480, colOp * 0.52, false);
      light(front, 0, groundY, 360 * colOp, 110 * colOp, colOp * 0.92, true);
    } else {
      pillarOuter.setAttribute('opacity', 0);
      pillarCore.setAttribute('opacity', 0);
      streaksGroup.setAttribute('opacity', 0);
      groundHalo.setAttribute('opacity', 0);
    }

    // 地面 4 重横向激波环
    shockRings.forEach((el, i) => {
      const q = (t - 0.535 - i * 0.042) / 0.26;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      el.setAttribute('rx', (45 + 630 * ease).toFixed(1));
      el.setAttribute('ry', (12 + 95 * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.25 * 0.92).toFixed(3));
    });

    const impOp = pulse(t, 0.528, 0.555, 0.64, 0.78);
    put(impactStar, `translate(0 ${groundY}) scale(${lerp(0.4, 1.55, impOp).toFixed(2)})`, impOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.525 && t < 0.555 ? (0.68 * (1 - (t - 0.525) / 0.030)).toFixed(2) : 0);

    // Beat 5: 极细白金余烬针
    const needleOp = pulse(t, 0.78, 0.84, 0.93, 1);
    needleLine.setAttribute('opacity', (needleOp * 0.82).toFixed(2));

    // Canvas 2D: 黄金甲片飘落
    front.save();
    front.globalCompositeOperation = 'source-over';
    shards.forEach((sh) => {
      const q = (t - sh.delay) / 0.42;
      if (q <= 0 || q >= 1) return;
      const px = sh.x + sh.vx * q;
      const py = sh.y + sh.vy * q + 380 * q * q;
      front.save();
      front.translate(px, py);
      front.rotate(sh.rot0 + sh.spin * q);
      front.globalAlpha = (1 - q) ** 1.2 * 0.86;
      front.fillStyle = sh.w > 12 ? '#FFE38E' : main;
      front.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
      front.restore();
    });
    front.restore();

    // 粒子：收束阶段向天顶奇点吸入 → 贯落阶段喷涌热尘
    if (t >= 0.16 && t < 0.52) {
      const pullAmt = ramp(0.16, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.0 + p.u) % 1);
        const r = 24 + f * 310;
        const x = p.c * r * 1.1;
        const y = skyY + p.s * r * 0.85;
        spark(x, y, -p.c * 26, -p.s * 26, 1.0 + p.z * 1.8, pullAmt * (1 - f) * 0.82, i % 3 === 0);
      }
    } else if (t >= 0.52 && t < 0.86) {
      const blast = pulse(t, 0.52, 0.56, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.65); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 980;
        const y = groundY - ((t - 0.52) * 1150 + p.v * 480) % 620;
        spark(x, y, (p.u - 0.5) * 28, 36 + p.w * 72, 1.1 + p.z * 2.2, blast * 0.84, i % 2 === 0);
      }
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.2); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 760;
        const y = groundY - ((t - 0.84) * 520 + p.v * 260) % 440;
        light(front, x, y, 2.8 + p.w * 5.0, 2.8 + p.w * 5.0, emb * 0.42, i % 3 === 0);
      }
    }
  });
}
