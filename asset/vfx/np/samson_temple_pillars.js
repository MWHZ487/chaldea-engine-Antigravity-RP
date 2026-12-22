import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 参孙 · 坍塌神殿之柱（Collapse of the Temple）
// 6.0s 五拍编排：两根巍峨古石殿柱分立左右，金色神力裂纹爬满石柱，剧烈崩碎倾塌压向中央，激起遮天砂石尘幕与金白冲击波
// 1. 0.00–0.22 神殿双柱立阵：左右两根凹槽古石巨柱与上方巨石横梁耸立于幽暗神殿，天光斜洒
// 2. 0.22–0.47 金色神力龟裂：耀眼金色神力裂纹自底至顶急速爬满两柱与横梁，细砂碎石簌簌滑落
// 3. 0.47–0.53 崩断前夕：剧烈震颤下双柱微向中央倾斜，裂隙迸射白金炽光，横梁中央星芒炸亮
// 4. 0.53–0.82 坍塌碰撞：双柱轰然倾塌撞向中央，巨梁断落，金白冲击波与遮天砂石尘幕爆卷而出
// 5. 0.82–1.00 尘幕天光：砂尘渐沉，金色神光斜透残垣尘雾缓散
const defaults = {
  id: 'samson_temple_pillars',
  mainColor: '#D9A86C',
  subColor: '#FFF0CE',
  durationMs: 6000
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
  return playTemplate(container, opts, defaults, drawTemple);
}

function shake(t) {
  let amp = 0;
  let biasY = 1;
  if (t >= 0.34 && t < 0.53) {
    amp = 4.2 * ramp(0.34, 0.53, t);
  } else if (t >= 0.53 && t < 0.62) {
    // 断裂初震
    amp = 10.5 * ramp(0.53, 0.62, t);
  } else if (t >= 0.62 && t < 0.80) {
    // 双柱相撞巨震
    amp = 22.0 * (1 - (t - 0.62) / 0.18) ** 1.3;
    biasY = 1.45;
  } else if (t >= 0.80 && t < 0.90) {
    amp = 3.6 * (1 - ramp(0.80, 0.90, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 246) * 0.55 + Math.cos(t * 394 + 0.4) * 0.45) * amp,
    sy: (Math.cos(t * 294 + 0.9) * 0.6 + Math.sin(t * 432 + 1.8) * 0.4) * amp * biasY
  };
}

// 绘制单根凹槽古石殿柱（枢轴位于底座中央 (0, 0)，向上延伸至 y = -450）
function buildPillar(parent, prefix, side) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  const addEl = (tag, attrs) => {
    const n = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    g.append(n);
    return n;
  };
  // 阶梯石座
  addEl('rect', { x: -64, y: -22, width: 128, height: 22, fill: '#4E3924', stroke: '#9B754B', 'stroke-width': 2 });
  addEl('rect', { x: -52, y: -38, width: 104, height: 16, fill: '#64492E', stroke: '#B08758', 'stroke-width': 1.8 });
  // 略带收分的柱身
  addEl('path', { d: 'M-44 -38 L-36 -418 L36 -418 L44 -38Z', fill: `url(#${prefix}-stone)`, stroke: '#3A2817', 'stroke-width': 2.2 });
  // 垂直古典凹槽
  [-24, -12, 0, 12, 24].forEach((fx) => {
    addEl('line', {
      x1: (fx * 1.15).toFixed(1), y1: -44,
      x2: (fx * 0.95).toFixed(1), y2: -412,
      stroke: '#3D2A19', 'stroke-width': 2.4, opacity: 0.65
    });
    addEl('line', {
      x1: (fx * 1.15 + 2.4).toFixed(1), y1: -44,
      x2: (fx * 0.95 + 2.0).toFixed(1), y2: -412,
      stroke: '#F2D2A4', 'stroke-width': 1.0, opacity: 0.35
    });
  });
  // 柱头涡卷饰
  addEl('rect', { x: -54, y: -442, width: 108, height: 24, rx: 3, fill: '#7A5936', stroke: '#E0B980', 'stroke-width': 2 });
  addEl('rect', { x: -64, y: -458, width: 128, height: 16, fill: '#5C4228', stroke: '#D9A86C', 'stroke-width': 2 });

  // 金色神力裂纹组
  const crackGroup = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  const s = side;
  const cracks = [
    `M${-s * 18} -42 L${s * 12} -128 L${-s * 10} -218 L${s * 22} -312 L${-s * 8} -412`,
    `M${s * 12} -128 L${s * 34} -168 L${s * 38} -202`,
    `M${-s * 10} -218 L${-s * 36} -254 L${-s * 32} -298`,
    `M${s * 22} -312 L${s * 36} -348`
  ].map((d) => {
    const outer = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    outer.setAttribute('d', d);
    outer.setAttribute('stroke', '#FFD27A');
    outer.setAttribute('stroke-width', '7.5');
    outer.setAttribute('stroke-linejoin', 'round');
    outer.setAttribute('opacity', '0.78');
    crackGroup.append(outer);
    const core = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    core.setAttribute('d', d);
    core.setAttribute('stroke', '#FFFFFF');
    core.setAttribute('stroke-width', '2.8');
    core.setAttribute('stroke-linejoin', 'round');
    crackGroup.append(core);
    return { outer, core };
  });
  g.append(crackGroup);
  parent.append(g);
  return { g, crackGroup, cracks };
}

