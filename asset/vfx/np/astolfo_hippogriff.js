import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 032 · 阿斯托尔福 · 不复此世的幻马（Hippogriff）
// 5.0s 幻兽跃迁突袭演出：高速俯冲在中段整段消隐
// 1. 0.00–0.20 幻夜星幕：玫瑰靛夜空浮现弯月与双十字星芒，左上角显现入口星阵。
// 2. 0.20–0.38 幻马现身：精雕多层 SVG 骏鹰剪影（展翼羽翅、鹰首冠羽、骏马后躯、流光尾羽）凌空凝姿。
// 3. 0.38–0.43 俯冲前兆：双翼收束一瞬，星光锁环咬合，爪锋闪烁尖锐玫瑰冰白耀斑。
// 4. 0.43–0.79 中段整段消隐的高速俯冲：
//    · 0.43–0.53 自左上撕开星轨极速俯冲至裂隙左端 (-135, 35)
//    · 0.53–0.65 【整段消隐】！躯体于空间折射裂口中彻底消失，中段留出诡异静默断层与碎镜折射尘
//    · 0.65–0.79 自右下裂口 (+165, 115) 骤然再现轰出音爆锥并掠出天际，锁步震屏！
// 5. 0.79–1.00 残羽余痕：入口与出口两段细微裂隙渐暗，玫瑰粉与冰蓝幻羽缓缓飘落。

const defaults = {
  id: 'astolfo_hippogriff',
  mainColor: '#FF86B8',
  subColor: '#D9EEFF',
  durationMs: 5000
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInQuart = (x) => clamp(x) ** 4;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawHippogriff);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.43 && t < 0.51) amp = 5.5 * (1 - (t - 0.43) / 0.08);
  else if (t >= 0.65 && t < 0.78) amp = 14.5 * (1 - (t - 0.65) / 0.13) ** 1.45;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 295) * 0.64 + Math.cos(t * 462 + 0.8) * 0.36) * amp,
    sy: (Math.cos(t * 244 + 0.5) * 0.56 + Math.sin(t * 392 + 1.9) * 0.44) * amp
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const mkGrad = (name, tag, attrs, stops) => {
    const id = `${prefix}-${name}`;
    const g = add(defs, tag, { id, ...attrs });
    for (const [offset, color, opacity = 1] of stops) {
      add(g, 'stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
    }
    return `url(#${id})`;
  };
  return {
    sky: mkGrad('sky', 'radialGradient', { cx: '26%', cy: '24%', r: '92%' }, [
      [0, '#36193A', 0.88],
      [0.45, '#131730', 0.90],
      [1, '#040610', 0.95]
    ]),
    body: mkGrad('body', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
      [0, '#FFFFFF'],
      [0.42, sub],
      [0.82, main],
      [1, '#702E63']
    ]),
    wing: mkGrad('wing', 'linearGradient', { x1: 0, y1: 0, x2: 0.9, y2: 1 }, [
      [0, '#FFFFFF'],
      [0.35, '#FDE3F0'],
      [0.72, main],
      [1, '#582B5A']
    ]),
    trail: mkGrad('trail', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, main, 0],
      [0.25, main, 0.85],
      [0.75, sub, 0.95],
      [1, '#FFFFFF', 1]
    ])
  };
}

