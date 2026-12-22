import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 029 · 齐格飞 · 幻想大剑·天魔失坠（Balmung）
// 5.8s 苍穹黄昏巨剑精雕演出：厚重楔形剑压从低处上挑
// 1. 0.00–0.22 暮雷压境：深靛苍穹沉暗，低位尼伯龙根菱形魔纹与龙血尘灰苏醒。
// 2. 0.22–0.44 大剑低位蓄架：精雕多层 SVG 幻想大剑（暗钴宽刃、双翼护手、苍蓝宝珠核心）斜垂低左，以太气流逆卷收束。
// 3. 0.44–0.51 临界凝滞：护手宝珠锁定星芒，刃锋微微震颤，下沿真空风线紧绷。
// 4. 0.51–0.80 厚重楔形上挑：宽阔楔形苍蓝白光剑压自左下低处狠狠挑向右上苍穹，锁步震屏、音爆折角与以太獠牙爆裂。
// 5. 0.80–1.00 余韵收束：天际留下一道渐隐的斜向以太裂线与飘升的苍蓝余烬。

const defaults = {
  id: 'siegfried_balmung',
  mainColor: '#3CAEFF',
  subColor: '#E8FAFF',
  durationMs: 5800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutQuart = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 8 * u ** 4 : 1 - ((-2 * u + 2) ** 4) / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBalmung);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.51) amp = 2.2 * ramp(0.44, 0.51, t);
  else if (t >= 0.51 && t < 0.72) amp = 16 * (1 - (t - 0.51) / 0.21) ** 1.45;
  else if (t >= 0.72 && t < 0.82) amp = 3.2 * (1 - (t - 0.72) / 0.1);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 272) * 0.62 + Math.cos(t * 423 + 0.9) * 0.38) * amp,
    sy: (Math.cos(t * 231 + 0.4) * 0.58 + Math.sin(t * 368 + 1.8) * 0.42) * amp
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const mkGrad = (name, tag, attrs, stops) => {
    const id = `${prefix}-${name}`;
    const g = add(defs, tag, { id, ...attrs });
    for (const [offset, color, opacity = 1] of stops) {
      add(g, 'stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
    }
    return `url(#${id})`;
  };

  return {
    sky: mkGrad('sky', 'radialGradient', { cx: '32%', cy: '78%', r: '92%' }, [
      [0, '#0D2948', 0.92],
      [0.42, '#071528', 0.88],
      [1, '#02060D', 0.94]
    ]),
    bladeSteel: mkGrad('steel', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, '#10243D'],
      [0.26, '#39608A'],
      [0.5, '#C8EAFF'],
      [0.72, '#284A70'],
      [1, '#0B1829']
    ]),
    guardGold: mkGrad('guard', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
      [0, '#5A7999'],
      [0.45, '#C9E3F5'],
      [1, '#263D59']
    ]),
    gemCore: mkGrad('gem', 'radialGradient', { cx: '42%', cy: '38%', r: '62%' }, [
      [0, '#FFFFFF'],
      [0.35, sub],
      [0.72, main],
      [1, '#0B3F8A']
    ]),
    wedgeOuter: mkGrad('wedge-out', 'linearGradient', { x1: 0, y1: 1, x2: 1, y2: 0 }, [
      [0, main, 0],
      [0.18, main, 0.45],
      [0.52, main, 0.92],
      [0.84, sub, 0.95],
      [1, '#FFFFFF', 1]
    ]),
    wedgeMid: mkGrad('wedge-mid', 'linearGradient', { x1: 0, y1: 1, x2: 1, y2: 0 }, [
      [0, main, 0.12],
      [0.28, sub, 0.82],
      [0.72, '#FFFFFF', 0.98],
      [1, '#FFFFFF', 1]
    ]),
    wedgeShadow: mkGrad('wedge-shd', 'linearGradient', { x1: 0, y1: 1, x2: 1, y2: 0 }, [
      [0, '#041226', 0],
      [0.35, '#072A54', 0.72],
      [0.78, main, 0.42],
      [1, sub, 0.1]
    ]),
    scar: mkGrad('scar', 'linearGradient', { x1: 0, y1: 1, x2: 1, y2: 0 }, [
      [0, main, 0],
      [0.24, main, 0.75],
      [0.58, '#FFFFFF', 1],
      [0.88, sub, 0.65],
      [1, main, 0]
    ])
  };
}

