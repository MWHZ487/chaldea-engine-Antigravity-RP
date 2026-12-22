import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 大仲马 · 枪士们的幻想宝具（Musketeers' Masquerade）
// 5.4s 五拍编排：鹅毛笔金墨手稿 → 西洋火枪蓝图重构 → 三道强化光弧锁合 → 齐射贯穿 → 墨金落笔余韵
// 1. 0.00–0.20 金墨手稿展卷：羽笔凌空挥洒金色行草手稿与浮空羊皮书页，鸢尾花纹环缓缓旋转
// 2. 0.20–0.44 火枪轮廓浮空重构：三支十七世纪雕花西洋燧发火枪于左侧阶梯阵列由蔚蓝蓝图与鎏金线框重构实体
// 3. 0.44–0.50 三道强化光弧包覆：蔚蓝与鎏金交错的强化光弧旋绕枪管锁死枪口，三颗星芒齐闪
// 4. 0.50–0.80 齐射贯穿：三道缠绕金墨螺旋光带的蔚蓝炮光并排轰穿右侧战场，炸开金蓝华彩星屑
// 5. 0.80–1.00 墨金余韵：三条金蓝墨丝渐细消散，书页光点缓缓飘落
const defaults = {
  id: 'dumas_musketeers_masquerade',
  mainColor: '#E5B454',
  subColor: '#54B8FF',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawDumas);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  if (t >= 0.44 && t < 0.50) {
    amp = 1.8 * ramp(0.44, 0.50, t);
  } else if (t >= 0.50 && t < 0.72) {
    amp = 13.5 * (1 - (t - 0.50) / 0.22) ** 1.45;
    biasX = 1.5;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 2.4 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 264) * 0.65 + Math.cos(t * 428 + 0.5) * 0.35) * amp * biasX,
    sy: (Math.cos(t * 296 + 0.9) * 0.5 + Math.sin(t * 442 + 1.6) * 0.5) * amp * 0.6
  };
}

// 十七世纪西洋火枪矢量轮廓（局部原点在扳机上方，枪口向右 x = +168）
function buildMusket(parent, main, sub) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  parent.append(g);
  const addEl = (tag, attrs) => {
    const node = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    g.append(node);
    return node;
  };
  // 胡桃木曲托枪身（以蓝图金边呈现）
  addEl('path', {
    d: 'M-112 22 L-106 8 L-58 2 L-22 -2 L42 -4 L42 6 L-18 10 L-48 16 L-106 38 Z',
    fill: '#13243B',
    stroke: main,
    'stroke-width': 2.0
  });
  // 长身燧发枪管与喇叭枪口
  addEl('path', {
    d: 'M-24 -8 L156 -8 L168 -12 L168 4 L156 0 L-24 0 Z',
    fill: '#1B3A5E',
    stroke: sub,
    'stroke-width': 2.0
  });
  // 雕花金箍与燧发击锤
  addEl('path', {
    d: 'M20 -10 L20 7 M72 -10 L72 2 M122 -10 L122 2 M-6 -8 Q-12 -24 6 -22 M-22 8 Q-14 24 0 18',
    stroke: main,
    'stroke-width': 2.2,
    fill: 'none'
  });
  // 枪管中轴高光
  addEl('line', { x1: -16, y1: -4, x2: 162, y2: -4, stroke: '#FFFFFF', 'stroke-width': 1.5, opacity: 0.85 });
  return g;
}

