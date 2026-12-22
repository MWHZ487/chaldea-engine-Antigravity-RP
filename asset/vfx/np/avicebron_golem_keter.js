import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 035 · 阿维斯布隆 · 王冠·睿智之光（Golem Keter Malkuth）
// 6.2s 巨像卡巴拉神圣演出：石块层叠，巨大的空心掌影落下
// 备注：media/035-golem-hand.png 当前未落盘，故以精雕多层 SVG 巨像石掌与空心光核代替，零 404。
// 1. 0.00–0.22 曜金地脉：暖褐玄黑天幕浮现细线卡巴拉生命之树（十质点连线）。
// 2. 0.22–0.44 石块层叠：24 块斜切浮雕花岗岩石块伴随琥珀金缝逐层升起叠筑，形成两侧巨柱与拱门。
// 3. 0.44–0.52 掌影压顶：高空显现镂空核心的巨像石掌（五指节段、卡巴拉纹章、空心圆洞漏出强金辉），地面巨影扩张、细微震颤。
// 4. 0.52–0.82 空心掌影坠击：巨大空心掌影重重落下拍碎地脉（0.62 撞击），剧烈垂直锁步震屏、龟裂光环、石块碎屑飞扬与自掌心空洞冲天而出的光柱！
// 5. 0.82–1.00 余韵化尘：巨掌散作浮金灰烬与微光石棱，王冠细线静默淡出。

const defaults = {
  id: 'avicebron_golem_keter',
  mainColor: '#D8A65B',
  subColor: '#FFF0C2',
  durationMs: 6200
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
  return playTemplate(container, opts, defaults, drawGolem);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.52) amp = 2.0 * ramp(0.44, 0.52, t);
  else if (t >= 0.52 && t < 0.62) amp = 3.2 * ramp(0.52, 0.62, t);
  else if (t >= 0.62 && t < 0.84) amp = 19 * (1 - (t - 0.62) / 0.22) ** 1.5;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 240) * 0.45 + Math.cos(t * 388 + 0.9) * 0.55) * amp * 0.72,
    sy: (Math.cos(t * 218 + 0.3) * 0.62 + Math.sin(t * 355 + 1.6) * 0.38) * amp * 1.15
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

  // 空心掌心镂空遮罩（让掌影中心呈现通透空心圆核！）
  const maskId = `${prefix}-palm-hole`;
  const mask = add(defs, 'mask', { id: maskId });
  add(mask, 'rect', { x: -420, y: -420, width: 840, height: 840, fill: '#FFFFFF' });
  add(mask, 'circle', { cx: 0, cy: 14, r: 62, fill: '#000000' });
  add(mask, 'polygon', { points: '0,-68 58,-34 58,62 0,94 -58,62 -58,-34', fill: '#000000' });

  return {
    palmMask: `url(#${maskId})`,
    sky: mkGrad('sky', 'radialGradient', { cx: '50%', cy: '36%', r: '92%' }, [
      [0, '#3D2B17', 0.90],
      [0.45, '#1D150D', 0.92],
      [1, '#080604', 0.96]
    ]),
    stoneLight: mkGrad('st-l', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
      [0, '#8D7351'],
      [0.48, '#53412D'],
      [1, '#261C13']
    ]),
    stoneDark: mkGrad('st-d', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
      [0, '#4F3E2B'],
      [0.55, '#2A2016'],
      [1, '#120D08']
    ]),
    palmGrad: mkGrad('palm', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
      [0, '#6B5439'],
      [0.42, '#34271A'],
      [0.82, '#1A130C'],
      [1, '#0E0A06']
    ]),
    pillar: mkGrad('pil', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, main, 0],
      [0.24, main, 0.45],
      [0.5, '#FFFFFF', 0.92],
      [0.76, main, 0.45],
      [1, main, 0]
    ]),
    groundShadow: mkGrad('gsh', 'radialGradient', { cx: '50%', cy: '50%', r: '50%' }, [
      [0, '#000000', 0.85],
      [0.65, '#1A1006', 0.45],
      [1, '#000000', 0]
    ])
  };
}

