import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 木曾义仲 · 旭将军·俱利伽罗破阵（Kurikara Flame Charge）
// 5.8s 五拍编排：东方朝日金轮升起，炽烈火牛角芒与烈焰箭头自高坡倾斜冲锋，化作金红破晓太刀横斩
// 1. 0.00–0.22 朝日破晓：东方金轮自俱利伽罗高坡后方升起，万丈金芒破开靛蓝黎明
// 2. 0.22–0.47 火牛冲阵：炽烈火牛双角芒燃起，成群烈焰箭头沿陡坡自右上向左下倾泻冲锋
// 3. 0.47–0.53 旭锋凝光：朝日跃至炽白顶点，双角火芒凝为太刀刀锋水平一线寒芒
// 4. 0.53–0.80 破晓太刀横斩：耀眼金红巨型太刀横斩劈开全屏，炽热冲击波与火尘席卷东西
// 5. 0.80–1.00 晨光余烬：金色地平线余痕渐散，暖色晨尘缓缓升腾
const defaults = {
  id: 'kiso_yoshinaka_kurikara',
  mainColor: '#FF8C1A',
  subColor: '#FFF4B0',
  durationMs: 5800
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
  return playTemplate(container, opts, defaults, drawKurikara);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  if (t >= 0.47 && t < 0.53) {
    amp = 2.4 * ramp(0.47, 0.53, t);
  } else if (t >= 0.53 && t < 0.72) {
    amp = 17.5 * (1 - (t - 0.53) / 0.19) ** 1.35;
    biasX = 1.6;
  } else if (t >= 0.72 && t < 0.83) {
    amp = 2.8 * (1 - ramp(0.72, 0.83, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 272) * 0.55 + Math.cos(t * 422 + 0.5) * 0.45) * amp * biasX,
    sy: (Math.cos(t * 308 + 1.0) * 0.55 + Math.sin(t * 448 + 1.8) * 0.45) * amp * 0.72
  };
}

// 朝日放射光芒路径
function sunRaysPath(rIn, rOut, count) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a0 = (i / count) * tau;
    const a1 = ((i + 0.42) / count) * tau;
    const a2 = ((i + 0.84) / count) * tau;
    const rTip = i % 2 === 0 ? rOut : rOut * 0.72;
    parts.push(
      `M${(Math.cos(a0) * rIn).toFixed(1)} ${(Math.sin(a0) * rIn).toFixed(1)} L${(Math.cos(a1) * rTip).toFixed(1)} ${(Math.sin(a1) * rTip).toFixed(1)} L${(Math.cos(a2) * rIn).toFixed(1)} ${(Math.sin(a2) * rIn).toFixed(1)}Z`
    );
  }
  return parts.join(' ');
}

