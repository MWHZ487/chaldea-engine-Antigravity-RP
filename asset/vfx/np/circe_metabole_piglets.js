import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 喀耳刻 · 禁断狂宴 (Metabole Piglets)
// 5.6s 五拍编排：月光紫夜浮现 → 紫金魔药漩涡与羽毛法阵旋转绽放 → 魔咒凝滞闪光 → 星光汤雾变身冲击圈 → 暖金羽屑飘落
const defaults = {
  id: 'circe_metabole_piglets',
  mainColor: '#FF9852',
  subColor: '#FFE47A',
  durationMs: 5600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const q = clamp(x) - 1;
  return 1 + c3 * q ** 3 + c1 * q ** 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawCirce);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.55) {
    amp = 1.8 * ramp(0.48, 0.55, t);
  } else if (t >= 0.55 && t < 0.72) {
    amp = 10.5 * (1 - (t - 0.55) / 0.17) ** 1.4;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: Math.sin(t * 218) * amp * 0.9,
    sy: Math.cos(t * 262 + 0.8) * amp
  };
}

// 羽毛剪影路径（沿 +Y 轴）
function featherPath(len = 66, w = 16) {
  return `M0 0 C${w} ${len * 0.25} ${w * 1.1} ${len * 0.72} 0 ${len} ` +
    `C${-w * 1.1} ${len * 0.72} ${-w} ${len * 0.25} 0 0Z`;
}

// 阿基米德漩涡臂路径
function spiralArmPath(turns, maxR, phase) {
  const steps = 42;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const ang = phase + f * turns * tau;
    const r = 14 + f * maxR;
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r * 0.62]);
  }
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
}

// 五角小星路径
function star5Path(rOut, rIn) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * tau - Math.PI / 2;
    const r = i % 2 === 0 ? rOut : rIn;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + 'Z';
}

