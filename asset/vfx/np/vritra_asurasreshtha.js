import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 158 · 弗栗多 · 魔啊，阻塞尽天地（Vritra Sanhara）
// 6.8s 灭世压迫四幕重制（配新绘 158-veil.png 暗金蛇鳞雷云墙，彻底移除平直矩形缝与霓虹折线管）：
// 1. 0.00–0.28 黄昏天光与神魔鳞云下压：Canvas 2D 有机体积霞光与透云丁达尔光束在深渊暗云下弥漫，上层 158-veil.png 伴黑雾滚滚压境。
// 2. 0.22–0.55 非对称双层云墙夹逼与阿修罗邪眸：下层云墙以不同尺度错位翻起，将天光挤至窒息的熔金窄隙；云隙深处浮现吠陀阿修罗暗金曼荼罗与猩金蛇瞳。
// 3. 0.55–0.82 分形黑金魔雷撕裂苍穹：10+ 道确定性中点位移递归分叉雷霆在裂隙与鳞甲间炸裂，伴随椭圆压迫波与双帧紫金闪。
// 4. 0.82–1.00 巨云退潮：云墙缓缓松开，残留细小紫金电弧于天际明灭。
const veilTex = new URL('../media/158-veil.png', import.meta.url).href;
const defaults = { id: 'vritra_asurasreshtha', mainColor: '#9C4DFF', subColor: '#FFD166', durationMs: 6800 };

const tau = Math.PI * 2;
const boltStart = 0.55;
const boltEnd = 0.82;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawVritra);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.48 && t < boltStart) {
    amp = 2.4 * ramp(0.48, boltStart, t);
  }
  if (t >= boltStart && t < boltStart + 0.24) {
    amp = 16.5 * (1 - (t - boltStart) / 0.24) ** 1.45;
  } else if (t >= boltStart + 0.04 && t < boltEnd) {
    amp = 3.8 * pulse(t, boltStart + 0.04, boltStart + 0.10, boltEnd - 0.06, boltEnd);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.62 + Math.sin(t * 411 + 1.1) * 0.38) * amp,
    sy: (Math.cos(t * 226 + 0.7) * 0.58 + Math.sin(t * 353 + 2.3) * 0.42) * amp
  };
}

// 确定性递归中点位移分形雷霆（三遍光晕：深紫电浆 + 金色内锋 + 炽白细芯）
function buildFractalPath(x0, y0, x1, y1, disp, depth, rand) {
  let pts = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
  let d = disp;
  for (let l = 0; l < depth; l++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const offset = (rand() - 0.5) * 2 * d;
      next.push({ x: mx + nx * offset, y: my + ny * offset });
      next.push(b);
    }
    pts = next;
    d *= 0.54;
  }
  return pts;
}

function strokePolyline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawVedicBolt(ctx, x0, y0, x1, y1, seed, thickness, alpha, main, sub, branchDepth = 1) {
  if (alpha <= 0.02) return;
  const rand = randomSource(seed >>> 0);
  const segLen = Math.hypot(x1 - x0, y1 - y0);
  const mainPts = buildFractalPath(x0, y0, x1, y1, segLen * 0.14, 5, rand);

  const renderPts = (pts, w) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 深紫电浆外晕
    ctx.strokeStyle = main;
    ctx.lineWidth = w * 3.8;
    ctx.globalAlpha = alpha * 0.34;
    strokePolyline(ctx, pts);
    // 耀金内锋
    ctx.strokeStyle = sub;
    ctx.lineWidth = w * 1.65;
    ctx.globalAlpha = alpha * 0.78;
    strokePolyline(ctx, pts);
    // 炽白锋芯
    ctx.strokeStyle = '#FFFCE8';
    ctx.lineWidth = Math.max(0.8, w * 0.68);
    ctx.globalAlpha = alpha * 0.98;
    strokePolyline(ctx, pts);
  };

  ctx.save();
  renderPts(mainPts, thickness);
  // 递归分叉细雷
  if (branchDepth > 0) {
    const branches = 2 + Math.floor(rand() * 2);
    for (let b = 0; b < branches; b++) {
      const idx = 3 + Math.floor(rand() * Math.max(1, mainPts.length - 7));
      const rootPt = mainPts[idx];
      const baseAng = Math.atan2(y1 - y0, x1 - x0) + (rand() > 0.5 ? 1 : -1) * (0.35 + rand() * 0.65);
      const bLen = segLen * (0.24 + rand() * 0.24);
      const bx = rootPt.x + Math.cos(baseAng) * bLen;
      const by = rootPt.y + Math.sin(baseAng) * bLen;
      const subPts = buildFractalPath(rootPt.x, rootPt.y, bx, by, bLen * 0.16, 4, rand);
      renderPts(subPts, thickness * 0.48);
    }
  }
  ctx.restore();
}

