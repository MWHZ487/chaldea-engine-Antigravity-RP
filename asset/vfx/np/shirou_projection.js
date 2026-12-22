import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 009 · 卫宫士郎 · 投影·干将莫邪（Projection · Kanshou & Bakuya）
// 视觉方向：缺口被细密回路补齐，双刃交叉
// 五幕编排：
// 1. 0.00–0.18 蓝图暗场与结构坐标框锁定
// 2. 0.18–0.44 残缺双刃线框浮现，细密青金魔术回路顺着缺口逐段焊补成实体双刀
// 3. 0.44–0.56 悬停蓄势：双刃微颤，太极校准环锁合，刃脊扫过冷白高光
// 4. 0.56–0.78 交叉斩击高潮：干将莫邪斜劈交锁成炽烈 X 十字，锁步震屏与青金火星迸射
// 5. 0.78–1.00 余韵退场：蓝图细线解构为飘散光屑与渐隐十字准星
const defaults = {
  id: 'shirou_projection',
  mainColor: '#44C8FF',
  subColor: '#FFE49C',
  durationMs: 4400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutQuart = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 8 * u ** 4 : 1 - ((-2 * u + 2) ** 4) / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawShirou);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.45 && t < 0.56) amp = 1.6 * ramp(0.45, 0.56, t);
  else if (t >= 0.58 && t < 0.74) amp = 11.5 * (1 - (t - 0.58) / 0.16) ** 1.5;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 280) * 0.65 + Math.sin(t * 430 + 1.1) * 0.35) * amp,
    sy: (Math.cos(t * 240 + 0.4) * 0.6 + Math.sin(t * 365 + 2.3) * 0.4) * amp
  };
}

