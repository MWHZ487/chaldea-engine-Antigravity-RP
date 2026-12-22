import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 赫费斯提翁〔Faker〕 · 赫卡忒之轮 (Hecatic Wheel)
// 6.0s 五拍编排：暗紫三面月光天空裂纹 → 紫月魔轮与黄金神威双轮高速旋展 → 斜裂轨迹锁定 → 战车雷电斜穿撕裂空间+月蚀火环 → 雷烬余痕
const defaults = {
  id: 'hephaestion_faker_hecatic',
  mainColor: '#8A54FF',
  subColor: '#FFD166',
  durationMs: 6000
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
  return playTemplate(container, opts, defaults, drawHecatic);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.55) {
    amp = 2.6 * ramp(0.48, 0.55, t);
  } else if (t >= 0.55 && t < 0.76) {
    amp = 18.0 * (1 - (t - 0.55) / 0.21) ** 1.35;
  } else if (t >= 0.76 && t < 0.86) {
    amp = 3.0 * (1 - ramp(0.76, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 284) * 0.58 + Math.cos(t * 428 + 0.6) * 0.42) * amp * 1.15,
    sy: (Math.cos(t * 268 + 0.9) * 0.56 + Math.sin(t * 452 + 1.8) * 0.44) * amp
  };
}

// 雷电折线
function boltPath(x0, y0, x1, y1, segs, amp, rand) {
  const pts = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const off = (rand() - 0.5) * 2 * amp;
    pts.push([x0 + dx * f + nx * off, y0 + dy * f + ny * off]);
  }
  pts.push([x1, y1]);
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
}

// 车轮辐条组构建
function buildWheel(parent, add, path, r, spokes, color, accent, crescentMode = false) {
  const g = add(parent, 'g');
  add(g, 'circle', { r, stroke: color, 'stroke-width': 10, opacity: 0.35 });
  add(g, 'circle', { r, stroke: accent, 'stroke-width': 3.6, opacity: 0.95 });
  add(g, 'circle', { r: r * 0.82, stroke: color, 'stroke-width': 2.2, 'stroke-dasharray': crescentMode ? '18 10' : 'none', opacity: 0.82 });
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * tau;
    const x1 = Math.cos(a) * r * 0.2;
    const y1 = Math.sin(a) * r * 0.2;
    const x2 = Math.cos(a) * r;
    const y2 = Math.sin(a) * r;
    add(g, 'line', { x1, y1, x2, y2, stroke: i % 2 === 0 ? accent : color, 'stroke-width': i % 2 === 0 ? 4.2 : 2.6 });
    // 外缘尖刃/月刃
    if (crescentMode && i % 4 === 0) {
      const deg = (a * 180) / Math.PI;
      path(g, `M${r - 6} -22 Q${r + 36} 0 ${r - 6} 22 Q${r + 14} 0 ${r - 6} -22Z`, {
        transform: `rotate(${deg.toFixed(1)})`, fill: accent, stroke: '#FFFFFF', 'stroke-width': 1.0, opacity: 0.92
      });
    } else if (!crescentMode) {
      const deg = (a * 180) / Math.PI;
      path(g, `M${r - 4} -8 L${r + 24} 0 L${r - 4} 8Z`, {
        transform: `rotate(${deg.toFixed(1)})`, fill: accent, opacity: 0.88
      });
    }
  }
  add(g, 'circle', { r: r * 0.22, fill: '#120822', stroke: accent, 'stroke-width': 3.5 });
  add(g, 'circle', { r: r * 0.09, fill: '#FFFFFF' });
  return g;
}

