import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 普勒拉蒂（真术）· 螺湮城大幻象（Grand Illusion）
// 6.4s 五拍编排：螺旋魔书翻开 → 万花筒镜面与虚幻城堡触影 → 戏谑停顿 → 镜面崩碎 → 坍缩为星屑
// 1. 0.00–0.22 螺旋深海魔书：紫青暗流螺旋旋转，古铜包边《螺湮城教本》浮现并解锁翻页
// 2. 0.22–0.48 万花筒与幻象尖塔：书页迸出旋转的紫青多面镜碎阵，折射出哥特尖塔城堡与深海触影
// 3. 0.48–0.55 戏谑凝止：万花筒刹停为玫瑰窗对称构图，中心菱镜闪起魅惑紫青双芒
// 4. 0.55–0.80 剧场碎裂：螺旋冲击波震碎所有镜面碎片，紫青棱镜星雨四射，触影与古堡崩解
// 5. 0.80–1.00 坍缩星屑：所有碎片逆向卷入螺旋奇点，凝为细密紫青星屑后悄然熄灭
const defaults = {
  id: 'prelati_grand_illusion',
  mainColor: '#7B4CFF',
  subColor: '#45F0C8',
  durationMs: 6400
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
  return playTemplate(container, opts, defaults, drawPrelatiIllusion);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.55) {
    amp = 1.8 * ramp(0.48, 0.55, t);
  } else if (t >= 0.55 && t < 0.72) {
    amp = 14.5 * (1 - (t - 0.55) / 0.17) ** 1.4;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 3.0 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 235) * 0.55 + Math.cos(t * 365 + 0.6) * 0.45) * amp,
    sy: (Math.cos(t * 270 + 0.9) * 0.55 + Math.sin(t * 415 + 1.2) * 0.45) * amp
  };
}

