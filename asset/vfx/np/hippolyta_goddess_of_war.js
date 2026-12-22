import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 希波吕忒 · 战神军带（Goddess of War）
// 5.6s 五拍编排：赤金军带纹章环身炸亮 → 双马蹄印疾冲与青铜战斧蓄势 → 凝滞锁锋 → 斜斩烈焰十字冲击波 → 战火余烬
// 1. 0.00–0.20 战神军带展纹：希腊回纹金环与赤金军带斜向环绕炸亮，燃起战场烽烟
// 2. 0.20–0.44 铁蹄疾冲与战斧蓄力：成对烈焰马蹄印踏过冲锋路线，青铜双刃战斧拉弓式后蓄
// 3. 0.44–0.51 战意锁锋：军带纹章紧锁闪颤，战斧新月刃缘亮起刺目金白星芒
// 4. 0.51–0.79 烈焰斜斩与十字战火：双刃战斧横扫炽焰弧光，中心爆开巨大十字战火冲击波与盾纹激波环
// 5. 0.79–1.00 余烬归寂：十字烈光收束为金红细痕，烽火火星缓缓升空消散
const defaults = {
  id: 'hippolyta_goddess_of_war',
  mainColor: '#FF6A26',
  subColor: '#FFE082',
  durationMs: 5600
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawHippolytaWar);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  if (t >= 0.44 && t < 0.51) {
    amp = 2.4 * ramp(0.44, 0.51, t);
  } else if (t >= 0.51 && t < 0.72) {
    amp = 19 * (1 - (t - 0.51) / 0.21) ** 1.45;
    biasX = 1.35;
  } else if (t >= 0.72 && t < 0.84) {
    amp = 3.6 * (1 - ramp(0.72, 0.84, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 270) * 0.58 + Math.cos(t * 425 + 0.5) * 0.42) * amp * biasX,
    sy: (Math.cos(t * 305 + 0.8) * 0.56 + Math.sin(t * 458 + 1.6) * 0.44) * amp
  };
}

function horseshoePath(sz) {
  return `M${(-sz * 0.72).toFixed(1)} ${(-sz * 0.68).toFixed(1)} ` +
    `C${(-sz * 1.05).toFixed(1)} ${(sz * 0.15).toFixed(1)} ${(-sz * 0.65).toFixed(1)} ${(sz * 0.95).toFixed(1)} 0 ${(sz * 0.95).toFixed(1)} ` +
    `C${(sz * 0.65).toFixed(1)} ${(sz * 0.95).toFixed(1)} ${(sz * 1.05).toFixed(1)} ${(sz * 0.15).toFixed(1)} ${(sz * 0.72).toFixed(1)} ${(-sz * 0.68).toFixed(1)} ` +
    `L${(sz * 0.42).toFixed(1)} ${(-sz * 0.52).toFixed(1)} ` +
    `C${(sz * 0.62).toFixed(1)} ${(sz * 0.08).toFixed(1)} ${(sz * 0.36).toFixed(1)} ${(sz * 0.58).toFixed(1)} 0 ${(sz * 0.58).toFixed(1)} ` +
    `C${(-sz * 0.36).toFixed(1)} ${(sz * 0.58).toFixed(1)} ${(-sz * 0.62).toFixed(1)} ${(sz * 0.08).toFixed(1)} ${(-sz * 0.42).toFixed(1)} ${(-sz * 0.52).toFixed(1)} Z`;
}

