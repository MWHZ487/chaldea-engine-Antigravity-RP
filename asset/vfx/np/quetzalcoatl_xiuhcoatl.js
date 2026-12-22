import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 078 · 魁札尔·科亚特尔 · 炎，亦焚尽神明（Xiuhcoatl）
// 视觉方向：弧线越过顶点后垂直加速
const defaults = {
  id: 'quetzalcoatl_xiuhcoatl',
  mainColor: '#FF4218',
  subColor: '#FFF096',
  durationMs: 5400,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawXiuhcoatl);
}

const APEX_X = 72;
const APEX_Y = -255;
const GROUND_Y = 262;

const arcStart = 0.14;
const apexT = 0.39;
const dropStart = 0.45;
const impactT = 0.62;

// 升空弧线（左下 → 高空顶点）
function ascentPoint(u) {
  const m = 1 - u;
  return {
    x: m * m * (-470) + 2 * m * u * (-240) + u * u * APEX_X,
    y: m * m * 290 + 2 * m * u * (-230) + u * u * APEX_Y,
  };
}

// 垂直加速俯冲（从顶点笔直加速坠落，q^2.6 呈现极强重力加速度感）
function dropY(q) {
  return lerp(APEX_Y, GROUND_Y, clamp(q) ** 2.6);
}

