import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 恩奇都 · 人子啊，紧系神明吧（Enuma Elish）
// 6.8s 五拍编排：大地灵脉 → 天之锁铸楔 → 凝缩锁定 → 垂直光柱与黄金星环冲击 → 星尘余韵
// 1. 0.00–0.20 大地翡翠灵脉汇集：地下翡翠金脉逐层点亮，乌鲁克八芒星环与楔形刻度浮现
// 2. 0.20–0.46 金绿锁链冲天化楔：十二条交错泥土锁链冲天盘绕，在天穹凝结为巨型神造光楔
// 3. 0.46–0.53 星之吐息凝缩：锁链绷紧微颤，星环校准锁死，楔尖闪耀十字白炽星芒
// 4. 0.53–0.81 神造光楔贯落：光楔轰穿大地，爆发垂直碧绿星之吐息光柱与三层倾斜黄金星环冲击波
// 5. 0.81–1.00 余韵散尽：光柱收细为翠金子午光痕，灵脉与星屑缓缓熄灭
const defaults = {
  id: 'enkidu_enuma_elish',
  mainColor: '#3CE8B0',
  subColor: '#FFE68A',
  durationMs: 6800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawEnkidu);
}

function shake(t) {
  let amp = 0;
  let biasY = 1;
  if (t >= 0.46 && t < 0.53) {
    amp = 2.6 * ramp(0.46, 0.53, t);
    biasY = 0.85;
  } else if (t >= 0.53 && t < 0.74) {
    amp = 16.5 * (1 - (t - 0.53) / 0.21) ** 1.45;
    biasY = 1.6;
  } else if (t >= 0.74 && t < 0.86) {
    amp = 3.2 * (1 - ramp(0.74, 0.86, t));
    biasY = 1.1;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.55 + Math.cos(t * 410 + 0.7) * 0.45) * amp * 0.75,
    sy: (Math.cos(t * 298 + 0.5) * 0.6 + Math.sin(t * 438 + 1.4) * 0.4) * amp * biasY
  };
}

// 八芒星（乌鲁克神造星印）路径
function starPath(rOuter, rInner, points = 8) {
  const parts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * tau - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    parts.push(`${i === 0 ? 'M' : 'L'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`);
  }
  return parts.join(' ') + 'Z';
}

// 楔形刻度环路径
function wedgeTicksPath(rIn, rOut, count, halfW) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * tau;
    const c = Math.cos(a), s = Math.sin(a);
    const nx = -s * halfW, ny = c * halfW;
    const x0 = c * rIn, y0 = s * rIn;
    const x1 = c * rOut, y1 = s * rOut;
    parts.push(`M${(x0 + nx).toFixed(1)} ${(y0 + ny).toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} L${(x0 - nx).toFixed(1)} ${(y0 - ny).toFixed(1)}Z`);
  }
  return parts.join(' ');
}

// 生成泥土锁链曲线与链环节点
function buildChainCurve(side, idx, groundY, apexY, rand) {
  const spread = 135 + idx * 82 + rand() * 34;
  const x0 = side * spread;
  const y0 = groundY + 18;
  const cx1 = side * (spread * 0.96 + Math.sin(idx * 1.4) * 62);
  const cy1 = lerp(groundY, apexY, 0.36) + (rand() - 0.5) * 40;
  const cx2 = side * (46 + idx * 28 + (rand() - 0.5) * 28);
  const cy2 = lerp(groundY, apexY, 0.72) + (rand() - 0.5) * 32;
  const x1 = side * (16 + (idx % 3) * 14);
  const y1 = apexY + 26 + (idx % 2) * 22;
  return { x0, y0, cx1, cy1, cx2, cy2, x1, y1, d: `M${x0.toFixed(1)} ${y0.toFixed(1)} C${cx1.toFixed(1)} ${cy1.toFixed(1)} ${cx2.toFixed(1)} ${cy2.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}` };
}

function cubicAt(p, u) {
  const m = 1 - u;
  return {
    x: m * m * m * p.x0 + 3 * m * m * u * p.cx1 + 3 * m * u * u * p.cx2 + u * u * u * p.x1,
    y: m * m * m * p.y0 + 3 * m * m * u * p.cy1 + 3 * m * u * u * p.cy2 + u * u * u * p.y1
  };
}

