import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 151B · 梣〔水镜分案〕 · 孵化希望夏之水镜（Summer Pool Dozmary）。
// 8.2s 极致华丽五幕演出（彻底移除廉价 <rect> 光条，升级为 9 柄结晶圣剑 + 妖精光翼 + 九道 Canvas 虹光等离子齐射！）：
// 1. 0.00–0.24 盛夏妖精水镜与金波：苍蓝暖金盛夏黄昏暗角、151-lake.png 动态波光焦散与浮升妖精光斑、华丽黄金星盘与双层半透明妖精水晶光翼展翅。
// 2. 0.15–0.44 九柄结晶圣剑破水：9 柄精雕多面晶棱伪圣剑自湖面莲花法阵与水柱喷涌中依次升起，湖心倒影严丝合缝。
// 3. 0.38–0.61 扇翼王冠与虹光聚星：9 剑对称扇开成 108° 孔雀王冠，9 条能量光丝汇向中心皇冠星核并锁出 12 芒虹彩闪光。
// 4. 0.60–0.85 九炮虹光齐射：彻底抛弃 <rect>！9 道 Canvas 2D 湍流虹金等离子光矛随扇角迸射，中央主柱轰破苍穹越出顶缘，配锁步震屏、12 芒变形耀斑、虹彩衍射环与 6 重湖波！
// 5. 0.82–1.00 虹羽水珠余韵：光矛收束，湖面飘起棱镜菱片、金色花瓣与柔美散景光斑。
const texture = new URL('../media/151-lake.png', import.meta.url).href;
const defaults = { id: 'aesc_summer_mirror', mainColor: '#3BC8E8', subColor: '#FFF2C6', durationMs: 8200 };
const waterCenterY = 104;
const volleyStart = .61;
const volleyEnd = .83;
const tau = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSummerMirror);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= volleyStart && t < volleyStart + .20) {
    amp = 11.5 * (1 - (t - volleyStart) / .20) ** 1.45;
  } else if (t >= volleyStart + .04 && t < volleyEnd) {
    amp = 2.6 * pulse(t, volleyStart + .04, volleyStart + .09, volleyEnd - .05, volleyEnd);
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 244) * .62 + Math.sin(t * 391 + 1.2) * .38) * amp,
    sy: (Math.cos(t * 218 + .7) * .58 + Math.sin(t * 337 + 2.1) * .42) * amp
  };
}

// 精雕结晶伪圣剑（多面棱晶剑身 + 翼形金蓝剑格 + 珍珠剑心）
function makeCrystalBlade(fx, parent, fillMain, fillEdge, hiltGold, isRefl = false) {
  const { group, path, add, sub } = fx;
  const g = group(parent);
  if (!isRefl) {
    path(g, 'M0 -196 L15 -158 11 -10 -11 -10 -15 -158Z', { fill: '#4fd8f8', opacity: .24 });
  }
  path(g, 'M0 -190 L10.5 -152 7.2 -10 0 -10Z', { fill: fillMain, opacity: isRefl ? .36 : .96 });
  path(g, 'M0 -190 L-10.5 -152 -7.2 -10 0 -10Z', { fill: fillEdge, opacity: isRefl ? .28 : .92 });
  // 晶面切棱
  path(g, 'M0 -186 L4 -146 0 -12 -4 -146Z', { fill: '#ffffff', opacity: isRefl ? .25 : .92 });
  // 翼形黄金宝石剑格
  path(g, 'M-30 -6 Q-18 -24 -6 -16 L0 -10 6 -16 Q18 -24 30 -6 Q16 0 0 -4 Q-16 0 -30 -6Z',
    { fill: hiltGold, stroke: sub, 'stroke-width': isRefl ? .4 : .9, opacity: isRefl ? .24 : .95 });
  path(g, 'M0 -18 L4.5 -11 0 -4 -4.5 -11Z', { fill: '#18a8d8', stroke: '#ffffff', 'stroke-width': .6, opacity: isRefl ? .2 : .98 });
  add(g, 'rect', { x: -2.6, y: -2, width: 5.2, height: 32, fill: '#194a6e', opacity: isRefl ? .18 : .90 });
  if (!isRefl) path(g, 'M0 30 L4.5 36 0 42 -4.5 36Z', { fill: hiltGold });
  return g;
}

