import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 048 · 天草四郎 · 双腕·零次集束（Twin Arm - Big Crunch）
// 6.2s 五拍编排：两环向内错位叠成空心球面
// 1. 0.00–0.20 漆黑救济星海：深靛虚空降临，左右对称错位浮现左腕/右腕双圣环（靛紫星轨环 + 银白十字环）
// 2. 0.20–0.44 两环向内错位叠成空心球面：两环沿倾斜椭圆轨道相向平移并错位交叠，构筑成旋转的 3D 线框空心球面，中央吞噬出漆黑零次空洞
// 3. 0.44–0.52 引力死寂凝缩：星尘被径向吸向球面边缘，白蓝事件视界细边锐利闪烁
// 4. 0.52–0.80 零次集束坍缩与反演爆闪：空心球面猛然坍缩为炽白奇点，紧接十字圣芒与相对论透镜光环炸开，深沉锁步震屏
// 5. 0.80–1.00 圣痕余波：淡薄双环悄然分离消散，仅余一缕清冷银白光圈
const defaults = {
  id: 'amakusa_twin_arm',
  mainColor: '#6B5BFF',
  subColor: '#F4F6FF',
  durationMs: 6200
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeInQuart = (x) => clamp(x) ** 4;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAmakusa);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.53) {
    amp = 3.2 * ramp(0.46, 0.53, t);
  } else if (t >= 0.53 && t < 0.74) {
    amp = 15.5 * (1 - (t - 0.53) / 0.21) ** 1.38;
  } else if (t >= 0.74 && t < 0.84) {
    amp = 2.6 * (1 - ramp(0.74, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.6 + Math.cos(t * 404 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 228 + 1.1) * 0.6 + Math.sin(t * 360 + 2.2) * 0.4) * amp
  };
}

// 绘制单座圣环组（包含外刻线环、内虚线环、斜倾十字星标）
function buildSacredRing(fx, parent, radius, color, accent, tiltDeg) {
  const { group, add, path } = fx;
  const g = group(parent, `rotate(${tiltDeg})`);
  add(g, 'circle', { r: radius, stroke: color, 'stroke-width': 3.2, opacity: 0.94 });
  add(g, 'circle', { r: radius - 14, stroke: accent, 'stroke-width': 1.4, 'stroke-dasharray': '16 8', opacity: 0.78 });
  add(g, 'circle', { r: radius + 11, stroke: accent, 'stroke-width': 1.0, 'stroke-dasharray': '4 12', opacity: 0.62 });
  // 四个圣十字节点
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * tau;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    path(g, `M${(x - 10).toFixed(1)} ${y.toFixed(1)} L${(x + 10).toFixed(1)} ${y.toFixed(1)} M${x.toFixed(1)} ${(y - 10).toFixed(1)} L${x.toFixed(1)} ${(y + 10).toFixed(1)}`, {
      stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0.9
    });
  }
  return g;
}

