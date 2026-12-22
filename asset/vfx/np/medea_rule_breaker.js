import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 015 · 美狄亚 · 万符必应破戒（Rule Breaker）。
// 5.4s 对标分镜（建立两点间细金线 → 曲刃从侧面挑断连接 → 断端分别蜷回，不附加爆炸）：
// 1. 0.00–0.28 契约金线：深紫科尔基斯夜幕，左右两座魔术锚点间绷起 3 股交织黄金契约细线与 3 层旋转金青术环。
// 2. 0.26–0.49 破戒魔刃：精雕波浪锯齿弯曲短刃「Rule Breaker」（羊角金护手 + 紫晶柄首 + 双面折光蛇形紫银刃）自左下方疾掠而入。
// 3. 0.48–0.76 挑断蜷回：紫白剃刀新月斩弧无声挑断契约中心（绝无俗套火球爆炸！）→ 3 股断线物理回弹**分别向两端锚点螺旋蜷回**，3 层金青法阵碎成 56 枚翻转紫青金折射菱晶！
// 4. 0.76–1.00 术式瓦解：蜷曲金丝与碎晶悄然消散于紫雾。
const defaults = { id: 'medea_rule_breaker', mainColor: '#7B2CBF', subColor: '#E0AAFF', durationMs: 5400 };
const tau = Math.PI * 2;
const slashAt = .48;
const leftAnchor = { x: -345, y: 52 };
const rightAnchor = { x: 345, y: -52 };

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRuleBreaker);
}

// 精雕万符必应破戒（标志性蛇形锯齿紫钢短刃 + 羊角金护手）
function makeRuleBreaker(fx, parent, bladeFill) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 紫晶剑首与深紫金环握柄
  path(g, 'M-112 0 L-96 -10 L-86 0 L-96 10 Z', { fill: '#c77dff', stroke: '#fff0ff', 'stroke-width': 1.0 });
  path(g, 'M-86 -7 L-30 -6 L-30 6 L-86 7 Z', { fill: '#220b38', stroke: '#ffd166', 'stroke-width': 1.4 });
  for (let i = 0; i < 5; i++) {
    add(g, 'line', { x1: -78 + i * 10, y1: -6, x2: -74 + i * 10, y2: 6, stroke: '#ffd166', 'stroke-width': 1.4 });
  }
  // 卷羊角金雕护手
  path(g, 'M-34 -10 Q-26 -30 -8 -24 Q-16 -14 -18 0 Q-16 14 -8 24 Q-26 30 -34 10 L-24 0 Z',
    { fill: '#f5be41', stroke: '#fff6cc', 'stroke-width': 1.3 });
  // 蛇形波浪锯齿刃身（Rule Breaker 最大辨识特征！）
  path(g, 'M-18 -7 Q18 -20 48 -7 Q78 -20 112 -9 Q138 -20 162 -4 L132 10 L110 2 L82 14 L58 3 L30 14 L-18 7 Z',
    { fill: bladeFill, stroke: '#ffffff', 'stroke-width': 1.6, 'stroke-linejoin': 'round' });
  path(g, 'M-14 -1 Q22 -12 52 -1 Q84 -12 118 -2 Q140 -10 158 -4',
    { stroke: '#fff2ff', 'stroke-width': 1.8, fill: 'none', opacity: .9 });
  return g;
}