// 简洁卡巴拉生命之树线框（10 质点）
function buildTreeOfLife(fx, parent, main, sub) {
  const { group, add, path } = fx;
  const g = group(parent);
  const nodes = [
    [0, -210],     // Keter
    [-92, -148],   // Chokmah
    [92, -148],    // Binah
    [-92, -48],    // Chesed
    [92, -48],     // Geburah
    [0, -10],      // Tiphareth
    [-92, 76],     // Netzach
    [92, 76],      // Hod
    [0, 128],      // Yesod
    [0, 212]       // Malkuth
  ];
  const edges = [
    [0,1],[0,2],[0,5],[1,2],[1,3],[1,5],[2,4],[2,5],
    [3,4],[3,5],[3,6],[4,5],[4,7],[5,6],[5,7],[5,8],
    [6,7],[6,8],[7,8],[8,9],[6,9],[7,9]
  ];
  for (const [a, b] of edges) {
    path(g, `M${nodes[a][0]} ${nodes[a][1]} L${nodes[b][0]} ${nodes[b][1]}`, {
      stroke: main, 'stroke-width': 1.15, opacity: 0.56
    });
  }
  nodes.forEach(([x, y], i) => {
    const r = i === 0 || i === 5 || i === 9 ? 16 : 11;
    add(g, 'circle', { cx: x, cy: y, r, fill: '#1C140B', stroke: i === 0 ? '#FFFFFF' : sub, 'stroke-width': i === 0 ? 2.2 : 1.3 });
    if (i === 0) add(g, 'circle', { cx: x, cy: y, r: 28, stroke: main, 'stroke-width': 1, 'stroke-dasharray': '6 6', opacity: 0.72 });
  });
  return g;
}

// 精雕巨像空心石掌（局部坐标：原点位于掌心空洞，五指朝下覆盖扑压姿态）
function buildHollowPalm(fx, parent, paints, main, sub) {
  const { group, add, path, halo } = fx;
  const g = group(parent);

  // 从空心掌洞透出的耀眼圣光核
  const coreLight = group(g);
  put(coreLight, 'translate(0 14)');
  halo(coreLight, 155, 155, 0.92);

  // 被镂空 mask 处理的主石掌与五根分节巨指
  const masked = add(g, 'g', { mask: paints.palmMask });
  // 腕部与巨掌主体
  path(masked,
    'M-118 -290 L-96 -110 L-168 -74 L-198 42 L-160 124 L-72 152 L72 152 L160 124 L198 42 L168 -74 L96 -110 L118 -290 Z',
    { fill: paints.palmGrad, stroke: main, 'stroke-width': 3.2, 'stroke-linejoin': 'bevel' }
  );
  // 石块分节刻线与符文槽
  path(masked, 'M-158 -68 L158 -68 M-188 26 L188 26 M-96 -110 L-112 138 M96 -110 L112 138', {
    stroke: sub, 'stroke-width': 1.4, opacity: 0.45
  });
  // 五根巨大分节石指（微张压落感）
  const fingers = [
    { d: 'M-218 46 L-278 134 L-238 178 L-172 118 Z', j: 'M-236 96 L-198 136' }, // 拇指
    { d: 'M-148 132 L-172 268 L-118 286 L-94 148 Z', j: 'M-158 202 L-106 212' }, // 食指
    { d: 'M-62 146 L-64 316 L-4 320 L-2 150 Z', j: 'M-62 232 L-4 234' },        // 中指
    { d: 'M24 146 L48 296 L102 284 L82 140 Z', j: 'M36 220 L92 210' },          // 无名指
    { d: 'M116 126 L168 238 L216 214 L164 110 Z', j: 'M144 182 L192 162' }      // 小指
  ];
  for (const f of fingers) {
    path(masked, f.d, { fill: paints.palmGrad, stroke: main, 'stroke-width': 2.6, 'stroke-linejoin': 'bevel' });
    path(masked, f.j, { stroke: sub, 'stroke-width': 1.8, opacity: 0.65 });
  }

  // 空心圆六角金框发光内缘（强调“空心掌影”特征！）
  add(g, 'polygon', {
    points: '0,-68 58,-34 58,62 0,94 -58,62 -58,-34',
    stroke: sub, 'stroke-width': 3.2, fill: 'none'
  });
  add(g, 'circle', { cx: 0, cy: 14, r: 62, stroke: '#FFFFFF', 'stroke-width': 2.4, 'stroke-dasharray': '14 8', fill: 'none' });
  add(g, 'circle', { cx: 0, cy: 14, r: 80, stroke: main, 'stroke-width': 1.2, opacity: 0.78 });

  return { g, coreLight };
}

