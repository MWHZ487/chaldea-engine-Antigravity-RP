import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 127 · 希耶尔 / 诺艾尔 · 圣堂黑键·火葬仪式（Black Keys / 铁甲作用）
// 5.2s 圣堂处刑四幕精雕重制（彻底告别扁平十字矩形条）：
// 1. 0.00–0.26 5 柄双棱锻钢黑键扇形展开：冷钢高光扫过立体黑曜刃面，圣堂暗银十字纹章浮现。
// 2. 0.26–0.58 「短・短・长」三拍高速斜刺钉影：附带 Canvas 2D 锥形冰蓝刃影拖尾，精准钉落 (-145,98)、(135,84)、(0,124) 并烙印铁甲作用十字地面封印。
// 3. 0.58–0.86 火葬仪式·圣火十字爆燃：Canvas 2D 湍流苍蓝炽金圣焰十字自中心黑键轰然升起（严格居中于 (0,6)，保持底部字幕净空！），激起扩散波环与燃烧经文余烬。
// 4. 0.86–1.00 苍蓝金烬缓落：三柄黑键静立余晖之中。
const defaults = { id: 'ciel_black_keys', mainColor: '#7EB8FF', subColor: '#FFF3C4', durationMs: 5200 };

const tau = Math.PI * 2;
const burstPos = { x: 0, y: 12 };
const burstStart = 0.58;
const burstEnd = 0.88;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 「短・短・长」三拍斜刺钉影参数
const strikes = [
  { start: 0.26, end: 0.90, tx: -145, ty: 98,  ang: 148, sc: 1.04 },
  { start: 0.37, end: 0.92, tx: 135,  ty: 84,  ang: -146, sc: 1.06 },
  { start: 0.51, end: 0.98, tx: 0,    ty: 124, ang: 180, sc: 1.46 }
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBlackKeys);
}

// 精雕 3D 双棱面圣堂黑键（亮钢刃面 + 黑曜暗面 + 雕花圣堂护手）
function makeBlackKey(fx, parent, scale = 1) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 暗曜右刃
  path(g, 'M0 -138 L9 -12 L0 -6Z', { fill: '#0C1220', stroke: '#8FC0FF', 'stroke-width': 1.0 });
  // 亮钢左刃
  path(g, 'M0 -138 L-9 -12 L0 -6Z', { fill: '#2B3E66', stroke: '#D2E8FF', 'stroke-width': 1.0 });
  // 中央寒光剑脊
  path(g, 'M0 -134 L0 -10', { stroke: '#FFFFFF', 'stroke-width': 1.5, opacity: 0.92 });
  // 剑身祈祷刻痕
  for (let i = 0; i < 3; i++) {
    const yy = -36 - i * 24;
    add(g, 'line', { x1: -4, y1: yy, x2: 4, y2: yy, stroke: '#B8DCFF', 'stroke-width': 0.9, opacity: 0.72 });
  }
  // 精雕十字剑格
  path(g, 'M-22 -12 L-8 -16 L0 -8 L8 -16 L22 -12 L10 -4 L4 6 L-4 6 L-10 -4Z', {
    fill: '#1B2844', stroke: '#D4E9FF', 'stroke-width': 1.3
  });
  path(g, 'M0 -12 L3 -6 L0 -1 L-3 -6Z', { fill: '#FFF3C4' });
  // 修长握柄与球首
  path(g, 'M-3.5 6 L3.5 6 L2.8 48 L-2.8 48Z', { fill: '#121826', stroke: '#9DC4FF', 'stroke-width': 1.1 });
  add(g, 'circle', { cx: 0, cy: 50, r: 4.5, fill: '#DCEEFF', stroke: '#25385C', 'stroke-width': 1 });
  put(g, `scale(${scale})`);
  return g;
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  strikes.forEach((s, i) => {
    const hitT = s.start + 0.068;
    if (t >= hitT && t < hitT + 0.06) {
      const a = (i === 2 ? 9.5 : 4.2) * (1 - (t - hitT) / 0.06) ** 1.4;
      if (a > amp) amp = a;
    }
  });
  if (t >= burstStart && t < burstStart + 0.22) {
    const a = 12.5 * (1 - (t - burstStart) / 0.22) ** 1.45;
    if (a > amp) amp = a;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.62 + Math.sin(t * 399 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.7) * 0.58 + Math.sin(t * 343 + 2.2) * 0.42) * amp
  };
}

