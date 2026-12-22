import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 狂信子（伪暗杀者） · 幻想血统·历代妄想心音（Phantasmal Pedigree）
// 5.8s 五拍编排：十八白面具环列 → 化作猩红死雾与紫红残像合击 → 心音双搏锁死 → 巨型指爪握碎核心 → 残烟散尽
// 1. 0.00–0.22 十八面具降临：十八张苍白骷髅面具环列透视圆环缓缓旋转，中央紫红心音微弱跳动
// 2. 0.22–0.46 猩红死雾与残像交叠：面具依次亮起猩红眼眶并化为死雾卷向中心，七道紫红暗影利刃残像交错合击
// 3. 0.46–0.53 心音双搏死寂：核心骤然剧烈双跳（Lub-Dub），左右两侧暗紫巨型虚影指爪张开逼近
// 4. 0.53–0.80 妄想心音握碎核心：五指暗紫猩红巨爪猛然合拢握碎核心，炸出锐利结晶碎屑与猩红冲击波
// 5. 0.80–1.00 亡灵余烟：面具残片与紫红死雾缓缓消散
const defaults = {
  id: 'zealot_zabaniya',
  mainColor: '#9C3CFF',
  subColor: '#FF3B66',
  durationMs: 5800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawZealot);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.53) {
    // 心脏双跳微震
    const hb = Math.exp(-(((t - 0.48) * 55) ** 2)) + Math.exp(-(((t - 0.512) * 55) ** 2)) * 1.4;
    amp = 3.2 * hb;
  } else if (t >= 0.53 && t < 0.72) {
    amp = 18.0 * (1 - (t - 0.53) / 0.19) ** 1.45;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 2.8 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 272) * 0.55 + Math.cos(t * 432 + 0.6) * 0.45) * amp,
    sy: (Math.cos(t * 318 + 1.0) * 0.55 + Math.sin(t * 462 + 2.2) * 0.45) * amp * 0.92
  };
}

// 白色哈桑骷髅面具矢量元件
function buildSkullMask(parent, sub) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  parent.append(g);
  const addEl = (tag, attrs) => {
    const node = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    g.append(node);
    return node;
  };
  // 面具骨白轮廓
  addEl('path', {
    d: 'M0 -22 C13 -22 18 -12 16 1 C15 9 10 12 9 19 L-9 19 C-10 12 -15 9 -16 1 C-18 -12 -13 -22 0 -22 Z',
    fill: '#F1ECF6',
    stroke: '#301440',
    'stroke-width': 1.4
  });
  // 空洞眼眶与鼻孔
  const eyeL = addEl('ellipse', { cx: -6.2, cy: -4, rx: 4.1, ry: 5.0, fill: '#14081C' });
  const eyeR = addEl('ellipse', { cx: 6.2, cy: -4, rx: 4.1, ry: 5.0, fill: '#14081C' });
  addEl('path', { d: 'M0 2 L-2.6 8 L2.6 8 Z', fill: '#14081C' });
  // 齿纹线
  addEl('path', { d: 'M-5 13 L-5 19 M0 13 L0 19 M5 13 L5 19', stroke: '#14081C', 'stroke-width': 1.2 });
  // 猩红觉醒眼芒层
  const glowL = addEl('ellipse', { cx: -6.2, cy: -4, rx: 3.0, ry: 3.8, fill: sub, opacity: 0 });
  const glowR = addEl('ellipse', { cx: 6.2, cy: -4, rx: 3.0, ry: 3.8, fill: sub, opacity: 0 });
  return { g, eyeL, eyeR, glowL, glowR };
}

