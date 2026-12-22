import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 038 · 莫德雷德 · 向端丽的吾父发起叛逆（Clarent Blood Arthur）
// 5.8s 五拍编排：锯齿状扇面暴涨，中心裂出白焰
// 1. 0.00–0.18 暗绯逆王结界：破损的王家圆桌星纹与暗红涡流铺开
// 2. 0.18–0.38 灿然辉剑克拉伦特现身：精雕银绯大剑斜向压定，锯齿赤雷向剑脊聚拢
// 3. 0.38–0.44 叛逆蓄压瞬停：微颤与赤电锁死，剑尖爆出惨白尖锋
// 4. 0.44–0.78 锯齿状扇面暴涨：多层次绯红锯齿光扇撕裂全幅，正中裂开刺目白焰裂谷，锁步震屏
// 5. 0.78–1.00 余烬与裂痕退散：扇面收为残裂绯纹与飘升火星，利落退场
const defaults = {
  id: 'mordred_clarent',
  mainColor: '#FF1E42',
  subColor: '#FFD2D8',
  durationMs: 5800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInQuart = (x) => clamp(x) ** 4;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawMordred);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.37 && t < 0.44) {
    amp = 2.6 * ramp(0.37, 0.44, t);
  } else if (t >= 0.44 && t < 0.66) {
    amp = 16.5 * (1 - (t - 0.44) / 0.22) ** 1.35;
  } else if (t >= 0.66 && t < 0.80) {
    amp = 3.2 * (1 - ramp(0.66, 0.80, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 270) * 0.6 + Math.cos(t * 431 + 0.9) * 0.4) * amp,
    sy: (Math.cos(t * 229 + 1.1) * 0.58 + Math.sin(t * 363 + 2.4) * 0.42) * amp
  };
}

// 生成锯齿状扇面路径（从 originX 展开到 radius）
function serratedFanPath(originX, originY, radius, halfAngle, teeth, seed, phase = 0, innerRadius = 0) {
  const rand = randomSource(seed);
  const pts = [];
  const total = teeth * 2;
  for (let i = 0; i <= total; i++) {
    const f = i / total;
    const ang = lerp(-halfAngle, halfAngle, f);
    const tooth = i % 2 === 0 ? 1.0 : 0.72 + rand() * 0.16;
    const jitter = 0.92 + 0.08 * Math.sin(i * 2.1 + phase);
    const r = radius * tooth * jitter;
    pts.push(`${(originX + Math.cos(ang) * r).toFixed(1)} ${(originY + Math.sin(ang) * r).toFixed(1)}`);
  }
  if (innerRadius > 0) {
    for (let i = total; i >= 0; i--) {
      const f = i / total;
      const ang = lerp(-halfAngle * 0.85, halfAngle * 0.85, f);
      const r = innerRadius * (0.88 + 0.12 * Math.sin(i * 1.7 + phase));
      pts.push(`${(originX + Math.cos(ang) * r).toFixed(1)} ${(originY + Math.sin(ang) * r).toFixed(1)}`);
    }
    return `M${pts.join(' L')}Z`;
  }
  return `M${originX} ${originY} L${pts.join(' L')}Z`;
}

// 生成闪电折线
function boltPath(x1, y1, x2, y2, segs, amp, seed) {
  const rand = randomSource(seed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts = [`${x1.toFixed(1)} ${y1.toFixed(1)}`];
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const env = Math.sin(f * Math.PI);
    const off = (rand() - 0.5) * 2 * amp * env;
    pts.push(`${(x1 + dx * f + nx * off).toFixed(1)} ${(y1 + dy * f + ny * off).toFixed(1)}`);
  }
  pts.push(`${x2.toFixed(1)} ${y2.toFixed(1)}`);
  return `M${pts.join(' L')}`;
}

