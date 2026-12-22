import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 020 · 间桐樱 · 暗影侵蚀（The Shadow）
// 视觉方向：带状影从边缘翻卷，避开头像
// 五幕编排：
// 1. 0.00–0.20 四角暗紫酒红压暗围拢，中心头像区域（椭圆安全窗）严格留白避让
// 2. 0.20–0.46 多层丝带状暗影自左右与底顶四角翻卷入画，绕行中心肖像安全区
// 3. 0.46–0.58 心跳蓄势：带状影边缘玫红裂纹脉动，双拍微颤收紧于外缘
// 4. 0.58–0.80 吞噬高潮：暗影丝带剧烈翻涌抽打，猩红电纹与墨瓣沿外圈狂舞（仍严守中心避让！）
// 5. 0.80–1.00 影带缓缓退回画框边缘，余留飘落猩红微尘
const defaults = {
  id: 'sakura_shadow',
  mainColor: '#9B1D4A',
  subColor: '#260818',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawSakura);
}

// 沉重双拍心跳震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.58) {
    const hb = Math.sin((t - 0.46) * 44) ** 2;
    amp = 2.6 * hb;
  } else if (t >= 0.58 && t < 0.78) {
    amp = 9.5 * (1 - (t - 0.58) / 0.20) ** 1.35;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 210) * 0.65 + Math.cos(t * 320) * 0.35) * amp,
    sy: (Math.cos(t * 175 + 0.6) * 0.6 + Math.sin(t * 290 + 1.4) * 0.4) * amp
  };
}

// 生成从边缘翻卷并严格绕开中心头像区的带状阴影
function ribbonPath(side, index, curl, phase) {
  const wave = Math.sin(phase + index * 1.3) * 28;
  const reach = 260 + curl * 135;
  const w = 34 + (index % 3) * 14;
  if (side === 'left') {
    const y0 = -255 + index * 102;
    const xTip = -640 + reach + (index === 2 ? -65 : 0); // 中央水平段刻意少伸入，避开头像！
    const yMid = y0 + wave * (index % 2 === 0 ? 1 : -1);
    const yTip = y0 + (y0 < 0 ? -48 : 48) * curl + wave * 0.65;
    return `M-690 ${y0 - w} C${-520 + reach * 0.35} ${yMid - w * 1.2} ${xTip - 110} ${yTip - w * 0.9} ${xTip} ${yTip} C${xTip - 95} ${yTip + w * 0.25} ${-500 + reach * 0.35} ${yMid + w * 0.9} -690 ${y0 + w}Z`;
  }
  if (side === 'right') {
    const y0 = -255 + index * 102;
    const xTip = 640 - reach + (index === 2 ? 65 : 0);
    const yMid = y0 - wave * (index % 2 === 0 ? 1 : -1);
    const yTip = y0 + (y0 < 0 ? -48 : 48) * curl - wave * 0.65;
    return `M690 ${y0 - w} C${520 - reach * 0.35} ${yMid - w * 1.2} ${xTip + 110} ${yTip - w * 0.9} ${xTip} ${yTip} C${xTip + 95} ${yTip + w * 0.25} ${500 - reach * 0.35} ${yMid + w * 0.9} 690 ${y0 + w}Z`;
  }
  if (side === 'top') {
    const x0 = index === 0 ? -360 : 360;
    const s = index === 0 ? 1 : -1;
    const yTip = -360 + curl * 195 + wave * 0.4;
    return `M${x0 - 150} -400 C${x0 - 40} ${-260 + curl * 60} ${x0 + s * 95} ${yTip - 30} ${x0 + s * 130} ${yTip} C${x0 + s * 40} ${yTip - 40} ${x0 + 80} -270 ${x0 + 185} -400Z`;
  }
  // bottom
  const x0 = index === 0 ? -320 : 320;
  const s = index === 0 ? 1 : -1;
  const yTip = 360 - curl * 185 + wave * 0.45;
  return `M${x0 - 165} 400 C${x0 - 45} ${260 - curl * 55} ${x0 + s * 110} ${yTip + 28} ${x0 + s * 150} ${yTip} C${x0 + s * 30} ${yTip + 45} ${x0 + 95} 265 ${x0 + 195} 400Z`;
}

