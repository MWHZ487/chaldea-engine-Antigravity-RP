import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 守望者（Watcher）· 群影之观测（Watcher's Trials）
// 5.4s 五拍编排：幽蓝天球展开 → 六重罗盘星环与白鲸游鸟穿轨 → 瞳孔校准锁死 → 耀蓝观测锁定爆发 → 星轨归寂
// 1. 0.00–0.21 观测天球展阵：深海幽蓝天球经纬线与外框刻度渐显
// 2. 0.21–0.47 六座罗盘星环与群影穿轨：六重嵌套罗盘星环交错旋转，白鲸虚影与游鸟剪影穿过星轨
// 3. 0.47–0.55 锁死凝滞：六环骤然对齐正交十字准星，中心守望者瞳孔微颤聚焦
// 4. 0.55–0.80 观测瞳孔骤亮：中心晶瞳迸发刺目冰蓝光芒，四重星环激波与全屏测绘视线炸开
// 5. 0.80–1.00 远海星尘：星环缓散为细锐刻度弧，孤鲸尾光消融于深空蓝
const defaults = {
  id: 'watcher_observation',
  mainColor: '#58C8FF',
  subColor: '#E2F4FF',
  durationMs: 5400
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
  return playTemplate(container, opts, defaults, drawWatcherObservation);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.47 && t < 0.55) {
    amp = 1.6 * ramp(0.47, 0.55, t);
  } else if (t >= 0.55 && t < 0.70) {
    amp = 12 * (1 - (t - 0.55) / 0.15) ** 1.5;
  } else if (t >= 0.70 && t < 0.80) {
    amp = 2.0 * (1 - ramp(0.70, 0.80, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 340) * 0.55 + Math.cos(t * 510 + 0.3) * 0.45) * amp,
    sy: (Math.cos(t * 390 + 0.6) * 0.55 + Math.sin(t * 540 + 1.1) * 0.45) * amp
  };
}

function whalePath() {
  return 'M-110 8 C-78 -26 -24 -42 36 -28 C78 -18 106 -2 126 12 ' +
    'C100 18 72 24 44 26 C52 38 40 48 22 38 C-16 36 -60 28 -96 18 ' +
    'L-132 34 L-120 8 L-138 -14 Z';
}

function birdPath(wingLift) {
  const y = -10 * wingLift;
  return `M-20 ${y.toFixed(1)} Q-8 ${(-14 * wingLift).toFixed(1)} 0 0 Q8 ${(-14 * wingLift).toFixed(1)} 20 ${y.toFixed(1)} Q8 ${(-4 * wingLift).toFixed(1)} 0 3 Q-8 ${(-4 * wingLift).toFixed(1)} -20 ${y.toFixed(1)} Z`;
}