function drawHippolytaWar(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 7731) + 11);

  // 赤金烽火战场背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '52%', r: '80%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#5E1E08', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#210A04', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#090302', 'stop-opacity': 0.99 });

  // 青铜战斧金属渐变
  const bronzeGrad = add(defs, 'linearGradient', { id: `${prefix}-bronze`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(bronzeGrad, 'stop', { offset: '0%', 'stop-color': '#FFF3C4' });
  add(bronzeGrad, 'stop', { offset: '34%', 'stop-color': '#E89B35' });
  add(bronzeGrad, 'stop', { offset: '70%', 'stop-color': '#B84A14' });
  add(bronzeGrad, 'stop', { offset: '100%', 'stop-color': '#4D1A06' });

  // 十字战火光束渐变
  const crossHGrad = add(defs, 'linearGradient', { id: `${prefix}-crH`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(crossHGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(crossHGrad, 'stop', { offset: '22%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(crossHGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(crossHGrad, 'stop', { offset: '78%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(crossHGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const crossVGrad = add(defs, 'linearGradient', { id: `${prefix}-crV`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(crossVGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(crossVGrad, 'stop', { offset: '22%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(crossVGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(crossVGrad, 'stop', { offset: '78%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(crossVGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const centerHalo = halo(root, 490, 320, 0);

  // Beat 1-2: 赤金战神军带环与希腊几何纹章
  const girdleGroup = group(root);
  add(girdleGroup, 'ellipse', { rx: 280, ry: 96, stroke: main, 'stroke-width': 16, opacity: 0.45 });
  add(girdleGroup, 'ellipse', { rx: 280, ry: 96, stroke: sub, 'stroke-width': 3.5, 'stroke-dasharray': '24 12' });
  add(girdleGroup, 'ellipse', { rx: 245, ry: 82, stroke: '#FFF2C2', 'stroke-width': 1.4, opacity: 0.78 });
  // 中心战神盾纹圆环（阿瑞斯之星）
  const emblem = group(girdleGroup);
  add(emblem, 'circle', { r: 146, stroke: sub, 'stroke-width': 2.6, 'stroke-dasharray': '14 8' });
  add(emblem, 'circle', { r: 112, stroke: main, 'stroke-width': 4.0 });
  // 8 个战矛尖角装饰
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * tau;
    const g = group(emblem);
    put(g, `rotate(${(a * 180) / Math.PI})`);
    path(g, 'M0 -174 L12 -112 L-12 -112 Z', { fill: i % 2 === 0 ? sub : main, opacity: 0.88 });
  }

  // Beat 2: 疾冲路径上的成对烈焰马蹄印
  const hoofGroup = group(root);
  const hoofPairs = Array.from({ length: 6 }, (_, i) => {
    const f = i / 5;
    const x = lerp(-540, 340, f);
    const y = lerp(195, -55, f);
    const pair = [
      { ox: -16, oy: -22, delay: 0.19 + i * 0.042 },
      { ox: 22, oy: 20, delay: 0.205 + i * 0.042 }
    ].map((o) => {
      const g = group(hoofGroup);
      put(g, `translate(${(x + o.ox).toFixed(1)} ${(y + o.oy).toFixed(1)}) rotate(-112)`);
      path(g, horseshoePath(22), { fill: sub, stroke: main, 'stroke-width': 2.2 });
      path(g, horseshoePath(15), { fill: '#FFFFFF', opacity: 0.65 });
      return { g, delay: o.delay };
    });
    return pair;
  }).flat();

  // Beat 2-4: 青铜双刃战斧（Labrys）
  const axeGroup = group(root);
  // 长柄与尾锤
  path(axeGroup, 'M-6 -260 L6 -260 L9 240 L-9 240 Z', { fill: `url(#${prefix}-bronze)`, stroke: '#FFF0C2', 'stroke-width': 1.2 });
  path(axeGroup, 'M-16 240 L16 240 L0 284 Z', { fill: sub, stroke: '#B84A14', 'stroke-width': 1.2 });
  path(axeGroup, 'M-12 -260 L12 -260 L0 -322 Z', { fill: '#FFF4D0', stroke: main, 'stroke-width': 1.4 });
  // 左右新月双刃
  [-1, 1].forEach((dir) => {
    path(axeGroup,
      `M${dir * 10} -176 Q${dir * 105} -188 ${dir * 142} -244 ` +
      `Q${dir * 168} -156 ${dir * 142} -68 ` +
      `Q${dir * 105} -124 ${dir * 10} -136 Z`,
      { fill: `url(#${prefix}-bronze)`, stroke: '#FFF3C4', 'stroke-width': 2.0 }
    );
    path(axeGroup,
      `M${dir * 138} -238 Q${dir * 162} -156 ${dir * 138} -74`,
      { stroke: '#FFFFFF', 'stroke-width': 3.2, 'stroke-linecap': 'round' }
    );
  });

  // Beat 4: 炽热斜斩弧光
  const slashGroup = group(root);
  const slashOuter = path(slashGroup, 'M-660 280 Q-40 -20 680 -290 Q40 40 -660 280 Z', { fill: main, opacity: 0.85 });
  const slashCore = path(slashGroup, 'M-640 272 Q-20 -10 660 -282 Q20 18 -640 272 Z', { fill: '#FFFFFF', opacity: 0.96 });

  // Beat 4: 炽热十字战火冲击波
  const crossGroup = group(root);
  const crossBarH = add(crossGroup, 'rect', { x: -720, y: -44, width: 1440, height: 88, fill: `url(#${prefix}-crH)` });
  const crossBarV = add(crossGroup, 'rect', { x: -42, y: -420, width: 84, height: 840, fill: `url(#${prefix}-crV)` });
  const crossCoreH = add(crossGroup, 'rect', { x: -720, y: -12, width: 1440, height: 24, fill: '#FFFFFF' });
  const crossCoreV = add(crossGroup, 'rect', { x: -12, y: -420, width: 24, height: 840, fill: '#FFFFFF' });

  // 战盾激波环
  const shockRings = [0, 1, 2].map(() => add(root, 'circle', { r: 30, stroke: sub, 'stroke-width': 4, opacity: 0 }));
  const holdGlint = glint(root, 0, 0, 1, '#FFF8D6');
  const flash = add(root, 'rect', { x: -740, y: -460, width: 1480, height: 920, fill: '#FFEAD2', opacity: 0 });

  // 余烬飞尘（Canvas 2D）
  const dust = Array.from({ length: 58 }, () => {
    const f = rand();
    return {
      x: lerp(-560, 420, f),
      y: lerp(220, -60, f) + (rand() - 0.5) * 90,
      vx: 180 + rand() * 320,
      vy: -110 + (rand() - 0.5) * 140,
      r: 8 + rand() * 28,
      delay: 0.18 + f * 0.28
    };
  });

  return luminousPass({ svg, canvas: fx.canvas, opts, main, sub }, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0, 0.08, 0.88, 1);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    centerHalo.setAttribute('opacity', (pulse(t, 0.12, 0.42, 0.72, 0.96) * 0.74).toFixed(3));

    // Beat 1-3: 赤金军带环身炸亮
    const gOp = pulse(t, 0.02, 0.16, 0.52, 0.66);
    const gLock = easeOutCubic(clamp(t / 0.24));
    const gTrem = t >= 0.44 && t < 0.51 ? Math.sin(t * 320) * 3.0 : 0;
    put(girdleGroup, `translate(${gTrem.toFixed(1)} 0) rotate(${lerp(-24, -14, gLock).toFixed(1)}) scale(${lerp(0.55, 1.08, gLock).toFixed(3)})`, gOp.toFixed(3));
    put(emblem, `rotate(${(t * 58).toFixed(1)})`);

    // 马蹄印疾冲逐对烙亮
    hoofPairs.forEach((hp) => {
      const hOp = pulse(t, hp.delay, hp.delay + 0.028, 0.48, 0.62);
      hp.g.setAttribute('opacity', hOp.toFixed(3));
    });

    // 青铜双刃战斧蓄势与斜斩
    const axeOp = pulse(t, 0.16, 0.28, 0.66, 0.78);
    const swing = easeInCubic(clamp((t - 0.505) / 0.075));
    const axeX = lerp(-260, 290, swing);
    const axeY = lerp(80, -40, swing);
    const axeRot = lerp(-128, 128, swing);
    put(axeGroup, `translate(${axeX.toFixed(1)} ${axeY.toFixed(1)}) rotate(${axeRot.toFixed(1)}) scale(${lerp(0.86, 1.24, swing).toFixed(3)})`, axeOp.toFixed(3));

    // 锁锋金白闪芒
    const glintOp = pulse(t, 0.44, 0.48, 0.50, 0.53);
    put(holdGlint, `translate(-165 -60) scale(${(glintOp * 46).toFixed(1)})`, (glintOp * 0.96).toFixed(3));

    // Beat 4: 炽热斜斩弧光
    const slOp = pulse(t, 0.51, 0.535, 0.64, 0.78);
    put(slashGroup, `scale(${lerp(0.75, 1.15, easeOutCubic(clamp((t - 0.51) / 0.12))).toFixed(3)})`, slOp.toFixed(3));
    slashOuter.setAttribute('opacity', (slOp * 0.9).toFixed(3));
    slashCore.setAttribute('opacity', (slOp * 0.98).toFixed(3));

    // Beat 4-5: 炽热十字战火冲击波
    const crOp = pulse(t, 0.535, 0.56, 0.72, 0.92);
    const crExpand = lerp(1.35, 0.18, ramp(0.60, 0.92, t));
    if (crOp > 0.01) {
      put(crossGroup, `rotate(-18)`, crOp.toFixed(3));
      put(crossBarH, `scale(1 ${crExpand.toFixed(3)})`);
      put(crossBarV, `scale(${crExpand.toFixed(3)} 1)`);
      put(crossCoreH, `scale(1 ${Math.max(0.08, crExpand * 0.85).toFixed(3)})`);
      put(crossCoreV, `scale(${Math.max(0.08, crExpand * 0.85).toFixed(3)} 1)`);
    } else {
      crossGroup.setAttribute('opacity', 0);
    }

    // 三重盾纹激波环
    shockRings.forEach((el, i) => {
      const q = (t - 0.535 - i * 0.048) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      el.setAttribute('r', (35 + 580 * easeOutCubic(q)).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.9).toFixed(3));
    });

    flash.setAttribute('opacity', t >= 0.535 && t < 0.57 ? (0.64 * (1 - (t - 0.535) / 0.035)).toFixed(3) : 0);

    // Canvas 2D 锁步震屏
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // 马蹄烈焰尘浪
    if (t >= 0.18 && t < 0.66) {
      dust.forEach((d) => {
        const q = (t - d.delay) / 0.24;
        if (q <= 0 || q >= 1) return;
        const px = d.x + d.vx * q;
        const py = d.y + d.vy * q;
        light(front, px, py, d.r * (0.8 + q * 1.4), d.r * (0.7 + q * 1.1), (1 - q) ** 1.3 * 0.48, q < 0.45);
      });
    }

    // 加色火花与十字爆发
    if (t >= 0.20 && t < 0.52) {
      const ch = pulse(t, 0.20, 0.40, 0.49, 0.52);
      for (let i = 0; i < Math.floor(pool.length * 0.3); i++) {
        const p = pool[i];
        const x = lerp(-540, 260, (p.u + t * 1.8) % 1);
        const y = lerp(220, -140, (p.u + t * 1.8) % 1) + (p.v - 0.5) * 190;
        spark(x, y, -32, 16, 1.0 + p.z * 2.0, ch * 0.72, i % 2 === 0);
      }
    } else if (t >= 0.52 && t < 0.85) {
      const blast = pulse(t, 0.52, 0.555, 0.70, 0.85);
      light(back, 0, 0, 520 * blast, 360 * blast, blast * 0.72, false);
      light(front, 0, 0, 290 * blast, 210 * blast, blast * 0.84, true);
      for (let i = 0; i < Math.floor(pool.length * 0.64); i++) {
        const p = pool[i];
        const dist = ((t - 0.52) * 1240 + p.v * 260) % 660;
        spark(p.c * dist * 1.1, p.s * dist * 0.82, -p.c * 42, -p.s * 34, 1.1 + p.z * 2.4, blast * 0.88, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const emb = pulse(t, 0.82, 0.86, 0.93, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 980;
        const y = 320 - ((t - 0.82) * 520 + p.v * 380) % 580;
        light(front, x, y, 2.8 + p.w * 4.8, 2.8 + p.w * 4.8, emb * 0.48, i % 2 === 0);
      }
    }

    front.restore();
    back.restore();
  });
}
