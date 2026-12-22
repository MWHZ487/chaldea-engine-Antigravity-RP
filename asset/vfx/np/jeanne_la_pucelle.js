import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 047 · 贞德 · 红莲之圣女（La Pucelle）
// 6.2s 悲壮圣炎演出：火线沿刃蔓延成高耸花冠
// 备注：media/047-la-pucelle-sword.png 当前未落盘，故以精雕多层 SVG 凯瑟琳圣剑与五十字血槽代替，零 404。
// 1. 0.00–0.22 灰烬圣堂：暮灰烬黑天幕降下细长垂直天光，苍金灰烬缓缓飘升。
// 2. 0.22–0.44 圣剑现身：精雕圣剑垂直悬浮中央（护手 +150、剑尖 -235），纯银剑身映出冷白月辉，护手处燃起一点微弱白金星火。
// 3. 0.44–0.54 火线沿刃蔓延：那一星火线自护手沿中央剑脊笔直向上爬升蔓延至剑尖，所过之处白刃熔为炽橙白金，伴双道祈祷金环收紧与微颤。
// 4. 0.54–0.83 绽放成高耸火焰花冠：火线抵尖瞬间爆燃向上绽开 12 瓣多层弧卷红莲花冠（外橙红、中琥珀金、内耀眼浅黄白 #FFF2A6），包裹剑影如高耸圣堂玫瑰冠！伴炽热螺旋烬流、底座冲击环与锁步震屏。
// 5. 0.83–1.00 圣炎落灰：火焰花冠解构为升空的红莲瓣烬，仅余一道纤细渐暗的垂直余火痕。

const defaults = {
  id: 'jeanne_la_pucelle',
  mainColor: '#FF6B2B',
  subColor: '#FFF2A6',
  durationMs: 6200
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawLaPucelle);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.54) amp = 2.4 * ramp(0.44, 0.54, t);
  else if (t >= 0.54 && t < 0.72) amp = 14.5 * (1 - (t - 0.54) / 0.18) ** 1.45;
  else if (t >= 0.72 && t < 0.82) amp = 3.0 * (1 - (t - 0.72) / 0.1);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 276) * 0.6 + Math.cos(t * 432 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 228 + 0.4) * 0.56 + Math.sin(t * 365 + 1.9) * 0.44) * amp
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
    sky: mkGrad('sky', 'radialGradient', { cx: '50%', cy: '62%', r: '92%' }, [
      [0, '#441C0F', 0.90],
      [0.44, '#1C0D0C', 0.93],
      [1, '#070405', 0.97]
    ]),
    blade: mkGrad('blade', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, '#8A96A6'],
      [0.36, '#EEF4FA'],
      [0.52, '#FFFFFF'],
      [0.68, '#B8C4D4'],
      [1, '#4C5666']
    ]),
    gold: mkGrad('gold', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
      [0, '#FFF5C4'],
      [0.52, '#D49435'],
      [1, '#5E380B']
    ]),
    petalOuter: mkGrad('pout', 'linearGradient', { x1: 0, y1: 1, x2: 0, y2: 0 }, [
      [0, '#8F1909', 0.92],
      [0.46, main, 0.90],
      [0.88, '#FFA845', 0.72],
      [1, sub, 0]
    ]),
    petalMid: mkGrad('pmid', 'linearGradient', { x1: 0, y1: 1, x2: 0, y2: 0 }, [
      [0, main, 0.95],
      [0.55, '#FFB852', 0.94],
      [0.92, sub, 0.65],
      [1, '#FFFFFF', 0]
    ]),
    petalInner: mkGrad('pin', 'linearGradient', { x1: 0, y1: 1, x2: 0, y2: 0 }, [
      [0, '#FFD26E', 0.95],
      [0.48, sub, 0.98],
      [0.86, '#FFFFFF', 0.92],
      [1, '#FFFFFF', 0]
    ]),
    fuseLine: mkGrad('fuse', 'linearGradient', { x1: 0, y1: 1, x2: 0, y2: 0 }, [
      [0, main, 0.85],
      [0.5, sub, 1],
      [1, '#FFFFFF', 1]
    ])
  };
}