// Canvas 2D：有机大气天光裂隙 + 透云丁达尔光束（无平直硬边矩形）
function drawTwilightRift(ctx, slitY, openFactor, glowPow, t, main, sub) {
  if (glowPow <= 0.01) return;
  ctx.save();
  const h = lerp(24, 170, clamp(openFactor));

  // 柔和宽幅暖金天光渐变
  const rg = ctx.createLinearGradient(0, slitY - h * 2.1, 0, slitY + h * 2.1);
  rg.addColorStop(0, 'rgba(156, 77, 255, 0)');
  rg.addColorStop(0.28, `rgba(255, 168, 66, ${glowPow * 0.34})`);
  rg.addColorStop(0.45, `rgba(255, 224, 130, ${glowPow * 0.85})`);
  rg.addColorStop(0.5, `rgba(255, 250, 224, ${Math.min(1, glowPow * 1.05)})`);
  rg.addColorStop(0.55, `rgba(255, 224, 130, ${glowPow * 0.85})`);
  rg.addColorStop(0.72, `rgba(255, 168, 66, ${glowPow * 0.34})`);
  rg.addColorStop(1, 'rgba(156, 77, 255, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(-700, slitY - h * 2.2, 1400, h * 4.4);

  // 7 道参差不齐的透云丁达尔斜射光柱
  for (let i = 0; i < 7; i++) {
    const cx = (i - 3) * 165 + Math.sin(t * 1.4 + i * 2.1) * 28;
    const w = 48 + (i % 3) * 34;
    const rayG = ctx.createLinearGradient(cx, slitY, cx + (i - 3) * 22, slitY + 230);
    rayG.addColorStop(0, sub);
    rayG.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.globalAlpha = glowPow * (0.14 + 0.08 * Math.sin(t * 3 + i));
    ctx.fillStyle = rayG;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.4, slitY - h * 0.4);
    ctx.lineTo(cx + w * 0.4, slitY - h * 0.4);
    ctx.lineTo(cx + w * 1.35 + (i - 3) * 26, slitY + 240);
    ctx.lineTo(cx - w * 1.05 + (i - 3) * 26, slitY + 240);
    ctx.closePath();
    ctx.fill();
  }

  // 中心被压至窒息的亮金白弯弧细缝
  ctx.globalAlpha = Math.min(1, glowPow * 0.96);
  const coreG = ctx.createRadialGradient(0, slitY, 8, 0, slitY, 590);
  coreG.addColorStop(0, '#FFFFFF');
  coreG.addColorStop(0.55, sub);
  coreG.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.ellipse(0, slitY, 610, Math.max(4, h * 0.24), 0, 0, tau);
  ctx.fill();
  ctx.restore();
}

