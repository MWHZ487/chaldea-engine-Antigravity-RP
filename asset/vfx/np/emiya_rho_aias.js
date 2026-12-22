import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 008 · 卫宫〔Archer〕 / 卫宫士郎 · 炽天覆七重圆环（Rho Aias）。
// 5.4s 对标 R1 分镜（一根光脉分成七支 → 花瓣逐层撑开，撞点沿瓣缘传导 → 受力一面先碎成薄片）：
// 1. 0.00–0.22 光脉七分：暮靛天幕下，一道青紫魔力光脉自中心裂分七支结晶脉络（Trace On）。
// 2. 0.20–0.46 七瓣逐开：7 层 3D 透视倾角紫晶七瓣花盾依次向前绽开（外大内小，锐利折面高光与瓣缘粉白光刃）。
// 3. 0.44–0.76 冲撞承压与外瓣崩碎：右方袭来赤金敌方光枪束，t=0.480 正面轰击最外层花瓣！冲击涟漪沿瓣缘飞速传导，外层 1–4 瓣逐一碎成 56 枚翻转折射紫粉晶屑，内层 5–7 瓣亮如白昼将光束硬生生偏折爆散！
// 4. 0.76–1.00 残瓣余辉：幸存内瓣缓缓收拢淡化为漫天粉紫微尘。
const defaults = { id: 'emiya_rho_aias', mainColor: '#D966FF', subColor: '#FFE0F5', durationMs: 5400 };
const tau = Math.PI * 2;
const hitT = .48;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRhoAias);
}

// 锁步震屏（光束撞击外盾瞬间持续高频震荡）
function shake(t) {
  if (t < hitT || t >= hitT + .26) return { sx: 0, sy: 0 };
  const decay = (1 - (t - hitT) / .26) ** 1.35;
  const amp = 13.0 * decay;
  return {
    sx: (Math.sin(t * 276) * .65 + Math.cos(t * 412) * .35) * amp,
    sy: (Math.cos(t * 238 + .5) * .6 + Math.sin(t * 360) * .4) * amp
  };
}

// 绘制单层精雕七瓣水晶花盾（透视压缩 X 轴营造朝右迎敌的 3D 立体叠层！）
function makePetalLayer(fx, parent, rBase, fillCol, rimCol, isOuter) {
  const { group, path, ring, add } = fx;
  const g = group(parent);
  // 内支撑星环
  ring(g, rBase * .52, rimCol, 1.1, '14 8');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 360 - 90;
    const pg = group(g, `rotate(${a.toFixed(1)})`);
    const w = rBase * .42;
    const tip = rBase * 1.18;
    // 左暗面 / 右受光面 折角花瓣（水晶立体切面！）
    path(pg, `M0 ${-rBase * .12} L${-w} ${-rBase * .62} L0 ${-tip} Z`,
      { fill: fillCol, 'fill-opacity': isOuter ? .26 : .38, stroke: rimCol, 'stroke-width': isOuter ? 1.5 : 1.8 });
    path(pg, `M0 ${-rBase * .12} L${w} ${-rBase * .62} L0 ${-tip} Z`,
      { fill: rimCol, 'fill-opacity': isOuter ? .18 : .28, stroke: '#ffffff', 'stroke-width': isOuter ? 1.0 : 1.4 });
    // 花瓣中脊亮脉
    add(pg, 'line', { x1: 0, y1: -rBase * .16, x2: 0, y2: -tip * .94, stroke: '#fff2fa', 'stroke-width': 1.2, opacity: .78 });
  }
  return g;
}