// 计算被挑断后的螺旋蜷回金线路径
function drawCoiledThread(ctx, anchor, midOff, recoilQ, side, phase, col, width, alpha) {
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  if (recoilQ <= .005) {
    // 完整绷直期（轻微波动）
    ctx.moveTo(anchor.x, anchor.y);
    ctx.quadraticCurveTo(midOff.x * .3, midOff.y + Math.sin(phase) * 5, 0, midOff.y * .4);
  } else {
    // 断开后向锚点弹性收缩并蜷成螺旋！
    const segs = 22;
    const tipDist = lerp(1.0, .28, recoilQ ** .72);
    const curlAmt = Math.sin(Math.min(1, recoilQ * 1.15) * Math.PI * .5) * 44;
    const baseDx = -anchor.x, baseDy = -anchor.y + midOff.y * .4;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const d = f * tipDist;
      const curl = f > .52 ? ((f - .52) / .48) : 0;
      const ang = curl * Math.PI * 2.8 * side + phase * .4;
      const rad = curl * curlAmt;
      const px = anchor.x + baseDx * d + Math.cos(ang) * rad;
      const py = anchor.y + baseDy * d + Math.sin(ang) * rad + Math.sin(f * Math.PI) * midOff.y * (1 - recoilQ);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawRuleBreaker(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-rb-sky`, cx: .5, cy: .5, r: .80 });
  [[0, '#2a0b48', .90], [.52, '#140524', .95], [1, '#06010e', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const bladeG = add(defs, 'linearGradient', { id: `${prefix}-rb-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#4c1d95'], [.48, '#a855f7'], [.86, '#e9d5ff'], [1, '#ffffff']].forEach(([off, col]) => add(bladeG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-rb-sky)`, opacity: 0 });

  // 两端契约锚点菱印
  const anchors = [leftAnchor, rightAnchor].map(pt => {
    const g = group(root, `translate(${pt.x} ${pt.y})`);
    ring(g, 28, '#ffd166', 2.0, '12 6');
    path(g, 'M0 -18 L12 0 L0 18 L-12 0 Z', { fill: '#ffe89e', stroke: '#ffffff', 'stroke-width': 1.2 });
    return g;
  });

  // 3 层契约金青法阵（断裂后向左右错开崩碎）
  const leftHalf = group(root);
  const rightHalf = group(root);
  for (const [half, side] of [[leftHalf, -1], [rightHalf, 1]]) {
    const g = group(half);
    for (const [r, col, w, dash] of [[156, '#ffd166', 2.8, '24 10'], [122, '#4ce6ff', 2.0, 'none'], [84, '#ffe9a8', 1.8, '6 8']]) {
      const d = side < 0 ? `M0 ${-r} A${r} ${r} 0 0 0 0 ${r}` : `M0 ${-r} A${r} ${r} 0 0 1 0 ${r}`;
      path(g, d, { stroke: col, 'stroke-width': w, 'stroke-dasharray': dash });
    }
  }

  // 破戒短刃
  const dagger = makeRuleBreaker(fx, root, `url(#${prefix}-rb-blade)`);

  // 紫白剃刀斜切弧痕（无爆炸，干净利落的「破戒」一闪）
  const cutArc = path(root, 'M-290 175 Q-12 -18 290 -175', { stroke: main, 'stroke-width': 22, 'stroke-linecap': 'round', opacity: 0 });
  const cutCore = path(root, 'M-290 175 Q-12 -18 290 -175', { stroke: '#ffffff', 'stroke-width': 5.5, 'stroke-linecap': 'round', opacity: 0 });

  const sRand = randomSource((opts.seed ?? 137) + 1501);
  const shards = Array.from({ length: 56 }, () => ({
    ang: sRand() * tau,
    spd: 90 + sRand() * 340,
    sz: 5 + sRand() * 11,
    spin: (sRand() - .5) * 9,
    col: sRand() > .62 ? '#ffd166' : sRand() > .3 ? '#6beeff' : sub
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const breakQ = clamp((t - slashAt) / .38);
    const vis = pulse(t, .04, .18, .84, .98);
    light(back, 0, 0, 220, 220, vis * .42, false);

    // 3 股契约细金线 → 挑断后分别向左右锚点螺旋蜷回！
    const lineVis = pulse(t, .06, .18, .78, .92);
    if (lineVis > 0) {
      [-22, 0, 22].forEach((my, i) => {
        const col = i === 1 ? '#fff3b8' : '#ffd166';
        drawCoiledThread(front, leftAnchor, { x: -120, y: my }, breakQ, 1, t * 8 + i * 2, col, i === 1 ? 3.2 : 1.9, lineVis * .94);
        drawCoiledThread(front, rightAnchor, { x: 120, y: -my }, breakQ, -1, t * 8 + i * 2 + 1, col, i === 1 ? 3.2 : 1.9, lineVis * .94);
      });
    }

    // 断开瞬间干净的十字星闪 + 56 枚紫青金玻璃菱晶飘散（严格无大爆炸！）
    if (breakQ > 0 && breakQ < 1) {
      const spA = (1 - breakQ) ** 1.3;
      light(front, 0, 0, 145 * spA + 18, 22 * spA + 4, spA * .88, true);
      light(front, 0, 0, 22 * spA + 4, 145 * spA + 18, spA * .72, true);
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const sh of shards) {
        const px = Math.cos(sh.ang) * sh.spd * breakQ;
        const py = Math.sin(sh.ang) * sh.spd * breakQ;
        const sz = sh.sz * (1 - breakQ * .35);
        front.save();
        front.translate(px, py);
        front.rotate(sh.ang + breakQ * sh.spin);
        front.globalAlpha = ramp(0, .06, breakQ) * (1 - breakQ) * .92;
        front.fillStyle = sh.col;
        front.strokeStyle = '#ffffff';
        front.lineWidth = .8;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .48, 0); front.lineTo(0, sz); front.lineTo(-sz * .48, 0);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 4 === 0 && breakQ > 0 && breakQ < 1) {
        const d = (1 - (1 - breakQ) ** 2) * (60 + 290 * z);
        spark(c * d, s * d, -c * 18 * (1 - breakQ), -s * 18 * (1 - breakQ), 1.0 + v * 1.8, (1 - breakQ) * .82, w > .45);
      } else if (t < slashAt && i % 3 === 0) {
        const rad = 110 + 180 * u;
        const a = v * tau + t * 2.2;
        spark(Math.cos(a) * rad, Math.sin(a) * rad, 0, -6, .9 + z * 1.3, pulse(t, .06, .18, slashAt - .02, slashAt) * .48, w > .5);
      }
    }
  });

  return t => {
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    const ancVis = pulse(t, .04, .18, .82, .96);
    anchors.forEach((a, i) => {
      const pt = i === 0 ? leftAnchor : rightAnchor;
      put(a, `translate(${pt.x} ${pt.y}) rotate(${(t * 42 * (i ? -1 : 1)).toFixed(1)})`, ancVis.toFixed(3));
    });

    const br = ramp(slashAt, slashAt + .26, t);
    const ringVis = pulse(t, .06, .20, .70, .90) * (1 - br * .35);
    put(leftHalf, `translate(${(-92 * br).toFixed(1)} ${(26 * br).toFixed(1)}) rotate(${(-18 * br + t * 18 * (1 - br)).toFixed(1)})`, ringVis.toFixed(3));
    put(rightHalf, `translate(${(92 * br).toFixed(1)} ${(-26 * br).toFixed(1)}) rotate(${(18 * br + t * 18 * (1 - br)).toFixed(1)})`, ringVis.toFixed(3));

    // Rule Breaker 自左下侧面挑斩而出
    const sweep = ramp(.34, .56, t);
    put(dagger, `translate(${lerp(-285, 255, sweep).toFixed(1)} ${lerp(158, -138, sweep).toFixed(1)}) rotate(-30) scale(${(1.0 + .16 * pulse(t, .34, .48, .54, .68)).toFixed(2)})`,
      pulse(t, .24, .35, .72, .88).toFixed(3));

    const cutA = pulse(t, slashAt - .02, slashAt + .015, slashAt + .08, .72);
    cutArc.setAttribute('opacity', (cutA * .68).toFixed(3));
    cutCore.setAttribute('opacity', (cutA * .98).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