// 巨型妄想心音鬼爪（单指节带锐利尖甲，side: -1 左 / +1 右）
function buildShadowClaw(parent, side, main, sub) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  parent.append(g);
  // 5 根呈弧形包围的骨节指爪
  const angles = [-54, -26, 0, 26, 54];
  angles.forEach((deg, idx) => {
    const fg = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    const reach = idx === 2 ? 255 : idx === 1 || idx === 3 ? 236 : 206;
    fg.setAttribute('transform', `rotate(${deg * side})`);
    const d = `M${(side * 340).toFixed(1)} -18 L${(side * (reach * 0.62)).toFixed(1)} -13 L${(side * (reach * 0.25)).toFixed(1)} -7 L${(side * 14).toFixed(1)} 0 L${(side * (reach * 0.25)).toFixed(1)} 10 L${(side * (reach * 0.62)).toFixed(1)} 18 L${(side * 340).toFixed(1)} 22 Z`;
    const body = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    body.setAttribute('d', d);
    body.setAttribute('fill', '#140621');
    body.setAttribute('stroke', idx % 2 === 0 ? sub : main);
    body.setAttribute('stroke-width', '2.8');
    const vein = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    vein.setAttribute('d', `M${(side * 290).toFixed(1)} 2 L${(side * 24).toFixed(1)} 0`);
    vein.setAttribute('stroke', idx % 2 === 0 ? '#FF8EA8' : '#CFA0FF');
    vein.setAttribute('stroke-width', '1.8');
    fg.append(body, vein);
    g.append(fg);
  });
  return g;
}

