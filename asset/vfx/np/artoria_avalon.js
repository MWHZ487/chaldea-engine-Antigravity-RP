import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 002 · 阿尔托莉雅 · 远离尘世的理想乡（Avalon）。
// 5.6s 对标 R1 分镜（细金线勾出鞘口 → 多层透明棱片合拢，中心无白闪 → 最后一片向内折回）：
// 1. 0.00–0.24 金线勾鞘：星辉靛蓝天幕中，细金线勾勒出精雕阿瓦隆宝蓝珐琅黄金圣剑鞘口与凯尔特缠纹。
// 2. 0.22–0.68 仙境合拢与绝界御敌：12 片半透明苍蓝金边多面棱片自剑鞘绽开并合拢成三层绝对守护穹顶——**中心严格无白闪，清澈通透**！0.44–0.64 暗红敌袭浊流撞击外层棱片，沿边缘碎散为璀璨金青星尘，鞘心纤尘不染。
// 3. 0.68–1.00 末片折回：多层棱片由外向内依次优雅折回剑鞘，余下星芒微浮。
const defaults = { id: 'artoria_avalon', mainColor: '#4FCEFF', subColor: '#FFF3BA', durationMs: 5600 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAvalon);
}

// 精雕圣剑鞘阿瓦隆（宝蓝珐琅主体 + 黄金凯尔特嵌边 + 鞘口金徽 + 翡翠红宝石）
function makeAvalonSheath(fx, parent, enamelG, goldG) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 鞘身本体
  path(g, 'M-22 -148 L22 -148 L19 102 L0 166 L-19 102 Z', { fill: enamelG, stroke: goldG, 'stroke-width': 2.6 });
  // 鞘口宽翼黄金护框
  path(g, 'M-30 -158 L30 -158 L26 -124 L-26 -124 Z', { fill: goldG, stroke: '#fff7d4', 'stroke-width': 1.4 });
  path(g, 'M-18 -150 L18 -150 L16 -134 L-16 -134 Z', { fill: '#081b40' });
  // 中央凯尔特黄金竖脊与三处横向包金箍
  add(g, 'line', { x1: 0, y1: -124, x2: 0, y2: 148, stroke: goldG, 'stroke-width': 2.2, opacity: .88 });
  [-74, 0, 72].forEach(y => {
    path(g, `M-22 ${y - 9} L22 ${y - 9} L20 ${y + 9} L-20 ${y + 9} Z`, { fill: goldG, stroke: '#fff7d4', 'stroke-width': .9 });
    path(g, `M0 ${y - 7} L7 ${y} L0 ${y + 7} L-7 ${y} Z`, { fill: y === 0 ? '#5ce6ff' : '#d90429', stroke: '#fffbe6', 'stroke-width': .8 });
  });
  // 鞘尖包金保护套
  path(g, 'M-19 100 L19 100 L0 166 Z', { fill: goldG, stroke: '#fff7d4', 'stroke-width': 1.2 });
  path(g, 'M-10 108 L10 108 L0 148 Z', { fill: '#123c82', opacity: .85 });
  return g;
}