function drawMordred(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 暗红背景径向渐变
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '32%', cy: '50%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3D040D', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#180206', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#050103', 'stop-opacity': 0.96 });

  // 扇面烈焰渐变
  const fanOuterGrad = add(defs, 'linearGradient', { id: `${prefix}-fan-out`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(fanOuterGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.98 });
  add(fanOuterGrad, 'stop', { offset: '18%', 'stop-color': main, 'stop-opacity': 0.96 });
  add(fanOuterGrad, 'stop', { offset: '62%', 'stop-color': '#9E041A', 'stop-opacity': 0.85 });
  add(fanOuterGrad, 'stop', { offset: '100%', 'stop-color': '#42000A', 'stop-opacity': 0.25 });

  const fanMidGrad = add(defs, 'linearGradient', { id: `${prefix}-fan-mid`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(fanMidGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(fanMidGrad, 'stop', { offset: '28%', 'stop-color': sub, 'stop-opacity': 0.95 });
  add(fanMidGrad, 'stop', { offset: '68%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(fanMidGrad, 'stop', { offset: '100%', 'stop-color': '#B80022', 'stop-opacity': 0.15 });

  // 剑身银绯金属渐变
  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(bladeGrad, 'stop', { offset: '0%', 'stop-color': '#FFF5F7' });
  add(bladeGrad, 'stop', { offset: '45%', 'stop-color': '#E3B4BC' });
  add(bladeGrad, 'stop', { offset: '100%', 'stop-color': '#8A2436' });

  const hiltGrad = add(defs, 'linearGradient', { id: `${prefix}-hilt`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(hiltGrad, 'stop', { offset: '0%', 'stop-color': '#FF6B7D' });
  add(hiltGrad, 'stop', { offset: '50%', 'stop-color': '#9E1428' });
  add(hiltGrad, 'stop', { offset: '100%', 'stop-color': '#38050D' });

  const root = group(scene);

  // Beat 1: 暗绯逆王背景与碎裂圆桌纹章
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const crestGroup = group(root);
  const crestOriginX = -320;
  add(crestGroup, 'circle', { r: 215, stroke: main, 'stroke-width': 2.2, 'stroke-dasharray': '42 14 8 14', opacity: 0.72 });
  add(crestGroup, 'circle', { r: 178, stroke: sub, 'stroke-width': 1.2, opacity: 0.48 });
  add(crestGroup, 'circle', { r: 132, stroke: main, 'stroke-width': 3.5, 'stroke-dasharray': '22 28', opacity: 0.65 });
  // 叛逆十字裂纹贯穿圆环
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * tau + 0.25;
    path(crestGroup, boltPath(Math.cos(a) * 28, Math.sin(a) * 28, Math.cos(a) * 226, Math.sin(a) * 226, 7, 14, 380 + i * 19), {
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': i % 2 === 0 ? 1.8 : 2.6,
      opacity: 0.78
    });
  }

  // Beat 4: 锯齿状扇面层（外暗绯 -> 中赤红 -> 内桃白 -> 中心裂白焰）
  const fanGroup = group(root);
  const fanOriginX = -365;
  const fanLayers = [
    { el: path(fanGroup, '', { fill: `url(#${prefix}-fan-out)`, opacity: 0.92 }), scale: 1.0, half: 0.56, teeth: 18, seed: 3811 },
    { el: path(fanGroup, '', { fill: `url(#${prefix}-fan-mid)`, opacity: 0.95 }), scale: 0.88, half: 0.44, teeth: 16, seed: 3823 },
    { el: path(fanGroup, '', { fill: main, opacity: 0.55 }), scale: 1.08, half: 0.62, teeth: 22, seed: 3839, inner: 0.64 },
    { el: path(fanGroup, '', { fill: '#FFFFFF', opacity: 0.96 }), scale: 0.72, half: 0.22, teeth: 12, seed: 3851 }
  ];

  // 中心裂出的白焰裂谷（锯齿状撕裂核心）
  const riftGroup = group(root);
  const riftOuter = path(riftGroup, '', { fill: sub, opacity: 0.92 });
  const riftCore = path(riftGroup, '', { fill: '#FFFFFF', opacity: 1 });
  const riftBoltA = path(riftGroup, '', { stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linejoin': 'round', opacity: 0.95 });
  const riftBoltB = path(riftGroup, '', { stroke: main, 'stroke-width': 5.6, 'stroke-linejoin': 'round', opacity: 0.72 });

  // 外围散裂赤雷弧线
  const arcsGroup = group(root);
  const arcs = Array.from({ length: 10 }, (_, i) =>
    path(arcsGroup, '', {
      stroke: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? sub : main,
      'stroke-width': i % 3 === 0 ? 2.4 : 3.2,
      'stroke-linejoin': 'round',
      opacity: 0.9
    })
  );

  // Beat 2: 精雕灿然辉剑 Clarent 剪影
  const swordGroup = group(root);
  // 剑刃暗红溢光轮廓
  path(swordGroup, 'M-90 -18 L242 -12 L292 0 L242 12 L-90 18Z', { fill: main, opacity: 0.45 });
  // 主剑身
  path(swordGroup, 'M-88 -12 L238 -8.5 L286 0 L238 8.5 L-88 12Z', { fill: `url(#${prefix}-blade)`, stroke: sub, 'stroke-width': 1.2 });
  // 血槽与叛逆赤纹
  path(swordGroup, 'M-72 0 L242 0', { stroke: main, 'stroke-width': 3.2, opacity: 0.9 });
  path(swordGroup, 'M-72 0 L236 0', { stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.95 });
  // 华丽王家护手（尖角叛逆羽翼）
  path(swordGroup, 'M-96 -48 L-76 -18 L-68 0 L-76 18 L-96 48 L-108 32 L-98 10 L-114 0 L-98 -10 L-108 -32Z', {
    fill: `url(#${prefix}-hilt)`,
    stroke: '#FFD2D8',
    'stroke-width': 1.4
  });
  // 剑柄与冠冕剑首
  add(swordGroup, 'rect', { x: -162, y: -6.5, width: 62, height: 13, rx: 3, fill: '#2B070E', stroke: '#D9808E', 'stroke-width': 1.1 });
  path(swordGroup, 'M-148 -6.5 L-138 6.5 M-128 -6.5 L-118 6.5 M-108 -6.5 L-102 6.5', { stroke: '#FF9EB0', 'stroke-width': 1.3, opacity: 0.85 });
  path(swordGroup, 'M-162 0 L-176 -14 L-194 0 L-176 14Z', { fill: main, stroke: '#FFFFFF', 'stroke-width': 1.2 });
  const swordCoreHalo = halo(swordGroup, 72, 26, 0.72);
  put(swordCoreHalo, 'translate(40 0)');

  // 尖锋闪光与爆闪幕布
  const tipStar = glint(root, fanOriginX, 0, 195, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFE6EA', opacity: 0 });

  // 余烬裂痕线（Beat 5）
  const scarLine = path(root, boltPath(-380, 0, 620, 0, 16, 18, 3899), {
    stroke: '#FFFFFF',
    'stroke-width': 2.2,
    opacity: 0
  });
  const scarGlow = path(root, boltPath(-380, 0, 620, 0, 16, 18, 3899), {
    stroke: main,
    'stroke-width': 11,
    opacity: 0
  });

  // 确定性粒子池额外种子
  const rand = randomSource((opts.seed ?? 38) + 911);
  const shardSeeds = Array.from({ length: 24 }, () => ({
    ang: (rand() - 0.5) * 1.18,
    spd: 260 + rand() * 820,
    len: 18 + rand() * 44,
    w: 2.5 + rand() * 5.5,
    delay: rand() * 0.14
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: 逆王圆桌星纹浮现并缓慢裂开
    const crestOp = pulse(t, 0.02, 0.14, 0.44, 0.62);
    const crestScale = lerp(1.18, 0.96, easeOutCubic(clamp(t / 0.22))) * (1 + 0.38 * easeOutCubic(clamp((t - 0.44) / 0.18)));
    put(crestGroup, `translate(${crestOriginX} 0) rotate(${t * 36}) scale(${crestScale.toFixed(3)})`, crestOp * 0.78);

    // Beat 2-3: 克拉伦特大剑挥定蓄压 → Beat 4 后坐
    const enter = easeOutCubic(clamp((t - 0.12) / 0.20));
    const chargeTrem = t >= 0.36 && t < 0.44 ? Math.sin(t * 290) * 2.5 * ramp(0.36, 0.44, t) : 0;
    const slashSwing = ramp(0.41, 0.455, t);
    const swordX = lerp(-620, -455, enter) + chargeTrem - 38 * pulse(t, 0.44, 0.48, 0.72, 0.88);
    const swordY = lerp(-120, 0, enter);
    const swordRot = lerp(-36, -6, enter) + lerp(0, 6, slashSwing);
    const swordOp = pulse(t, 0.10, 0.20, 0.82, 0.96);
    put(swordGroup, `translate(${swordX.toFixed(1)} ${swordY.toFixed(1)}) rotate(${swordRot.toFixed(2)}) scale(1.08)`, swordOp);
    const chg = ramp(0.18, 0.44, t) * (1 - ramp(0.70, 0.86, t));
    swordCoreHalo.setAttribute('opacity', (0.35 + 0.65 * chg).toFixed(2));

    // Beat 3: 尖锋白炽瞬停耀斑
    const chargeTipOp = pulse(t, 0.36, 0.43, 0.44, 0.56);
    const burstTipOp = pulse(t, 0.44, 0.46, 0.64, 0.80);
    const tipSc = lerp(0.15, 0.88, chargeTipOp) + 1.35 * burstTipOp;
    put(tipStar, `translate(${fanOriginX} 0) scale(${tipSc.toFixed(2)}) rotate(${t * 48})`, Math.max(chargeTipOp, burstTipOp));

    // Beat 4: 锯齿状扇面暴涨 + 中心白焰裂谷
    const fanGrow = easeOutCubic(clamp((t - 0.438) / 0.12));
    const fanEnv = pulse(t, 0.438, 0.462, 0.68, 0.84);
    if (fanEnv > 0.01) {
      const flicker = 0.94 + 0.06 * Math.sin(t * 95);
      const radiusBase = (180 + 960 * fanGrow) * flicker;
      const stepPhase = Math.floor(t * 36) * 0.9;
      fanLayers.forEach((layer, idx) => {
        const r = radiusBase * layer.scale;
        const inner = layer.inner ? radiusBase * layer.inner : 0;
        const half = layer.half * lerp(0.45, 1.0, fanGrow) * (1 - 0.12 * ramp(0.70, 0.84, t));
        layer.el.setAttribute('d', serratedFanPath(fanOriginX, 0, r, half, layer.teeth, layer.seed + (idx === 3 ? 0 : Math.floor(t * 18)), stepPhase + idx, inner));
      });
      fanGroup.setAttribute('opacity', fanEnv.toFixed(3));

      // 中心撕裂的白焰裂谷
      const riftLen = 1040 * easeOutCubic(clamp((t - 0.445) / 0.09));
      const riftW = (28 + 58 * pulse(t, 0.445, 0.49, 0.62, 0.78)) * (0.9 + 0.1 * Math.sin(t * 120));
      const randRift = randomSource(3877 + Math.floor(t * 28));
      const makeRift = (wScale) => {
        const top = [];
        const bot = [];
        const steps = 14;
        for (let i = 0; i <= steps; i++) {
          const f = i / steps;
          const x = fanOriginX + riftLen * f;
          const taper = Math.sin(f * Math.PI * 0.92 + 0.08);
          const wy = riftW * wScale * taper * (0.55 + randRift() * 0.65);
          top.push(`${x.toFixed(1)} ${(-wy).toFixed(1)}`);
          bot.unshift(`${x.toFixed(1)} ${wy.toFixed(1)}`);
        }
        return `M${top.join(' L')} L${bot.join(' L')}Z`;
      };
      riftOuter.setAttribute('d', makeRift(1.45));
      riftCore.setAttribute('d', makeRift(0.72));
      const centerBolt = boltPath(fanOriginX, 0, fanOriginX + riftLen, 0, 14, 24 * fanEnv, 3860 + Math.floor(t * 24));
      riftBoltB.setAttribute('d', centerBolt);
      riftBoltA.setAttribute('d', centerBolt);
      riftGroup.setAttribute('opacity', (fanEnv * 0.98).toFixed(3));

      // 放射锯齿赤雷
      arcs.forEach((arcEl, i) => {
        const a = lerp(-0.52, 0.52, i / (arcs.length - 1)) + Math.sin(t * 42 + i) * 0.04;
        const r1 = 40 + (i % 3) * 35;
        const r2 = radiusBase * (0.72 + (i % 2) * 0.24);
        arcEl.setAttribute('d', boltPath(
          fanOriginX + Math.cos(a) * r1,
          Math.sin(a) * r1,
          fanOriginX + Math.cos(a) * r2,
          Math.sin(a) * r2,
          8,
          26 + (i % 3) * 10,
          3900 + i * 17 + Math.floor(t * 20)
        ));
      });
      arcsGroup.setAttribute('opacity', fanEnv.toFixed(3));

      // Canvas 2D 加性白焰核心晕染与飞溅锋刃
      light(back, fanOriginX + 180, 0, 440 * fanGrow, 260 * fanGrow, fanEnv * 0.65, false);
      light(front, fanOriginX + 60, 0, 180, 120, fanEnv * 0.92, true);
      front.save();
      front.globalCompositeOperation = 'lighter';
      shardSeeds.forEach((sh) => {
        const q = (t - 0.44 - sh.delay) / 0.34;
        if (q <= 0 || q >= 1) return;
        const dist = sh.spd * easeOutCubic(q);
        const px = fanOriginX + Math.cos(sh.ang) * dist;
        const py = Math.sin(sh.ang) * dist;
        const dx = -Math.cos(sh.ang) * sh.len;
        const dy = -Math.sin(sh.ang) * sh.len;
        front.globalAlpha = (1 - q) ** 1.3 * 0.9;
        front.strokeStyle = sh.w > 5.5 ? '#FFFFFF' : main;
        front.lineWidth = sh.w * (1 - q * 0.5);
        front.beginPath();
        front.moveTo(px + dx, py + dy);
        front.lineTo(px, py);
        front.stroke();
      });
      front.restore();
    } else {
      fanGroup.setAttribute('opacity', 0);
      riftGroup.setAttribute('opacity', 0);
      arcsGroup.setAttribute('opacity', 0);
    }

    // 爆闪定帧
    flash.setAttribute('opacity', t >= 0.44 && t < 0.468 ? (0.58 * (1 - (t - 0.44) / 0.028)).toFixed(2) : 0);

    // Beat 5: 残裂绯痕
    const scarOp = pulse(t, 0.72, 0.80, 0.92, 1);
    scarLine.setAttribute('opacity', (scarOp * 0.86).toFixed(2));
    scarGlow.setAttribute('opacity', (scarOp * 0.52).toFixed(2));

    // 蓄能与余烬粒子
    if (t >= 0.16 && t < 0.44) {
      const chargeAmt = ramp(0.16, 0.44, t);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const pull = 1 - ((t * 2.2 + p.u) % 1);
        const r = 60 + pull * 340;
        const x = fanOriginX + p.c * r * 1.15;
        const y = p.s * r * 0.85;
        spark(x, y, -p.c * 24, -p.s * 18, 1.0 + p.z * 1.8, chargeAmt * (1 - pull) * 0.78, i % 3 === 0);
      }
    } else if (t >= 0.44 && t < 0.86) {
      const blastPow = pulse(t, 0.44, 0.48, 0.68, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const ang = (p.v - 0.5) * 1.18;
        const dist = ((t - 0.44) * 1450 + p.u * 480) % 1080;
        const x = fanOriginX + Math.cos(ang) * dist;
        const y = Math.sin(ang) * dist;
        spark(x, y, -Math.cos(ang) * (28 + p.w * 64), -Math.sin(ang) * (28 + p.w * 64), 1.2 + p.z * 2.2, blastPow * 0.86, i % 3 === 0);
      }
    } else if (t >= 0.82) {
      const embOp = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1180;
        const y = 260 - ((t - 0.80) * 900 + p.v * 340) % 520;
        light(front, x, y, 3.2 + p.w * 5.0, 3.2 + p.w * 5.0, embOp * 0.45, i % 4 === 0);
      }
    }
  });
}