function cubicTangentAngle(p, u) {
  const m = 1 - u;
  const dx = 3 * m * m * (p.cx1 - p.x0) + 6 * m * u * (p.cx2 - p.cx1) + 3 * u * u * (p.x1 - p.cx2);
  const dy = 3 * m * m * (p.cy1 - p.y0) + 6 * m * u * (p.cy2 - p.cy1) + 3 * u * u * (p.y1 - p.cy2);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function drawEnkidu(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 411) + 17);

  const groundY = 236;
  const apexY = -212;

  // 深邃翡翠星穹背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '66%', r: '88%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0C3D31', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '46%', 'stop-color': '#061D19', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#020908', 'stop-opacity': 0.97 });

  // 垂直星之吐息光柱渐变
  const pillarGrad = add(defs, 'linearGradient', { id: `${prefix}-pillar`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(pillarGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(pillarGrad, 'stop', { offset: '18%', 'stop-color': '#18C48B', 'stop-opacity': 0.56 });
  add(pillarGrad, 'stop', { offset: '38%', 'stop-color': sub, 'stop-opacity': 0.88 });
  add(pillarGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(pillarGrad, 'stop', { offset: '62%', 'stop-color': sub, 'stop-opacity': 0.88 });
  add(pillarGrad, 'stop', { offset: '82%', 'stop-color': '#18C48B', 'stop-opacity': 0.56 });
  add(pillarGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 神造光楔立面渐变
  const wedgeGradL = add(defs, 'linearGradient', { id: `${prefix}-wedge-l`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(wedgeGradL, 'stop', { offset: '0%', 'stop-color': '#FFFFFF' });
  add(wedgeGradL, 'stop', { offset: '32%', 'stop-color': sub });
  add(wedgeGradL, 'stop', { offset: '100%', 'stop-color': '#127A5A' });

  const wedgeGradR = add(defs, 'linearGradient', { id: `${prefix}-wedge-r`, x1: '100%', y1: '0%', x2: '0%', y2: '100%' });
  add(wedgeGradR, 'stop', { offset: '0%', 'stop-color': '#DDFEF1' });
  add(wedgeGradR, 'stop', { offset: '44%', 'stop-color': main });
  add(wedgeGradR, 'stop', { offset: '100%', 'stop-color': '#093D2D' });

  // 地表光晕渐变
  const earthGlow = add(defs, 'linearGradient', { id: `${prefix}-earth`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(earthGlow, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0.34 });
  add(earthGlow, 'stop', { offset: '45%', 'stop-color': '#092B22', 'stop-opacity': 0.65 });
  add(earthGlow, 'stop', { offset: '100%', 'stop-color': '#020806', 'stop-opacity': 0.92 });

  // 锁链泥金渐变
  const chainGrad = add(defs, 'linearGradient', { id: `${prefix}-chain`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(chainGrad, 'stop', { offset: '0%', 'stop-color': '#4F7A4D' });
  add(chainGrad, 'stop', { offset: '50%', 'stop-color': sub });
  add(chainGrad, 'stop', { offset: '100%', 'stop-color': main });

  const root = group(scene);

  // 背景幕与地层
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const earthBand = add(root, 'rect', { x: -700, y: groundY - 4, width: 1400, height: 180, fill: `url(#${prefix}-earth)`, opacity: 0 });

  // 地平线光带
  const groundHalo = halo(root, 620, 76, 0);
  put(groundHalo, `translate(0 ${groundY})`);
  const horizonLine = add(root, 'line', { x1: -640, y1: groundY, x2: 640, y2: groundY, stroke: main, 'stroke-width': 2.0, opacity: 0 });

  // Beat 1: 大地翡翠灵脉（从中心放射并向两侧分叉）
  const leyGroup = group(root);
  const leyPaths = [];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const lane = Math.floor(i / 2);
    const xEnd = side * (110 + lane * 86 + rand() * 35);
    const yDip = groundY + 12 + (lane % 3) * 28 + rand() * 26;
    const mx1 = side * (40 + lane * 26);
    const my1 = groundY + 4 + (rand() - 0.5) * 18;
    const mx2 = lerp(mx1, xEnd, 0.52);
    const my2 = yDip - 10 + (rand() - 0.5) * 16;
    const d = `M0 ${groundY} L${mx1.toFixed(1)} ${my1.toFixed(1)} L${mx2.toFixed(1)} ${my2.toFixed(1)} L${xEnd.toFixed(1)} ${yDip.toFixed(1)}`;
    const el = path(leyGroup, d, {
      stroke: i % 3 === 0 ? sub : main,
      'stroke-width': i % 3 === 0 ? 2.6 : 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0
    });
    const len = 620 + lane * 60;
    el.setAttribute('stroke-dasharray', `${len} ${len}`);
    el.setAttribute('stroke-dashoffset', `${len}`);
    leyPaths.push({ el, len, delay: lane * 0.018 });
  }

  // 地表透视灵脉阵（压扁的同心圆）
  const groundArray = group(leyGroup, `translate(0 ${groundY}) scale(1 0.24)`);
  const groundRings = [
    add(groundArray, 'circle', { r: 290, stroke: main, 'stroke-width': 4, 'stroke-dasharray': '46 22', opacity: 0.8 }),
    add(groundArray, 'circle', { r: 218, stroke: sub, 'stroke-width': 5, opacity: 0.72 }),
    path(groundArray, wedgeTicksPath(142, 186, 24, 9), { fill: main, opacity: 0.55 }),
    path(groundArray, starPath(136, 48, 8), { stroke: sub, 'stroke-width': 5, fill: 'none', opacity: 0.85 })
  ];

  // Beat 1-2: 天穹乌鲁克八芒星环阵
  const skySigilGroup = group(root);
  const skySpecs = [
    { r: 238, w: 1.8, dash: '28 14', color: main, speed: 14, ticks: 24, tickOut: 262 },
    { r: 176, w: 2.2, dash: 'none', color: sub, speed: -22, ticks: 16, tickOut: 198 },
    { r: 118, w: 1.6, dash: '12 8', color: main, speed: 34, ticks: 8, tickOut: 148 }
  ];
  const skyRings = skySpecs.map((spec, idx) => {
    const g = group(skySigilGroup);
    add(g, 'circle', { r: spec.r, stroke: spec.color, 'stroke-width': spec.w, 'stroke-dasharray': spec.dash, opacity: 0.88 });
    path(g, wedgeTicksPath(spec.r - 4, spec.tickOut, spec.ticks, idx === 2 ? 7 : 4), {
      fill: idx === 1 ? sub : main,
      opacity: idx === 1 ? 0.72 : 0.62
    });
    if (idx === 1) {
      path(g, starPath(spec.r - 12, spec.r * 0.44, 8), { stroke: '#FFFFFF', 'stroke-width': 1.4, fill: 'none', opacity: 0.65 });
    }
    return { g, spec };
  });

  // Beat 2: 12 条冲天泥土锁链
  const chainsGroup = group(root);
  const chains = [];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const idx = Math.floor(i / 2);
    const curve = buildChainCurve(side, idx, groundY, apexY, rand);
    const g = group(chainsGroup);
    const core = path(g, curve.d, {
      stroke: `url(#${prefix}-chain)`,
      'stroke-width': idx < 2 ? 4.2 : 2.8,
      opacity: 0.9
    });
    const highlight = path(g, curve.d, {
      stroke: '#FFFFFF',
      'stroke-width': 1.1,
      opacity: 0.6
    });
    // 链环椭圆节点
    const links = [];
    const linkCount = idx < 2 ? 12 : 9;
    for (let k = 1; k < linkCount; k++) {
      const u = k / linkCount;
      const pt = cubicAt(curve, u);
      const ang = cubicTangentAngle(curve, u);
      const rx = idx < 2 ? 11.5 : 8.5;
      const ry = idx < 2 ? 4.8 : 3.6;
      const linkEl = add(g, 'ellipse', {
        cx: pt.x.toFixed(1),
        cy: pt.y.toFixed(1),
        rx,
        ry,
        transform: `rotate(${ang.toFixed(1)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`,
        stroke: k % 2 === 0 ? sub : main,
        'stroke-width': idx < 2 ? 2.6 : 1.9,
        fill: '#0B2F25',
        opacity: 0
      });
      links.push({ el: linkEl, u });
    }
    const len = 760 + idx * 60;
    core.setAttribute('stroke-dasharray', `${len} ${len}`);
    highlight.setAttribute('stroke-dasharray', `${len} ${len}`);
    chains.push({ g, core, highlight, links, len, delay: idx * 0.025, side, idx });
  }

  // 后层冲击星环（在光柱之后）
  const shockBackGroup = group(root);
  const shockBackRings = [0, 1, 2].map((i) =>
    add(shockBackGroup, 'ellipse', {
      rx: 120,
      ry: 28,
      stroke: i === 1 ? sub : main,
      'stroke-width': i === 1 ? 8 : 5,
      fill: 'none',
      opacity: 0
    })
  );

  // Beat 4: 垂直星之吐息碧绿光柱
  const pillarGroup = group(root);
  const pillarHalo = halo(pillarGroup, 260, 440, 0);
  const pillarOuter = add(pillarGroup, 'rect', { x: -165, y: -420, width: 330, height: 420 + groundY + 45, fill: `url(#${prefix}-pillar)`, opacity: 0 });
  const pillarCore = add(pillarGroup, 'rect', { x: -46, y: -420, width: 92, height: 420 + groundY + 35, fill: '#FFFFFF', opacity: 0 });
  // 细锐子午余痕光线
  const hairline = add(pillarGroup, 'line', { x1: 0, y1: -410, x2: 0, y2: groundY + 24, stroke: '#FFFFFF', 'stroke-width': 2.2, opacity: 0 });

  // 神造光楔（多层几何水晶棱柱）
  const wedgeGroup = group(root);
  const wedgeHalo = halo(wedgeGroup, 130, 210, 0);
  // 楔体主刃：左右明暗棱面 + 中心脊线 + 顶部星冠
  path(wedgeGroup, 'M0 -182 L-42 -58 L-26 98 L0 218 Z', { fill: `url(#${prefix}-wedge-l)`, stroke: sub, 'stroke-width': 1.5 });
  path(wedgeGroup, 'M0 -182 L42 -58 L26 98 L0 218 Z', { fill: `url(#${prefix}-wedge-r)`, stroke: main, 'stroke-width': 1.5 });
  path(wedgeGroup, 'M0 -150 L-19 -54 L-11 86 L0 184 L11 86 L19 -54 Z', { fill: '#FFFFFF', opacity: 0.78 });
  path(wedgeGroup, 'M0 -206 L0 222', { stroke: '#FFFFFF', 'stroke-width': 2.4, opacity: 0.9 });
  // 楔肩护翼与楔文金箍
  path(wedgeGroup, 'M-64 -76 L-36 -112 L0 -84 L36 -112 L64 -76 L34 -46 L0 -66 L-34 -46 Z', {
    fill: '#0E4C3B',
    stroke: sub,
    'stroke-width': 2.2
  });
  path(wedgeGroup, 'M-30 -6 L30 -6 M-24 44 L24 44 M-16 96 L16 96', { stroke: sub, 'stroke-width': 2.4, opacity: 0.92 });
  // 顶部浮动楔形皇冠
  path(wedgeGroup, starPath(56, 18, 4), { transform: 'translate(0 -150)', fill: sub, opacity: 0.95 });

  // 前层黄金星环冲击波
  const shockFrontGroup = group(root);
  const shockFrontRings = [0, 1, 2].map((i) => ({
    yOff: [groundY - 4, groundY - 96, groundY - 210][i],
    delay: [0, 0.032, 0.068][i],
    ringEl: add(shockFrontGroup, 'ellipse', {
      rx: 80,
      ry: 18,
      stroke: i === 0 ? '#FFFFFF' : sub,
      'stroke-width': i === 0 ? 10 : 6,
      fill: 'none',
      opacity: 0
    }),
    arcEl: add(shockFrontGroup, 'ellipse', {
      rx: 80,
      ry: 18,
      stroke: main,
      'stroke-width': 3.2,
      'stroke-dasharray': '36 16',
      fill: 'none',
      opacity: 0
    })
  }));

  // Beat 3: 凝缩十字星芒与贯落爆闪
  const apexGlint = glint(root, 0, apexY + 120, 1, '#FFFFFF');
  const impactGlint = glint(root, 0, groundY, 1, '#FFFFFF');
  const impactHalo = halo(root, 420, 130, 0);
  put(impactHalo, `translate(0 ${groundY})`);

  // 贯落放射能量刺
  const spikeGroup = group(root);
  const spikes = Array.from({ length: 14 }, (_, i) => {
    const a = lerp(-Math.PI * 0.94, -Math.PI * 0.06, i / 13) + (rand() - 0.5) * 0.08;
    const len = 180 + rand() * 320;
    const d = `M${(Math.cos(a) * 20).toFixed(1)} ${(groundY + Math.sin(a) * 14).toFixed(1)} L${(Math.cos(a) * len).toFixed(1)} ${(groundY + Math.sin(a) * len * 0.85).toFixed(1)}`;
    const el = path(spikeGroup, d, {
      stroke: i % 3 === 0 ? sub : i % 2 === 0 ? '#FFFFFF' : main,
      'stroke-width': i % 3 === 0 ? 4.2 : 2.1,
      'stroke-linecap': 'round',
      opacity: 0
    });
    return { el, len };
  });

  // 全屏瞬白闪光
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FFF6', opacity: 0 });

  // Canvas 叠加层：灵脉光柱升腾、黄金星屑、冲击火星
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    const gather = ramp(0.05, 0.46, t) * (1 - ramp(0.51, 0.56, t));
    const impact = pulse(t, 0.53, 0.555, 0.72, 0.94);
    const tail = pulse(t, 0.76, 0.84, 0.94, 1.0);

    // Beat 1-2: 大地灵脉升腾至天穹光楔
    if (gather > 0.01) {
      light(back, 0, groundY, 340 * gather, 56, gather * 0.5, false);
      light(back, 0, apexY + 60, 180 * gather, 180 * gather, gather * 0.65, true);
      for (const p of pool) {
        if (p.i > 220) break;
        const speed = 0.7 + p.u * 1.4;
        const prog = ((t * speed * 2.1 + p.v) % 1);
        const startX = (p.w - 0.5) * 980;
        const x = lerp(startX, Math.sin(prog * tau + p.z * 8) * 34, prog ** 1.3);
        const y = lerp(groundY + 10, apexY + 60, easeOutCubic(prog));
        const a = Math.sin(prog * Math.PI) * gather * (0.45 + p.z * 0.5);
        spark(x, y, (x - startX) * -0.02, 16 + p.u * 26, 1.6 + p.w * 2.0, a, p.i % 3 === 0);
      }
    }

    // Beat 3: 楔尖蓄能耀斑
    const hold = pulse(t, 0.46, 0.50, 0.525, 0.55);
    if (hold > 0.01) {
      light(front, 0, apexY + 112, 190 * hold, 190 * hold, hold * 0.9, true);
      arc(front, 0, apexY + 112, 92 * (1 - hold * 0.4), 92 * (1 - hold * 0.4), 0, tau, sub, 2.2, hold * 0.75);
    }

    // Beat 4: 垂直碧绿星之吐息 + 黄金星环火花爆发
    if (impact > 0.01) {
      const surge = easeOutCubic(clamp((t - 0.53) / 0.14));
      light(back, 0, 20, 310 * (1 - (t - 0.53) * 1.1), 420, impact * 0.72, false);
      light(front, 0, groundY, 460 * surge, 120 * (1 - (t - 0.53) * 1.2), impact * 0.95, true);

      // 高速向上喷涌的碧绿与金色星流
      for (const p of pool) {
        if (p.i < 340) {
          const dt = clamp((t - 0.53) / 0.34);
          const colW = 14 + p.u * 210 * (0.4 + dt * 0.8);
          const x = (p.w - 0.5) * 2 * colW;
          const rise = ((dt * (1.8 + p.v * 2.2) + p.z) % 1);
          const y = groundY - rise * 660;
          const a = (1 - rise * 0.7) * impact * (0.35 + p.u * 0.6);
          spark(x, y, 0, 28 + p.v * 48, 1.5 + p.w * 2.6, a, p.i % 3 === 0);
        } else if (p.i < 660) {
          // 横向贴地扩散的黄金星环碎片
          const dt = clamp((t - 0.53) / 0.32);
          const spread = easeOutExpo(dt) * (160 + p.u * 560);
          const ang = lerp(-Math.PI, 0, p.v);
          const x = Math.cos(ang) * spread;
          const y = groundY + Math.sin(ang) * (40 + p.w * 220) * (1 - dt * 0.25);
          const a = (1 - dt) * impact * 0.95;
          spark(x, y, Math.cos(ang) * -28 * (1 - dt), Math.sin(ang) * -18 * (1 - dt), 1.8 + p.z * 2.4, a, p.i % 2 === 0);
        }
      }
    }

    // Beat 5: 余韵漂浮翡翠金尘
    if (tail > 0.01) {
      for (const p of pool) {
        if (p.i > 120) break;
        const dt = clamp((t - 0.76) / 0.24);
        const x = (p.u - 0.5) * 780 + Math.sin(dt * 4 + p.v * tau) * 26;
        const y = groundY - p.w * 460 - dt * (42 + p.z * 70);
        const a = Math.sin(dt * Math.PI) * tail * (0.3 + p.v * 0.5);
        spark(x, y, 0, 6, 1.2 + p.z * 1.6, a, p.i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    // 氛围幕与地平线
    const bgOp = pulse(t, 0.0, 0.14, 0.84, 1.0);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    earthBand.setAttribute('opacity', (bgOp * (0.55 + 0.45 * ramp(0.08, 0.24, t))).toFixed(3));
    horizonLine.setAttribute('opacity', (pulse(t, 0.04, 0.18, 0.82, 0.98) * 0.85).toFixed(3));
    groundHalo.setAttribute('opacity', (pulse(t, 0.08, 0.24, 0.78, 0.98) * (0.45 + 0.55 * pulse(t, 0.53, 0.58, 0.70, 0.88))).toFixed(3));

    // Beat 1: 灵脉展开与地表数组旋转
    const leyFade = 1 - ramp(0.84, 1.0, t);
    leyPaths.forEach(({ el, len, delay }) => {
      const p = easeOutCubic(clamp((t - delay) / 0.22));
      el.setAttribute('stroke-dashoffset', (len * (1 - p)).toFixed(1));
      el.setAttribute('opacity', (p * leyFade * (0.55 + 0.45 * pulse(t, 0.52, 0.56, 0.65, 0.85))).toFixed(3));
    });
    const gArrayOp = pulse(t, 0.06, 0.22, 0.80, 0.98);
    groundArray.setAttribute('opacity', gArrayOp.toFixed(3));
    groundRings[0].setAttribute('transform', `rotate(${(t * 28).toFixed(1)})`);
    groundRings[1].setAttribute('transform', `rotate(${(-t * 36).toFixed(1)})`);
    groundRings[3].setAttribute('transform', `rotate(${(t * 54).toFixed(1)})`);

    // Beat 1-2: 天穹星环展开并在 Beat 3 校准收束
    const skyOp = pulse(t, 0.02, 0.18, 0.54, 0.66) + pulse(t, 0.53, 0.57, 0.78, 0.92) * 0.55;
    const skyCollapse = easeInCubic(clamp((t - 0.28) / 0.20));
    const skyScale = lerp(1.0, 0.58, skyCollapse) * (t >= 0.53 ? lerp(0.58, 1.55, easeOutExpo(clamp((t - 0.53) / 0.22))) : 1);
    put(skySigilGroup, `translate(0 ${(apexY + 95).toFixed(1)}) scale(${skyScale.toFixed(3)})`, Math.min(1, skyOp).toFixed(3));
    skyRings.forEach(({ g, spec }, i) => {
      const rot = t * spec.speed * (i === 1 ? 1.8 : 1.4);
      g.setAttribute('transform', `rotate(${rot.toFixed(1)})`);
    });

    // Beat 2-3: 12 条泥土锁链冲天盘绕
    const chainFade = 1 - ramp(0.64, 0.82, t);
    chains.forEach(({ g, core, highlight, links, len, delay, side, idx }) => {
      const grow = easeOutCubic(clamp((t - (0.14 + delay)) / 0.26));
      core.setAttribute('stroke-dashoffset', (len * (1 - grow)).toFixed(1));
      highlight.setAttribute('stroke-dashoffset', (len * (1 - grow)).toFixed(1));
      const taut = t >= 0.45 && t < 0.54 ? Math.sin(t * 360 + idx * 1.7) * 3.5 : 0;
      const slamDrop = t >= 0.53 ? easeInCubic(clamp((t - 0.53) / 0.07)) * 120 : 0;
      put(g, `translate(${(side * taut).toFixed(1)} ${slamDrop.toFixed(1)})`, (grow * chainFade).toFixed(3));
      links.forEach(({ el, u }) => {
        el.setAttribute('opacity', (ramp(u - 0.08, u + 0.06, grow) * 0.92).toFixed(3));
      });
    });

    // 神造光楔运动轨迹：成形 → 悬停蓄势 → 极速贯落至地表
    const wedgeForm = ramp(0.24, 0.44, t);
    const wedgeOut = 1 - ramp(0.76, 0.90, t);
    let wedgeY = apexY + 88;
    let wedgeScale = lerp(0.55, 1.0, easeOutCubic(wedgeForm));
    if (t >= 0.46 && t < 0.53) {
      const vib = Math.sin(t * 420) * 2.5 * ramp(0.46, 0.53, t);
      wedgeY = apexY + 88 - ramp(0.46, 0.52, t) * 18 + vib;
      wedgeScale = 1.04;
    } else if (t >= 0.53) {
      const slam = easeInCubic(clamp((t - 0.53) / 0.055));
      wedgeY = lerp(apexY + 70, groundY - 125, slam);
      wedgeScale = lerp(1.06, 1.24, slam);
    }
    put(wedgeGroup, `translate(0 ${wedgeY.toFixed(1)}) scale(${wedgeScale.toFixed(3)})`, (wedgeForm * wedgeOut).toFixed(3));
    wedgeHalo.setAttribute('opacity', (pulse(t, 0.30, 0.46, 0.72, 0.88) * 0.85).toFixed(3));

    // Beat 3: 楔尖蓄能十字星芒
    const holdGlint = pulse(t, 0.46, 0.515, 0.525, 0.55);
    put(apexGlint, `translate(0 ${(wedgeY + 185 * wedgeScale).toFixed(1)}) scale(${lerp(20, 220, holdGlint).toFixed(1)}) rotate(${(t * 90).toFixed(1)})`, holdGlint.toFixed(3));

    // Beat 4: 垂直碧绿光柱爆发与收束
    const beamIn = easeOutExpo(clamp((t - 0.53) / 0.05));
    const beamOut = 1 - easeOutCubic(clamp((t - 0.64) / 0.24));
    const beamOp = t >= 0.53 ? beamIn * beamOut : 0;
    const beamWidth = lerp(0.18, 1.48, beamIn) * (t >= 0.64 ? lerp(1.0, 0.08, ramp(0.64, 0.88, t)) : 1);
    put(pillarOuter, `scale(${beamWidth.toFixed(3)} 1)`, (beamOp * 0.96).toFixed(3));
    put(pillarCore, `scale(${(beamWidth * 0.92).toFixed(3)} 1)`, (beamOp * 0.98).toFixed(3));
    pillarHalo.setAttribute('opacity', (beamOp * 0.75).toFixed(3));
    hairline.setAttribute('opacity', (pulse(t, 0.56, 0.66, 0.84, 0.98) * 0.9).toFixed(3));

    // 三层黄金星环冲击波
    shockFrontRings.forEach((s, i) => {
      const p = clamp((t - (0.535 + s.delay)) / 0.28);
      const rx = lerp(42, 620 - i * 68, easeOutExpo(p));
      const ry = lerp(12, 138 - i * 18, easeOutExpo(p));
      const op = p > 0 && p < 1 ? (1 - p) ** 1.35 * 0.96 : 0;
      const w = lerp(14, 1.8, p);
      [s.ringEl, s.arcEl, shockBackRings[i]].forEach((el, k) => {
        el.setAttribute('cy', s.yOff.toFixed(1));
        el.setAttribute('rx', rx.toFixed(1));
        el.setAttribute('ry', ry.toFixed(1));
        el.setAttribute('stroke-width', (k === 1 ? w * 0.45 : w).toFixed(1));
        el.setAttribute('opacity', (k === 2 ? op * 0.45 : op).toFixed(3));
      });
    });

    // 地面冲击星芒与放射刺
    const imp = pulse(t, 0.53, 0.555, 0.62, 0.78);
    impactHalo.setAttribute('opacity', imp.toFixed(3));
    put(impactGlint, `translate(0 ${groundY}) scale(${lerp(40, 360, easeOutExpo(clamp((t - 0.53) / 0.08))).toFixed(1)} ${lerp(20, 150, imp).toFixed(1)})`, (imp * 0.95).toFixed(3));
    spikes.forEach(({ el }, i) => {
      const sp = clamp((t - (0.53 + (i % 3) * 0.012)) / 0.20);
      const op = sp > 0 && sp < 1 ? Math.sin(sp * Math.PI) * 0.9 : 0;
      el.setAttribute('opacity', op.toFixed(3));
    });

    // 瞬白闪屏
    const fl = pulse(t, 0.528, 0.542, 0.555, 0.62);
    flash.setAttribute('opacity', (fl * 0.68).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
