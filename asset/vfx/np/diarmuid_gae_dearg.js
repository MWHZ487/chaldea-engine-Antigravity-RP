import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 023 · 迪尔姆德 · 破魔的红蔷薇 / 必灭的黄蔷薇（Gáe Dearg & Gáe Buidhe）。
// 5.6s 对标分镜（一长一短双枪分置两侧 → 红线切开外环，黄线贴内缘折入 → 长线先撤，短痕独留）：
// 1. 0.00–0.26 双枪分置：深翠暗青凯尔特夜幕，中央旋转三层魔力护盾，左侧修长红枪「破魔红蔷薇」与右侧短悍金枪「必灭黄蔷薇」分置压阵。
// 2. 0.26–0.48 红蔷破魔：红枪沿左上→右下挥出极锐绯红新月斩弧（hit1=0.34），物理切开并崩碎翠绿魔力护盾为 44 枚折射晶屑！
// 3. 0.46–0.74 黄蔷折入：黄枪紧贴缺口内缘自右上→左下疾刺折入（hit2=0.56），刻下燃烧金色诅咒铭文的炽金绯红 X 字永劫创痕与震屏爆环！
// 4. 0.72–1.00 长线先撤 · 短痕独留：绯红长痕率先退去，唯留无法愈合的短促黄金诅咒创痕孤燃至幕末。
const defaults = { id: 'diarmuid_gae_dearg', mainColor: '#E63946', subColor: '#FFD166', durationMs: 5600 };
const tau = Math.PI * 2;
const hit1 = .34, hit2 = .56;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawDualSpears);
}

function shake(t) {
  let amp = 0;
  if (t >= hit1 && t < hit1 + .14) amp = 8.5 * (1 - (t - hit1) / .14) ** 1.45;
  if (t >= hit2 && t < hit2 + .22) amp = Math.max(amp, 13.5 * (1 - (t - hit2) / .22) ** 1.45);
  if (amp < .06) return { sx: 0, sy: 0 };
  return { sx: Math.sin(t * 266) * amp, sy: Math.cos(t * 232 + .6) * amp };
}

// 精雕魔枪（长红枪 Gáe Dearg / 短金枪 Gáe Buidhe）
function makeDualSpear(fx, parent, shaftCol, bladeFill, rimCol, isLong) {
  const { group, path, add } = fx;
  const g = group(parent);
  const backLen = isLong ? -245 : -165;
  const tipLen = isLong ? 148 : 112;
  // 长/短木杆与绷布缠纹
  path(g, `M${backLen} -4 L-20 -4.5 L-20 4.5 L${backLen} 4 Z`, { fill: shaftCol, stroke: rimCol, 'stroke-width': .9 });
  const wraps = isLong ? 9 : 6;
  for (let i = 0; i < wraps; i++) {
    const wx = backLen + 20 + i * ((Math.abs(backLen) - 42) / wraps);
    add(g, 'line', { x1: wx, y1: -4.5, x2: wx + 8, y2: 4.5, stroke: isLong ? '#ff9db0' : '#ffe8a2', 'stroke-width': 1.4, opacity: .78 });
  }
  // 护颈金箍
  path(g, 'M-24 -11 L-8 -15 L0 0 L-8 15 L-24 11 Z', { fill: '#2a1614', stroke: rimCol, 'stroke-width': 1.1 });
  // 双面折光尖刃（红蔷薇偏长锐，黄蔷薇带微锯齿诅咒槽）
  if (isLong) {
    path(g, `M-8 -12 L34 -16 L${tipLen} 0 L34 16 L-8 12 Z`, { fill: bladeFill, stroke: rimCol, 'stroke-width': 1.3 });
    path(g, `M-4 0 L${tipLen - 2} 0`, { stroke: '#fff0f3', 'stroke-width': 2.0 });
  } else {
    path(g, `M-8 -11 L26 -14 L52 -8 L70 -11 L${tipLen} 0 L70 11 L52 8 L26 14 L-8 11 Z`,
      { fill: bladeFill, stroke: rimCol, 'stroke-width': 1.3 });
    path(g, `M-4 0 L${tipLen - 2} 0`, { stroke: '#fffbe6', 'stroke-width': 2.0 });
  }
  return g;
}