function spiralPath(turns, rStart, rEnd, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const ang = f * turns * tau;
    const r = lerp(rStart, rEnd, f);
    pts.push(`${i === 0 ? 'M' : 'L'}${(Math.cos(ang) * r).toFixed(1)} ${(Math.sin(ang) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function drawPrelatiIllusion(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 4118) + 23);

  // 螺旋深海紫青背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '48%', r: '80%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#25104F', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#0C0E28', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#04030D', 'stop-opacity': 0.99 });

  // 棱镜镜面渐变 A / B
  const shardGradA = add(defs, 'linearGradient', { id: `${prefix}-shA`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(shardGradA, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0.72 });
  add(shardGradA, 'stop', { offset: '52%', 'stop-color': '#2E1E66', 'stop-opacity': 0.38 });
  add(shardGradA, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0.8 });

  const shardGradB = add(defs, 'linearGradient', { id: `${prefix}-shB`, x1: '100%', y1: '0%', x2: '0%', y2: '100%' });
  add(shardGradB, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0.74 });
  add(shardGradB, 'stop', { offset: '50%', 'stop-color': '#183C4C', 'stop-opacity': 0.34 });
  add(shardGradB, 'stop', { offset: '100%', 'stop-color': '#C58FFF', 'stop-opacity': 0.78 });

  // 魔书纸页渐变
  const pageGrad = add(defs, 'linearGradient', { id: `${prefix}-page`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(pageGrad, 'stop', { offset: '0%', 'stop-color': '#D7D1FF' });
  add(pageGrad, 'stop', { offset: '45%', 'stop-color': '#F2EEFF' });
  add(pageGrad, 'stop', { offset: '100%', 'stop-color': '#78E8CF' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const centerHalo = halo(root, 420, 380, 0);

  // Beat 1-2: 螺旋深海符文轨迹
  const spiralGroup = group(root);
  [0, 1, 2].forEach((k) => {
    const el = path(spiralGroup, spiralPath(2.4, 22, 420, 110), {
      stroke: k % 2 === 0 ? main : sub,
      'stroke-width': k === 0 ? 2.4 : 1.5,
      'stroke-dasharray': k === 1 ? '18 10' : 'none',
      opacity: k === 0 ? 0.72 : 0.48
    });
    put(el, `rotate(${k * 120})`);
  });

  // Beat 2: 虚幻哥特尖塔城堡剪影与深海触影
  const mirageGroup = group(root);
  path(mirageGroup,
    'M-340 240 L-340 60 L-305 18 L-285 -65 L-265 18 L-230 60 L-230 -10 ' +
    'L-185 -115 L-140 -10 L-140 50 L-95 -40 L-58 -155 L-22 -245 L0 -305 L22 -245 L58 -155 L95 -40 ' +
    'L140 50 L140 -10 L185 -115 L230 -10 L230 60 L265 18 L285 -65 L305 18 L340 60 L340 240 Z',
    { fill: '#12082E', 'fill-opacity': 0.72, stroke: sub, 'stroke-width': 1.5, 'stroke-opacity': 0.52 }
  );
  // 尖塔拱窗微光
  [-185, 0, 185].forEach((cx, i) => {
    const cy = i === 1 ? -120 : -35;
    add(mirageGroup, 'ellipse', { cx, cy, rx: i === 1 ? 14 : 9, ry: i === 1 ? 30 : 18, fill: sub, opacity: 0.45 });
  });

  // 深海触影（两侧卷曲升起）
  const tentacles = [
    'M-560 320 C-490 140 -540 20 -390 -90 C-300 -150 -240 -70 -195 -165',
    'M560 320 C480 120 530 10 385 -105 C295 -170 235 -60 190 -155',
    'M-460 340 C-360 190 -400 75 -265 10 C-170 -30 -120 25 -85 -40',
    'M460 340 C370 180 410 65 270 5 C175 -35 125 30 90 -35'
  ].map((d, i) => {
    return path(mirageGroup, d, {
      stroke: i < 2 ? '#160832' : '#09242D',
      'stroke-width': i < 2 ? 28 : 19,
      'stroke-linecap': 'round',
      fill: 'none',
      opacity: 0.85
    });
  });

  // Beat 2-4: 万花筒紫青镜面碎片环
  const kaleidoGroup = group(root);
  const shardCount = 12;
  const kaleidoRings = [
    { r: 165, count: 8, w: 68, h: 120, spd: 32 },
    { r: 285, count: shardCount, w: 58, h: 108, spd: -24 }
  ].map((ringSpec, rIdx) => {
    const items = Array.from({ length: ringSpec.count }, (_, i) => {
      const ang = (i / ringSpec.count) * tau;
      const g = group(kaleidoGroup);
      const pts = `0 ${(-ringSpec.h * 0.56).toFixed(1)} ${(ringSpec.w * 0.52).toFixed(1)} 0 0 ${(ringSpec.h * 0.56).toFixed(1)} ${(-ringSpec.w * 0.52).toFixed(1)} 0 Z`;
      path(g, `M${pts}`, {
        fill: `url(#${prefix}-${(i + rIdx) % 2 === 0 ? 'shA' : 'shB'})`,
        stroke: (i + rIdx) % 2 === 0 ? sub : '#E5CCFF',
        'stroke-width': 1.5
      });
      path(g, `M0 ${(-ringSpec.h * 0.35).toFixed(1)} L${(ringSpec.w * 0.28).toFixed(1)} 0 L0 ${(ringSpec.h * 0.35).toFixed(1)}`, {
        stroke: '#FFFFFF',
        'stroke-width': 0.9,
        opacity: 0.55
      });
      return { g, ang, r: ringSpec.r, driftAng: ang + (rand() - 0.5) * 0.6, spin: (rand() - 0.5) * 260 };
    });
    return { ...ringSpec, items };
  });

  // Beat 1-2: 螺湮城魔书本体（展开透视书页）
  const bookGroup = group(root);
  // 书封底
  path(bookGroup, 'M-158 -68 L0 -34 L158 -68 L142 74 L0 108 L-142 74 Z', {
    fill: '#1E103D', stroke: '#A482FF', 'stroke-width': 3.0
  });
  // 左页与右页
  const leftPage = path(bookGroup, 'M-144 -58 Q-72 -84 -4 -40 L-4 92 Q-72 52 -130 66 Z', {
    fill: `url(#${prefix}-page)`, 'fill-opacity': 0.92, stroke: main, 'stroke-width': 1.4
  });
  const rightPage = path(bookGroup, 'M144 -58 Q72 -84 4 -40 L4 92 Q72 52 130 66 Z', {
    fill: `url(#${prefix}-page)`, 'fill-opacity': 0.92, stroke: sub, 'stroke-width': 1.4
  });
  // 翻转书页动画叶
  const flipPages = Array.from({ length: 4 }, (_, i) => {
    return {
      el: path(bookGroup, 'M0 -40 Q68 -84 134 -56 L122 66 Q66 50 0 90 Z', {
        fill: i % 2 === 0 ? '#E8E0FF' : '#C8FFF1',
        'fill-opacity': 0.85,
        stroke: i % 2 === 0 ? main : sub,
        'stroke-width': 1.2
      }),
      phase: i * 0.25
    };
  });
  // 书脊发光缝
  add(bookGroup, 'line', { x1: 0, y1: -44, x2: 0, y2: 102, stroke: '#FFFFFF', 'stroke-width': 3.2 });

  // 中心菱镜与戏谑星芒
  const centerDiamond = path(root, 'M0 -72 L46 0 L0 72 L-46 0 Z', {
    fill: `url(#${prefix}-shB)`, stroke: '#FFFFFF', 'stroke-width': 2.0, opacity: 0
  });
  const holdGlint = glint(root, 0, 0, 1, '#FFFFFF');
  const shockRing = add(root, 'circle', { r: 20, stroke: sub, 'stroke-width': 4, opacity: 0 });
  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#E3FFF8', opacity: 0 });

  // 碎裂并最终坍缩为星屑的多边形镜片池（Canvas 2D）
  const prismShards = Array.from({ length: 110 }, () => {
    const ang = rand() * tau;
    const dist = 140 + rand() * 440;
    return {
      ang,
      dist,
      size: 6 + rand() * 20,
      rot0: rand() * tau,
      spin: (rand() - 0.5) * 16,
      tint: rand() < 0.48 ? main : rand() < 0.88 ? sub : '#FFFFFF',
      u: rand()
    };
  });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0, 0.08, 0.89, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    centerHalo.setAttribute('opacity', (pulse(t, 0.1, 0.36, 0.72, 0.96) * 0.72).toFixed(3));

    // Beat 1-3: 螺旋轨迹与虚幻城堡
    const spiralOp = pulse(t, 0.02, 0.18, 0.68, 0.92);
    put(spiralGroup, `rotate(${(t * 78).toFixed(1)}) scale(${lerp(0.55, 1.15, ramp(0, 0.55, t)).toFixed(3)})`, (spiralOp * 0.86).toFixed(3));

    const mirageOp = pulse(t, 0.18, 0.36, 0.56, 0.74);
    const mirageShatter = easeOutCubic(clamp((t - 0.55) / 0.16));
    put(mirageGroup, `translate(0 ${lerp(36, -6, ramp(0.18, 0.48, t)).toFixed(1)}) scale(${lerp(0.86, 1.16, mirageShatter).toFixed(3)})`, (mirageOp * (1 - mirageShatter * 0.85)).toFixed(3));
    tentacles.forEach((tc, i) => {
      const sway = Math.sin(t * 7.5 + i * 1.4) * 14;
      put(tc, `translate(${sway.toFixed(1)} 0)`);
    });

    // 魔书展开并快速翻页
    const bookOp = pulse(t, 0.04, 0.16, 0.48, 0.58);
    const bookOpen = easeOutCubic(clamp((t - 0.06) / 0.16));
    const bookHover = Math.sin(t * 8) * 6;
    put(bookGroup, `translate(0 ${(bookHover + lerp(40, -10, ramp(0.04, 0.25, t))).toFixed(1)}) scale(${lerp(0.38, 1.05, bookOpen).toFixed(3)})`, bookOp.toFixed(3));
    leftPage.setAttribute('opacity', bookOpen.toFixed(3));
    rightPage.setAttribute('opacity', bookOpen.toFixed(3));
    flipPages.forEach((fp) => {
      const q = (t * 4.5 + fp.phase) % 1;
      const sxLeaf = Math.cos(q * Math.PI);
      put(fp.el, `scale(${sxLeaf.toFixed(3)} 1)`, (bookOp * (1 - Math.abs(sxLeaf) * 0.25)).toFixed(3));
    });

    // 万花筒镜面碎片环：旋转展开 → 凝止 → 崩碎外飞
    const kOp = pulse(t, 0.18, 0.34, 0.56, 0.72);
    const shatter = easeOutCubic(clamp((t - 0.55) / 0.22));
    kaleidoRings.forEach((rk) => {
      const spinAngle = t < 0.48 ? t * rk.spd : 0.48 * rk.spd;
      rk.items.forEach((item) => {
        const rr = item.r * lerp(0.35, 1, easeOutCubic(clamp((t - 0.18) / 0.22))) + shatter * 320;
        const a = item.ang + (spinAngle * Math.PI) / 180;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr * 0.82;
        const rot = (a * 180) / Math.PI + 90 + shatter * item.spin;
        put(item.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${lerp(1, 0.45, shatter).toFixed(3)})`, (kOp * (1 - shatter * 0.78)).toFixed(3));
      });
    });

    // 中心菱镜与戏谑停顿闪芒
    const diamOp = pulse(t, 0.42, 0.49, 0.56, 0.68);
    const trem = t >= 0.48 && t < 0.55 ? Math.sin(t * 320) * 2.2 : 0;
    put(centerDiamond, `translate(${trem.toFixed(1)} 0) scale(${lerp(0.6, 1.35, ramp(0.42, 0.55, t)).toFixed(3)})`, diamOp.toFixed(3));
    const gOp = pulse(t, 0.48, 0.52, 0.54, 0.575);
    put(holdGlint, `translate(0 0) scale(${(gOp * 54).toFixed(1)})`, (gOp * 0.96).toFixed(3));

    // Beat 4: 碎裂冲击波环
    const sQ = clamp((t - 0.55) / 0.26);
    if (sQ > 0 && sQ < 1) {
      shockRing.setAttribute('r', (30 + 620 * easeOutCubic(sQ)).toFixed(1));
      shockRing.setAttribute('opacity', ((1 - sQ) ** 1.3 * 0.88).toFixed(3));
    } else {
      shockRing.setAttribute('opacity', 0);
    }
    flash.setAttribute('opacity', t >= 0.55 && t < 0.585 ? (0.56 * (1 - (t - 0.55) / 0.035)).toFixed(3) : 0);

    // Canvas 2D 锁步震屏
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // 镜片爆碎 → Beat 5 逆向坍缩为星屑
    if (t >= 0.55) {
      const explode = easeOutCubic(clamp((t - 0.55) / 0.20));
      const implode = easeInCubic(clamp((t - 0.74) / 0.24));
      front.save();
      front.globalCompositeOperation = 'source-over';
      prismShards.forEach((ps) => {
        const curDist = ps.dist * explode * (1 - implode);
        const swirlAng = ps.ang + implode * 4.2 + explode * 0.35;
        const px = Math.cos(swirlAng) * curDist;
        const py = Math.sin(swirlAng) * curDist * 0.78;
        const sz = ps.size * (1 - implode * 0.75);
        const alpha = (1 - ramp(0.88, 1, t)) * 0.9;
        if (alpha < 0.02 || sz < 0.8) return;
        front.save();
        front.translate(px, py);
        front.rotate(ps.rot0 + ps.spin * (explode + implode));
        front.globalAlpha = alpha;
        front.fillStyle = ps.tint;
        front.beginPath();
        front.moveTo(0, -sz);
        front.lineTo(sz * 0.65, 0);
        front.lineTo(0, sz);
        front.lineTo(-sz * 0.5, 0.1 * sz);
        front.closePath();
        front.fill();
        front.restore();
      });
      front.restore();
    }

    // 粒子：紫青漩涡 → 碎裂星雨 → 坍缩奇点闪烁
    if (t >= 0.12 && t < 0.55) {
      const swOp = pulse(t, 0.12, 0.28, 0.48, 0.55);
      for (let i = 0; i < Math.floor(pool.length * 0.38); i++) {
        const p = pool[i];
        const a = p.a + t * (1.8 + p.w * 2.2);
        const r = 45 + p.u * 420;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.72;
        light(front, x, y, 3.0 + p.z * 5.0, 3.0 + p.z * 5.0, swOp * 0.52, i % 2 === 0);
      }
    } else if (t >= 0.55 && t < 0.80) {
      const blOp = pulse(t, 0.55, 0.58, 0.70, 0.80);
      light(back, 0, 0, 440 * blOp, 310 * blOp, blOp * 0.62, false);
      light(front, 0, 0, 260 * blOp, 180 * blOp, blOp * 0.55, true);
      for (let i = 0; i < Math.floor(pool.length * 0.6); i++) {
        const p = pool[i];
        const dist = ((t - 0.55) * 980 + p.v * 260) % 620;
        const a = p.a + (t - 0.55) * 1.4;
        spark(Math.cos(a) * dist, Math.sin(a) * dist * 0.78, -Math.cos(a) * 32, -Math.sin(a) * 24, 1.0 + p.z * 2.2, blOp * 0.85, i % 2 === 0);
      }
    } else if (t >= 0.78) {
      const colOp = pulse(t, 0.78, 0.83, 0.92, 1);
      const shrink = 1 - easeInCubic(clamp((t - 0.78) / 0.2));
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const a = p.a + (t - 0.78) * 6.5;
        const r = (18 + p.u * 420) * shrink;
        light(front, Math.cos(a) * r, Math.sin(a) * r * 0.72, 2.5 + p.w * 4.5, 2.5 + p.w * 4.5, colOp * 0.68, i % 2 === 0);
      }
      light(front, 0, 0, (42 + 60 * shrink) * colOp, (42 + 60 * shrink) * colOp, colOp * 0.82, true);
    }

    front.restore();
    back.restore();
  });
}
