import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 李书文 · 无二打 (No Second Strike)
// 4.8s 五拍极简宗师编排：水墨骤暗留白退尽 → 寸劲息静与朱砂印记 → 极微银点窒息凝缩 → 银白贯穿枪光+朱砂爆气+音爆双圆环 → 墨烬留白
const defaults = {
  id: 'li_shuwen_no_second_strike',
  mainColor: '#F2F6FF',
  subColor: '#FF4838',
  durationMs: 4800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutQuint = (x) => 1 - (1 - clamp(x)) ** 5;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawLiShuwen);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  if (t >= 0.46 && t < 0.55) {
    amp = 1.4 * ramp(0.46, 0.55, t);
  } else if (t >= 0.555 && t < 0.72) {
    amp = 21.0 * (1 - (t - 0.555) / 0.165) ** 1.6;
    biasX = 1.5;
  } else if (t >= 0.72 && t < 0.80) {
    amp = 2.8 * (1 - ramp(0.72, 0.80, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 320) * 0.65 + Math.cos(t * 490 + 0.4) * 0.35) * amp * biasX,
    sy: (Math.cos(t * 280 + 0.9) * 0.55 + Math.sin(t * 440 + 1.6) * 0.45) * amp * 0.65
  };
}

function drawLiShuwen(fx) {
  const { scene, svg, add, main, sub, group, path, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 62) + 93);

  // 极简墨黑背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#181A22', 'stop-opacity': 0.97 });
  add(bgGrad, 'stop', { offset: '62%', 'stop-color': '#090A0E', 'stop-opacity': 0.99 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020203', 'stop-opacity': 1 });

  // 银白贯穿枪光渐变
  const lanceGrad = add(defs, 'linearGradient', { id: `${prefix}-lance`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(lanceGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(lanceGrad, 'stop', { offset: '22%', 'stop-color': main, 'stop-opacity': 0.94 });
  add(lanceGrad, 'stop', { offset: '56%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(lanceGrad, 'stop', { offset: '88%', 'stop-color': sub, 'stop-opacity': 0.92 });
  add(lanceGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  // 朱砂寸劲爆气渐变
  const crimsonGrad = add(defs, 'radialGradient', { id: `${prefix}-crimson` });
  add(crimsonGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(crimsonGrad, 'stop', { offset: '24%', 'stop-color': '#FF8C7A', 'stop-opacity': 0.92 });
  add(crimsonGrad, 'stop', { offset: '58%', 'stop-color': sub, 'stop-opacity': 0.65 });
  add(crimsonGrad, 'stop', { offset: '100%', 'stop-color': '#5E0804', 'stop-opacity': 0 });

  const root = group(scene);

  // Beat 1: 水墨宣纸闪切骤然压暗
  const paperFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8EBF0', opacity: 0 });
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 枯笔水墨上下压边帘幕
  const topInk = path(root, 'M-700 -420 H700 V-220 Q420 -195 160 -218 T-380 -212 Q-560 -204 -700 -224Z', {
    fill: '#020204', opacity: 0
  });
  const botInk = path(root, 'M-700 420 H700 V220 Q420 202 120 220 T-340 214 Q-560 206 -700 228Z', {
    fill: '#020204', opacity: 0
  });

  // 打击轴整体轻微上扬（-6° 寸劲枪线，极富动势）
  const strikeAxis = group(root);

  // Beat 2: 极简蓄气朱砂方印与微颤中线
  const hankoGroup = group(strikeAxis);
  add(hankoGroup, 'rect', { x: -210, y: -38, width: 48, height: 48, stroke: sub, 'stroke-width': 3.0, fill: 'none', opacity: 0.88 });
  add(hankoGroup, 'line', { x1: -198, y1: -22, x2: -174, y2: -22, stroke: sub, 'stroke-width': 2.5 });
  add(hankoGroup, 'line', { x1: -186, y1: -32, x2: -186, y2: 2, stroke: sub, 'stroke-width': 2.5 });
  add(hankoGroup, 'line', { x1: -200, y1: -4, x2: -172, y2: -4, stroke: sub, 'stroke-width': 2.2 });

  const guideLine = add(strikeAxis, 'line', { x1: -680, y1: 0, x2: 680, y2: 0, stroke: main, 'stroke-width': 1.2, opacity: 0 });
  const pinSpark = glint(strikeAxis, -96, 0, 72, '#FFFFFF');
  const pinCrimson = add(strikeAxis, 'circle', { cx: -96, cy: 0, r: 10, fill: sub, opacity: 0 });

  // Beat 4: 银白寸劲极光枪痕 + 朱砂爆气
  const impactX = 48;
  const crimsonHalo = add(strikeAxis, 'circle', { cx: impactX, cy: 0, r: 230, fill: `url(#${prefix}-crimson)`, opacity: 0 });

  const lanceOuter = path(strikeAxis, 'M-760 -3 L190 -24 L760 0 L190 24 L-760 3Z', {
    fill: `url(#${prefix}-lance)`, opacity: 0
  });
  const lanceWhite = path(strikeAxis, 'M-740 -1 L180 -9 L740 0 L180 9 L-740 1Z', {
    fill: '#FFFFFF', opacity: 0
  });

  // 凌厉朱砂寸劲裂线
  const crackGroup = group(strikeAxis);
  const crimsonLines = Array.from({ length: 12 }, (_, i) => {
    const a = ((i / 12) * tau) + (i % 2 === 0 ? 0.12 : -0.1);
    const len = i % 3 === 0 ? 440 : 280;
    return path(crackGroup, `M${impactX} 0 L${(impactX + Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len * 0.78).toFixed(1)}`, {
      stroke: i % 3 === 0 ? '#FFFFFF' : sub,
      'stroke-width': i % 3 === 0 ? 3.2 : 2.0,
      'stroke-linecap': 'round', opacity: 0.9
    });
  });

  // 音爆双圆环（垂直于枪锋推进方向）
  const sonicRings = [0, 1].map((i) =>
    add(strikeAxis, 'ellipse', {
      cx: impactX - i * 42, cy: 0, rx: 12, ry: 20,
      stroke: i === 0 ? '#FFFFFF' : sub,
      'stroke-width': i === 0 ? 5.6 : 4.2, opacity: 0
    })
  );

  // 冲击星芒与白闪
  const impactStar = glint(strikeAxis, impactX, 0, 270, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF4F2', opacity: 0 });
  const scarLine = add(strikeAxis, 'line', { x1: -620, y1: 0, x2: 640, y2: 0, stroke: main, 'stroke-width': 1.4, opacity: 0 });

  // 水墨朱砂飞溅点
  const splatters = Array.from({ length: 38 }, () => ({
    a: (rand() - 0.5) * 1.9,
    spd: 220 + rand() * 580,
    r: 1.8 + rand() * 6.5,
    crimson: rand() > 0.48
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);
    put(strikeAxis, 'rotate(-5.5)');

    // Beat 1: 宣纸一闪骤黑
    const pFlash = t < 0.08 ? 0.65 * (1 - t / 0.08) : 0;
    paperFlash.setAttribute('opacity', pFlash.toFixed(3));
    const env = pulse(t, 0, 0.07, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));
    topInk.setAttribute('opacity', (env * 0.94).toFixed(3));
    botInk.setAttribute('opacity', (env * 0.94).toFixed(3));

    // Beat 2-3: 极简蓄气与窒息凝缩
    const hankoOp = pulse(t, 0.14, 0.24, 0.48, 0.55);
    hankoGroup.setAttribute('opacity', (hankoOp * 0.88).toFixed(3));

    const guideOp = pulse(t, 0.18, 0.30, 0.53, 0.57);
    const guideTrem = t >= 0.44 && t < 0.55 ? Math.sin(t * 360) * 1.6 : 0;
    guideLine.setAttribute('transform', `translate(0 ${guideTrem.toFixed(1)})`);
    guideLine.setAttribute('opacity', (guideOp * 0.58).toFixed(3));

    const pinOp = pulse(t, 0.30, 0.48, 0.545, 0.58);
    const pinSc = lerp(0.18, 1.32, ramp(0.30, 0.54, t));
    put(pinSpark, `translate(${(-96 + guideTrem).toFixed(1)} 0) scale(${(72 * pinSc).toFixed(1)})`, pinOp.toFixed(3));
    pinCrimson.setAttribute('opacity', (pinOp * 0.82).toFixed(3));

    // Beat 4: 银白寸劲一枪贯穿 + 朱砂爆气 + 音爆双圆环
    const strikeOp = pulse(t, 0.55, 0.572, 0.68, 0.84);
    if (strikeOp > 0.01) {
      const stretch = easeOutQuint(clamp((t - 0.55) / 0.042));
      const thin = lerp(1.55, 0.12, ramp(0.58, 0.84, t));
      put(lanceOuter, `scale(${stretch.toFixed(3)} ${thin.toFixed(3)})`, strikeOp.toFixed(3));
      put(lanceWhite, `scale(${stretch.toFixed(3)} ${(thin * 1.1).toFixed(3)})`, strikeOp.toFixed(3));

      const cSc = lerp(0.25, 1.95, easeOutCubic(clamp((t - 0.555) / 0.2)));
      put(crimsonHalo, `translate(${impactX} 0) scale(${cSc.toFixed(3)}) translate(${-impactX} 0)`, (strikeOp * 0.82).toFixed(3));

      crackGroup.setAttribute('opacity', (pulse(t, 0.555, 0.58, 0.66, 0.78)).toFixed(3));
      crimsonLines.forEach((ln, i) => {
        const dash = easeOutCubic(clamp((t - 0.555) / 0.1));
        ln.setAttribute('stroke-dasharray', '460');
        ln.setAttribute('stroke-dashoffset', (460 * (1 - dash)).toFixed(1));
        ln.setAttribute('opacity', i % 3 === 0 ? '0.96' : '0.84');
      });

      light(back, impactX, -6, 360 * strikeOp, 210 * strikeOp, strikeOp * 0.45, true);
      light(front, impactX, -6, 220 * strikeOp, 140 * strikeOp, strikeOp * 0.85, false);
    } else {
      lanceOuter.setAttribute('opacity', 0);
      lanceWhite.setAttribute('opacity', 0);
      crimsonHalo.setAttribute('opacity', 0);
      crackGroup.setAttribute('opacity', 0);
    }

    // 音爆双圆环（垂直于枪锋）
    sonicRings.forEach((el, i) => {
      const q = (t - 0.558 - i * 0.032) / 0.22;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (16 + 76 * ez).toFixed(1));
      el.setAttribute('ry', (24 + 340 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.35 * 0.96).toFixed(3));
    });

    const impOp = pulse(t, 0.555, 0.576, 0.65, 0.76);
    put(impactStar, `translate(${impactX} 0) scale(${(270 * lerp(0.3, 1.55, impOp)).toFixed(1)})`, impOp.toFixed(3));

    flash.setAttribute('opacity', t >= 0.555 && t < 0.585 ? (0.76 * (1 - (t - 0.555) / 0.030)).toFixed(2) : 0);

    // Beat 5: 极简留白枪痕
    const scarOp = pulse(t, 0.76, 0.82, 0.92, 1);
    scarLine.setAttribute('opacity', (scarOp * 0.72).toFixed(2));

    // Canvas 2D: 凌厉水墨/朱砂飞溅点
    if (t >= 0.555 && t < 0.90) {
      const q = clamp((t - 0.555) / 0.34);
      front.save();
      front.globalCompositeOperation = 'source-over';
      splatters.forEach((sp) => {
        const dist = sp.spd * easeOutCubic(q);
        const px = impactX + Math.cos(sp.a) * dist;
        const py = Math.sin(sp.a) * dist * 0.72 - Math.cos(sp.a) * dist * 0.08;
        front.globalAlpha = (1 - q) ** 1.3 * 0.9;
        front.fillStyle = sp.crimson ? sub : main;
        front.beginPath();
        front.ellipse(px, py, sp.r * (1.8 - q * 0.8), sp.r * 0.62, sp.a, 0, tau);
        front.fill();
      });
      front.restore();
    }

    // 极简高反差粒子：极少而锐利
    if (t >= 0.555 && t < 0.84) {
      const blast = pulse(t, 0.555, 0.59, 0.72, 0.84);
      for (let i = 0; i < Math.floor(pool.length * 0.32); i++) {
        const p = pool[i];
        const q = clamp((t - 0.555) / 0.28);
        const r = 24 + easeOutCubic(q) * (160 + p.v * 520);
        const x = impactX + p.c * r * 1.4;
        const y = p.s * r * 0.62;
        spark(x, y, p.c * 42, p.s * 14, 0.9 + p.z * 1.9, blast * 0.84, i % 3 === 0);
      }
    } else if (t >= 0.82) {
      const dust = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.14); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 900;
        const y = (p.v - 0.5) * 320 + (t - 0.82) * 80;
        light(front, x, y, 2.2 + p.w * 3.8, 2.2 + p.w * 3.8, dust * 0.42, i % 4 === 0);
      }
    }
  });
}
