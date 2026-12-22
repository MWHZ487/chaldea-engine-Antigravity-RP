import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 甲贺三郎 · 诹访大明神·地穴蛇行 (Suwa Great Dragon)
// 5.6s 五拍编排：地穴裂隙 → 碧鳞蛇影疾窜 → 终端咬合凝滞 → 妖气爆散与苦无十字闪 → 翠烬散尽
const defaults = {
  id: 'koga_saburo_suwa',
  mainColor: '#28D69B',
  subColor: '#E2FFF4',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawKogaSaburo);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.56) {
    amp = 2.2 * ramp(0.48, 0.56, t);
  } else if (t >= 0.56 && t < 0.72) {
    amp = 15.5 * (1 - (t - 0.56) / 0.16) ** 1.45;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 3.0 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.6 + Math.cos(t * 412 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 308 + 1.1) * 0.55 + Math.sin(t * 462 + 2.0) * 0.45) * amp
  };
}

// 生成锯齿裂隙折线
function jaggedCrack(x0, y0, x1, y1, segs, amp, rand) {
  const pts = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const off = (rand() - 0.5) * 2 * amp * Math.sin(f * Math.PI);
    pts.push([x0 + dx * f + nx * off, y0 + dy * f + ny * off]);
  }
  pts.push([x1, y1]);
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
}

// 生成蛇身鳞脊曲线采样
function buildSerpentPoints(angle0, progress, phase, dir) {
  const pts = [];
  const headR = lerp(580, 68, clamp(progress));
  const segCount = 18;
  for (let i = 0; i < segCount; i++) {
    const lag = i * 0.036;
    const f = clamp(progress - lag * 0.72);
    const r = lerp(630, 52, f);
    const spiral = angle0 + dir * (1 - f) * 2.15 + Math.sin(f * 10.5 + phase) * 0.24 * (1 - f * 0.5);
    const weave = Math.sin(f * 16 - i * 0.52 + phase) * (26 - i * 1.1);
    const x = Math.cos(spiral) * r + Math.cos(spiral + Math.PI / 2) * weave;
    const y = Math.sin(spiral) * r * 0.68 + Math.sin(spiral + Math.PI / 2) * weave * 0.68;
    pts.push({ x, y, r: headR, w: Math.max(2, (1 - i / segCount) * 18) });
  }
  return pts;
}

// 苦无剪影路径（沿 +X 轴向右指尖）
function kunaiPath(len = 92, w = 22) {
  return `M${len} 0 L${len * 0.15} ${-w} L${-len * 0.18} ${-w * 0.34} L${-len * 0.55} ${-w * 0.24} ` +
    `L${-len * 0.68} 0 L${-len * 0.55} ${w * 0.24} L${-len * 0.18} ${w * 0.34} L${len * 0.15} ${w}Z`;
}

