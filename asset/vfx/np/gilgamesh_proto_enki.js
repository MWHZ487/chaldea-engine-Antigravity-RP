import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 吉尔伽美什〔Proto〕 · 终结剑（Enki）
// 6.6s 五拍编排：暴风雨夜空压境 → 黄金双弧刃化巨弓撕裂星河 → 拉弦定格 → 半月形水墙与黄金闪电巨潮吞没全屏 → 潮退星痕
const defaults = {
  id: 'gilgamesh_proto_enki',
  mainColor: '#28A8FF',
  subColor: '#FFE07A',
  durationMs: 6600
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
  return playTemplate(container, opts, defaults, drawEnki);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.53) {
    amp = 2.5 * ramp(0.46, 0.53, t);
  } else if (t >= 0.53 && t < 0.77) {
    amp = 17.5 * (1 - (t - 0.53) / 0.24) ** 1.3;
  } else if (t >= 0.77 && t < 0.88) {
    amp = 3.2 * (1 - ramp(0.77, 0.88, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 218) * 0.62 + Math.cos(t * 366 + 0.4) * 0.38) * amp * 1.15,
    sy: (Math.cos(t * 270 + 0.9) * 0.55 + Math.sin(t * 412 + 1.4) * 0.45) * amp * 0.88
  };
}

function lightningPath(rand, x0, y0, x1, y1, segs = 12, jitter = 38) {
  const pts = [`M${x0.toFixed(1)} ${y0.toFixed(1)}`];
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const x = lerp(x0, x1, f) + (rand() - 0.5) * jitter * (1 - Math.abs(f - 0.5) * 1.2);
    const y = lerp(y0, y1, f) + (rand() - 0.5) * jitter * 0.3;
    pts.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  pts.push(`L${x1.toFixed(1)} ${y1.toFixed(1)}`);
  return pts.join(' ');
}