// Canvas 2D：锋锐菱面「火葬仪式」圣光十字与升腾蓝金圣焰（绝非圆头粗笔刷！）
function drawCremationCross(ctx, cx, cy, t, power, main, sub) {
  if (power <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy - 38);

  // 柔和背光圣晕
  const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 275 * power);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.22, 'rgba(255,243,196,0.72)');
  g.addColorStop(0.54, 'rgba(126,184,255,0.34)');
  g.addColorStop(1, 'rgba(126,184,255,0)');
  ctx.globalAlpha = power * 0.72;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, 260 * power, 235 * power, 0, 0, tau); ctx.fill();

  // 尖锐菱形渐细圣光十字臂（外层青蓝羽光 + 中层圣金 + 内层锋锐白针）
  const drawRazorBar = (lenNeg, lenPos, halfW, isVert, col, op) => {
    ctx.globalAlpha = power * op;
    ctx.fillStyle = col;
    ctx.beginPath();
    if (isVert) {
      ctx.moveTo(0, -lenNeg);
      ctx.quadraticCurveTo(halfW * 0.45, -lenNeg * 0.25, halfW, 0);
      ctx.quadraticCurveTo(halfW * 0.45, lenPos * 0.25, 0, lenPos);
      ctx.quadraticCurveTo(-halfW * 0.45, lenPos * 0.25, -halfW, 0);
      ctx.quadraticCurveTo(-halfW * 0.45, -lenNeg * 0.25, 0, -lenNeg);
    } else {
      ctx.moveTo(-lenNeg, 0);
      ctx.quadraticCurveTo(-lenNeg * 0.25, -halfW * 0.45, 0, -halfW);
      ctx.quadraticCurveTo(lenPos * 0.25, -halfW * 0.45, lenPos, 0);
      ctx.quadraticCurveTo(lenPos * 0.25, halfW * 0.45, 0, halfW);
      ctx.quadraticCurveTo(-lenNeg * 0.25, halfW * 0.45, -lenNeg, 0);
    }
    ctx.closePath();
    ctx.fill();
  };

  // 外层苍蓝十字光辉
  drawRazorBar(250 * power, 190 * power, 34 * power, true, main, 0.56);
  drawRazorBar(295 * power, 295 * power, 28 * power, false, main, 0.54);
  // 中层洗礼圣金十字
  drawRazorBar(230 * power, 175 * power, 18 * power, true, sub, 0.80);
  drawRazorBar(265 * power, 265 * power, 14 * power, false, sub, 0.78);
  // 内层锐利炽白锋芒
  drawRazorBar(215 * power, 160 * power, 6.5 * power, true, '#FFFFFF', 0.98);
  drawRazorBar(245 * power, 245 * power, 5.2 * power, false, '#FFFFFF', 0.98);

  // 4 道斜向圣典星芒细线
  ctx.rotate(Math.PI / 4);
  drawRazorBar(135 * power, 135 * power, 4.5 * power, true, sub, 0.62);
  drawRazorBar(135 * power, 135 * power, 4.5 * power, false, main, 0.62);
  ctx.rotate(-Math.PI / 4);

  // 沿十字臂腾起的纤细蓝金圣火舌
  for (let b = 0; b < 8; b++) {
    const xBase = (b - 3.5) * 44 * power;
    const h = (52 + 44 * Math.sin(b * 1.9 + 0.5) ** 2) * power;
    const phase = t * 24 + b * 1.3;
    ctx.beginPath();
    ctx.moveTo(xBase, 14);
    ctx.quadraticCurveTo(xBase + Math.sin(phase) * 14, -h * 0.5, xBase + Math.cos(phase * 1.3) * 10, -h);
    ctx.strokeStyle = b % 2 ? sub : main;
    ctx.lineWidth = 2.6 * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * 0.62;
    ctx.stroke();
  }

  ctx.restore();
}

