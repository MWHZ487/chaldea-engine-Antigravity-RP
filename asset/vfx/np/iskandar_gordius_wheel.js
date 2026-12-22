import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 022 · 伊斯坎达尔 · 神威车轮（Via Expugnatio）
// 视觉方向：双轨斜穿，电光沿轮辐跳跃
// 五幕编排：
// 1. 0.00–0.20 紫金雷云压境，两道平行斜轨虚线自左上向右下斜穿画幅
// 2. 0.20–0.44 两具青铜古金战车巨轮高速旋转沿双轨斜冲入画，带起紫金烟尘
// 3. 0.44–0.54 蓄压：高伏宙斯紫金电光在两具战车巨轮的轮辐之间狂暴跳跃！
// 4. 0.54–0.78 冲锋高潮：双轨爆闪为贯通全屏的斜穿雷轨，剧烈锁步震屏与闪电分叉
// 5. 0.78–1.00 双轨焦痕余电滋滋闪灭，金色雷尘飘散
const defaults = {
  id: 'iskandar_gordius_wheel',
  mainColor: '#9A6BFF',
  subColor: '#FFE27A',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 4 * u ** 3 : 1 - ((-2 * u + 2) ** 3) / 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 双轨斜穿角度（左上 → 右下，约 20.5°）
const TRACK_DEG = 20.5;
const TRACK_RAD = TRACK_DEG * (Math.PI / 180);
const TRACK_OFF = 78; // 双轨法向间距半宽

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGordius);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.42 && t < 0.54) amp = 2.4 * ramp(0.42, 0.54, t);
  else if (t >= 0.54 && t < 0.76) amp = 14.5 * (1 - (t - 0.54) / 0.22) ** 1.38;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 275) * 0.64 + Math.sin(t * 435 + 1.1) * 0.36) * amp,
    sy: (Math.cos(t * 232 + 0.7) * 0.58 + Math.sin(t * 365 + 2.0) * 0.42) * amp
  };
}

// 精雕古希腊青铜黄金战车巨轮（12 辐条）
function makeWheel(fx, parent, defs, prefix, radius, main, sub) {
  const { add, group, path, ring } = fx;
  const g = group(parent);
  const rimGrad = add(defs, 'radialGradient', { id: `${prefix}-w-${radius}`, cx: '50%', cy: '50%', r: '50%' });
  add(rimGrad, 'stop', { offset: 0.72, 'stop-color': '#2B1F16', 'stop-opacity': 0 });
  add(rimGrad, 'stop', { offset: 0.85, 'stop-color': '#8A5E2A', 'stop-opacity': 0.95 });
  add(rimGrad, 'stop', { offset: 0.96, 'stop-color': sub, 'stop-opacity': 0.98 });
  add(rimGrad, 'stop', { offset: 1, 'stop-color': '#FFF8DC', 'stop-opacity': 1 });

  // 轮毂电弧基环
  ring(g, radius * 1.04, main, 2.6, '28 16');
  // 12 根雕塑辐条
  const spokeCount = 12;
  const spokes = group(g);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * tau;
    const x1 = Math.cos(a) * 18;
    const y1 = Math.sin(a) * 18;
    const x2 = Math.cos(a) * (radius * 0.88);
    const y2 = Math.sin(a) * (radius * 0.88);
    path(spokes, `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, {
      stroke: i % 2 === 0 ? sub : '#C2934A', 'stroke-width': i % 2 === 0 ? 5.2 : 3.8, 'stroke-linecap': 'round'
    });
    path(spokes, `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, {
      stroke: '#FFF6D8', 'stroke-width': 1.2, opacity: 0.85
    });
  }
  // 外圈金属轮辋与铆钉
  add(g, 'circle', { r: radius * 0.92, stroke: '#5B3E1C', 'stroke-width': 13, fill: 'none' });
  add(g, 'circle', { r: radius * 0.92, stroke: sub, 'stroke-width': 4.5, fill: 'none' });
  add(g, 'circle', { r: radius * 0.99, stroke: '#FFFFFF', 'stroke-width': 1.4, fill: 'none', opacity: 0.88 });
  // 轮毂金盘
  add(g, 'circle', { r: 24, fill: '#3A2610', stroke: sub, 'stroke-width': 3.5 });
  add(g, 'circle', { r: 11, fill: '#FFF7DE' });
  return { g, spokes, radius };
}

