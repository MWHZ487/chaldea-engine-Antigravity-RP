import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 格蕾 · 圣枪·闪耀于终焉之枪 (Rhongomyniad · Add)
// 6.6s 五拍编排：立方亚德解体化作金环锁链 → 漆黑缠金巨枪显现与十三道冰蓝光柱汇入 → 全封解除凝滞 → 通天螺旋白金光炮 → 圣辉冰尘散尽
const defaults = {
  id: 'gray_rhongomyniad',
  mainColor: '#8CE4FF',
  subColor: '#FFF4C4',
  durationMs: 6600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const easeOutQuint = (x) => 1 - (1 - clamp(x)) ** 5;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGray);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.56) {
    amp = 2.8 * ramp(0.48, 0.56, t);
  } else if (t >= 0.56 && t < 0.78) {
    amp = 18.5 * (1 - (t - 0.56) / 0.22) ** 1.3;
  } else if (t >= 0.78 && t < 0.90) {
    amp = 3.2 * (1 - ramp(0.78, 0.90, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 248) * 0.55 + Math.cos(t * 396 + 0.7) * 0.45) * amp * 0.86,
    sy: (Math.cos(t * 292 + 1.0) * 0.6 + Math.sin(t * 432 + 1.7) * 0.4) * amp * 1.25
  };
}

// 螺旋能量带正弦路径（垂直向上）
function helixPath(amp, freq, phase, height = 780) {
  const steps = 48;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const y = 390 - f * height;
    const x = Math.sin(f * freq * tau + phase) * amp * (0.65 + 0.35 * Math.sin(f * Math.PI));
    pts.push([x, y]);
  }
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
}