function drawKogaSaburo(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 703) + 19);

  // 幽深地穴暗绿背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '62%', r: '82%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0C3D2E', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#041A15', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020907', 'stop-opacity': 0.98 });

  // 地面裂缝幽绿发光渐变
  const fissureGrad = add(defs, 'linearGradient', { id: `${prefix}-fissure`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(fissureGrad, 'stop', { offset: '0%', 'stop-color': '#042419', 'stop-opacity': 0 });
  add(fissureGrad, 'stop', { offset: '20%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(fissureGrad, 'stop', { offset: '50%', 'stop-color': sub, 'stop-opacity': 1 });
  add(fissureGrad, 'stop', { offset: '80%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(fissureGrad, 'stop', { offset: '100%', 'stop-color': '#042419', 'stop-opacity': 0 });

  // 爆心妖气渐变
  const burstGrad = add(defs, 'radialGradient', { id: `${prefix}-burst` });
  add(burstGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(burstGrad, 'stop', { offset: '22%', 'stop-color': sub, 'stop-opacity': 0.92 });
  add(burstGrad, 'stop', { offset: '56%', 'stop-color': main, 'stop-opacity': 0.55 });
  add(burstGrad, 'stop', { offset: '100%', 'stop-color': '#063B28', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 地面幽深裂隙与次生暗缝
  const fissureGroup = group(root);
  const mainCrackD = jaggedCrack(-640, 178, 640, 168, 22, 26, rand);
  const mainCrackGlow = path(fissureGroup, mainCrackD, {
    stroke: `url(#${prefix}-fissure)`, 'stroke-width': 26, 'stroke-linecap': 'round', opacity: 0.45
  });
  const mainCrackVoid = path(fissureGroup, mainCrackD, {
    stroke: '#010A07', 'stroke-width': 13, 'stroke-linecap': 'round', opacity: 0.96
  });
  const mainCrackCore = path(fissureGroup, mainCrackD, {
    stroke: sub, 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.95
  });
  const sideCracks = Array.from({ length: 8 }, (_, i) => {
    const sx = (i - 3.5) * 145 + (rand() - 0.5) * 50;
    const sy = 172 + (rand() - 0.5) * 14;
    const ex = sx + (rand() - 0.5) * 210;
    const ey = sy + (i % 2 === 0 ? -1 : 1) * (80 + rand() * 140);
    const d = jaggedCrack(sx, sy, ex, ey, 7, 18, rand);
    return {
      glow: path(fissureGroup, d, { stroke: main, 'stroke-width': 5.5, opacity: 0.7 }),
      core: path(fissureGroup, d, { stroke: sub, 'stroke-width': 1.5, opacity: 0.9 })
    };
  });

  // 诹访蛇鳞结界菱形阵（Beat 1–3）
  const crestGroup = group(root);
  for (let i = 0; i < 3; i++) {
    const r = 115 + i * 74;
    add(crestGroup, 'rect', {
      x: -r, y: -r, width: r * 2, height: r * 2,
      transform: `rotate(${45 + i * 15})`,
      stroke: i === 1 ? sub : main,
      'stroke-width': i === 0 ? 2.2 : 1.4,
      'stroke-dasharray': i === 2 ? '18 12' : 'none',
      opacity: 0.72 - i * 0.14
    });
  }
  const sealRing = add(crestGroup, 'circle', {
    r: 185, stroke: main, 'stroke-width': 1.8, 'stroke-dasharray': '12 8 2 8', opacity: 0.65
  });

  // Beat 2-4: 四道盘旋蛇影（SVG 鳞脊头尾 + Canvas 尾迹鳞光）
  const serpentAngles = [
    { a0: Math.PI * 0.18, dir: 1, phase: 0.0 },
    { a0: Math.PI * 0.78, dir: -1, phase: 1.5 },
    { a0: Math.PI * 1.25, dir: 1, phase: 3.1 },
    { a0: Math.PI * 1.82, dir: -1, phase: 4.4 }
  ];
  const serpentGroup = group(root);
  const serpents = serpentAngles.map((spec) => {
    const g = group(serpentGroup);
    const bodyGlow = path(g, '', { stroke: main, 'stroke-width': 22, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.36 });
    const bodyCore = path(g, '', { stroke: sub, 'stroke-width': 6.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.92 });
    const spine = path(g, '', { stroke: '#04291E', 'stroke-width': 2.2, 'stroke-dasharray': '6 10', opacity: 0.85 });
    const head = group(g);
    // 凌厉蛇首剪影
    path(head, 'M30 0 L6 -13 L-18 -8 L-10 0 L-18 8 L6 13Z', { fill: '#072E22', stroke: sub, 'stroke-width': 1.6 });
    // 蛇信
    path(head, 'M28 0 L42 -5 L38 -1 L48 0 L38 1 L42 5Z', { fill: sub, opacity: 0.95 });
    // 蛇瞳竖光
    add(head, 'ellipse', { cx: 8, cy: -5, rx: 4.2, ry: 1.5, fill: '#FFFFFF' });
    add(head, 'ellipse', { cx: 8, cy: 5, rx: 4.2, ry: 1.5, fill: '#FFFFFF' });
    return { g, spec, bodyGlow, bodyCore, spine, head };
  });

  // Beat 3-4: 终端锁定与苦无十字闪光
  const targetCross = group(root);
  const crossRings = [0, 1].map((i) =>
    add(targetCross, 'circle', {
      r: 36 + i * 32, stroke: i === 0 ? '#FFFFFF' : main,
      'stroke-width': i === 0 ? 1.8 : 1.2, 'stroke-dasharray': i === 1 ? '8 6' : 'none', opacity: 0.85
    })
  );
  const crosshairH = add(targetCross, 'line', { x1: -110, y1: 0, x2: 110, y2: 0, stroke: sub, 'stroke-width': 1.4, opacity: 0.78 });
  const crosshairV = add(targetCross, 'line', { x1: 0, y1: -110, x2: 0, y2: 110, stroke: sub, 'stroke-width': 1.4, opacity: 0.78 });

  // 四枚交错苦无十字闪
  const kunaiGroup = group(root);
  const kunais = [0, 90, 180, 270].map((deg) => {
    const kg = group(kunaiGroup);
    path(kg, kunaiPath(112, 22), { fill: '#083326', stroke: sub, 'stroke-width': 1.5 });
    path(kg, 'M108 0 L-22 0', { stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0.92 });
    add(kg, 'circle', { cx: -84, cy: 0, r: 9, stroke: sub, 'stroke-width': 2.2 });
    return { kg, deg };
  });

  // Beat 4: 十字妖气斩裂光刃与爆心
  const burstHalo = add(root, 'circle', { r: 220, fill: `url(#${prefix}-burst)`, opacity: 0 });
  const slashGroup = group(root);
  const slashBlades = [
    { ang: 0, len: 680, w: 34, c: main },
    { ang: 90, len: 430, w: 28, c: main },
    { ang: 45, len: 560, w: 18, c: sub },
    { ang: -45, len: 560, w: 18, c: sub }
  ].map((s) => {
    const g = group(slashGroup);
    path(g, `M${-s.len} 0 Q0 ${-s.w} ${s.len} 0 Q0 ${s.w} ${-s.len} 0Z`, { fill: s.c, opacity: 0.82 });
    path(g, `M${-s.len * 0.92} 0 Q0 ${-s.w * 0.3} ${s.len * 0.92} 0 Q0 ${s.w * 0.3} ${-s.len * 0.92} 0Z`, { fill: '#FFFFFF', opacity: 0.96 });
    return { g, ...s };
  });

  const impactStar = glint(root, 0, 0, 290, '#FFFFFF');
  const shockRings = [0, 1, 2].map((i) =>
    add(root, 'ellipse', {
      cx: 0, cy: 0, rx: 10, ry: 10,
      stroke: i === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 5 - i * 1.2, opacity: 0
    })
  );

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FFF6', opacity: 0 });
  const remnantLine = add(root, 'line', { x1: -480, y1: 172, x2: 480, y2: 170, stroke: main, 'stroke-width': 1.8, opacity: 0 });

  // 预烘焙翠鳞碎片
  const shards = Array.from({ length: 34 }, () => ({
    a: rand() * tau,
    spd: 240 + rand() * 520,
    size: 5 + rand() * 11,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 10,
    delay: 0.555 + rand() * 0.06
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));

    // Beat 1: 地穴裂隙撕开
    const crackOpen = easeOutCubic(clamp(t / 0.22));
    const crackFade = 1 - ramp(0.84, 1, t);
    const crackOp = crackOpen * crackFade;
    put(fissureGroup, `scale(${lerp(0.25, 1, crackOpen).toFixed(3)} 1)`, crackOp.toFixed(3));
    mainCrackGlow.setAttribute('stroke-width', (16 + 18 * Math.sin(t * 14) * 0.5 + pulse(t, 0.54, 0.58, 0.72, 0.85) * 18).toFixed(1));
    mainCrackVoid.setAttribute('opacity', (crackOp * 0.96).toFixed(3));
    mainCrackCore.setAttribute('opacity', (crackOp * (0.7 + 0.3 * Math.sin(t * 28))).toFixed(3));
    sideCracks.forEach((sc, i) => {
      const sq = easeOutCubic(clamp((t - 0.06 - i * 0.018) / 0.18));
      const so = sq * (1 - ramp(0.82, 0.98, t));
      sc.glow.setAttribute('opacity', (so * 0.75).toFixed(3));
      sc.core.setAttribute('opacity', (so * 0.95).toFixed(3));
    });

    // 蛇鳞结界阵展开与收束
    const crestOp = pulse(t, 0.06, 0.20, 0.52, 0.59);
    const crestSc = lerp(1.3, 0.92, easeOutCubic(clamp(t / 0.26))) * lerp(1, 0.32, easeInCubic(clamp((t - 0.36) / 0.2)));
    put(crestGroup, `rotate(${(t * 36).toFixed(1)}) scale(${crestSc.toFixed(3)})`, (crestOp * 0.85).toFixed(3));
    sealRing.setAttribute('transform', `rotate(${(-t * 58).toFixed(1)})`);

    // Beat 2-4: 四道蛇影盘旋疾窜 → 凝滞咬合 → 撞击贯穿
    const serpOp = pulse(t, 0.18, 0.28, 0.58, 0.68);
    if (serpOp > 0.01) {
      let prog;
      if (t < 0.48) {
        prog = lerp(0.05, 0.82, easeOutCubic((t - 0.18) / 0.30));
      } else if (t < 0.56) {
        prog = 0.82 + Math.sin(t * 240) * 0.012;
      } else {
        prog = lerp(0.82, 1.08, easeInCubic(clamp((t - 0.56) / 0.06)));
      }
      serpents.forEach(({ g, spec, bodyGlow, bodyCore, spine, head }) => {
        const pts = buildSerpentPoints(spec.a0, prog, spec.phase + t * 5.2, spec.dir);
        const d = 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L');
        bodyGlow.setAttribute('d', d);
        bodyCore.setAttribute('d', d);
        spine.setAttribute('d', d);
        const h = pts[0];
        const n = pts[1];
        const ang = (Math.atan2(h.y - n.y, h.x - n.x) * 180) / Math.PI;
        put(head, `translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${lerp(0.95, 1.35, ramp(0.45, 0.58, t)).toFixed(2)})`);
        g.setAttribute('opacity', serpOp.toFixed(3));
        // 蛇首光晕
        light(front, h.x, h.y, 46 * serpOp, 46 * serpOp, serpOp * 0.65, true);
      });
    } else {
      serpents.forEach(({ g }) => g.setAttribute('opacity', 0));
    }

    // Beat 3: 终端苦无准星锁定
    const crossOp = pulse(t, 0.36, 0.46, 0.54, 0.58);
    if (crossOp > 0.01) {
      const cSc = lerp(1.55, 0.72, easeOutCubic(clamp((t - 0.36) / 0.14)));
      const trem = t >= 0.48 ? Math.sin(t * 320) * 2.1 : 0;
      put(targetCross, `translate(${trem.toFixed(1)} 0) scale(${cSc.toFixed(3)}) rotate(${(t * 42).toFixed(1)})`, crossOp.toFixed(3));
      crossRings[0].setAttribute('opacity', crossOp.toFixed(2));
      crossRings[1].setAttribute('opacity', (crossOp * 0.75).toFixed(2));
      crosshairH.setAttribute('opacity', crossOp.toFixed(2));
      crosshairV.setAttribute('opacity', crossOp.toFixed(2));
    } else {
      targetCross.setAttribute('opacity', 0);
    }

    // Beat 4: 苦无十字闪光合击
    const kunaiOp = pulse(t, 0.535, 0.565, 0.70, 0.82);
    if (kunaiOp > 0.01) {
      const kSlide = easeOutQuint(clamp((t - 0.535) / 0.06));
      const dist = lerp(240, 26, kSlide) - ramp(0.60, 0.82, t) * 40;
      kunais.forEach(({ kg, deg }) => {
        const rad = (deg * Math.PI) / 180;
        const kx = Math.cos(rad) * dist;
        const ky = Math.sin(rad) * dist;
        put(kg, `translate(${kx.toFixed(1)} ${ky.toFixed(1)}) rotate(${deg + 180}) scale(${lerp(0.7, 1.18, kSlide).toFixed(2)})`, kunaiOp.toFixed(3));
      });
      kunaiGroup.setAttribute('opacity', kunaiOp.toFixed(3));
    } else {
      kunaiGroup.setAttribute('opacity', 0);
    }

    // Beat 4: 十字斩裂与翠绿妖气爆散
    const burstOp = pulse(t, 0.555, 0.585, 0.68, 0.84);
    if (burstOp > 0.01) {
      const bSc = lerp(0.25, 2.35, easeOutCubic(clamp((t - 0.555) / 0.22)));
      put(burstHalo, `scale(${bSc.toFixed(3)})`, (burstOp * 0.88).toFixed(3));
      slashGroup.setAttribute('opacity', burstOp.toFixed(3));
      slashBlades.forEach((b, i) => {
        const spread = easeOutQuint(clamp((t - 0.555) / 0.09));
        const thin = lerp(1.3, 0.14, ramp(0.58, 0.82, t));
        put(b.g, `rotate(${(b.ang + (i >= 2 ? (t - 0.555) * 28 : 0)).toFixed(1)}) scale(${spread.toFixed(3)} ${thin.toFixed(3)})`, burstOp.toFixed(3));
      });
      light(back, 0, 0, 340 * bSc * 0.55, 240 * bSc * 0.55, burstOp * 0.62, false);
      light(front, 0, 0, 180 * burstOp, 180 * burstOp, burstOp * 0.9, true);
    } else {
      burstHalo.setAttribute('opacity', 0);
      slashGroup.setAttribute('opacity', 0);
    }

    const impOp = pulse(t, 0.555, 0.578, 0.65, 0.78);
    put(impactStar, `rotate(${(t * 25).toFixed(1)}) scale(${(290 * lerp(0.3, 1.55, impOp)).toFixed(1)})`, impOp.toFixed(3));

    shockRings.forEach((el, i) => {
      const q = (t - 0.56 - i * 0.036) / 0.26;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (30 + 560 * ez).toFixed(1));
      el.setAttribute('ry', (24 + 340 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.92).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.558 && t < 0.588 ? (0.62 * (1 - (t - 0.558) / 0.030)).toFixed(2) : 0);

    // Beat 5: 冷却裂隙微光
    const remOp = pulse(t, 0.78, 0.84, 0.94, 1);
    remnantLine.setAttribute('opacity', (remOp * 0.78).toFixed(2));

    // Canvas: 碧绿蛇鳞爆散碎片
    front.save();
    front.globalCompositeOperation = 'source-over';
    shards.forEach((sh) => {
      const q = (t - sh.delay) / 0.36;
      if (q <= 0 || q >= 1) return;
      const dist = sh.spd * easeOutCubic(q) * 0.78;
      const px = Math.cos(sh.a) * dist;
      const py = Math.sin(sh.a) * dist * 0.82;
      front.save();
      front.translate(px, py);
      front.rotate(sh.rot0 + sh.spin * q);
      front.globalAlpha = (1 - q) ** 1.25 * 0.88;
      front.fillStyle = sh.size > 11 ? sub : main;
      front.beginPath();
      front.moveTo(sh.size, 0);
      front.lineTo(0, sh.size * 0.55);
      front.lineTo(-sh.size * 0.9, 0);
      front.lineTo(0, -sh.size * 0.55);
      front.closePath();
      front.fill();
      front.restore();
    });
    front.restore();

    // 粒子：地穴毒雾升腾 → 螺旋吸入 → 翠烬爆散
    if (t < 0.24) {
      const m = ramp(0, 0.16, t);
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160;
        const y = 175 - ((t * 4.5 + p.v) % 1) * 240;
        light(front, x, y, 6 + p.w * 10, 6 + p.w * 10, m * 0.32 * (1 - (175 - y) / 240), i % 3 === 0);
      }
    } else if (t < 0.56) {
      const pull = ramp(0.24, 0.52, t);
      for (let i = 0; i < Math.floor(pool.length * 0.44); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.1 + p.u) % 1);
        const r = 24 + f * 360;
        const ang = p.a + (1 - f) * 2.6;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r * 0.72;
        spark(x, y, -Math.cos(ang) * 24, -Math.sin(ang) * 18, 0.9 + p.z * 1.9, pull * (1 - f) * 0.82, i % 3 === 0);
      }
    } else if (t < 0.84) {
      const blast = pulse(t, 0.56, 0.60, 0.72, 0.84);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const prog = clamp((t - 0.56) / 0.28);
        const r = 28 + easeOutCubic(prog) * (160 + p.v * 480);
        const x = p.c * r * 1.1;
        const y = p.s * r * 0.8;
        spark(x, y, p.c * 32, p.s * 24, 1.0 + p.z * 2.4, blast * 0.85, i % 2 === 0);
      }
    } else {
      const emb = pulse(t, 0.84, 0.88, 0.95, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 860;
        const y = 210 - ((t - 0.82) * 600 + p.v * 340) % 440;
        light(front, x, y, 2.5 + p.w * 4.8, 2.5 + p.w * 4.8, emb * 0.44, i % 3 === 0);
      }
    }
  });
}