function shake(t) {
  let amp = 0;
  if (t >= apexT && t < dropStart) amp = 2.4 * ramp(apexT, dropStart, t);
  if (t >= dropStart && t < impactT) amp = Math.max(amp, 4.2 * ramp(dropStart, impactT, t));
  if (t >= impactT && t < impactT + 0.28) amp = Math.max(amp, 17.5 * (1 - (t - impactT) / 0.28) ** 1.4);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 292) * 0.56 + Math.cos(t * 438 + 1.0) * 0.44) * amp,
    sy: (Math.cos(t * 260 + 0.5) * 0.64 + Math.sin(t * 372 + 2.2) * 0.36) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#180507', 'stop-opacity': 0.94 });
  add(bg, 'stop', { offset: 0.6, 'stop-color': '#320b08', 'stop-opacity': 0.86 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#140404', 'stop-opacity': 0.96 });

  const flare = add(defs, 'radialGradient', { id: `${prefix}-flare`, cx: 0.5, cy: 0.5, r: 0.5 });
  add(flare, 'stop', { offset: 0, 'stop-color': '#FFFFFF' });
  add(flare, 'stop', { offset: 0.3, 'stop-color': sub });
  add(flare, 'stop', { offset: 0.68, 'stop-color': main });
  add(flare, 'stop', { offset: 1, 'stop-color': main, 'stop-opacity': 0 });

  return {
    bg: `url(#${prefix}-bg)`,
    flare: `url(#${prefix}-flare)`,
  };
}

function drawXiuhcoatl(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `quetzalcoatl_xiuhcoatl-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(78078);

  const world = group(scene);
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 轨迹预留细线（余韵阶段留存升弧 + 笔直落线）
  const arcTrace = path(world, `M-470 290 Q-240 -230 ${APEX_X} ${APEX_Y}`, {
    stroke: sub, 'stroke-width': 2.2, 'stroke-dasharray': '12 8', opacity: 0,
  });
  const dropTrace = path(world, `M${APEX_X} ${APEX_Y} V${GROUND_Y}`, {
    stroke: '#FFFFFF', 'stroke-width': 3.0, opacity: 0,
  });

  // 顶点羽蛇日轮法阵（悬停转向锚点）
  const apexRing = group(world, `translate(${APEX_X} ${APEX_Y})`);
  add(apexRing, 'circle', { r: 64, stroke: sub, 'stroke-width': 2.4, 'stroke-dasharray': '14 8' });
  add(apexRing, 'circle', { r: 42, stroke: main, 'stroke-width': 2.0 });
  const apexStar = glint(apexRing, 0, 0, 48, '#FFFFFF');
  apexRing.setAttribute('opacity', 0);

  // 彗星火蛇头部剪影（随轨迹旋转，垂直坠落时拉长为炎枪！）
  const cometHead = group(world);
  add(cometHead, 'ellipse', { rx: 38, ry: 22, fill: paints.flare });
  path(cometHead, 'M-44 0 L18 -14 L38 0 L18 14 Z', { fill: '#FFFFFF', stroke: sub, 'stroke-width': 1.5 });
  path(cometHead, 'M-24 -22 Q-8 -6 10 -2 M-24 22 Q-8 6 10 2', {
    stroke: main, 'stroke-width': 3.2, 'stroke-linecap': 'round',
  });
  cometHead.setAttribute('opacity', 0);

  // 地面撞击炎柱与双翼纹章
  const pillar = path(world,
    `M${APEX_X - 28} ${GROUND_Y} L${APEX_X - 110} -320 L${APEX_X + 110} -320 L${APEX_X + 28} ${GROUND_Y} Z`,
    { fill: paints.flare, opacity: 0 }
  );

  // 飞散火舌碎片
  const shards = Array.from({ length: 20 }, () => ({
    vx: (rand() - 0.5) * 440,
    vy: -(220 + rand() * 340),
    s: 8 + rand() * 16,
    rot: rand() * 360,
    spin: (rand() - 0.5) * 460,
    el: path(world, 'M0 -1 L0.45 0.6 L0 1 L-0.45 0.6 Z', { fill: rand() > 0.4 ? sub : main, opacity: 0 }),
  }));

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFF4C8', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.12, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.96);

    // 顶点日轮悬停张力
    const arOp = pulse(t, apexT - 0.06, apexT + 0.01, dropStart + 0.10, dropStart + 0.28);
    const arSc = lerp(0.55, 1.32, easeOutCubic(ramp(apexT - 0.06, dropStart, t)));
    put(apexRing, `translate(${APEX_X} ${APEX_Y}) scale(${arSc.toFixed(3)}) rotate(${(t * 140).toFixed(1)})`, arOp);
    put(apexStar, `scale(${lerp(0.5, 1.4, pulse(t, apexT - 0.02, apexT + 0.02, dropStart, dropStart + 0.06))})`, arOp);

    // 彗星火头运动
    if (t >= arcStart && t <= apexT) {
      const u = easeOutCubic((t - arcStart) / (apexT - arcStart));
      const p = ascentPoint(u);
      const pn = ascentPoint(Math.min(1, u + 0.02));
      const ang = (Math.atan2(pn.y - p.y, pn.x - p.x) * 180) / Math.PI;
      put(cometHead, `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${lerp(0.7, 1.15, u).toFixed(2)})`, 1);
    } else if (t > apexT && t < dropStart) {
      // 越过顶点瞬间悬停转向！
      const u = (t - apexT) / (dropStart - apexT);
      const ang = lerp(-24, 90, easeOutCubic(u));
      put(cometHead, `translate(${APEX_X} ${APEX_Y}) rotate(${ang.toFixed(1)}) scale(${(1.15 + Math.sin(u * Math.PI) * 0.22).toFixed(2)})`, 1);
    } else if (t >= dropStart && t <= impactT) {
      const q = (t - dropStart) / (impactT - dropStart);
      const y = dropY(q);
      const stretch = lerp(1.15, 2.35, q * q);
      put(cometHead, `translate(${APEX_X} ${y.toFixed(1)}) rotate(90) scale(${stretch.toFixed(2)} ${lerp(1.1, 0.78, q).toFixed(2)})`, 1);
    } else {
      cometHead.setAttribute('opacity', 0);
    }

    // 升空与垂直轨迹余痕
    arcTrace.setAttribute('opacity', pulse(t, arcStart + 0.05, apexT, 0.78, 0.96) * 0.55);
    dropTrace.setAttribute('opacity', pulse(t, dropStart + 0.04, impactT, 0.80, 0.98) * 0.75);

    // 撞击炎柱
    const pOp = pulse(t, impactT - 0.01, impactT + 0.03, impactT + 0.14, impactT + 0.32);
    pillar.setAttribute('opacity', pOp * 0.82);

    // 火碎片爆裂
    shards.forEach((s) => {
      const q = (t - impactT) / 0.42;
      if (q <= 0 || q >= 1) { s.el.setAttribute('opacity', 0); return; }
      const rx = APEX_X + s.vx * easeOutCubic(q);
      const ry = GROUND_Y + s.vy * q + 440 * q * q;
      put(s.el, `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) rotate(${(s.rot + s.spin * q).toFixed(1)}) scale(${s.s})`, (1 - q) ** 1.15);
    });

    const fp = pulse(t, impactT, impactT + 0.014, impactT + 0.03, impactT + 0.075);
    flash.setAttribute('opacity', fp * 0.44);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.14, 0.86, 1.0);

    // 升空弧线炽焰拖尾
    const arcOp = pulse(t, arcStart, arcStart + 0.06, 0.62, 0.84);
    if (arcOp > 0.01) {
      const headU = easeOutCubic(clamp((t - arcStart) / (apexT - arcStart)));
      front.save();
      front.lineCap = 'round';
      front.beginPath();
      for (let i = 0; i <= 26; i++) {
        const p = ascentPoint(lerp(0, headU, i / 26));
        if (i === 0) front.moveTo(p.x, p.y); else front.lineTo(p.x, p.y);
      }
      front.strokeStyle = main;
      front.lineWidth = 34 * arcOp;
      front.globalAlpha = 0.56 * arcOp;
      front.stroke();

      front.strokeStyle = sub;
      front.lineWidth = 14 * arcOp;
      front.globalAlpha = 0.85 * arcOp;
      front.stroke();

      front.strokeStyle = '#FFFFFF';
      front.lineWidth = 5 * arcOp;
      front.globalAlpha = 0.96 * arcOp;
      front.stroke();
      front.restore();
    }

    // 垂直加速俯冲火焰长枪 + 马赫音爆环！
    const dOp = pulse(t, dropStart, dropStart + 0.02, impactT + 0.10, impactT + 0.28);
    if (dOp > 0.01) {
      const q = clamp((t - dropStart) / (impactT - dropStart));
      const curY = dropY(q);
      const topY = lerp(APEX_Y, curY - 260, ramp(0.45, 0.95, q) * 0.18);
      front.save();
      front.lineCap = 'round';
      front.strokeStyle = main;
      front.lineWidth = (28 + 38 * q) * dOp;
      front.globalAlpha = 0.65 * dOp;
      front.beginPath(); front.moveTo(APEX_X, topY); front.lineTo(APEX_X, curY); front.stroke();

      front.strokeStyle = sub;
      front.lineWidth = (14 + 16 * q) * dOp;
      front.globalAlpha = 0.9 * dOp;
      front.beginPath(); front.moveTo(APEX_X, topY); front.lineTo(APEX_X, curY); front.stroke();

      front.strokeStyle = '#FFFFFF';
      front.lineWidth = (6 + 8 * q) * dOp;
      front.globalAlpha = 0.98 * dOp;
      front.beginPath(); front.moveTo(APEX_X, topY); front.lineTo(APEX_X, curY); front.stroke();
      front.restore();

      // 3 重垂直加速突破音爆环
      for (let r = 0; r < 3; r++) {
        const ringY = APEX_Y + 95 + r * 145;
        if (curY >= ringY) {
          const age = clamp((curY - ringY) / 220);
          arc(front, APEX_X, ringY, 26 + age * 110, 8 + age * 22, 0, tau, sub, 3.2 * (1 - age), (1 - age) * dOp);
        }
      }
    }

    // 地面撞击火柱爆裂
    const iAge = (t - impactT) / 0.32;
    if (iAge > 0 && iAge < 1) {
      const k = easeOutCubic(iAge);
      const fade = (1 - iAge) ** 1.3;
      light(front, APEX_X, GROUND_Y - 30, 170 + k * 290, 130 + k * 190, fade * 0.96, true);
      light(back, APEX_X, GROUND_Y - 90, 260 + k * 360, 220 + k * 240, fade * 0.68, false);
      arc(front, APEX_X, GROUND_Y, 60 + k * 560, 16 + k * 88, 0, tau, '#FFFFFF', 4.8 * fade, fade);
      arc(front, APEX_X, GROUND_Y - 18, 40 + k * 420, 12 + k * 60, 0, tau, main, 3.4 * fade, fade * 0.9);
    }

    // 速度线与火星余烬
    const count = Math.min(pool.length, 240);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      if (t >= dropStart && t < impactT + 0.08) {
        const x = APEX_X + (p.u - 0.5) * 280;
        const y = lerp(-340, 340, (p.v + t * 5.2) % 1);
        spark(x, y, 0, -52 - p.w * 48, 1.0 + p.z * 1.9, env * 0.85, i % 2 === 0);
      } else if (t >= impactT) {
        const q = (t - impactT) / 0.42;
        if (q < 1) {
          const r = easeOutCubic(q) * (90 + p.w * 420);
          spark(APEX_X + p.c * r, GROUND_Y - Math.abs(p.s) * r * 0.85, -p.c * 14, p.s * 16, 1.1 + p.z * 2.1, (1 - q) * 0.9, i % 2 === 0);
        }
      } else {
        const x = (p.u - 0.5) * 1160;
        const y = 320 - ((t * 1.1 + p.w) % 1) * 640;
        spark(x, y, 0, 16 + p.z * 16, 0.9 + p.z * 1.3, env * 0.5, i % 3 === 0);
      }
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