// 精雕骏鹰 Hippogriff 剪影（局部坐标：原点在胸腔重心，朝右下 +X）
function buildHippogriffSprite(fx, parent, paints, main, sub) {
  const { group, add, path, halo } = fx;
  const g = group(parent);

  const aura = group(g);
  halo(aura, 128, 72, 0.62);

  // 远翼
  const backWing = path(g,
    'M-18 -14 C-52 -78 -118 -110 -168 -96 C-136 -66 -122 -52 -106 -42 C-128 -36 -140 -26 -146 -18 C-102 -12 -64 -4 -22 6 Z',
    { fill: '#8B4A7E', stroke: sub, 'stroke-width': 1.2, opacity: 0.82 }
  );

  // 骏马后躯与奔跃后腿、飘逸长尾
  path(g,
    'M-68 18 C-104 12 -142 30 -166 56 C-132 48 -98 38 -62 34 Z',
    { fill: paints.wing, stroke: '#FFFFFF', 'stroke-width': 1.0 }
  );
  path(g,
    'M-76 6 L-124 22 L-108 32 L-72 22 L-38 28 C-12 30 22 24 44 8 C56 -2 62 -16 48 -24 C22 -28 -26 -24 -76 6 Z',
    { fill: paints.body, stroke: '#FFFFFF', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }
  );
  // 俯冲前鹰爪
  path(g, 'M36 6 L72 26 L88 22 M64 22 L76 36 M28 12 L58 34 L72 32', {
    stroke: '#FFF4F9', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  });

  // 昂首鹰颈与冠羽喙部
  path(g,
    'M38 -18 C62 -38 82 -44 102 -36 C92 -28 84 -24 94 -18 C76 -14 58 -6 46 8 Z',
    { fill: '#FFFFFF', stroke: main, 'stroke-width': 1.3 }
  );
  // 锐利喙部
  path(g, 'M98 -35 L122 -24 L98 -22 Z', { fill: '#FFD1E6', stroke: main, 'stroke-width': 1.0 });
  // 眼芒
  add(g, 'circle', { cx: 88, cy: -29, r: 2.3, fill: main });

  // 近翼（层次羽尖）
  const frontWing = path(g,
    'M-4 -10 C-28 -86 -92 -128 -164 -116 C-126 -86 -104 -70 -84 -54 C-116 -52 -136 -44 -150 -34 C-112 -24 -86 -16 -64 -8 C-92 0 -106 8 -114 14 C-74 12 -32 8 2 2 Z',
    { fill: paints.wing, stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }
  );
  // 翼面高光羽线
  path(g, 'M-18 -20 C-56 -66 -98 -88 -140 -98 M-24 -12 C-66 -40 -104 -46 -130 -34 M-22 -4 C-58 -16 -84 -10 -102 4', {
    stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.72
  });

  return { g, aura, backWing, frontWing };
}

