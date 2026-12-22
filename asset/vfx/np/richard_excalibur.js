import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 理查一世 · 永久遥远的胜利之剑（Excalibur）
// 6.0s 五拍编排：狮心王疾驰残影 → 武器燃金化刃 → 蓄斩屏息 → 高密度十字黄金斩波流星雨 → 裂空余烬
// 1. 0.00–0.18 狮心王疾驰：红金斗篷流光撕开暮蓝夜空，三段残影疾掠过战场
// 2. 0.18–0.38 誓约燃刃：手中枝干/武器燃起赤金光刃，三狮纹环与炽金圣焰缠绕剑身
// 3. 0.38–0.44 蓄斩凝光：剑锋闪过十字白炽星芒，气流向剑身收束微颤
// 4. 0.44–0.78 十字黄金斩波齐射：14 道高速交叉黄金斩波如流星雨齐射撕裂夜空，终幕爆发巨型双十字圣剑斩击
// 5. 0.78–1.00 余烬流星：赤金裂痕收细为纤细金丝，随火星与红绸残光消散
const defaults = {
  id: 'richard_excalibur',
  mainColor: '#FFAE2E',
  subColor: '#FFF4C4',
  durationMs: 6000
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
  return playTemplate(container, opts, defaults, drawRichard);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.38 && t < 0.44) {
    amp = 2.0 * ramp(0.38, 0.44, t);
  } else if (t >= 0.44 && t < 0.64) {
    // 连续十字齐射高频脉冲震屏
    const salvo = Math.abs(Math.sin((t - 0.44) * 95));
    amp = 4.5 + salvo * 7.5;
  } else if (t >= 0.64 && t < 0.80) {
    // 终幕双十字圣剑爆裂重震
    amp = 17.5 * (1 - (t - 0.64) / 0.16) ** 1.4;
  } else if (t >= 0.80 && t < 0.90) {
    amp = 3.0 * (1 - ramp(0.80, 0.90, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.6 + Math.cos(t * 442 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 314 + 0.9) * 0.55 + Math.sin(t * 468 + 2.1) * 0.45) * amp * 0.88
  };
}

// 黄金新月斩波路径
function slashArcPath(len, curve, thick) {
  return `M${(-len).toFixed(1)} ${(-curve).toFixed(1)} Q0 ${(curve - thick).toFixed(1)} ${len.toFixed(1)} ${(-curve).toFixed(1)} Q0 ${(curve + thick).toFixed(1)} ${(-len).toFixed(1)} ${(-curve).toFixed(1)}Z`;
}

// 十字双斩波工厂（带赤金外缘与白炽内核）
function createCrossSlash(parent, len, thick, main, sub, angleDeg = 0) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  parent.append(g);
  const arms = [angleDeg, angleDeg + 90].map((a) => {
    const ag = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    ag.setAttribute('transform', `rotate(${a})`);
    const dOuter = slashArcPath(len, len * 0.11, thick * 1.45);
    const dMain = slashArcPath(len * 0.96, len * 0.09, thick);
    const dCore = slashArcPath(len * 0.86, len * 0.06, thick * 0.42);
    const addPath = (d, fill, opacity) => {
      const p = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', fill);
      p.setAttribute('opacity', opacity);
      ag.append(p);
    };
    addPath(dOuter, '#D82E1C', '0.58');
    addPath(dMain, main, '0.94');
    addPath(dCore, '#FFFFFF', '0.98');
    g.append(ag);
    return ag;
  });
  // 中心耀斑交叉菱核
  const core = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
  const s = thick * 2.2;
  core.setAttribute('d', `M0 ${(-s * 1.8).toFixed(1)} L${(s * 0.45).toFixed(1)} ${(-s * 0.45).toFixed(1)} L${(s * 1.8).toFixed(1)} 0 L${(s * 0.45).toFixed(1)} ${(s * 0.45).toFixed(1)} L0 ${(s * 1.8).toFixed(1)} L${(-s * 0.45).toFixed(1)} ${(s * 0.45).toFixed(1)} L${(-s * 1.8).toFixed(1)} 0 L${(-s * 0.45).toFixed(1)} ${(-s * 0.45).toFixed(1)}Z`);
  core.setAttribute('fill', sub);
  g.append(core);
  return { g, arms };
}