// 吠陀阿修罗暗金曼荼罗与双瞳龙眼
function makeAsuraMandalaAndEyes(fx, parent, main, sub) {
  const { group, path, ring, add } = fx;
  const g = group(parent, 'translate(0 -10)');
  const mandala = group(g);
  ring(mandala, 270, sub, 1.4, '42 14 8 14');
  ring(mandala, 224, main, 2.0, '18 10');
  ring(mandala, 178, sub, 1.0, '3 9');
  for (let i = 0; i < 12; i++) {
    const sg = group(mandala, `rotate(${i * 30})`);
    path(sg, 'M0 -180 L14 -216 L0 -256 L-14 -216Z', {
      fill: main, 'fill-opacity': 0.14, stroke: i % 2 ? sub : main, 'stroke-width': 1.15
    });
  }

  // 双只潜伏于雷云后的狭长金红蛇瞳
  const eyes = group(g);
  for (const sx of [-1, 1]) {
    const eg = group(eyes, `translate(${sx * 126} -4) rotate(${sx * -9})`);
    path(eg, 'M-48 0 Q0 -18 48 0 Q0 18 -48 0Z', {
      fill: '#FFD166', stroke: '#FFFFFF', 'stroke-width': 1.2, opacity: 0.92
    });
    path(eg, 'M-26 0 Q0 -12 26 0 Q0 12 -26 0Z', { fill: '#FF3B4E', opacity: 0.88 });
    add(eg, 'ellipse', { cx: 0, cy: 0, rx: 3.8, ry: 12, fill: '#12031A' });
  }
  return { g, mandala, eyes };
}

