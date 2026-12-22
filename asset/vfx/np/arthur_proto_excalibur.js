import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 亚瑟·潘德拉贡〔Proto〕 · 誓约胜利之剑·十三拘束（Excalibur Proto）
// 7.0s 五拍编排：十三拘束解封碎裂 → 双层金蓝光刃凝铸 → 凝缩定格 → 垂直劈落星辰光炮 → 余烬归寂
const defaults = {
  id: 'arthur_proto_excalibur',
  mainColor: '#FFD24A',
  subColor: '#FFFFFF',
  durationMs: 7000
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
  return playTemplate(container, opts, defaults, drawArthurProto);
}

function shake(t) {
  let amp = 0;
  let biasY = 1;
  if (t >= 0.49 && t < 0.56) {
    amp = 2.6 * ramp(0.49, 0.56, t);
  } else if (t >= 0.56 && t < 0.76) {
    amp = 19.5 * (1 - (t - 0.56) / 0.20) ** 1.45;
    biasY = 1.6;
  } else if (t >= 0.76 && t < 0.87) {
    amp = 3.8 * (1 - ramp(0.76, 0.87, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.55 + Math.cos(t * 408 + 0.5) * 0.45) * amp * 0.75,
    sy: (Math.cos(t * 304 + 0.7) * 0.6 + Math.sin(t * 442 + 1.8) * 0.4) * amp * biasY
  };
}

function drawArthurProto(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 1301) ^ 0xA17B);

  const azure = '#3FA9FF';
  const deepAzure = '#0D4FA8';

  // 夜空星穹背景渐变
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '28%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#10254D', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#071128', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#02050E', 'stop-opacity': 0.98 });

  // 主光炮柱外羽渐变（柔和淡出，杜绝矩形硬边）
  const beamWrapGrad = add(defs, 'linearGradient', { id: `${prefix}-beam-wrap`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(beamWrapGrad, 'stop', { offset: '0%', 'stop-color': azure, 'stop-opacity': 0 });
  add(beamWrapGrad, 'stop', { offset: '28%', 'stop-color': azure, 'stop-opacity': 0.45 });
  add(beamWrapGrad, 'stop', { offset: '50%', 'stop-color': azure, 'stop-opacity': 0.78 });
  add(beamWrapGrad, 'stop', { offset: '72%', 'stop-color': azure, 'stop-opacity': 0.45 });
  add(beamWrapGrad, 'stop', { offset: '100%', 'stop-color': azure, 'stop-opacity': 0 });

  // 主光炮柱渐变（金蓝双层 + 纯白星芯）
  const beamOuter = add(defs, 'linearGradient', { id: `${prefix}-beam-outer`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(beamOuter, 'stop', { offset: '0%', 'stop-color': azure, 'stop-opacity': 0 });
  add(beamOuter, 'stop', { offset: '18%', 'stop-color': azure, 'stop-opacity': 0.55 });
  add(beamOuter, 'stop', { offset: '36%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(beamOuter, 'stop', { offset: '50%', 'stop-color': sub, 'stop-opacity': 1 });
  add(beamOuter, 'stop', { offset: '64%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(beamOuter, 'stop', { offset: '82%', 'stop-color': azure, 'stop-opacity': 0.55 });
  add(beamOuter, 'stop', { offset: '100%', 'stop-color': azure, 'stop-opacity': 0 });

  // 剑身纯白金属渐变
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': azure });
  add(bladeGrad, 'stop', { offset: '32%', 'stop-color': '#E8F4FF' });
  add(bladeGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF' });
  add(bladeGrad, 'stop', { offset: '68%', 'stop-color': '#FFF3BE' });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': main });

  const hiltGrad = add(defs, 'linearGradient', { id: `${prefix}-hilt`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(hiltGrad, 'stop', { offset: '0%', 'stop-color': '#FFF0A8' });
  add(hiltGrad, 'stop', { offset: '45%', 'stop-color': main });
  add(hiltGrad, 'stop', { offset: '100%', 'stop-color': '#8A5C00' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const groundY = 238;

  // 地平圣域光晕
  const groundHalo = halo(root, 620, 95, 0);
  put(groundHalo, `translate(0 ${groundY})`);

  // 十三道圆桌拘束环（沿剑轴错落倾角分布）
  const sealsGroup = group(root);
  const sealSpecs = Array.from({ length: 13 }, (_, i) => {
    const frac = i / 12;
    const y = lerp(-235, 145, frac);
    const rx = 104 + Math.sin(frac * Math.PI) * 145 + (i % 2) * 18;
    const ry = rx * (0.24 + (i % 3) * 0.045);
    const tilt = (i % 2 === 0 ? 1 : -1) * (4 + (i % 4) * 3.2);
    const breakAt = 0.19 + i * 0.022;
    const isGold = i % 2 === 0;
    return { y, rx, ry, tilt, breakAt, isGold, i, dash: `${18 + (i % 4) * 8} ${7 + (i % 3) * 4}` };
  });

  const sealNodes = sealSpecs.map((spec) => {
    const g = group(sealsGroup);
    const outer = add(g, 'ellipse', {
      rx: spec.rx, ry: spec.ry,
      stroke: spec.isGold ? main : azure,
      'stroke-width': spec.isGold ? 2.6 : 2.1,
      'stroke-dasharray': spec.dash,
      opacity: 0.92
    });
    const inner = add(g, 'ellipse', {
      rx: spec.rx * 0.88, ry: spec.ry * 0.88,
      stroke: spec.isGold ? '#FFF4C2' : '#9AD8FF',
      'stroke-width': 1.1,
      opacity: 0.72
    });
    // 两侧锁扣铭文徽记
    const leftClasp = add(g, 'rect', { x: -spec.rx - 7, y: -5, width: 14, height: 10, rx: 2, fill: spec.isGold ? main : azure, stroke: '#FFFFFF', 'stroke-width': 1 });
    const rightClasp = add(g, 'rect', { x: spec.rx - 7, y: -5, width: 14, height: 10, rx: 2, fill: spec.isGold ? main : azure, stroke: '#FFFFFF', 'stroke-width': 1 });
    return { g, outer, inner, leftClasp, rightClasp, spec };
  });

  // 圣剑 Excalibur Proto（纯白剑锋 + 苍蓝与黄金双层光刃）
  const swordGroup = group(root);
  const auraBlue = path(swordGroup, 'M0 245 L-56 120 L-44 -145 L0 -175 L44 -145 L56 120 Z', {
    fill: azure, opacity: 0.42
  });
  const auraGold = path(swordGroup, 'M0 232 L-38 118 L-30 -138 L0 -160 L30 -138 L38 118 Z', {
    fill: main, opacity: 0.62
  });
  // 金属圣剑本体
  const bladeBody = path(swordGroup, 'M0 218 L-17 112 L-13 -120 L13 -120 L17 112 Z', {
    fill: `url(#${prefix}-blade)`, stroke: '#FFFFFF', 'stroke-width': 1.4
  });
  // 剑脊铭文槽
  path(swordGroup, 'M0 192 L0 -108', { stroke: deepAzure, 'stroke-width': 2.6, opacity: 0.75 });
  path(swordGroup, 'M0 180 L0 -96', { stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.92 });
  // 护手与剑柄
  path(swordGroup, 'M-74 -116 Q-36 -140 0 -130 Q36 -140 74 -116 L58 -102 Q26 -116 0 -110 Q-26 -116 -58 -102 Z', {
    fill: `url(#${prefix}-hilt)`, stroke: '#FFF7D6', 'stroke-width': 1.5
  });
  add(swordGroup, 'rect', { x: -8, y: -215, width: 16, height: 82, rx: 3, fill: deepAzure, stroke: main, 'stroke-width': 1.8 });
  add(swordGroup, 'ellipse', { cx: 0, cy: -120, rx: 11, ry: 8, fill: azure, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  add(swordGroup, 'circle', { cx: 0, cy: -222, r: 12, fill: `url(#${prefix}-hilt)`, stroke: '#FFFFFF', 'stroke-width': 1.4 });

  // 拘束校准十字星与蓄力辉光
  const chargeHalo = halo(root, 180, 180, 0);
  const chargeGlint = glint(root, 0, -120, 1, sub);
  chargeGlint.setAttribute('opacity', 0);

  // Beat 4: 直冲苍穹的星辰光炮
  const beamGroup = group(root);
  const beamBlueWrap = add(beamGroup, 'rect', { x: -210, y: -420, width: 420, height: 675, fill: `url(#${prefix}-beam-wrap)`, opacity: 0 });
  const beamMain = add(beamGroup, 'rect', { x: -138, y: -420, width: 276, height: 675, fill: `url(#${prefix}-beam-outer)`, opacity: 0 });
  const beamCore = add(beamGroup, 'rect', { x: -46, y: -420, width: 92, height: 675, fill: '#FFFFFF', opacity: 0 });

  const ribbonLines = [];
  for (let i = 0; i < 10; i++) {
    const x = -120 + i * 26.6;
    const ln = add(beamGroup, 'line', {
      x1: x, y1: groundY + 12, x2: x, y2: -410,
      stroke: i % 2 === 0 ? '#FFFFFF' : (i % 3 === 0 ? main : '#9BE0FF'),
      'stroke-width': i % 3 === 0 ? 4.2 : 2.1,
      opacity: 0
    });
    ribbonLines.push(ln);
  }

  // 地面 5 重扩散激波环
  const shockRings = Array.from({ length: 5 }, (_, i) => add(root, 'ellipse', {
    cx: 0, cy: groundY, rx: 40, ry: 10,
    stroke: i % 2 === 0 ? sub : (i % 3 === 0 ? azure : main),
    'stroke-width': i === 0 ? 6.5 : 3.2,
    opacity: 0
  }));

  // 裂空十字爆闪星芒
  const impactStar = glint(root, 0, groundY, 2.2, '#FFFFFF');
  impactStar.setAttribute('opacity', 0);

  // Beat 5: 收束星辰细针
  const needleLine = add(root, 'line', { x1: 0, y1: -410, x2: 0, y2: groundY + 4, stroke: '#FFFFFF', 'stroke-width': 2.8, opacity: 0 });

  // 闪白覆盖层
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFFCE8', opacity: 0 });

  // 确定性碎裂铭文片数据（Canvas 2D）
  const shards = Array.from({ length: 68 }, (_, i) => {
    const sealIdx = i % 13;
    const spec = sealSpecs[sealIdx];
    const side = i % 2 === 0 ? 1 : -1;
    const ang = (rand() - 0.5) * tau;
    return {
      delay: spec.breakAt,
      x: Math.cos(ang) * spec.rx * 0.72,
      y: spec.y + Math.sin(ang) * spec.ry * 0.5,
      vx: side * (160 + rand() * 340),
      vy: -140 + (rand() - 0.5) * 260,
      w: 7 + rand() * 14,
      h: 2.5 + rand() * 5,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 14,
      color: i % 3 === 0 ? '#FFFFFF' : (spec.isGold ? main : azure)
    };
  });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    // Beat 1–5 背景明暗
    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));

    // 十三道圆桌拘束环逐层显现并弹开碎裂
    sealNodes.forEach(({ g, outer, inner, leftClasp, rightClasp, spec }) => {
      const appearAt = 0.02 + spec.i * 0.011;
      const show = ramp(appearAt, appearAt + 0.06, t);
      const breakQ = clamp((t - spec.breakAt) / 0.14);
      const fadeOut = 1 - easeOutCubic(breakQ);
      const op = show * fadeOut;
      if (op < 0.01) {
        g.setAttribute('opacity', 0);
        return;
      }
      const expand = 1 + easeOutCubic(breakQ) * 0.68;
      const rot = spec.tilt + breakQ * (spec.i % 2 === 0 ? 18 : -18);
      put(g, `translate(0 ${spec.y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${expand.toFixed(3)})`, op.toFixed(3));
      const dashShift = (t * 90 * (spec.i % 2 === 0 ? 1 : -1)).toFixed(1);
      outer.setAttribute('stroke-dashoffset', dashShift);
      inner.setAttribute('opacity', (0.72 * (1 - breakQ * 0.8)).toFixed(2));
      const slide = easeOutCubic(breakQ) * 52;
      leftClasp.setAttribute('transform', `translate(${(-slide).toFixed(1)} 0)`);
      rightClasp.setAttribute('transform', `translate(${slide.toFixed(1)} 0)`);
    });

    // 圣剑凝现、蓄力、垂直劈落
    const swordShow = pulse(t, 0.16, 0.34, 0.72, 0.88);
    const plunge = easeInCubic(clamp((t - 0.545) / 0.048));
    const swordY = lerp(-105, 32, plunge);
    const tremX = t >= 0.49 && t < 0.545 ? Math.sin(t * 360) * 2.4 : 0;
    const breath = 1 + 0.06 * Math.sin(t * 64);
    put(swordGroup, `translate(${tremX.toFixed(1)} ${swordY.toFixed(1)}) scale(${lerp(0.84, 1.16, plunge).toFixed(3)})`, swordShow.toFixed(3));
    auraBlue.setAttribute('opacity', (ramp(0.24, 0.50, t) * 0.52 * breath).toFixed(3));
    auraGold.setAttribute('opacity', (ramp(0.28, 0.52, t) * 0.72 * breath).toFixed(3));

    // Beat 3: 凝缩十字星芒
    const glintOp = pulse(t, 0.46, 0.515, 0.555, 0.61);
    const glintScale = lerp(0.2, 2.3, ramp(0.46, 0.52, t));
    put(chargeHalo, `translate(0 ${(swordY - 40).toFixed(1)}) scale(${lerp(0.4, 1.85, glintOp).toFixed(2)})`, (glintOp * 0.85).toFixed(2));
    put(chargeGlint, `translate(0 ${(swordY - 115).toFixed(1)}) scale(${(glintScale * 95).toFixed(1)} ${(glintScale * 22).toFixed(1)})`, glintOp.toFixed(2));

    // Beat 4: 直冲苍穹的星辰光炮
    const colOp = pulse(t, 0.555, 0.585, 0.74, 0.88);
    if (colOp > 0.01) {
      const shrink = lerp(1.38, 0.34, ramp(0.70, 0.88, t));
      const pulseW = 1 + 0.18 * Math.sin(t * 96);
      beamBlueWrap.setAttribute('opacity', (colOp * 0.38).toFixed(3));
      beamBlueWrap.setAttribute('transform', `scale(${(shrink * pulseW * 1.18).toFixed(3)} 1)`);
      beamMain.setAttribute('opacity', (colOp * 0.94).toFixed(3));
      beamMain.setAttribute('transform', `scale(${(shrink * pulseW).toFixed(3)} 1)`);
      beamCore.setAttribute('opacity', (colOp * 0.98).toFixed(3));
      beamCore.setAttribute('transform', `scale(${(shrink * 0.9).toFixed(3)} 1)`);
      ribbonLines.forEach((ln, i) => {
        ln.setAttribute('opacity', (colOp * 0.82).toFixed(2));
        ln.setAttribute('stroke-dasharray', `${68 + (i % 3) * 42} 36`);
        ln.setAttribute('stroke-dashoffset', (((t * 9 + i * 0.14) % 1) * 460).toFixed(1));
      });
      groundHalo.setAttribute('opacity', (colOp * 0.95).toFixed(2));
      light(back, 0, -20, 340 * colOp, 520, colOp * 0.52, false);
      light(front, 0, groundY, 410 * colOp, 125 * colOp, colOp * 0.95, true);
    } else {
      beamBlueWrap.setAttribute('opacity', 0);
      beamMain.setAttribute('opacity', 0);
      beamCore.setAttribute('opacity', 0);
      ribbonLines.forEach((ln) => ln.setAttribute('opacity', 0));
      groundHalo.setAttribute('opacity', 0);
    }

    // 地面激波环
    shockRings.forEach((el, i) => {
      const q = (t - 0.568 - i * 0.04) / 0.25;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      el.setAttribute('rx', (48 + 660 * ease).toFixed(1));
      el.setAttribute('ry', (12 + 102 * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.2 * 0.92).toFixed(3));
    });

    const impOp = pulse(t, 0.56, 0.585, 0.66, 0.80);
    put(impactStar, `translate(0 ${groundY}) scale(${(lerp(0.4, 2.2, impOp) * 180).toFixed(1)})`, impOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.558 && t < 0.592 ? (0.76 * (1 - (t - 0.558) / 0.034)).toFixed(2) : 0);

    // Beat 5: 收束星辰细线
    needleLine.setAttribute('opacity', (pulse(t, 0.80, 0.85, 0.94, 1.0) * 0.85).toFixed(2));

    // Canvas 2D: 拘束铭文碎片弹射
    front.save();
    front.globalCompositeOperation = 'source-over';
    shards.forEach((sh) => {
      const q = (t - sh.delay) / 0.34;
      if (q <= 0 || q >= 1) return;
      const px = sh.x + sh.vx * easeOutCubic(q);
      const py = sh.y + sh.vy * q + 260 * q * q;
      front.save();
      front.translate(px, py);
      front.rotate(sh.rot0 + sh.spin * q);
      front.globalAlpha = (1 - q) ** 1.15 * 0.9;
      front.fillStyle = sh.color;
      front.fillRect(-sh.w / 2, -sh.h / 2, sh.w, sh.h);
      front.restore();
    });
    front.restore();

    // 粒子编排：汇聚 → 喷涌 → 余烬
    if (t >= 0.14 && t < 0.55) {
      const pull = ramp(0.14, 0.52, t);
      for (let i = 0; i < Math.floor(pool.length * 0.44); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.1 + p.u) % 1);
        const r = 20 + f * 320;
        const x = p.c * r * 1.15;
        const y = -60 + p.s * r * 0.95;
        spark(x, y, -p.c * 24, -p.s * 24, 1.1 + p.z * 1.8, pull * (1 - f) * 0.84, i % 2 === 0);
      }
    } else if (t >= 0.55 && t < 0.88) {
      const blast = pulse(t, 0.55, 0.59, 0.74, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.7); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 920 * (0.35 + p.w * 0.75);
        const y = groundY - ((t - 0.55) * 1400 + p.v * 520) % 660;
        spark(x, y, (p.u - 0.5) * 24, 48 + p.w * 78, 1.2 + p.z * 2.2, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.86) {
      const emb = pulse(t, 0.86, 0.90, 0.95, 1.0);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 760;
        const y = groundY - ((t - 0.86) * 620 + p.v * 280) % 480;
        light(front, x, y, 2.8 + p.w * 5.2, 2.8 + p.w * 5.2, emb * 0.48, i % 3 === 0);
      }
    }
  });
}
