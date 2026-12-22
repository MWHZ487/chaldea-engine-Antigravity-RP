import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 芬巴巴 · 杉林守护者（Cedar Forest Guardian）
// 5.8s 五拍编排：巨木暗影与熔岩升起 → 裂地根须与咆哮巨面 → 深吸凝滞 → 七重翠绿咆哮声浪与碎石余烬 → 杉林余韵
// 1. 0.00–0.21 杉林熔光升起：两侧参天雪松巨木剪影浮现，地底升起熔岩橙光裂隙
// 2. 0.21–0.46 根须聚威与咆哮巨面：粗壮分枝根须从地裂窜起，芬巴巴角面巨影显形并张口蓄能
// 3. 0.46–0.53 深息凝滞：漫天余烬与木屑向咆哮口核吸入，低频剧颤积蓄雷霆之怒
// 4. 0.53–0.81 七重翠绿咆哮：7 道锯齿翠绿谐振声浪层层炸裂全屏，裂地巨根狂飙并迸发漫天碎石与熔岩火星
// 5. 0.81–1.00 大地余温：橙绿余烬轻飘，杉林巨影与地裂光痕缓缓沉寂
const defaults = {
  id: 'humbaba_forest_roar',
  mainColor: '#45D46B',
  subColor: '#FF9838',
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
  return playTemplate(container, opts, defaults, drawHumbabaRoar);
}

function shake(t) {
  let amp = 0;
  let biasY = 1;
  if (t >= 0.45 && t < 0.53) {
    amp = 3.2 * ramp(0.45, 0.53, t);
  } else if (t >= 0.53 && t < 0.78) {
    // 七重声浪共振叠加衰变
    const env = (1 - (t - 0.53) / 0.25) ** 1.15;
    const wavePulse = 0.75 + 0.35 * Math.abs(Math.sin((t - 0.53) * 145));
    amp = 19 * env * wavePulse;
    biasY = 1.25;
  } else if (t >= 0.78 && t < 0.88) {
    amp = 3.5 * (1 - ramp(0.78, 0.88, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 240) * 0.55 + Math.cos(t * 375 + 0.4) * 0.45) * amp,
    sy: (Math.cos(t * 282 + 0.7) * 0.6 + Math.sin(t * 420 + 1.5) * 0.4) * amp * biasY
  };
}