// 螺旋强化光弧路径
function helixPath(x0, x1, y, amp, turns, phase) {
  const pts = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = lerp(x0, x1, u);
    const py = y + Math.sin(u * tau * turns + phase) * amp;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${py.toFixed(1)}`);
  }
  return pts.join(' ');
}

function drawDumas(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 1844) + 19);

  // 巴黎夜蓝书斋背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '32%', cy: '50%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#183354', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#0E192B', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#060912', 'stop-opacity': 0.98 });

  // 齐射光束渐变
  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-beam`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(beamGrad, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0 });
  add(beamGrad, 'stop', { offset: '26%', 'stop-color': sub, 'stop-opacity': 0.72 });
  add(beamGrad, 'stop', { offset: '46%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(beamGrad, 'stop', { offset: '54%', 'stop-color': main, 'stop-opacity': 0.96 });
  add(beamGrad, 'stop', { offset: '74%', 'stop-color': sub, 'stop-opacity': 0.72 });
  add(beamGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 浮空羊皮手稿页与金墨书法线条
  const manuscriptGroup = group(root);
  const pages = Array.from({ length: 6 }, (_, i) => {
    const px = -430 + i * 168 + (rand() - 0.5) * 42;
    const py = -165 + (i % 2 === 0 ? -18 : 138) + (rand() - 0.5) * 44;
    const rot = -14 + rand() * 28;
    const g = group(manuscriptGroup, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${rot.toFixed(1)})`);
    add(g, 'rect', { x: -48, y: -62, width: 96, height: 124, rx: 3, fill: '#1C2C42', stroke: main, 'stroke-width': 1.5, opacity: 0.72 });
    // 手稿金墨字行
    for (let r = 0; r < 6; r++) {
      const y = -42 + r * 16;
      const w = 68 - (r % 3) * 14;
      add(g, 'line', { x1: -36, y1: y, x2: -36 + w, y2: y, stroke: r === 0 ? sub : main, 'stroke-width': r === 0 ? 2.4 : 1.3, opacity: 0.8 });
    }
    return { g, baseX: px, baseY: py, rot, floatPhase: rand() * tau };
  });

  // 凌空挥洒的金墨花体弧线
  const inkLines = [
    'M-560 -110 C-340 -220 -120 20 80 -95 C260 -195 440 -120 590 -185',
    'M-540 160 C-280 60 -60 210 150 90 C320 -10 470 70 610 15',
    'M-490 25 C-260 -45 0 85 240 -25 C400 -95 510 20 620 -45'
  ].map((d, i) => {
    const el = path(manuscriptGroup, d, {
      stroke: i === 1 ? sub : main,
      'stroke-width': i === 2 ? 3.2 : 2.0,
      'stroke-linecap': 'round',
      opacity: 0
    });
    el.setAttribute('stroke-dasharray', '1320 1320');
    return { el, len: 1320, delay: i * 0.03 };
  });

  // 鹅毛笔矢量符号（沿主手稿线划过）
  const quill = group(root);
  path(quill, 'M0 0 L18 -54 C38 -88 76 -112 96 -114 C92 -78 66 -44 26 -24 Z', { fill: '#FFF4D6', stroke: main, 'stroke-width': 1.8 });
  path(quill, 'M0 0 L86 -104', { stroke: main, 'stroke-width': 2.2 });
  quill.setAttribute('opacity', 0);

  // Beat 2: 三支浮空重构的西洋火枪（"我为人人，人人为我"）
  const anchors = [
    { x: -340, y: -124, delay: 0.18 },
    { x: -292, y: 0, delay: 0.22 },
    { x: -340, y: 124, delay: 0.26 }
  ];
  const muskets = anchors.map((a, idx) => {
    const g = group(root, `translate(${a.x} ${a.y})`);
    // 蓝图齿轮圆环
    const gear = add(g, 'circle', { cx: 12, cy: 0, r: 58, stroke: idx === 1 ? main : sub, 'stroke-width': 1.4, 'stroke-dasharray': '14 8', opacity: 0.68 });
    const body = buildMusket(g, main, sub);
    // 强化光弧双环（包覆枪管）
    const buffArcA = add(g, 'ellipse', { cx: 88, cy: -4, rx: 72, ry: 22, stroke: sub, 'stroke-width': 2.8, fill: 'none', opacity: 0 });
    const buffArcB = add(g, 'ellipse', { cx: 88, cy: -4, rx: 72, ry: 22, stroke: main, 'stroke-width': 2.2, 'stroke-dasharray': '24 14', fill: 'none', opacity: 0 });
    // 枪口闪光星芒
    const muzzleGlint = glint(g, 170, -4, 1, '#FFFFFF');
    g.setAttribute('opacity', 0);
    return { ...a, g, gear, body, buffArcA, buffArcB, muzzleGlint };
  });

  // Beat 4: 三道蔚蓝与鎏金交错的齐射贯穿光束
  const beamsGroup = group(root);
  const beams = anchors.map((a, idx) => {
    const xStart = a.x + 168;
    const g = group(beamsGroup);
    const beamH = idx === 1 ? 58 : 42;
    const coreH = idx === 1 ? 18 : 13;
    const body = add(g, 'rect', { x: xStart, y: a.y - 4 - beamH / 2, width: 920, height: beamH, fill: `url(#${prefix}-beam)`, opacity: 0 });
    const core = add(g, 'rect', { x: xStart, y: a.y - 4 - coreH / 2, width: 920, height: coreH, fill: '#FFFFFF', opacity: 0 });
    const helixA = path(g, helixPath(xStart, xStart + 860, a.y - 4, beamH * 0.48, 3.2, idx * 1.1), {
      stroke: main,
      'stroke-width': 3.4,
      fill: 'none',
      opacity: 0
    });
    const helixB = path(g, helixPath(xStart, xStart + 860, a.y - 4, beamH * 0.36, 3.2, idx * 1.1 + Math.PI), {
      stroke: sub,
      'stroke-width': 2.6,
      fill: 'none',
      opacity: 0
    });
    const muzzleBloom = halo(g, 130, 88, 0);
    put(muzzleBloom, `translate(${xStart} ${a.y - 4})`);
    const impactRing = add(g, 'ellipse', { cx: 472, cy: a.y - 4, rx: 24, ry: 48, stroke: idx === 1 ? main : sub, 'stroke-width': 6, fill: 'none', opacity: 0 });
    const hairline = add(g, 'line', { x1: xStart, y1: a.y - 4, x2: 640, y2: a.y - 4, stroke: main, 'stroke-width': 1.8, opacity: 0 });
    return { body, core, helixA, helixB, muzzleBloom, impactRing, hairline };
  });

  // 瞬蓝金闪屏
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#EAF6FF', opacity: 0 });

  // Canvas 叠加层：金墨粒子、枪口爆闪与齐射星屑
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // Beat 1-2: 手稿金墨与蓝图重组微尘
    const write = pulse(t, 0.02, 0.16, 0.42, 0.52);
    if (write > 0.01) {
      for (const p of pool) {
        if (p.i > 160) break;
        const prog = (t * (0.9 + p.u * 1.2) + p.v) % 1;
        const x = lerp(-520, 480, prog);
        const y = Math.sin(prog * tau * 2 + p.z * 5) * 180;
        spark(x, y, -16, 0, 1.4 + p.w * 1.7, Math.sin(prog * Math.PI) * write * 0.78, p.i % 2 === 0);
      }
    }

    // Beat 3: 三枪口蓄能星辉
    const lock = pulse(t, 0.43, 0.47, 0.495, 0.52);
    if (lock > 0.01) {
      anchors.forEach((a) => {
        light(front, a.x + 170, a.y - 4, 110 * lock, 110 * lock, lock * 0.85, true);
      });
    }

    // Beat 4: 三枪齐射光流与右侧贯穿爆散
    const fire = pulse(t, 0.50, 0.525, 0.70, 0.90);
    if (fire > 0.01) {
      const dt = clamp((t - 0.50) / 0.28);
      anchors.forEach((a, idx) => {
        light(front, a.x + 172, a.y - 4, 175 * (1 - dt * 0.4), 95, fire * 0.9, idx === 1);
        light(front, 472, a.y - 4, 210 * easeOutExpo(dt), 160 * (1 - dt * 0.35), fire * 0.78, idx !== 1);
      });
      for (const p of pool) {
        if (p.i < 160) continue;
        const lane = anchors[p.i % 3];
        if (p.i % 2 === 0) {
          // 高速沿枪线穿梭的金蓝星流
          const u = ((t - 0.50) * (2.8 + p.u * 3.0) + p.v) % 1;
          const x = lerp(lane.x + 170, 660, u);
          const y = lane.y - 4 + (p.w - 0.5) * 76 * (0.4 + u * 0.8);
          spark(x, y, -48, 0, 1.4 + p.z * 2.2, (1 - u * 0.4) * fire * 0.92, p.i % 4 === 0);
        } else {
          // 右侧贯穿点散射火花
          const dist = easeOutExpo(dt) * (60 + p.u * 360);
          const x = 472 + p.c * dist * 0.85;
          const y = lane.y - 4 + p.s * dist * 0.65;
          spark(x, y, -p.c * 24 * (1 - dt), -p.s * 24 * (1 - dt), 1.5 + p.w * 2.2, (1 - dt) * fire * 0.9, p.i % 3 === 0);
        }
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.84, 1.0).toFixed(3));

    // 浮空羊皮手稿与金墨线
    const msFade = 1 - ramp(0.68, 0.90, t);
    pages.forEach((pg, i) => {
      const pIn = easeOutCubic(clamp((t - i * 0.025) / 0.18));
      const bob = Math.sin(t * 5.2 + pg.floatPhase) * 10;
      put(pg.g, `translate(${pg.baseX.toFixed(1)} ${(pg.baseY + bob).toFixed(1)}) rotate(${pg.rot.toFixed(1)})`, (pIn * msFade * 0.85).toFixed(3));
    });
    inkLines.forEach(({ el, len, delay }) => {
      const prog = easeOutCubic(clamp((t - delay) / 0.24));
      el.setAttribute('stroke-dashoffset', (len * (1 - prog)).toFixed(1));
      el.setAttribute('opacity', (prog * msFade * 0.88).toFixed(3));
    });

    // 鹅毛笔凌空挥毫
    const qp = clamp(t / 0.28);
    const qOp = pulse(t, 0.0, 0.05, 0.24, 0.34);
    const qx = lerp(-540, 560, easeOutCubic(qp));
    const qy = -45 + Math.sin(qp * Math.PI * 2.2) * 85;
    put(quill, `translate(${qx.toFixed(1)} ${qy.toFixed(1)}) rotate(${(Math.sin(qp * Math.PI * 3) * 14).toFixed(1)})`, qOp.toFixed(3));

    // 三支火枪重构与强化光弧锁合
    muskets.forEach((m, idx) => {
      const mIn = easeOutCubic(clamp((t - m.delay) / 0.18));
      const mOut = 1 - ramp(0.76, 0.92, t);
      const recoil = t >= 0.50 ? Math.sin(clamp((t - 0.50) / 0.12) * Math.PI) * -28 : 0;
      put(m.g, `translate(${(m.x + recoil).toFixed(1)} ${m.y.toFixed(1)}) scale(${lerp(0.65, 1.0, mIn).toFixed(3)})`, (mIn * mOut).toFixed(3));
      m.gear.setAttribute('transform', `rotate(${(t * (idx % 2 === 0 ? 58 : -58) + idx * 30).toFixed(1)} 12 0)`);
      const arcOp = pulse(t, 0.36 + idx * 0.015, 0.44, 0.68, 0.80);
      m.buffArcA.setAttribute('opacity', (arcOp * 0.92).toFixed(3));
      m.buffArcB.setAttribute('opacity', (arcOp * 0.86).toFixed(3));
      m.buffArcB.setAttribute('transform', `rotate(${(Math.sin(t * 14 + idx) * 12).toFixed(1)} 88 -4)`);
      const mg = pulse(t, 0.44, 0.48, 0.50, 0.55);
      put(m.muzzleGlint, `translate(170 -4) scale(${lerp(14, 155, mg).toFixed(1)})`, mg.toFixed(3));
    });

    // Beat 4: 三枪齐射贯穿光束
    beams.forEach((b, idx) => {
      const p = clamp((t - 0.50) / 0.30);
      const bIn = easeOutExpo(clamp((t - 0.50) / 0.045));
      const bOut = 1 - easeOutCubic(clamp((t - 0.62) / 0.22));
      const bOp = t >= 0.50 ? bIn * bOut : 0;
      const wScale = lerp(0.1, 1.0, bIn);
      b.body.setAttribute('opacity', (bOp * 0.95).toFixed(3));
      b.core.setAttribute('opacity', (bOp * 0.98).toFixed(3));
      b.body.setAttribute('width', (920 * wScale).toFixed(1));
      b.core.setAttribute('width', (920 * wScale).toFixed(1));
      b.helixA.setAttribute('opacity', (bOp * 0.88).toFixed(3));
      b.helixB.setAttribute('opacity', (bOp * 0.82).toFixed(3));
      b.muzzleBloom.setAttribute('opacity', (bOp * 0.92).toFixed(3));
      b.impactRing.setAttribute('rx', lerp(18, 120 + idx * 18, easeOutExpo(p)).toFixed(1));
      b.impactRing.setAttribute('ry', lerp(28, 175 + idx * 24, easeOutExpo(p)).toFixed(1));
      b.impactRing.setAttribute('opacity', (p > 0 && p < 1 ? (1 - p) ** 1.3 * 0.9 : 0).toFixed(3));
      b.hairline.setAttribute('opacity', (pulse(t, 0.56, 0.66, 0.84, 0.98) * 0.78).toFixed(3));
    });

    // 瞬闪
    const fl = pulse(t, 0.498, 0.512, 0.525, 0.58);
    flash.setAttribute('opacity', (fl * 0.62).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