function drawZealot(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 1818) + 53);

  // 幽暗紫红虚空背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#350D47', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#13071F', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#05020A', 'stop-opacity': 0.98 });

  // 猩红心音核心渐变
  const heartGrad = add(defs, 'radialGradient', { id: `${prefix}-heart`, cx: '50%', cy: '50%', r: '50%' });
  add(heartGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(heartGrad, 'stop', { offset: '28%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(heartGrad, 'stop', { offset: '68%', 'stop-color': main, 'stop-opacity': 0.62 });
  add(heartGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 紫红圆阵轨道
  const orbitRing = add(root, 'ellipse', { rx: 380, ry: 175, stroke: main, 'stroke-width': 1.8, 'stroke-dasharray': '22 14', opacity: 0 });

  // Beat 1-2: 十八张白色骷髅面具与化雾连线
  const maskGroup = group(root);
  const mistStreaksGroup = group(root);
  const masks = Array.from({ length: 18 }, (_, i) => {
    const baseAngle = (i / 18) * tau;
    const obj = buildSkullMask(maskGroup, sub);
    const streak = add(mistStreaksGroup, 'line', {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 6,
      'stroke-linecap': 'round',
      opacity: 0
    });
    return { ...obj, streak, baseAngle, dissolveT: 0.21 + i * 0.013 };
  });

  // Beat 2: 七道紫红暗影残像交叠合击
  const slashGroup = group(root);
  const phantomSlashes = Array.from({ length: 7 }, (_, i) => {
    const ang = lerp(-150, 150, i / 6) * (Math.PI / 180);
    const r = 340;
    const d = `M${(Math.cos(ang) * -r).toFixed(1)} ${(Math.sin(ang) * -r).toFixed(1)} Q${((rand() - 0.5) * 90).toFixed(1)} ${((rand() - 0.5) * 90).toFixed(1)} ${(Math.cos(ang) * r).toFixed(1)} ${(Math.sin(ang) * r).toFixed(1)}`;
    const glow = path(slashGroup, d, { stroke: i % 2 === 0 ? sub : main, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0 });
    const core = path(slashGroup, d, { stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0 });
    glow.setAttribute('stroke-dasharray', '780 780');
    core.setAttribute('stroke-dasharray', '780 780');
    return { glow, core, len: 780, startT: 0.26 + i * 0.025 };
  });

  // 中央妄想心音核心
  const heartGroup = group(root);
  const heartHalo = halo(heartGroup, 145, 145, 0);
  const heartSphere = add(heartGroup, 'circle', { r: 68, fill: `url(#${prefix}-heart)`, opacity: 0 });
  const heartPulseRing = add(heartGroup, 'circle', { r: 42, stroke: sub, 'stroke-width': 4, fill: 'none', opacity: 0 });
  const coreGlint = glint(heartGroup, 0, 0, 1, '#FFFFFF');

  // Beat 4: 巨大的妄想心音指爪（左右双爪猛然合拢握碎核心）
  const clawLeft = buildShadowClaw(root, -1, main, sub);
  const clawRight = buildShadowClaw(root, 1, main, sub);
  clawLeft.setAttribute('opacity', 0);
  clawRight.setAttribute('opacity', 0);

  // 核心粉碎结晶碎片与冲击环
  const shatterGroup = group(root);
  const shards = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * tau + (rand() - 0.5) * 0.16;
    const len = 18 + rand() * 32;
    const el = path(shatterGroup, `M0 -6 L${len.toFixed(1)} 0 L${(len * 0.35).toFixed(1)} 9 L-4 5 Z`, {
      fill: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? sub : main,
      opacity: 0
    });
    return { el, a, dist: 160 + rand() * 320, rotSpeed: (rand() - 0.5) * 280 };
  });
  const crushRingA = add(root, 'circle', { r: 40, stroke: sub, 'stroke-width': 12, fill: 'none', opacity: 0 });
  const crushRingB = add(root, 'circle', { r: 30, stroke: main, 'stroke-width': 8, fill: 'none', opacity: 0 });

  // 瞬紫红闪屏
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F8DCFF', opacity: 0 });

  // Canvas 叠加层：猩红死雾流、紫红爆裂碎光与亡灵余烟
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // Beat 2: 十八面具猩红死雾向心涌流
    const mistPull = pulse(t, 0.20, 0.34, 0.48, 0.56);
    if (mistPull > 0.01) {
      light(back, 0, 0, 210 * mistPull, 210 * mistPull, mistPull * 0.65, true);
      for (const p of pool) {
        if (p.i > 260) break;
        const prog = (t * (1.3 + p.u * 1.4) + p.v) % 1;
        const r = lerp(390, 12, easeOutCubic(prog));
        const a = p.a + prog * 1.2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.56;
        spark(x, y, Math.cos(a) * 24, Math.sin(a) * 14, 1.5 + p.w * 2.0, Math.sin(prog * Math.PI) * mistPull * 0.85, p.i % 2 === 0);
      }
    }

    // Beat 4: 握碎核心紫红爆裂
    const crush = pulse(t, 0.53, 0.555, 0.74, 0.94);
    if (crush > 0.01) {
      const dt = clamp((t - 0.53) / 0.32);
      light(front, 0, 0, 440 * easeOutExpo(dt), 440 * easeOutExpo(dt), crush * 0.9, true);
      for (const p of pool) {
        const dist = easeOutExpo(dt) * (60 + p.u * 590);
        const x = p.c * dist;
        const y = p.s * dist * 0.84;
        spark(x, y, -p.c * 32 * (1 - dt), -p.s * 28 * (1 - dt), 1.6 + p.w * 2.7, (1 - dt) * crush * 0.94, p.i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.84, 1.0).toFixed(3));
    orbitRing.setAttribute('opacity', (pulse(t, 0.04, 0.18, 0.52, 0.64) * 0.72).toFixed(3));

    // 十八张白色骷髅面具环列旋转 → 依次眼泛猩红并化为死雾卷向中心
    const rotSpeed = t * 1.15;
    masks.forEach((m, i) => {
      const a = m.baseAngle + rotSpeed;
      const rx = 380;
      const ry = 175;
      const mx = Math.cos(a) * rx;
      const my = Math.sin(a) * ry;
      const depthScale = lerp(0.76, 1.18, (Math.sin(a) + 1) * 0.5);
      const appear = easeOutCubic(clamp((t - i * 0.008) / 0.14));
      const dissolve = clamp((t - m.dissolveT) / 0.12);
      const pull = easeInCubic(dissolve);
      const x = lerp(mx, 0, pull);
      const y = lerp(my, 0, pull);
      const sc = depthScale * lerp(1, 0.25, pull);
      const op = appear * (1 - dissolve * 0.95) * (1 - ramp(0.50, 0.56, t));
      put(m.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)})`, op.toFixed(3));
      const eyeRed = ramp(m.dissolveT - 0.05, m.dissolveT, t);
      m.glowL.setAttribute('opacity', eyeRed.toFixed(3));
      m.glowR.setAttribute('opacity', eyeRed.toFixed(3));
      // 猩红死雾连线
      const stOp = pulse(t, m.dissolveT, m.dissolveT + 0.04, m.dissolveT + 0.12, m.dissolveT + 0.20);
      m.streak.setAttribute('x1', mx.toFixed(1));
      m.streak.setAttribute('y1', my.toFixed(1));
      m.streak.setAttribute('x2', lerp(mx, 0, clamp((t - m.dissolveT) / 0.10)).toFixed(1));
      m.streak.setAttribute('y2', lerp(my, 0, clamp((t - m.dissolveT) / 0.10)).toFixed(1));
      m.streak.setAttribute('opacity', (stOp * 0.72).toFixed(3));
    });

    // 七道紫红暗影残像交叠合击
    phantomSlashes.forEach(({ glow, core, len, startT }) => {
      const p = clamp((t - startT) / 0.11);
      const fade = 1 - ramp(0.46, 0.56, t);
      const dash = (len * (1 - easeOutExpo(p))).toFixed(1);
      glow.setAttribute('stroke-dashoffset', dash);
      core.setAttribute('stroke-dashoffset', dash);
      glow.setAttribute('opacity', (p > 0 ? fade * 0.85 : 0).toFixed(3));
      core.setAttribute('opacity', (p > 0 ? fade * 0.92 : 0).toFixed(3));
    });

    // 中央妄想心音核心（Beat 3 双搏放大）
    const beat1 = Math.exp(-(((t - 0.478) * 48) ** 2));
    const beat2 = Math.exp(-(((t - 0.512) * 48) ** 2)) * 1.35;
    const heartIn = ramp(0.10, 0.28, t);
    const heartOut = 1 - ramp(0.54, 0.62, t);
    const heartScale = lerp(0.5, 1.0, heartIn) + (beat1 + beat2) * 0.48;
    put(heartGroup, `scale(${heartScale.toFixed(3)})`, (heartIn * heartOut).toFixed(3));
    heartSphere.setAttribute('opacity', '0.95');
    heartHalo.setAttribute('opacity', (0.65 + (beat1 + beat2) * 0.35).toFixed(3));
    const hr = clamp((t - 0.46) / 0.08);
    heartPulseRing.setAttribute('r', lerp(34, 170, easeOutCubic(hr)).toFixed(1));
    heartPulseRing.setAttribute('opacity', (hr > 0 && hr < 1 ? (1 - hr) * 0.9 : 0).toFixed(3));
    put(coreGlint, `scale(${lerp(24, 210, Math.min(1, beat2)).toFixed(1)})`, (pulse(t, 0.46, 0.505, 0.535, 0.56)).toFixed(3));

    // 巨型妄想心音指爪（由左右逼近 → 0.53 瞬间合拢握碎核心）
    const clawIn = easeOutCubic(clamp((t - 0.40) / 0.10));
    const snap = easeInCubic(clamp((t - 0.50) / 0.035));
    const clawOut = 1 - ramp(0.68, 0.88, t);
    const gap = lerp(290, 0, snap);
    const cOp = clawIn * clawOut;
    put(clawLeft, `translate(${(-gap).toFixed(1)} 0) scale(${lerp(0.88, 1.08, snap).toFixed(3)})`, cOp.toFixed(3));
    put(clawRight, `translate(${gap.toFixed(1)} 0) scale(${lerp(0.88, 1.08, snap).toFixed(3)})`, cOp.toFixed(3));

    // 粉碎结晶与紫红冲击波
    const sp = clamp((t - 0.53) / 0.30);
    shards.forEach((sh) => {
      const d = easeOutExpo(sp) * sh.dist;
      const x = Math.cos(sh.a) * d;
      const y = Math.sin(sh.a) * d * 0.85;
      const op = sp > 0 && sp < 1 ? (1 - sp) ** 1.3 * 0.96 : 0;
      put(sh.el, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((sh.a * 180) / Math.PI + sp * sh.rotSpeed).toFixed(1)})`, op.toFixed(3));
    });
    crushRingA.setAttribute('r', lerp(36, 480, easeOutExpo(sp)).toFixed(1));
    crushRingA.setAttribute('opacity', (sp > 0 && sp < 1 ? (1 - sp) ** 1.3 * 0.94 : 0).toFixed(3));
    const sp2 = clamp((t - 0.56) / 0.28);
    crushRingB.setAttribute('r', lerp(26, 390, easeOutExpo(sp2)).toFixed(1));
    crushRingB.setAttribute('opacity', (sp2 > 0 && sp2 < 1 ? (1 - sp2) ** 1.3 * 0.85 : 0).toFixed(3));

    // 瞬闪
    const fl = pulse(t, 0.528, 0.542, 0.555, 0.62);
    flash.setAttribute('opacity', (fl * 0.68).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