// 精雕红莲之圣女圣剑（垂直居中，原点在剑格护手下方 y=155）
function buildLaPucelleSword(fx, parent, paints, main, sub) {
  const { group, add, path } = fx;
  const g = group(parent);

  // 剑身（自护手 y=148 笔直升至剑尖 y=-238）
  path(g, 'M-18 148 L-13 -168 L0 -238 L13 -168 L18 148 Z', {
    fill: paints.blade, stroke: '#FFFFFF', 'stroke-width': 1.2
  });
  // 中脊与五枚圣痕小十字
  path(g, 'M0 142 L0 -224', { stroke: '#6E7C8E', 'stroke-width': 1.6 });
  for (const cy of [102, 54, 6, -42, -90]) {
    path(g, `M0 ${cy - 7} V${cy + 7} M-5 ${cy} H5`, { stroke: '#D8A24A', 'stroke-width': 1.6, opacity: 0.9 });
  }

  // 凯瑟琳圣金十字护手
  path(g, 'M-64 148 L-52 138 L-14 142 L0 132 L14 142 L52 138 L64 148 L52 158 L14 156 L0 166 L-14 156 L-52 158 Z', {
    fill: paints.gold, stroke: '#FFF7D6', 'stroke-width': 1.2
  });
  // 握柄与球形配重
  add(g, 'rect', { x: -7, y: 158, width: 14, height: 84, rx: 3, fill: '#2B1B15', stroke: '#D49435', 'stroke-width': 1.3 });
  for (let y = 168; y <= 232; y += 14) {
    path(g, `M-7 ${y} L7 ${y + 7}`, { stroke: '#E0A854', 'stroke-width': 1.1 });
  }
  add(g, 'circle', { cx: 0, cy: 252, r: 15, fill: paints.gold, stroke: '#FFF6D4', 'stroke-width': 1.3 });
  add(g, 'circle', { cx: 0, cy: 149, r: 6.5, fill: '#FFFFFF', stroke: main, 'stroke-width': 1.4 });

  // 沿剑刃向上蔓延的动态火线
  const fuseGlow = path(g, 'M0 148 L0 -238', {
    stroke: main, 'stroke-width': 16, 'stroke-linecap': 'round', 'stroke-dasharray': '386 420', opacity: 0
  });
  const fuseCore = path(g, 'M0 148 L0 -238', {
    stroke: paints.fuseLine, 'stroke-width': 5.2, 'stroke-linecap': 'round', 'stroke-dasharray': '386 420', opacity: 0
  });

  return { g, fuseGlow, fuseCore };
}

// 12 瓣高耸红莲火焰花冠（从剑格基座向外向上拱起包围整柄剑！）
function buildCorollaPetals(fx, parent, paints) {
  const { group, path } = fx;
  const g = group(parent);
  const specs = [
    // 外层广角高耸红莲花瓣（4对）
    { side: -1, w: 185, h: 420, lean: -115, fill: paints.petalOuter, layer: 0 },
    { side: 1,  w: 185, h: 420, lean: 115,  fill: paints.petalOuter, layer: 0 },
    { side: -1, w: 155, h: 470, lean: -72,  fill: paints.petalOuter, layer: 0 },
    { side: 1,  w: 155, h: 470, lean: 72,   fill: paints.petalOuter, layer: 0 },
    // 中层琥珀火瓣
    { side: -1, w: 120, h: 495, lean: -46,  fill: paints.petalMid,   layer: 1 },
    { side: 1,  w: 120, h: 495, lean: 46,   fill: paints.petalMid,   layer: 1 },
    { side: -1, w: 88,  h: 515, lean: -22,  fill: paints.petalMid,   layer: 1 },
    { side: 1,  w: 88,  h: 515, lean: 22,   fill: paints.petalMid,   layer: 1 },
    // 内层炽亮浅金白莲瓣
    { side: -1, w: 68,  h: 525, lean: -12,  fill: paints.petalInner, layer: 2 },
    { side: 1,  w: 68,  h: 525, lean: 12,   fill: paints.petalInner, layer: 2 },
    { side: 0,  w: 64,  h: 550, lean: 0,    fill: paints.petalInner, layer: 2 },
    { side: 0,  w: 40,  h: 585, lean: 0,    fill: paints.petalInner, layer: 2 }
  ];
  return specs.map((s) => {
    const el = path(g,
      `M0 0 C${s.side * s.w} ${-s.h * 0.25} ${s.lean * 1.45} ${-s.h * 0.68} ${s.lean * 0.65} ${-s.h} ` +
      `C${s.lean * 0.15} ${-s.h * 0.7} ${s.side * s.w * 0.24} ${-s.h * 0.22} 0 0 Z`,
      { fill: s.fill, opacity: 0.9 }
    );
    return { el, ...s };
  });
}