function drawRhoAias(fx) {
  const { scene, svg, group, path, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-ra-sky`, cx: .38, cy: .5, r: .80 });
  [[0, '#2a103e', .90], [.52, '#140822', .95], [1, '#06020e', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const petalG = add(defs, 'linearGradient', { id: `${prefix}-ra-petal`, x1: 0, y1: 0, x2: 0, y2: 1 });
  [[0, '#fff0fa'], [.45, sub], [1, '#581c87']].forEach(([off, col]) => add(petalG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-ra-sky)`, opacity: 0 });

  // 1. 首幕光脉七分（Trace On 投影主线裂分七支）
  const veinsGroup = group(root);
  add(veinsGroup, 'line', { x1: -560, y1: 0, x2: -60, y2: 0, stroke: '#72e8ff', 'stroke-width': 2.6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * tau - Math.PI / 2;
    path(veinsGroup, `M-60 0 Q${(-60 + Math.cos(a) * 65).toFixed(1)} ${(Math.sin(a) * 65).toFixed(1)} ${(Math.cos(a) * 185).toFixed(1)} ${(Math.sin(a) * 185).toFixed(1)}`,
      { stroke: i % 2 ? sub : '#72e8ff', 'stroke-width': 2.2, fill: 'none', opacity: .88 });
  }

  // 2. 7 层立体叠开七瓣花盾（index 0 = 最内层幸存核心，index 6 = 最外层迎击面）
  const layers = Array.from({ length: 7 }, (_, i) => {
    const isOuter = i >= 3;
    const xBase = lerp(-240, 128, i / 6);
    const rBase = lerp(96, 178, i / 6);
    const shatterAt = isOuter ? (hitT + (6 - i) * .042) : 9.9; // 受力最外层 6→5→4→3 逐层崩碎！
    const node = makePetalLayer(fx, root, rBase, `url(#${prefix}-ra-petal)`, isOuter ? main : '#f5d0fe', isOuter);
    return { i, xBase, rBase, shatterAt, isOuter, node };
  });

  // 3. 右侧来袭敌方赤金光枪束
  const beamGroup = group(root);
  path(beamGroup, 'M690 -44 L96 -14 L96 14 L690 44 Z', { fill: '#ff2e55', opacity: .72 });
  path(beamGroup, 'M690 -18 L96 -5 L96 5 L690 18 Z', { fill: '#ffd166', opacity: .94 });
  path(beamGroup, 'M690 -6 L96 -2 L96 2 L690 6 Z', { fill: '#ffffff' });

  // 56 枚翻转折射紫粉结晶碎屑（外 4 层逐一碎裂）
  const shRand = randomSource((opts.seed ?? 137) + 808);
  const shards = Array.from({ length: 56 }, (_, k) => {
    const layerIdx = 3 + (k % 4);
    const sp = layers[layerIdx];
    const ang = (shRand() - .5) * Math.PI * 1.4 + Math.PI * (shRand() > .7 ? 0 : 1);
    return {
      ox: sp.xBase + (shRand() - .5) * 40,
      oy: (shRand() - .5) * sp.rBase * 1.3,
      at: sp.shatterAt + shRand() * .035,
      vx: Math.cos(ang) * (120 + shRand() * 340) + 90,
      vy: Math.sin(ang) * (110 + shRand() * 290),
      sz: 6 + shRand() * 13,
      rot: shRand() * tau,
      spin: (shRand() - .5) * 14,
      pink: k % 2 === 0
    };
  });

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#180424', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fff0fb', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const openGlow = pulse(t, .16, .34, .82, .96);
    const impact = pulse(t, hitT - .01, hitT + .03, .66, .80);
    light(back, -40, 0, 320, 260, openGlow * .42, false);

    // 撞点沿瓣缘传导的紫白光弧波（hitT..0.76）
    if (impact > 0) {
      light(front, 108, 0, 195 * impact + 40, 240 * impact + 40, impact * .92, true);
      for (let j = 0; j < 4; j++) {
        const rq = ((t - hitT - j * .038) % .22) / .22;
        if (t < hitT + j * .038 || rq <= 0 || rq >= 1) continue;
        const rad = 28 + 260 * Math.sqrt(rq);
        arc(front, lerp(128, -28, j / 4), 0, rad * .42, rad, 0, tau,
          j % 2 ? '#ffffff' : '#ff9de2', 4.0 - 2.6 * rq, (1 - rq) ** 1.2 * impact);
      }
      // 偏折向右上/右下的锥形赤金反溅光流
      for (const sgn of [-1, 1]) {
        front.save();
        front.fillStyle = '#ff9c42';
        front.globalAlpha = impact * .62;
        front.beginPath();
        front.moveTo(96, 0);
        front.quadraticCurveTo(210, sgn * 80, 390, sgn * 290);
        front.quadraticCurveTo(230, sgn * 120, 96, sgn * 12);
        front.closePath(); front.fill();
        front.fillStyle = '#fff6d8';
        front.globalAlpha = impact * .92;
        front.beginPath();
        front.moveTo(96, 0);
        front.quadraticCurveTo(195, sgn * 84, 345, sgn * 255);
        front.quadraticCurveTo(205, sgn * 102, 96, sgn * 5);
        front.closePath(); front.fill();
        front.restore();
      }
    }

    // 受力外层崩碎的 56 枚折射结晶薄片
    front.save();
    front.globalCompositeOperation = 'source-over';
    for (const sh of shards) {
      const q = (t - sh.at) / .38;
      if (q <= 0 || q >= 1) continue;
      const px = sh.ox + sh.vx * q;
      const py = sh.oy + sh.vy * q + .5 * 220 * q * q;
      const sz = sh.sz * (1 - q * .35);
      front.save();
      front.translate(px, py);
      front.rotate(sh.rot + q * sh.spin);
      front.globalAlpha = ramp(0, .05, q) * (1 - q) * .92;
      front.fillStyle = sh.pink ? 'rgba(255, 190, 238, .72)' : 'rgba(182, 114, 255, .68)';
      front.strokeStyle = '#ffffff';
      front.lineWidth = 1.2;
      front.beginPath();
      front.moveTo(0, -sz); front.lineTo(sz * .56, -sz * .12); front.lineTo(sz * .18, sz * .9); front.lineTo(-sz * .52, sz * .24);
      front.closePath(); front.fill(); front.stroke();
      front.restore();
    }
    front.restore();

    // 粒子池：花盾星屑 / 撞击火花
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 3 === 0) {
        const px = -260 + u * 520;
        const py = (v - .5) * 380;
        spark(px, py, c * 8, -10 * z, .9 + z * 1.4, openGlow * (.26 + .42 * w), z > .45);
      } else if (impact > 0) {
        const q = (t - hitT - u * .08) / (.16 + v * .18);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2) * (60 + 360 * z);
        const vx = Math.abs(c) * .9 + .3, vy = s;
        spark(108 + vx * d, vy * d, -vx * 30 * (1 - q), -vy * 24 * (1 - q),
          1.3 + v * 2.1, (1 - q) * impact * .95, w > .38);
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(veinsGroup, `scale(${(.4 + .6 * ramp(.02, .16, t)).toFixed(2)})`, pulse(t, .02, .12, .24, .34));

    // 7 层依次撑开 → 撞击微缩抗压 → 外 4 层依次崩碎 → 内 3 层稳守收拢
    const bendBack = pulse(t, hitT, hitT + .05, .64, .78) * 28;
    const outroFold = ramp(.76, .96, t);
    layers.forEach(sp => {
      const openDelay = .16 + sp.i * .030;
      const openQ = ramp(openDelay, openDelay + .14, t);
      const shatterQ = ramp(sp.shatterAt, sp.shatterAt + .055, t);
      const vis = openQ * (1 - shatterQ) * (1 - outroFold);
      const perspX = lerp(.22, .48, openQ);
      const scY = lerp(.35, 1.0, openQ) * (1 - outroFold * .65) * (1 + shatterQ * .16);
      const curX = sp.xBase - bendBack * (sp.i / 6) - outroFold * 60;
      put(sp.node, `translate(${curX.toFixed(1)} 0) scale(${(perspX * scY).toFixed(3)} ${scY.toFixed(3)})`, vis.toFixed(3));
    });

    // 来袭赤金光枪束（0.43 快速刺入 → 0.48 撞停 → 0.72 偏折消散）
    const beamIn = ramp(.42, hitT, t);
    const beamOut = 1 - ramp(.68, .78, t);
    const beamShift = lerp(580, 0, beamIn);
    put(beamGroup, `translate(${beamShift.toFixed(1)} 0) scale(1 ${(.6 + .4 * pulse(t, hitT, hitT + .04, .66, .74)).toFixed(2)})`,
      (beamIn > 0 ? beamOut : 0).toFixed(3));

    // 极短反差闪光（0.494 前清净！）
    darkFlash.setAttribute('opacity', (pulse(t, hitT - .004, hitT + .001, hitT + .003, hitT + .005) * .48).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, hitT + .001, hitT + .004, hitT + .007, hitT + .013) * .46).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