function drawDualSpears(fx) {
  const { scene, svg, group, path, ring, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-dg-sky`, cx: .5, cy: .5, r: .80 });
  [[0, '#182c22', .90], [.52, '#0c1612', .95], [1, '#040806', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const redBlade = add(defs, 'linearGradient', { id: `${prefix}-dg-red`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#6a0418'], [.55, '#e63946'], [1, '#fff0f3']].forEach(([off, col]) => add(redBlade, 'stop', { offset: off, 'stop-color': col }));
  const goldBlade = add(defs, 'linearGradient', { id: `${prefix}-dg-gold`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#784808'], [.55, '#f5b82e'], [1, '#fffbe6']].forEach(([off, col]) => add(goldBlade, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-dg-sky)`, opacity: 0 });

  // 待破魔力护盾三层环（红蔷薇切破外环！）
  const shield = group(root);
  ring(shield, 152, '#52e0a8', 3.0, '34 12');
  ring(shield, 118, '#a7f3d0', 1.8, '12 8');
  ring(shield, 82, '#e6fff4', 1.4);

  // 第一击：破魔红蔷薇长线（斜切外环）
  const redSlash = group(root);
  path(redSlash, 'M-495 0 Q0 -26 495 0 Q0 26 -495 0 Z', { fill: main, opacity: .82 });
  path(redSlash, 'M-450 0 Q0 -8 450 0 Q0 8 -450 0 Z', { fill: '#ffe5ec' });

  // 第二击：必灭黄蔷薇短痕（紧贴内缘折入，独留最后！）
  const goldSlash = group(root);
  path(goldSlash, 'M-265 0 Q0 -28 265 0 Q0 28 -265 0 Z', { fill: sub, opacity: .88 });
  path(goldSlash, 'M-235 0 Q0 -9 235 0 Q0 9 -235 0 Z', { fill: '#fffdf2' });
  // 诅咒金色锯齿荆纹
  path(goldSlash, 'M-150 -10 L-100 12 L-50 -14 L0 12 L50 -14 L100 12 L150 -10',
    { stroke: '#ff9d2e', 'stroke-width': 2.0, fill: 'none', opacity: .85 });

  // 一长一短双枪实体
  const redSpear = makeDualSpear(fx, root, '#4e0a16', `url(#${prefix}-dg-red)`, '#ffccd5', true);
  const goldSpear = makeDualSpear(fx, root, '#4a3208', `url(#${prefix}-dg-gold)`, '#fff3c4', false);

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#120804', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fff6d8', opacity: 0 });

  const sRand = randomSource((opts.seed ?? 137) + 2301);
  const shards = Array.from({ length: 44 }, () => ({
    a: sRand() * tau, spd: 130 + sRand() * 340, sz: 5 + sRand() * 11, spin: (sRand() - .5) * 12
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const q1 = (t - hit1) / .36;
    const q2 = (t - hit2) / .38;
    if (q1 > 0 && q1 < 1) {
      light(front, 0, 0, 260 * (1 - q1 * .5), 140, (1 - q1) * .88, true);
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const sh of shards) {
        const px = Math.cos(sh.a) * sh.spd * q1, py = Math.sin(sh.a) * sh.spd * q1;
        front.save(); front.translate(px, py); front.rotate(sh.a + q1 * sh.spin);
        front.globalAlpha = (1 - q1) * .92;
        front.fillStyle = '#34d399'; front.strokeStyle = '#e6fff4'; front.lineWidth = .9;
        front.beginPath();
        front.moveTo(0, -sh.sz); front.lineTo(sh.sz * .52, 0); front.lineTo(0, sh.sz); front.lineTo(-sh.sz * .52, 0);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }
    if (q2 > 0 && q2 < 1) {
      light(back, 0, 0, 320, 220, (1 - q2) * .74, true);
      for (let j = 0; j < 4; j++) {
        const rq = clamp((t - hit2 - j * .036) / .24);
        if (rq <= 0 || rq >= 1) continue;
        arc(front, 0, 0, 32 + 340 * Math.sqrt(rq), (32 + 340 * Math.sqrt(rq)) * .34, 0, tau, j % 2 ? main : sub, 4.2 - 2.7 * rq, (1 - rq) ** 1.2);
      }
    }

    // 诅咒金烬持续绕短痕微燃（0.62..0.96）
    const emberA = pulse(t, hit2, hit2 + .06, .88, .98);
    for (const { i, u, v, w, z, c, s } of pool) {
      if (q1 > 0 && q1 < 1 && i % 2 === 0) {
        const d = (1 - (1 - q1) ** 2) * (70 + 320 * z);
        spark(c * d, s * d, -c * 24 * (1 - q1), -s * 24 * (1 - q1), 1.2 + v * 2, (1 - q1) * .92, false);
      } else if (emberA > 0 && i % 3 === 0) {
        const px = (u - .5) * 340;
        const py = (v - .5) * 140 - ((t * 48 + w * 40) % 70);
        spark(px, py, 0, -14 * z, .9 + z * 1.5, emberA * (.28 + .42 * w), true);
      }
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));

    const shScale = 1 + .42 * ramp(hit1, hit1 + .14, t);
    put(shield, `rotate(${(t * 30).toFixed(1)}) scale(${shScale.toFixed(2)})`, pulse(t, .04, .16, hit1, hit1 + .12).toFixed(3));

    // 双枪分置两侧 → 先后掠阵刺穿
    const rSw = ramp(hit1 - .06, hit1 + .06, t);
    put(redSpear, `translate(${lerp(-355, 290, rSw).toFixed(1)} ${lerp(-180, 150, rSw).toFixed(1)}) rotate(28)`,
      pulse(t, .06, .18, hit1 + .08, hit1 + .22).toFixed(3));
    const gSw = ramp(hit2 - .06, hit2 + .06, t);
    put(goldSpear, `translate(${lerp(335, -230, gSw).toFixed(1)} ${lerp(-165, 118, gSw).toFixed(1)}) rotate(150)`,
      pulse(t, .08, .22, hit2 + .08, hit2 + .22).toFixed(3));

    // 长红痕率先退场（0.64..0.78），短金痕独留至幕末（0.96）！
    const r1 = pulse(t, hit1 - .02, hit1 + .02, .64, .78);
    const r2 = pulse(t, hit2 - .02, hit2 + .02, .86, .98);
    put(redSlash, `rotate(28) scale(${(.35 + .7 * ramp(hit1 - .02, hit1 + .04, t)).toFixed(2)} ${(.5 + .5 * r1).toFixed(2)})`, r1.toFixed(3));
    put(goldSlash, `rotate(-30) scale(${(.35 + .7 * ramp(hit2 - .02, hit2 + .04, t)).toFixed(2)} ${(.5 + .5 * r2).toFixed(2)})`, r2.toFixed(3));

    darkFlash.setAttribute('opacity', (pulse(t, hit2 - .004, hit2 + .001, hit2 + .004, hit2 + .006) * .48).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, hit2 + .001, hit2 + .004, hit2 + .007, hit2 + .012) * .44).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
