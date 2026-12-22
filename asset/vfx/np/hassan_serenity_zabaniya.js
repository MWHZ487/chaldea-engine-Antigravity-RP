import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 静谧哈桑 · 妄想毒身（Zabaniya · Delusional Poison）
// 5.6s 五拍编排：紫翠毒雾涟漪散开 → 蝴蝶群翩跹与暗紫毒液花瓣绽放 → 魅惑定格 → 霓虹紫光心痕与毒液溶解爆发 → 余蝶化烟
const defaults = {
  id: 'hassan_serenity_zabaniya',
  mainColor: '#B84CFF',
  subColor: '#54FFB8',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawSerenity);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.52) {
    amp = 1.6 * ramp(0.46, 0.52, t);
  } else if (t >= 0.52 && t < 0.72) {
    amp = 9.5 * (1 - (t - 0.52) / 0.20) ** 1.3;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 1.8 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 210) * 0.6 + Math.cos(t * 315 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 245 + 0.9) * 0.6 + Math.sin(t * 355 + 1.2) * 0.4) * amp
  };
}

function petalPath(len, wid) {
  return `M0 0 C${-wid} ${-len * 0.35} ${-wid * 0.75} ${-len * 0.88} 0 ${-len} C${wid * 0.75} ${-len * 0.88} ${wid} ${-len * 0.35} 0 0Z`;
}

function heartPath(scale = 1, steps = 56) {
  const parts = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * tau;
    const x = 16 * Math.sin(a) ** 3 * scale;
    const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * scale;
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ') + 'Z';
}