function roarWavePath(r, spikes, amp) {
  const pts = [];
  const total = spikes * 2;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * tau;
    const rad = r + (i % 2 === 0 ? amp : -amp * 0.45);
    pts.push(`${i === 0 ? 'M' : 'L'}${(Math.cos(a) * rad * 1.18).toFixed(1)} ${(Math.sin(a) * rad * 0.92).toFixed(1)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

function drawHumbabaRoar(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 5509) + 31);

  // 巨木暗影与熔岩橙光交错背景
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#061A0E', 'stop-opacity': 0.97 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#102412', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '84%', 'stop-color': '#3D1906', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#7A2A08', 'stop-opacity': 0.98 });

  // 熔岩裂隙渐变
  const lavaGrad = add(defs, 'linearGradient', { id: `${prefix}-lava`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(lavaGrad, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0 });
  add(lavaGrad, 'stop', { offset: '50%', 'stop-color': '#FFE29E', 'stop-opacity': 1 });
  add(lavaGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const centerHalo = halo(root, 480, 390, 0);

  // 参天杉林巨木暗影剪影（两侧）
  const treesGroup = group(root);
  [
    'M-700 380 L-700 -380 L-560 -380 L-595 -160 L-540 -140 L-610 -30 L-550 180 L-510 380 Z',
    'M-490 380 L-465 -260 L-420 -260 L-435 -60 L-395 160 L-360 380 Z',
    'M700 380 L700 -380 L555 -380 L592 -140 L535 -120 L602 -20 L542 190 L500 380 Z',
    'M495 380 L470 -250 L425 -250 L440 -55 L402 165 L368 380 Z'
  ].forEach((d, i) => {
    path(treesGroup, d, {
      fill: i % 2 === 0 ? '#030C06' : '#08180C',
      stroke: i < 2 ? main : sub,
      'stroke-width': 1.2,
      'stroke-opacity': 0.28
    });
  });

  // 地面熔岩橙光裂隙
  const lavaCracks = [
    'M-560 280 L-340 245 L-180 278 L0 232 L185 276 L355 240 L570 285',
    'M-380 340 L-220 295 L-75 322 L95 292 L245 335 L410 302'
  ].map((d) => {
    const outer = path(root, d, { stroke: sub, 'stroke-width': 14, 'stroke-linejoin': 'bevel', opacity: 0.72 });
    const core = path(root, d, { stroke: '#FFF0B8', 'stroke-width': 3.5, 'stroke-linejoin': 'bevel', opacity: 0.92 });
    return { outer, core };
  });

  // 芬巴巴狰狞角面轮廓（咆哮张口）
  const maskGroup = group(root);
  path(maskGroup,
    'M-185 -195 L-230 -270 L-135 -165 L-75 -210 L0 -180 L75 -210 L135 -165 L230 -270 L185 -195 ' +
    'C215 -110 210 15 155 120 C110 190 45 215 0 215 C-45 215 -110 190 -155 120 C-210 15 -215 -110 -185 -195 Z',
    { fill: '#081409', stroke: main, 'stroke-width': 3.0, 'stroke-opacity': 0.78 }
  );
  // 双目橙绿燃光
  path(maskGroup, 'M-112 -64 L-38 -36 L-96 -26 Z', { fill: sub });
  path(maskGroup, 'M112 -64 L38 -36 L96 -26 Z', { fill: sub });
  // 咆哮巨口（内部白炽翠绿）
  const jawMouth = path(maskGroup, 'M-78 36 Q0 22 78 36 Q88 128 0 144 Q-88 128 -78 36 Z', {
    fill: '#0A3B18', stroke: sub, 'stroke-width': 3.2
  });
  const mouthCore = add(maskGroup, 'ellipse', { cx: 0, cy: 84, rx: 48, ry: 34, fill: main, opacity: 0.9 });

  // Beat 4: 冲破画面的裂地巨根（6 道粗壮分枝根须）
  const rootsGroup = group(root);
  const rootDefs = [
    { d: 'M-640 370 C-510 220 -440 245 -320 110 C-240 25 -195 70 -115 -40', w: 28, len: 760 },
    { d: 'M640 370 C505 210 435 240 315 95 C235 15 190 65 110 -48', w: 28, len: 760 },
    { d: 'M-490 380 C-420 180 -310 115 -245 -10 C-205 -90 -150 -145 -110 -240', w: 20, len: 720 },
    { d: 'M490 380 C410 175 305 110 240 -15 C200 -95 145 -150 105 -245', w: 20, len: 720 },
    { d: 'M-300 390 C-240 250 -170 220 -90 120', w: 18, len: 420 },
    { d: 'M300 390 C240 250 170 220 90 120', w: 18, len: 420 }
  ];
  const rootPaths = rootDefs.map((rd, i) => {
    const body = path(rootsGroup, rd.d, {
      stroke: i % 2 === 0 ? '#1C140A' : '#102412',
      'stroke-width': rd.w,
      'stroke-linecap': 'round',
      'stroke-dasharray': rd.len,
      'stroke-dashoffset': rd.len
    });
    const vein = path(rootsGroup, rd.d, {
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-dasharray': rd.len,
      'stroke-dashoffset': rd.len,
      opacity: 0.9
    });
    return { body, vein, len: rd.len, delay: 0.50 + i * 0.025 };
  });

  // Beat 4: 七重翠绿咆哮声浪
  const roarWaves = Array.from({ length: 7 }, (_, i) => {
    const d = roarWavePath(56, 20 + (i % 3) * 4, 10 + (i % 2) * 5);
    const el = path(root, d, {
      stroke: i % 3 === 1 ? sub : i === 0 ? '#FFFFFF' : main,
      'stroke-width': i === 0 ? 7.5 : 5.2,
      fill: 'none',
      opacity: 0
    });
    return { el, delay: 0.53 + i * 0.036, maxScale: 10.5 + i * 0.65 };
  });

  const holdGlint = glint(root, 0, 82, 1, '#FFF3D1');
  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#DCFFE3', opacity: 0 });

  // 漫天飞溅碎石（Canvas 2D）
  const rocks = Array.from({ length: 68 }, () => {
    const ang = -Math.PI + rand() * Math.PI;
    const spd = 280 + rand() * 680;
    return {
      x: (rand() - 0.5) * 480,
      y: 220 + (rand() - 0.5) * 80,
      vx: Math.cos(ang) * spd * 1.15,
      vy: Math.sin(ang) * spd - 160,
      size: 6 + rand() * 18,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 14,
      delay: 0.52 + rand() * 0.14,
      ember: rand() < 0.35
    };
  });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0, 0.09, 0.88, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    centerHalo.setAttribute('opacity', (pulse(t, 0.16, 0.44, 0.72, 0.96) * 0.72).toFixed(3));
    treesGroup.setAttribute('opacity', (bgOp * 0.95).toFixed(3));

    const lavaOp = pulse(t, 0.08, 0.24, 0.80, 0.98);
    lavaCracks.forEach((lc) => {
      lc.outer.setAttribute('opacity', (lavaOp * (0.68 + 0.25 * Math.sin(t * 14))).toFixed(3));
      lc.core.setAttribute('opacity', (lavaOp * 0.88).toFixed(3));
    });

    // 芬巴巴角面显形与咆哮张口
    const maskOp = pulse(t, 0.18, 0.36, 0.72, 0.88);
    const roarOpen = easeOutCubic(clamp((t - 0.52) / 0.08));
    const maskTrem = t >= 0.45 && t < 0.53 ? Math.sin(t * 320) * 3.5 : 0;
    put(maskGroup, `translate(${maskTrem.toFixed(1)} ${lerp(56, -24, ramp(0.18, 0.46, t)).toFixed(1)}) scale(${lerp(0.72, 1.18, ramp(0.18, 0.56, t)).toFixed(3)})`, maskOp.toFixed(3));
    put(jawMouth, `translate(0 ${(roarOpen * 12).toFixed(1)}) scale(1 ${(0.7 + roarOpen * 0.55).toFixed(2)})`);
    put(mouthCore, `translate(0 ${(roarOpen * 10).toFixed(1)}) scale(${(0.7 + roarOpen * 0.9).toFixed(2)})`, (maskOp * (0.6 + roarOpen * 0.4)).toFixed(3));

    // 深息凝滞星芒
    const glintOp = pulse(t, 0.46, 0.50, 0.52, 0.55);
    put(holdGlint, `translate(0 72) scale(${(glintOp * 58).toFixed(1)})`, (glintOp * 0.96).toFixed(3));

    // 七重翠绿咆哮声浪
    roarWaves.forEach((rw) => {
      const q = (t - rw.delay) / 0.28;
      if (q <= 0 || q >= 1) {
        rw.el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      put(rw.el, `translate(0 38) rotate(${(q * 14).toFixed(1)}) scale(${lerp(0.45, rw.maxScale, ease).toFixed(2)})`, ((1 - q) ** 1.15 * 0.94).toFixed(3));
    });

    // 裂地巨根冲破画面
    const rootOp = pulse(t, 0.49, 0.56, 0.78, 0.94);
    rootPaths.forEach((rp) => {
      const p = easeOutCubic(clamp((t - rp.delay) / 0.16));
      const dashOff = (1 - p) * rp.len;
      rp.body.setAttribute('stroke-dashoffset', dashOff.toFixed(1));
      rp.vein.setAttribute('stroke-dashoffset', dashOff.toFixed(1));
      rp.body.setAttribute('opacity', rootOp.toFixed(3));
      rp.vein.setAttribute('opacity', (rootOp * 0.92).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.53 && t < 0.565 ? (0.58 * (1 - (t - 0.53) / 0.035)).toFixed(3) : 0);

    // Canvas 2D 锁步震屏
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // 漫天飞溅碎石
    if (t >= 0.52 && t < 0.98) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      rocks.forEach((rk) => {
        const q = (t - rk.delay) / 0.42;
        if (q <= 0 || q >= 1) return;
        const px = rk.x + rk.vx * q;
        const py = rk.y + rk.vy * q + 540 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(rk.rot0 + rk.spin * q);
        front.globalAlpha = (1 - q) ** 1.25 * 0.92;
        front.fillStyle = rk.ember ? sub : '#1E2918';
        front.strokeStyle = rk.ember ? '#FFF0C0' : main;
        front.lineWidth = 1.2;
        front.beginPath();
        front.moveTo(-rk.size * 0.7, -rk.size * 0.4);
        front.lineTo(rk.size * 0.25, -rk.size * 0.8);
        front.lineTo(rk.size * 0.85, -rk.size * 0.1);
        front.lineTo(rk.size * 0.4, rk.size * 0.75);
        front.lineTo(-rk.size * 0.55, rk.size * 0.55);
        front.closePath();
        front.fill();
        front.stroke();
        front.restore();
      });
      front.restore();
    }

    // 粒子：深吸汇聚 → 声浪余烬喷薄 → 杉林微光
    if (t >= 0.20 && t < 0.53) {
      const pull = ramp(0.20, 0.51, t);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const f = 1 - ((t * 1.9 + p.u) % 1);
        const r = 24 + f * 410;
        const x = p.c * r * 1.2;
        const y = 44 + p.s * r * 0.85;
        spark(x, y, -p.c * 32, -p.s * 24, 1.0 + p.z * 2.0, pull * (1 - f) * 0.76, i % 2 === 0);
      }
    } else if (t >= 0.53 && t < 0.86) {
      const blast = pulse(t, 0.53, 0.56, 0.72, 0.86);
      light(back, 0, 40, 510 * blast, 360 * blast, blast * 0.66, false);
      light(front, 0, 160, 420 * blast, 180 * blast, blast * 0.55, true);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const dist = ((t - 0.53) * 1200 + p.v * 280) % 680;
        spark(p.c * dist * 1.12, 38 + p.s * dist * 0.85, -p.c * 40, -p.s * 30, 1.1 + p.z * 2.3, blast * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const emb = pulse(t, 0.82, 0.86, 0.93, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1100;
        const y = 320 - ((t - 0.82) * 420 + p.v * 400) % 600;
        light(front, x, y, 2.8 + p.w * 5.0, 2.8 + p.w * 5.0, emb * 0.48, i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });
}