function drawKurikara(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 破晓天际渐变（左靛暗 → 右旭金）
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '74%', cy: '40%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#6E2B06', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#2B110A', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#0D0C1D', 'stop-opacity': 0.98 });

  // 朝日金轮渐变
  const sunGrad = add(defs, 'radialGradient', { id: `${prefix}-sun`, cx: '50%', cy: '50%', r: '50%' });
  add(sunGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(sunGrad, 'stop', { offset: '45%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(sunGrad, 'stop', { offset: '82%', 'stop-color': main, 'stop-opacity': 0.88 });
  add(sunGrad, 'stop', { offset: '100%', 'stop-color': '#D93B00', 'stop-opacity': 0 });

  // 破晓太刀横斩渐变
  const slashGrad = add(defs, 'linearGradient', { id: `${prefix}-slash`, x1: '100%', y1: '50%', x2: '0%', y2: '50%' });
  add(slashGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 });
  add(slashGrad, 'stop', { offset: '22%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(slashGrad, 'stop', { offset: '55%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(slashGrad, 'stop', { offset: '84%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(slashGrad, 'stop', { offset: '100%', 'stop-color': '#FF2A00', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 东方朝日金轮
  const sunGroup = group(root);
  const sunRays = path(sunGroup, sunRaysPath(125, 360, 24), { fill: main, opacity: 0.72 });
  add(sunGroup, 'circle', { r: 158, fill: `url(#${prefix}-sun)` });
  add(sunGroup, 'circle', { r: 112, fill: sub, opacity: 0.95 });
  add(sunGroup, 'circle', { r: 112, stroke: '#FFFFFF', 'stroke-width': 2.5, opacity: 0.85 });

  // 俱利伽罗高坡山脊剪影（右上高 → 左下低）
  const ridge = group(root);
  path(ridge, 'M-740 380 L-740 245 L-380 175 L-40 120 L290 48 L740 -55 L740 380Z', {
    fill: '#1A0804', stroke: main, 'stroke-width': 3.2
  });

  // Beat 2: 炽烈火牛角芒（双对称弯刃烈焰牛角）
  const hornsGroup = group(root);
  path(hornsGroup, 'M-24 20 Q-180 28 -295 -105 Q-225 -68 -140 -50 Q-60 -32 0 -18Z', {
    fill: main, stroke: sub, 'stroke-width': 2.6
  });
  path(hornsGroup, 'M-24 20 Q-130 -6 -225 -95 Q-160 -52 -100 -32 Z', { fill: '#FFFFFF', opacity: 0.85 });
  path(hornsGroup, 'M24 20 Q180 28 295 -105 Q225 -68 140 -50 Q60 -32 0 -18Z', {
    fill: main, stroke: sub, 'stroke-width': 2.6
  });
  path(hornsGroup, 'M24 20 Q130 -6 225 -95 Q160 -52 100 -32 Z', { fill: '#FFFFFF', opacity: 0.85 });

  // Beat 3: 水平凝锋星芒
  const chargeGlint = glint(root, 260, -18, 1.0, '#FFFFFF');
  chargeGlint.setAttribute('opacity', 0);

  // Beat 4: 金红破晓太刀横斩
  const slashGroup = group(root);
  const slashBody = path(slashGroup, 'M760 -95 Q0 -62 -760 88 Q-40 18 760 42Z', {
    fill: `url(#${prefix}-slash)`, opacity: 0
  });
  const slashCore = path(slashGroup, 'M760 -42 Q0 -12 -760 42 Q0 2 760 -12Z', {
    fill: '#FFFFFF', opacity: 0
  });
  const slashRim = path(slashGroup, 'M720 -115 Q-20 -72 -720 112', {
    stroke: '#FF3B1A', 'stroke-width': 7.5, 'stroke-linecap': 'round', opacity: 0
  });

  // 冲击闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF5CE', opacity: 0 });

  // Beat 5: 余留金红破晓细线
  const lingerLine = path(root, 'M-700 42 Q0 -8 700 -36', { stroke: sub, 'stroke-width': 2.2, opacity: 0 });

  // 确定性冲锋烈焰箭头池（沿高坡自右上冲向左下）
  const rand = randomSource(opts.seed ?? 1183);
  const chargeArrows = Array.from({ length: 58 }, () => ({
    x0: 260 + rand() * 520,
    y0: -185 + rand() * 195,
    x1: -620 - rand() * 180,
    y1: 120 + rand() * 220,
    delay: 0.20 + rand() * 0.24,
    dur: 0.16 + rand() * 0.09,
    size: 16 + rand() * 22
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));

    // 朝日金轮自山脊后升起
    const sunRise = easeOutCubic(ramp(0, 0.34, t));
    const sunFade = 1 - ramp(0.84, 1, t);
    const sunPulse = 1 + pulse(t, 0.45, 0.56, 0.68, 0.78) * 0.22;
    put(sunGroup, `translate(275 ${lerp(185, -38, sunRise).toFixed(1)}) scale(${(lerp(0.62, 1.04, sunRise) * sunPulse).toFixed(3)})`, (ramp(0, 0.14, t) * sunFade).toFixed(3));
    put(sunRays, `rotate(${(t * 28).toFixed(1)})`);

    ridge.setAttribute('opacity', (bgOp * (1 - ramp(0.76, 0.92, t))).toFixed(3));

    // 火牛角芒张开冲锋
    const hornIn = easeOutCubic(ramp(0.22, 0.38, t));
    const hornSlide = easeOutCubic(ramp(0.38, 0.53, t));
    const hornFade = 1 - ramp(0.54, 0.62, t);
    const hX = lerp(290, 180, hornSlide);
    const hY = lerp(-24, -18, hornSlide);
    put(hornsGroup, `translate(${hX.toFixed(1)} ${hY.toFixed(1)}) rotate(-14) scale(${lerp(0.45, 1.18, hornIn).toFixed(3)})`, (hornIn * hornFade).toFixed(3));

    // Beat 3 水平星芒锁定
    const glOp = pulse(t, 0.47, 0.51, 0.545, 0.58);
    put(chargeGlint, `translate(260 -18) scale(${lerp(22, 185, glOp).toFixed(1)}) rotate(${(t * 80).toFixed(1)})`, (glOp * 0.98).toFixed(3));

    // Beat 4 破晓太刀横斩
    const sRise = easeOutCubic(ramp(0.53, 0.60, t));
    const sFade = 1 - ramp(0.66, 0.82, t);
    const sOp = sRise * sFade;
    const sY = lerp(0.18, 1.48, easeOutCubic(ramp(0.53, 0.64, t)));
    put(slashGroup, `scale(1 ${sY.toFixed(3)})`);
    slashBody.setAttribute('opacity', (sOp * 0.96).toFixed(3));
    slashCore.setAttribute('opacity', (sOp * 0.98).toFixed(3));
    slashRim.setAttribute('opacity', (sOp * 0.86).toFixed(3));

    flash.setAttribute('opacity', t >= 0.528 && t < 0.568 ? (0.68 * (1 - (t - 0.528) / 0.040)).toFixed(3) : '0');
    lingerLine.setAttribute('opacity', (pulse(t, 0.78, 0.84, 0.92, 1) * 0.78).toFixed(3));

    // Canvas 2D: 成群烈焰箭头沿高坡冲锋
    front.save();
    front.globalCompositeOperation = 'lighter';
    chargeArrows.forEach((ar) => {
      const q = (t - ar.delay) / ar.dur;
      if (q <= 0 || q >= 1) return;
      const px = lerp(ar.x0, ar.x1, q);
      const py = lerp(ar.y0, ar.y1, q);
      const ang = Math.atan2(ar.y1 - ar.y0, ar.x1 - ar.x0);
      front.save();
      front.translate(px, py);
      front.rotate(ang);
      front.globalAlpha = Math.sin(q * Math.PI) * 0.95;
      // 炽热尾焰
      front.fillStyle = main;
      front.beginPath();
      front.moveTo(ar.size * 0.8, 0);
      front.lineTo(-ar.size * 1.4, -ar.size * 0.34);
      front.lineTo(-ar.size * 0.75, 0);
      front.lineTo(-ar.size * 1.4, ar.size * 0.34);
      front.closePath();
      front.fill();
      // 白金锋头
      front.fillStyle = sub;
      front.beginPath();
      front.moveTo(ar.size * 0.85, 0);
      front.lineTo(-ar.size * 0.35, -ar.size * 0.2);
      front.lineTo(-ar.size * 0.35, ar.size * 0.2);
      front.closePath();
      front.fill();
      front.restore();
    });
    front.restore();

    // 叠加辉光粒子
    if (t >= 0.16 && t < 0.53) {
      const rush = ramp(0.16, 0.48, t);
      for (let i = 0; i < Math.floor(pool.length * 0.38); i++) {
        const p = pool[i];
        const f = ((t * 2.1 + p.u) % 1);
        const x = 620 - f * 1240;
        const y = -180 + p.v * 340 + f * 220;
        spark(x, y, -34, 18, 0.9 + p.z * 1.6, rush * (1 - f) * 0.75, i % 2 === 0);
      }
    } else if (t >= 0.53 && t < 0.85) {
      const blast = pulse(t, 0.53, 0.57, 0.70, 0.85);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const x = 680 - (((t - 0.53) * 2100 + p.u * 1360) % 1400);
        const y = (p.v - 0.5) * 380 + (680 - x) * 0.08;
        spark(x, y, -48 - p.z * 42, (p.w - 0.5) * 22, 1.1 + p.z * 2.2, blast * 0.88, i % 2 === 0);
      }
      light(back, 0, -10, 640, 190, blast * 0.54, true);
    } else if (t >= 0.82) {
      const emb = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1120;
        const y = 180 - ((t - 0.82) * 420 + p.v * 320) % 380;
        light(front, x, y, 2.8 + p.w * 5.0, 2.8 + p.w * 5.0, emb * 0.44, i % 2 === 0);
      }
    }
  });
}