function drawWatcherObservation(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 3085) + 13);

  // 幽蓝观测天球背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#123A5C', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#061529', 'stop-opacity': 0.97 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020710', 'stop-opacity': 0.99 });

  // 白鲸虚影渐变
  const whaleGrad = add(defs, 'linearGradient', { id: `${prefix}-whale`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(whaleGrad, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0.18 });
  add(whaleGrad, 'stop', { offset: '52%', 'stop-color': main, 'stop-opacity': 0.56 });
  add(whaleGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.9 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const centerHalo = halo(root, 440, 440, 0);

  // Beat 1: 天球经纬底纹
  const globeGroup = group(root);
  add(globeGroup, 'circle', { r: 300, stroke: main, 'stroke-width': 1.5, opacity: 0.45 });
  [-195, -98, 0, 98, 195].forEach((ry) => {
    add(globeGroup, 'ellipse', { rx: 300, ry: Math.max(24, Math.abs(ry)), stroke: sub, 'stroke-width': 0.85, opacity: 0.25 });
  });
  [-210, -110, 0, 110, 210].forEach((rx) => {
    add(globeGroup, 'ellipse', { rx: Math.max(22, Math.abs(rx)), ry: 300, stroke: sub, 'stroke-width': 0.85, opacity: 0.25 });
  });

  // Beat 2: 六座半透明罗盘星环层层嵌套
  const ringSpecs = [
    { r: 318, rx: 318, ry: 318, tilt: 0, dash: '26 12 4 12', spd: 18, w: 2.0, ticks: 24 },
    { r: 268, rx: 268, ry: 175, tilt: 22, dash: 'none', spd: -28, w: 1.8, ticks: 16 },
    { r: 222, rx: 222, ry: 140, tilt: -28, dash: '14 8', spd: 36, w: 1.6, ticks: 12 },
    { r: 178, rx: 178, ry: 178, tilt: 0, dash: '8 6', spd: -44, w: 2.2, ticks: 16 },
    { r: 132, rx: 132, ry: 88, tilt: 38, dash: 'none', spd: 56, w: 1.5, ticks: 8 },
    { r: 92, rx: 92, ry: 92, tilt: 0, dash: '4 4', spd: -70, w: 1.8, ticks: 12 }
  ];
  const compassRings = ringSpecs.map((spec, idx) => {
    const outer = group(root);
    const inner = group(outer);
    add(inner, 'ellipse', {
      rx: spec.rx,
      ry: spec.ry,
      stroke: idx % 2 === 0 ? main : sub,
      'stroke-width': spec.w,
      'stroke-dasharray': spec.dash,
      fill: idx % 2 === 0 ? 'rgba(88,200,255,0.03)' : 'none',
      opacity: 0.88
    });
    // 罗盘刻度与星芒指针
    for (let k = 0; k < spec.ticks; k++) {
      const a = (k / spec.ticks) * tau;
      const major = k % 4 === 0;
      const x1 = Math.cos(a) * spec.rx;
      const y1 = Math.sin(a) * spec.ry;
      const x2 = Math.cos(a) * (spec.rx - (major ? 16 : 7));
      const y2 = Math.sin(a) * (spec.ry - (major ? 16 : 7));
      add(inner, 'line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: major ? '#FFFFFF' : sub, 'stroke-width': major ? 1.8 : 0.9, opacity: major ? 0.9 : 0.55 });
    }
    if (idx === 0 || idx === 3) {
      // 四向罗盘尖针
      [0, 90, 180, 270].forEach((deg) => {
        const ng = group(inner);
        put(ng, `rotate(${deg})`);
        path(ng, `M0 ${-spec.ry - 16} L7 ${-spec.ry + 6} L-7 ${-spec.ry + 6} Z`, { fill: '#FFFFFF', opacity: 0.82 });
      });
    }
    return { outer, inner, spec };
  });

  // Beat 2: 虚影白鲸与游鸟剪影穿过星轨
  const whaleGroup = group(root);
  path(whaleGroup, whalePath(), { fill: `url(#${prefix}-whale)`, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  add(whaleGroup, 'circle', { cx: 68, cy: -8, r: 2.6, fill: '#FFFFFF' });

  const birds = Array.from({ length: 7 }, (_, i) => {
    const el = path(root, birdPath(1), { fill: sub, opacity: 0.82 });
    return { el, offset: i * 0.085, radius: 155 + (i % 3) * 58, yBias: (i - 3) * 26, scale: 0.55 + rand() * 0.45 };
  });

  // Beat 3-4: 中心观测瞳孔与准星
  const eyeGroup = group(root);
  path(eyeGroup, 'M-96 0 Q0 -56 96 0 Q0 56 -96 0 Z', { fill: '#082540', stroke: sub, 'stroke-width': 2.6 });
  add(eyeGroup, 'circle', { r: 36, stroke: main, 'stroke-width': 2.8, fill: '#0C3E66' });
  add(eyeGroup, 'circle', { r: 20, fill: '#FFFFFF' });
  add(eyeGroup, 'circle', { r: 9, fill: '#05223B' });
  add(eyeGroup, 'circle', { cx: -6, cy: -6, r: 3.5, fill: '#FFFFFF' });

  // 全屏测绘准星视线
  const reticleGroup = group(root);
  const sightLines = [
    add(reticleGroup, 'line', { x1: -720, y1: 0, x2: 720, y2: 0, stroke: sub, 'stroke-width': 1.6 }),
    add(reticleGroup, 'line', { x1: 0, y1: -420, x2: 0, y2: 420, stroke: sub, 'stroke-width': 1.6 }),
    add(reticleGroup, 'line', { x1: -520, y1: -360, x2: 520, y2: 360, stroke: main, 'stroke-width': 1.0, 'stroke-dasharray': '12 8' }),
    add(reticleGroup, 'line', { x1: -520, y1: 360, x2: 520, y2: -360, stroke: main, 'stroke-width': 1.0, 'stroke-dasharray': '12 8' })
  ];
  const brackets = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([bx, by]) => {
    const g = group(reticleGroup);
    path(g, `M${bx * 26} 0 L0 0 L0 ${by * 26}`, { stroke: '#FFFFFF', 'stroke-width': 3.2 });
    return { g, bx, by };
  });

  // 四重锁定激波环
  const shockRings = [0, 1, 2, 3].map(() => add(root, 'circle', { r: 20, stroke: sub, 'stroke-width': 2.5, opacity: 0 }));
  const lockGlint = glint(root, 0, 0, 1, '#FFFFFF');
  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#E2F6FF', opacity: 0 });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0, 0.09, 0.88, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    centerHalo.setAttribute('opacity', (pulse(t, 0.12, 0.44, 0.72, 0.96) * 0.7).toFixed(3));
    put(globeGroup, `rotate(${(t * 14).toFixed(1)}) scale(${lerp(0.65, 1, easeOutCubic(clamp(t / 0.24))).toFixed(3)})`, (pulse(t, 0.01, 0.18, 0.78, 0.96) * 0.85).toFixed(3));

    // 六座罗盘星环展开 → 对齐锁死
    const ringOp = pulse(t, 0.06, 0.22, 0.76, 0.96);
    const alignAmt = easeOutCubic(clamp((t - 0.44) / 0.09));
    compassRings.forEach((cr, idx) => {
      const enter = easeOutCubic(clamp((t - 0.05 - idx * 0.025) / 0.18));
      const tiltNow = lerp(cr.spec.tilt, 0, alignAmt * 0.85);
      const rot = t < 0.48 ? t * cr.spec.spd : 0.48 * cr.spec.spd + (t - 0.48) * cr.spec.spd * 0.25;
      put(cr.outer, `rotate(${tiltNow.toFixed(1)}) scale(${(lerp(0.35, 1, enter) * (1 + ramp(0.55, 0.78, t) * 0.18)).toFixed(3)})`, (ringOp * enter).toFixed(3));
      put(cr.inner, `rotate(${rot.toFixed(1)})`);
    });

    // 白鲸虚影优雅游过星轨
    const wQ = clamp((t - 0.16) / 0.44);
    const wOp = pulse(t, 0.16, 0.24, 0.50, 0.62);
    if (wOp > 0.01) {
      const wx = lerp(-430, 430, wQ);
      const wy = Math.sin(wQ * Math.PI * 1.4) * -90 + 18;
      const wRot = Math.cos(wQ * Math.PI * 1.4) * -14;
      put(whaleGroup, `translate(${wx.toFixed(1)} ${wy.toFixed(1)}) rotate(${wRot.toFixed(1)}) scale(${lerp(0.78, 1.18, wQ).toFixed(2)})`, (wOp * 0.88).toFixed(3));
    } else {
      whaleGroup.setAttribute('opacity', 0);
    }

    // 游鸟剪影环绕星轨飞掠
    const bOp = pulse(t, 0.18, 0.26, 0.50, 0.60);
    birds.forEach((b, i) => {
      const q = clamp((t - 0.18 - b.offset * 0.5) / 0.42);
      const ang = lerp(-2.4, 1.6, q) + i * 0.12;
      const bx = Math.cos(ang) * b.radius * 1.4;
      const by = Math.sin(ang) * b.radius * 0.58 + b.yBias;
      const flap = Math.sin(t * 28 + i * 1.3);
      b.el.setAttribute('d', birdPath(0.35 + 0.65 * Math.abs(flap)));
      put(b.el, `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${(ang * 25).toFixed(1)}) scale(${b.scale.toFixed(2)})`, (bOp * (1 - q * 0.35)).toFixed(3));
    });

    // 中心观测瞳孔睁开锁死
    const eyeOp = pulse(t, 0.34, 0.46, 0.72, 0.88);
    const lidOpen = easeOutCubic(clamp((t - 0.36) / 0.14));
    const eyeTrem = t >= 0.47 && t < 0.55 ? Math.sin(t * 360) * 2.0 : 0;
    put(eyeGroup, `translate(${eyeTrem.toFixed(1)} 0) scale(${lerp(0.6, 1.15, ramp(0.45, 0.62, t)).toFixed(3)} ${Math.max(0.08, lidOpen).toFixed(3)})`, eyeOp.toFixed(3));

    // 全屏准星与四角锁定框合拢
    const retOp = pulse(t, 0.45, 0.53, 0.74, 0.92);
    reticleGroup.setAttribute('opacity', retOp.toFixed(3));
    sightLines.forEach((ln, i) => {
      ln.setAttribute('opacity', (retOp * (i < 2 ? 0.85 : 0.42)).toFixed(3));
    });
    const clampIn = easeOutCubic(clamp((t - 0.48) / 0.08));
    brackets.forEach((br) => {
      const dist = lerp(260, 74, clampIn) * lerp(1, 1.25, ramp(0.68, 0.86, t));
      put(br.g, `translate(${(-br.bx * dist).toFixed(1)} ${(-br.by * dist).toFixed(1)})`);
    });

    // 四重观测激波环
    shockRings.forEach((el, i) => {
      const q = (t - 0.55 - i * 0.048) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('r', (32 + 600 * easeOutCubic(q)).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.9).toFixed(3));
    });

    const glintOp = pulse(t, 0.53, 0.56, 0.62, 0.74);
    put(lockGlint, `translate(0 0) scale(${(glintOp * 115).toFixed(1)})`, (glintOp * 0.96).toFixed(3));
    flash.setAttribute('opacity', t >= 0.55 && t < 0.585 ? (0.58 * (1 - (t - 0.55) / 0.035)).toFixed(3) : 0);

    // Canvas 2D 锁步震屏
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    if (t >= 0.14 && t < 0.55) {
      const trOp = pulse(t, 0.14, 0.28, 0.48, 0.55);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const a = p.a + t * (1.2 + p.w * 1.4);
        const r = 70 + p.u * 360;
        light(front, Math.cos(a) * r, Math.sin(a) * r * 0.78, 2.2 + p.z * 4.2, 2.2 + p.z * 4.2, trOp * 0.48, i % 3 === 0);
      }
    } else if (t >= 0.55 && t < 0.84) {
      const blast = pulse(t, 0.55, 0.58, 0.70, 0.84);
      light(back, 0, 0, 480 * blast, 440 * blast, blast * 0.64, false);
      light(front, 0, 0, 240 * blast, 240 * blast, blast * 0.85, true);
      for (let i = 0; i < Math.floor(pool.length * 0.54); i++) {
        const p = pool[i];
        const dist = ((t - 0.55) * 1160 + p.v * 280) % 640;
        spark(p.c * dist, p.s * dist * 0.85, -p.c * 38, -p.s * 32, 0.9 + p.z * 2.0, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const aft = pulse(t, 0.82, 0.86, 0.93, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1060;
        const y = (p.v - 0.5) * 620 - (t - 0.82) * 80;
        light(front, x, y, 2.4 + p.w * 4.4, 2.4 + p.w * 4.4, aft * 0.42, i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });
}
