import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 045 · 赛米拉米斯 · 虚荣的空中庭园（Hanging Gardens of Babylon）
// 6.8s 五拍编排：倒置塔尖逐座亮起，交叉火线落下
// 注：045-hanging-gardens.png 未就绪，以精雕多层矢量巴比伦空中庭园堡垒完整呈现
// 1. 0.00–0.22 帝紫天幕压境：古巴比伦星盘与暗紫星云浮现于天顶
// 2. 0.22–0.48 倒置塔尖逐座亮起：巨型阶梯浮空庭园缓缓压低，底部 7 座倒置尖塔按左-右-中王权律动依次点亮紫金魔力核心
// 3. 0.48–0.54 齐射校准瞬停：7 座倒置塔尖同时爆闪，地平线交叉准星锁死
// 4. 0.54–0.84 交叉火线落下：紫金交织的魔力炮束自 7 座倒置塔尖斜向倾泻，在画幅中下半部织成凌厉的交叉火网，伴随连锁爆闪与节奏震屏
// 5. 0.84–1.00 余威退场：火线收束为细微残光，空中庭园淡回幽暗帝王剪影
const defaults = {
  id: 'semiramis_hanging_gardens',
  mainColor: '#C09A3E',
  subColor: '#C84CFF',
  durationMs: 6800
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
  return playTemplate(container, opts, defaults, drawSemiramis);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.54 && t < 0.82) {
    const cadence = 0.58 + 0.42 * Math.abs(Math.sin((t - 0.54) * 52));
    amp = 10.8 * pulse(t, 0.54, 0.58, 0.76, 0.84) * cadence;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 248) * 0.6 + Math.cos(t * 392) * 0.4) * amp,
    sy: (Math.cos(t * 220 + 0.9) * 0.6 + Math.sin(t * 345 + 1.8) * 0.4) * amp
  };
}

