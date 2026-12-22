import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 宫本武藏 · 六道五轮·俱利伽罗天象（Rikudou Gorin）
// 6.8s 五拍编排：五轮汉字法轮依次显现，仁王四臂与水火双刀交错斩下，烈焰大日莲与龙首刀气贯破全屏
// 1. 0.00–0.25 五轮显相：地・水・火・风・空 五重赤金汉字法轮于穹背依次旋开
// 2. 0.25–0.49 仁王四臂＆二天一流：四臂仁王残影张开，黑红火刃与墨蓝水刃沿对向弧线聚拢
// 3. 0.49–0.55 天象凝滞：五轮炽金全亮，双刀于中央交错成X锁角，尖锐十字衍射耀斑
// 4. 0.55–0.82 俱利伽罗破屏：交叉巨型赤金双斩裂屏，烈焰大日莲盛开，龙首刀气贯破中央
// 5. 0.82–1.00 烬莲余 trace：金色莲屑与赤红余烬升腾，X型淡金刀痕缓散
const defaults = {
  id: 'miyamoto_musashi_rikudou',
  mainColor: '#FF3B2E',
  subColor: '#FFE066',
  durationMs: 6800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawMusashi);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.49 && t < 0.55) {
    amp = 2.8 * ramp(0.49, 0.55, t);
  } else if (t >= 0.55 && t < 0.76) {
    amp = 19.5 * (1 - (t - 0.55) / 0.21) ** 1.3;
  } else if (t >= 0.76 && t < 0.86) {
    amp = 3.5 * (1 - ramp(0.76, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.55 + Math.cos(t * 428 + 0.3) * 0.45) * amp,
    sy: (Math.cos(t * 316 + 0.9) * 0.55 + Math.sin(t * 452 + 1.8) * 0.45) * amp
  };
}

// 莲瓣轮廓（单瓣沿 +Y 朝上绘制）
function lotusPetalPath(w, h) {
  return `M0 0 C${(-w * 0.75).toFixed(1)} ${(-h * 0.34).toFixed(1)}, ${(-w * 0.48).toFixed(1)} ${(-h * 0.78).toFixed(1)}, 0 ${(-h).toFixed(1)} C${(w * 0.48).toFixed(1)} ${(-h * 0.78).toFixed(1)}, ${(w * 0.75).toFixed(1)} ${(-h * 0.34).toFixed(1)}, 0 0Z`;
}

// 仁王挥刀弧臂剪影
function nioArmPath(side, upper) {
  const s = side;
  const y0 = upper ? -78 : 16;
  const y1 = upper ? -185 : 88;
  return `M${(s * 54).toFixed(1)} ${y0} Q${(s * 145).toFixed(1)} ${(y0 + (upper ? -62 : 20)).toFixed(1)}, ${(s * 228).toFixed(1)} ${y1} Q${(s * 255).toFixed(1)} ${(y1 + (upper ? -12 : 12)).toFixed(1)}, ${(s * 265).toFixed(1)} ${(y1 + (upper ? 8 : -8)).toFixed(1)} Q${(s * 208).toFixed(1)} ${(y0 + (upper ? -14 : 52)).toFixed(1)}, ${(s * 52).toFixed(1)} ${(y0 + 34).toFixed(1)}Z`;
}