function drawHippogriff(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 左上入场弯月星阵
  const moonSeal = group(root);
  put(moonSeal, 'translate(-445 -185)');
  add(moonSeal, 'circle', { r: 84, stroke: sub, 'stroke-width': 1.5, 'stroke-dasharray': '14 8', opacity: 0.75 });
  path(moonSeal, 'M10 -52 A52 52 0 1 0 10 52 A38 46 0 1 1 10 -52 Z', { fill: sub, opacity: 0.28, stroke: '#FFFFFF', 'stroke-width': 1.2 });

  // 第一段俯冲尾迹（左上 → 中段裂隙左端 -130, 32）
  const seg1 = group(root);
  const seg1Ribbon = path(seg1, 'M-565 -265 L-130 32', {
    stroke: paints.trail, 'stroke-width': 26, 'stroke-linecap': 'round'
  });
  const seg1Core = path(seg1, 'M-565 -265 L-130 32', {
    stroke: '#FFFFFF', 'stroke-width': 5.5, 'stroke-linecap': 'round'
  });

  // 第二段再现尾迹（中段裂隙右端 +165, 118 → 右下出屏 +660, 295）
  const seg2 = group(root);
  const seg2Ribbon = path(seg2, 'M165 118 L660 286', {
    stroke: paints.trail, 'stroke-width': 32, 'stroke-linecap': 'round'
  });
  const seg2Core = path(seg2, 'M165 118 L660 286', {
    stroke: '#FFFFFF', 'stroke-width': 6.5, 'stroke-linecap': 'round'
  });

  // 中段消隐裂隙框架（两条斜向空间断层线，中间是彻底的“不存在断层”！）
  const riftIn = group(root);
  put(riftIn, 'translate(-130 32) rotate(-24)');
  add(riftIn, 'ellipse', { rx: 14, ry: 72, stroke: sub, 'stroke-width': 2.4, fill: 'rgba(255,134,184,0.18)' });
  add(riftIn, 'ellipse', { rx: 6, ry: 48, stroke: '#FFFFFF', 'stroke-width': 1.6 });

  const riftOut = group(root);
  put(riftOut, 'translate(165 118) rotate(-24)');
  add(riftOut, 'ellipse', { rx: 18, ry: 88, stroke: main, 'stroke-width': 2.8, fill: 'rgba(217,238,255,0.2)' });
  add(riftOut, 'ellipse', { rx: 8, ry: 58, stroke: '#FFFFFF', 'stroke-width': 2.0 });

  // 幻马本体
  const beast = buildHippogriffSprite(fx, root, paints, main, sub);

  const vanishGlint = glint(root, -130, 32, 128, sub);
  const reappearGlint = glint(root, 165, 118, 185, '#FFFFFF');
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF0F7', opacity: 0 });

  const rand = randomSource((opts.seed ?? 32) + 888);
  const feathers = Array.from({ length: 34 }, (_, i) => ({
    seg: i < 16 ? 1 : 2,
    u: rand(),
    spread: (rand() - 0.5) * 90,
    driftX: (rand() - 0.5) * 90,
    driftY: 40 + rand() * 140,
    size: 5 + rand() * 9,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 4
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.87, 1);
    sky.setAttribute('opacity', env);

    const moonOp = pulse(t, 0.02, 0.18, 0.62, 0.82);
    put(moonSeal, `translate(-445 -185) rotate(${t * 16}) scale(${lerp(0.8, 1.04, ramp(0.02, 0.25, t))})`, moonOp * 0.86);

    // 幻马关键轨迹：现身悬停 → 俯冲进左裂隙 → 【0.53–0.65 完全消隐】 → 右裂隙爆出离屏
    let bx = -425, by = -180, bRot = 28, bScale = 1, bOp = 0;
    if (t < 0.43) {
      const enter = easeOutCubic(clamp((t - 0.12) / 0.22));
      bx = lerp(-540, -425, enter);
      by = lerp(-245, -180, enter) + Math.sin(t * 24) * 6 * (1 - ramp(0.37, 0.43, t));
      bRot = lerp(18, 30, ramp(0.36, 0.43, t));
      bScale = lerp(0.75, 1.0, enter);
      bOp = ramp(0.12, 0.26, t);
    } else if (t < 0.53) {
      const q = easeInQuart((t - 0.43) / 0.10);
      bx = lerp(-425, -130, q);
      by = lerp(-180, 32, q);
      bRot = 34;
      bScale = lerp(1.0, 0.72, q);
      bOp = 1 - ramp(0.505, 0.53, t); // 急剧隐没进裂隙！
    } else if (t < 0.65) {
      // 中段整段彻底消隐！
      bOp = 0;
    } else if (t < 0.80) {
      const q = easeOutCubic((t - 0.65) / 0.14);
      bx = lerp(165, 760, q);
      by = lerp(118, 315, q);
      bRot = 19;
      bScale = lerp(1.18, 1.05, q);
      bOp = ramp(0.65, 0.665, t) * (1 - ramp(0.75, 0.80, t));
    }
    const wingFlap = t < 0.43 ? Math.sin(t * 28) * 10 : -12;
    put(beast.frontWing, `rotate(${wingFlap})`);
    put(beast.backWing, `rotate(${-wingFlap * 0.65})`);
    put(beast.g, `translate(${bx} ${by}) rotate(${bRot}) scale(${bScale})`, bOp);

    // 入口/出口两段光轨（中段保持纯净空白！）
    const s1Op = pulse(t, 0.43, 0.47, 0.78, 0.94);
    seg1.setAttribute('opacity', s1Op);
    seg1Ribbon.setAttribute('stroke-width', (24 * (1 - ramp(0.56, 0.92, t)) + 2).toFixed(1));
    seg1Core.setAttribute('stroke-width', (5.5 * (1 - ramp(0.56, 0.92, t)) + 0.8).toFixed(1));

    const s2Op = pulse(t, 0.65, 0.67, 0.82, 0.96);
    seg2.setAttribute('opacity', s2Op);
    seg2Ribbon.setAttribute('stroke-width', (32 * (1 - ramp(0.72, 0.96, t)) + 2).toFixed(1));
    seg2Core.setAttribute('stroke-width', (6.5 * (1 - ramp(0.72, 0.96, t)) + 0.9).toFixed(1));

    // 两端空间裂口
    const riOp = pulse(t, 0.49, 0.53, 0.67, 0.80);
    put(riftIn, `translate(-130 32) rotate(-24) scale(${lerp(0.5, 1.15, ramp(0.49, 0.54, t))})`, riOp);
    const roOp = pulse(t, 0.63, 0.655, 0.78, 0.90);
    put(riftOut, `translate(165 118) rotate(-24) scale(${lerp(0.4, 1.45, ramp(0.63, 0.69, t))})`, roOp);

    // 消隐与再现星芒 + 再现瞬间闪白
    const vgOp = pulse(t, 0.50, 0.53, 0.56, 0.61);
    put(vanishGlint, `translate(-130 32) scale(${lerp(0.3, 1.25, vgOp)}) rotate(${t * 60})`, vgOp);
    const rgOp = pulse(t, 0.645, 0.665, 0.74, 0.84);
    put(reappearGlint, `translate(165 118) scale(${lerp(0.3, 1.9, rgOp)}) rotate(${-t * 50})`, rgOp);
    flash.setAttribute('opacity', t >= 0.65 && t < 0.675 ? 0.52 * (1 - (t - 0.65) / 0.025) : 0);

    // 消隐中段的静默折射断层（轻微水平虚像切丝，强调“此处存在被抹除的轨迹”）
    if (t >= 0.53 && t < 0.69) {
      const gapOp = pulse(t, 0.53, 0.57, 0.65, 0.69);
      front.save();
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        const gx = lerp(-112, 148, u) + Math.sin(t * 95 + i * 2.4) * 9;
        const gy = lerp(38, 112, u) + (i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 14);
        front.strokeStyle = i % 2 === 0 ? sub : main;
        front.lineWidth = 1.2;
        front.globalAlpha = gapOp * 0.42;
        front.beginPath();
        front.moveTo(gx - 22, gy);
        front.lineTo(gx + 22, gy);
        front.stroke();
      }
      front.restore();
    }

    // 再现音爆扩散环
    if (t >= 0.65 && t < 0.82) {
      const q = (t - 0.65) / 0.17;
      for (let k = 0; k < 3; k++) {
        const r = (42 + q * 240) * (1 - k * 0.22);
        front.save();
        front.translate(165, 118);
        front.rotate(-0.38);
        front.strokeStyle = k === 0 ? '#FFFFFF' : (k === 1 ? main : sub);
        front.lineWidth = (4.2 - k) * (1 - q);
        front.globalAlpha = (1 - q) * 0.85;
        front.beginPath();
        front.ellipse(0, 0, r * 0.26, r, 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    // 幻羽飘落（两段各自的残羽，中段断层干净）
    for (const f of feathers) {
      const start = f.seg === 1 ? 0.46 : 0.66;
      const q = (t - start) / 0.44;
      if (q <= 0 || q >= 1) continue;
      const x0 = f.seg === 1 ? lerp(-520, -145, f.u) : lerp(175, 590, f.u);
      const y0 = f.seg === 1 ? lerp(-240, 24, f.u) : lerp(120, 265, f.u);
      const x = x0 + f.driftX * easeOutCubic(q);
      const y = y0 + f.spread * easeOutCubic(q) + f.driftY * q * q * 0.6;
      front.save();
      front.translate(x, y);
      front.rotate(f.rot0 + f.spin * q);
      front.globalAlpha = (1 - q) * 0.88;
      front.fillStyle = f.seg === 1 ? sub : main;
      front.beginPath();
      front.ellipse(0, 0, f.size * 1.4, f.size * 0.34, 0, 0, tau);
      front.fill();
      front.restore();
    }

    // 背景星芒与高速速度丝
    for (let i = 0; i < Math.floor(pool.length * 0.26); i++) {
      const p = pool[i];
      if (t >= 0.65 && t < 0.78) {
        const x = lerp(165, 640, (p.u + t * 2.8) % 1);
        const y = lerp(118, 285, p.u) + (p.v - 0.5) * 190;
        spark(x, y, -46 - p.w * 48, -16, 1.0 + p.z * 1.8, rgOp * 0.85, i % 2 === 0);
      } else {
        const tw = 0.35 + 0.65 * Math.sin(t * 7 + i * 1.7);
        light(back, (p.u - 0.5) * 1240, (p.v - 0.5) * 620, 2.5 + p.w * 5.2, 2.5 + p.w * 5.2, env * 0.34 * tw, i % 3 === 0);
      }
    }
  });
}