function drawSemiramis(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 帝王紫金夜空渐变
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '28%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#35104E', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '50%', 'stop-color': '#180828', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#080310', 'stop-opacity': 0.98 });

  // 庭园堡垒金暗石渐变
  const castleGrad = add(defs, 'linearGradient', { id: `${prefix}-castle`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(castleGrad, 'stop', { offset: '0%', 'stop-color': '#5A4319' });
  add(castleGrad, 'stop', { offset: '45%', 'stop-color': '#2B1F16' });
  add(castleGrad, 'stop', { offset: '100%', 'stop-color': '#160C1E' });

  // 交叉火线渐变
  const beamGradGold = add(defs, 'linearGradient', { id: `${prefix}-beam-g`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(beamGradGold, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(beamGradGold, 'stop', { offset: '40%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(beamGradGold, 'stop', { offset: '100%', 'stop-color': '#FFF2B8', 'stop-opacity': 0.8 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 古巴比伦高空星盘
  const astro = group(root, 'translate(0 -145)');
  add(astro, 'ellipse', { rx: 460, ry: 88, stroke: main, 'stroke-width': 1.8, 'stroke-dasharray': '22 10', opacity: 0.56 });
  add(astro, 'ellipse', { rx: 375, ry: 68, stroke: sub, 'stroke-width': 1.4, 'stroke-dasharray': '8 12', opacity: 0.48 });

  // 精雕多层巴比伦空中庭园堡垒（Centered around y = -135）
  const gardenGroup = group(root);
  const fortBaseY = -125;

  // 悬浮庭园主体阶梯金字塔轮廓
  path(gardenGroup, `M-360 ${fortBaseY} L-318 ${fortBaseY - 38} L-242 ${fortBaseY - 38} L-215 ${fortBaseY - 76} L-112 ${fortBaseY - 76} L-76 ${fortBaseY - 122} L0 ${fortBaseY - 154} L76 ${fortBaseY - 122} L112 ${fortBaseY - 76} L215 ${fortBaseY - 76} L242 ${fortBaseY - 38} L318 ${fortBaseY - 38} L360 ${fortBaseY} L315 ${fortBaseY + 26} L-315 ${fortBaseY + 26}Z`, {
    fill: `url(#${prefix}-castle)`, stroke: main, 'stroke-width': 2.0
  });
  // 金色穹顶与翼日徽纹
  add(gardenGroup, 'line', { x1: -280, y1: fortBaseY - 14, x2: 280, y2: fortBaseY - 14, stroke: main, 'stroke-width': 1.4, opacity: 0.72 });
  add(gardenGroup, 'line', { x1: -185, y1: fortBaseY - 56, x2: 185, y2: fortBaseY - 56, stroke: main, 'stroke-width': 1.4, opacity: 0.72 });
  add(gardenGroup, 'circle', { cx: 0, cy: fortBaseY - 102, r: 16, fill: 'none', stroke: '#FFE291', 'stroke-width': 1.8 });
  path(gardenGroup, `M-44 ${fortBaseY - 102} L-18 ${fortBaseY - 108} M44 ${fortBaseY - 102} L18 ${fortBaseY - 108}`, { stroke: '#FFE291', 'stroke-width': 2.2 });

  // 垂落空中藤蔓剪影装饰
  for (let i = -5; i <= 5; i++) {
    const vx = i * 54;
    const vh = 28 + (Math.abs(i * 17) % 36);
    path(gardenGroup, `M${vx} ${fortBaseY + 22} Q${vx + (i % 2 ? 6 : -6)} ${fortBaseY + 22 + vh * 0.5} ${vx} ${fortBaseY + 22 + vh}`, {
      stroke: '#3D5E3A', 'stroke-width': 2.2, opacity: 0.65
    });
  }

  // 7 座倒置塔尖（按逐座点亮顺序：外→内→中央王塔！）
  const spireSpecs = [
    { x: -300, len: 92, w: 20, order: 0 },
    { x: 300, len: 92, w: 20, order: 1 },
    { x: -195, len: 118, w: 24, order: 2 },
    { x: 195, len: 118, w: 24, order: 3 },
    { x: -96, len: 140, w: 26, order: 4 },
    { x: 96, len: 140, w: 26, order: 5 },
    { x: 0, len: 172, w: 32, order: 6 }
  ];

  const spires = spireSpecs.map((sp) => {
    const g = group(gardenGroup);
    const tipY = fortBaseY + 22 + sp.len;
    // 暗金倒置塔体
    path(g, `M${sp.x - sp.w} ${fortBaseY + 22} L${sp.x + sp.w} ${fortBaseY + 22} L${sp.x} ${tipY}Z`, {
      fill: '#1E1326', stroke: main, 'stroke-width': 1.6
    });
    // 塔身横环
    add(g, 'line', {
      x1: (sp.x - sp.w * 0.55).toFixed(1), y1: (fortBaseY + 22 + sp.len * 0.45).toFixed(1),
      x2: (sp.x + sp.w * 0.55).toFixed(1), y2: (fortBaseY + 22 + sp.len * 0.45).toFixed(1),
      stroke: main, 'stroke-width': 1.5
    });
    // 发光核心槽（逐座点亮！）
    const core = path(g, `M${sp.x - sp.w * 0.45} ${fortBaseY + 24} L${sp.x + sp.w * 0.45} ${fortBaseY + 24} L${sp.x} ${tipY - 4}Z`, {
      fill: sp.order === 6 ? '#FFFFFF' : sub, opacity: 0
    });
    const tipHalo = halo(g, 38, 38, 0);
    put(tipHalo, `translate(${sp.x} ${tipY})`);
    const tipStar = glint(g, sp.x, tipY, sp.order === 6 ? 78 : 54, '#FFFFFF');
    return { sp, core, tipHalo, tipStar, tipY };
  });

  // Beat 4: 交叉火线束池（每座倒置塔尖射出左右斜向交叉的紫金光束！）
  const fireGroup = group(root);
  const beamDefs = [
    { from: 0, tx: 145, color: main, delay: 0.00 },
    { from: 1, tx: -145, color: sub, delay: 0.02 },
    { from: 2, tx: 340, color: sub, delay: 0.04 },
    { from: 3, tx: -340, color: main, delay: 0.05 },
    { from: 4, tx: 460, color: main, delay: 0.07 },
    { from: 5, tx: -460, color: sub, delay: 0.08 },
    { from: 6, tx: 0, color: '#FFFFFF', delay: 0.03 },
    { from: 6, tx: -260, color: sub, delay: 0.11 },
    { from: 6, tx: 260, color: main, delay: 0.12 },
    { from: 0, tx: -490, color: sub, delay: 0.14 },
    { from: 1, tx: 490, color: main, delay: 0.15 },
    { from: 4, tx: -110, color: '#FFFFFF', delay: 0.17 },
    { from: 5, tx: 110, color: '#FFFFFF', delay: 0.18 }
  ];
  const groundY = 268;
  const beamNodes = beamDefs.map((bd) => {
    const origin = spires[bd.from];
    const outer = add(fireGroup, 'line', {
      x1: origin.sp.x, y1: origin.tipY, x2: bd.tx, y2: groundY,
      stroke: bd.color === '#FFFFFF' ? sub : bd.color,
      'stroke-width': bd.from === 6 && bd.tx === 0 ? 34 : 18,
      'stroke-linecap': 'round', opacity: 0
    });
    const inner = add(fireGroup, 'line', {
      x1: origin.sp.x, y1: origin.tipY, x2: bd.tx, y2: groundY,
      stroke: '#FFFFFF',
      'stroke-width': bd.from === 6 && bd.tx === 0 ? 11 : 5.5,
      'stroke-linecap': 'round', opacity: 0
    });
    const imp = glint(fireGroup, bd.tx, groundY, bd.from === 6 && bd.tx === 0 ? 115 : 68, '#FFFFFF');
    return { bd, origin, outer, inner, imp };
  });

  // 地面灼紫光带
  const horizonGlow = halo(root, 640, 88, 0);
  put(horizonGlow, `translate(0 ${groundY})`);

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F3D8FF', opacity: 0 });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env);
    astro.setAttribute('opacity', (env * 0.82).toFixed(2));

    // 空中庭园缓缓压低登场 → 尾声淡出
    const enter = easeOutCubic(clamp((t - 0.04) / 0.24));
    const exit = ramp(0.84, 1, t);
    const gardenY = lerp(-92, 0, enter) - exit * 48;
    put(gardenGroup, `translate(0 ${gardenY.toFixed(1)}) scale(${lerp(0.92, 1.02, enter).toFixed(3)})`, env.toFixed(2));

    // Beat 2: 7 座倒置塔尖逐座亮起！
    spires.forEach(({ sp, core, tipHalo, tipStar, tipY }) => {
      const start = 0.18 + sp.order * 0.042;
      const lit = ramp(start, start + 0.055, t) * (1 - ramp(0.82, 0.96, t));
      const flicker = 0.82 + 0.18 * Math.sin(t * 28 + sp.order * 1.4);
      const flare = 1 + 0.65 * pulse(t, start, start + 0.03, start + 0.05, start + 0.10);
      core.setAttribute('opacity', (lit * 0.92).toFixed(2));
      tipHalo.setAttribute('opacity', (lit * 0.75 * flicker).toFixed(2));
      put(tipStar, `translate(${sp.x} ${tipY}) scale(${(lit * flare * (0.7 + 0.3 * pulse(t, 0.48, 0.54, 0.76, 0.86))).toFixed(2)})`, lit.toFixed(2));
      if (lit > 0.2) {
        light(front, sp.x, tipY + gardenY, 42 * lit, 42 * lit, lit * 0.55, sp.order === 6);
      }
    });

    // Beat 4: 交叉火线依次倾泻交织成火网！
    const fireEnv = pulse(t, 0.53, 0.57, 0.78, 0.88);
    horizonGlow.setAttribute('opacity', (fireEnv * 0.88).toFixed(2));
    flash.setAttribute('opacity', t >= 0.535 && t < 0.562 ? (0.48 * (1 - (t - 0.535) / 0.027)).toFixed(2) : 0);

    beamNodes.forEach(({ bd, origin, outer, inner, imp }) => {
      const bStart = 0.535 + bd.delay * 0.55;
      const surge = easeOutCubic(clamp((t - bStart) / 0.045));
      const op = pulse(t, bStart, bStart + 0.025, 0.75, 0.86);
      if (op <= 0.01) {
        outer.setAttribute('opacity', 0);
        inner.setAttribute('opacity', 0);
        imp.setAttribute('opacity', 0);
        return;
      }
      const x1 = origin.sp.x;
      const y1 = origin.tipY + gardenY;
      const x2 = lerp(x1, bd.tx, surge);
      const y2 = lerp(y1, groundY, surge);
      const pulseW = 0.88 + 0.18 * Math.sin(t * 78 + bd.from * 1.9);
      outer.setAttribute('x1', x1.toFixed(1));
      outer.setAttribute('y1', y1.toFixed(1));
      outer.setAttribute('x2', x2.toFixed(1));
      outer.setAttribute('y2', y2.toFixed(1));
      outer.setAttribute('opacity', (op * 0.86).toFixed(2));
      outer.setAttribute('stroke-width', ((bd.from === 6 && bd.tx === 0 ? 34 : 18) * pulseW).toFixed(1));

      inner.setAttribute('x1', x1.toFixed(1));
      inner.setAttribute('y1', y1.toFixed(1));
      inner.setAttribute('x2', x2.toFixed(1));
      inner.setAttribute('y2', y2.toFixed(1));
      inner.setAttribute('opacity', (op * 0.98).toFixed(2));

      if (surge > 0.85) {
        put(imp, `translate(${bd.tx} ${groundY}) scale(${(0.65 + 0.55 * pulseW * op).toFixed(2)})`, (op * 0.95).toFixed(2));
        light(front, bd.tx, groundY, 72, 26, op * 0.72, true);
      } else {
        imp.setAttribute('opacity', 0);
      }
    });

    // 浮游星火与落雨余烬
    if (t >= 0.52 && t < 0.88) {
      const bp = pulse(t, 0.52, 0.57, 0.78, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.52); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1080;
        const y = groundY - ((t - 0.52) * 820 + p.v * 340) % 440;
        spark(x, y, (p.u - 0.5) * 20, 26 + p.w * 48, 1.0 + p.z * 2.0, bp * 0.78, i % 3 === 0);
      }
    } else {
      const idle = pulse(t, 0.08, 0.22, 0.88, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160;
        const y = -280 + p.v * 540;
        light(front, x, y, 2.8 + p.w * 4.8, 2.8 + p.w * 4.8, idle * 0.36 * (0.4 + 0.6 * Math.sin(t * 7 + i)), i % 2 === 0);
      }
    }
  });
}
