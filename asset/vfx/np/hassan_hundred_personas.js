import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 027 · 百貌哈桑 · 妄想幻象（Zabaniya · Delusional Illusion）。
// 5.6s 对标分镜（一枚面具轮廓闪现 → 多重影从不同深度错步散开 → 所有影子向不同方向退场）：
// 1. 0.00–0.22 孤面初现：冷蓝深夜迷雾，中央闪现一枚惨白骨雕骷髅面具（幽蓝瞳光）。
// 2. 0.20–0.48 多重错步：面具骤然裂化，14 道身披兜帽长袍、戴森白骨面的百貌刺客残影**分远/中/近 3 景深错步扇形散开**铺满画面！
// 3. 0.46–0.74 群影齐袭：18 道冷冽银青短刃掷击轨线与交叉斩光自全部 14 道幻影同时扑向靶心 (0, 12)（t=0.520 齐中迸发连环火星、微震与暗影环）！
// 4. 0.74–1.00 四散退场：所有黑袍幻影各自沿不同方向高速掠离画面消入夜雾。
const defaults = { id: 'hassan_hundred_personas', mainColor: '#A4C3FA', subColor: '#EEFFFF', durationMs: 5600 };
const tau = Math.PI * 2;
const ambushAt = .52;
const cx0 = 0, cy0 = 12;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawHundredPersonas);
}

function shake(t) {
  if (t < ambushAt || t >= ambushAt + .18) return { sx: 0, sy: 0 };
  const amp = 10.5 * (1 - (t - ambushAt) / .18) ** 1.5;
  return { sx: Math.sin(t * 282) * amp, sy: Math.cos(t * 246 + .5) * amp };
}

