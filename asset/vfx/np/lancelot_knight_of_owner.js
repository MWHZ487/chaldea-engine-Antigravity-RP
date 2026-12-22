import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 兰斯洛特〔狂〕 · 骑士不死于徒手（Knight of Owner）
// 5.8s 五拍编排：漆黑猩红魔雾缠绕6件武器剪影 → 宝具紫黑脉络侵蚀改写 → 全弹锁定微颤 → 暗紫猩红光刃高速齐射轰爆中央 → 黑雾余烬
const defaults = {
  id: 'lancelot_knight_of_owner',
  mainColor: '#A83CFF',
  subColor: '#FF2E5A',
  durationMs: 5800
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
  return playTemplate(container, opts, defaults, drawLancelot);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.51) {
    amp = 3.2 * ramp(0.44, 0.51, t);
  } else if (t >= 0.51 && t < 0.78) {
    amp = 17.5 * (1 - (t - 0.51) / 0.27) ** 1.25;
  } else if (t >= 0.78 && t < 0.88) {
    amp = 3.2 * (1 - ramp(0.78, 0.88, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 282) * 0.6 + Math.cos(t * 432 + 0.4) * 0.4) * amp,
    sy: (Math.cos(t * 316 + 0.8) * 0.6 + Math.sin(t * 474 + 1.5) * 0.4) * amp
  };
}

