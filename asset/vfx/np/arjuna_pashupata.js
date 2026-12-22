import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 阿周那 · 破坏神的手影 (Pashupata)
// 6.6s 五拍编排：宇宙夜幕裂开 → 青蓝甘狄拔巨弓与六重金色吠陀星环凝矢 → 弦满凝缩 → 奇点苍蓝星爆球与白金射线 → 星尘余辉
const defaults = {
  id: 'arjuna_pashupata',
  mainColor: '#3CE8FF',
  subColor: '#FFE478',
  durationMs: 6600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const easeOutQuint = (x) => 1 - (1 - clamp(x)) ** 5;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawArjuna);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < 0.56) {
    amp = 2.6 * ramp(0.48, 0.56, t);
  } else if (t >= 0.56 && t < 0.62) {
    amp = 9.0 * (1 - (t - 0.56) / 0.06);
  } else if (t >= 0.62 && t < 0.80) {
    amp = 19.0 * (1 - (t - 0.62) / 0.18) ** 1.35;
  } else if (t >= 0.80 && t < 0.90) {
    amp = 3.2 * (1 - ramp(0.80, 0.90, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 256) * 0.58 + Math.cos(t * 408 + 0.5) * 0.42) * amp,
    sy: (Math.cos(t * 294 + 1.0) * 0.56 + Math.sin(t * 448 + 1.8) * 0.44) * amp
  };
}