function drawSerenity(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 5033) ^ 0x5E7E);

  const deepViolet = '#23063B';

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#320C54', 'stop-opacity': 0.93 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#110421', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#04010A', 'stop-opacity': 0.98 });

  const petalGrad = add(defs, 'linearGradient', { id: `${prefix}-petal`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(petalGrad, 'stop', { offset: '0%', 'stop-color': deepViolet, 'stop-opacity': 0.92 });
  add(petalGrad, 'stop', { offset: '48%', 'stop-color': main, 'stop-opacity': 0.84 });
  add(petalGrad, 'stop', { offset: '86%', 'stop-color': sub, 'stop-opacity': 0.72 });
  add(petalGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.9 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 涟漪般的暗紫毒液扩散圈
  const ripples = Array.from({ length: 6 }, (_, i) => add(root, 'circle', {
    r: 20, stroke: i % 2 === 0 ? main : sub,
    'stroke-width': i % 2 === 0 ? 3.2 : 2.0,
    'stroke-dasharray': i % 3 === 0 ? '26 14' : 'none', opacity: 0
  }));

  // 绽放溶解的暗紫毒液花瓣（外 8 瓣 + 内 6 瓣）
  const flowerOuter = group(root);
  const outerPetals = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 360;
    const p = path(flowerOuter, petalPath(235, 68), {
      fill: `url(#${prefix}-petal)`, stroke: main, 'stroke-width': 1.8, opacity: 0
    });
    return { p, a };
  });

  const flowerInner = group(root);
  const innerPetals = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * 360 + 30;
    const p = path(flowerInner, petalPath(158, 52), {
      fill: main, 'fill-opacity': 0.35, stroke: sub, 'stroke-width': 2.0, opacity: 0
    });
    return { p, a };
  });

  // 中心魅惑而致命的霓虹紫光心痕
  const heartGroup = group(root);
  const centerHalo = halo(heartGroup, 240, 240, 0);
  const heartGlow = path(heartGroup, heartPath(9.4), {
    stroke: main, 'stroke-width': 9, fill: main, 'fill-opacity': 0.16, opacity: 0
  });
  const heartRim = path(heartGroup, heartPath(8.1), {
    stroke: sub, 'stroke-width': 3.4, fill: 'none', opacity: 0
  });
  const heartCore = path(heartGroup, heartPath(5.4), {
    stroke: '#FFFFFF', 'stroke-width': 2.2, fill: 'none', opacity: 0
  });
  const centerGlint = glint(heartGroup, 0, -6, 1, '#FFFFFF');
  centerGlint.setAttribute('opacity', 0);

  // 毒雾闪白
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#E4B8FF', opacity: 0 });

  // 确定性紫翠毒蝶群（Canvas 2D）
  const butterflies = Array.from({ length: 42 }, (_, i) => {
    const ang = rand() * tau;
    const dist = 60 + rand() * 440;
    return {
      ang,
      dist,
      orbitSpd: (i % 2 === 0 ? 1 : -1) * (0.6 + rand() * 1.1),
      flapSpd: 14 + rand() * 14,
      size: 10 + rand() * 16,
      delay: rand() * 0.16,
      emerald: i % 3 === 0,
      phase: rand() * tau,
      driftY: -80 - rand() * 180
    };
  });

  // 溶解毒液滴
  const drops = Array.from({ length: 48 }, (_, i) => ({
    a: rand() * tau,
    spd: 140 + rand() * 340,
    r: 3 + rand() * 8,
    emerald: i % 2 === 0,
    delay: rand() * 0.08
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));

    // 毒液涟漪圈
    ripples.forEach((el, i) => {
      const cycle = ((t * 1.9 + i * 0.17) % 1);
      const env = pulse(t, 0.04, 0.18, 0.80, 0.96);
      if (env < 0.01) {
        el.setAttribute('opacity', 0);
        return;
      }
      const r = 36 + easeOutCubic(cycle) * 520;
      el.setAttribute('r', r.toFixed(1));
      el.setAttribute('opacity', (env * (1 - cycle) * 0.68).toFixed(3));
    });

    // 外/内双层毒花绽放与溶解
    const bloom = easeOutCubic(ramp(0.14, 0.46, t));
    const dissolve = ramp(0.54, 0.78, t);
    const flowerOp = pulse(t, 0.12, 0.30, 0.66, 0.84);
    put(flowerOuter, `rotate(${(t * 28).toFixed(1)}) scale(${(lerp(0.28, 1.12, bloom) * (1 + dissolve * 0.42)).toFixed(3)})`, flowerOp.toFixed(3));
    outerPetals.forEach(({ p, a }, i) => {
      const spread = easeOutCubic(ramp(0.14 + i * 0.015, 0.44, t));
      const slide = dissolve * 85;
      put(p, `rotate(${a}) translate(0 ${(-slide).toFixed(1)}) scale(${lerp(0.2, 1.0, spread).toFixed(3)})`, ((1 - dissolve * 0.75) * 0.86).toFixed(3));
    });
    put(flowerInner, `rotate(${(-t * 42).toFixed(1)}) scale(${(lerp(0.22, 1.06, bloom) * (1 + dissolve * 0.35)).toFixed(3)})`, flowerOp.toFixed(3));
    innerPetals.forEach(({ p, a }) => {
      put(p, `rotate(${a}) translate(0 ${(-dissolve * 56).toFixed(1)})`, ((1 - dissolve * 0.7) * 0.85).toFixed(3));
    });

    // 霓虹紫光心痕脉动与爆闪
    const heartOp = pulse(t, 0.34, 0.48, 0.82, 0.96);
    const heartBeat = 1 + 0.09 * Math.sin(t * 36) + 0.22 * pulse(t, 0.52, 0.56, 0.62, 0.70);
    const hScale = lerp(0.45, 1.18, easeOutCubic(ramp(0.34, 0.56, t))) * heartBeat;
    centerHalo.setAttribute('opacity', (pulse(t, 0.24, 0.52, 0.76, 0.92) * 0.86).toFixed(2));
    put(heartGlow, `scale(${hScale.toFixed(3)})`, (heartOp * 0.92).toFixed(3));
    put(heartRim, `scale(${(hScale * 0.96).toFixed(3)})`, (heartOp * 0.9).toFixed(3));
    put(heartCore, `scale(${(hScale * 0.9).toFixed(3)})`, (pulse(t, 0.44, 0.53, 0.70, 0.86) * 0.9).toFixed(3));
    put(centerGlint, `scale(${(lerp(0.2, 1.9, pulse(t, 0.50, 0.54, 0.62, 0.72)) * 125).toFixed(1)})`, pulse(t, 0.50, 0.54, 0.62, 0.74).toFixed(2));

    if (t >= 0.48 && t < 0.84) {
      const glowAmt = pulse(t, 0.48, 0.55, 0.70, 0.84);
      light(back, 0, 0, 320 * glowAmt, 290 * glowAmt, glowAmt * 0.45, false);
      light(front, 0, 0, 180 * glowAmt, 180 * glowAmt, glowAmt * 0.65, true);
    }

    flash.setAttribute('opacity', t >= 0.52 && t < 0.552 ? (0.48 * (1 - (t - 0.52) / 0.032)).toFixed(2) : 0);

    // Canvas 2D: 紫翠毒蝶群翩跹散开
    front.save();
    front.globalCompositeOperation = 'lighter';
    butterflies.forEach((bf) => {
      const localT = clamp((t - bf.delay) / 0.86);
      if (localT <= 0 || localT >= 1) return;
      const op = pulse(localT, 0.0, 0.14, 0.72, 1.0) * 0.86;
      const spread = lerp(0.12, 1.28, easeOutCubic(ramp(0.05, 0.65, localT))) + ramp(0.55, 1.0, localT) * 0.4;
      const ang = bf.ang + bf.orbitSpd * localT * 1.45;
      const px = Math.cos(ang) * bf.dist * spread;
      const py = Math.sin(ang) * bf.dist * spread * 0.64 + bf.driftY * ramp(0.60, 1.0, localT);
      const wing = 0.25 + 0.75 * Math.abs(Math.sin(t * bf.flapSpd + bf.phase));
      front.save();
      front.translate(px, py);
      front.rotate(ang + Math.PI / 2);
      front.globalAlpha = op;
      front.fillStyle = bf.emerald ? sub : main;
      // 左翼
      front.beginPath();
      front.ellipse(-bf.size * 0.55 * wing, -bf.size * 0.18, bf.size * 0.68 * wing, bf.size * 0.36, -0.35, 0, tau);
      front.ellipse(-bf.size * 0.36 * wing, bf.size * 0.32, bf.size * 0.44 * wing, bf.size * 0.26, 0.35, 0, tau);
      // 右翼
      front.ellipse(bf.size * 0.55 * wing, -bf.size * 0.18, bf.size * 0.68 * wing, bf.size * 0.36, 0.35, 0, tau);
      front.ellipse(bf.size * 0.36 * wing, bf.size * 0.32, bf.size * 0.44 * wing, bf.size * 0.26, -0.35, 0, tau);
      front.fill();
      front.restore();
    });

    // 毒液溶解飞沫
    if (t >= 0.52 && t < 0.86) {
      drops.forEach((d) => {
        const q = (t - 0.52 - d.delay) / 0.30;
        if (q <= 0 || q >= 1) return;
        const r = 30 + easeOutCubic(q) * d.spd;
        front.globalAlpha = (1 - q) * 0.84;
        front.fillStyle = d.emerald ? sub : main;
        front.beginPath();
        front.arc(Math.cos(d.a) * r, Math.sin(d.a) * r, d.r * (1 - q * 0.5), 0, tau);
        front.fill();
      });
    }
    front.restore();

    // 漂浮紫翠毒雾光尘
    const dustOp = pulse(t, 0.08, 0.22, 0.86, 1.0);
    for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
      const p = pool[i];
      const ang = p.a + t * (i % 2 === 0 ? 1.2 : -0.9);
      const r = 40 + (0.2 + p.u * 0.8) * (160 + ramp(0.45, 0.85, t) * 340);
      const x = Math.cos(ang) * r * 1.15;
      const y = Math.sin(ang) * r * 0.72 - ramp(0.70, 1.0, t) * 140 * p.w;
      if (t >= 0.52 && t < 0.80 && i % 3 === 0) {
        spark(x, y, Math.cos(ang) * 18, Math.sin(ang) * 18, 1.0 + p.z * 1.8, dustOp * 0.72, i % 2 === 0);
      } else {
        light(front, x, y, 2.8 + p.w * 5.2, 2.8 + p.w * 5.2, dustOp * 0.36, i % 3 === 0);
      }
    }
  });
}
