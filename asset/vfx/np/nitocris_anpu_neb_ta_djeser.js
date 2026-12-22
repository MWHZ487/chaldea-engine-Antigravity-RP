import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 066 · 尼托克丽丝 · 冥镜宝典（Anpu Neb Ta Djeser）
// Visual direction: 镜内反光向外翻出幽蓝波纹
const defaults = {
  id: 'nitocris_anpu_neb_ta_djeser',
  mainColor: '#3BC9FF',
  subColor: '#9A6BFF',
  durationMs: 5600
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAnpuMirror);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.54) {
    amp = 1.6 * ramp(0.46, 0.54, t);
  } else if (t >= 0.54 && t < 0.72) {
    amp = 9.0 * (1 - (t - 0.54) / 0.18) ** 1.4;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 230) * amp * 0.65,
    sy: Math.cos(t * 205 + 0.7) * amp * 0.72
  };
}

function drawAnpuMirror(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '80%' });
  for (const [o, c, a] of [
    [0, '#132145', 0.42],
    [0.54, '#0B0B24', 0.72],
    [1, '#02040D', 0.92]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const glassGrad = add(defs, 'radialGradient', { id: `${prefix}-glass`, cx: '50%', cy: '45%', r: '62%' });
  for (const [o, c, a] of [
    [0, '#4EE0FF', 0.58],
    [0.42, '#1A4E8C', 0.85],
    [0.78, '#201042', 0.96],
    [1, '#05081A', 0.98]
  ]) add(glassGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const frameGrad = add(defs, 'linearGradient', { id: `${prefix}-frame`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c] of [
    [0, '#FFE49E'],
    [0.42, '#C89230'],
    [0.78, '#5E3D10'],
    [1, '#2D1C06']
  ]) add(frameGrad, 'stop', { offset: o, 'stop-color': c });

  const mirrorClip = add(defs, 'clipPath', { id: `${prefix}-clip` });
  add(mirrorClip, 'ellipse', { cx: 0, cy: 0, rx: 108, ry: 158 });

  const rand = randomSource((opts.seed ?? 6601) + 66);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 4: Ghostly blue-violet liquid ripples erupting OUT of the mirror surface
  const rippleGroup = group(root, 'translate(0 -14)');
  const ripples = [0, 1, 2, 3, 4, 5].map((i) => {
    const rg = group(rippleGroup);
    const outer = add(rg, 'ellipse', { rx: 90, ry: 132, stroke: i % 2 === 0 ? main : sub, 'stroke-width': 3.5, opacity: 0 });
    const inner = add(rg, 'ellipse', { rx: 78, ry: 118, stroke: '#FFFFFF', 'stroke-width': 1.3, 'stroke-dasharray': '22 12', opacity: 0 });
    return { rg, outer, inner, i };
  });

  // Subtle horizontal underworld water reflection plane waves
  const wavePaths = [0, 1, 2, 3].map((i) =>
    path(root, '', { stroke: i % 2 === 0 ? main : sub, 'stroke-width': 2.2 - i * 0.3, opacity: 0 })
  );

  // Beat 1: Faint Anubis jackal-ear silhouettes framing mirror background
  const ears = group(root, 'translate(0 -14)');
  path(ears, 'M-150 -105 L-198 -245 L-108 -175Z', { fill: '#0C142B', stroke: main, 'stroke-width': 1.6, opacity: 0.72 });
  path(ears, 'M150 -105 L198 -245 L108 -175Z', { fill: '#0C142B', stroke: main, 'stroke-width': 1.6, opacity: 0.72 });

  // Beat 2: Ornate Egyptian underworld mirror
  const mirror = group(root, 'translate(0 -14)');
  const mirrorGlow = halo(mirror, 230, 270, 0.45);
  // Decorative antique-gold mirror bezel & lotus base
  path(mirror, 'M-58 176 L-34 228 H34 L58 176 Q0 198 -58 176Z', {
    fill: `url(#${prefix}-frame)`,
    stroke: '#FFE49E',
    'stroke-width': 1.8
  });
  add(mirror, 'ellipse', { rx: 128, ry: 178, fill: `url(#${prefix}-frame)`, stroke: '#FFEAB0', 'stroke-width': 2.4 });
  add(mirror, 'ellipse', { rx: 118, ry: 168, fill: '#121836', stroke: main, 'stroke-width': 2 });
  // Uraeus solar crest crown atop mirror
  add(mirror, 'circle', { cx: 0, cy: -188, r: 18, fill: main, stroke: '#FFE49E', 'stroke-width': 2.4 });
  add(mirror, 'circle', { cx: 0, cy: -188, r: 8, fill: '#FFFFFF' });
  path(mirror, 'M-46 -180 Q-22 -208 0 -196 Q22 -208 46 -180', { stroke: '#FFE49E', 'stroke-width': 3, 'stroke-linecap': 'round' });

  // Clipped interior reflective glass pane
  const pane = group(mirror);
  pane.setAttribute('clip-path', `url(#${prefix}-clip)`);
  add(pane, 'ellipse', { cx: 0, cy: 0, rx: 108, ry: 158, fill: `url(#${prefix}-glass)` });
  // Swirling internal mirror reflection rings
  const innerSwirl = [0, 1, 2].map((i) =>
    add(pane, 'ellipse', { cx: 0, cy: 0, rx: 32 + i * 32, ry: 48 + i * 44, stroke: i % 2 === 0 ? main : sub, 'stroke-width': 2, 'stroke-dasharray': '16 10', opacity: 0.72 })
  );
  // Twin glowing cyan Anubis eyes inside mirror reflection
  const eyes = group(pane, 'translate(0 -48)');
  path(eyes, 'M-54 0 Q-32 -14 -14 2 Q-32 10 -54 0Z', { fill: '#D8F8FF', stroke: '#FFFFFF', 'stroke-width': 1.2 });
  path(eyes, 'M54 0 Q32 -14 14 2 Q32 10 54 0Z', { fill: '#D8F8FF', stroke: '#FFFFFF', 'stroke-width': 1.2 });
  // Diagonal glass reflection sheen
  const sheen = path(pane, 'M-90 -130 L45 140 L92 140 L-44 -130Z', { fill: '#FFFFFF', opacity: 0.16 });
  const centerGlint = glint(mirror, 0, 0, 72, '#FFFFFF');

  const wisps = Array.from({ length: 24 }, () => ({
    ang: rand() * Math.PI * 2,
    spd: 110 + rand() * 290,
    sz: 3 + rand() * 5,
    violet: rand() > 0.45
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // Beat 1-2: Mirror rises smoothly from shadow
    const rise = easeOutCubic(ramp(0.08, 0.34, t));
    const mirOp = pulse(t, 0.08, 0.22, 0.84, 0.98);
    const tremor = t >= 0.45 && t < 0.54 ? Math.sin(t * 260) * 2.2 : 0;
    put(mirror, `translate(${tremor.toFixed(1)} ${lerp(56, -14, rise).toFixed(1)}) scale(${lerp(0.84, 1, rise).toFixed(3)})`, mirOp);
    put(ears, `translate(0 ${lerp(40, -14, rise).toFixed(1)}) scale(${lerp(0.76, 1.06, rise).toFixed(3)})`, pulse(t, 0.06, 0.24, 0.78, 0.94) * 0.85);
    mirrorGlow.setAttribute('opacity', (0.35 + 0.5 * pulse(t, 0.46, 0.58, 0.76, 0.90)).toFixed(3));

    // Beat 3: Internal swirls accelerate & twin jackal eyes awaken inside mirror
    innerSwirl.forEach((s, i) => {
      const sc = 0.88 + 0.12 * Math.sin(t * 9 + i * 2);
      put(s, `rotate(${(t * (i % 2 === 0 ? 52 : -44)).toFixed(1)}) scale(${sc.toFixed(3)})`, 0.45 + 0.45 * pulse(t, 0.24, 0.40, 0.78, 0.92));
    });
    eyes.setAttribute('opacity', pulse(t, 0.34, 0.46, 0.72, 0.88).toFixed(3));
    put(sheen, `translate(${lerp(-95, 110, ramp(0.42, 0.55, t)).toFixed(1)} 0)`);
    put(centerGlint, `scale(${lerp(0.15, 1.4, pulse(t, 0.48, 0.54, 0.62, 0.74)).toFixed(3)})`, pulse(t, 0.48, 0.54, 0.64, 0.80));

    // Beat 4: Mirror reflection flips & erupts outward as concentric ghostly blue-violet ripples
    ripples.forEach(({ outer, inner, i }) => {
      const start = 0.53 + i * 0.044;
      const u = ramp(start, start + 0.28, t);
      if (u <= 0 || u >= 1) {
        outer.setAttribute('opacity', '0');
        inner.setAttribute('opacity', '0');
        return;
      }
      const a = Math.sin(u * Math.PI);
      const rx = lerp(104, 680, easeOutCubic(u));
      const ry = lerp(146, 410, easeOutCubic(u));
      outer.setAttribute('rx', rx.toFixed(1));
      outer.setAttribute('ry', ry.toFixed(1));
      outer.setAttribute('opacity', (a * 0.9).toFixed(3));
      outer.setAttribute('stroke-width', lerp(5.5, 1.4, u).toFixed(2));
      inner.setAttribute('rx', (rx * 0.92).toFixed(1));
      inner.setAttribute('ry', (ry * 0.92).toFixed(1));
      inner.setAttribute('opacity', (a * 0.72).toFixed(3));
    });

    // Undulating liquid reflection waves across the full width
    const wEnv = pulse(t, 0.54, 0.60, 0.78, 0.92);
    wavePaths.forEach((wp, i) => {
      if (wEnv < 0.02) {
        wp.setAttribute('opacity', '0');
        return;
      }
      const baseY = 120 + i * 44;
      let d = '';
      for (let x = -660; x <= 660; x += 60) {
        const y = baseY + Math.sin(x * 0.015 + t * 14 + i * 1.4) * (12 + wEnv * 14);
        d += `${x === -660 ? 'M' : 'L'}${x} ${y.toFixed(1)}`;
      }
      wp.setAttribute('d', d);
      wp.setAttribute('opacity', (wEnv * (0.72 - i * 0.14)).toFixed(3));
    });

    // Spectral soul-wisps bursting out of mirror plane
    const burst = t - 0.53;
    if (burst >= 0 && burst < 0.42) {
      const bA = 1 - burst / 0.42;
      for (const w of wisps) {
        const dist = easeOutCubic(burst / 0.42) * w.spd;
        const x = Math.cos(w.ang) * dist * 1.35;
        const y = -14 + Math.sin(w.ang) * dist * 0.85;
        light(front, x, y, w.sz * 3.8 * bA, w.sz * 3.8 * bA, bA * 0.72, !w.violet);
        spark(x, y, Math.cos(w.ang) * 14, Math.sin(w.ang) * 10, w.sz * 0.5 * bA, bA * 0.85, !w.violet);
      }
    }

    // Serene ascending ghostly cyan-violet motes
    if (env > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.3); i++) {
        const p = pool[i];
        const x = (p.v - 0.5) * 1140;
        const y = 310 - ((t * 105 + p.u * 620) % 620);
        light(back, x, y, 4 + p.w * 7, 7 + p.w * 10, env * 0.32, i % 3 === 0);
      }
    }
  });

  return pass;
}