function drawCirce(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 227) + 41);

  // 月光紫夜背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '44%', r: '86%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#55246B', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '46%', 'stop-color': '#260E3B', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#0C0416', 'stop-opacity': 0.98 });

  // 暖金满月渐变
  const moonGrad = add(defs, 'radialGradient', { id: `${prefix}-moon`, cx: '38%', cy: '36%', r: '72%' });
  add(moonGrad, 'stop', { offset: '0%', 'stop-color': '#FFFDF0' });
  add(moonGrad, 'stop', { offset: '55%', 'stop-color': sub });
  add(moonGrad, 'stop', { offset: '100%', 'stop-color': main });

  // 魔药漩涡渐变
  const potionGrad = add(defs, 'radialGradient', { id: `${prefix}-potion` });
  add(potionGrad, 'stop', { offset: '0%', 'stop-color': '#FFF7CC', 'stop-opacity': 0.95 });
  add(potionGrad, 'stop', { offset: '36%', 'stop-color': main, 'stop-opacity': 0.72 });
  add(potionGrad, 'stop', { offset: '70%', 'stop-color': '#9E47E6', 'stop-opacity': 0.5 });
  add(potionGrad, 'stop', { offset: '100%', 'stop-color': '#2B0C47', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 高悬爱琴海满月与月晕
  const moonGroup = group(root);
  const moonHalo = halo(moonGroup, 260, 260, 0.45);
  add(moonGroup, 'circle', { r: 108, fill: `url(#${prefix}-moon)`, opacity: 0.92 });
  // 云丝剪影横掠月面
  path(moonGroup, 'M-220 26 Q-90 6 40 24 T240 16', { stroke: '#2B1042', 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0.55 });
  path(moonGroup, 'M-180 -38 Q-60 -52 60 -34 T190 -44', { stroke: '#2B1042', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.4 });
  put(moonGroup, 'translate(0 -132)');

  // Beat 2-4: 羽毛魔药法阵
  const circleGroup = group(root);
  const outerRim = add(circleGroup, 'circle', { r: 222, stroke: sub, 'stroke-width': 2.6, 'stroke-dasharray': '22 10 4 10', opacity: 0.88 });
  const innerRim = add(circleGroup, 'circle', { r: 168, stroke: '#C778FF', 'stroke-width': 2.2, opacity: 0.82 });
  // 十二片放射隼羽环
  const feathersGroup = group(circleGroup);
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    const fg = group(feathersGroup);
    path(fg, featherPath(58, 13), {
      fill: i % 2 === 0 ? '#9B4DFF' : main,
      stroke: sub, 'stroke-width': 1.2, opacity: 0.86
    });
    add(fg, 'line', { x1: 0, y1: 6, x2: 0, y2: 52, stroke: '#FFF7D6', 'stroke-width': 1.1, opacity: 0.8 });
    fg.setAttribute('transform', `rotate(${deg}) translate(0 166)`);
  }
  // 内部六芒星咒纹
  const innerRune = add(circleGroup, 'polygon', {
    points: '0,-136 118,68 -118,68',
    stroke: sub, 'stroke-width': 1.6, fill: 'none', opacity: 0.72
  });
  const innerRune2 = add(circleGroup, 'polygon', {
    points: '0,136 118,-68 -118,-68',
    stroke: main, 'stroke-width': 1.6, fill: 'none', opacity: 0.72
  });

  // 紫金魔药漩涡（居于下方透视平面）
  const vortexGroup = group(root);
  const vortexPool = add(vortexGroup, 'ellipse', { cx: 0, cy: 0, rx: 280, ry: 174, fill: `url(#${prefix}-potion)`, opacity: 0.88 });
  const spiralArms = [0, 1, 2, 3].map((i) =>
    path(vortexGroup, spiralArmPath(1.45, 225, (i * Math.PI) / 2), {
      stroke: i % 2 === 0 ? sub : i === 1 ? '#D68FFF' : main,
      'stroke-width': i % 2 === 0 ? 5.2 : 3.4,
      'stroke-linecap': 'round', opacity: 0.9
    })
  );

  // Beat 3: 魔咒锁定星闪
  const wandStar = glint(root, 0, -10, 190, '#FFFFFF');

  // Beat 4: 变身冲击圈与星形烟花
  const shockRings = [0, 1, 2, 3].map((i) =>
    add(root, 'ellipse', {
      cx: 0, cy: 16, rx: 10, ry: 10,
      stroke: i === 0 ? '#FFFFFF' : i % 2 === 1 ? sub : '#C56CFF',
      'stroke-width': 5.4 - i * 1.0, opacity: 0
    })
  );
  const starPopGroup = group(root);
  const starPops = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * tau;
    const dist = 190 + (i % 3) * 85;
    return {
      el: path(starPopGroup, star5Path(18 + (i % 3) * 7, 8 + (i % 2) * 3), {
        fill: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? sub : main,
        stroke: '#FFF2C4', 'stroke-width': 0.9
      }),
      a, dist
    };
  });

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF3D1', opacity: 0 });

  // 飞散羽毛与汤雾泡泡
  const freeFeathers = Array.from({ length: 26 }, () => ({
    a: rand() * tau,
    spd: 180 + rand() * 340,
    size: 16 + rand() * 18,
    spin: (rand() - 0.5) * 9,
    rot0: rand() * tau,
    color: rand() > 0.55 ? main : rand() > 0.35 ? '#C778FF' : sub
  }));

  const brothBubbles = Array.from({ length: 34 }, () => ({
    a: rand() * tau,
    r0: 30 + rand() * 190,
    spd: 0.7 + rand() * 1.2,
    rad: 6 + rand() * 16,
    color: rand() > 0.45 ? sub : rand() > 0.5 ? '#D48CFF' : main
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));

    // 满月缓升
    const moonOp = pulse(t, 0.02, 0.18, 0.86, 1);
    const moonY = lerp(-86, -138, easeOutCubic(clamp(t / 0.35)));
    put(moonGroup, `translate(0 ${moonY.toFixed(1)})`, (moonOp * 0.92).toFixed(3));
    moonHalo.setAttribute('opacity', (0.45 + 0.3 * Math.sin(t * 6)).toFixed(2));

    // Beat 2-4: 羽毛魔阵绽放旋转
    const circOp = pulse(t, 0.12, 0.28, 0.68, 0.82);
    const circSc = easeOutBack(clamp((t - 0.12) / 0.22)) * lerp(1, 1.35, easeOutCubic(clamp((t - 0.55) / 0.22)));
    const circRot = t * 44 + ramp(0.35, 0.55, t) * 48;
    put(circleGroup, `translate(0 18) scale(${circSc.toFixed(3)} ${(circSc * 0.66).toFixed(3)})`, circOp.toFixed(3));
    outerRim.setAttribute('transform', `rotate(${circRot.toFixed(1)})`);
    innerRim.setAttribute('transform', `rotate(${(-circRot * 1.2).toFixed(1)})`);
    feathersGroup.setAttribute('transform', `rotate(${(circRot * 0.8).toFixed(1)})`);
    innerRune.setAttribute('transform', `rotate(${(-t * 52).toFixed(1)})`);
    innerRune2.setAttribute('transform', `rotate(${(t * 52).toFixed(1)})`);

    // 魔药漩涡搅动
    const vxOp = pulse(t, 0.16, 0.32, 0.72, 0.86);
    const vxSc = lerp(0.45, 1.05, easeOutCubic(clamp((t - 0.16) / 0.26))) * lerp(1, 1.48, easeOutCubic(clamp((t - 0.55) / 0.22)));
    put(vortexGroup, `translate(0 28) scale(${vxSc.toFixed(3)})`, (vxOp * 0.94).toFixed(3));
    vortexPool.setAttribute('opacity', (0.65 + 0.25 * Math.sin(t * 14)).toFixed(2));
    spiralArms.forEach((arm, i) => {
      const spin = t * (210 + i * 22) * (1 + ramp(0.36, 0.55, t) * 1.4);
      arm.setAttribute('transform', `scale(1 0.62) rotate(${spin.toFixed(1)}) scale(1 1.612)`);
    });

    // Beat 3: 魔咒星闪停顿
    const wsOp = pulse(t, 0.45, 0.52, 0.59, 0.68);
    put(wandStar, `translate(0 -10) rotate(${(t * 34).toFixed(1)}) scale(${(190 * lerp(0.25, 1.35, wsOp)).toFixed(1)})`, wsOp.toFixed(3));

    // Beat 4: 变身冲击圈与星星爆开
    shockRings.forEach((el, i) => {
      const q = (t - 0.548 - i * 0.04) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (42 + 600 * ez).toFixed(1));
      el.setAttribute('ry', (28 + 380 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.2 * 0.92).toFixed(3));
    });

    const popOp = pulse(t, 0.548, 0.585, 0.72, 0.86);
    if (popOp > 0.01) {
      const pq = easeOutCubic(clamp((t - 0.548) / 0.28));
      starPopGroup.setAttribute('opacity', popOp.toFixed(3));
      starPops.forEach((sp, i) => {
        const px = Math.cos(sp.a) * sp.dist * pq * 1.35;
        const py = Math.sin(sp.a) * sp.dist * pq * 0.95;
        put(sp.el, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(pq * 180 + i * 25).toFixed(1)}) scale(${lerp(0.5, 1.2, pq).toFixed(2)})`);
      });
      light(back, 0, 10, 390 * popOp, 260 * popOp, popOp * 0.62, false);
      light(front, 0, 10, 220 * popOp, 180 * popOp, popOp * 0.85, true);
    } else {
      starPopGroup.setAttribute('opacity', 0);
    }

    flash.setAttribute('opacity', t >= 0.55 && t < 0.585 ? (0.58 * (1 - (t - 0.55) / 0.035)).toFixed(2) : 0);

    // Canvas 2D: 魔药汤泡翻腾与羽毛爆散飘落
    front.save();
    front.globalCompositeOperation = 'source-over';
    brothBubbles.forEach((b) => {
      const op = pulse(t, 0.16, 0.28, 0.74, 0.88);
      if (op <= 0.02) return;
      const prog = ((t * b.spd * 1.8 + b.r0 / 220) % 1);
      const px = Math.cos(b.a + t * 2.5) * b.r0 * (1 + ramp(0.55, 0.85, t) * 1.2);
      const py = 55 - prog * 220;
      front.globalAlpha = op * (1 - prog) * 0.8;
      front.strokeStyle = b.color;
      front.lineWidth = 2.0;
      front.beginPath();
      front.arc(px, py, b.rad * (0.65 + prog * 0.6), 0, tau);
      front.stroke();
    });

    if (t >= 0.545) {
      const fq = clamp((t - 0.545) / 0.44);
      freeFeathers.forEach((f) => {
        const dist = f.spd * easeOutCubic(fq);
        const px = Math.cos(f.a) * dist * 1.22;
        const py = Math.sin(f.a) * dist * 0.8 + fq * fq * 160;
        front.save();
        front.translate(px, py);
        front.rotate(f.rot0 + f.spin * fq);
        front.globalAlpha = (1 - fq) ** 1.15 * 0.9;
        front.fillStyle = f.color;
        front.beginPath();
        front.moveTo(0, -f.size);
        front.quadraticCurveTo(f.size * 0.42, 0, 0, f.size);
        front.quadraticCurveTo(-f.size * 0.42, 0, 0, -f.size);
        front.fill();
        front.restore();
      });
    }
    front.restore();

    // 暖金魔法光粒
    if (t < 0.55) {
      const m = pulse(t, 0.08, 0.24, 0.50, 0.56);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const ang = p.a + t * 3.4;
        const r = 30 + p.v * 240;
        spark(Math.cos(ang) * r, 24 + Math.sin(ang) * r * 0.62, -Math.sin(ang) * 18, Math.cos(ang) * 12, 0.9 + p.z * 1.8, m * 0.72, i % 2 === 0);
      }
    } else {
      const blast = pulse(t, 0.55, 0.60, 0.80, 0.99);
      for (let i = 0; i < Math.floor(pool.length * 0.55); i++) {
        const p = pool[i];
        const q = clamp((t - 0.55) / 0.45);
        const r = 24 + easeOutCubic(q) * (180 + p.v * 460);
        spark(p.c * r * 1.2, p.s * r * 0.85, p.c * 24, p.s * 18, 0.9 + p.z * 2.1, blast * 0.78, i % 2 === 0);
      }
    }
  });
}
