import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 063 · 崔斯坦 · 痛哭幻奏（Failnaught）
// Visual direction: 数根弦无箭振动，远处依次出现切口
const defaults = {
  id: 'tristan_failnaught',
  mainColor: '#FF385A',
  subColor: '#D9E8FF',
  durationMs: 4800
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
  return playTemplate(container, opts, defaults, drawFailnaught);
}

function getShake(t) {
  let amp = 0;
  const hitTimes = [0.53, 0.57, 0.61, 0.65, 0.70, 0.74];
  for (const ht of hitTimes) {
    if (t >= ht && t < ht + 0.055) {
      const local = 1 - (t - ht) / 0.055;
      amp = Math.max(amp, 7.2 * local * local);
    }
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 310) * amp * 0.75,
    sy: Math.cos(t * 270 + 0.9) * amp * 0.65
  };
}

function drawFailnaught(fx) {
  const { scene, svg, add, group, path, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '28%', cy: '50%', r: '80%' });
  for (const [o, c, a] of [
    [0, '#2B1022', 0.42],
    [0.52, '#110C1E', 0.68],
    [1, '#04050E', 0.9]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const bowGrad = add(defs, 'linearGradient', { id: `${prefix}-bow`, x1: 0, y1: 0, x2: 1, y2: 1 });
  for (const [o, c] of [
    [0, '#F0F6FF'],
    [0.4, '#8A1F38'],
    [0.75, '#2A1020'],
    [1, '#D8E6FF']
  ]) add(bowGrad, 'stop', { offset: o, 'stop-color': c });

  const rand = randomSource((opts.seed ?? 6301) + 63);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Curved harp-bow frame Failnaught on left side
  const bow = group(root, 'translate(-405 0)');
  // Graceful recurve harp limb
  path(bow, 'M-48 -245 C48 -212 96 -110 82 0 C96 110 48 212 -48 245 L-62 232 C22 192 58 98 46 0 C58 -98 22 -192 -62 -232Z', {
    fill: `url(#${prefix}-bow)`,
    stroke: sub,
    'stroke-width': 2
  });
  // Lacquered crimson inner filigree spine
  path(bow, 'M-42 -224 C32 -184 64 -92 52 0 C64 92 32 184 -42 224', {
    stroke: main,
    'stroke-width': 3.2,
    'stroke-linecap': 'round'
  });
  // Ornate ivory scroll tips
  add(bow, 'circle', { cx: -54, cy: -238, r: 9, fill: sub, stroke: main, 'stroke-width': 2 });
  add(bow, 'circle', { cx: -54, cy: 238, r: 9, fill: sub, stroke: main, 'stroke-width': 2 });

  // 5 arrowless harp-bowstrings anchored between upper and lower bow tips
  const stringCount = 5;
  const stringBaseX = [-48, -32, -16, 0, 16];
  const strings = stringBaseX.map((ox, i) => {
    const core = path(bow, `M${ox} ${-234 + i * 16} V${234 - i * 16}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : sub,
      'stroke-width': i === 2 ? 2.6 : 1.7,
      opacity: 0.92
    });
    const echo = path(bow, `M${ox} ${-234 + i * 16} V${234 - i * 16}`, {
      stroke: main,
      'stroke-width': 4.2,
      opacity: 0
    });
    return { ox, ySpan: 234 - i * 16, core, echo };
  });

  // Subtle floating musical stave lines across the right-hand space
  const stave = group(root);
  for (let i = -2; i <= 2; i++) {
    path(stave, `M-330 ${i * 34} H620`, { stroke: sub, 'stroke-width': 0.8, 'stroke-dasharray': '18 14', opacity: 0.24 });
  }

  // Beat 4: 6 delayed distant crescent laceration cuts across right-hand empty space (NO flying arrow!)
  const cutsSpec = [
    { x: -10, y: -64, rot: -24, len: 185, t0: 0.53 },
    { x: 132, y: 72, rot: 18, len: 210, t0: 0.57 },
    { x: 245, y: -115, rot: -38, len: 195, t0: 0.61 },
    { x: 340, y: 12, rot: 6, len: 260, t0: 0.65 },
    { x: 445, y: -56, rot: 32, len: 225, t0: 0.70 },
    { x: 525, y: 84, rot: -16, len: 215, t0: 0.74 }
  ];
  const cuts = cutsSpec.map((spec) => {
    const cg = group(root, `translate(${spec.x} ${spec.y}) rotate(${spec.rot})`);
    const hw = spec.len * 0.5;
    const glowSlash = path(cg, `M${-hw} 0 Q0 -16 ${hw} 0 Q0 16 ${-hw} 0Z`, {
      fill: main,
      opacity: 0.85
    });
    const coreSlash = path(cg, `M${-hw * 0.92} 0 Q0 -6 ${hw * 0.92} 0 Q0 6 ${-hw * 0.92} 0Z`, {
      fill: '#FFFFFF',
      opacity: 0.98
    });
    const star = glint(cg, 0, 0, 44, '#FFFFFF');
    const ringEl = add(cg, 'ellipse', { rx: 14, ry: 38, stroke: sub, 'stroke-width': 1.8, opacity: 0 });
    return { ...spec, cg, glowSlash, coreSlash, star, ringEl };
  });

  const tearDrops = Array.from({ length: 34 }, () => ({
    x: -360 + rand() * 940,
    y: -260 + rand() * 520,
    spd: 28 + rand() * 68,
    warm: rand() > 0.45,
    sz: 1.5 + rand() * 2.5
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    // Beat 1-2: Harp bow enters & arrowless strings appear taut
    const enter = easeOutCubic(ramp(0.06, 0.26, t));
    const bowOp = pulse(t, 0.06, 0.18, 0.84, 0.98);
    put(bow, `translate(${lerp(-510, -405, enter).toFixed(1)} 0)`, bowOp);
    put(stave, 'translate(0 0)', pulse(t, 0.14, 0.28, 0.78, 0.92) * 0.8);

    // Beat 3: Unseen draw bends strings gently; Beat 4: arrowless damped harmonic vibration
    const draw = pulse(t, 0.28, 0.47, 0.49, 0.51);
    const vibEnv = t >= 0.50 ? Math.exp(-(t - 0.50) * 6.4) * pulse(t, 0.50, 0.51, 0.84, 0.96) : 0;

    strings.forEach(({ ox, ySpan, core, echo }, i) => {
      const pullX = -draw * (46 - i * 4);
      const vibAmp = vibEnv * (34 - i * 3.5);
      const freq = 148 + i * 26;
      const dx = pullX + Math.sin((t - 0.50) * freq + i * 0.9) * vibAmp;
      const d = `M${ox} ${-ySpan} Q${(ox + dx).toFixed(1)} 0 ${ox} ${ySpan}`;
      core.setAttribute('d', d);
      core.setAttribute('stroke-width', (1.7 + vibEnv * 1.4).toFixed(2));
      echo.setAttribute('d', `M${ox} ${-ySpan} Q${(ox - dx * 0.75).toFixed(1)} 0 ${ox} ${ySpan}`);
      echo.setAttribute('opacity', (vibEnv * 0.72).toFixed(3));
      const strAlpha = ramp(0.16 + i * 0.025, 0.26 + i * 0.025, t);
      core.setAttribute('opacity', (strAlpha * 0.94).toFixed(3));
    });

    // Subtle crimson pluck glint on Beat 3->4 transition
    const pluck = pulse(t, 0.48, 0.505, 0.52, 0.58);
    if (pluck > 0.02) {
      light(front, -420, 0, 120 * pluck, 190 * pluck, pluck * 0.72, false);
    }

    // Beat 4: Sequential distant lacerations appear one after another (no projectile!)
    cuts.forEach(({ cg, glowSlash, coreSlash, star, ringEl, x, y, rot, len, t0 }) => {
      const age = t - t0;
      if (age < 0) {
        cg.setAttribute('opacity', '0');
        return;
      }
      const open = easeOutCubic(clamp(age / 0.045));
      const fade = 1 - ramp(0.12, 0.30, age);
      const scaleY = lerp(0.15, 1.35, open) * (1 - ramp(0.06, 0.28, age) * 0.85);
      put(cg, `translate(${x} ${y}) rotate(${rot}) scale(${lerp(0.35, 1.08, open).toFixed(3)} ${Math.max(0.08, scaleY).toFixed(3)})`, fade);
      glowSlash.setAttribute('opacity', (fade * 0.9).toFixed(3));
      coreSlash.setAttribute('opacity', fade.toFixed(3));
      put(star, `scale(${lerp(0.1, 1.25, pulse(age, 0, 0.025, 0.05, 0.14)).toFixed(3)})`, pulse(age, 0, 0.02, 0.06, 0.16));

      const rU = clamp(age / 0.18);
      ringEl.setAttribute('rx', lerp(10, 62, easeOutCubic(rU)).toFixed(1));
      ringEl.setAttribute('ry', lerp(20, 96, easeOutCubic(rU)).toFixed(1));
      ringEl.setAttribute('opacity', (Math.sin(rU * Math.PI) * 0.58).toFixed(3));

      // Localized crimson rose-spark spray on each cut
      if (age < 0.22) {
        const sA = 1 - age / 0.22;
        const rad = (rot * Math.PI) / 180;
        const cx = Math.cos(rad), cy = Math.sin(rad);
        for (let k = -2; k <= 2; k++) {
          const dist = k * (len * 0.16) + age * k * 90;
          spark(x + cx * dist, y + cy * dist, cx * 24, cy * 24, 1.6 + sA * 1.8, sA * 0.9, k === 0);
        }
        light(front, x, y, 130 * sA, 70 * sA, sA * 0.62, false);
      }
    });

    // Subtle expanding soundwave arcs emanating rightward from plucked strings
    const wU = pulse(t, 0.50, 0.54, 0.72, 0.84);
    if (wU > 0.02) {
      front.save();
      front.strokeStyle = sub;
      front.lineWidth = 1.6;
      for (let i = 0; i < 4; i++) {
        const phase = ((t - 0.50) * 3.8 + i * 0.25) % 1;
        front.globalAlpha = wU * (1 - phase) * 0.36;
        front.beginPath();
        front.arc(-390, 0, 70 + phase * 820, -0.45, 0.45);
        front.stroke();
      }
      front.restore();
    }

    // Melancholic falling pale-blue / rose tear motes across entire timeline
    if (env > 0.02) {
      for (const d of tearDrops) {
        const yy = ((d.y + t * d.spd * 2.2 + 320) % 640) - 320;
        light(back, d.x, yy, d.sz * 2.2, d.sz * 3.8, env * 0.32, !d.warm);
      }
      for (let i = 0; i < Math.floor(pool.length * 0.18); i++) {
        const p = pool[i];
        const x = (p.v - 0.5) * 1160;
        const y = ((p.u * 640 + t * 54) % 640) - 320;
        light(back, x, y, 3 + p.w * 4, 4 + p.w * 6, env * 0.26, i % 3 === 0);
      }
    }
  });

  return pass;
}