function drawAvalon(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-av-sky`, cx: .5, cy: .46, r: .80 });
  [[0, '#102850', .90], [.52, '#081632', .95], [1, '#030816', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const enamelG = add(defs, 'linearGradient', { id: `${prefix}-av-enamel`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#0a2252'], [.35, '#1d4ea0'], [.68, '#123678'], [1, '#07183c']].forEach(([off, col]) => add(enamelG, 'stop', { offset: off, 'stop-color': col }));
  const goldG = add(defs, 'linearGradient', { id: `${prefix}-av-gold`, x1: 0, y1: 0, x2: 1, y2: 1 });
  [[0, '#fff7cc'], [.45, '#f2c144'], [1, '#a67214']].forEach(([off, col]) => add(goldG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-av-sky)`, opacity: 0 });

  // 细金线阿瓦隆仙境星环
  const haloRing = group(root);
  ring(haloRing, 212, '#ffd984', 1.5, '26 12 6 12');
  ring(haloRing, 184, main, 1.3, '8 10');

  // 12 片半透明苍蓝金边折射棱片（构成绝对守护穹顶，严格中心通透无白闪！）
  const prisms = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * tau;
    const isOuter = i % 2 === 0;
    const rClosed = isOuter ? 198 : 162;
    const g = group(root);
    // 尖锐六角水晶折面
    path(g, 'M0 -56 L32 -18 L24 44 L0 64 L-24 44 L-32 -18 Z',
      { fill: isOuter ? main : '#7ef9e8', 'fill-opacity': .20, stroke: '#fff2be', 'stroke-width': 1.5 });
    path(g, 'M0 -56 L0 64 L-24 44 L-32 -18 Z', { fill: '#e0faff', 'fill-opacity': .18 });
    return { i, a, rClosed, isOuter, node: g };
  });

  // 精雕阿瓦隆圣剑鞘（居中常驻，不被白闪遮蔽）
  const sheath = makeAvalonSheath(fx, root, `url(#${prefix}-av-enamel)`, `url(#${prefix}-av-gold)`);

  // 鞘口描绘细金框（首幕亮点）
  const outlineGlow = path(root, 'M-30 -158 L30 -158 L26 -124 L22 -124 L19 102 L0 166 L-19 102 L-22 -124 L-26 -124 Z',
    { stroke: '#fff4c2', 'stroke-width': 2.4, fill: 'none', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const domeVis = pulse(t, .18, .36, .76, .92);
    const waveHit = pulse(t, .42, .48, .62, .70);

    // 柔和青蓝光晕（克制通透，绝无过曝白闪！）
    light(back, 0, 0, 240, 260, pulse(t, .06, .22, .80, .96) * .28, false);

    // 穹顶三层细金/苍蓝经纬圆弧
    if (domeVis > 0) {
      arc(front, 0, 0, 208, 208, 0, tau, '#ffe89e', 1.5, domeVis * .52);
      arc(front, 0, 0, 174, 174, 0, tau, main, 1.3, domeVis * .58);
    }

    // 外来暗红冲击浪撞击外层仙境棱片并碎成璀璨金青星尘！
    if (waveHit > 0) {
      for (const sgn of [-1, 1]) {
        const arcCenter = sgn > 0 ? 0 : Math.PI;
        front.save();
        front.strokeStyle = '#ff4d6d';
        front.lineWidth = 8 * waveHit;
        front.globalAlpha = waveHit * .58;
        front.beginPath();
        front.arc(0, 0, 224, arcCenter - .72, arcCenter + .72);
        front.stroke();
        front.strokeStyle = '#ffe8b2';
        front.lineWidth = 3.2 * waveHit;
        front.globalAlpha = waveHit * .88;
        front.beginPath();
        front.arc(0, 0, 212, arcCenter - .68, arcCenter + .68);
        front.stroke();
        front.restore();
      }
      // 沿外缘崩开的青金抵御火花
      for (const { i, u, v, w, z } of pool) {
        if (i % 3 !== 0) continue;
        const side = i % 2 ? 1 : -1;
        const ang = (side > 0 ? 0 : Math.PI) + (u - .5) * 1.45;
        const rad = 212 + v * 120 * waveHit;
        spark(Math.cos(ang) * rad, Math.sin(ang) * rad, Math.cos(ang) * 18, Math.sin(ang) * 18,
          1.1 + z * 1.8, waveHit * (.4 + .45 * w), z > .42);
      }
    }

    // 常驻温和仙境星屑（绕外环缓缓上升）
    for (const { i, u, v, w, z } of pool) {
      if (i % 4 !== 0) continue;
      const a = u * tau + t * (.22 + w * .2);
      const rad = 110 + v * 260;
      spark(Math.cos(a) * rad, Math.sin(a) * rad, 0, -8 * z, .85 + z * 1.35, pulse(t, .04, .18, .86, .99) * (.22 + .34 * w), z > .48);
    }
  });

  return t => {
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    const trace = pulse(t, .02, .12, .26, .38);
    outlineGlow.setAttribute('stroke-dasharray', `${(trace * 980).toFixed(0)} 980`);
    outlineGlow.setAttribute('opacity', (trace * .95).toFixed(3));

    const sheathIn = ramp(.08, .24, t);
    const sheathOut = 1 - ramp(.88, .99, t);
    put(sheath, `translate(0 ${(1 - sheathIn) * 20}) scale(${(.92 + .08 * sheathIn).toFixed(2)})`, (sheathIn * sheathOut).toFixed(3));
    put(haloRing, `rotate(${(t * 22).toFixed(1)}) scale(${(.75 + .25 * ramp(.18, .36, t)).toFixed(2)})`,
      (pulse(t, .16, .32, .78, .92) * .76).toFixed(3));

    // 12 片棱片逐层绽开 → 合拢成圆盾 → 末片依次向内折回！
    prisms.forEach(p => {
      const openQ = ramp(.18 + p.i * .018, .34 + p.i * .018, t);
      const foldQ = ramp(.68 + (11 - p.i) * .018, .82 + (11 - p.i) * .018, t);
      const active = openQ * (1 - foldQ);
      const r = lerp(24, p.rClosed, active);
      const ang = p.a + t * (p.isOuter ? .24 : -.22);
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      put(p.node, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(ang * 180 / Math.PI + 90).toFixed(1)}) scale(${(.35 + .65 * active).toFixed(2)})`,
        (active * .94).toFixed(3));
    });

    return pass?.(t) ?? 0;
  };
}
