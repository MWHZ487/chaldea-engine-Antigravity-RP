import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 070 · 山之翁 · 死告天使（Azrael）
// Visual direction: 单道沉重竖切截断所有漂尘
const defaults = {
  id: 'first_hassan_azrael',
  mainColor: '#38C8FF',
  subColor: '#0E1C36',
  durationMs: 6200
};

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
  return playTemplate(container, opts, defaults, drawAzrael);
}

function getShake(t) {
  let amp = 0;
  if (t >= 0.59 && t < 0.74) {
    const p = (t - 0.59) / 0.15;
    amp = 19.0 * (1 - p) ** 1.55;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 270) * amp * 0.85,
    sy: Math.cos(t * 240 + 0.4) * amp * 0.55
  };
}

function drawAzrael(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '44%', r: '84%' });
  for (const [o, c, a] of [
    [0, sub, 0.58],
    [0.52, '#060B18', 0.84],
    [1, '#010205', 0.96]
  ]) add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const bladeGrad = add(defs, 'linearGradient', { id: `${prefix}-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c] of [
    [0, '#0D131D'],
    [0.24, '#36465E'],
    [0.5, '#7898B8'],
    [0.76, '#2A384D'],
    [1, '#080C14']
  ]) add(bladeGrad, 'stop', { offset: o, 'stop-color': c });

  const riftGrad = add(defs, 'linearGradient', { id: `${prefix}-rift`, x1: 0, y1: 0, x2: 1, y2: 0 });
  for (const [o, c, a] of [
    [0, main, 0],
    [0.24, main, 0.92],
    [0.36, '#040914', 1],
    [0.5, '#010206', 1],
    [0.64, '#040914', 1],
    [0.76, main, 0.92],
    [1, main, 0]
  ]) add(riftGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });

  const rand = randomSource((opts.seed ?? 7001) + 70);
  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -420, width: 1480, height: 840, fill: `url(#${prefix}-bg)` });

  // Beat 1: Subtle Evening Bell tolling shock rings overhead
  const bellRings = [0, 1].map(() =>
    add(root, 'circle', { cx: 0, cy: -165, r: 40, stroke: main, 'stroke-width': 2.2, opacity: 0 })
  );

  // Beat 2: Towering skull-winged greatsword Azrael poised strictly vertically overhead
  const sword = group(root);
  // Subtle eerie cyan glow behind guard
  const guardGlow = halo(sword, 145, 110, 0.36);
  guardGlow.setAttribute('cy', '-95');
  // Massive heavy iron blade with chipped notches
  path(sword, 'M-28 -86 L-34 -32 L-29 48 L-33 118 L-24 218 L0 288 L24 218 L33 130 L28 60 L34 -18 L28 -86Z', {
    fill: `url(#${prefix}-blade)`,
    stroke: '#A4C8E8',
    'stroke-width': 1.8
  });
  // Deep darkened blood-fuller center spine
  path(sword, 'M-7 -76 L-5 248 L0 278 L5 248 L7 -76Z', { fill: '#060A12', stroke: main, 'stroke-width': 1 });
  // Chipped edge highlights
  path(sword, 'M-31 12 L-24 22 L-30 34 M31 84 L23 94 L30 106', { stroke: main, 'stroke-width': 1.6, opacity: 0.72 });
  // Heavy iron wing/skull crossguard
  path(sword, 'M-104 -116 Q-58 -84 0 -92 Q58 -84 104 -116 L86 -78 Q44 -60 0 -76 Q-44 -60 -86 -78Z', {
    fill: '#182233',
    stroke: main,
    'stroke-width': 2
  });
  // Twin cold cyan eye-slits peering from the shadowed skull-guard
  path(sword, 'M-18 -96 L-6 -90 L-16 -86Z', { fill: '#FFFFFF' });
  path(sword, 'M18 -96 L6 -90 L16 -86Z', { fill: '#FFFFFF' });
  // Darkened heavy grip & pommel
  path(sword, 'M-9 -188 H9 L12 -96 H-12Z', { fill: '#0D1422', stroke: '#6280A0', 'stroke-width': 1.5 });
  add(sword, 'circle', { cx: 0, cy: -202, r: 15, fill: '#182233', stroke: main, 'stroke-width': 2 });
  // Thin razor vertical gleam along spine during Beat 3 stillness
  const spineGleam = path(sword, 'M0 -84 V288', { stroke: '#FFFFFF', 'stroke-width': 2.6, opacity: 0 });

  // Beat 4: Single monumental black-core / cyan-edge vertical spatial cleave
  const cleaveGroup = group(root);
  const cleaveRift = add(cleaveGroup, 'rect', { x: -46, y: -420, width: 92, height: 840, fill: `url(#${prefix}-rift)`, opacity: 0 });
  const cleaveLeftEdge = path(cleaveGroup, 'M-16 -420 V420', { stroke: main, 'stroke-width': 4, opacity: 0 });
  const cleaveRightEdge = path(cleaveGroup, 'M16 -420 V420', { stroke: main, 'stroke-width': 4, opacity: 0 });
  const cleaveCore = path(cleaveGroup, 'M0 -420 V420', { stroke: '#FFFFFF', 'stroke-width': 6, opacity: 0 });
  const topGlint = glint(cleaveGroup, 0, -200, 68, '#FFFFFF');
  // Subtle horizontal pressure shear-marks torn off the vertical cleave
  const shearLines = [-210, -90, 45, 165, 250].map((sy, i) =>
    path(cleaveGroup, `M${i % 2 === 0 ? -180 : -95} ${sy} H${i % 2 === 0 ? 110 : 210}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : main,
      'stroke-width': 1.8,
      opacity: 0
    })
  );

  // Beat 5: Solemn icy-cyan vertical suture line
  const suture = path(root, 'M0 -400 V400', { stroke: main, 'stroke-width': 1.8, opacity: 0 });

  // Precomputed drifting dust field (LITERALLY bifurcated and severed by the vertical cleave!)
  const dust = Array.from({ length: 180 }, () => ({
    x0: (rand() - 0.5) * 1240,
    y0: (rand() - 0.5) * 660,
    vx: 26 + rand() * 38,
    vy: -6 + rand() * 14,
    sz: 1.5 + rand() * 3.8,
    warm: rand() > 0.72,
    alpha: 0.35 + rand() * 0.55
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = getShake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    // Background deepens to suffocating near-black during Beat 3 Evening Bell stillness
    const env = pulse(t, 0, 0.14, 0.87, 1);
    const hush = pulse(t, 0.46, 0.54, 0.58, 0.62);
    bg.setAttribute('opacity', Math.min(1, env + hush * 0.25).toFixed(3));

    // Two solemn tolling bell rings overhead (Beat 1)
    [0.06, 0.20].forEach((bt, i) => {
      const u = ramp(bt, bt + 0.22, t);
      const a = Math.sin(clamp(u) * Math.PI) * 0.52;
      bellRings[i].setAttribute('r', lerp(28, 340, easeOutCubic(u)).toFixed(1));
      bellRings[i].setAttribute('opacity', a.toFixed(3));
    });

    // Beat 2-3: Azrael materializes vertically overhead; Beat 4: single brutal drop!
    const rise = easeOutCubic(ramp(0.20, 0.46, t));
    const drop = easeInCubic(ramp(0.57, 0.615, t));
    const tremor = t >= 0.48 && t < 0.58 ? Math.sin(t * 280) * 1.4 : 0;
    const swordY = lerp(-240, -108, rise) + drop * 215;
    const swordOp = pulse(t, 0.20, 0.32, 0.66, 0.78);
    put(sword, `translate(${tremor.toFixed(1)} ${swordY.toFixed(1)}) scale(${lerp(0.88, 1.06, rise).toFixed(3)})`, swordOp);
    spineGleam.setAttribute('opacity', pulse(t, 0.46, 0.54, 0.58, 0.64).toFixed(3));
    guardGlow.setAttribute('opacity', (0.28 + 0.42 * pulse(t, 0.46, 0.56, 0.60, 0.68)).toFixed(3));

    // Beat 4: ONE devastating vertical cleave severing the entire frame
    const cStart = 0.588;
    const cDrop = easeOutCubic(ramp(cStart, cStart + 0.032, t));
    const cFade = 1 - ramp(0.74, 0.90, t);
    const cOp = t >= cStart ? cFade : 0;
    const cWidth = lerp(1.5, 0.22, ramp(0.62, 0.84, t));
    put(cleaveGroup, `scale(${Math.max(0.14, cWidth).toFixed(3)} ${cDrop.toFixed(3)})`, cOp);
    cleaveRift.setAttribute('opacity', (cOp * 0.95).toFixed(3));
    cleaveLeftEdge.setAttribute('opacity', cOp.toFixed(3));
    cleaveRightEdge.setAttribute('opacity', cOp.toFixed(3));
    cleaveCore.setAttribute('opacity', (cOp * (1 - ramp(0.66, 0.82, t))).toFixed(3));
    put(topGlint, `translate(0 -200) scale(${lerp(0.1, 1.6, pulse(t, cStart, cStart + 0.02, 0.66, 0.74)).toFixed(3)})`, pulse(t, cStart, cStart + 0.02, 0.66, 0.78));

    shearLines.forEach((sl, i) => {
      const a = pulse(t, cStart + 0.015 + i * 0.008, cStart + 0.035, 0.68, 0.78);
      sl.setAttribute('opacity', (a * 0.78).toFixed(3));
    });

    // Beat 5: Solemn vertical hairline suture
    suture.setAttribute('opacity', (pulse(t, 0.66, 0.74, 0.86, 0.99) * 0.85).toFixed(3));

    // Canvas 2D: Drifting dust that FREEZES during Beat 3 and is LITERALLY SEVERED down x=0 on Beat 4!
    // Compute effective pre-cut drift time (freezes at t=0.48)
    const driftT = Math.min(t, 0.48) * 1.15;
    const cutAge = Math.max(0, t - cStart);
    const dustEnv = pulse(t, 0, 0.14, 0.86, 1);

    if (dustEnv > 0.01) {
      for (const d of dust) {
        // Pre-cut position across entire screen
        let x = ((d.x0 + driftT * d.vx * 2.1 + 640) % 1280) - 640;
        let y = ((d.y0 + driftT * d.vy * 2.1 + 360) % 720) - 360;

        if (cutAge > 0) {
          // Severed down x=0! Particles physically part away from the void scar & sink downward
          const side = x < 0 ? -1 : 1;
          const part = easeOutCubic(clamp(cutAge / 0.18)) * 68;
          x += side * (part + cutAge * 26);
          y += cutAge * (88 + d.sz * 22);
          // Fade out rapidly near the severed scar to leave a stark dead-clean vertical void gap
          const distGap = Math.abs(x);
          const scarFade = distGap < 34 ? distGap / 34 : 1;
          const postAlpha = dustEnv * d.alpha * scarFade * (1 - ramp(0.76, 0.98, t));
          if (postAlpha > 0.02) {
            light(front, x, y, d.sz * 2.1, d.sz * 2.1, postAlpha * 0.7, d.warm);
          }
        } else {
          // Quiet drifting dust; dims slightly during hush freeze
          const a = dustEnv * d.alpha * (1 - hush * 0.35);
          light(back, x, y, d.sz * 2.2, d.sz * 2.2, a * 0.65, d.warm);
        }
      }
    }

    // Brutal vertical cyan flash & shearing sparks immediately on impact
    if (cutAge >= 0 && cutAge < 0.24) {
      const fA = 1 - cutAge / 0.24;
      light(front, 0, 0, 88 * fA + 20, 460, fA * 0.85, false);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const side = i % 2 === 0 ? -1 : 1;
        const dist = easeOutCubic(cutAge / 0.24) * (40 + p.v * 220);
        const y = (p.u - 0.5) * 640 + cutAge * 40;
        spark(side * dist, y, side * -18, 4, 1.2 + p.w * 2, fA * 0.88, p.z > 0.65);
      }
    }
  });

  return pass;
}