// 吠陀星环六芒星路径
function starPolygon(r, points = 6) {
  let d = '';
  for (let pass = 0; pass < 2; pass++) {
    const start = pass * (Math.PI / points);
    const pts = [];
    for (let i = 0; i < points / 2; i++) {
      const a = start + (i / (points / 2)) * tau;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    d += 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + 'Z ';
  }
  return d.trim();
}

function drawArjuna(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 108) + 71);

  // 宇宙青蓝星穹背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '62%', cy: '50%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0B3A57', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#051526', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#02060D', 'stop-opacity': 0.98 });

  // 奇点星爆球渐变
  const novaGrad = add(defs, 'radialGradient', { id: `${prefix}-nova` });
  add(novaGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(novaGrad, 'stop', { offset: '26%', 'stop-color': '#FFF3BE', 'stop-opacity': 0.98 });
  add(novaGrad, 'stop', { offset: '48%', 'stop-color': main, 'stop-opacity': 0.88 });
  add(novaGrad, 'stop', { offset: '78%', 'stop-color': '#0E6899', 'stop-opacity': 0.42 });
  add(novaGrad, 'stop', { offset: '100%', 'stop-color': '#021526', 'stop-opacity': 0 });

  // 光矢渐变
  const arrowGrad = add(defs, 'linearGradient', { id: `${prefix}-arrow`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(arrowGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(arrowGrad, 'stop', { offset: '45%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(arrowGrad, 'stop', { offset: '86%', 'stop-color': sub, 'stop-opacity': 1 });
  add(arrowGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 左侧甘狄拔神弓 (Gandiva)
  const bowX = -320;
  const bowGroup = group(root);
  // 弓背青蓝神焰外廓
  path(bowGroup, 'M-30 -240 C65 -140 85 -55 88 0 C85 55 65 140 -30 240 C25 140 42 55 44 0 C42 -55 25 -140 -30 -240Z', {
    fill: main, opacity: 0.46
  });
  // 精雕弓臂金白主体
  path(bowGroup, 'M-26 -232 C54 -138 72 -52 74 0 C72 52 54 138 -26 232 C16 140 30 56 32 0 C30 -56 16 -140 -26 -232Z', {
    fill: '#0E4866', stroke: sub, 'stroke-width': 2.6
  });
  // 弓梢金翼
  path(bowGroup, 'M-26 -232 L-54 -258 L-10 -242 L20 -206Z M-26 232 L-54 258 L-10 242 L20 206Z', {
    fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.2
  });
  // 弓握金莲护手
  add(bowGroup, 'rect', { x: 40, y: -34, width: 22, height: 68, rx: 6, fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.4 });
  // 弓弦（动态拉满）
  const bowString = add(bowGroup, 'path', {
    d: 'M-26 -232 L-26 0 L-26 232', stroke: '#FFFFFF', 'stroke-width': 2.6, fill: 'none'
  });

  // 六重金色吠陀星环（沿箭头轴线立体透视排列）
  const ringsGroup = group(root);
  const vedicRings = Array.from({ length: 6 }, (_, i) => {
    const g = group(ringsGroup);
    const rx = 28 + i * 11;
    const ry = 68 + i * 24;
    add(g, 'ellipse', { rx, ry, stroke: i % 2 === 0 ? sub : main, 'stroke-width': 2.8 - i * 0.25, opacity: 0.9 });
    add(g, 'ellipse', { rx: rx * 0.84, ry: ry * 0.84, stroke: '#FFFFFF', 'stroke-width': 1.2, 'stroke-dasharray': '14 8', opacity: 0.72 });
    const innerStar = path(g, starPolygon(ry * 0.74, 6), {
      transform: `scale(${(rx / ry).toFixed(3)} 1)`,
      stroke: i % 2 === 0 ? main : sub, 'stroke-width': 1.6, opacity: 0.82
    });
    return { g, xPos: -195 + i * 76, innerStar, idx: i };
  });

  // 凝聚高能光矢（Pashupata Arrow）
  const arrowGroup = group(root);
  add(arrowGroup, 'rect', { x: -380, y: -9, width: 420, height: 18, fill: `url(#${prefix}-arrow)` });
  add(arrowGroup, 'line', { x1: -360, y1: 0, x2: 52, y2: 0, stroke: '#FFFFFF', 'stroke-width': 4.5, 'stroke-linecap': 'round' });
  path(arrowGroup, 'M88 0 L18 -24 L32 0 L18 24Z', { fill: '#FFFFFF', stroke: sub, 'stroke-width': 1.8 });
  const arrowHalo = halo(arrowGroup, 84, 52, 0.88);
  put(arrowHalo, 'translate(42 0)');

  // 弓箭高速轨迹光炮
  const beamPath = add(root, 'rect', { x: bowX + 40, y: -22, width: 720, height: 44, fill: `url(#${prefix}-arrow)`, opacity: 0 });
  const beamCore = add(root, 'line', { x1: bowX + 40, y1: 0, x2: 240, y2: 0, stroke: '#FFFFFF', 'stroke-width': 10, opacity: 0 });

  // 宇宙奇点苍蓝星爆球（中心偏右爆点）
  const impactX = 210;
  const novaGroup = group(root);
  const novaOuter = add(novaGroup, 'circle', { r: 290, fill: `url(#${prefix}-nova)`, opacity: 0 });
  const novaEclipse = add(novaGroup, 'circle', { r: 90, fill: '#031224', stroke: sub, 'stroke-width': 4.5, opacity: 0 });
  // 白金日冕射线
  const rayCount = 24;
  const coronaRays = Array.from({ length: rayCount }, (_, i) => {
    const a = (i / rayCount) * tau;
    const len = i % 2 === 0 ? 560 : 380;
    const w = i % 3 === 0 ? 12 : 5;
    return path(novaGroup, `M0 ${-w} L${len} 0 L0 ${w}Z`, {
      transform: `rotate(${((a * 180) / Math.PI).toFixed(1)})`,
      fill: i % 2 === 0 ? sub : i % 3 === 0 ? '#FFFFFF' : main,
      opacity: 0.84
    });
  });

  // 球壳激波环
  const shockRings = [0, 1, 2, 3].map((i) =>
    add(root, 'ellipse', {
      cx: impactX, cy: 0, rx: 10, ry: 10,
      stroke: i === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': 5.5 - i * 1.1, opacity: 0
    })
  );

  const lockStar = glint(root, bowX + 52, 0, 145, '#FFFFFF');
  const impactStar = glint(root, impactX, 0, 310, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FAFF', opacity: 0 });
  const remnantDot = glint(root, impactX, 0, 62, sub);

  // 背景恒星点
  const stars = Array.from({ length: 58 }, () => ({
    x: (rand() - 0.5) * 1240,
    y: (rand() - 0.5) * 680,
    r: 0.9 + rand() * 2.2,
    ph: rand() * tau
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env.toFixed(3));

    // Beat 1-3: 甘狄拔巨弓显现与弦满
    const bowOp = pulse(t, 0.08, 0.22, 0.68, 0.82);
    const drawAmt = easeOutCubic(clamp((t - 0.22) / 0.26));
    const bowRelease = ramp(0.56, 0.62, t);
    const stringX = lerp(-26, -152, drawAmt) * (1 - bowRelease) + -26 * bowRelease;
    const bowTrem = t >= 0.48 && t < 0.56 ? Math.sin(t * 320) * 2.2 : 0;
    put(bowGroup, `translate(${(bowX + bowTrem).toFixed(1)} 0) scale(${lerp(0.84, 1.0, ramp(0.08, 0.24, t)).toFixed(3)})`, bowOp.toFixed(3));
    bowString.setAttribute('d', `M-26 -232 L${stringX.toFixed(1)} 0 L-26 232`);

    // 六重金色吠陀星环依次展开并向光矢轴锁紧
    const ringEnv = pulse(t, 0.18, 0.34, 0.64, 0.78);
    vedicRings.forEach((vr) => {
      const open = easeOutCubic(clamp((t - 0.18 - vr.idx * 0.032) / 0.18));
      const flashBoost = t >= 0.56 + vr.idx * 0.008 && t < 0.62 + vr.idx * 0.008 ? 1.25 : 1;
      const sc = lerp(1.5, 1.0, open) * flashBoost;
      const rot = (vr.idx % 2 === 0 ? 1 : -1) * t * (55 + vr.idx * 12);
      put(vr.g, `translate(${vr.xPos} 0) scale(${sc.toFixed(3)})`, (ringEnv * open).toFixed(3));
      vr.innerStar.setAttribute('transform', `scale(${((28 + vr.idx * 11) / (68 + vr.idx * 24)).toFixed(3)} 1) rotate(${rot.toFixed(1)})`);
    });

    // 光矢蓄能 → 离弦贯射
    const arrOp = pulse(t, 0.24, 0.36, 0.61, 0.66);
    const flight = easeInCubic(clamp((t - 0.56) / 0.055));
    const arrX = lerp(bowX + 18, impactX + 12, flight) + (t < 0.56 ? bowTrem : 0);
    put(arrowGroup, `translate(${arrX.toFixed(1)} 0)`, arrOp.toFixed(3));

    const lockOp = pulse(t, 0.42, 0.54, 0.57, 0.62);
    put(lockStar, `translate(${bowX + 52} 0) rotate(${(t * 36).toFixed(1)}) scale(${(145 * lerp(0.3, 1.3, lockOp)).toFixed(1)})`, lockOp.toFixed(3));

    // 光矢飞行拖尾
    const beamOp = pulse(t, 0.56, 0.585, 0.66, 0.78);
    beamPath.setAttribute('opacity', (beamOp * 0.9).toFixed(3));
    beamCore.setAttribute('opacity', beamOp.toFixed(3));

    // Beat 4: 奇点苍蓝星爆球与白金射线
    const novaOp = pulse(t, 0.61, 0.645, 0.78, 0.94);
    if (novaOp > 0.01) {
      const nSc = lerp(0.18, 2.05, easeOutQuint(clamp((t - 0.61) / 0.24)));
      const ecSc = lerp(0.15, 1.25, easeOutCubic(clamp((t - 0.61) / 0.26)));
      put(novaGroup, `translate(${impactX} 0)`, novaOp.toFixed(3));
      put(novaOuter, `scale(${nSc.toFixed(3)})`, (novaOp * 0.95).toFixed(3));
      put(novaEclipse, `scale(${ecSc.toFixed(3)})`, (pulse(t, 0.615, 0.65, 0.74, 0.85) * 0.92).toFixed(3));
      coronaRays.forEach((ray, i) => {
        const deg = (i / rayCount) * 360 + (t - 0.61) * 18;
        ray.setAttribute('transform', `rotate(${deg.toFixed(1)}) scale(${(0.35 + nSc * 0.65).toFixed(2)} ${(lerp(1.4, 0.35, ramp(0.68, 0.90, t))).toFixed(2)})`);
      });
      light(back, impactX, 0, 380 * nSc * 0.6, 380 * nSc * 0.6, novaOp * 0.62, false);
      light(front, impactX, 0, 240 * novaOp, 240 * novaOp, novaOp * 0.92, true);
    } else {
      novaGroup.setAttribute('opacity', 0);
    }

    const impOp = pulse(t, 0.612, 0.635, 0.72, 0.86);
    put(impactStar, `translate(${impactX} 0) rotate(${(t * 20).toFixed(1)}) scale(${(310 * lerp(0.3, 1.55, impOp)).toFixed(1)})`, impOp.toFixed(3));

    shockRings.forEach((el, i) => {
      const q = (t - 0.618 - i * 0.036) / 0.27;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (36 + 680 * ez).toFixed(1));
      el.setAttribute('ry', (36 + 520 * ez).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.25 * 0.94).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.615 && t < 0.65 ? (0.72 * (1 - (t - 0.615) / 0.035)).toFixed(2) : 0);

    // Beat 5: 白金余晖星点
    const remOp = pulse(t, 0.84, 0.90, 0.95, 1);
    put(remnantDot, `translate(${impactX} 0) scale(${(62 * lerp(1.1, 0.35, ramp(0.84, 1, t))).toFixed(1)})`, (remOp * 0.9).toFixed(3));

    // Canvas 2D: 宇宙星辰闪烁
    const starEnv = env * (1 - pulse(t, 0.61, 0.64, 0.72, 0.80) * 0.75);
    stars.forEach((st) => {
      const tw = 0.45 + 0.55 * Math.sin(t * 14 + st.ph);
      light(back, st.x, st.y, st.r * 3.8, st.r * 3.8, starEnv * tw * 0.65, st.r > 2.2);
    });

    // 粒子：蓄能吸入光矢尖 → 星爆径向喷涌 → 铂金星尘缓落
    if (t >= 0.18 && t < 0.56) {
      const pull = ramp(0.18, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.44); i++) {
        const p = pool[i];
        const f = 1 - ((t * 2.2 + p.u) % 1);
        const r = 20 + f * 300;
        const x = bowX + 52 + p.c * r;
        const y = p.s * r * 0.82;
        spark(x, y, -p.c * 22, -p.s * 18, 0.85 + p.z * 1.8, pull * (1 - f) * 0.82, i % 3 === 0);
      }
    } else if (t >= 0.61 && t < 0.88) {
      const blast = pulse(t, 0.61, 0.65, 0.76, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const q = clamp((t - 0.61) / 0.27);
        const r = 32 + easeOutCubic(q) * (180 + p.v * 520);
        const x = impactX + p.c * r;
        const y = p.s * r;
        spark(x, y, p.c * 34, p.s * 34, 1.0 + p.z * 2.4, blast * 0.85, i % 2 === 0);
      }
    } else if (t >= 0.86) {
      const dust = pulse(t, 0.86, 0.90, 0.96, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = impactX + (p.u - 0.5) * 860;
        const y = (p.v - 0.5) * 520 + (t - 0.86) * 140;
        light(front, x, y, 2.5 + p.w * 4.5, 2.5 + p.w * 4.5, dust * 0.5, i % 2 === 0);
      }
    }
  });
}
