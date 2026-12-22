import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 亨利·杰基尔 · 隐秘之罪的游戏（Dangerous Game）
// 5.6s 五拍编排：翠绿药剂管微涌 → 玻璃龟裂与毒雾喷涌 → 冷蓝碎裂瞬停 → 猩红裂面反转与双面剪影错位爪痕爆发 → 狂乱余脉冲
const defaults = {
  id: 'jekyll_hyde_dangerous_game',
  mainColor: '#3CE888',
  subColor: '#FF2A4A',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawJekyllHyde);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.38 && t < 0.50) {
    amp = 3.2 * ramp(0.38, 0.50, t);
  } else if (t >= 0.51 && t < 0.74) {
    amp = 18.5 * (1 - (t - 0.51) / 0.23) ** 1.3;
  } else if (t >= 0.74 && t < 0.86) {
    amp = 3.5 * (1 - ramp(0.74, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 285) * 0.65 + Math.cos(t * 435 + 0.3) * 0.35) * amp,
    sy: (Math.cos(t * 320 + 0.7) * 0.55 + Math.sin(t * 470 + 1.5) * 0.45) * amp
  };
}

function drawJekyllHyde(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 6109) ^ 0xD1E4);

  const coldBlue = '#2A88C8';

  // 前半段：冷蓝理智背景
  const bgJekyll = add(defs, 'radialGradient', { id: `${prefix}-bg-cool`, cx: '50%', cy: '50%', r: '88%' });
  add(bgJekyll, 'stop', { offset: '0%', 'stop-color': '#103D4A', 'stop-opacity': 0.94 });
  add(bgJekyll, 'stop', { offset: '55%', 'stop-color': '#071B2A', 'stop-opacity': 0.96 });
  add(bgJekyll, 'stop', { offset: '100%', 'stop-color': '#020810', 'stop-opacity': 0.98 });

  // 后半段：猩红狂暴裂面背景
  const bgHyde = add(defs, 'radialGradient', { id: `${prefix}-bg-red`, cx: '50%', cy: '50%', r: '88%' });
  add(bgHyde, 'stop', { offset: '0%', 'stop-color': '#5E0819', 'stop-opacity': 0.95 });
  add(bgHyde, 'stop', { offset: '52%', 'stop-color': '#26030A', 'stop-opacity': 0.97 });
  add(bgHyde, 'stop', { offset: '100%', 'stop-color': '#090104', 'stop-opacity': 0.98 });

  // 药剂翠绿渐变
  const serumGrad = add(defs, 'linearGradient', { id: `${prefix}-serum`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(serumGrad, 'stop', { offset: '0%', 'stop-color': '#108848' });
  add(serumGrad, 'stop', { offset: '55%', 'stop-color': main });
  add(serumGrad, 'stop', { offset: '100%', 'stop-color': '#C8FFE0' });

  const root = group(scene);
  const bgCool = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg-cool)`, opacity: 0 });
  const bgRed = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg-red)`, opacity: 0 });

  // 裂纹网络（前半冷蓝、后半瞬翻猩红）
  const crackGroup = group(root);
  const crackPaths = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * tau + (rand() - 0.5) * 0.22;
    let d = 'M0 0';
    let r = 0;
    let ang = a;
    for (let s = 1; s <= 5; s++) {
      r += 75 + rand() * 88;
      ang += (rand() - 0.5) * 0.28;
      d += ` L${(Math.cos(ang) * r).toFixed(1)} ${(Math.sin(ang) * r).toFixed(1)}`;
    }
    return path(crackGroup, d, {
      stroke: coldBlue, 'stroke-width': i % 3 === 0 ? 3.8 : 2.2, opacity: 0
    });
  });

  // 翠绿药剂玻璃管
  const vialGroup = group(root);
  const vialHalo = halo(vialGroup, 145, 190, 0);
  // 管体玻璃
  add(vialGroup, 'rect', { x: -34, y: -125, width: 68, height: 228, rx: 34, fill: '#061B1A', 'fill-opacity': 0.72, stroke: '#9CE8FF', 'stroke-width': 3.4 });
  // 翠绿药剂液柱
  const serumEl = add(vialGroup, 'rect', { x: -26, y: -38, width: 52, height: 132, rx: 26, fill: `url(#${prefix}-serum)` });
  // 塞子与高光条
  add(vialGroup, 'rect', { x: -40, y: -146, width: 80, height: 22, rx: 6, fill: '#4A3320', stroke: '#D2A679', 'stroke-width': 2 });
  add(vialGroup, 'line', { x1: -18, y1: -102, x2: -18, y2: 72, stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.55 });
  // 管面裂缝
  const vialCracks = path(vialGroup, 'M-30 -28 L4 -4 L-12 36 L24 62 M4 -4 L28 -36 M-12 36 L-28 58', {
    stroke: '#FFFFFF', 'stroke-width': 2.6, opacity: 0
  });

  // 双面剪影错位爆发（左理智青蓝半面 vs 右狂暴猩红半面）
  const splitGroup = group(root);
  const silLeft = path(splitGroup, 'M0 -175 C-75 -175 -120 -115 -112 -25 C-108 38 -82 95 -148 185 L0 185 Z', {
    fill: '#0A2C40', stroke: main, 'stroke-width': 3.2, opacity: 0
  });
  const silRight = path(splitGroup, 'M0 -175 C75 -175 120 -115 112 -25 C108 38 82 95 148 185 L0 185 Z', {
    fill: '#2E030D', stroke: sub, 'stroke-width': 3.6, opacity: 0
  });
  // 狂暴猩红眼瞳
  const eyeLeft = path(splitGroup, 'M-58 -45 L-18 -32 L-48 -20 Z', { fill: main, opacity: 0 });
  const eyeRight = path(splitGroup, 'M58 -52 L16 -30 L54 -18 Z', { fill: '#FFFFFF', opacity: 0 });

  // 5 道撕裂全屏的猩红爪痕
  const clawGroup = group(root);
  const claws = Array.from({ length: 5 }, (_, i) => {
    const off = (i - 2) * 58;
    const d = `M${-520 + off * 0.4} ${-260 + off} Q${off * 0.3} ${off * 0.85} ${520 + off * 0.4} ${210 + off}`;
    const outer = path(clawGroup, d, { stroke: sub, 'stroke-width': 18 - Math.abs(i - 2) * 3, 'stroke-linecap': 'round', opacity: 0 });
    const core = path(clawGroup, d, { stroke: '#FFFFFF', 'stroke-width': 5 - Math.abs(i - 2) * 0.8, 'stroke-linecap': 'round', opacity: 0 });
    return { outer, core, delay: i * 0.022 };
  });

  // 狂乱脉冲环
  const pulseRings = Array.from({ length: 4 }, (_, i) => add(root, 'circle', {
    r: 40, stroke: i % 2 === 0 ? sub : '#FFFFFF', 'stroke-width': i === 0 ? 5.5 : 2.8, opacity: 0
  }));

  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFE4E8', opacity: 0 });

  // 确定性飞溅玻璃碎片与翠绿毒雾团（Canvas 2D）
  const glassShards = Array.from({ length: 52 }, (_, i) => {
    const a = rand() * tau;
    const spd = 180 + rand() * 480;
    return {
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 60,
      size: 10 + rand() * 20,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 14,
      green: i % 3 === 0
    };
  });

  const gasPuffs = Array.from({ length: 28 }, () => ({
    x: (rand() - 0.5) * 160,
    y: -30 + (rand() - 0.5) * 140,
    vx: (rand() - 0.5) * 340,
    vy: -80 - rand() * 220,
    r: 22 + rand() * 48,
    phase: rand()
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    // 冷蓝 → 猩红 瞬间翻转
    const flipped = t >= 0.51;
    const env = pulse(t, 0.0, 0.12, 0.86, 1.0);
    bgCool.setAttribute('opacity', (flipped ? 0 : env).toFixed(3));
    bgRed.setAttribute('opacity', (flipped ? env : 0).toFixed(3));

    // 裂纹生长与变色
    const crackAmt = ramp(0.20, 0.48, t);
    const crackOp = pulse(t, 0.20, 0.34, 0.80, 0.96);
    crackPaths.forEach((p, i) => {
      p.setAttribute('stroke', flipped ? sub : (i % 2 === 0 ? main : coldBlue));
      p.setAttribute('opacity', (crackOp * (flipped ? 0.95 : 0.72)).toFixed(2));
      p.setAttribute('stroke-dasharray', '900');
      p.setAttribute('stroke-dashoffset', ((1 - crackAmt) * 900).toFixed(1));
    });

    // 药剂管摇颤并破裂
    const vialOp = pulse(t, 0.04, 0.16, 0.49, 0.53);
    const trem = t >= 0.32 && t < 0.50 ? Math.sin(t * 360) * 4.5 : 0;
    put(vialGroup, `translate(${trem.toFixed(1)} 0) scale(${lerp(0.86, 1.12, ramp(0.06, 0.48, t)).toFixed(3)})`, vialOp.toFixed(3));
    vialHalo.setAttribute('opacity', (vialOp * 0.85).toFixed(2));
    const bubbleY = -44 + Math.sin(t * 28) * 6;
    serumEl.setAttribute('y', bubbleY.toFixed(1));
    vialCracks.setAttribute('opacity', ramp(0.22, 0.44, t).toFixed(2));

    // 双面剪影错位爆发
    const silOp = pulse(t, 0.42, 0.52, 0.78, 0.92);
    const shift = flipped ? lerp(38, 12, ramp(0.51, 0.78, t)) * Math.sin(t * 88) : 0;
    silLeft.setAttribute('opacity', (silOp * (flipped ? 0.65 : 0.55)).toFixed(2));
    silRight.setAttribute('opacity', (silOp * (flipped ? 0.92 : 0.25)).toFixed(2));
    put(silLeft, `translate(${(-shift - (flipped ? 18 : 0)).toFixed(1)} ${(-Math.abs(shift) * 0.3).toFixed(1)})`);
    put(silRight, `translate(${(shift + (flipped ? 18 : 0)).toFixed(1)} ${(Math.abs(shift) * 0.3).toFixed(1)})`);
    eyeLeft.setAttribute('opacity', pulse(t, 0.18, 0.30, 0.49, 0.52).toFixed(2));
    eyeRight.setAttribute('opacity', (flipped ? pulse(t, 0.51, 0.55, 0.78, 0.90) : 0).toFixed(2));

    // 5 道撕裂全屏猩红爪痕
    claws.forEach(({ outer, core, delay }) => {
      const q = (t - 0.52 - delay) / 0.32;
      if (q <= 0 || q >= 1) {
        outer.setAttribute('opacity', 0);
        core.setAttribute('opacity', 0);
        return;
      }
      const draw = easeOutCubic(ramp(0, 0.24, q));
      const fade = 1 - ramp(0.55, 1.0, q);
      outer.setAttribute('opacity', (fade * 0.95).toFixed(2));
      core.setAttribute('opacity', (fade * 0.96).toFixed(2));
      outer.setAttribute('stroke-dasharray', '1400');
      outer.setAttribute('stroke-dashoffset', ((1 - draw) * 1400).toFixed(1));
      core.setAttribute('stroke-dasharray', '1400');
      core.setAttribute('stroke-dashoffset', ((1 - draw) * 1400).toFixed(1));
    });

    // 猩红狂乱脉冲环
    pulseRings.forEach((el, i) => {
      const q = (t - 0.515 - i * 0.048) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('r', (45 + 620 * easeOutCubic(q)).toFixed(1));
      el.setAttribute('opacity', ((1 - q) * 0.88).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.505 && t < 0.542 ? (0.82 * (1 - (t - 0.505) / 0.037)).toFixed(2) : 0);

    // Canvas 2D: 翠绿毒雾喷涌与玻璃碎裂
    front.save();
    if (t >= 0.26 && t < 0.72) {
      const qGas = ramp(0.26, 0.54, t);
      const fadeGas = 1 - ramp(0.54, 0.72, t);
      front.globalCompositeOperation = 'lighter';
      gasPuffs.forEach((gp) => {
        const px = gp.x + gp.vx * qGas * 0.8;
        const py = gp.y + gp.vy * qGas * 0.8;
        front.globalAlpha = fadeGas * 0.22;
        front.fillStyle = flipped && gp.phase > 0.5 ? sub : main;
        front.beginPath();
        front.arc(px, py, gp.r * (0.6 + qGas * 1.1), 0, tau);
        front.fill();
      });
    }
    if (t >= 0.49 && t < 0.86) {
      front.globalCompositeOperation = 'source-over';
      glassShards.forEach((sh) => {
        const q = (t - 0.49) / 0.34;
        if (q <= 0 || q >= 1) return;
        const px = sh.vx * easeOutCubic(q);
        const py = sh.vy * q + 300 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(sh.rot0 + sh.spin * q);
        front.globalAlpha = (1 - q) * 0.92;
        front.fillStyle = sh.green ? main : (flipped ? '#FFD8DE' : '#D8FAFF');
        front.beginPath();
        front.moveTo(-sh.size * 0.5, -sh.size * 0.28);
        front.lineTo(sh.size * 0.55, 0);
        front.lineTo(-sh.size * 0.2, sh.size * 0.38);
        front.closePath();
        front.fill();
        front.restore();
      });
    }
    front.restore();

    // 粒子：前半翠绿气泡 → 后半猩红狂脉冲
    if (!flipped) {
      const amt = ramp(0.06, 0.48, t);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const y = 110 - ((t * 480 + p.v * 260) % 280);
        const x = (p.u - 0.5) * 140 * (1 + ramp(0.3, 0.5, t) * 1.8);
        light(front, x, y, 2.8 + p.w * 5.0, 2.8 + p.w * 5.0, amt * 0.55, false);
      }
    } else {
      const blast = pulse(t, 0.51, 0.56, 0.78, 0.96);
      light(back, 0, 0, 380 * blast, 280 * blast, blast * 0.48, true);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const r = 40 + ((t - 0.51) * 920 + p.u * 420) % 580;
        const x = p.c * r * 1.25;
        const y = p.s * r * 0.85;
        spark(x, y, p.c * 32, p.s * 32, 1.2 + p.z * 2.2, blast * 0.85, i % 4 !== 0);
      }
    }
  });
}