function drawHecatic(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 511) + 89);

  // 暗紫雷暴夜空背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '48%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3A196E', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#180B33', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#06030F', 'stop-opacity': 0.99 });

  // 月蚀火环渐变
  const eclipseGrad = add(defs, 'radialGradient', { id: `${prefix}-eclipse` });
  add(eclipseGrad, 'stop', { offset: '0%', 'stop-color': '#070210', 'stop-opacity': 0.96 });
  add(eclipseGrad, 'stop', { offset: '42%', 'stop-color': '#0B0418', 'stop-opacity': 0.94 });
  add(eclipseGrad, 'stop', { offset: '52%', 'stop-color': sub, 'stop-opacity': 1 });
  add(eclipseGrad, 'stop', { offset: '66%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(eclipseGrad, 'stop', { offset: '100%', 'stop-color': '#2B0B66', 'stop-opacity': 0 });

  // 斜裂雷电轨迹渐变
  const slashGrad = add(defs, 'linearGradient', { id: `${prefix}-slash`, x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  add(slashGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(slashGrad, 'stop', { offset: '30%', 'stop-color': main, 'stop-opacity': 0.95 });
  add(slashGrad, 'stop', { offset: '55%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(slashGrad, 'stop', { offset: '82%', 'stop-color': sub, 'stop-opacity': 0.95 });
  add(slashGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 上方三面月相徽章（上弦 / 蚀满 / 下弦）
  const moonsGroup = group(root);
  [-150, 0, 150].forEach((mx, i) => {
    const mg = group(moonsGroup);
    add(mg, 'circle', { r: i === 1 ? 34 : 26, fill: i === 1 ? '#090314' : sub, stroke: i === 1 ? sub : main, 'stroke-width': 2.5 });
    if (i === 0) add(mg, 'circle', { cx: 10, cy: 0, r: 22, fill: '#180B33' });
    if (i === 2) add(mg, 'circle', { cx: -10, cy: 0, r: 22, fill: '#180B33' });
    if (i === 1) add(mg, 'circle', { r: 27, stroke: main, 'stroke-width': 3.2, fill: 'none', opacity: 0.85 });
    put(mg, `translate(${mx} -228)`);
  });

  // Beat 2: 暗紫三面月光魔轮 & 黄金神威车轮
  const leftWheelWrap = group(root);
  const purpleWheel = buildWheel(leftWheelWrap, add, path, 158, 12, main, '#D2B5FF', true);
  const rightWheelWrap = group(root);
  const goldWheel = buildWheel(rightWheelWrap, add, path, 146, 8, '#A96B10', sub, false);

  // 两轮间紫金雷电桥
  const arcBoltsGroup = group(root);
  const arcBolts = Array.from({ length: 4 }, (_, i) => ({
    glow: path(arcBoltsGroup, '', { stroke: i % 2 === 0 ? main : sub, 'stroke-width': 7.5, 'stroke-linecap': 'round', opacity: 0.6 }),
    core: path(arcBoltsGroup, '', { stroke: '#FFFFFF', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.96 })
  }));

  // Beat 3-4: 战车斜穿雷电裂隙轨迹 (-22° 斜角)
  const rushAxis = group(root);
  const guideLine = add(rushAxis, 'line', { x1: -760, y1: 0, x2: 760, y2: 0, stroke: sub, 'stroke-width': 2.0, opacity: 0 });
  const rushRibbon = add(rushAxis, 'rect', { x: -780, y: -56, width: 1560, height: 112, fill: `url(#${prefix}-slash)`, opacity: 0 });
  const rushCore = add(rushAxis, 'rect', { x: -780, y: -14, width: 1560, height: 28, fill: '#FFFFFF', opacity: 0 });
  // 疾驰战车残影（双轮+角形车厢）
  const chariotShadow = group(rushAxis);
  path(chariotShadow, 'M-90 -42 L34 -24 L86 -54 L46 28 L-90 28Z', { fill: '#190830', stroke: sub, 'stroke-width': 2.2, opacity: 0.92 });
  add(chariotShadow, 'circle', { cx: -48, cy: 28, r: 44, stroke: main, 'stroke-width': 5.0, fill: '#0C031A' });
  add(chariotShadow, 'circle', { cx: 36, cy: 28, r: 36, stroke: sub, 'stroke-width': 4.0, fill: '#0C031A' });
  const chariotGlow = halo(chariotShadow, 150, 75, 0.85);
  put(chariotGlow, 'translate(-12 0)');

  // 撕裂空间的闪电束
  const tearBolts = Array.from({ length: 6 }, (_, i) => ({
    d: boltPath(-700, (i - 2.5) * 44, 700, (i - 2.5) * 44, 16, 28, rand),
    i
  })).map((b) => ({
    glow: path(rushAxis, b.d, { stroke: b.i % 2 === 0 ? main : sub, 'stroke-width': 7.0, opacity: 0 }),
    core: path(rushAxis, b.d, { stroke: '#FFFFFF', 'stroke-width': 2.0, opacity: 0 })
  }));

  // Beat 4: 赫卡忒月蚀火环爆发
  const eclipseGroup = group(root);
  const eclipseRing = add(eclipseGroup, 'circle', { r: 285, fill: `url(#${prefix}-eclipse)`, opacity: 0 });
  const eclipseCoreRim = add(eclipseGroup, 'circle', { r: 128, stroke: sub, 'stroke-width': 6.5, fill: 'none', opacity: 0 });
  const shockRings = [0, 1, 2].map((i) =>
    add(root, 'circle', {
      r: 30, stroke: i === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 5.2 - i * 1.2, opacity: 0
    })
  );

  const impactStar = glint(root, 0, 0, 290, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F3EAFF', opacity: 0 });
  const scarLine = add(rushAxis, 'line', { x1: -660, y1: 0, x2: 660, y2: 0, stroke: main, 'stroke-width': 2.0, opacity: 0 });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);
    put(rushAxis, 'rotate(-20)');

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));

    // 三面月相显现
    const moonsOp = pulse(t, 0.04, 0.18, 0.62, 0.78);
    put(moonsGroup, `translate(0 ${lerp(-24, 0, easeOutCubic(clamp(t / 0.22))).toFixed(1)})`, (moonsOp * 0.92).toFixed(3));

    // 双轮旋展逼近
    const wOp = pulse(t, 0.14, 0.28, 0.55, 0.62);
    const wIn = easeOutCubic(clamp((t - 0.14) / 0.24));
    const speed = 1 + ramp(0.28, 0.55, t) * 4.2;
    const lwX = lerp(-430, -185, wIn);
    const rwX = lerp(430, 185, wIn);
    const trem = t >= 0.48 && t < 0.55 ? Math.sin(t * 320) * 2.4 : 0;
    put(leftWheelWrap, `translate(${(lwX + trem).toFixed(1)} 16) scale(${lerp(0.75, 1.0, wIn).toFixed(2)})`, wOp.toFixed(3));
    purpleWheel.setAttribute('transform', `rotate(${(t * 240 * speed).toFixed(1)})`);
    put(rightWheelWrap, `translate(${(rwX - trem).toFixed(1)} -10) scale(${lerp(0.75, 1.0, wIn).toFixed(2)})`, wOp.toFixed(3));
    goldWheel.setAttribute('transform', `rotate(${(-t * 290 * speed).toFixed(1)})`);

    // 紫金雷电桥（确定性相位跳动）
    const boltOp = pulse(t, 0.22, 0.34, 0.55, 0.60);
    if (boltOp > 0.02) {
      const tickRand = randomSource((Math.floor(t * 30) + 1) * 997);
      arcBolts.forEach((b) => {
        const d = boltPath(lwX + 90, 16, rwX - 90, -10, 9, 28, tickRand);
        b.glow.setAttribute('d', d);
        b.core.setAttribute('d', d);
      });
      arcBoltsGroup.setAttribute('opacity', boltOp.toFixed(3));
    } else {
      arcBoltsGroup.setAttribute('opacity', 0);
    }

    // Beat 3: 斜裂轨迹预警
    const guideOp = pulse(t, 0.40, 0.50, 0.545, 0.59);
    guideLine.setAttribute('opacity', (guideOp * 0.9).toFixed(3));

    // Beat 4: 战车斜穿雷电撕裂空间 + 赫卡忒月蚀火环
    const rushOp = pulse(t, 0.545, 0.575, 0.72, 0.86);
    if (rushOp > 0.01) {
      const rScY = lerp(1.38, 0.16, ramp(0.60, 0.86, t));
      put(rushRibbon, `scale(1 ${rScY.toFixed(3)})`, (rushOp * 0.9).toFixed(3));
      put(rushCore, `scale(1 ${(rScY * 1.15).toFixed(3)})`, rushOp.toFixed(3));
      const chProg = easeInCubic(clamp((t - 0.545) / 0.10));
      put(chariotShadow, `translate(${lerp(-780, 780, chProg).toFixed(1)} 0)`, pulse(t, 0.545, 0.56, 0.63, 0.66).toFixed(3));
      tearBolts.forEach((tb, i) => {
        const bo = pulse(t, 0.55 + i * 0.012, 0.58 + i * 0.012, 0.68, 0.80);
        tb.glow.setAttribute('opacity', (bo * 0.72).toFixed(3));
        tb.core.setAttribute('opacity', (bo * 0.95).toFixed(3));
      });
      light(back, 0, 0, 580 * rushOp, 220 * rushOp, rushOp * 0.56, false);
      light(front, 0, 0, 260 * rushOp, 220 * rushOp, rushOp * 0.88, true);
    } else {
      rushRibbon.setAttribute('opacity', 0);
      rushCore.setAttribute('opacity', 0);
      chariotShadow.setAttribute('opacity', 0);
      tearBolts.forEach((tb) => {
        tb.glow.setAttribute('opacity', 0);
        tb.core.setAttribute('opacity', 0);
      });
    }

    // 月蚀火环爆扩
    const ecOp = pulse(t, 0.575, 0.615, 0.76, 0.92);
    if (ecOp > 0.01) {
      const ecSc = lerp(0.28, 1.95, easeOutQuint(clamp((t - 0.575) / 0.28)));
      put(eclipseGroup, `scale(${ecSc.toFixed(3)})`, ecOp.toFixed(3));
      eclipseRing.setAttribute('opacity', ecOp.toFixed(3));
      eclipseCoreRim.setAttribute('opacity', (ecOp * 0.95).toFixed(3));
    } else {
      eclipseRing.setAttribute('opacity', 0);
      eclipseCoreRim.setAttribute('opacity', 0);
    }

    shockRings.forEach((el, i) => {
      const q = (t - 0.578 - i * 0.04) / 0.27;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('r', (40 + 580 * easeOutCubic(q)).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.25 * 0.94).toFixed(3));
    });

    const impOp = pulse(t, 0.572, 0.598, 0.68, 0.80);
    put(impactStar, `rotate(${(t * 28).toFixed(1)}) scale(${(290 * lerp(0.3, 1.55, impOp)).toFixed(1)})`, impOp.toFixed(3));

    flash.setAttribute('opacity', t >= 0.575 && t < 0.608 ? (0.68 * (1 - (t - 0.575) / 0.033)).toFixed(2) : 0);

    // Beat 5: 空间裂痕余烬
    const scarOp = pulse(t, 0.80, 0.86, 0.94, 1);
    scarLine.setAttribute('opacity', (scarOp * 0.78).toFixed(2));

    // 粒子：双轮蓄能火花 → 紫金雷电爆散 → 灰烬缓落
    if (t >= 0.16 && t < 0.55) {
      const ch = ramp(0.16, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const side = i % 2 === 0 ? lwX : rwX;
        const r = 135 + p.v * 70;
        const ang = p.a + t * (i % 2 === 0 ? 5.2 : -5.6);
        spark(side + Math.cos(ang) * r, Math.sin(ang) * r, -Math.sin(ang) * 26, Math.cos(ang) * 22, 0.9 + p.z * 1.9, ch * 0.8, i % 3 === 0);
      }
    } else if (t >= 0.55 && t < 0.86) {
      const blast = pulse(t, 0.55, 0.59, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.66); i++) {
        const p = pool[i];
        const q = clamp((t - 0.55) / 0.31);
        const r = 30 + easeOutCubic(q) * (180 + p.v * 500);
        spark(p.c * r * 1.25, p.s * r * 0.95, p.c * 34, p.s * 24, 1.0 + p.z * 2.4, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.95, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 900;
        const y = (p.v - 0.5) * 500 + (t - 0.84) * 120;
        light(front, x, y, 2.5 + p.w * 4.5, 2.5 + p.w * 4.5, emb * 0.45, i % 2 === 0);
      }
    }
  });
}