function drawTemple(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 幽暗砂岩神殿背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '25%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#523A20', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#21160B', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#0C0804', 'stop-opacity': 0.99 });

  // 古石柱体受光渐变
  const stoneGrad = add(defs, 'linearGradient', { id: `${prefix}-stone`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(stoneGrad, 'stop', { offset: '0%', 'stop-color': '#4B3621' });
  add(stoneGrad, 'stop', { offset: '34%', 'stop-color': '#B68A56' });
  add(stoneGrad, 'stop', { offset: '58%', 'stop-color': '#D9B17C' });
  add(stoneGrad, 'stop', { offset: '100%', 'stop-color': '#3E2B19' });

  // 砂石尘幕渐变
  const dustGrad = add(defs, 'radialGradient', { id: `${prefix}-dust`, cx: '50%', cy: '65%', r: '62%' });
  add(dustGrad, 'stop', { offset: '0%', 'stop-color': '#FFF3D4', 'stop-opacity': 0.94 });
  add(dustGrad, 'stop', { offset: '48%', 'stop-color': main, 'stop-opacity': 0.78 });
  add(dustGrad, 'stop', { offset: '100%', 'stop-color': '#4D361E', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 神殿天窗金色光柱
  const shafts = group(root);
  path(shafts, 'M-240 -420 L-60 -420 L80 340 L-160 340Z', { fill: sub, opacity: 0.14 });
  path(shafts, 'M80 -420 L250 -420 L380 340 L180 340Z', { fill: main, opacity: 0.10 });

  const floorY = 236;
  const floor = add(root, 'rect', { x: -720, y: floorY, width: 1440, height: 200, fill: '#1A1108', opacity: 0 });

  // 顶部巨石横梁（左右两半在 Beat 4 断裂下砸）
  const lintelLeft = group(root);
  path(lintelLeft, 'M-640 -298 L0 -298 L-18 -222 L-640 -222Z', {
    fill: '#5E4429', stroke: '#2F1F10', 'stroke-width': 2.6
  });
  add(lintelLeft, 'line', { x1: -640, y1: -282, x2: -6, y2: -282, stroke: '#D9A86C', 'stroke-width': 2.0, opacity: 0.55 });

  const lintelRight = group(root);
  path(lintelRight, 'M640 -298 L0 -298 L-18 -222 L640 -222Z', {
    fill: '#5E4429', stroke: '#2F1F10', 'stroke-width': 2.6
  });
  add(lintelRight, 'line', { x1: 640, y1: -282, x2: 6, y2: -282, stroke: '#D9A86C', 'stroke-width': 2.0, opacity: 0.55 });

  // 左右两根巍峨古石殿柱
  const leftPillar = buildPillar(root, prefix, -1);
  const rightPillar = buildPillar(root, prefix, 1);

  // Beat 3: 横梁中央断裂金白星芒
  const snapGlint = glint(root, 0, -258, 1.0, '#FFFFFF');
  snapGlint.setAttribute('opacity', 0);

  // Beat 4: 金白冲击波环
  const shockRings = [0, 1, 2].map(() => add(root, 'ellipse', {
    cx: 0, cy: floorY - 36, rx: 40, ry: 18, stroke: sub, 'stroke-width': 4.5, opacity: 0
  }));

  // 碰撞光晕
  const impactHalo = halo(root, 540, 260, 0);
  put(impactHalo, `translate(0 ${floorY - 80})`);

  // 遮天砂石尘幕（多层暖金云团）
  const dustGroup = group(root);
  const puffs = [
    { x: -320, y: 170, r: 190 },
    { x: -160, y: 95, r: 230 },
    { x: 0, y: 65, r: 270 },
    { x: 160, y: 95, r: 230 },
    { x: 320, y: 170, r: 190 }
  ].map((p) => add(dustGroup, 'circle', { cx: p.x, cy: p.y, r: p.r, fill: `url(#${prefix}-dust)` }));

  // 碰撞闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF4DC', opacity: 0 });

  // 确定性飞溅石块碎片（Canvas 2D 绘制）
  const rand = randomSource(opts.seed ?? 1200);
  const rubble = Array.from({ length: 58 }, () => ({
    x: (rand() - 0.5) * 680,
    y: -160 + rand() * 360,
    vx: (rand() - 0.5) * 640,
    vy: -(200 + rand() * 440),
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 14,
    w: 10 + rand() * 24,
    h: 8 + rand() * 20,
    delay: 0.53 + rand() * 0.16,
    life: 0.34 + rand() * 0.16
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    floor.setAttribute('opacity', (bgOp * 0.96).toFixed(3));
    shafts.setAttribute('opacity', (pulse(t, 0.02, 0.18, 0.85, 1) * 0.92).toFixed(3));

    // 神力裂纹蔓延
    const crackOp = pulse(t, 0.20, 0.44, 0.62, 0.78);
    leftPillar.crackGroup.setAttribute('opacity', crackOp.toFixed(3));
    rightPillar.crackGroup.setAttribute('opacity', crackOp.toFixed(3));

    // 双柱倾塌压向中央
    const strain = ramp(0.42, 0.53, t) * 4.2;
    const collapse = easeInCubic(ramp(0.53, 0.64, t));
    const pFade = 1 - ramp(0.70, 0.88, t);
    const lAngle = strain + collapse * 82;
    const rAngle = -(strain + collapse * 82);
    const pOp = ramp(0.02, 0.14, t) * pFade;
    put(leftPillar.g, `translate(${(-320 + collapse * 44).toFixed(1)} ${floorY}) rotate(${lAngle.toFixed(1)})`, pOp.toFixed(3));
    put(rightPillar.g, `translate(${(320 - collapse * 44).toFixed(1)} ${floorY}) rotate(${rAngle.toFixed(1)})`, pOp.toFixed(3));

    // 横梁断裂下砸
    const linFall = easeInCubic(ramp(0.53, 0.66, t));
    const linFade = 1 - ramp(0.72, 0.88, t);
    put(lintelLeft, `translate(${(-linFall * 46).toFixed(1)} ${(linFall * 490).toFixed(1)}) rotate(${(-linFall * 24).toFixed(1)})`, (ramp(0.02, 0.14, t) * linFade).toFixed(3));
    put(lintelRight, `translate(${(linFall * 46).toFixed(1)} ${(linFall * 490).toFixed(1)}) rotate(${(linFall * 24).toFixed(1)})`, (ramp(0.02, 0.14, t) * linFade).toFixed(3));

    // Beat 3 断裂星芒
    const sgOp = pulse(t, 0.47, 0.515, 0.545, 0.58);
    put(snapGlint, `translate(0 -258) scale(${lerp(22, 168, sgOp).toFixed(1)}) rotate(${(t * 95).toFixed(1)})`, (sgOp * 0.98).toFixed(3));

    // Beat 4 双柱碰撞冲击波 & 尘幕
    shockRings.forEach((el, i) => {
      const q = (t - 0.61 - i * 0.045) / 0.25;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', '0');
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (48 + ez * 680).toFixed(1));
      el.setAttribute('ry', (20 + ez * 220).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.15 * 0.92).toFixed(3));
    });

    impactHalo.setAttribute('opacity', (pulse(t, 0.58, 0.64, 0.74, 0.88) * 0.95).toFixed(3));

    const dustRise = easeOutCubic(ramp(0.58, 0.74, t));
    const dustFade = 1 - ramp(0.80, 0.98, t);
    put(dustGroup, `translate(0 ${lerp(160, -25, dustRise).toFixed(1)}) scale(${lerp(0.55, 1.24, dustRise).toFixed(3)})`, (dustRise * dustFade).toFixed(3));
    puffs.forEach((pf, idx) => {
      pf.setAttribute('opacity', (0.72 + 0.25 * Math.sin(idx + t * 5)).toFixed(2));
    });

    flash.setAttribute('opacity', t >= 0.615 && t < 0.655 ? (0.66 * (1 - (t - 0.615) / 0.040)).toFixed(3) : '0');

    // Canvas 2D: 崩碎石块飞溅
    front.save();
    front.globalCompositeOperation = 'source-over';
    rubble.forEach((rb, i) => {
      const q = (t - rb.delay) / rb.life;
      if (q <= 0 || q >= 1) return;
      const px = rb.x + rb.vx * q;
      const py = rb.y + rb.vy * q + 680 * q * q;
      front.save();
      front.translate(px, py);
      front.rotate(rb.rot0 + rb.spin * q);
      front.globalAlpha = (1 - q) ** 1.1 * 0.94;
      front.fillStyle = i % 3 === 0 ? '#A9814F' : '#594026';
      front.fillRect(-rb.w / 2, -rb.h / 2, rb.w, rb.h);
      front.strokeStyle = sub;
      front.lineWidth = 1.2;
      front.strokeRect(-rb.w / 2, -rb.h / 2, rb.w, rb.h);
      front.restore();
    });
    front.restore();

    // 叠加辉光粒子：金裂星屑 → 碰撞喷爆 → 尘雾浮尘
    if (t >= 0.20 && t < 0.56) {
      const glowAmt = ramp(0.20, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * 320 + (p.u - 0.5) * 90;
        const y = floorY - ((t * 1.4 + p.v) % 1) * 440;
        spark(x, y, side * 14, -18, 0.9 + p.z * 1.6, glowAmt * 0.78, i % 3 === 0);
      }
    } else if (t >= 0.58 && t < 0.86) {
      const blast = pulse(t, 0.58, 0.64, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const r = ((t - 0.58) * 1480 + p.v * 480) % 660;
        spark(p.c * r * 1.18, floorY - 40 - Math.abs(p.s) * r * 0.78, p.c * 42, -Math.abs(p.s) * 28, 1.1 + p.z * 2.2, blast * 0.88, i % 2 === 0);
      }
      light(back, 0, floorY - 90, 560, 260, blast * 0.52, true);
    } else if (t >= 0.82) {
      const dust = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1120;
        const y = floorY - ((t - 0.82) * 320 + p.v * 380) % 440;
        light(front, x, y, 3.0 + p.w * 5.8, 3.0 + p.w * 5.8, dust * 0.42, i % 2 === 0);
      }
    }
  });
}