// 展翼双层半透明妖精水晶光翼
function makeFairyWings(fx, parent, main, sub, hiltGold) {
  const { group, path } = fx;
  for (const side of [-1, 1]) {
    const wg = group(parent, `scale(${side} 1)`);
    path(wg, 'M24 -12 Q180 -196 420 -132 Q310 -34 128 24Z',
      { fill: main, 'fill-opacity': .16, stroke: sub, 'stroke-width': 1.5, opacity: .88 });
    path(wg, 'M28 -8 Q155 -132 340 -78 Q250 18 110 38Z',
      { fill: '#ffe8a8', 'fill-opacity': .10, stroke: hiltGold, 'stroke-width': 1.1, opacity: .82 });
    path(wg, 'M36 6 Q142 36 276 -8 Q205 68 86 58Z',
      { fill: sub, 'fill-opacity': .11, stroke: main, 'stroke-width': 1.0, opacity: .72 });
    // 翼脉细光纹
    for (let i = 0; i < 4; i++) {
      path(wg, `M32 -6 Q${130 + i * 24} ${-92 + i * 32} ${350 - i * 44} ${-110 + i * 48}`,
        { stroke: '#ffffff', 'stroke-width': .8, opacity: .45 });
    }
  }
}

// Canvas 2D：单道虹金青等离子齐射光矛（彻底取代廉价 <rect>！）
function drawPrismaticLance(ctx, x, y, angleDeg, len, width, t, power, main, sub, isCenter) {
  if (power <= .01 || len <= 10) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleDeg * Math.PI / 180);

  // 外层虹青金柔晕（底窄向上锥扩越出屏幕）
  const og = ctx.createLinearGradient(-width * 2.2, 0, width * 2.2, 0);
  og.addColorStop(0, 'rgba(59,200,232,0)');
  og.addColorStop(.24, isCenter ? '#7dd3fc' : main);
  og.addColorStop(.42, '#fff3b8');
  og.addColorStop(.5, '#ffffff');
  og.addColorStop(.58, '#ffd6e7');
  og.addColorStop(.76, main);
  og.addColorStop(1, 'rgba(59,200,232,0)');
  ctx.globalAlpha = power * (isCenter ? .92 : .72);
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(-width * .6, 0);
  ctx.quadraticCurveTo(-width * 1.4, -len * .35, -width * 1.9, -len);
  ctx.lineTo(width * 1.9, -len);
  ctx.quadraticCurveTo(width * 1.4, -len * .35, width * .6, 0);
  ctx.closePath();
  ctx.fill();

  // 螺旋等离子光带
  const bands = isCenter ? 5 : 3;
  for (let b = 0; b < bands; b++) {
    const off = (b - (bands - 1) / 2) * width * .36;
    ctx.beginPath();
    for (let s = 0; s <= 10; s++) {
      const f = s / 10;
      const py = -f * len;
      const px = off * (.4 + .8 * f) + Math.sin(f * 10 - t * 38 + b * 1.5) * (isCenter ? 14 : 6) * power;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = b === Math.floor(bands / 2) ? '#ffffff' : b % 2 ? '#ffeaa0' : sub;
    ctx.lineWidth = (b === Math.floor(bands / 2) ? width * .48 : width * .22) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * .94;
    ctx.stroke();
  }

  // 炽白剑芯
  ctx.globalAlpha = power * .98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-width * .22, 0);
  ctx.lineTo(-width * .56, -len);
  ctx.lineTo(width * .56, -len);
  ctx.lineTo(width * .22, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// Canvas 2D：12 芒虹彩变形耀斑与彩虹衍射光环
function drawPrismaticStarburst(ctx, cx, cy, q, size, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .08, q) * (1 - q) ** 1.3;
  ctx.save();
  ctx.translate(cx, cy);
  const w = size * (1.8 + q * 2.2), h = 11 - q * 7.5;
  ctx.globalAlpha = a * .92;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(.28, '#ff9ec8');
  g.addColorStop(.42, main);
  g.addColorStop(.5, '#ffffff');
  g.addColorStop(.58, '#ffe9a0');
  g.addColorStop(.72, '#82f0ff');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h / 2, w * 2, h);

  // 虹彩衍射外圈
  const rr = 65 + q * 210;
  for (const [col, mult] of [['#ff9ec8', 1.0], ['#ffe896', .92], ['#5eeaff', .84]]) {
    ctx.globalAlpha = a * .38;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.2 * (1 - q * .5);
    ctx.beginPath(); ctx.arc(0, 0, rr * mult, 0, tau); ctx.stroke();
  }

  // 12 芒尖锐星刺
  ctx.rotate(q * .32);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    const len = (i % 2 ? size * .62 : size * 1.24) * (.55 + q * .78);
    const base = (i % 2 ? 3.2 : 6.2) * (1 - q * .55);
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 ? '#ffe9a8' : sub;
    ctx.globalAlpha = a * (i % 2 ? .72 : .96);
    ctx.beginPath();
    ctx.moveTo(0, -len); ctx.lineTo(base, 0); ctx.lineTo(0, len); ctx.lineTo(-base, 0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawSummerMirror(fx) {
  const { scene, svg, group, path, add, ring, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;
  const grad = (id, stops, x2 = 0, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  };
  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-sm-sky`, cx: .5, cy: .42, r: .76 });
  [[0, '#0a2b44', .10], [.54, '#081d34', .42], [1, '#040e1e', .78]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const fillMain = grad('sm-m', [[0, '#ffffff'], [.38, '#a0eeff'], [1, '#1e90b8']]);
  const fillEdge = grad('sm-e', [[0, '#fffdf5'], [.45, '#ffe8aa'], [1, '#58bcd8']]);
  const hiltGold = grad('sm-g', [[0, '#fff5cc'], [.52, '#d8b262'], [1, '#6f5424']]);

  const reflClip = add(defs, 'clipPath', { id: `${prefix}-lake-clip` });
  add(reflClip, 'ellipse', { cx: 0, cy: waterCenterY, rx: 560, ry: 120 });

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-sm-sky)`, opacity: 0 });
  const wingsWrap = group(root);
  const backRing = group(root);
  const lakeGroup = group(root);
  const reflLayer = group(root);
  reflLayer.setAttribute('clip-path', `url(#${prefix}-lake-clip)`);
  const bladeLayer = group(root);
  const foreGlint = group(root);

  const imgW = 1200, imgH = imgW * 756 / 1344;
  const imgY = waterCenterY - imgH * .656;
  const lakeImg = add(lakeGroup, 'image', { x: -imgW / 2, y: imgY, width: imgW, height: imgH, href: texture });
  lakeImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  makeFairyWings(fx, wingsWrap, main, sub, hiltGold);

  // 华丽黄金妖精星盘（替代原版两根细圆环）
  ring(backRing, 215, hiltGold, 1.8, '30 8 4 8');
  ring(backRing, 265, main, 1.3, '6 10');
  ring(backRing, 318, sub, 1.6, '52 12 8 12');
  for (let i = 0; i < 12; i++) {
    const g = group(backRing, `rotate(${i * 30})`);
    path(g, 'M0 -215 Q16 -262 0 -318 Q-16 -262 0 -215Z',
      { fill: i % 2 ? main : hiltGold, 'fill-opacity': .09, stroke: i % 2 ? sub : hiltGold, 'stroke-width': 1.1 });
  }

  const slots = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(k => {
    const absK = Math.abs(k);
    const delay = absK * .028;
    const baseX = k * 44;
    const targetX = k * 88;
    const targetAngle = k * 12;
    const scale = 1.04 - absK * .078;
    const blade = makeCrystalBlade(fx, bladeLayer, fillMain, fillEdge, hiltGold, false);
    const refl = makeCrystalBlade(fx, reflLayer, fillMain, fillEdge, hiltGold, true);
    return { k, absK, delay, baseX, targetX, targetAngle, scale, blade, refl, fire: volleyStart + absK * .018 };
  });

  // SVG 齐射光束芯（仅用于无 Canvas 缩略图清晰展示）
  const svgVolley = group(foreGlint);
  for (const s of slots) {
    path(svgVolley, `M-4 0 L-${s.k === 0 ? 32 : 14} -520 L${s.k === 0 ? 32 : 14} -520 L4 0Z`, {
      transform: `translate(${s.targetX} ${waterCenterY - 12 * s.scale}) rotate(${s.targetAngle})`,
      fill: s.k === 0 ? '#ffffff' : sub, opacity: s.k === 0 ? .88 : .52
    });
  }

  const crownFlare = group(foreGlint);
  glint(crownFlare, 0, 0, 74, '#fffdf0');
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fffdf2', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    const lakeIn = pulse(t, 0, .18, .86, .99);
    const fan = ramp(.35, .55, t);
    const gather = pulse(t, .38, .52, volleyStart, volleyStart + .04);
    const volley = pulse(t, volleyStart, volleyStart + .04, volleyEnd - .05, .94);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    light(back, 0, -56, 460, 270, lakeIn * .36 + gather * .32 + volley * .52, true);
    light(back, 0, waterCenterY, 540, 84, lakeIn * .38, false);

    // 湖面动态金色焦散闪波
    for (let c = 0; c < 6; c++) {
      const rx = 140 + c * 74 + Math.sin(t * 7 + c) * 16;
      arc(front, Math.sin(t * 3 + c * 1.4) * 32, waterCenterY + (c % 2 ? 12 : -8),
        rx, rx * .14, Math.PI * .1, Math.PI * .9, c % 2 ? '#ffe9a8' : sub, 1.3, lakeIn * .28);
    }

    // 聚光虹彩旋涡 + 9 条剑尖汇流光丝
    if (gather > 0) {
      front.save();
      front.translate(0, -76);
      for (let rIdx = 0; rIdx < 4; rIdx++) {
        const pull = ramp(.38, volleyStart, t);
        const rad = (1 - pull * .66) * (130 + rIdx * 78);
        front.strokeStyle = rIdx === 1 ? '#ffffff' : rIdx === 2 ? '#ff9ec8' : rIdx === 0 ? '#ffe9a8' : main;
        front.lineWidth = 2.8 - rIdx * .45;
        front.globalAlpha = gather * (.52 + .28 * pull);
        const a0 = t * (4.2 + rIdx * 1.5) + rIdx * 1.8;
        front.beginPath(); front.ellipse(0, 0, rad, rad * .42, 0, a0, a0 + 2.0); front.stroke();
      }
      front.restore();
      for (const s of slots) {
        const sxTip = lerp(s.baseX, s.targetX, fan) + Math.sin(s.targetAngle * fan * Math.PI / 180) * 170 * s.scale;
        const syTip = waterCenterY - Math.cos(s.targetAngle * fan * Math.PI / 180) * 170 * s.scale;
        front.save();
        front.globalAlpha = gather * .56;
        front.strokeStyle = s.k === 0 ? '#ffffff' : sub;
        front.lineWidth = s.k === 0 ? 2.6 : 1.5;
        front.beginPath(); front.moveTo(sxTip, syTip); front.lineTo(0, -76); front.stroke();
        front.restore();
      }
    }

    // 9 剑破水莲花涟漪 + Canvas 2D 九炮虹光等离子齐射！
    for (const s of slots) {
      const emerge = .15 + s.delay;
      const eq = (t - emerge) / .24;
      if (eq > 0 && eq < 1) {
        const rx = 20 + 130 * Math.sqrt(eq);
        arc(front, s.baseX, waterCenterY, rx, rx * .24, 0, tau, eq < .4 ? '#ffe9a8' : sub, 2.4 - 1.6 * eq, (1 - eq) ** 1.3 * .86);
        light(front, s.baseX, waterCenterY - 24 * eq, 26, 95 * (1 - eq * .5), (1 - eq) * .68, true);
      }

      const lPow = pulse(t, s.fire - .01, s.fire + .035, volleyEnd - .05, volleyEnd + .06);
      const lSurge = ramp(s.fire - .01, s.fire + .07, t);
      if (lPow > 0) {
        const sx0 = lerp(s.baseX, s.targetX, fan);
        const sy0 = waterCenterY - 12 * s.scale;
        const isCenter = s.k === 0;
        const lLen = (isCenter ? 680 : 620) * lSurge;
        const lW = isCenter ? 64 : 26 - s.absK * 2.2;
        drawPrismaticLance(front, sx0, sy0, s.targetAngle, lLen, lW, t, lPow, main, sub, isCenter);
        // 喷口冲击环
        const cq = ((t - s.fire) % .18) / .18;
        if (t >= s.fire && cq > 0 && cq < 1) {
          front.save();
          front.translate(sx0, sy0);
          front.rotate(s.targetAngle * Math.PI / 180);
          const rr = (isCenter ? 52 : 24) + cq * (isCenter ? 130 : 62);
          front.globalAlpha = (1 - cq) * lPow * .88;
          front.strokeStyle = isCenter ? '#ffffff' : '#ffe9a8';
          front.lineWidth = (isCenter ? 3.8 : 2.2) * (1 - cq * .6);
          front.beginPath(); front.ellipse(0, -cq * 220, rr, rr * .22, 0, 0, tau); front.stroke();
          front.restore();
        }
      }
    }

    // 齐射高潮：12 芒虹彩变形耀斑 + 6 重湖波
    if (volley > 0) {
      const vq = clamp((t - volleyStart) / .28);
      drawPrismaticStarburst(front, 0, -76, vq, 240, main, sub);
      for (let j = 0; j < 6; j++) {
        const q = (t - volleyStart - j * .034) / .26;
        if (q <= 0 || q >= 1) continue;
        const rx = 64 + 540 * Math.sqrt(q);
        arc(front, 0, waterCenterY, rx, rx * .19, 0, tau, j % 3 === 0 ? '#ff9ec8' : j % 2 ? '#ffe9a8' : sub, 3.6 - 2.6 * q, (1 - q) ** 1.18 * .9);
      }
    }

    // 粒子池：浮升妖精散景 / 聚光飞弧 / 棱镜菱屑爆炸
    for (const { i, u, v, w, z } of pool) {
      if (i % 4 === 0) {
        if (lakeIn <= 0) continue;
        const side = w > .5 ? 1 : -1;
        spark(side * (90 + u * 440), waterCenterY + (v - .5) * 70 - t * 48 * z,
          0, -10 * z, 1.0 + v * 1.8, lakeIn * (.28 + .46 * Math.sin(t * 14 + u * 9) ** 2), z > .38);
      } else if (i % 4 === 1) {
        if (gather <= 0) continue;
        const q = (t * (1.8 + u * 1.1) + v) % 1;
        const rad = (1 - q ** .74) * (170 + 380 * w);
        const ang = -Math.PI * (.05 + .90 * z);
        spark(Math.cos(ang) * rad, -76 + Math.sin(ang) * rad * .72,
          Math.cos(ang) * 26, Math.sin(ang) * 18, 1.2 + z * 2.0, Math.sin(q * Math.PI) * gather * .92, w > .38);
      } else if (volley > 0) {
        const q = (t - volleyStart - u * .08) / (.22 + v * .22);
        if (q <= 0 || q >= 1) continue;
        const ang = -Math.PI * (.04 + .92 * w);
        const dist = (1 - (1 - q) ** 2.1) * (120 + 480 * z);
        const px = Math.cos(ang) * dist, py = -52 + Math.sin(ang) * dist * .78;
        const streak = (1 - q) ** 1.4 * (28 + 56 * v);
        spark(px, py, -Math.cos(ang) * streak, -Math.sin(ang) * streak,
          1.35 + v * 2.2, ramp(0, .07, q) * (1 - q) * volley, z > .28);
        if (i % 8 === 3) {
          front.save();
          front.translate(px, py);
          front.rotate(ang + q * 4);
          front.globalAlpha = ramp(0, .06, q) * (1 - q) * volley * .92;
          front.fillStyle = z > .66 ? '#ff9ec8' : z > .33 ? '#ffeaa0' : '#ffffff';
          const sz = (4.2 + v * 5.6) * (1 - q * .5);
          front.beginPath();
          front.moveTo(0, -sz); front.lineTo(sz * .44, 0); front.lineTo(0, sz); front.lineTo(-sz * .44, 0);
          front.closePath(); front.fill();
          front.restore();
        }
      }
    }

    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);

    const expand = ramp(0, .18, t);
    const fan = ramp(.35, .55, t);
    const fadeOut = 1 - ramp(.86, .99, t);
    const lakeIn = pulse(t, 0, .18, .86, .99);
    const volley = pulse(t, volleyStart, volleyStart + .04, volleyEnd - .05, .94);

    skyVeil.setAttribute('opacity', pulse(t, .01, .16, .86, .99).toFixed(3));
    put(lakeGroup, `scale(${.44 + .56 * expand} ${.76 + .24 * expand})`, lakeIn);
    put(wingsWrap, `translate(0 -46) scale(${.52 + .58 * ramp(.06, .34, t) + .12 * fan})`,
      pulse(t, .06, .24, .80, .96) * .92);
    put(backRing, `translate(0 -48) scale(${.65 + .40 * fan}) rotate(${t * 14})`,
      pulse(t, .14, .34, .78, .94) * .78);

    for (const s of slots) {
      const emerge = ramp(.15 + s.delay, .35 + s.delay, t);
      const bladeVis = pulse(t, .15 + s.delay, .25 + s.delay, .80, .96);
      const x = lerp(s.baseX, s.targetX, fan);
      const ang = s.targetAngle * fan;
      const yLift = lerp(waterCenterY + 148, waterCenterY + 4, emerge);
      const sc = s.scale * (.66 + .34 * emerge);
      put(s.blade, `translate(${x} ${yLift}) rotate(${ang}) scale(${sc})`, bladeVis);
      put(s.refl, `translate(${x} ${waterCenterY * 2 - yLift + 16}) rotate(${-ang}) scale(${sc} ${-sc * .66})`, bladeVis * .56 * fadeOut);
    }

    put(svgVolley, '', volley * .42);
    const fl = pulse(t, volleyStart - .005, volleyStart + .03, volleyEnd - .06, .90) * .85;
    put(crownFlare, `translate(0 -76) scale(${.38 + .85 * ramp(volleyStart, volleyStart + .10, t)}) rotate(${t * 20})`, fl);

    // 短促阳光白闪（0.665 前干净收束，保住 0.69「九炮齐射」高对比虹光）
    whiteout.setAttribute('opacity', (pulse(t, volleyStart + .02, volleyStart + .032, volleyStart + .040, volleyStart + .055) * .68).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