// 精雕幻想大剑 Balmung（局部坐标：原点位于护手蓝宝珠核心，剑尖朝 +X 方向）
function buildBalmungSword(fx, parent, paints, main, sub) {
  const { group, add, path, halo, glint } = fx;
  const g = group(parent);

  // 剑身以太背晕
  const bladeGlow = group(g);
  put(bladeGlow, 'translate(215 0)');
  halo(bladeGlow, 240, 42, 0.55);

  // 柄首配重球与缠绳握柄
  path(g, 'M-158 -14 L-184 0 L-158 14 L-144 0 Z', { fill: paints.guardGold, stroke: '#081322', 'stroke-width': 1.8 });
  path(g, 'M-144 -10 L-22 -11 L-22 11 L-144 10 Z', { fill: '#121E30', stroke: '#4A6E94', 'stroke-width': 1.4 });
  for (let x = -132; x <= -36; x += 16) {
    path(g, `M${x} -10 L${x + 8} 10 M${x + 8} -10 L${x} 10`, { stroke: '#6FA3CC', 'stroke-width': 1.1, opacity: 0.72 });
  }

  // 宽阔厚重的暗钴钢剑刃 + 缺口根部 + 脊槽
  path(g,
    'M18 -19 L62 -30 L84 -21 L392 -27 L466 0 L392 27 L84 21 L62 30 L18 19 Z',
    { fill: paints.bladeSteel, stroke: sub, 'stroke-width': 1.6, 'stroke-linejoin': 'miter' }
  );
  // 刃面几何分棱与深色血槽
  path(g, 'M36 -7 L382 -5 L446 0 L382 5 L36 7 Z', { fill: '#0C1E36', stroke: main, 'stroke-width': 0.9, opacity: 0.88 });
  path(g, 'M42 0 L452 0', { stroke: '#FFFFFF', 'stroke-width': 1.7, opacity: 0.92 });
  // 剑身以太符文刻痕
  for (const rx of [112, 168, 224, 280, 336]) {
    path(g, `M${rx - 12} -11 L${rx} 0 L${rx - 12} 11`, { stroke: sub, 'stroke-width': 1.2, opacity: 0.78 });
  }

  // 双翼龙角形厚重护手
  path(g,
    'M-18 -16 L-8 -66 L30 -44 L48 -84 L58 -42 L32 -16 Z M-18 16 L-8 66 L30 44 L48 84 L58 42 L32 16 Z',
    { fill: paints.guardGold, stroke: '#0B1626', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }
  );
  path(g, 'M4 -50 L26 -30 L42 -60 M4 50 L26 30 L42 60', { stroke: sub, 'stroke-width': 1.4, opacity: 0.8 });

  // 护手中央镶嵌蓝宝珠（真以太炉心）
  add(g, 'polygon', {
    points: '-26,0 0,-28 30,0 0,28',
    fill: '#0E223B',
    stroke: sub,
    'stroke-width': 2
  });
  add(g, 'circle', { r: 16, fill: paints.gemCore, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  const gemGlint = glint(g, 0, 0, 42, '#FFFFFF');

  return { g, bladeGlow, gemGlint };
}

// Canvas 2D：重装楔形剑压前沿湍流与以太獠牙轨迹
function drawWedgePressure(ctx, progress, power, main, sub, t) {
  if (power <= 0.01 || progress <= 0.005) return;

  ctx.save();
  // 从左下 (-540, 290) 向右上 (680, -290) 上挑
  const angle = Math.atan2(-580, 1220); // ~ -25.4 deg
  ctx.translate(-520, 285);
  ctx.rotate(angle);

  const reach = 1480 * easeOutCubic(progress);
  const spread = (115 + 155 * progress) * power;

  // 1. 暗海蓝压迫底影（source-over 让剑压具有“厚重物理质量”）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const darkGrad = ctx.createLinearGradient(0, 0, reach, 0);
  darkGrad.addColorStop(0, 'rgba(3,12,26,0)');
  darkGrad.addColorStop(0.28, `rgba(6,28,58,${0.55 * power})`);
  darkGrad.addColorStop(0.76, `rgba(14,72,135,${0.48 * power})`);
  darkGrad.addColorStop(1, 'rgba(20,105,195,0)');
  ctx.fillStyle = darkGrad;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(reach * 0.92, -spread * 1.18);
  ctx.lineTo(reach * 1.06, 0);
  ctx.lineTo(reach * 0.92, spread * 1.05);
  ctx.lineTo(0, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 2. 叠加青白楔形冲击体
  const mainGrad = ctx.createLinearGradient(0, 0, reach, 0);
  mainGrad.addColorStop(0, 'rgba(60,174,255,0)');
  mainGrad.addColorStop(0.2, main);
  mainGrad.addColorStop(0.65, sub);
  mainGrad.addColorStop(1, '#FFFFFF');

  ctx.globalAlpha = power * 0.78;
  ctx.fillStyle = mainGrad;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(reach * 0.85, -spread * 0.92);
  ctx.lineTo(reach * 1.02, -spread * 0.08);
  ctx.lineTo(reach * 0.88, spread * 0.76);
  ctx.closePath();
  ctx.fill();

  // 3. 锋利纯白高光中脊楔锋
  ctx.globalAlpha = power * 0.96;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(reach * 0.14, 0);
  ctx.lineTo(reach * 0.91, -spread * 0.28);
  ctx.lineTo(reach * 1.05, 0);
  ctx.lineTo(reach * 0.91, spread * 0.2);
  ctx.closePath();
  ctx.fill();

  // 4. 多重楔形音爆折角波（沿上挑方向逐层扩张）
  for (let i = 0; i < 6; i++) {
    const f = ((i / 6) + (t * 0.95) % 0.16);
    const x = reach * (0.2 + f * 0.78);
    const hw = spread * (0.38 + f * 0.76);
    const alpha = power * (1 - f * 0.55) * 0.78;
    ctx.strokeStyle = i % 2 === 0 ? '#FFFFFF' : main;
    ctx.lineWidth = Math.max(1.2, (5.2 - i * 0.55) * power);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x - hw * 0.65, -hw * 0.92);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x - hw * 0.58, hw * 0.82);
    ctx.stroke();
  }

  // 5. 沿边缘飞窜的尖锐以太獠牙条带
  for (let k = -3; k <= 3; k++) {
    if (k === 0) continue;
    const shift = Math.sin(t * 48 + k * 2.1) * 18;
    const yEnd = (k / 3) * spread * 0.95 + shift;
    ctx.strokeStyle = Math.abs(k) === 1 ? '#FFFFFF' : main;
    ctx.lineWidth = Math.abs(k) === 1 ? 3.2 : 1.8;
    ctx.globalAlpha = power * 0.72;
    ctx.beginPath();
    ctx.moveTo(reach * 0.08, k * 6);
    ctx.lineTo(reach * (0.72 + Math.abs(k) * 0.08), yEnd);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBalmung(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);

  // 第一幕：暮雷暗空与低位尼伯龙根菱纹
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 低位魔法阵与上挑参考弧轨
  const crest = group(root);
  for (const r of [118, 162, 206]) {
    add(crest, 'polygon', {
      points: `0,${-r} ${r},0 0,${r} ${-r},0`,
      stroke: r === 162 ? sub : main,
      'stroke-width': r === 162 ? 2.1 : 1.1,
      'stroke-dasharray': r === 206 ? '16 10' : 'none',
      opacity: 0.72
    });
  }
  path(crest, 'M-240 0 H240 M0 -240 V240', { stroke: main, 'stroke-width': 1, opacity: 0.4 });
  add(crest, 'circle', { r: 78, stroke: '#FFFFFF', 'stroke-width': 1.2, 'stroke-dasharray': '8 12', opacity: 0.65 });

  // SVG 层次厚重楔形剑压主体（与 Canvas 叠加形成极锐利轮廓）
  const wedgeGroup = group(root);
  path(wedgeGroup, 'M-560 310 L520 -265 L690 -240 L545 -95 Z', { fill: paints.wedgeShadow });
  path(wedgeGroup, 'M-525 292 L505 -252 L655 -225 L480 -108 Z', { fill: paints.wedgeOuter });
  path(wedgeGroup, 'M-460 258 L540 -238 L660 -216 L435 -126 Z', { fill: paints.wedgeMid });
  // 尖锐切割主脊线
  const slashEdge = path(wedgeGroup, 'M-545 298 L665 -262', {
    stroke: '#FFFFFF', 'stroke-width': 5.2, 'stroke-linecap': 'round'
  });

  // 精雕大剑实体
  const sword = buildBalmungSword(fx, root, paints, main, sub);

  // 高潮闪光与星芒
  const crestFlare = glint(root, -340, 196, 150, '#FFFFFF');
  const peakFlare = glint(root, 495, -205, 190, '#FFFFFF');
  const impactFlash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E8FAFF', opacity: 0 });

  // 余韵斜向裂线
  const scarLine = path(root, 'M-620 330 L640 -275', {
    stroke: paints.scar, 'stroke-width': 3.4, 'stroke-linecap': 'round', opacity: 0
  });

  const rand = randomSource((opts.seed ?? 29) + 1337);
  const shards = Array.from({ length: 28 }, (_, i) => ({
    angle: lerp(-0.56, -0.26, rand()),
    speed: 380 + rand() * 820,
    delay: 0.51 + rand() * 0.14,
    size: 5 + rand() * 11,
    hot: i % 3 === 0
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    sky.setAttribute('opacity', env);

    // 尼伯龙根菱形魔纹于低左展开并锁定
    const crestEnter = easeOutCubic(clamp((t - 0.04) / 0.24));
    const crestOp = pulse(t, 0.04, 0.18, 0.62, 0.82);
    const crestSc = lerp(0.55, 1.05, crestEnter) * (1 + 0.18 * pulse(t, 0.51, 0.56, 0.62, 0.78));
    put(crest, `translate(-340 196) rotate(${lerp(-18, 0, crestEnter) + t * 22}) scale(${crestSc})`, crestOp * 0.86);

    // 大剑姿态：入场低左横陈 → 微震蓄势 → 猛烈上挑挥斩
    const swEnter = easeOutCubic(clamp((t - 0.12) / 0.24));
    const swing = easeInOutQuart(clamp((t - 0.50) / 0.14));
    const windup = pulse(t, 0.38, 0.48, 0.50, 0.55);
    const swX = lerp(-560, -345, swEnter) - 24 * windup + 215 * swing;
    const swY = lerp(290, 200, swEnter) + 26 * windup - 195 * swing;
    const swRot = lerp(24, 14, swEnter) + 12 * windup - 46 * swing;
    const swOp = pulse(t, 0.10, 0.24, 0.72, 0.88);
    put(sword.g, `translate(${swX} ${swY}) rotate(${swRot}) scale(${lerp(0.84, 1.06, swEnter)})`, swOp);

    const charge = ramp(0.24, 0.51, t) * (1 - ramp(0.70, 0.88, t));
    sword.bladeGlow.setAttribute('opacity', 0.25 + charge * 0.75 * (0.8 + 0.2 * Math.sin(t * 36)));
    const holdGlint = pulse(t, 0.43, 0.48, 0.52, 0.58);
    put(sword.gemGlint, `translate(0 0) scale(${lerp(0.3, 1.9, holdGlint)}) rotate(${t * 50})`, 0.3 + 0.7 * holdGlint);

    // 高潮：厚重楔形剑压上挑
    const wProg = clamp((t - 0.51) / 0.17);
    const wPow = pulse(t, 0.51, 0.535, 0.71, 0.83);
    put(wedgeGroup, `translate(${-80 * (1 - easeOutCubic(wProg))} ${48 * (1 - easeOutCubic(wProg))}) scale(${lerp(0.42, 1.08, easeOutCubic(wProg))})`, wPow * 0.84);
    slashEdge.setAttribute('stroke-width', (3.2 + 5.6 * wPow).toFixed(2));

    drawWedgePressure(front, wProg, wPow, main, sub, t);

    // 剑柄起始爆闪与高空落点星芒
    const cFlareOp = pulse(t, 0.49, 0.52, 0.57, 0.68);
    put(crestFlare, `translate(-340 196) scale(${lerp(0.2, 1.75, cFlareOp)}) rotate(${-15 + t * 28})`, cFlareOp);
    const pFlareOp = pulse(t, 0.55, 0.60, 0.70, 0.84);
    put(peakFlare, `translate(495 -205) scale(${lerp(0.25, 1.55, pFlareOp)}) rotate(${t * 32})`, pFlareOp);

    const flashOp = t >= 0.51 && t < 0.54 ? 0.56 * (1 - (t - 0.51) / 0.03) : 0;
    impactFlash.setAttribute('opacity', flashOp);

    // 余韵斜裂光痕
    const scarOp = pulse(t, 0.70, 0.76, 0.90, 1.0);
    scarLine.setAttribute('opacity', scarOp * 0.9);
    scarLine.setAttribute('stroke-width', lerp(4.2, 1.1, ramp(0.76, 0.98, t)).toFixed(2));

    // Canvas 粒子：蓄能逆卷 → 上挑爆射 → 余烬上浮
    if (t < 0.51) {
      const pull = ramp(0.18, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
        const p = pool[i];
        const phase = (p.u + t * (1.2 + pull * 1.4)) % 1;
        const r = lerp(380, 14, phase);
        const a = p.a + phase * 1.1;
        const x = -345 + Math.cos(a) * r;
        const y = 198 + Math.sin(a) * r * 0.72;
        spark(x, y, -Math.cos(a) * 18, -Math.sin(a) * 12, 1.0 + p.z * 1.6, env * (0.28 + 0.55 * pull) * (1 - Math.abs(phase - 0.5) * 1.6), p.v > 0.68);
      }
    } else if (t < 0.84) {
      const sweep = easeOutCubic(clamp((t - 0.51) / 0.24));
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const dist = lerp(20, 1380, (p.u * 0.5 + sweep * 0.95) % 1);
        const spreadY = (p.v - 0.5) * (95 + dist * 0.21);
        const ang = Math.atan2(-580, 1220);
        const x = -520 + Math.cos(ang) * dist - Math.sin(ang) * spreadY;
        const y = 285 + Math.sin(ang) * dist + Math.cos(ang) * spreadY;
        spark(x, y, -Math.cos(ang) * (28 + p.w * 72), -Math.sin(ang) * (28 + p.w * 72), 1.1 + p.z * 2.2, wPow * 0.88, i % 3 === 0);
      }
      // 大块以太结晶碎片
      for (const sh of shards) {
        const q = (t - sh.delay) / 0.30;
        if (q <= 0 || q >= 1) continue;
        const d = easeOutCubic(q) * sh.speed * 0.9;
        const x = -430 + Math.cos(sh.angle) * d;
        const y = 240 + Math.sin(sh.angle) * d;
        front.save();
        front.translate(x, y);
        front.rotate(sh.angle);
        front.globalAlpha = (1 - q) * 0.9;
        front.fillStyle = sh.hot ? '#FFFFFF' : main;
        front.beginPath();
        front.moveTo(sh.size, 0);
        front.lineTo(-sh.size * 0.7, -sh.size * 0.35);
        front.lineTo(-sh.size * 0.4, 0);
        front.lineTo(-sh.size * 0.7, sh.size * 0.35);
        front.closePath();
        front.fill();
        front.restore();
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160 + Math.sin(t * 6 + i) * 18;
        const y = (p.v - 0.5) * 580 - (t - 0.84) * 320 * (0.4 + p.w);
        light(back, x, y, 3.2 + p.z * 5.8, 3.2 + p.z * 5.8, scarOp * 0.45, p.v > 0.65);
      }
    }
  });
}