// 精雕白骨哈桑骷髅面具 + 黑袍刺客半身剪影
function makePhantom(fx, parent, rimCol, withCloak = true) {
  const { group, path, add } = fx;
  const g = group(parent);
  if (withCloak) {
    // 尖顶兜帽与翻飞黑袍
    path(g, 'M0 -56 L-28 -36 L-44 12 L-56 78 L-18 68 L0 86 L20 68 L58 78 L42 12 L28 -36 Z',
      { fill: '#08101c', stroke: rimCol, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
    path(g, 'M-22 -24 L-32 42 M22 -24 L34 42', { stroke: rimCol, 'stroke-width': .9, opacity: .45, fill: 'none' });
  }
  // 惨白骷髅面具
  const mask = group(g, withCloak ? 'translate(0 -18) scale(.72)' : 'scale(2.0)');
  path(mask, 'M0 -34 L22 -20 L24 6 L12 24 L0 32 L-12 24 L-24 6 L-22 -20 Z',
    { fill: '#eef6ff', stroke: rimCol, 'stroke-width': 1.6 });
  // 面颊暗影与骨缝
  path(mask, 'M-16 8 L-6 18 L0 12 L6 18 L16 8', { stroke: '#607898', 'stroke-width': 1.5, fill: 'none' });
  // 深邃眼窝 + 寒青瞳芒
  path(mask, 'M-15 -6 L-4 -10 L-5 -1 Z M15 -6 L4 -10 L5 -1 Z', { fill: '#081220' });
  add(mask, 'circle', { cx: -9, cy: -5, r: 2.2, fill: '#9eeaff' });
  add(mask, 'circle', { cx: 9, cy: -5, r: 2.2, fill: '#9eeaff' });
  // 额前暗青纹章
  path(mask, 'M0 -28 L4 -19 L0 -14 L-4 -19 Z', { fill: '#3b82f6', opacity: .82 });
  return g;
}

function drawHundredPersonas(fx) {
  const { scene, svg, group, path, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-hp-sky`, cx: .5, cy: .5, r: .80 });
  [[0, '#162844', .90], [.54, '#091426', .95], [1, '#02060e', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-hp-sky)`, opacity: 0 });

  // 首幕中央孤面
  const heroMask = makePhantom(fx, root, sub, false);

  // 14 道不同景深错步散开的百貌刺客残影
  const pSpecs = [
    // 远景（5）
    { x: -420, y: -155, s: .56, ex: -760, ey: -260, delay: .20 },
    { x: -195, y: -190, s: .52, ex: -320, ey: -440, delay: .22 },
    { x: 0,    y: -215, s: .50, ex: 0,    ey: -460, delay: .21 },
    { x: 205,  y: -185, s: .52, ex: 340,  ey: -440, delay: .23 },
    { x: 430,  y: -148, s: .56, ex: 760,  ey: -260, delay: .21 },
    // 中景（5）
    { x: -490, y: 12,   s: .78, ex: -790, ey: -10,  delay: .24 },
    { x: -290, y: -62,  s: .74, ex: -620, ey: -190, delay: .26 },
    { x: 295,  y: -58,  s: .74, ex: 620,  ey: -190, delay: .26 },
    { x: 495,  y: 18,   s: .78, ex: 790,  ey: -10,  delay: .25 },
    { x: -120, y: 145,  s: .82, ex: -310, ey: 440,  delay: .28 },
    // 近景（4）
    { x: -390, y: 158,  s: 1.04, ex: -780, ey: 310, delay: .29 },
    { x: 140,  y: 148,  s: .84,  ex: 320,  ey: 440, delay: .28 },
    { x: 410,  y: 162,  s: 1.06, ex: 780,  ey: 310, delay: .30 },
    { x: -565, y: 132,  s: .96,  ex: -820, ey: 240, delay: .31 }
  ].map(sp => ({ ...sp, node: makePhantom(fx, root, main, true) }));

  // 18 道短刃投掷与交错斩痕（自众幻影扑向靶心！）
  const dRand = randomSource((opts.seed ?? 137) + 2701);
  const dirks = Array.from({ length: 18 }, (_, i) => {
    const src = pSpecs[i % pSpecs.length];
    return { sx: src.x, sy: src.y - 12, delay: .455 + (i % 5) * .013 + dRand() * .006 };
  });

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#060c18', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#e8f4ff', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    const hit = pulse(t, ambushAt - .01, ambushAt + .03, .66, .78);
    light(back, cx0, cy0, 260, 220, pulse(t, .04, .20, .82, .96) * .36, false);

    // 18 道银青飞刃齐袭轨迹 + 靶心交错闪光
    for (const dk of dirks) {
      const q = (t - dk.delay) / .068;
      if (q <= 0 || q > 1.8) continue;
      const clamped = Math.min(1, q);
      const px = lerp(dk.sx, cx0, clamped);
      const py = lerp(dk.sy, cy0, clamped);
      const tx0 = lerp(dk.sx, cx0, Math.max(0, q - .55));
      const ty0 = lerp(dk.sy, cy0, Math.max(0, q - .55));
      const fade = q <= 1 ? 1 : clamp(1 - (q - 1) / .8);
      front.save();
      front.strokeStyle = main;
      front.lineWidth = 4.6 * fade;
      front.globalAlpha = .68 * fade;
      front.beginPath(); front.moveTo(tx0, ty0); front.lineTo(px, py); front.stroke();
      front.strokeStyle = '#ffffff';
      front.lineWidth = 1.6 * fade;
      front.globalAlpha = .96 * fade;
      front.beginPath(); front.moveTo(tx0, ty0); front.lineTo(px, py); front.stroke();
      front.restore();
    }

    if (hit > 0) {
      light(front, cx0, cy0, 210 * hit + 24, 210 * hit + 24, hit * .92, true);
      for (let j = 0; j < 4; j++) {
        const rq = clamp((t - ambushAt - j * .030) / .22);
        if (rq <= 0 || rq >= 1) continue;
        arc(front, cx0, cy0, 24 + 260 * Math.sqrt(rq), 24 + 260 * Math.sqrt(rq), 0, tau, j % 2 ? '#ffffff' : main, 3.6 - 2.4 * rq, (1 - rq) ** 1.25);
      }
      // 交叉短刃星芒
      front.save();
      front.translate(cx0, cy0);
      for (let k = 0; k < 6; k++) {
        front.rotate(Math.PI / 6);
        front.strokeStyle = k % 2 ? '#ffffff' : main;
        front.lineWidth = 2.6 * hit;
        front.globalAlpha = hit * .9;
        front.beginPath(); front.moveTo(-125 * hit, 0); front.lineTo(125 * hit, 0); front.stroke();
      }
      front.restore();
    }

    for (const { i, u, v, w, z, c, s } of pool) {
      if (hit > 0) {
        const q = (t - ambushAt - u * .06) / (.16 + v * .18);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2) * (50 + 310 * z);
        spark(cx0 + c * d, cy0 + s * d, -c * 24 * (1 - q), -s * 24 * (1 - q), 1.0 + v * 1.8, (1 - q) * .9, w > .45);
      } else if (i % 4 === 0) {
        const px = (u - .5) * 1240;
        const py = ((v + t * .12) % 1 - .5) * 700;
        spark(px, py, 0, -6 * z, .8 + z * 1.2, pulse(t, .04, .18, .86, .98) * .28, z > .5);
      }
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));

    // 首幕孤面闪现 → 分裂消隐
    const heroFlicker = pulse(t, .02, .08, .22, .32) * (.85 + .15 * Math.sin(t * 48));
    put(heroMask, `translate(${cx0} ${cy0 - 16}) scale(${(1 + .18 * ramp(.18, .32, t)).toFixed(2)})`, heroFlicker.toFixed(3));

    // 14 道幻影错步散开 → 齐袭 → 四散退场！
    const exitQ = ramp(.72, .94, t);
    pSpecs.forEach(sp => {
      const enter = ramp(sp.delay, sp.delay + .12, t);
      const px = lerp(lerp(0, sp.x, enter), sp.ex, exitQ ** 1.35);
      const py = lerp(lerp(-16, sp.y, enter), sp.ey, exitQ ** 1.35);
      const vis = enter * (1 - ramp(.84, .96, t)) * (sp.s < .6 ? .68 : sp.s < .9 ? .84 : .95);
      put(sp.node, `translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${sp.s.toFixed(2)})`, vis.toFixed(3));
    });

    darkFlash.setAttribute('opacity', (pulse(t, ambushAt - .004, ambushAt + .001, ambushAt + .004, ambushAt + .006) * .48).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, ambushAt + .001, ambushAt + .004, ambushAt + .007, ambushAt + .012) * .44).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
