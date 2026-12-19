import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 152 · 摩根〔异闻带女王〕 · 已然无法到达的理想乡（Roadless Camelot）。
// 8.6s 完整 FGO 节奏：
// 翡翠青极光与王座环廊 → 天顶黑洞漩涡开启 → 8 柄雕花圣枪贴图（152-rhongomyniad.png）对称斜刺成「跑道」→
// 正中巨型苍穹黑洞蓄能 → 正中垂直狂暴圣枪巨炮贯落（Canvas 2D 湍流/暗影撕裂带/碎石/爆环）→ 白闪收尾。
const camelotTex = new URL('../media/152-camelot.png', import.meta.url).href;
const mirrorTex = new URL('../media/152-mirror.png', import.meta.url).href;
const lanceTex = new URL('../media/152-rhongomyniad.png', import.meta.url).href;
const defaults = { id: 'morgan_mirror_crown', mainColor: '#14E8D4', subColor: '#C8FFF8', durationMs: 8600 };

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 正中垂直天顶黑洞源点与中心落点（终击放正）
const portalPos = { x: 0, y: -252 };
const impactPos = { x: 0, y: 122 };
const beamDx = impactPos.x - portalPos.x;
const beamDy = impactPos.y - portalPos.y;
const beamAngle = Math.atan2(beamDy, beamDx); // Math.PI / 2 (正垂直向下)
const beamLen = Math.hypot(beamDx, beamDy);

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawRoadlessCamelot);
}

// 使用真实透明 PNG 贴图（756×1344，枪尖在画高 97.2% 处，水平居中 49.85%）
function makePillar(fx, parent, opts) {
  const { group, add } = fx;
  const g = group(parent);
  const h = 365;
  const w = h * 756 / 1344;
  const img = add(g, 'image', {
    x: -w * 0.4985, y: -h * 0.972, width: w, height: h, href: lanceTex
  });
  img.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  return g;
}

// Canvas 2D 天顶暗色黑洞漩涡环（深黑中心 + 翡翠青旋转涡缘）
function drawVortexPortal(ctx, cx, cy, rx, ry, rot, q, alpha, main, sub) {
  if (alpha <= .01 || rx <= 2) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const darkGrad = ctx.createRadialGradient(0, 0, rx * .1, 0, 0, rx * 1.15);
  darkGrad.addColorStop(0, `rgba(2, 10, 14, ${Math.min(.92, alpha * .95)})`);
  darkGrad.addColorStop(.62, `rgba(4, 24, 28, ${alpha * .78})`);
  darkGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = darkGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.15, ry * 1.15, 0, 0, tau);
  ctx.fill();
  ctx.restore();

  for (let i = 0; i < 4; i++) {
    const a0 = q * (3.2 + i * .9) + i * (tau / 4);
    ctx.globalAlpha = alpha * (.45 + .18 * (i % 2));
    ctx.strokeStyle = i % 2 ? sub : main;
    ctx.lineWidth = (4.5 - i * .8);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * (.88 + i * .09), ry * (.88 + i * .09), 0, a0, a0 + 1.9);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha * .85;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * .92, ry * .92, 0, 0, tau);
  ctx.stroke();
  ctx.restore();
}