function drawLaPucelle(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 圣堂细长竖光柱
  const backBeam = group(root);
  put(backBeam, 'translate(0 0)');
  halo(backBeam, 220, 380, 0.45);

  // 高耸火焰花冠（置于剑身前后烘托）
  const corollaBase = group(root);
  const petals = buildCorollaPetals(fx, corollaBase, paints);

  // 祈祷金环
  const prayerRing = group(root);
  add(prayerRing, 'ellipse', { rx: 142, ry: 34, stroke: sub, 'stroke-width': 2.0, 'stroke-dasharray': '16 10', opacity: 0.8 });
  add(prayerRing, 'ellipse', { rx: 108, ry: 24, stroke: main, 'stroke-width': 1.4, opacity: 0.72 });

  // 圣剑实体
  const sword = buildLaPucelleSword(fx, root, paints, main, sub);

  // 护手火种、火线顶端游标星与花冠绽放闪光
  const fuseHead = glint(root, 0, 148, 72, '#FFFFFF');
  const tipFlare = glint(root, 0, -238, 195, '#FFFFFF');
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF1D4', opacity: 0 });

  // 余韵垂直余火细痕
  const scar = path(root, 'M0 200 L0 -290', {
    stroke: paints.fuseLine, 'stroke-width': 2.8, 'stroke-linecap': 'round', opacity: 0
  });

  const rand = randomSource((opts.seed ?? 47) + 606);
  const emberPetals = Array.from({ length: 34 }, () => ({
    x0: (rand() - 0.5) * 260,
    y0: lerp(140, -180, rand()),
    vx: (rand() - 0.5) * 140,
    vy: -160 - rand() * 260,
    delay: 0.54 + rand() * 0.28,
    size: 5 + rand() * 11,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 5,
    hot: rand() > 0.55
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.87, 1);
    sky.setAttribute('opacity', env);
    backBeam.setAttribute('opacity', env * (0.35 + 0.65 * pulse(t, 0.52, 0.62, 0.78, 0.94)));

    // 圣剑悬浮入场与微颤
    const enter = easeOutCubic(clamp((t - 0.08) / 0.22));
    const tremor = (t >= 0.44 && t < 0.54) ? Math.sin(t * 175) * 1.3 : 0;
    const swOp = pulse(t, 0.08, 0.22, 0.78, 0.94);
    put(sword.g, `translate(${tremor.toFixed(1)} ${lerp(28, 0, enter).toFixed(1)}) scale(${lerp(0.92, 1.0, enter).toFixed(3)})`, swOp);

    // 祈祷金环在护手处收拢
    const ringOp = pulse(t, 0.24, 0.38, 0.74, 0.88);
    const ringSc = lerp(1.3, 0.88, ramp(0.28, 0.54, t)) * (1 + 0.65 * pulse(t, 0.54, 0.62, 0.72, 0.82));
    put(prayerRing, `translate(0 155) scale(${ringSc.toFixed(3)})`, ringOp * 0.88);

    // 火线自护手 (y=148) 笔直爬升蔓延至剑尖 (y=-238)！
    const fuseProg = clamp((t - 0.38) / 0.16);
    const fuseOp = pulse(t, 0.36, 0.40, 0.78, 0.90);
    const dashOffset = lerp(386, 0, fuseProg);
    sword.fuseGlow.setAttribute('stroke-dashoffset', dashOffset.toFixed(1));
    sword.fuseCore.setAttribute('stroke-dashoffset', dashOffset.toFixed(1));
    sword.fuseGlow.setAttribute('opacity', fuseOp * 0.86);
    sword.fuseCore.setAttribute('opacity', fuseOp);

    const headY = lerp(148, -238, fuseProg);
    const headOp = pulse(t, 0.36, 0.40, 0.53, 0.56);
    put(fuseHead, `translate(0 ${headY.toFixed(1)}) scale(${lerp(0.45, 1.25, headOp)}) rotate(${t * 60})`, headOp);

    // 高潮：火焰花冠冲天绽放！
    const bloom = easeOutCubic(clamp((t - 0.54) / 0.16));
    const bloomOp = pulse(t, 0.54, 0.57, 0.78, 0.93);
    put(corollaBase, 'translate(0 165)', bloomOp);
    for (const p of petals) {
      const sway = Math.sin(t * 14 + p.layer * 1.8 + p.side) * 4.5;
      const sxP = lerp(0.18, 1.0 + p.layer * 0.04, bloom);
      const syP = lerp(0.08, 1.0 + Math.sin(t * 18 + p.w) * 0.045, bloom);
      put(p.el, `rotate(${(sway * 0.45).toFixed(1)}) scale(${sxP.toFixed(3)} ${syP.toFixed(3)})`, bloomOp * (p.layer === 0 ? 0.82 : 0.94));
    }

    // 剑尖爆燃星芒与全屏闪辉
    const tfOp = pulse(t, 0.535, 0.56, 0.68, 0.82);
    put(tipFlare, `translate(0 -238) scale(${lerp(0.25, 1.85, tfOp)}) rotate(${t * 26})`, tfOp);
    flash.setAttribute('opacity', t >= 0.54 && t < 0.575 ? 0.48 * (1 - (t - 0.54) / 0.035) : 0);

    // 余韵垂直火线痕
    const scarOp = pulse(t, 0.78, 0.84, 0.92, 1.0);
    scar.setAttribute('opacity', scarOp * 0.86);
    scar.setAttribute('stroke-width', lerp(3.4, 0.9, ramp(0.84, 0.99, t)).toFixed(2));

    // Canvas 2D：底座圣炎冲击环、上升螺旋火星与红莲瓣烬
    if (t >= 0.54 && t < 0.84) {
      const q = (t - 0.54) / 0.30;
      for (let k = 0; k < 3; k++) {
        const r = 48 + easeOutCubic(q) * (420 - k * 85);
        front.save();
        front.translate(0, 165);
        front.strokeStyle = k === 0 ? '#FFFFFF' : (k === 1 ? sub : main);
        front.lineWidth = Math.max(1.0, (5.2 - k * 1.3) * (1 - q));
        front.globalAlpha = (1 - q) * 0.86;
        front.beginPath();
        front.ellipse(0, 0, r * 1.25, r * 0.24, 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    for (const ep of emberPetals) {
      const q = (t - ep.delay) / 0.42;
      if (q <= 0 || q >= 1) continue;
      const x = ep.x0 + ep.vx * easeOutCubic(q) + Math.sin(q * 10 + ep.rot0) * 18;
      const y = ep.y0 + ep.vy * q;
      front.save();
      front.translate(x, y);
      front.rotate(ep.rot0 + ep.spin * q);
      front.globalAlpha = (1 - q) * 0.9;
      front.fillStyle = ep.hot ? sub : main;
      front.beginPath();
      front.ellipse(0, 0, ep.size * 1.35, ep.size * 0.42, 0, 0, tau);
      front.fill();
      front.restore();
    }

    // 火焰螺旋气流粒子
    if (bloomOp > 0.06) {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const rise = (p.u + t * 1.6) % 1;
        const spiralR = lerp(45, 195, Math.sin(rise * Math.PI)) * (0.45 + p.w * 0.65);
        const ang = p.a + rise * 7.5 + t * 4.5;
        const x = Math.cos(ang) * spiralR;
        const y = lerp(175, -355, rise);
        spark(x, y, Math.sin(ang) * 12, 22 + p.z * 32, 1.0 + p.z * 2.1, bloomOp * 0.82 * (1 - rise * 0.4), i % 2 === 0);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 980 + Math.sin(t * 5 + i) * 16;
        const y = 320 - ((p.v + t * 0.28) % 1) * 640;
        light(back, x, y, 2.4 + p.w * 5.0, 2.4 + p.w * 5.0, env * 0.34, i % 3 === 0);
      }
    }
  });
}