function drawVritra(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-vri-bg-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#12061E', 0.18], [0.48, '#461C14', 0.44], [1, '#0F0418', 0.82]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  // 下层云墙暗化滤色叠罩（打破对称复制感）
  const lowShade = add(defs, 'linearGradient', { id: `${prefix}-vri-low-g`, x1: '0', y1: '1', x2: '0', y2: '0' });
  for (const [o, c, a] of [[0, '#08020E', 0.62], [0.6, '#140620', 0.25], [1, '#000000', 0]]) {
    add(lowShade, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-vri-bg-g)` });

  // 云缝深处的吠陀阿修罗曼荼罗与蛇瞳
  const asura = makeAsuraMandalaAndEyes(fx, root, main, sub);

  // ★ 非对称双层 158-veil.png（上层压境，下层放大错位翻起形成视差深渊）
  const veilTopWrap = group(root);
  const veilTop = add(veilTopWrap, 'image', {
    href: veilTex, x: -660, y: -380, width: 1320, height: 742,
    preserveAspectRatio: 'xMidYMid meet'
  });
  veilTop.onerror = () => opts.onTextureError?.();

  const veilBotWrap = group(root);
  const veilBot = add(veilBotWrap, 'image', {
    href: veilTex, x: -660, y: -380, width: 1320, height: 742,
    preserveAspectRatio: 'xMidYMid meet'
  });
  const lowOverlay = add(veilBotWrap, 'rect', { x: -700, y: -380, width: 1400, height: 340, fill: `url(#${prefix}-vri-low-g)` });

  const blastHalo = halo(root, 440, 145, 0);
  const blastStar = glint(root, 0, -8, 210, '#FFF6CC');
  const darkFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#140222', opacity: 0 });
  const goldFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFEAB8', opacity: 0 });

  // 预定义 10 条分形雷霆通道（竖贯苍穹 + 横掠蛇鳞）
  const boltDefs = [
    [-490, -290, -220, 12, 4.2, 0.00],
    [480, -275, 195, 10, 4.2, 0.015],
    [-180, -340, -18, 8, 5.2, 0.02],
    [165, -320, 28, -4, 4.8, 0.03],
    [-310, -22, -62, 235, 3.8, 0.04],
    [290, -18, 92, 228, 3.8, 0.05],
    [-580, -14, 18, -6, 4.0, 0.01],
    [590, -8, -12, -12, 4.0, 0.025],
    [0, -340, -28, 248, 5.6, 0.005],
    [-390, -240, 380, 175, 3.4, 0.07]
  ];

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 上片沉重下压 + 下片错位放大抬升
    const crush = ramp(0.12, 0.54, t);
    const open = ramp(0.76, 0.96, t);
    const topY = lerp(-235, 42, crush) - open * 225;
    const botY = lerp(315, -52, crush) + open * 245;
    put(veilTopWrap, `translate(${Math.sin(t * 2.1) * 14} ${topY})`, env * 0.98);
    put(veilBotWrap, `translate(${34 - Math.sin(t * 1.9) * 16} ${botY}) scale(-1.14 -0.98)`, ramp(0.20, 0.34, t) * (1 - ramp(0.84, 0.99, t)) * 0.98);
    lowOverlay.setAttribute('opacity', 0.85);

    // Canvas 2D 有机天光裂隙（被夹窄时愈发炽烈！）
    const slitOpen = lerp(1.0, 0.14, crush) + open * 0.85;
    const slitGlow = pulse(t, 0.08, 0.38, 0.78, 0.94) * (0.68 + 0.38 * crush);
    drawTwilightRift(back, -8, slitOpen, slitGlow, t, main, sub);

    // 阿修罗曼荼罗与猩金蛇瞳在云隙后浮现
    const mOp = pulse(t, 0.24, 0.44, 0.72, 0.88);
    put(asura.mandala, `rotate(${t * 28}) scale(${lerp(1.18, 0.92, crush)})`, mOp * 0.72);
    const eyeOp = pulse(t, 0.32, 0.46, 0.62, 0.78);
    put(asura.eyes, `scale(${lerp(0.86, 1.12, ramp(0.46, 0.56, t))})`, eyeOp);

    // 第三幕：Canvas 2D 10 道确定性递归分叉吠陀魔雷（每 45ms 换一次雷纹，拖动绝对稳定）
    const bucket = Math.floor(t * 22);
    if (t >= boltStart && t < boltEnd + 0.08) {
      const envBolt = pulse(t, boltStart, boltStart + 0.03, boltEnd - 0.10, boltEnd + 0.06);
      boltDefs.forEach(([x0, y0, x1, y1, th, delay], i) => {
        if (t < boltStart + delay) return;
        const flicker = Math.sin(bucket * 3.7 + i * 2.3) > -0.35 ? 1 : 0.32;
        const alpha = envBolt * flicker;
        drawVedicBolt(front, x0, y0, x1, y1, ((opts.seed ?? 158) + bucket * 131 + i * 977) >>> 0, th, alpha, main, sub, 1);
      });
    } else if (t >= 0.36 && t < boltStart) {
      // 蓄压期云缝间微弱预兆电弧
      const pre = ramp(0.36, boltStart, t) * 0.62;
      drawVedicBolt(front, -360, -16, -90, 2, ((opts.seed ?? 158) + bucket * 71) >>> 0, 2.1, pre, main, sub, 0);
      drawVedicBolt(front, 340, 8, 86, -10, ((opts.seed ?? 158) + bucket * 89 + 41) >>> 0, 2.1, pre, main, sub, 0);
    }

    // 压迫椭圆冲击波环
    for (let k = 0; k < 2; k++) {
      const rq = (t - (boltStart + k * 0.045)) / 0.28;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.25 * 0.9;
        front.strokeStyle = k === 0 ? '#FFF2C0' : main;
        front.lineWidth = Math.max(0.8, (1 - rq) * 5.6);
        front.beginPath();
        front.ellipse(0, -8, lerp(60, 620, easeOutCubic(rq)), lerp(14, 155 + k * 34, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    const bOp = pulse(t, boltStart, boltStart + 0.04, boltStart + 0.14, boltEnd + 0.04);
    put(blastHalo, `translate(0 -8)`);
    blastHalo.setAttribute('opacity', bOp * 0.85);
    put(blastStar, `translate(0 -8) scale(${lerp(0.2, 1.55, bOp)})`, bOp);
    darkFlash.setAttribute('opacity', (t >= boltStart - 0.015 && t < boltStart) ? 0.54 : 0);
    goldFlash.setAttribute('opacity', (t >= boltStart && t < boltStart + 0.024) ? 0.48 : 0);

    // 菱形黑金雷暴火星
    if (t >= 0.48 && t < 0.95) {
      const q = (t - 0.48) / 0.47;
      for (let i = 0; i < Math.floor(pool.length * 0.46); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1240 + Math.sin(t * 9 + p.a) * 18;
        const y = -8 + (p.v - 0.5) * (54 + q * 340);
        spark(x, y, -28 * (p.u - 0.5), 0, 1.2 + p.w * 2.3, (1 - q) * 0.85, i % 2 === 0);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.18); i++) {
        const p = pool[i];
        light(back, (p.u - 0.5) * 1200, (p.v - 0.5) * 140, 4 + p.w * 8, 3 + p.w * 5, env * 0.25, i % 3 === 0);
      }
    }
  });
  return pass;
}