// 干将（阴·玄铁蓝刃）/ 莫邪（阳·白银金刃）分层矢量刀身，含缺口轮廓与精细回路层
function addTwinBlade(fx, parent, defs, prefix, isYang, main, sub) {
  const { add, group, path } = fx;
  const tag = isYang ? 'bakuya' : 'kanshou';

  const bodyGrad = add(defs, 'linearGradient', {
    id: `${prefix}-${tag}-body`, x1: 0, y1: 0, x2: 0, y2: 1
  });
  if (isYang) {
    for (const [o, c] of [[0, '#FFFFFF'], [0.42, '#EAE4D8'], [0.76, '#B8AE9E'], [1, '#7D7466']]) {
      add(bodyGrad, 'stop', { offset: o, 'stop-color': c });
    }
  } else {
    for (const [o, c] of [[0, '#7AA8C8'], [0.35, '#2E435A'], [0.72, '#162230'], [1, '#090F18']]) {
      add(bodyGrad, 'stop', { offset: o, 'stop-color': c });
    }
  }

  const edgeGrad = add(defs, 'linearGradient', {
    id: `${prefix}-${tag}-edge`, x1: 0, y1: 0, x2: 1, y2: 0
  });
  add(edgeGrad, 'stop', { offset: 0, 'stop-color': isYang ? sub : main, 'stop-opacity': 0.35 });
  add(edgeGrad, 'stop', { offset: 0.65, 'stop-color': '#FFFFFF', 'stop-opacity': 0.96 });
  add(edgeGrad, 'stop', { offset: 1, 'stop-color': isYang ? sub : main, 'stop-opacity': 0.85 });

  // 缺口遮罩：前段用 clipPath 呈现残缺刀身，随回路补齐慢慢展开完整区域
  const patchClip = add(defs, 'clipPath', { id: `${prefix}-${tag}-patch` });
  const patchPoly = add(patchClip, 'rect', { x: -290, y: -60, width: 580, height: 120, opacity: 1 });

  const bladeRoot = group(parent);

  // 1. 实心完整刀身轮廓（受缺口遮罩/不透明度推进）
  const bladeOuter = 'M-255 -6 L-238 -15 L-172 -18 Q-120 -34 -35 -36 Q95 -36 185 -19 Q238 -9 278 0 Q222 14 148 20 Q55 24 -40 16 Q-130 12 -175 18 L-238 14 L-255 6Z';
  const bladeSpine = 'M-212 -10 Q-118 -24 -28 -25 Q102 -25 224 -4 Q115 2 -32 4 Q-130 3 -206 1Z';
  const edgeLine = 'M-235 14 Q-130 12 -40 16 Q55 24 148 20 Q222 14 278 0';

  const solid = group(bladeRoot);
  path(solid, bladeOuter, { fill: `url(#${prefix}-${tag}-body)`, stroke: isYang ? '#FFF5D6' : '#8ADFFF', 'stroke-width': 1.25 });
  path(solid, bladeSpine, { fill: isYang ? '#FFFFFF' : '#5EA8DC', opacity: isYang ? 0.55 : 0.28 });
  path(solid, edgeLine, { stroke: `url(#${prefix}-${tag}-edge)`, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  // 刀柄缠绳与阴阳饰纹
  path(solid, 'M-252 -9 H-176 V9 H-252Z', { fill: isYang ? '#4D3C2E' : '#111A26', stroke: isYang ? sub : main, 'stroke-width': 1.1 });
  for (let i = 0; i < 6; i++) {
    const gx = -244 + i * 11;
    path(solid, `M${gx} -8 L${gx + 6} 8 M${gx + 6} -8 L${gx} 8`, { stroke: isYang ? '#F0D594' : '#59AEE8', 'stroke-width': 0.9, opacity: 0.72 });
  }
  // 刀铭细纹（鹤翼/干将莫邪弧纹）
  path(solid, 'M-110 -8 Q-45 -18 35 -12 Q115 -6 172 -1', { stroke: isYang ? '#C89D4A' : '#8DE2FF', 'stroke-width': 1.1, opacity: 0.65 });
  path(solid, 'M-92 2 Q-25 -4 52 2 Q118 7 156 5', { stroke: isYang ? '#FFFFFF' : '#AEEBFF', 'stroke-width': 0.85, opacity: 0.55 });

  // 2. 残缺线框层（显示明显缺口/缺齿，直观表现“缺口待补”）
  const wire = group(bladeRoot);
  const brokenSegments = [
    'M-252 -7 L-238 -15 L-172 -18 Q-128 -32 -78 -35',
    'M-18 -36 Q65 -35 128 -27',
    'M186 -19 Q238 -9 278 0 Q242 10 202 16',
    'M124 21 Q55 24 -20 18',
    'M-95 14 Q-145 14 -175 18 L-238 14 L-252 6'
  ];
  brokenSegments.forEach((d) => {
    path(wire, d, { stroke: main, 'stroke-width': 1.5, 'stroke-dasharray': '10 4', opacity: 0.9 });
  });
  // 3 处明显缺口锯齿边框（等待魔术回路织补）
  const notchPaths = [
    'M-78 -35 L-66 -12 L-54 -25 L-42 -8 L-30 -22 L-18 -36',
    'M128 -27 L142 -6 L154 -19 L166 -4 L186 -19',
    'M-20 18 L-38 2 L-56 11 L-74 -2 L-95 14'
  ];
  const notches = notchPaths.map((d) =>
    path(wire, d, { stroke: sub, 'stroke-width': 1.7, 'stroke-linejoin': 'round', opacity: 0.95 })
  );

  // 3. 细密投影回路焊补网（在缺口处交错爬行补全刀体）
  const circuitGroup = group(bladeRoot);
  const circuitDs = [
    'M-185 -16 L-152 -24 L-120 -18 L-92 -28 L-72 -12 L-46 -22 L-18 -30 L12 -18 L48 -28 L86 -18 L128 -22 L154 -6 L186 -16 L228 -4 L268 0',
    'M-162 12 L-124 2 L-92 12 L-64 0 L-38 12 L-12 2 L24 14 L68 8 L108 16 L156 12 L205 10 L252 2',
    'M-78 -35 L-70 -18 L-58 -28 L-48 -14 L-36 -26 L-24 -16 L-18 -36',
    'M128 -27 L138 -12 L150 -22 L162 -8 L174 -18 L186 -19',
    'M-20 18 L-32 4 L-44 12 L-58 0 L-72 10 L-84 2 L-95 14',
    'M-68 -16 H-28 M-52 -24 V-8 M136 -18 H176 M156 -22 V-4 M-82 6 H-34 M-58 -2 V14'
  ];
  const circuits = circuitDs.map((d, idx) => {
    const p = path(circuitGroup, d, {
      stroke: idx % 2 === 0 ? main : sub,
      'stroke-width': idx < 2 ? 1.55 : 1.25,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0.96
    });
    const len = 340;
    p.setAttribute('stroke-dasharray', `${len}`);
    p.setAttribute('stroke-dashoffset', `${len}`);
    return { el: p, len };
  });

  // 4. 补完瞬间的刀身白光扫刃高光
  const sheen = path(bladeRoot, 'M-220 -26 L-160 -26 L-200 26 L-260 26Z', {
    fill: '#FFFFFF', opacity: 0
  });

  return { bladeRoot, solid, wire, notches, circuitGroup, circuits, sheen, patchClip, patchPoly };
}

function drawShirou(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  // 背景径向蓝图暗场
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '72%' });
  for (const [o, c, a] of [[0, '#10243C', 0.28], [0.58, '#081222', 0.62], [1, '#02060E', 0.90]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 蓝图坐标网格与投影框角标
  const grid = group(root);
  for (let gx = -540; gx <= 540; gx += 90) {
    path(grid, `M${gx} -300 V300`, { stroke: main, 'stroke-width': gx === 0 ? 1.1 : 0.6, opacity: gx === 0 ? 0.45 : 0.16 });
  }
  for (let gy = -270; gy <= 270; gy += 90) {
    path(grid, `M-580 ${gy} H580`, { stroke: main, 'stroke-width': gy === 0 ? 1.1 : 0.6, opacity: gy === 0 ? 0.45 : 0.16 });
  }
  const frameBrackets = group(root);
  const corners = [[-460, -240, 1, 1], [460, -240, -1, 1], [-460, 240, 1, -1], [460, 240, -1, -1]];
  corners.forEach(([x, y, sx, sy]) => {
    path(frameBrackets, `M${x} ${y + 38 * sy} V${y} H${x + 56 * sx}`, {
      stroke: sub, 'stroke-width': 2.0, opacity: 0.78
    });
  });

  // 中心双环太极校准盘
  const reticle = group(root);
  ring(reticle, 198, main, 1.4, '24 10 4 10');
  ring(reticle, 162, sub, 1.0, '6 8');
  ring(reticle, 98, main, 1.6);
  path(reticle, 'M-220 0 H-125 M125 0 H220 M0 -220 V-125 M0 125 V220', {
    stroke: sub, 'stroke-width': 1.25, opacity: 0.72
  });

  // 双刃组：干将（左斜上）+ 莫邪（右斜上）
  const kanshou = addTwinBlade(fx, root, defs, prefix, false, main, sub);
  const bakuya = addTwinBlade(fx, root, defs, prefix, true, main, sub);

  // 交叉斩击弧光带
  const slashGroup = group(root);
  const slashA = path(slashGroup, 'M-460 285 Q-40 -10 460 -285 Q80 25 -460 285Z', { fill: main, opacity: 0 });
  const slashB = path(slashGroup, 'M460 285 Q40 -10 -460 -285 Q-80 25 460 285Z', { fill: sub, opacity: 0 });
  const slashCoreA = path(slashGroup, 'M-495 305 L495 -305', { stroke: '#FFFFFF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0 });
  const slashCoreB = path(slashGroup, 'M495 305 L-495 -305', { stroke: '#FFFFFF', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0 });

  // 交锁星芒与爆裂光晕
  const crossHalo = halo(root, 185, 185, 0);
  const crossStar = glint(root, 0, 0, 220, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FAFF', opacity: 0 });

  const rand = randomSource((opts.seed ?? 9) + 109);
  const circuitMotes = Array.from({ length: 28 }, () => ({
    ang: rand() * tau,
    dist: 60 + rand() * 340,
    spd: 0.4 + rand() * 0.9,
    warm: rand() > 0.45,
    size: 1.5 + rand() * 2.8
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.1, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 蓝图网格随实体完成逐渐淡出
    const gridOp = pulse(t, 0.02, 0.14, 0.48, 0.72);
    put(grid, `scale(${lerp(0.96, 1.0, ramp(0, 0.22, t))})`, gridOp);
    put(frameBrackets, `scale(${lerp(1.08, 1.0, easeOutCubic(clamp(t / 0.18)))})`, pulse(t, 0.02, 0.14, 0.56, 0.78));

    // 太极准星在悬停锁合期收紧
    const retOp = pulse(t, 0.08, 0.22, 0.76, 0.92);
    const retSc = lerp(1.18, 0.92, ramp(0.42, 0.56, t)) + 0.38 * pulse(t, 0.58, 0.62, 0.72, 0.86);
    put(reticle, `rotate(${t * 48}) scale(${retSc})`, retOp * 0.78);

    // 回路焊补推进：0.16 → 0.44 逐段补齐缺口
    const wireBuild = easeOutCubic(clamp((t - 0.12) / 0.14));
    const stitch = easeInOutQuart(clamp((t - 0.19) / 0.25));
    const solidFill = ramp(0.32, 0.48, t) * (1 - ramp(0.84, 0.98, t));

    // 双刃姿态：
    // 1. 平行错开展示缺口与焊补过程
    // 2. 0.44–0.56 拉开蓄势微颤
    // 3. 0.56–0.62 疾速交叉斩击并锁死 X 型！
    // 4. 0.78–1.00 缓缓错开解构
    const holdTremor = (t >= 0.44 && t < 0.56) ? Math.sin(t * 210) * 1.8 * ramp(0.44, 0.55, t) : 0;
    const crossIn = easeOutCubic(clamp((t - 0.54) / 0.075));
    const windUp = ramp(0.44, 0.54, t) * (1 - crossIn);
    const exitDrift = ramp(0.78, 1.0, t);

    // 干将（左上/左下斜斩）
    const kX = lerp(-40, -145, windUp) + lerp(0, 48, crossIn) - 36 * exitDrift + holdTremor;
    const kY = lerp(-128, -42, windUp) + lerp(0, 128, crossIn) + 18 * exitDrift;
    const kRot = lerp(0, -18, windUp) + lerp(0, -34, crossIn) - 6 * exitDrift;
    const kSc = lerp(0.92, 1.06, crossIn) * lerp(1, 0.94, exitDrift);

    // 莫邪（右下/右上斜斩）
    const bX = lerp(40, 145, windUp) + lerp(0, -48, crossIn) + 36 * exitDrift - holdTremor;
    const bY = lerp(128, 42, windUp) + lerp(0, -128, crossIn) - 18 * exitDrift;
    const bRot = lerp(180, 198, windUp) + lerp(0, 34, crossIn) + 6 * exitDrift;
    const bSc = lerp(0.92, 1.06, crossIn) * lerp(1, 0.94, exitDrift);

    put(kanshou.bladeRoot, `translate(${kX} ${kY}) rotate(${kRot}) scale(${kSc})`, env);
    put(bakuya.bladeRoot, `translate(${bX} ${bY}) rotate(${bRot}) scale(${bSc})`, env);

    const sheenPos = lerp(-140, 420, clamp((t - 0.43) / 0.14));
    const sheenOp = pulse(t, 0.43, 0.46, 0.53, 0.58) * 0.78;

    [kanshou, bakuya].forEach((b) => {
      b.solid.setAttribute('opacity', solidFill);
      b.wire.setAttribute('opacity', wireBuild * (1 - ramp(0.42, 0.52, t)));
      b.notches.forEach((n) => n.setAttribute('opacity', wireBuild * (1 - ramp(0.36, 0.46, t))));
      b.circuits.forEach(({ el, len }, idx) => {
        const local = clamp((stitch - idx * 0.08) / 0.62);
        el.setAttribute('stroke-dashoffset', `${(1 - local) * len}`);
        el.setAttribute('opacity', pulse(t, 0.18, 0.24, 0.47, 0.58) * 0.95);
      });
      put(b.sheen, `translate(${sheenPos} 0)`, sheenOp);
    });

    // 第四幕：X 交叉斩击高潮
    const clashPow = pulse(t, 0.57, 0.595, 0.70, 0.84);
    const clashSnap = easeOutCubic(clamp((t - 0.57) / 0.05));
    slashA.setAttribute('opacity', clashPow * 0.68);
    slashB.setAttribute('opacity', clashPow * 0.68);
    put(slashA, `scale(${lerp(0.25, 1.08, clashSnap)})`);
    put(slashB, `scale(${lerp(0.25, 1.08, clashSnap)})`);
    slashCoreA.setAttribute('opacity', pulse(t, 0.57, 0.585, 0.65, 0.76) * 0.96);
    slashCoreB.setAttribute('opacity', pulse(t, 0.57, 0.585, 0.65, 0.76) * 0.96);
    crossHalo.setAttribute('opacity', clashPow * 0.85);
    put(crossStar, `rotate(${t * 50}) scale(${220 * lerp(0.1, 1.45, pulse(t, 0.57, 0.60, 0.66, 0.80))})`, clashPow);
    flash.setAttribute('opacity', (t >= 0.575 && t < 0.605) ? 0.44 * (1 - (t - 0.575) / 0.03) : 0);

    // Canvas 2D：回路焊接电弧与 X 交点迸射火星
    if (stitch > 0.02 && t < 0.54) {
      const weldAlpha = pulse(t, 0.19, 0.26, 0.44, 0.53);
      for (let i = 0; i < 6; i++) {
        const ang = t * 14 + i * (tau / 6);
        const wx = (i % 2 === 0 ? -52 : 154) + Math.cos(ang) * 18;
        const wy = (i % 2 === 0 ? -128 - 18 : 128 + 12) + Math.sin(ang) * 10;
        light(front, wx, wy, 22, 22, weldAlpha * 0.58, i % 2 === 1);
      }
      for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
        const p = pool[i];
        const q = (p.u + t * 2.1) % 1;
        const px = lerp(-360, 360, q);
        const py = (p.v - 0.5) * 320;
        spark(px, py, -18, 0, 0.9 + p.z * 1.4, weldAlpha * 0.52, p.w > 0.55);
      }
    }

    if (clashPow > 0.04) {
      const qBurst = clamp((t - 0.575) / 0.24);
      // 交叉双刃激波椭圆环
      front.save();
      front.strokeStyle = main;
      front.lineWidth = Math.max(0.8, 5.5 * (1 - qBurst));
      front.globalAlpha = clashPow * 0.88;
      front.beginPath();
      front.ellipse(0, 0, 40 + qBurst * 460, 26 + qBurst * 290, 0, 0, tau);
      front.stroke();
      front.strokeStyle = sub;
      front.lineWidth = Math.max(0.6, 3.0 * (1 - qBurst));
      front.beginPath();
      front.ellipse(0, 0, 20 + qBurst * 320, 14 + qBurst * 210, 0, 0, tau);
      front.stroke();
      front.restore();

      light(front, 0, 0, 160 + qBurst * 120, 160 + qBurst * 120, clashPow * 0.72, true);
      for (let i = 0; i < Math.floor(pool.length * 0.72); i++) {
        const p = pool[i];
        const speed = 130 + p.v * 520;
        const dist = speed * easeOutCubic(qBurst);
        const vx = p.c * dist;
        const vy = p.s * dist * 0.78;
        spark(vx, vy, -p.c * (18 + p.w * 48), -p.s * (14 + p.w * 36), 1.1 + p.z * 2.3, (1 - qBurst * 0.85) * clashPow, i % 3 !== 0);
      }
    }

    // 余韵飘散结构光尘
    const dustOp = pulse(t, 0.70, 0.80, 0.90, 1.0);
    if (dustOp > 0.02) {
      circuitMotes.forEach((m) => {
        const d = m.dist + (t - 0.7) * 90 * m.spd;
        const mx = Math.cos(m.ang) * d;
        const my = Math.sin(m.ang) * d * 0.65 - (t - 0.7) * 35;
        light(back, mx, my, m.size * 3.5, m.size * 3.5, dustOp * 0.6, m.warm);
      });
    }
  });
  return pass;
}