function drawGray(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 404) + 67);

  // 冷灰苍蓝墓园夜色
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '56%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#18364A', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#0A1622', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#03070D', 'stop-opacity': 0.99 });

  // 圣枪漆黑缠金渐变
  const lanceMetal = add(defs, 'linearGradient', { id: `${prefix}-metal`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(lanceMetal, 'stop', { offset: '0%', 'stop-color': '#0F131A' });
  add(lanceMetal, 'stop', { offset: '36%', 'stop-color': '#2B3646' });
  add(lanceMetal, 'stop', { offset: '55%', 'stop-color': '#090C12' });
  add(lanceMetal, 'stop', { offset: '86%', 'stop-color': '#D9B664' });
  add(lanceMetal, 'stop', { offset: '100%', 'stop-color': '#382A0E' });

  // 通天螺旋白金光炮渐变
  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-beam`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(beamGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(beamGrad, 'stop', { offset: '22%', 'stop-color': main, 'stop-opacity': 0.62 });
  add(beamGrad, 'stop', { offset: '42%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(beamGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(beamGrad, 'stop', { offset: '58%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(beamGrad, 'stop', { offset: '78%', 'stop-color': main, 'stop-opacity': 0.62 });
  add(beamGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 黑灰兜帽阴影侧翼（格蕾剪影氛围）
  const hoodShadowL = path(root, 'M-680 -380 L-290 -380 Q-175 -110 -220 260 L-680 380Z', { fill: '#05080D', opacity: 0 });
  const hoodShadowR = path(root, 'M680 -380 L290 -380 Q175 -110 220 260 L680 380Z', { fill: '#05080D', opacity: 0 });

  // Beat 1: 立方魔术礼装「亚德」解体与旋转金环锁链
  const addCubeGroup = group(root);
  // 等距立方体面
  path(addCubeGroup, 'M0 -56 L52 -26 L52 34 L0 64 L-52 34 L-52 -26Z', {
    fill: '#2B303A', stroke: sub, 'stroke-width': 2.6
  });
  path(addCubeGroup, 'M0 -56 L0 4 L52 -26 M0 4 L-52 -26 M0 4 L0 64', { stroke: sub, 'stroke-width': 2.2 });
  add(addCubeGroup, 'circle', { cy: 4, r: 10, fill: main, stroke: '#FFFFFF', 'stroke-width': 1.5 });

  // 金环锁链（围绕圣枪解锁）
  const sealChainGroup = group(root);
  const goldRings = [
    { r: 138, ry: 44, rot: -14, stroke: sub, dash: '26 10' },
    { r: 196, ry: 60, rot: 12, stroke: main, dash: '18 12' },
    { r: 248, ry: 74, rot: -8, stroke: sub, dash: '32 14' }
  ].map((spec) => {
    const g = group(sealChainGroup);
    add(g, 'ellipse', { rx: spec.r, ry: spec.ry, stroke: spec.stroke, 'stroke-width': 2.8, 'stroke-dasharray': spec.dash, opacity: 0.9 });
    return { g, spec };
  });

  // Beat 2: 十三道冰蓝光柱（第一阶段至第十三阶段拘束）
  const pillarsGroup = group(root);
  const thirteenPillars = Array.from({ length: 13 }, (_, i) => {
    const x = (i - 6) * 76;
    const g = group(pillarsGroup);
    add(g, 'rect', { x: x - 11, y: -420, width: 22, height: 840, fill: main, opacity: 0.28 });
    add(g, 'line', { x1: x, y1: -420, x2: x, y2: 420, stroke: i % 2 === 0 ? '#FFFFFF' : main, 'stroke-width': 3.0, opacity: 0.9 });
    return { g, x, idx: i };
  });

  // Beat 2-4: 漆黑缠金巨大圣枪 Rhongomyniad（垂直枪尖朝上）
  const lanceGroup = group(root);
  // 枪柄基部
  add(lanceGroup, 'rect', { x: -12, y: 120, width: 24, height: 220, fill: `url(#${prefix}-metal)`, stroke: sub, 'stroke-width': 1.2 });
  // 巨型螺旋圆锥枪身
  path(lanceGroup, 'M0 -285 L-42 124 L42 124Z', { fill: `url(#${prefix}-metal)`, stroke: sub, 'stroke-width': 1.8 });
  // 枪身缠金螺旋肋纹
  const lanceHelix = path(lanceGroup, 'M-38 118 Q36 86 -26 42 T18 -56 T-10 -158 T0 -268', {
    stroke: sub, 'stroke-width': 4.0, 'stroke-linecap': 'round', opacity: 0.95
  });
  const lanceIceHelix = path(lanceGroup, 'M38 118 Q-36 86 26 42 T-18 -56 T10 -158 T0 -268', {
    stroke: main, 'stroke-width': 2.8, 'stroke-linecap': 'round', opacity: 0.9
  });
  // 护手十字金轮
  path(lanceGroup, 'M-78 122 L-24 102 L0 112 L24 102 L78 122 L38 144 L0 132 L-38 144Z', {
    fill: '#D8B35C', stroke: '#FFFFFF', 'stroke-width': 1.3
  });
  const lanceTipHalo = halo(lanceGroup, 64, 110, 0.82);
  put(lanceTipHalo, 'translate(0 -220)');

  // Beat 4: 通天螺旋白金光炮
  const beamGroup = group(root);
  const beamOuter = add(beamGroup, 'rect', { x: -175, y: -420, width: 350, height: 840, fill: `url(#${prefix}-beam)`, opacity: 0 });
  const beamCore = add(beamGroup, 'rect', { x: -44, y: -420, width: 88, height: 840, fill: '#FFFFFF', opacity: 0 });
  const helixA = path(beamGroup, helixPath(142, 2.4, 0), { stroke: main, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.86 });
  const helixB = path(beamGroup, helixPath(142, 2.4, Math.PI), { stroke: sub, 'stroke-width': 11, 'stroke-linecap': 'round', opacity: 0.88 });

  // 水平圣枪激波光环
  const shockRings = [0, 1, 2, 3].map((i) =>
    add(root, 'ellipse', {
      cx: 0, cy: 112 - i * 86, rx: 10, ry: 4,
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 5.0 - i * 0.9, opacity: 0
    })
  );

  const lockStar = glint(root, 0, -200, 195, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0FAFF', opacity: 0 });
  const needleLine = add(root, 'line', { x1: 0, y1: -420, x2: 0, y2: 420, stroke: sub, 'stroke-width': 2.0, opacity: 0 });

  // 解体立方碎片
  const cubeShards = Array.from({ length: 24 }, () => ({
    a: rand() * tau,
    spd: 140 + rand() * 320,
    w: 10 + rand() * 16,
    h: 8 + rand() * 14,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 6
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));
    const hoodOp = pulse(t, 0.04, 0.20, 0.56, 0.72);
    hoodShadowL.setAttribute('opacity', (hoodOp * 0.72).toFixed(3));
    hoodShadowR.setAttribute('opacity', (hoodOp * 0.72).toFixed(3));

    // Beat 1: 亚德立方显现 → 解体
    const cubeOp = pulse(t, 0.02, 0.10, 0.16, 0.24);
    const cubeSc = lerp(0.45, 1.08, easeOutCubic(clamp(t / 0.14))) * lerp(1, 1.8, ramp(0.16, 0.24, t));
    put(addCubeGroup, `rotate(${(t * 90).toFixed(1)}) scale(${cubeSc.toFixed(3)})`, cubeOp.toFixed(3));

    // 金环锁链展开旋转
    const chainOp = pulse(t, 0.14, 0.28, 0.56, 0.72);
    sealChainGroup.setAttribute('opacity', chainOp.toFixed(3));
    goldRings.forEach((rg, i) => {
      const ez = easeOutCubic(clamp((t - 0.14 - i * 0.03) / 0.18));
      const sc = lerp(0.4, 1.05, ez) * (1 + pulse(t, 0.54, 0.62, 0.66, 0.72) * 0.55);
      put(rg.g, `translate(0 ${(i - 1) * 58}) rotate(${(rg.spec.rot + Math.sin(t * 4 + i) * 8).toFixed(1)}) scale(${sc.toFixed(3)})`, chainOp.toFixed(3));
    });

    // Beat 2-3: 十三道冰蓝光柱逐一亮起并向枪身汇入
    const pilOp = pulse(t, 0.20, 0.36, 0.53, 0.59);
    const pullIn = easeInCubic(clamp((t - 0.38) / 0.17));
    pillarsGroup.setAttribute('opacity', pilOp.toFixed(3));
    thirteenPillars.forEach((pl) => {
      const on = easeOutCubic(clamp((t - 0.20 - pl.idx * 0.015) / 0.09));
      const shiftX = -pl.x * pullIn * 0.96;
      put(pl.g, `translate(${shiftX.toFixed(1)} 0)`, (pilOp * on).toFixed(3));
    });

    // 圣枪 Rhongomyniad 浮现 → 蓄能微颤 → 贯穿白金光炮
    const lanceOp = pulse(t, 0.18, 0.34, 0.74, 0.88);
    const lanceY = lerp(120, -28, easeOutCubic(clamp((t - 0.18) / 0.22)));
    const lanceTrem = t >= 0.48 && t < 0.56 ? Math.sin(t * 320) * 2.2 : 0;
    put(lanceGroup, `translate(${lanceTrem.toFixed(1)} ${lanceY.toFixed(1)}) scale(${lerp(0.84, 1.08, ramp(0.45, 0.58, t)).toFixed(3)})`, lanceOp.toFixed(3));
    lanceHelix.setAttribute('opacity', (0.7 + 0.3 * Math.sin(t * 24)).toFixed(2));
    lanceIceHelix.setAttribute('opacity', (0.7 + 0.3 * Math.cos(t * 24)).toFixed(2));

    const starOp = pulse(t, 0.44, 0.54, 0.58, 0.65);
    put(lockStar, `translate(0 -200) rotate(${(t * 26).toFixed(1)}) scale(${(195 * lerp(0.3, 1.4, starOp)).toFixed(1)})`, starOp.toFixed(3));

    // Beat 4: 通天螺旋白金光炮
    const beamOp = pulse(t, 0.555, 0.59, 0.74, 0.89);
    if (beamOp > 0.01) {
      const bW = (1 + 0.18 * Math.sin(t * 88)) * lerp(1.38, 0.52, ramp(0.66, 0.89, t));
      put(beamOuter, `scale(${bW.toFixed(3)} 1)`, (beamOp * 0.94).toFixed(3));
      put(beamCore, `scale(${lerp(1.42, 0.24, ramp(0.58, 0.89, t)).toFixed(3)} 1)`, (beamOp * 0.98).toFixed(3));
      helixA.setAttribute('d', helixPath(148 * bW, 2.5, t * 22));
      helixB.setAttribute('d', helixPath(148 * bW, 2.5, t * 22 + Math.PI));
      beamGroup.setAttribute('opacity', beamOp.toFixed(3));
      light(back, 0, 0, 320 * beamOp, 480, beamOp * 0.58, false);
      light(front, 0, -40, 210 * beamOp, 360, beamOp * 0.86, true);
    } else {
      beamGroup.setAttribute('opacity', 0);
    }

    shockRings.forEach((el, i) => {
      const q = (t - 0.56 - i * 0.04) / 0.27;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (48 + 580 * ez).toFixed(1));
      el.setAttribute('ry', (16 + 110 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.25 * 0.94).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.558 && t < 0.592 ? (0.72 * (1 - (t - 0.558) / 0.034)).toFixed(2) : 0);

    // Beat 5: 圣辉细针
    const needleOp = pulse(t, 0.82, 0.88, 0.94, 1);
    needleLine.setAttribute('opacity', (needleOp * 0.82).toFixed(2));

    // Canvas 2D: 亚德解体金属碎片
    if (t >= 0.14 && t < 0.50) {
      const q = clamp((t - 0.14) / 0.36);
      front.save();
      front.globalCompositeOperation = 'source-over';
      cubeShards.forEach((sh) => {
        const dist = sh.spd * easeOutCubic(q);
        front.save();
        front.translate(Math.cos(sh.a) * dist, Math.sin(sh.a) * dist * 0.72);
        front.rotate(sh.rot0 + sh.spin * q);
        front.globalAlpha = (1 - q) ** 1.2 * 0.85;
        front.fillStyle = sh.w > 18 ? sub : '#3B4454';
        front.strokeStyle = main;
        front.lineWidth = 1.2;
        front.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        front.strokeRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
        front.restore();
      });
      front.restore();
    }

    // 粒子：十三封印汇聚 → 通天光炮升腾 → 冰蓝余尘飘落
    if (t >= 0.20 && t < 0.56) {
      const pull = ramp(0.20, 0.52, t);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.1 + p.u) % 1);
        const r = 20 + f * 320;
        spark(p.c * r, -20 + p.s * r * 0.9, -p.c * 22, -p.s * 18, 0.85 + p.z * 1.9, pull * (1 - f) * 0.82, i % 3 === 0);
      }
    } else if (t >= 0.56 && t < 0.88) {
      const blast = pulse(t, 0.56, 0.60, 0.75, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 980;
        const y = 360 - ((t - 0.56) * 1450 + p.v * 520) % 720;
        spark(x, y, (p.u - 0.5) * 18, -42 - p.w * 64, 1.0 + p.z * 2.3, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.86) {
      const frost = pulse(t, 0.86, 0.90, 0.95, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 860;
        const y = -260 + ((t - 0.86) * 320 + p.v * 460) % 520;
        light(front, x, y, 2.6 + p.w * 4.8, 2.6 + p.w * 4.8, frost * 0.46, i % 3 === 0);
      }
    }
  });
}