function drawEnki(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 2207) ^ 0xE91C);

  const deepSea = '#062147';
  const foam = '#B8F0FF';

  // 暴风雨夜空背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '18%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0E376E', 'stop-opacity': 0.93 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#05152F', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#01060F', 'stop-opacity': 0.98 });

  // 天际星河裂隙渐变
  const riftGrad = add(defs, 'linearGradient', { id: `${prefix}-rift`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(riftGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(riftGrad, 'stop', { offset: '22%', 'stop-color': '#0A7CFF', 'stop-opacity': 0.78 });
  add(riftGrad, 'stop', { offset: '50%', 'stop-color': '#E8FAFF', 'stop-opacity': 1 });
  add(riftGrad, 'stop', { offset: '78%', 'stop-color': '#0A7CFF', 'stop-opacity': 0.78 });
  add(riftGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 黄金双弧刃金属渐变
  const goldGrad = add(defs, 'linearGradient', { id: `${prefix}-gold`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(goldGrad, 'stop', { offset: '0%', 'stop-color': '#FFF6C8' });
  add(goldGrad, 'stop', { offset: '45%', 'stop-color': sub });
  add(goldGrad, 'stop', { offset: '100%', 'stop-color': '#B57A00' });

  // 半月形巨潮水墙渐变
  const waveGrad = add(defs, 'linearGradient', { id: `${prefix}-wave`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(waveGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.96 });
  add(waveGrad, 'stop', { offset: '16%', 'stop-color': '#78E2FF', 'stop-opacity': 0.92 });
  add(waveGrad, 'stop', { offset: '48%', 'stop-color': main, 'stop-opacity': 0.88 });
  add(waveGrad, 'stop', { offset: '100%', 'stop-color': deepSea, 'stop-opacity': 0.94 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 天际星河裂隙
  const riftGroup = group(root, 'translate(0 -208)');
  const riftGlow = halo(riftGroup, 580, 92, 0);
  const riftCore = path(riftGroup, 'M-620 0 Q-260 -36 0 -46 Q260 -36 620 0 Q260 36 0 46 Q-260 36 -620 0 Z', {
    fill: `url(#${prefix}-rift)`, opacity: 0
  });
  const delugeStream = path(riftGroup, 'M-150 0 Q-260 280 -540 620 L540 620 Q260 280 150 0 Z', {
    fill: main, opacity: 0
  });

  // 黄金双弧刃化作巨弓（悬于暴风雨夜空）
  const bowGroup = group(root);
  const bowLeft = path(bowGroup, 'M-18 -20 C-120 -64 -260 -42 -365 44 C-290 22 -185 8 -82 32 L-18 14 Z', {
    fill: `url(#${prefix}-gold)`, stroke: '#FFFFFF', 'stroke-width': 1.5
  });
  const bowRight = path(bowGroup, 'M18 -20 C120 -64 260 -42 365 44 C290 22 185 8 82 32 L18 14 Z', {
    fill: `url(#${prefix}-gold)`, stroke: '#FFFFFF', 'stroke-width': 1.5
  });
  // 弓心蓝宝枢机
  add(bowGroup, 'polygon', { points: '0,-34 26,-4 0,28 -26,-4', fill: '#FFFFFF', stroke: sub, 'stroke-width': 3 });
  add(bowGroup, 'polygon', { points: '0,-20 14,-4 0,14 -14,-4', fill: main });
  // 星光弓弦与光矢
  const bowString = path(bowGroup, 'M-355 42 L0 10 L355 42', { stroke: '#C8F4FF', 'stroke-width': 3.2, opacity: 0 });
  const arrowShaft = add(bowGroup, 'line', { x1: 0, y1: -185, x2: 0, y2: 120, stroke: '#FFFFFF', 'stroke-width': 5.2, opacity: 0 });
  const arrowTip = glint(bowGroup, 0, -185, 65, sub);
  arrowTip.setAttribute('opacity', 0);

  // 7 道黄金闪电
  const bolts = Array.from({ length: 7 }, (_, i) => {
    const x0 = -520 + i * 172 + (rand() - 0.5) * 40;
    const x1 = x0 + (rand() - 0.5) * 160;
    const d = lightningPath(rand, x0, -370, x1, 310, 12, 58);
    const el = path(root, d, {
      stroke: i % 2 === 0 ? sub : '#FFFFFF',
      'stroke-width': i % 2 === 0 ? 5.2 : 3.2,
      'stroke-linejoin': 'round',
      opacity: 0
    });
    return { el, delay: i * 0.032, phase: rand() * 5 };
  });

  // 排山倒海的半月形水墙（3 层纵深浪涌）
  const waveGroup = group(root);
  const waveBack = path(waveGroup, 'M-760 400 L-760 -120 Q-380 -310 0 -190 Q380 -80 760 -240 L760 400 Z', {
    fill: deepSea, opacity: 0.78
  });
  const waveMid = path(waveGroup, 'M-760 400 L-760 -60 Q-420 -250 -60 -95 Q280 40 760 -165 L760 400 Z', {
    fill: `url(#${prefix}-wave)`, opacity: 0.92
  });
  const waveCrest = path(waveGroup, 'M-760 -60 Q-420 -250 -60 -95 Q280 40 760 -165', {
    stroke: '#FFFFFF', 'stroke-width': 11, 'stroke-linecap': 'round', fill: 'none', opacity: 0.95
  });
  const waveFront = path(waveGroup, 'M-760 420 L-760 65 Q-300 -180 120 -20 Q460 110 760 -60 L760 420 Z', {
    fill: `url(#${prefix}-wave)`, opacity: 0.85
  });
  const waveFoamLine = path(waveGroup, 'M-760 65 Q-300 -180 120 -20 Q460 110 760 -60', {
    stroke: foam, 'stroke-width': 7, 'stroke-linecap': 'round', fill: 'none', opacity: 0.9
  });

  // 爆裂海浪闪光与潮退星线
  const horizonLine = add(root, 'line', { x1: -660, y1: 165, x2: 660, y2: 165, stroke: '#9BE8FF', 'stroke-width': 2.2, opacity: 0 });
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E8FAFF', opacity: 0 });

  // 确定性暴风雨雨丝与浪花飞沫
  const raindrops = Array.from({ length: 85 }, () => ({
    x: (rand() - 0.5) * 1400,
    y: rand() * 820,
    len: 28 + rand() * 44,
    speed: 1.8 + rand() * 1.6,
    gold: rand() < 0.14
  }));

  const sprays = Array.from({ length: 70 }, () => ({
    x: -700 + rand() * 1400,
    y: -80 + (rand() - 0.5) * 280,
    r: 6 + rand() * 24,
    speed: 0.6 + rand() * 1.1,
    phase: rand()
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.12, 0.86, 1.0).toFixed(3));

    // Beat 1–2: 天际星河裂隙撕开
    const riftOp = pulse(t, 0.18, 0.34, 0.78, 0.94);
    const riftScaleX = easeOutCubic(ramp(0.18, 0.42, t));
    const riftScaleY = lerp(0.18, 1.45, ramp(0.45, 0.60, t));
    put(riftCore, `scale(${riftScaleX.toFixed(3)} ${riftScaleY.toFixed(3)})`, riftOp.toFixed(3));
    riftGlow.setAttribute('opacity', (riftOp * 0.82).toFixed(2));
    delugeStream.setAttribute('opacity', (pulse(t, 0.52, 0.58, 0.76, 0.88) * 0.62).toFixed(3));

    // Beat 2–3: 黄金巨弓成型与拉弦蓄势
    const bowOp = pulse(t, 0.14, 0.28, 0.58, 0.74);
    const bowY = lerp(-150, -108, easeOutCubic(ramp(0.14, 0.34, t)));
    const drawAmt = ramp(0.28, 0.48, t);
    const releaseQ = clamp((t - 0.525) / 0.04);
    const bowTrem = t >= 0.46 && t < 0.525 ? Math.sin(t * 340) * 2.2 : 0;
    const bowScale = lerp(0.76, 1.05, ramp(0.14, 0.42, t)) * (1 + releaseQ * 0.12);
    put(bowGroup, `translate(${bowTrem.toFixed(1)} ${bowY.toFixed(1)}) scale(${bowScale.toFixed(3)})`, bowOp.toFixed(3));
    put(bowLeft, `rotate(${(-14 * (1 - ramp(0.14, 0.32, t))).toFixed(1)})`);
    put(bowRight, `rotate(${(14 * (1 - ramp(0.14, 0.32, t))).toFixed(1)})`);

    const stringPull = lerp(12, 118, drawAmt) * (1 - releaseQ);
    bowString.setAttribute('d', `M-355 42 L0 ${stringPull.toFixed(1)} L355 42`);
    bowString.setAttribute('opacity', (bowOp * ramp(0.24, 0.36, t)).toFixed(2));

    const arrowOp = pulse(t, 0.28, 0.38, 0.535, 0.58);
    const arrowY = lerp(0, -340, easeInCubic(releaseQ));
    arrowShaft.setAttribute('opacity', arrowOp.toFixed(2));
    arrowShaft.setAttribute('y1', (stringPull - 230 + arrowY).toFixed(1));
    arrowShaft.setAttribute('y2', (stringPull + 12 + arrowY).toFixed(1));
    put(arrowTip, `translate(0 ${(stringPull - 230 + arrowY).toFixed(1)}) scale(${((0.6 + drawAmt * 1.1) * 65).toFixed(1)})`, arrowOp.toFixed(2));

    // Beat 4: 黄金闪电轰鸣
    bolts.forEach(({ el, delay, phase }) => {
      const active = t >= 0.06 && t < 0.26 ? Math.sin((t * 48 + phase)) > 0.72 : (t >= 0.525 + delay && t < 0.78 + delay);
      if (!active) {
        el.setAttribute('opacity', 0);
        return;
      }
      const flicker = 0.55 + 0.45 * Math.sin(t * 140 + phase * 3);
      const scale = t < 0.28 ? 0.38 : pulse(t, 0.525 + delay, 0.545 + delay, 0.68 + delay, 0.80 + delay);
      el.setAttribute('opacity', (scale * flicker).toFixed(3));
    });

    // Beat 4: 半月形巨潮水墙吞没全屏
    const waveQ = clamp((t - 0.535) / 0.29);
    const waveOp = pulse(t, 0.53, 0.57, 0.76, 0.90);
    if (waveOp > 0.01) {
      const sweepX = lerp(-420, 420, waveQ);
      const surgeY = lerp(420, -90, easeOutCubic(ramp(0.535, 0.66, t))) + lerp(0, 290, easeInCubic(ramp(0.73, 0.90, t)));
      put(waveGroup, `translate(${(sweepX * 0.28).toFixed(1)} ${surgeY.toFixed(1)})`, waveOp.toFixed(3));
      put(waveBack, `translate(${(Math.sin(t * 12) * 32).toFixed(1)} -18)`);
      put(waveMid, `translate(${(-Math.cos(t * 15) * 44).toFixed(1)} 0)`);
      put(waveCrest, `translate(${(-Math.cos(t * 15) * 44).toFixed(1)} 0)`);
      put(waveFront, `translate(${(Math.sin(t * 19) * 58).toFixed(1)} 28)`);
      put(waveFoamLine, `translate(${(Math.sin(t * 19) * 58).toFixed(1)} 28)`);
      light(back, 0, -140, 560 * waveOp, 240, waveOp * 0.52, false);
      light(front, 0, 80, 520 * waveOp, 220 * waveOp, waveOp * 0.44, true);
    } else {
      waveGroup.setAttribute('opacity', 0);
    }

    flash.setAttribute('opacity', t >= 0.528 && t < 0.562 ? (0.72 * (1 - (t - 0.528) / 0.034)).toFixed(2) : 0);

    // Beat 5: 潮退星痕地平线
    horizonLine.setAttribute('opacity', (pulse(t, 0.80, 0.85, 0.94, 1.0) * 0.72).toFixed(2));

    // Canvas 2D: 斜向暴雨与巨潮水花
    front.save();
    front.globalCompositeOperation = 'source-over';
    const rainAlpha = pulse(t, 0.02, 0.14, 0.76, 0.88) * 0.55;
    if (rainAlpha > 0.02) {
      raindrops.forEach((r) => {
        const y = ((r.y + t * 2400 * r.speed) % 860) - 430;
        const x = ((r.x - t * 650 * r.speed + 2000) % 1480) - 740;
        front.strokeStyle = r.gold ? sub : '#9FE6FF';
        front.lineWidth = r.gold ? 2.0 : 1.3;
        front.globalAlpha = rainAlpha * (r.gold ? 0.78 : 0.46);
        front.beginPath();
        front.moveTo(x, y);
        front.lineTo(x + r.len * 0.28, y - r.len);
        front.stroke();
      });
    }
    if (waveOp > 0.04) {
      sprays.forEach((sp) => {
        const q = (t * sp.speed * 3.2 + sp.phase) % 1;
        const px = sp.x + q * 160;
        const py = sp.y + Math.sin(q * tau) * 65 + 40;
        front.globalAlpha = waveOp * (1 - q) * 0.42;
        front.fillStyle = sp.r > 20 ? '#FFFFFF' : '#9BE8FF';
        front.beginPath();
        front.arc(px, py, sp.r * (0.4 + q * 0.8), 0, tau);
        front.fill();
      });
    }
    front.restore();

    // 星河粒子洪流
    if (t >= 0.22 && t < 0.53) {
      const pull = ramp(0.22, 0.48, t);
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.0 + p.u) % 1);
        const x = (p.u - 0.5) * 900 * f;
        const y = -180 + p.s * 240 * f;
        spark(x, y, -x * 0.08, -14, 1.0 + p.z * 1.9, pull * (1 - f) * 0.78, i % 4 === 0);
      }
    } else if (t >= 0.53 && t < 0.86) {
      const surge = pulse(t, 0.53, 0.58, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const x = ((p.u + t * 2.2) % 1) * 1440 - 720;
        const y = (p.v - 0.5) * 640 + Math.sin(x * 0.008 + t * 8) * 60;
        spark(x, y, -54 - p.w * 48, 12 + (p.z - 0.5) * 26, 1.2 + p.z * 2.3, surge * 0.84, i % 5 === 0);
      }
    } else if (t >= 0.84) {
      const mist = pulse(t, 0.84, 0.89, 0.94, 1.0);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 960;
        const y = 165 - ((t - 0.84) * 320 + p.v * 200) % 260;
        light(front, x, y, 3.2 + p.w * 6.0, 3.2 + p.w * 6.0, mist * 0.45, i % 4 === 0);
      }
    }
  });
}