function drawGolem(fx) {
  const { scene, svg, add, group, path, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 卡巴拉生命之树
  const tree = buildTreeOfLife(fx, root, main, sub);

  // 掌心空洞冲天光柱（砸地时从掌心洞口爆出！）
  const beam = add(root, 'rect', { x: -82, y: -420, width: 164, height: 680, fill: paints.pillar, opacity: 0 });

  // 24 块层叠花岗岩石块（左右两侧双巨柱与低地阶台）
  const rand = randomSource((opts.seed ?? 35) + 303);
  const blocks = [];
  const blockGroup = group(root);
  const layouts = [
    // 左柱层叠
    ...Array.from({ length: 8 }, (_, i) => ({
      side: -1, col: i % 2, row: i,
      tx: -380 - (i % 2) * 34 + (rand() - 0.5) * 18,
      ty: 255 - i * 56,
      w: 84 + rand() * 44,
      h: 42 + rand() * 14
    })),
    // 右柱层叠
    ...Array.from({ length: 8 }, (_, i) => ({
      side: 1, col: i % 2, row: i,
      tx: 380 + (i % 2) * 34 + (rand() - 0.5) * 18,
      ty: 255 - i * 56,
      w: 84 + rand() * 44,
      h: 42 + rand() * 14
    })),
    // 底层中央阶台石块
    ...Array.from({ length: 8 }, (_, i) => ({
      side: 0, col: i, row: 0,
      tx: lerp(-270, 270, i / 7),
      ty: 278 + (i % 2) * 16,
      w: 76 + rand() * 24,
      h: 34 + rand() * 10
    }))
  ];

  for (let i = 0; i < layouts.length; i++) {
    const b = layouts[i];
    const g = group(blockGroup);
    const hw = b.w / 2, hh = b.h / 2;
    add(g, 'polygon', {
      points: `${-hw},${-hh} ${hw - 6},${-hh - 4} ${hw},${hh} ${-hw + 4},${hh + 3}`,
      fill: i % 2 === 0 ? paints.stoneLight : paints.stoneDark,
      stroke: main,
      'stroke-width': 1.25
    });
    // 顶部受光面与金色嵌缝
    path(g, `M${-hw + 4} ${-hh + 4} L${hw - 10} ${-hh} M${-hw * 0.4} 0 H${hw * 0.4}`, {
      stroke: sub, 'stroke-width': 1.0, opacity: 0.65
    });
    blocks.push({
      g,
      ...b,
      startAt: 0.14 + (b.row * 0.028) + (b.side === 0 ? 0.01 : 0.04) + rand() * 0.02,
      scatterX: b.side === 0 ? (b.tx * 0.65) : b.side * (120 + rand() * 160),
      scatterY: -40 - rand() * 180,
      scatterRot: (rand() - 0.5) * 48
    });
  }

  // 地面巨掌投影
  const groundShadow = add(root, 'ellipse', { cx: 0, cy: 256, rx: 320, ry: 72, fill: paints.groundShadow, opacity: 0 });

  // 巨大空心石掌
  const palm = buildHollowPalm(fx, root, paints, main, sub);

  const impactGlint = glint(root, 0, 215, 220, '#FFFFFF');
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF4D4', opacity: 0 });

  const debris = Array.from({ length: 26 }, () => ({
    vx: (rand() - 0.5) * 760,
    vy: -220 - rand() * 440,
    size: 6 + rand() * 14,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 8,
    hot: rand() > 0.65
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.87, 1);
    sky.setAttribute('opacity', env);

    // 卡巴拉生命之树
    const treeOp = pulse(t, 0.02, 0.20, 0.78, 0.96);
    put(tree, `translate(0 -12) scale(${lerp(0.88, 1.04, ramp(0.02, 0.44, t))})`, treeOp * 0.78);

    // 石块层叠上升，撞击瞬间微震外散再化灰
    const blast = ramp(0.62, 0.70, t);
    const fadeOut = ramp(0.82, 0.98, t);
    for (const b of blocks) {
      const enter = easeOutCubic(clamp((t - b.startAt) / 0.14));
      let x = b.tx;
      let y = lerp(b.ty + 180, b.ty, enter);
      let rot = 0;
      if (blast > 0) {
        const push = easeOutCubic(blast);
        x += b.scatterX * push * (b.side === 0 ? 0.35 : 0.42);
        y += b.scatterY * push * 0.32;
        rot = b.scatterRot * push * 0.55;
      }
      const op = ramp(b.startAt, b.startAt + 0.06, t) * (1 - fadeOut);
      put(b.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`, op);
    }

    // 巨大空心掌影：高空显现 → 悬停压迫 → 加速砸落地面！
    const fallStart = 0.52;
    const impact = 0.62;
    let py = -490, pSc = 0.72, pOp = 0;
    if (t >= 0.32 && t < fallStart) {
      const rise = easeOutCubic((t - 0.32) / 0.20);
      py = lerp(-560, -245, rise) + Math.sin(t * 120) * 1.6 * ramp(0.44, 0.52, t);
      pSc = lerp(0.88, 1.06, rise);
      pOp = ramp(0.32, 0.46, t) * 0.94;
    } else if (t >= fallStart && t < impact) {
      const q = easeInQuart((t - fallStart) / (impact - fallStart));
      py = lerp(-245, 86, q);
      pSc = lerp(1.06, 1.18, q);
      pOp = 1;
    } else if (t >= impact) {
      const settle = clamp((t - impact) / 0.20);
      py = lerp(86, 108, easeOutCubic(settle));
      pSc = lerp(1.18, 1.24, settle);
      pOp = 1 - ramp(0.80, 0.96, t);
    }
    put(palm.g, `translate(0 ${py.toFixed(1)}) scale(${pSc.toFixed(3)})`, pOp);
    palm.coreLight.setAttribute('opacity', (0.45 + 0.55 * pulse(t, 0.44, 0.60, 0.76, 0.90)).toFixed(2));

    // 地面掌影随坠落急剧扩深
    const shProg = ramp(0.34, impact, t);
    groundShadow.setAttribute('opacity', (shProg * (1 - ramp(0.76, 0.94, t)) * 0.9).toFixed(2));
    put(groundShadow, `translate(0 0) scale(${lerp(0.4, 1.45, shProg)})`);

    // 撞击瞬间：掌心空洞光柱爆出与龟裂震环
    const bOp = pulse(t, impact, impact + 0.03, 0.74, 0.88);
    beam.setAttribute('opacity', bOp * 0.9);
    put(beam, `scale(${lerp(0.3, 1.55, easeOutCubic(clamp((t - impact) / 0.14)))} 1)`);

    const igOp = pulse(t, impact, impact + 0.03, 0.70, 0.84);
    put(impactGlint, `translate(0 215) scale(${lerp(0.2, 1.8, igOp)}) rotate(${t * 18})`, igOp);
    flash.setAttribute('opacity', t >= impact && t < impact + 0.032 ? 0.54 * (1 - (t - impact) / 0.032) : 0);

    // Canvas 2D：撞击地裂环与飞散石块
    if (t >= impact && t < 0.92) {
      const q = (t - impact) / 0.30;
      if (q < 1) {
        for (let k = 0; k < 4; k++) {
          const r = 60 + easeOutCubic(q) * (460 - k * 75);
          front.save();
          front.translate(0, 248);
          front.strokeStyle = k === 0 ? '#FFFFFF' : (k % 2 === 1 ? main : sub);
          front.lineWidth = Math.max(1.2, (6.5 - k * 1.4) * (1 - q));
          front.globalAlpha = (1 - q) * 0.88;
          front.beginPath();
          front.ellipse(0, 0, r * 1.25, r * 0.24, 0, 0, tau);
          front.stroke();
          front.restore();
        }
      }

      for (const d of debris) {
        const dq = (t - impact) / 0.34;
        if (dq <= 0 || dq >= 1) continue;
        const x = d.vx * easeOutCubic(dq);
        const y = 230 + d.vy * dq + 420 * dq * dq;
        front.save();
        front.translate(x, y);
        front.rotate(d.rot0 + d.spin * dq);
        front.globalCompositeOperation = d.hot ? 'lighter' : 'source-over';
        front.globalAlpha = (1 - dq) * 0.9;
        front.fillStyle = d.hot ? sub : '#6D5438';
        front.strokeStyle = main;
        front.lineWidth = 1;
        front.fillRect(-d.size / 2, -d.size * 0.35, d.size, d.size * 0.7);
        front.strokeRect(-d.size / 2, -d.size * 0.35, d.size, d.size * 0.7);
        front.restore();
      }
    }

    // 浮金土尘粒子
    const emit = pulse(t, 0.08, 0.26, 0.86, 1);
    for (let i = 0; i < Math.floor(pool.length * 0.42); i++) {
      const p = pool[i];
      if (t >= impact && t < 0.84) {
        const x = (p.u - 0.5) * 980;
        const y = lerp(260, -320, (p.v + (t - impact) * 2.2) % 1);
        spark(x, y, 0, -24 - p.w * 42, 1.0 + p.z * 2.0, bOp * 0.72, i % 3 === 0);
      } else {
        const x = (p.u - 0.5) * 1160 + Math.sin(t * 4 + i) * 16;
        const y = 280 - ((p.v + t * 0.32) % 1) * 580;
        light(back, x, y, 2.8 + p.w * 5.8, 2.8 + p.w * 5.8, emit * 0.35, i % 3 === 0);
      }
    }
  });
}