// Canvas 2D 正中垂直狂暴圣枪巨炮湍流（旋转翡翠青浆流 + 深黑阴影撕裂带 + 炽白光芯）
function drawPlasmaTorrent(ctx, t, power, main, sub) {
  if (power <= .01) return;
  ctx.save();
  ctx.translate(portalPos.x, portalPos.y);
  ctx.rotate(beamAngle);

  const curLen = beamLen * 1.08;
  const maxW = 74 * power + 24 * Math.sin(t * 58) * power;

  const outerG = ctx.createLinearGradient(0, -maxW * 1.8, 0, maxW * 1.8);
  outerG.addColorStop(0, 'rgba(20,232,212,0)');
  outerG.addColorStop(.32, main);
  outerG.addColorStop(.5, sub);
  outerG.addColorStop(.68, main);
  outerG.addColorStop(1, 'rgba(20,232,212,0)');
  ctx.globalAlpha = power * .6;
  ctx.fillStyle = outerG;
  ctx.fillRect(0, -maxW * 1.8, curLen, maxW * 3.6);

  for (let b = 0; b < 7; b++) {
    const phase = t * 42 + b * 1.7;
    const spread = (b - 3) * (maxW * .34);
    ctx.beginPath();
    ctx.moveTo(0, spread * .35);
    const segs = 14;
    for (let s = 1; s <= segs; s++) {
      const f = s / segs;
      const wFactor = .45 + f * 1.05;
      const wave = Math.sin(f * 10 - phase) * (10 + f * 20) * power;
      ctx.lineTo(curLen * f, spread * wFactor + wave);
    }
    ctx.strokeStyle = b % 3 === 0 ? '#ffffff' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 3 ? 20 : 6 + (b % 2) * 5) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 3 ? .94 : .7);
    ctx.stroke();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (let d = 0; d < 4; d++) {
    const phase = t * 36 + d * 2.4;
    const sign = d % 2 ? 1 : -1;
    ctx.beginPath();
    for (let s = 0; s <= 12; s++) {
      const f = s / 12;
      const x = curLen * f;
      const y = sign * (maxW * (.55 + f * .7) + Math.cos(f * 9 - phase) * 18);
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(3, 16, 20, ${power * .76})`;
    ctx.lineWidth = (4.5 + d * 1.4) * power;
    ctx.stroke();
  }
  ctx.restore();

  ctx.globalAlpha = power * .96;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -11 * power);
  ctx.lineTo(curLen, -24 * power);
  ctx.lineTo(curLen, 24 * power);
  ctx.lineTo(0, 11 * power);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// Canvas 2D 分叉青白裂地电弧
function drawLightning(ctx, cx, cy, q, count, maxLen, main, sub, seedOffset = 0) {
  if (q <= 0 || q >= 1) return;
  const alpha = ramp(0, .06, q) * (1 - q) ** 1.25;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const f = i / Math.max(1, count - 1) - .5;
    const baseAng = -Math.PI / 2 + f * 2.55 + Math.sin(i * 6.7 + seedOffset) * .12;
    const len = maxLen * (.58 + .42 * Math.abs(Math.sin(i * 4.3 + seedOffset))) * (1 - (1 - q) ** 2.4);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 1; s <= 5; s++) {
      const jit = Math.sin(s * 12.1 + i * 5.7 + seedOffset + Math.floor(q * 14) * 2.1) * (14 + s * 6);
      const dist = (len / 5) * s;
      ctx.lineTo(cx + Math.cos(baseAng) * dist + Math.cos(baseAng + Math.PI / 2) * jit,
                 cy + Math.sin(baseAng) * dist + Math.sin(baseAng + Math.PI / 2) * jit * .62);
    }
    ctx.globalAlpha = alpha * .6;
    ctx.strokeStyle = main;
    ctx.lineWidth = 4.4 * (1 - q * .55);
    ctx.stroke();
    ctx.globalAlpha = alpha * .96;
    ctx.strokeStyle = i % 2 ? '#ffffff' : sub;
    ctx.lineWidth = 1.6 * (1 - q * .55);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoadlessCamelot(fx) {
  const { scene, group, add, ring, glint, main, sub, opts } = fx;
  const seamPx = 667, srcW = 864, srcH = 1152;
  const frameH = 440, scalePx = frameH / srcH;
  const frameW = srcW * scalePx, seamOffset = -seamPx * scalePx;

  const castleWrap = group(scene);
  const throneRing = group(scene);
  const mirrorWrap = group(scene);
  const runwayLayer = group(scene);
  const fore = group(scene);

  const cW = 900, cH = cW * 756 / 1344;
  const castleImg = add(castleWrap, 'image', { x: -cW / 2, y: 128 - cH * .76, width: cW, height: cH, href: camelotTex });
  castleImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  const ringPlane = group(throneRing, 'scale(1 .34)');
  ring(ringPlane, 290, '#c8d6d8', 2.4, '16 10');
  ring(ringPlane, 326, main, 1.3, '60 12');
  for (let i = 0; i < 12; i++) {
    const g = group(ringPlane, `rotate(${i * 30})`);
    add(g, 'line', { x1: 0, y1: -285, x2: 0, y2: -328, stroke: '#9cdcd8', 'stroke-width': 2.2, opacity: .65 });
  }

  const leftImg = add(mirrorWrap, 'image', { x: seamOffset, y: -frameH / 2, width: frameW, height: frameH, href: mirrorTex });
  const rightImg = add(mirrorWrap, 'image', { x: seamOffset, y: -frameH / 2, width: frameW, height: frameH, href: mirrorTex, transform: 'scale(-1 1)' });
  leftImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  rightImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  // 8 柄左右对称透视「跑道」圣枪贴图（对称夹紧正中落点 x = 0）
  const pillars = [
    { x: -148, y: 40,  scale: .58, tilt:  4, drop: .26 },
    { x:  148, y: 40,  scale: .58, tilt: -4, drop: .29 },
    { x: -235, y: 72,  scale: .76, tilt:  7, drop: .33 },
    { x:  235, y: 72,  scale: .76, tilt: -7, drop: .36 },
    { x: -332, y: 110, scale: .95, tilt: 10, drop: .40 },
    { x:  332, y: 110, scale: .95, tilt: -10, drop: .43 },
    { x: -445, y: 148, scale: 1.12, tilt: 13, drop: .47 },
    { x:  445, y: 148, scale: 1.12, tilt: -13, drop: .50 }
  ].map(p => ({ ...p, node: makePillar(fx, runwayLayer, opts) }));

  const impactFlare = group(fore);
  glint(impactFlare, 0, 0, 152, '#ffffff');
  ring(impactFlare, 60, main, 1.9);

  const fireStart = .645;
  const fireEnd = .835;
  const whiteout = add(scene, 'rect', { x: -640, y: -380, width: 1280, height: 760, fill: '#f2ffff', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const aurora = pulse(t, 0, .20, .86, 1);
    const smallPortals = pulse(t, .18, .26, .58, .66);
    const charge = pulse(t, .52, .60, .63, .67);
    const firePower = pulse(t, fireStart, fireStart + .035, fireEnd - .04, fireEnd + .06);
    const climax = pulse(t, fireStart + .01, fireStart + .04, fireEnd - .02, .94);

    light(back, -190, -140, 440, 210, aurora * .34, false);
    light(back, 190, -140, 440, 210, aurora * .34, false);
    light(back, 0, 118, 520, 74, aurora * .24 + firePower * .38, false);

    // 对称前置小型黑洞漩涡
    if (smallPortals > 0) {
      drawVortexPortal(back, -175, -212, 58, 22, -.16, t, smallPortals * .9, main, sub);
      drawVortexPortal(back,  175, -212, 58, 22,  .16, t, smallPortals * .9, main, sub);
    }

    // 8 柄贴图圣枪砸地逐次冲击波与引导线
    for (const p of pillars) {
      const hitQ = (t - (p.drop + .048)) / .20;
      if (hitQ > 0 && hitQ < 1) {
        const rx = (28 + 155 * Math.sqrt(hitQ)) * p.scale;
        arc(front, p.x, p.y, rx, rx * .24, 0, tau, hitQ < .35 ? '#ffffff' : main,
          3.0 * (1 - hitQ * .65), (1 - hitQ) ** 1.3 * .86);
        light(front, p.x, p.y, 75 * p.scale * (1 - hitQ * .4), 22 * p.scale, (1 - hitQ) * .85, true);
        if (hitQ < .6) drawLightning(front, p.x, p.y, hitQ / .6, 3, 95 * p.scale, main, sub, p.x);
      }
      const guide = pulse(t, p.drop + .06, p.drop + .12, fireEnd, fireEnd + .06);
      if (guide > 0) {
        front.save();
        front.globalAlpha = guide * .28;
        front.strokeStyle = main;
        front.lineWidth = 1.6;
        front.beginPath();
        front.moveTo(p.x, p.y);
        front.lineTo(impactPos.x, impactPos.y);
        front.stroke();
        front.restore();
      }
    }

    // 正中天顶巨型黑洞漩涡（水平端正）
    const bigPortalA = pulse(t, .52, .60, fireEnd - .01, .92);
    if (bigPortalA > 0) {
      const pScale = .55 + .45 * ramp(.52, .63, t) + .18 * firePower;
      drawVortexPortal(front, portalPos.x, portalPos.y, 180 * pScale, 68 * pScale, 0, t, bigPortalA, main, sub);
    }

    // 正中垂直狂暴圣枪巨炮湍流
    drawPlasmaTorrent(front, t, firePower, main, sub);

    // 落点巨型爆炸
    if (climax > 0) {
      const fq = Math.min(1, Math.max(0, (t - fireStart) / .24));
      light(front, impactPos.x, impactPos.y, 460, 28, climax * .95, true);
      light(back, impactPos.x, impactPos.y - 42, 380, 190, climax * .74, false);

      drawLightning(front, impactPos.x, impactPos.y, (t - fireStart) / .20, 8, 295, main, sub, 5.1);
      drawLightning(front, impactPos.x, impactPos.y, ((t - fireStart - .05) % .14) / .14, 5, 215, sub, main, 11.4);

      for (let j = 0; j < 4; j++) {
        const rq = ((t - fireStart - j * .045) % .26) / .26;
        if (t < fireStart + j * .045 || rq <= 0 || rq >= 1) continue;
        const rad = 54 + 440 * Math.sqrt(rq);
        arc(front, impactPos.x, impactPos.y, rad, rad * .19, 0, tau, j % 2 ? '#ffffff' : main,
          3.8 - 2.6 * rq, (1 - rq) ** 1.2 * climax);
      }

      for (const side of [-1, 1]) {
        const mq = Math.min(1, fq * 1.15);
        light(back, impactPos.x + side * (80 + mq * 410), impactPos.y - 16 - mq * 24,
          160 + mq * 130, 38 + mq * 32, (1 - mq * .7) * climax * .58, false);
      }
    }

    // 暗青色碎石飞溅
    if (climax > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 24; k++) {
        const f = (k / 24) * tau;
        const spd = 165 + (k % 5) * 72;
        const q = (t - fireStart - (k % 4) * .025) / (.22 + (k % 3) * .06);
        if (q <= 0 || q >= 1) continue;
        const sx = impactPos.x + Math.cos(f) * spd * 1.25 * q;
        const sy = impactPos.y - 18 - Math.abs(Math.sin(f)) * spd * .92 * q + .5 * 420 * q * q;
        const sz = (5.5 + (k % 4) * 3.2) * (1 - q * .5);
        front.save();
        front.translate(sx, sy);
        front.rotate(f + q * (k % 2 ? 4.8 : -4.2));
        front.globalAlpha = ramp(0, .06, q) * (1 - q) * .88;
        front.fillStyle = k % 3 === 0 ? '#061a1e' : '#0c3e44';
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .62, -sz * .15); front.lineTo(sz * .25, sz * .8); front.lineTo(-sz * .52, sz * .25);
        front.closePath();
        front.fill();
        front.restore();
      }
      front.restore();
    }

    // 粒子池：极光漂尘 / 巨炮黑洞倒卷蓄能 / 爆炸高速拉伸火花
    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 4 === 0) {
        if (aurora <= 0) continue;
        const px = ((w + t * (.20 + u * .18)) % 1 - .5) * 1260;
        const py = ((v + t * (.18 + z * .22)) % 1 - .5) * 690;
        spark(px, py, -10 * z, -5 * z, .8 + z * 1.1, aurora * (.18 + .26 * u), z > .62);
      } else if (i % 4 === 1) {
        if (charge <= 0) continue;
        const pull = ramp(.52, .645, t);
        const rad = (1 - pull * .82) * (150 + 340 * u);
        const ang = v * tau + t * 2.2;
        spark(portalPos.x + Math.cos(ang) * rad, portalPos.y + Math.sin(ang) * rad * .55,
          Math.cos(ang) * 28, Math.sin(ang) * 16, 1.15 + z * 1.65, charge * (.45 + .45 * w), z > .45);
      } else if (climax > 0) {
        const q = (t - fireStart - u * .12) / (.16 + v * .18);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.2) * (110 + 480 * z);
        const vx = c * 1.2, vy = -Math.abs(s) * (.68 + .72 * w) - .18;
        const streak = (1 - q) ** 1.4 * (28 + 60 * v);
        spark(impactPos.x + vx * d, impactPos.y + vy * d + q * q * 160, -vx * streak, -vy * streak,
          1.3 + v * 2.2, ramp(0, .06, q) * (1 - q) * climax, w > .4);
      }
    }
  });

  return t => {
    const enter = ramp(0, .20, t);
    const fadeOut = 1 - ramp(.88, .99, t);

    put(castleWrap, `scale(${.95 + .05 * ramp(0, .75, t)})`, pulse(t, .02, .18, .66, .84) * .56);
    put(throneRing, `translate(0 68) scale(${.85 + .15 * enter})`, pulse(t, .04, .22, .68, .86) * .72);
    put(mirrorWrap, `translate(0 -28) scale(${.82 + .18 * enter})`, pulse(t, .06, .22, .56, .74) * .28);

    // 8 柄贴图圣枪错拍自天顶斜刺入地，对称夹道
    for (const p of pillars) {
      const drop = ramp(p.drop, p.drop + .05, t);
      const vis = ramp(p.drop - .015, p.drop + .01, t) * fadeOut;
      const yNow = lerp(-430, p.y, drop);
      const xNow = p.x + Math.sin(p.tilt * Math.PI / 180) * (p.y - yNow) * .24;
      put(p.node, `translate(${xNow} ${yNow}) rotate(${p.tilt}) scale(${p.scale})`, vis);
    }

    const fl = pulse(t, fireStart, fireStart + .04, fireEnd - .03, .90);
    put(impactFlare, `translate(${impactPos.x} ${impactPos.y}) scale(${.35 + 1.35 * ramp(fireStart, fireStart + .12, t)}) rotate(${t * 18})`, fl);

    const flash = pulse(t, fireEnd - .035, fireEnd, fireEnd + .02, .94);
    whiteout.setAttribute('opacity', (flash * .86).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