function drawGordius(fx) {
  const { scene, svg, add, group, path, halo, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '78%' });
  for (const [o, c, a] of [[0, '#2A1B4A', 0.30], [0.55, '#120C28', 0.68], [1, '#05030F', 0.94]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 斜穿双轨组（旋转至 TRACK_DEG）
  const trackFrame = group(root, `rotate(${TRACK_DEG})`);
  const trackLen = 1560;
  const rails = [-TRACK_OFF, TRACK_OFF].map((ry) => {
    const glow = path(trackFrame, `M-780 ${ry} H780`, { stroke: main, 'stroke-width': 22, opacity: 0 });
    const mid = path(trackFrame, `M-780 ${ry} H780`, { stroke: sub, 'stroke-width': 6.5, opacity: 0 });
    const core = path(trackFrame, `M-780 ${ry} H780`, { stroke: '#FFFFFF', 'stroke-width': 2.6, opacity: 0 });
    [glow, mid, core].forEach((el) => {
      el.setAttribute('stroke-dasharray', `${trackLen}`);
      el.setAttribute('stroke-dashoffset', `${trackLen}`);
    });
    return { ry, glow, mid, core };
  });

  // 双轨间青铜车轴与辅助横档刻度
  const railTicks = group(trackFrame);
  for (let x = -660; x <= 660; x += 110) {
    path(railTicks, `M${x} ${-TRACK_OFF} V${TRACK_OFF}`, {
      stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '8 10', opacity: 0.38
    });
  }

  // 两具斜向疾驰的战车巨轮
  const wheelTop = makeWheel(fx, trackFrame, defs, prefix, 108, main, sub);
  const wheelBot = makeWheel(fx, trackFrame, defs, prefix, 96, main, sub);
  const chargeHalo = halo(trackFrame, 280, 125, 0);
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0E6FF', opacity: 0 });

  const rand = randomSource((opts.seed ?? 22) + 722);
  const boltCount = 12;
  const spokeArcMeta = Array.from({ length: boltCount }, (_, i) => ({
    spokeIdx: i,
    jitterSeed: rand() * tau,
    freq: 38 + rand() * 34
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.1, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 双轨逐段铺展斜穿全屏
    const trackIn = easeOutCubic(clamp((t - 0.08) / 0.24));
    const rushPow = pulse(t, 0.54, 0.59, 0.72, 0.88);
    const trackFade = 1 - ramp(0.82, 0.99, t);

    rails.forEach((r) => {
      const off = (1 - trackIn) * trackLen;
      [r.glow, r.mid, r.core].forEach((el) => el.setAttribute('stroke-dashoffset', `${off}`));
      r.glow.setAttribute('opacity', (0.28 + 0.52 * rushPow) * trackFade);
      r.mid.setAttribute('opacity', (0.55 + 0.45 * rushPow) * trackFade);
      r.core.setAttribute('opacity', (0.45 + 0.55 * rushPow) * trackFade);
    });
    railTicks.setAttribute('opacity', pulse(t, 0.14, 0.28, 0.70, 0.86));

    // 双轮运动：
    // 0.18–0.44 冲入中左位置蓄压；0.44–0.54 狂转放电；0.54–0.76 高速斜穿突破右屏！
    let wxTop = -720;
    let wxBot = -780;
    if (t < 0.44) {
      const q = easeOutCubic(clamp((t - 0.18) / 0.26));
      wxTop = lerp(-760, -110, q);
      wxBot = lerp(-830, -195, q);
    } else if (t < 0.54) {
      const vib = Math.sin(t * 210) * 3.0;
      wxTop = -110 + vib;
      wxBot = -195 - vib;
    } else {
      const q = easeInOutCubic(clamp((t - 0.54) / 0.23));
      wxTop = lerp(-110, 780, q);
      wxBot = lerp(-195, 720, q);
    }

    const spinDeg = t * 920 + rushPow * 360;
    const wOp = pulse(t, 0.16, 0.24, 0.76, 0.90);
    put(wheelTop.g, `translate(${wxTop} ${-TRACK_OFF}) scale(1 0.86)`, wOp);
    put(wheelTop.spokes, `rotate(${spinDeg})`);
    put(wheelBot.g, `translate(${wxBot} ${TRACK_OFF}) scale(1 0.86)`, wOp);
    put(wheelBot.spokes, `rotate(${spinDeg * 1.12 + 15})`);

    chargeHalo.setAttribute('opacity', pulse(t, 0.36, 0.56, 0.68, 0.84) * 0.72);
    put(chargeHalo, `translate(${(wxTop + wxBot) * 0.5} 0)`);
    flash.setAttribute('opacity', (t >= 0.54 && t < 0.575) ? 0.44 * (1 - (t - 0.54) / 0.035) : 0);

    // Canvas 2D：在旋转后的双轨坐标系中绘制沿轮辐跳跃的高伏电光！
    const arcAlpha = pulse(t, 0.26, 0.42, 0.78, 0.94);
    if (arcAlpha > 0.02) {
      front.save();
      front.rotate(TRACK_RAD);

      // 沿两轮轮辐间跳跃的锯齿紫金闪电
      const drawWheelLightning = (cx, cy, r, rotDeg) => {
        spokeArcMeta.forEach((m, idx) => {
          const a0 = (rotDeg * Math.PI / 180) + (idx / boltCount) * tau;
          const a1 = a0 + (tau / boltCount);
          const rr = r * (0.45 + 0.45 * ((Math.sin(t * m.freq + m.jitterSeed) + 1) * 0.5));
          const x0 = cx + Math.cos(a0) * rr;
          const y0 = cy + Math.sin(a0) * rr * 0.86;
          const xm = cx + Math.cos((a0 + a1) * 0.5) * (rr + 14 * Math.sin(t * 90 + idx));
          const ym = cy + Math.sin((a0 + a1) * 0.5) * (rr + 14 * Math.cos(t * 82 + idx)) * 0.86;
          const x1 = cx + Math.cos(a1) * r * 0.88;
          const y1 = cy + Math.sin(a1) * r * 0.88 * 0.86;

          front.beginPath();
          front.moveTo(x0, y0);
          front.lineTo(xm, ym);
          front.lineTo(x1, y1);
          front.strokeStyle = idx % 2 === 0 ? sub : main;
          front.lineWidth = idx % 3 === 0 ? 2.6 : 1.7;
          front.globalAlpha = arcAlpha * (0.62 + 0.38 * rushPow);
          front.stroke();
        });
      };

      if (wOp > 0.05) {
        drawWheelLightning(wxTop, -TRACK_OFF, 108, spinDeg);
        drawWheelLightning(wxBot, TRACK_OFF, 96, spinDeg * 1.12 + 15);
      }

      // 两轮之间的车轴跃迁雷桥 & 双轨高速雷光
      if (rushPow > 0.04) {
        for (let b = 0; b < 4; b++) {
          const baseY = b % 2 === 0 ? -TRACK_OFF : TRACK_OFF;
          front.beginPath();
          for (let s = 0; s <= 12; s++) {
            const x = lerp(-680, 680, s / 12);
            const y = baseY + Math.sin(t * 86 + s * 2.5 + b * 1.7) * (18 + 26 * rushPow);
            if (s === 0) front.moveTo(x, y); else front.lineTo(x, y);
          }
          front.strokeStyle = b < 2 ? '#FFFFFF' : b === 2 ? sub : main;
          front.lineWidth = b < 2 ? 2.2 : 3.4;
          front.globalAlpha = rushPow * 0.88;
          front.stroke();
        }
        // 高速斜穿速度火花
        for (let i = 0; i < Math.floor(pool.length * 0.72); i++) {
          const p = pool[i];
          const px = lerp(-680, 680, (p.u + t * 2.8) % 1);
          const py = (p.v - 0.5) * 260;
          spark(px, py, -(36 + p.w * 72), 0, 1.0 + p.z * 2.1, rushPow * 0.84, i % 2 === 0);
        }
      } else {
        for (let i = 0; i < Math.floor(pool.length * 0.25); i++) {
          const p = pool[i];
          const px = (p.u - 0.5) * 1100;
          const py = (p.v - 0.5) * 260;
          light(back, px, py, 6 + p.w * 12, 6 + p.w * 12, arcAlpha * 0.35, i % 3 === 0);
        }
      }
      front.restore();
    }
  });
  return pass;
}