function drawSakura(fx) {
  const { scene, svg, add, group, path, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  // 严格避开中央头像窗的暗紫酒红压暗
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '46%', r: '62%' });
  for (const [o, c, a] of [
    [0.0, '#0D0207', 0.0],
    [0.34, '#120309', 0.0],
    [0.58, sub, 0.56],
    [0.84, '#14030B', 0.86],
    [1.0, '#050104', 0.96]
  ]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  // 中心头像安全区羽化遮罩（椭圆避让，保证任何丝带翻卷也不会遮盖角色脸部/胸像）
  const maskGrad = add(defs, 'radialGradient', {
    id: `${prefix}-safe-g`, gradientUnits: 'userSpaceOnUse', cx: 0, cy: -22, r: 520
  });
  add(maskGrad, 'stop', { offset: 0.0, 'stop-color': 'black' });
  add(maskGrad, 'stop', { offset: 0.46, 'stop-color': 'black' });
  add(maskGrad, 'stop', { offset: 0.66, 'stop-color': 'white' });
  add(maskGrad, 'stop', { offset: 1.0, 'stop-color': 'white' });
  const safeMask = add(defs, 'mask', {
    id: `${prefix}-safe-mask`, maskUnits: 'userSpaceOnUse', x: -700, y: -420, width: 1400, height: 840
  });
  add(safeMask, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-safe-g)` });

  const ribGrad = add(defs, 'linearGradient', { id: `${prefix}-rib`, x1: 0, y1: 0, x2: 1, y2: 1 });
  add(ribGrad, 'stop', { offset: 0, 'stop-color': '#090206' });
  add(ribGrad, 'stop', { offset: 0.62, 'stop-color': sub });
  add(ribGrad, 'stop', { offset: 1, 'stop-color': main });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  const shadowLayer = group(root);
  shadowLayer.setAttribute('mask', `url(#${prefix}-safe-mask)`);

  // 四方 16 条带状影（左 6、右 6、顶 2、底 2）
  const configs = [];
  for (let i = 0; i < 6; i++) configs.push({ side: 'left', i });
  for (let i = 0; i < 6; i++) configs.push({ side: 'right', i });
  for (let i = 0; i < 2; i++) configs.push({ side: 'top', i });
  for (let i = 0; i < 2; i++) configs.push({ side: 'bottom', i });

  const rand = randomSource((opts.seed ?? 20) + 620);
  const ribbons = configs.map((cfg) => {
    const outer = path(shadowLayer, '', {
      fill: `url(#${prefix}-rib)`, stroke: main, 'stroke-width': 2.0, opacity: 0.96
    });
    const rim = path(shadowLayer, '', {
      fill: 'none', stroke: '#FF4785', 'stroke-width': 1.2, opacity: 0.72
    });
    return { ...cfg, outer, rim, speed: 5.5 + rand() * 4.5, phase0: rand() * tau, delay: (cfg.i % 3) * 0.045 };
  });

  // 边缘黑泥细裂纹（外角）
  const cracks = group(shadowLayer);
  [
    'M-640 -260 L-560 -210 L-595 -165 L-495 -120',
    'M640 -250 L548 -195 L580 -145 L485 -105',
    'M-640 245 L-540 190 L-570 135 L-470 95',
    'M640 265 L535 205 L560 150 L460 110'
  ].forEach((d) => {
    path(cracks, d, { stroke: '#FF3878', 'stroke-width': 1.6, opacity: 0.8 });
  });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);

    const surge = pulse(t, 0.56, 0.62, 0.74, 0.88);
    const exit = ramp(0.80, 0.98, t);

    ribbons.forEach((r) => {
      const localIn = easeOutCubic(clamp((t - 0.14 - r.delay) / 0.28));
      const curl = (localIn * (1 - exit * 0.78)) * (0.72 + 0.36 * surge + 0.08 * Math.sin(t * r.speed + r.phase0));
      const d = ribbonPath(r.side, r.i, curl, t * r.speed * 0.8 + r.phase0);
      r.outer.setAttribute('d', d);
      r.rim.setAttribute('d', d);
      const rOp = localIn * (1 - exit);
      r.outer.setAttribute('opacity', rOp * 0.95);
      r.rim.setAttribute('opacity', rOp * (0.48 + 0.52 * surge));
    });

    cracks.setAttribute('opacity', pulse(t, 0.24, 0.38, 0.74, 0.92) * (0.55 + 0.45 * surge));

    // Canvas 2D：仅在外环区域游走的暗红光雾与黑泥火星，中心严守避空
    const wispAlpha = pulse(t, 0.20, 0.34, 0.82, 0.98);
    if (wispAlpha > 0.02) {
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const rx = 310 + p.v * 330;
        const ry = 200 + p.v * 155;
        const ang = p.a + t * (0.34 + p.w * 0.5) * (i % 2 === 0 ? 1 : -1);
        const px = Math.cos(ang) * rx;
        const py = Math.sin(ang) * ry;
        if (p.z > 0.62) {
          spark(px, py, -Math.sin(ang) * 18, Math.cos(ang) * 12, 1.0 + p.w * 2.0, wispAlpha * (0.42 + surge * 0.5), i % 4 === 0);
        } else {
          light(back, px, py, 22 + p.w * 32, 16 + p.w * 24, wispAlpha * (0.18 + surge * 0.30), false);
        }
      }
      if (surge > 0.05) {
        front.save();
        for (let b = 0; b < 4; b++) {
          const sxSide = b < 2 ? -640 : 640;
          const dir = b < 2 ? 1 : -1;
          const baseY = b % 2 === 0 ? -180 : 180;
          front.beginPath();
          front.moveTo(sxSide, baseY);
          for (let s = 1; s <= 6; s++) {
            const f = s / 6;
            const lx = sxSide + dir * f * 310;
            const ly = baseY + Math.sin(t * 48 + s * 2.2 + b) * 32;
            front.lineTo(lx, ly);
          }
          front.strokeStyle = b % 2 === 0 ? '#FF4A85' : main;
          front.lineWidth = 2.2;
          front.globalAlpha = surge * 0.78;
          front.stroke();
        }
        front.restore();
      }
    }
  });
  return pass;
}