function drawLancelot(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 9311) ^ 0xB3A5);

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#2B0938', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#100317', 'stop-opacity': 0.97 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#030106', 'stop-opacity': 0.99 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 6 件被侵蚀的武装剪影（铁桩、钢梁、冲锋枪管、重机枪、长戟、重剑）
  const weapons = [
    { x: -455, y: -185, shape: 'M-85 -12 L75 -8 L108 0 L75 8 L-85 12 Z' },
    { x: -485, y: 12, shape: 'M-90 -18 L68 -18 L68 18 L-90 18 M-52 -18 L-52 -32 L18 -32 L18 -18 Z' },
    { x: -420, y: 195, shape: 'M-88 -10 L96 -4 L118 0 L96 4 L-88 10 Z' },
    { x: 455, y: -185, shape: 'M-85 -12 L75 -8 L108 0 L75 8 L-85 12 Z' },
    { x: 485, y: 12, shape: 'M-95 -14 L62 -14 L62 -4 L95 -4 L95 4 L62 4 L62 14 L-95 14 Z' },
    { x: 420, y: 195, shape: 'M-88 -16 L58 -10 L114 0 L58 10 L-88 16 Z' }
  ];

  const weaponNodes = weapons.map((w, i) => {
    const ang = (Math.atan2(-w.y, -w.x) * 180) / Math.PI;
    const g = group(root, `translate(${w.x} ${w.y}) rotate(${ang.toFixed(1)})`);
    const body = path(g, w.shape, { fill: '#0A050D', stroke: main, 'stroke-width': 2.6 });
    // 猩红紫黑侵蚀脉络
    const veins = path(g, 'M-62 -2 L-22 -8 L14 6 L56 -4 L88 0 M-22 -8 L-8 10', {
      stroke: sub, 'stroke-width': 3.2, opacity: 0
    });
    const tipGlint = glint(g, 92, 0, 1, sub);
    tipGlint.setAttribute('opacity', 0);
    return { g, body, veins, tipGlint, w, ang, delay: i * 0.032 };
  });

  // 侵蚀锁链（从各武器向中央目标压缩）
  const chains = weaponNodes.map(({ w }) => path(root,
    `M${w.x} ${w.y} Q${w.x * 0.45} ${w.y * 0.2} 0 0`, {
      stroke: sub, 'stroke-width': 2.4, 'stroke-dasharray': '14 10', opacity: 0
    }
  ));

  // 高速齐射的暗紫猩红光刃
  const salvoBolts = weaponNodes.map(({ w, ang }, i) => {
    const g = group(root);
    const outer = path(g, 'M-150 -10 L75 -5 L118 0 L75 5 L-150 10 Z', { fill: i % 2 === 0 ? main : sub, opacity: 0 });
    const core = path(g, 'M-110 -3.5 L108 0 L-110 3.5 Z', { fill: '#FFFFFF', opacity: 0 });
    return { g, outer, core, w, ang, start: 0.51 + i * 0.026 };
  });

  // 中央轰爆：紫黑裂纹 + 多重激波环
  const boomHalo = halo(root, 320, 320, 0);
  const shockRings = Array.from({ length: 5 }, (_, i) => add(root, 'circle', {
    r: 30, stroke: i % 2 === 0 ? sub : main, 'stroke-width': i === 0 ? 6.5 : 3.2, opacity: 0
  }));
  const blastCracks = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * tau + (rand() - 0.5) * 0.2;
    const len = 160 + rand() * 240;
    const mid = len * 0.52;
    const j = (rand() - 0.5) * 48;
    return path(root, `M0 0 L${(Math.cos(a) * mid - Math.sin(a) * j).toFixed(1)} ${(Math.sin(a) * mid + Math.cos(a) * j).toFixed(1)} L${(Math.cos(a) * len).toFixed(1)} ${(Math.sin(a) * len).toFixed(1)}`, {
      stroke: i % 2 === 0 ? '#FFFFFF' : sub, 'stroke-width': i % 2 === 0 ? 4.2 : 2.8, opacity: 0
    });
  });

  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFD8EE', opacity: 0 });

  // 确定性黑紫金属碎屑（Canvas 2D）
  const debris = Array.from({ length: 64 }, (_, i) => {
    const a = rand() * tau;
    const spd = 220 + rand() * 540;
    return {
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      w: 8 + rand() * 18,
      h: 4 + rand() * 9,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 16,
      red: i % 3 === 0
    };
  });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.14, 0.86, 1.0).toFixed(3));

    // 武器剪影浮现与脉络侵蚀改写
    const weapOp = pulse(t, 0.04, 0.20, 0.72, 0.88);
    const corrupt = ramp(0.18, 0.46, t);
    const trem = t >= 0.42 && t < 0.51 ? Math.sin(t * 380) * 3.8 : 0;
    weaponNodes.forEach(({ g, body, veins, tipGlint, w, ang }, i) => {
      const recoil = t >= 0.51 + i * 0.026 ? 34 * easeOutCubic(clamp((t - 0.51 - i * 0.026) / 0.14)) : 0;
      const rad = (ang * Math.PI) / 180;
      const px = w.x - Math.cos(rad) * recoil + trem * (i % 2 === 0 ? 1 : -1);
      const py = w.y - Math.sin(rad) * recoil;
      put(g, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${lerp(0.75, 1.08, ramp(0.06, 0.34, t)).toFixed(3)})`, weapOp.toFixed(3));
      body.setAttribute('stroke', corrupt > 0.5 ? sub : main);
      veins.setAttribute('opacity', corrupt.toFixed(2));
      put(tipGlint, `translate(92 0) scale(${(pulse(t, 0.38, 0.48, 0.56, 0.64) * 90).toFixed(1)})`, pulse(t, 0.38, 0.48, 0.56, 0.64).toFixed(2));
    });

    // 暗红侵蚀锁链拉向中央
    const chOp = pulse(t, 0.20, 0.34, 0.52, 0.62);
    chains.forEach((ch, i) => {
      ch.setAttribute('opacity', (chOp * 0.72).toFixed(2));
      ch.setAttribute('stroke-dashoffset', (-t * 280 * (i % 2 === 0 ? 1 : -1)).toFixed(1));
    });

    // 高速齐射暗紫猩红光刃轰向中央
    salvoBolts.forEach(({ g, outer, core, w, ang, start }) => {
      const q = (t - start) / 0.12;
      if (q <= 0 || q >= 1) {
        outer.setAttribute('opacity', 0);
        core.setAttribute('opacity', 0);
        return;
      }
      const p = easeInCubic(q);
      const bx = lerp(w.x, 0, p);
      const by = lerp(w.y, 0, p);
      put(g, `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${lerp(0.85, 1.35, p).toFixed(2)})`);
      outer.setAttribute('opacity', '0.95');
      core.setAttribute('opacity', '0.98');
    });

    // 中央连环轰爆
    const boomOp = pulse(t, 0.58, 0.64, 0.78, 0.90);
    boomHalo.setAttribute('opacity', (boomOp * 0.94).toFixed(2));
    if (boomOp > 0.02) {
      light(back, 0, 0, 380 * boomOp, 340 * boomOp, boomOp * 0.52, false);
      light(front, 0, 0, 220 * boomOp, 220 * boomOp, boomOp * 0.84, true);
    }

    shockRings.forEach((el, i) => {
      const q = (t - 0.56 - i * 0.042) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('r', (35 + 580 * easeOutCubic(q)).toFixed(1));
      el.setAttribute('opacity', ((1 - q) * 0.92).toFixed(2));
    });

    blastCracks.forEach((c) => {
      const q = (t - 0.57) / 0.28;
      if (q <= 0 || q >= 1) {
        c.setAttribute('opacity', 0);
        return;
      }
      c.setAttribute('opacity', ((1 - q) * 0.92).toFixed(2));
    });

    flash.setAttribute('opacity', t >= 0.58 && t < 0.616 ? (0.64 * (1 - (t - 0.58) / 0.036)).toFixed(2) : 0);

    // Canvas 2D: 黑紫碎屑喷射
    if (t >= 0.57 && t < 0.90) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      debris.forEach((d) => {
        const q = (t - 0.57) / 0.33;
        if (q <= 0 || q >= 1) return;
        const px = d.vx * easeOutCubic(q);
        const py = d.vy * easeOutCubic(q) + 180 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(d.rot0 + d.spin * q);
        front.globalAlpha = (1 - q) * 0.92;
        front.fillStyle = d.red ? sub : '#1B0726';
        front.strokeStyle = main;
        front.lineWidth = 1.2;
        front.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        front.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
        front.restore();
      });
      front.restore();
    }

    // 粒子：紫黑魔雾涌动 → 猩红爆发 → 焦烟余烬
    const hazeOp = pulse(t, 0.04, 0.20, 0.86, 1.0);
    for (let i = 0; i < Math.floor(pool.length * 0.52); i++) {
      const p = pool[i];
      if (t < 0.56) {
        const ang = p.a + t * 2.2;
        const r = 180 + p.u * 360;
        light(front, Math.cos(ang) * r, Math.sin(ang) * r * 0.62, 5 + p.w * 8, 5 + p.w * 8, hazeOp * 0.35, i % 3 === 0);
      } else if (t < 0.86) {
        const r = 30 + ((t - 0.56) * 1120 + p.u * 380) % 620;
        spark(p.c * r, p.s * r * 0.88, p.c * 38, p.s * 38, 1.2 + p.z * 2.2, boomOp * 0.88, i % 2 === 0);
      } else {
        const x = (p.u - 0.5) * 860;
        const y = 210 - ((t - 0.86) * 440 + p.v * 220) % 420;
        light(front, x, y, 3 + p.w * 6, 3 + p.w * 6, hazeOp * 0.42, i % 3 === 0);
      }
    }
  });
}