function drawAmakusa(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 深靛零次虚空背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '76%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#1B1650', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#0A0826', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#03020B', 'stop-opacity': 0.98 });

  // 事件视界空心球面渐变
  const voidGrad = add(defs, 'radialGradient', { id: `${prefix}-void`, cx: '50%', cy: '50%', r: '50%' });
  add(voidGrad, 'stop', { offset: '0%', 'stop-color': '#020108', 'stop-opacity': 0.98 });
  add(voidGrad, 'stop', { offset: '78%', 'stop-color': '#050317', 'stop-opacity': 0.92 });
  add(voidGrad, 'stop', { offset: '93%', 'stop-color': main, 'stop-opacity': 0.58 });
  add(voidGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  const sphereHalo = halo(root, 320, 320, 0);

  // Beat 2: 错位叠合后显现的 3D 空心球面经纬网格（由两环重叠催生！）
  const cageGroup = group(root);
  const sphereR = 168;
  // 经线椭圆
  const meridians = [-0.82, -0.46, 0, 0.46, 0.82].map((f, i) =>
    add(cageGroup, 'ellipse', {
      rx: Math.max(8, Math.abs(f) * sphereR).toFixed(1),
      ry: sphereR,
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': 1.4,
      opacity: 0.72
    })
  );
  // 纬线椭圆
  [-92, -46, 0, 46, 92].forEach((yy, i) => {
    const rx = Math.sqrt(Math.max(0, sphereR * sphereR - yy * yy));
    add(cageGroup, 'ellipse', {
      cy: yy,
      rx: rx.toFixed(1),
      ry: (rx * 0.24).toFixed(1),
      stroke: i === 2 ? '#FFFFFF' : main,
      'stroke-width': i === 2 ? 2.0 : 1.2,
      'stroke-dasharray': i === 2 ? 'none' : '12 8',
      opacity: 0.68
    });
  });

  // 漆黑零次空心核
  const coreVoid = add(root, 'circle', { r: 102, fill: `url(#${prefix}-void)`, opacity: 0 });
  const eventRim = add(root, 'circle', { r: 102, stroke: '#FFFFFF', 'stroke-width': 2.4, opacity: 0 });

  // Beat 1-2: 左右双腕圣环（向内错位叠成空心球面！）
  const ringLeft = buildSacredRing(fx, root, sphereR, main, sub, -24);
  const ringRight = buildSacredRing(fx, root, sphereR, sub, main, 24);
  // 额外错位副倾斜环增强球面体积感
  const ringTiltA = add(root, 'ellipse', { rx: sphereR, ry: 58, stroke: main, 'stroke-width': 2.4, opacity: 0 });
  const ringTiltB = add(root, 'ellipse', { rx: sphereR, ry: 58, stroke: sub, 'stroke-width': 2.0, opacity: 0 });

  // Beat 4: 零次爆闪十字圣芒与相对论透镜冲击环
  const crossGroup = group(root);
  path(crossGroup, 'M-640 -4 L640 -4 L640 4 L-640 4Z', { fill: '#FFFFFF', opacity: 0.96 });
  path(crossGroup, 'M-640 -14 L640 -14 L640 14 L-640 14Z', { fill: main, opacity: 0.56 });
  path(crossGroup, 'M-4 -420 L4 -420 L4 420 L-4 420Z', { fill: '#FFFFFF', opacity: 0.96 });
  path(crossGroup, 'M-14 -420 L14 -420 L14 420 L-14 420Z', { fill: main, opacity: 0.56 });

  const shockRings = [0, 1, 2, 3].map((i) =>
    add(root, 'circle', {
      r: 40,
      stroke: i % 2 === 0 ? '#FFFFFF' : main,
      'stroke-width': 5.0 - i * 0.9,
      opacity: 0
    })
  );

  const centerStar = glint(root, 0, 0, 235, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0EEFF', opacity: 0 });

  // Beat 5: 冷静残环
  const faintRing = add(root, 'circle', { r: 156, stroke: sub, 'stroke-width': 1.2, 'stroke-dasharray': '14 10', opacity: 0 });

  const rand = randomSource((opts.seed ?? 48) + 997);
  const lensDots = Array.from({ length: 48 }, () => ({
    a: rand() * tau,
    r: 130 + rand() * 340,
    spd: 0.55 + rand() * 1.1
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // Beat 1-2: 两环向内错位叠成空心球面
    const mergeQ = easeInOutCubic(clamp((t - 0.18) / 0.25));
    const crunchQ = easeInQuart(clamp((t - 0.49) / 0.045));
    const reboundQ = easeOutCubic(clamp((t - 0.535) / 0.28));
    const splitOutQ = easeInOutCubic(clamp((t - 0.78) / 0.20));

    let sepX = lerp(310, 0, mergeQ);
    let sepY = lerp(36, 0, mergeQ);
    if (t >= 0.78) {
      sepX = lerp(0, 145, splitOutQ);
      sepY = lerp(0, 22, splitOutQ);
    }

    const ringScale = lerp(1.0, 0.06, crunchQ) * (t >= 0.535 ? lerp(0.06, 1.48, reboundQ) : 1);
    const ringOp = pulse(t, 0.04, 0.16, 0.82, 0.96) * (1 - 0.45 * pulse(t, 0.54, 0.62, 0.70, 0.78));

    // 两环在中心略带 3D 透视旋转角错位叠合
    const tiltL = -24 + t * 52;
    const tiltR = 24 - t * 52;
    const squishL = lerp(1.0, 0.42, mergeQ * 0.65);
    const squishR = lerp(1.0, 0.42, mergeQ * 0.65);

    put(ringLeft, `translate(${(-sepX).toFixed(1)} ${(-sepY).toFixed(1)}) rotate(${tiltL.toFixed(1)}) scale(${(ringScale * squishL).toFixed(3)} ${ringScale.toFixed(3)})`, ringOp.toFixed(3));
    put(ringRight, `translate(${sepX.toFixed(1)} ${sepY.toFixed(1)}) rotate(${tiltR.toFixed(1)}) scale(${ringScale.toFixed(3)} ${(ringScale * squishR).toFixed(3)})`, ringOp.toFixed(3));

    const tiltOp = pulse(t, 0.28, 0.42, 0.52, 0.58);
    put(ringTiltA, `rotate(${(32 + t * 40).toFixed(1)}) scale(${ringScale.toFixed(3)})`, (tiltOp * 0.86).toFixed(2));
    put(ringTiltB, `rotate(${(-32 - t * 40).toFixed(1)}) scale(${ringScale.toFixed(3)})`, (tiltOp * 0.82).toFixed(2));

    // 空心球面线框与零次黑洞核
    const cageOp = pulse(t, 0.30, 0.44, 0.52, 0.56);
    const cageSc = lerp(0.84, 1.04, mergeQ) * lerp(1.0, 0.04, crunchQ);
    put(cageGroup, `rotate(${(t * 28).toFixed(1)}) scale(${cageSc.toFixed(3)})`, (cageOp * 0.92).toFixed(2));
    meridians.forEach((m, i) => {
      const f = Math.sin(t * 2.2 + i * 0.65);
      m.setAttribute('rx', Math.max(4, Math.abs(f) * sphereR).toFixed(1));
    });

    const voidOp = pulse(t, 0.28, 0.44, 0.52, 0.55);
    const voidSc = lerp(0.35, 1.08, ramp(0.28, 0.48, t)) * lerp(1.0, 0.08, crunchQ);
    put(coreVoid, `scale(${voidSc.toFixed(3)})`, voidOp.toFixed(2));
    put(eventRim, `scale(${voidSc.toFixed(3)})`, (voidOp * (0.72 + 0.28 * Math.sin(t * 95))).toFixed(2));
    sphereHalo.setAttribute('opacity', (pulse(t, 0.22, 0.48, 0.72, 0.88) * 0.82).toFixed(2));

    // Beat 4: 零次 Big Crunch 十字圣芒与爆震环
    const burstOp = pulse(t, 0.53, 0.555, 0.70, 0.84);
    if (burstOp > 0.01) {
      put(crossGroup, `scale(${lerp(0.2, 1.15, reboundQ).toFixed(3)})`, (burstOp * 0.94).toFixed(2));
      light(front, 0, 0, 380 * burstOp, 380 * burstOp, burstOp * 0.92, true);
    } else {
      crossGroup.setAttribute('opacity', 0);
    }

    const starOp = pulse(t, 0.49, 0.54, 0.64, 0.78);
    put(centerStar, `scale(${lerp(0.2, 1.72, starOp).toFixed(2)}) rotate(${t * 26})`, starOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.53 && t < 0.562 ? (0.72 * (1 - (t - 0.53) / 0.032)).toFixed(2) : 0);

    shockRings.forEach((el, i) => {
      const q = (t - 0.535 - i * 0.048) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      el.setAttribute('r', (28 + 640 * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.92).toFixed(3));
    });

    // Beat 5: 清冷银白残环
    const fOp = pulse(t, 0.78, 0.84, 0.93, 1);
    put(faintRing, `rotate(${(-t * 16).toFixed(1)})`, (fOp * 0.72).toFixed(2));

    // 引力吸聚星流（Beat 2-3）与爆发星海（Beat 4）
    if (t >= 0.18 && t < 0.53) {
      const pull = ramp(0.18, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.44); i++) {
        const p = pool[i];
        const f = 1 - ((t * 1.9 + p.u) % 1);
        const r = 90 + f * 390;
        const twist = p.a + (1 - f) * 0.7;
        const x = Math.cos(twist) * r * 1.25;
        const y = Math.sin(twist) * r * 0.85;
        spark(x, y, -Math.cos(twist) * 26, -Math.sin(twist) * 20, 1.0 + p.z * 1.8, pull * (1 - f) * 0.8, i % 3 === 0);
      }
      lensDots.forEach((d, i) => {
        const ang = d.a + t * d.spd;
        const rr = d.r * lerp(1.0, 0.58, pull);
        light(front, Math.cos(ang) * rr * 1.2, Math.sin(ang) * rr * 0.78, 4.2, 4.2, pull * 0.52, i % 2 === 0);
      });
    } else if (t >= 0.53 && t < 0.86) {
      const bp = pulse(t, 0.53, 0.57, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const dist = ((t - 0.53) * 1450 + p.u * 420) % 860;
        spark(p.c * dist * 1.2, p.s * dist * 0.85, -p.c * (26 + p.w * 52), -p.s * (20 + p.w * 38), 1.1 + p.z * 2.2, bp * 0.84, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const emb = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.18); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1100;
        const y = (p.v - 0.5) * 520;
        light(front, x, y, 2.8 + p.w * 4.5, 2.8 + p.w * 4.5, emb * 0.42, i % 2 === 0);
      }
    }
  });
}