function drawMusashi(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 炽赤水墨背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '48%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#520E0A', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '50%', 'stop-color': '#1C0506', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#090202', 'stop-opacity': 0.99 });

  // 烈焰大日莲瓣渐变
  const lotusGrad = add(defs, 'linearGradient', { id: `${prefix}-lotus`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(lotusGrad, 'stop', { offset: '0%', 'stop-color': '#8A0808', 'stop-opacity': 0.9 });
  add(lotusGrad, 'stop', { offset: '45%', 'stop-color': main, 'stop-opacity': 0.96 });
  add(lotusGrad, 'stop', { offset: '84%', 'stop-color': sub, 'stop-opacity': 0.98 });
  add(lotusGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });

  // 赤火刀弧渐变
  const fireSlash = add(defs, 'linearGradient', { id: `${prefix}-fire`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(fireSlash, 'stop', { offset: '0%', 'stop-color': '#FF1A10', 'stop-opacity': 0 });
  add(fireSlash, 'stop', { offset: '32%', 'stop-color': main, 'stop-opacity': 0.95 });
  add(fireSlash, 'stop', { offset: '54%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(fireSlash, 'stop', { offset: '78%', 'stop-color': sub, 'stop-opacity': 0.92 });
  add(fireSlash, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 黑蓝水刃刀弧渐变
  const waterSlash = add(defs, 'linearGradient', { id: `${prefix}-water`, x1: '100%', y1: '0%', x2: '0%', y2: '100%' });
  add(waterSlash, 'stop', { offset: '0%', 'stop-color': '#0E1F40', 'stop-opacity': 0 });
  add(waterSlash, 'stop', { offset: '34%', 'stop-color': '#387BFF', 'stop-opacity': 0.92 });
  add(waterSlash, 'stop', { offset: '54%', 'stop-color': '#F0F7FF', 'stop-opacity': 1 });
  add(waterSlash, 'stop', { offset: '78%', 'stop-color': '#180E1A', 'stop-opacity': 0.92 });
  add(waterSlash, 'stop', { offset: '100%', 'stop-color': '#FF3B2E', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 背景大日金轮光环
  const mandalaHalo = halo(root, 440, 440, 0);
  const mandalaRing = group(root);
  add(mandalaRing, 'circle', { r: 282, stroke: sub, 'stroke-width': 2.0, 'stroke-dasharray': '16 10', opacity: 0.72 });
  add(mandalaRing, 'circle', { r: 256, stroke: main, 'stroke-width': 3.5, opacity: 0.85 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * tau;
    add(mandalaRing, 'line', {
      x1: (Math.cos(a) * 256).toFixed(1), y1: (Math.sin(a) * 256).toFixed(1),
      x2: (Math.cos(a) * (i % 2 === 0 ? 298 : 274)).toFixed(1),
      y2: (Math.sin(a) * (i % 2 === 0 ? 298 : 274)).toFixed(1),
      stroke: i % 2 === 0 ? sub : main, 'stroke-width': i % 2 === 0 ? 2.4 : 1.4, opacity: 0.82
    });
  }

  // Beat 4: 烈焰大日莲（双层16瓣盛开）
  const lotusGroup = group(root);
  const outerPetals = [];
  const innerPetals = [];
  for (let i = 0; i < 16; i++) {
    const p = path(lotusGroup, lotusPetalPath(56, 305), {
      fill: `url(#${prefix}-lotus)`,
      stroke: sub, 'stroke-width': 1.8,
      transform: `rotate(${(i * 360 / 16).toFixed(1)})`,
      opacity: 0.9
    });
    outerPetals.push(p);
  }
  for (let i = 0; i < 12; i++) {
    const p = path(lotusGroup, lotusPetalPath(44, 215), {
      fill: `url(#${prefix}-lotus)`,
      stroke: '#FFFFFF', 'stroke-width': 1.5,
      transform: `rotate(${(i * 360 / 12 + 15).toFixed(1)})`,
      opacity: 0.95
    });
    innerPetals.push(p);
  }

  // Beat 2: 仁王四臂残影（背后展臂持刀轮廓）
  const nioGroup = group(root);
  [
    { side: -1, upper: true, rot: -28 },
    { side: -1, upper: false, rot: 22 },
    { side: 1, upper: true, rot: 28 },
    { side: 1, upper: false, rot: -22 }
  ].forEach((a) => {
    const ag = group(nioGroup);
    path(ag, nioArmPath(a.side, a.upper), {
      fill: '#240808', stroke: sub, 'stroke-width': 2.2, opacity: 0.82
    });
    // 仁王手持太刀刃影
    const tipX = a.side * 250;
    const tipY = a.upper ? -180 : 84;
    path(ag, `M${tipX} ${tipY} Q${tipX + a.side * 120} ${tipY - 75} ${tipX + a.side * 210} ${tipY - 120} Q${tipX + a.side * 110} ${tipY - 52} ${tipX} ${tipY + 14}Z`, {
      fill: a.upper ? sub : main, opacity: 0.78
    });
  });

  // Beat 1: 五轮赤金汉字法轮（地・水・火・风・空 环拱于背后）
  const kanjiSpecs = [
    { ch: '地', x: -245, y: 118, delay: 0.03, color: '#E8A848' },
    { ch: '水', x: -175, y: -118, delay: 0.075, color: '#58A8FF' },
    { ch: '空', x: 0, y: -215, delay: 0.12, color: '#FFF2A8' },
    { ch: '风', x: 175, y: -118, delay: 0.165, color: '#FF7050' },
    { ch: '火', x: 245, y: 118, delay: 0.21, color: '#FF3B2E' }
  ];
  const gorinRings = kanjiSpecs.map((spec) => {
    const g = group(root);
    add(g, 'circle', { r: 52, fill: '#1A0404', stroke: sub, 'stroke-width': 3.2 });
    add(g, 'circle', { r: 44, stroke: spec.color, 'stroke-width': 2.2, 'stroke-dasharray': '10 6' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * tau;
      add(g, 'line', {
        x1: (Math.cos(a) * 44).toFixed(1), y1: (Math.sin(a) * 44).toFixed(1),
        x2: (Math.cos(a) * 58).toFixed(1), y2: (Math.sin(a) * 58).toFixed(1),
        stroke: sub, 'stroke-width': 2.2
      });
    }
    const text = add(g, 'text', {
      x: 0, y: 16, 'text-anchor': 'middle',
      fill: '#FFF8D8', stroke: main, 'stroke-width': 1.2,
      'font-size': 48, 'font-weight': 900,
      'font-family': '"Noto Serif SC", "Songti SC", "KaiTi", serif'
    });
    text.textContent = spec.ch;
    return { g, spec };
  });

  // Beat 2-3: 黑红水火二天一流双刀弧光
  const bladesGroup = group(root);
  const fireBlade = path(bladesGroup, 'M-460 -240 Q-160 -210 180 120 Q-180 -140 -460 -195Z', {
    fill: `url(#${prefix}-fire)`, stroke: '#FFFFFF', 'stroke-width': 1.5
  });
  const waterBlade = path(bladesGroup, 'M460 -240 Q160 -210 -180 120 Q180 -140 460 -195Z', {
    fill: `url(#${prefix}-water)`, stroke: '#CBE6FF', 'stroke-width': 1.5
  });

  // Beat 3: 中央十字锁刃星芒
  const crossGlint = glint(root, 0, 0, 1.0, '#FFFFFF');
  crossGlint.setAttribute('opacity', 0);

  // Beat 4: 交叉撕裂全屏的赤金 X-斩击
  const xSlashGroup = group(root);
  const xSlashA = path(xSlashGroup, 'M-760 -390 Q-40 -45 760 390 Q35 28 -760 -310Z', {
    fill: `url(#${prefix}-fire)`
  });
  const xSlashACore = path(xSlashGroup, 'M-760 -358 Q0 0 760 358 Q0 -12 -760 -342Z', { fill: '#FFFFFF' });
  const xSlashB = path(xSlashGroup, 'M760 -390 Q40 -45 -760 390 Q-35 28 760 -310Z', {
    fill: `url(#${prefix}-fire)`
  });
  const xSlashBCore = path(xSlashGroup, 'M760 -358 Q0 0 -760 358 Q0 -12 760 -342Z', { fill: '#FFFFFF' });

  // Beat 4: 俱利伽罗龙首刀气剪影（居中穿刺）
  const dragonHeadGroup = group(root);
  path(dragonHeadGroup,
    'M-260 60 Q-120 -65 30 -95 L-18 -175 L82 -118 L155 -168 L142 -96 Q240 -68 295 0 L195 16 L248 64 L132 58 Q68 128 -20 98 L40 48 Q-110 85 -260 60Z',
    { fill: '#1E0303', stroke: sub, 'stroke-width': 3.5, opacity: 0.96 }
  );
  // 龙焰鬃毛
  path(dragonHeadGroup,
    'M-18 -175 Q-120 -190 -240 -120 Q-145 -115 -80 -62 M82 -118 Q-30 -215 -160 -205 M-20 98 Q-140 165 -280 125',
    { stroke: main, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.88 }
  );
  // 炽烈龙目
  add(dragonHeadGroup, 'polygon', { points: '85,-42 135,-56 122,-24', fill: '#FFFFFF' });
  add(dragonHeadGroup, 'polygon', { points: '90,-41 128,-50 118,-28', fill: sub });

  // 冲击闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF2CC', opacity: 0 });

  // Beat 5: 余留细长 X 刀痕
  const scarA = add(root, 'line', { x1: -660, y1: -320, x2: 660, y2: 320, stroke: sub, 'stroke-width': 2.2, opacity: 0 });
  const scarB = add(root, 'line', { x1: 660, y1: -320, x2: -660, y2: 320, stroke: main, 'stroke-width': 2.2, opacity: 0 });

  const rand = randomSource(opts.seed ?? 1645);
  const petals = Array.from({ length: 46 }, () => ({
    x: (rand() - 0.5) * 320,
    y: (rand() - 0.5) * 260,
    vx: (rand() - 0.5) * 860,
    vy: (rand() - 0.5) * 580,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 14,
    size: 8 + rand() * 14,
    delay: 0.54 + rand() * 0.14
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.10, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    mandalaHalo.setAttribute('opacity', (pulse(t, 0.05, 0.25, 0.78, 0.94) * 0.78).toFixed(3));

    // 大日法轮旋转
    const mOp = pulse(t, 0.04, 0.22, 0.76, 0.92);
    put(mandalaRing, `rotate(${(t * 42).toFixed(1)}) scale(${lerp(0.68, 1.12, ramp(0.04, 0.58, t)).toFixed(3)})`, mOp.toFixed(3));

    // 五轮汉字依次显现并在 Beat 4 轰然扩张
    gorinRings.forEach(({ g, spec }, idx) => {
      const enter = easeOutCubic(ramp(spec.delay, spec.delay + 0.10, t));
      const blast = easeOutCubic(ramp(0.55, 0.72, t));
      const fade = 1 - ramp(0.76, 0.90, t);
      const scale = lerp(0.25, 1.0, enter) + blast * 0.35;
      const gx = spec.x * (1 + blast * 0.38);
      const gy = spec.y * (1 + blast * 0.28);
      const shakeG = t >= 0.49 && t < 0.55 ? Math.sin(t * 250 + idx) * 2.5 : 0;
      put(g, `translate(${(gx + shakeG).toFixed(1)} ${gy.toFixed(1)}) scale(${scale.toFixed(3)})`, (enter * fade).toFixed(3));
    });

    // 仁王四臂残影
    const nioOp = pulse(t, 0.24, 0.36, 0.56, 0.72);
    const nioScale = lerp(0.72, 1.18, easeOutCubic(ramp(0.24, 0.58, t)));
    put(nioGroup, `scale(${nioScale.toFixed(3)})`, (nioOp * 0.88).toFixed(3));

    // 二天一流双刀交错斩下
    const bIn = easeInOutCubic(ramp(0.28, 0.51, t));
    const bFade = 1 - ramp(0.55, 0.64, t);
    put(fireBlade, `translate(${lerp(-210, 0, bIn).toFixed(1)} ${lerp(-140, 0, bIn).toFixed(1)}) rotate(${lerp(-24, 0, bIn).toFixed(1)})`, (ramp(0.28, 0.34, t) * bFade).toFixed(3));
    put(waterBlade, `translate(${lerp(210, 0, bIn).toFixed(1)} ${lerp(-140, 0, bIn).toFixed(1)}) rotate(${lerp(24, 0, bIn).toFixed(1)})`, (ramp(0.28, 0.34, t) * bFade).toFixed(3));

    // Beat 3 十字星芒锁定
    const glOp = pulse(t, 0.485, 0.53, 0.56, 0.60);
    put(crossGlint, `scale(${lerp(24, 195, glOp).toFixed(1)}) rotate(${(t * 110).toFixed(1)})`, (glOp * 0.98).toFixed(3));

    // Beat 4 烈焰大日莲盛开
    const lotusOpen = easeOutCubic(ramp(0.545, 0.72, t));
    const lotusFade = 1 - ramp(0.78, 0.95, t);
    put(lotusGroup, `scale(${lerp(0.15, 1.28, lotusOpen).toFixed(3)}) rotate(${(t * 28).toFixed(1)})`, (lotusOpen * lotusFade * 0.92).toFixed(3));

    // Beat 4 X-斩击
    const xOpen = easeOutCubic(ramp(0.55, 0.62, t));
    const xFade = 1 - ramp(0.68, 0.84, t);
    const xOp = xOpen * xFade;
    [xSlashA, xSlashB, xSlashACore, xSlashBCore].forEach((el) => el.setAttribute('opacity', xOp.toFixed(3)));
    put(xSlashGroup, `scale(${lerp(0.65, 1.12, xOpen).toFixed(3)})`);

    // 龙首刀气贯破全屏
    const dIn = easeOutCubic(ramp(0.56, 0.66, t));
    const dFade = 1 - ramp(0.74, 0.88, t);
    put(dragonHeadGroup, `translate(${lerp(-220, 48, dIn).toFixed(1)} ${lerp(36, -12, dIn).toFixed(1)}) scale(${lerp(0.45, 1.38, dIn).toFixed(3)})`, (dIn * dFade).toFixed(3));

    flash.setAttribute('opacity', t >= 0.548 && t < 0.588 ? (0.72 * (1 - (t - 0.548) / 0.040)).toFixed(3) : '0');

    // Beat 5 刀痕余迹
    const scOp = pulse(t, 0.78, 0.84, 0.92, 1);
    scarA.setAttribute('opacity', (scOp * 0.75).toFixed(3));
    scarB.setAttribute('opacity', (scOp * 0.65).toFixed(3));

    // Canvas 2D: 飞散烈焰莲瓣与金屑
    front.save();
    front.globalCompositeOperation = 'source-over';
    petals.forEach((pt, i) => {
      const q = (t - pt.delay) / 0.36;
      if (q <= 0 || q >= 1) return;
      const px = pt.x + pt.vx * q;
      const py = pt.y + pt.vy * q + 120 * q * q;
      front.save();
      front.translate(px, py);
      front.rotate(pt.rot0 + pt.spin * q);
      front.globalAlpha = ((1 - q) ** 1.15 * 0.9);
      front.fillStyle = i % 3 === 0 ? sub : main;
      front.beginPath();
      front.ellipse(0, 0, pt.size, pt.size * 0.42, 0, 0, tau);
      front.fill();
      front.restore();
    });
    front.restore();

    // 叠加辉光粒子
    if (t >= 0.14 && t < 0.55) {
      const pull = ramp(0.14, 0.52, t);
      for (let i = 0; i < Math.floor(pool.length * 0.40); i++) {
        const p = pool[i];
        const f = 1 - ((t * 1.9 + p.u) % 1);
        const r = 20 + f * 320;
        spark(p.c * r * 1.25, p.s * r * 0.82, -p.c * 24, -p.s * 24, 1.0 + p.z * 1.7, pull * (1 - f) * 0.8, i % 2 === 0);
      }
    } else if (t >= 0.55 && t < 0.86) {
      const blast = pulse(t, 0.55, 0.59, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const r = ((t - 0.55) * 1650 + p.v * 520) % 680;
        spark(p.c * r * 1.15, p.s * r * 0.82, p.c * 44, p.s * 34, 1.1 + p.z * 2.2, blast * 0.88, i % 2 === 0);
      }
      light(back, 0, 0, 420, 420, blast * 0.52, true);
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 960;
        const y = 280 - ((t - 0.84) * 580 + p.v * 340) % 520;
        light(front, x, y, 2.8 + p.w * 5.2, 2.8 + p.w * 5.2, emb * 0.44, i % 2 === 0);
      }
    }
  });
}