function drawBlackKeys(fx) {
  const { scene, svg, add, group, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bk-bg-g`, cx: '50%', cy: '48%', r: '74%' });
  for (const [o, c, a] of [[0, '#182848', 0.14], [0.62, '#080D1A', 0.44], [1, '#03040A', 0.84]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bk-bg-g)` });

  // 圣堂暗银十字纹章背环
  const sigil = group(root, 'translate(0 6)');
  ring(sigil, 240, main, 1.3, '44 12 8 12');
  ring(sigil, 198, sub, 0.9, '4 10');

  // 扇形预备黑键阵列（5 柄）
  const fanGroup = group(root);
  const fanKeys = [-40, -20, 0, 20, 40].map((deg) => {
    const g = group(fanGroup, `rotate(${deg + 112})`);
    makeBlackKey(fx, g, 0.84);
    return g;
  });

  // 「短・短・长」三拍黑键实例
  const strikeNodes = strikes.map((s) => {
    const g = group(root);
    makeBlackKey(fx, g, s.sc);
    return { g, s };
  });

  const crossHalo = halo(root, 270, 240, 0);
  const hitStar = glint(root, 0, -40, 205, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F0F7FF', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, spark, light }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    put(sigil, `translate(0 6) rotate(${t * 16})`, env * 0.56);

    // 扇形预备展开
    const fanOp = pulse(t, 0.03, 0.14, 0.36, 0.52);
    put(fanGroup, `translate(${lerp(-380, -305, easeOutCubic(clamp((t - 0.03) / 0.2)))} -125) scale(${lerp(0.68, 1.0, ramp(0.03, 0.22, t))})`, fanOp);
    fanKeys.forEach((fk, i) => fk.setAttribute('opacity', ramp(0.04 + i * 0.025, 0.15 + i * 0.025, t)));

    // 三拍斜刺黑键 + 锥形刀影拖尾 + 地面铁甲作用十字封印
    strikeNodes.forEach(({ g, s }, i) => {
      const q = ramp(s.start, s.start + 0.072, t);
      const fade = 1 - ramp(s.end - 0.12, s.end, t);
      if (t >= s.start && t <= s.end) {
        const rad = (s.ang - 90) * Math.PI / 180;
        const sx0 = s.tx - Math.cos(rad) * 480;
        const sy0 = s.ty - Math.sin(rad) * 480;
        const cx = lerp(sx0, s.tx, easeOutCubic(q));
        const cy = lerp(sy0, s.ty, easeOutCubic(q));
        put(g, `translate(${cx} ${cy}) rotate(${s.ang}) scale(${s.sc})`, fade);

        // 高速刃影拖尾
        if (q < 1) {
          front.save();
          const tg = front.createLinearGradient(sx0, sy0, cx, cy);
          tg.addColorStop(0, 'rgba(126,184,255,0)');
          tg.addColorStop(0.7, main);
          tg.addColorStop(1, '#FFFFFF');
          front.globalAlpha = (1 - q * 0.35) * 0.85;
          front.strokeStyle = tg;
          front.lineWidth = (i === 2 ? 12 : 7.5);
          front.lineCap = 'round';
          front.beginPath(); front.moveTo(sx0 * 0.35 + cx * 0.65, sy0 * 0.35 + cy * 0.65); front.lineTo(cx, cy); front.stroke();
          front.restore();
        }

        // 地面透视冲击波
        const rq = (t - s.start - 0.068) / 0.24;
        if (rq > 0 && rq < 1) {
          front.save();
          front.globalAlpha = (1 - rq) * 0.90;
          front.strokeStyle = i === 2 ? sub : main;
          front.lineWidth = Math.max(0.8, (1 - rq) * 4.6);
          front.beginPath();
          front.ellipse(s.tx, s.ty + 18, lerp(14, 145, easeOutCubic(rq)), lerp(5, 36, easeOutCubic(rq)), 0, 0, tau);
          front.stroke();
          front.restore();
        }

        // 铁甲作用十字地面光痕
        const cOp = pulse(t, s.start + 0.06, s.start + 0.09, s.start + 0.19, s.start + 0.36);
        if (cOp > 0.01) {
          front.save();
          front.globalAlpha = cOp * 0.9;
          front.strokeStyle = sub;
          front.lineWidth = 2.4;
          front.beginPath();
          front.moveTo(s.tx - 58, s.ty); front.lineTo(s.tx + 58, s.ty);
          front.moveTo(s.tx, s.ty - 92); front.lineTo(s.tx, s.ty + 34);
          front.stroke();
          front.restore();
        }
      } else {
        g.setAttribute('opacity', 0);
      }
    });

    // 第三幕：Canvas 2D 火葬仪式圣火十字爆燃
    const cb = pulse(t, burstStart, burstStart + 0.045, burstEnd - 0.14, burstEnd + 0.04);
    drawCremationCross(front, burstPos.x, burstPos.y, t, cb, main, sub);

    for (let k = 0; k < 2; k++) {
      const rq = (t - (burstStart + k * 0.045)) / 0.30;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.25 * 0.88;
        front.strokeStyle = k === 0 ? '#FFFFFF' : main;
        front.lineWidth = Math.max(0.8, (1 - rq) * 5.0);
        front.beginPath();
        front.ellipse(burstPos.x, -40, lerp(36, 440 + k * 60, easeOutCubic(rq)), lerp(28, 300 + k * 40, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    put(crossHalo, `translate(${burstPos.x} -40)`);
    crossHalo.setAttribute('opacity', cb * 0.72);
    put(hitStar, `translate(${burstPos.x} -40) scale(${lerp(0.2, 1.48, cb)})`, cb);
    flash.setAttribute('opacity', (t >= burstStart && t < burstStart + 0.024) ? 0.46 : 0);

    // 圣火余烬上升
    if (t >= burstStart && t < 0.96) {
      const q = (t - burstStart) / 0.38;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const y = 140 - q * (190 + p.u * 420);
        const x = (p.v - 0.5) * (220 + q * 560);
        spark(x, y, 0, 20 + p.w * 24, 1.2 + p.z * 2.1, (1 - q) * 0.82, i % 2 === 0);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.14); i++) {
        const p = pool[i];
        light(back, (p.u - 0.5) * 1160, (p.v - 0.5) * 480, 2.8 + p.w * 6, 2.8 + p.w * 6, env * 0.24, i % 3 === 0);
      }
    }
  });
  return pass;
}