function drawRichard(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 1191) + 31);

  // 深蓝赤暮夜空背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '36%', cy: '54%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#42170D', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '46%', 'stop-color': '#180E1E', 'stop-opacity': 0.93 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#06050D', 'stop-opacity': 0.97 });

  // 红金狮心王斗篷流光渐变
  const mantleGrad = add(defs, 'linearGradient', { id: `${prefix}-mantle`, x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  add(mantleGrad, 'stop', { offset: '0%', 'stop-color': '#8A0F1A', 'stop-opacity': 0 });
  add(mantleGrad, 'stop', { offset: '36%', 'stop-color': '#D62424', 'stop-opacity': 0.82 });
  add(mantleGrad, 'stop', { offset: '78%', 'stop-color': main, 'stop-opacity': 0.95 });
  add(mantleGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.9 });

  // 燃金圣剑刃渐变
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': '#D44500' });
  add(bladeGrad, 'stop', { offset: '34%', 'stop-color': main });
  add(bladeGrad, 'stop', { offset: '76%', 'stop-color': sub });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 背景斜向疾风速度线
  const speedGroup = group(root);
  const speedLines = Array.from({ length: 22 }, (_, i) => {
    const y = -320 + rand() * 640;
    const len = 180 + rand() * 340;
    const x0 = -760 + rand() * 480;
    const el = add(speedGroup, 'line', {
      x1: x0,
      y1: y + 60,
      x2: x0 + len,
      y2: y - len * 0.22 + 60,
      stroke: i % 3 === 0 ? sub : i % 2 === 0 ? main : '#D83428',
      'stroke-width': 1.2 + rand() * 2.2,
      'stroke-linecap': 'round',
      opacity: 0
    });
    return { el, speed: 0.7 + rand() * 1.1, phase: rand() };
  });

  // Beat 1: 三道红金狮心王斗篷流光飘带
  const mantleGroup = group(root);
  const mantleDefs = [
    'M-680 260 C-420 140 -260 220 -20 40 C190 -110 380 -30 680 -210',
    'M-660 190 C-390 40 -200 120 40 -60 C260 -210 440 -110 700 -290',
    'M-640 310 C-350 220 -140 250 110 90 C320 -50 470 40 700 -130'
  ];
  const mantles = mantleDefs.map((d, i) => {
    const body = path(mantleGroup, d, {
      stroke: `url(#${prefix}-mantle)`,
      'stroke-width': i === 0 ? 34 : 18,
      'stroke-linecap': 'round',
      opacity: 0
    });
    const trim = path(mantleGroup, d, {
      stroke: sub,
      'stroke-width': i === 0 ? 3.0 : 1.8,
      'stroke-dasharray': '22 10',
      'stroke-linecap': 'round',
      opacity: 0
    });
    body.setAttribute('stroke-dasharray', '1650 1650');
    trim.setAttribute('stroke-dasharray', '1650 1650');
    return { body, trim, len: 1650, delay: i * 0.032 };
  });

  // Beat 1: 残影疾驰三段狮心王星痕
  const dashStops = [
    { x: -420, y: 120, r: 44 },
    { x: -130, y: -95, r: 52 },
    { x: -240, y: 60, r: 68 }
  ];
  const afterImages = dashStops.map((st, idx) => {
    const g = group(root, `translate(${st.x} ${st.y})`);
    add(g, 'circle', { r: st.r, stroke: idx === 2 ? sub : '#E53528', 'stroke-width': 2.2, 'stroke-dasharray': '18 10', opacity: 0.78 });
    path(g, 'M-18 22 L0 -26 L18 22 L0 10Z', { fill: idx === 2 ? main : '#D62424', opacity: 0.65 });
    g.setAttribute('opacity', 0);
    return g;
  });

  // Beat 2-3: 燃起赤金光刃的誓约之剑（树枝/长剑 → 黄金圣剑）
  const bladeAnchor = group(root);
  const bladeHalo = halo(bladeAnchor, 280, 110, 0);
  const lionCrest = group(bladeAnchor);
  add(lionCrest, 'circle', { r: 108, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '26 12', opacity: 0.85 });
  add(lionCrest, 'circle', { r: 84, stroke: '#E53528', 'stroke-width': 1.6, opacity: 0.78 });
  path(lionCrest, 'M0 -98 L16 -72 L-16 -72Z M0 98 L16 72 L-16 72Z M-98 0 L-72 -16 L-72 16Z M98 0 L72 -16 L72 16Z', {
    fill: sub,
    opacity: 0.85
  });
  // 剑身轮廓（左偏下握持，右上斜劈指向战场）
  const bladeBody = group(bladeAnchor);
  // 护手与剑柄
  path(bladeBody, 'M-82 22 L-124 44 L-114 54 L-72 32 Z', { fill: '#4A1812', stroke: sub, 'stroke-width': 1.6 });
  path(bladeBody, 'M-96 -2 L-64 46 L-56 40 L-88 -8 Z', { fill: sub, stroke: '#8A3B00', 'stroke-width': 1.5 });
  // 炽热光刃主体
  path(bladeBody, 'M-74 16 L248 -148 L286 -156 L262 -124 L-58 34 Z', { fill: `url(#${prefix}-blade)`, opacity: 0.96 });
  // 白炽中心刃脊
  path(bladeBody, 'M-64 22 L270 -148', { stroke: '#FFFFFF', 'stroke-width': 5.5, 'stroke-linecap': 'round' });
  // 外层赤金焰边
  path(bladeBody, 'M-80 12 Q82 -88 292 -162 Q108 -36 -52 40 Z', { fill: '#FF5A1F', opacity: 0.28 });

  // Beat 3 蓄斩星芒
  const chargeGlint = glint(root, -40, -68, 1, '#FFFFFF');

  // Beat 4: 14 道高密度连续十字黄金斩波流星雨
  const salvoGroup = group(root);
  const slashes = Array.from({ length: 14 }, (_, i) => {
    const startT = 0.44 + i * 0.0155;
    const tx = lerp(-180, 420, i / 13) + (rand() - 0.5) * 260;
    const ty = lerp(-210, 190, rand());
    const len = 120 + rand() * 145;
    const thick = 9 + rand() * 9;
    const ang = -28 + (rand() - 0.5) * 38;
    const obj = createCrossSlash(salvoGroup, len, thick, main, sub, ang);
    const trail = add(salvoGroup, 'line', {
      x1: tx - 320,
      y1: ty + 140,
      x2: tx,
      y2: ty,
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 2.8 + rand() * 2.5,
      'stroke-linecap': 'round',
      opacity: 0
    });
    obj.g.setAttribute('opacity', 0);
    return { ...obj, trail, startT, tx, ty, dur: 0.14 + rand() * 0.05 };
  });

  // 终幕：横贯 1280×720 的巨型双十字圣剑斩波
  const grandGroup = group(root);
  const grandHalo = halo(grandGroup, 560, 260, 0);
  const grandCrossA = createCrossSlash(grandGroup, 620, 32, main, sub, -24);
  const grandCrossB = createCrossSlash(grandGroup, 520, 22, '#FF5A1F', '#FFFFFF', 21);
  // 裂空余痕细线
  const scarA = add(root, 'line', { x1: -640, y1: 270, x2: 640, y2: -270, stroke: sub, 'stroke-width': 2.6, opacity: 0 });
  const scarB = add(root, 'line', { x1: -560, y1: -240, x2: 560, y2: 240, stroke: main, 'stroke-width': 2.0, opacity: 0 });

  // 瞬白闪屏
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF7DF', opacity: 0 });

  // Canvas 叠加层：疾驰金红流星雨与终幕爆裂火星
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // Beat 1-2: 疾风赤金流光
    const dashAlpha = pulse(t, 0.02, 0.12, 0.36, 0.48);
    if (dashAlpha > 0.01) {
      light(back, -240, 60, 240 * dashAlpha, 120 * dashAlpha, dashAlpha * 0.6, true);
      for (const p of pool) {
        if (p.i > 180) break;
        const flow = (t * (1.8 + p.u * 2.2) + p.v) % 1;
        const x = lerp(-660, 680, flow);
        const y = lerp(240, -240, flow) + (p.w - 0.5) * 440;
        const a = Math.sin(flow * Math.PI) * dashAlpha * 0.85;
        spark(x, y, -34, 14, 1.4 + p.z * 1.8, a, p.i % 3 === 0);
      }
    }

    // Beat 4: 流星雨齐射轨迹火星
    const rainAlpha = pulse(t, 0.44, 0.48, 0.72, 0.90);
    if (rainAlpha > 0.01) {
      for (const p of pool) {
        if (p.i > 480) break;
        const dt = (t - 0.44) * (1.6 + p.u * 1.9) + p.v * 0.45;
        const wave = ((dt % 1) + 1) % 1;
        const x = lerp(-680, 680, wave);
        const y = lerp(280, -290, wave) + (p.w - 0.5) * 560;
        const a = Math.sin(wave * Math.PI) * rainAlpha * (0.4 + p.z * 0.55);
        spark(x, y, -46 - p.u * 30, 20 + p.u * 14, 1.6 + p.z * 2.8, a, p.i % 2 === 0);
      }
    }

    // Beat 4 终幕巨型双十字闪耀与爆散火星
    const climax = pulse(t, 0.64, 0.665, 0.78, 0.95);
    if (climax > 0.01) {
      const e = easeOutExpo(clamp((t - 0.64) / 0.16));
      light(front, 0, 0, 520 * e, 240 * (1 - (t - 0.64) * 1.5), climax * 0.85, true);
      for (const p of pool) {
        if (p.i < 480) continue;
        const dt = clamp((t - 0.64) / 0.30);
        const dist = easeOutCubic(dt) * (120 + p.u * 620);
        const x = p.c * dist;
        const y = p.s * dist * 0.68;
        const a = (1 - dt) * climax * 0.96;
        spark(x, y, -p.c * 32 * (1 - dt), -p.s * 24 * (1 - dt), 1.8 + p.w * 2.6, a, p.i % 3 !== 0);
      }
    }

    // Beat 5: 余烬缓缓飘散
    const tail = pulse(t, 0.78, 0.85, 0.94, 1.0);
    if (tail > 0.01) {
      for (const p of pool) {
        if (p.i > 110) break;
        const dt = clamp((t - 0.78) / 0.22);
        const x = (p.u - 0.5) * 920 + dt * 45;
        const y = (p.w - 0.5) * 460 - dt * (36 + p.z * 54);
        spark(x, y, -10, 4, 1.3 + p.v * 1.5, Math.sin(dt * Math.PI) * tail * 0.75, true);
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    bg.setAttribute('opacity', pulse(t, 0.0, 0.12, 0.84, 1.0).toFixed(3));

    // 斜向疾风线
    const speedOp = pulse(t, 0.02, 0.12, 0.74, 0.92);
    speedLines.forEach(({ el, speed, phase }) => {
      const shift = ((t * speed * 1.6 + phase) % 1) * 320;
      el.setAttribute('transform', `translate(${shift.toFixed(1)} ${(-shift * 0.22).toFixed(1)})`);
      el.setAttribute('opacity', (speedOp * 0.55).toFixed(3));
    });

    // 红金狮心王斗篷流光
    mantles.forEach(({ body, trim, len, delay }) => {
      const prog = easeOutCubic(clamp((t - delay) / 0.22));
      const fade = 1 - ramp(0.46, 0.68, t);
      body.setAttribute('stroke-dashoffset', (len * (1 - prog)).toFixed(1));
      trim.setAttribute('stroke-dashoffset', (len * (1 - prog)).toFixed(1));
      body.setAttribute('opacity', (prog * fade * 0.86).toFixed(3));
      trim.setAttribute('opacity', (prog * fade * 0.75).toFixed(3));
    });

    // 残影疾驰三段闪现
    afterImages.forEach((g, idx) => {
      const st = idx * 0.065;
      const op = pulse(t, st, st + 0.035, st + 0.11, st + 0.18);
      g.setAttribute('opacity', (op * (idx === 2 ? 0.95 : 0.7)).toFixed(3));
    });

    // 燃起赤金光刃的誓约之剑
    const bladeIn = easeOutCubic(clamp((t - 0.16) / 0.18));
    const bladeOut = 1 - ramp(0.46, 0.56, t);
    const bladeVib = t >= 0.38 && t < 0.44 ? Math.sin(t * 390) * 3.0 : 0;
    const bx = -240 + bladeIn * 40 + bladeVib;
    const by = 92 - bladeIn * 18;
    const bRot = t >= 0.42 ? lerp(0, -18, ramp(0.42, 0.46, t)) : lerp(-22, 0, bladeIn);
    put(bladeAnchor, `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${bRot.toFixed(1)}) scale(${lerp(0.7, 1.08, bladeIn).toFixed(3)})`, (bladeIn * bladeOut).toFixed(3));
    bladeHalo.setAttribute('opacity', (bladeIn * bladeOut * 0.85).toFixed(3));
    lionCrest.setAttribute('transform', `translate(-62 24) rotate(${(t * 72).toFixed(1)})`);

    // Beat 3: 蓄斩星芒
    const cg = pulse(t, 0.38, 0.42, 0.445, 0.47);
    put(chargeGlint, `translate(-24 -42) scale(${lerp(24, 240, cg).toFixed(1)}) rotate(${(t * 140).toFixed(1)})`, cg.toFixed(3));

    // Beat 4: 14 道高密度十字黄金斩波流星雨
    slashes.forEach((sl, i) => {
      const p = clamp((t - sl.startT) / sl.dur);
      if (p <= 0 || p >= 1) {
        sl.g.setAttribute('opacity', 0);
        sl.trail.setAttribute('opacity', 0);
        return;
      }
      const x = sl.tx - (1 - easeOutExpo(p)) * 165;
      const y = sl.ty + (1 - easeOutExpo(p)) * 78;
      const sc = lerp(0.32, 1.32, easeOutExpo(p));
      const op = Math.sin(p * Math.PI) ** 0.72;
      put(sl.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)})`, op.toFixed(3));
      sl.trail.setAttribute('opacity', (op * 0.78 * (i % 2 === 0 ? 1 : 0.75)).toFixed(3));
    });

    // 终幕巨型双十字圣剑爆裂
    const gp = clamp((t - 0.64) / 0.24);
    const gIn = easeOutExpo(clamp((t - 0.64) / 0.06));
    const gOut = 1 - ramp(0.70, 0.88, t);
    const gOp = t >= 0.64 ? gIn * gOut : 0;
    put(grandCrossA.g, `scale(${lerp(0.28, 1.36, easeOutCubic(gp)).toFixed(3)})`, gOp.toFixed(3));
    put(grandCrossB.g, `scale(${lerp(0.22, 1.18, easeOutCubic(gp)).toFixed(3)}) rotate(12)`, (gOp * 0.82).toFixed(3));
    grandHalo.setAttribute('opacity', (gOp * 0.92).toFixed(3));

    // 余痕裂空细丝
    const scarOp = pulse(t, 0.68, 0.74, 0.88, 1.0);
    scarA.setAttribute('opacity', (scarOp * 0.82).toFixed(3));
    scarB.setAttribute('opacity', (scarOp * 0.65).toFixed(3));

    // 瞬白闪屏
    const fl = pulse(t, 0.638, 0.652, 0.665, 0.73);
    flash.setAttribute('opacity', (fl * 0.74).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
