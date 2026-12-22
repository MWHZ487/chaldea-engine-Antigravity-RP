import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 044 · 莎士比亚 · 开演之时已至（First Folio）
// 5.4s 五拍编排：纸张剪影在三个景深轮换
// 1. 0.00–0.18 剧场帷幕低垂：暖褐金聚光灯自正上方倾泻，左右绒幕轮廓框住古典舞台，第一对开本剪影浮现
// 2. 0.18–0.42 纸张剪影在三个景深轮换：远景柔淡剧稿页 → 中景锐利烫金手稿页 → 近景硕大掠镜书页在三维正弦轨上前后穿插轮换
// 3. 0.42–0.49 报幕瞬停：书页短暂收成放射状半圆剧场扇面，中央鹅毛笔与星徽耀斑闪烁
// 4. 0.49–0.78 高潮揭幕：金色舞台礼赞光爆绽开，三层景深书页高速翻涌四散，鎏金墨丝与星尘漫天飞舞
// 5. 0.78–1.00 谢幕落页：帷幕微合，最后一张孤页在聚光灯柱中螺旋缓落
const defaults = {
  id: 'shakespeare_first_folio',
  mainColor: '#E4B25C',
  subColor: '#FFF4D6',
  durationMs: 5400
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
  return playTemplate(container, opts, defaults, drawShakespeare);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.49 && t < 0.68) {
    amp = 7.5 * (1 - (t - 0.49) / 0.19) ** 1.35;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 210) * 0.6 + Math.cos(t * 330) * 0.4) * amp,
    sy: (Math.cos(t * 192 + 0.5) * 0.6 + Math.sin(t * 290) * 0.4) * amp
  };
}

// Canvas 2D：绘制纸张剪影（支持三层景深色调、翻折透视、手写行线、烫金页边）
function drawPaperSilhouette(ctx, x, y, w, h, rot, tilt, depthLayer, alpha, main, sub) {
  if (alpha <= 0.015) return;
  const scaleX = Math.max(0.22, Math.abs(Math.cos(tilt)));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scaleX, 1);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;

  // 三个景深呈现不同纸色明暗与线条锐度
  if (depthLayer === 0) {
    // 远景：柔暖暗羊皮纸剪影
    ctx.fillStyle = '#6E5128';
    ctx.strokeStyle = main;
    ctx.lineWidth = 0.9;
  } else if (depthLayer === 1) {
    // 中景：明晰象牙暖金手稿
    ctx.fillStyle = '#EBD7AD';
    ctx.strokeStyle = main;
    ctx.lineWidth = 1.6;
  } else {
    // 近景：高对比浅白炽金大页
    ctx.fillStyle = '#FFF9E8';
    ctx.strokeStyle = sub;
    ctx.lineWidth = 2.4;
  }

  // 略带卷曲感的纸页路径
  const curl = Math.sin(tilt) * w * 0.14;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.quadraticCurveTo(0, -h / 2 + curl * 0.5, w / 2, -h / 2 - curl * 0.4);
  ctx.lineTo(w / 2 + curl * 0.3, h / 2);
  ctx.quadraticCurveTo(0, h / 2 - curl * 0.5, -w / 2, h / 2 + curl * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 剧本文案微线（中景与近景显示）
  if (depthLayer >= 1) {
    ctx.strokeStyle = depthLayer === 2 ? '#8A6326' : '#5E421B';
    ctx.lineWidth = depthLayer === 2 ? 1.3 : 0.9;
    ctx.globalAlpha = alpha * (depthLayer === 2 ? 0.72 : 0.58);
    const lines = depthLayer === 2 ? 6 : 4;
    for (let i = 0; i < lines; i++) {
      const ly = lerp(-h * 0.32, h * 0.32, i / (lines - 1));
      const lw = i === 0 ? w * 0.46 : w * (0.62 - (i % 3) * 0.08);
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, ly);
      ctx.lineTo(-w * 0.34 + lw, ly);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShakespeare(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 古典剧场暖褐金背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '44%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3E2A12', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#1C1208', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#080502', 'stop-opacity': 0.98 });

  // 顶部剧场聚光灯柱渐变
  const spotGrad = add(defs, 'linearGradient', { id: `${prefix}-spot`, x1: '50%', y1: '0%', x2: '50%', y2: '100%' });
  add(spotGrad, 'stop', { offset: '0%', 'stop-color': '#FFF7DE', 'stop-opacity': 0.62 });
  add(spotGrad, 'stop', { offset: '60%', 'stop-color': main, 'stop-opacity': 0.24 });
  add(spotGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  // 绒幕轮廓暗绯褐渐变
  const curtainGrad = add(defs, 'linearGradient', { id: `${prefix}-curtain`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(curtainGrad, 'stop', { offset: '0%', 'stop-color': '#1E080A' });
  add(curtainGrad, 'stop', { offset: '70%', 'stop-color': '#381014' });
  add(curtainGrad, 'stop', { offset: '100%', 'stop-color': '#160507' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 舞台顶部聚光灯锥
  const spotlight = path(root, 'M-95 -400 L95 -400 L440 380 L-440 380Z', { fill: `url(#${prefix}-spot)`, opacity: 0 });
  const stageRing = add(root, 'ellipse', { cx: 0, cy: 205, rx: 320, ry: 52, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '16 10', opacity: 0 });

  // 中央《第一对开本 First Folio》与古典鹅毛笔剪影
  const folioGroup = group(root);
  // 展开的书脊与双翼硬封
  path(folioGroup, 'M0 24 L-115 48 L-108 -54 L0 -32 L108 -54 L115 48Z', { fill: '#2B1B0E', stroke: main, 'stroke-width': 2.6 });
  path(folioGroup, 'M0 18 L-96 36 L-90 -44 L0 -26 L90 -44 L96 36Z', { fill: '#FFF4D6', stroke: '#B58233', 'stroke-width': 1.4 });
  path(folioGroup, 'M0 -26 L0 18', { stroke: '#7A5321', 'stroke-width': 2.0 });
  // 鹅毛笔斜贯
  path(folioGroup, 'M-62 -112 C-24 -102 18 -62 32 4 C20 -8 -16 -38 -48 -58 C-56 -78 -62 -95 -62 -112Z', {
    fill: '#FFF4D6', stroke: main, 'stroke-width': 1.5
  });
  path(folioGroup, 'M-58 -106 Q-8 -60 40 28', { stroke: '#A8742A', 'stroke-width': 2.2 });
  halo(folioGroup, 130, 82, 0.56);

  // 舞台星徽光爆环
  const raysGroup = group(root);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau;
    path(raysGroup, `M${(Math.cos(a) * 60).toFixed(1)} ${(Math.sin(a) * 60).toFixed(1)} L${(Math.cos(a) * 480).toFixed(1)} ${(Math.sin(a) * 480).toFixed(1)}`, {
      stroke: i % 2 === 0 ? sub : main,
      'stroke-width': i % 2 === 0 ? 3.2 : 1.5,
      opacity: 0.72
    });
  }

  // 剧场左右帷幕剪影（装饰舞台边框感）
  const leftCurtain = path(root, 'M-700 -420 L-505 -420 Q-480 -180 -555 20 Q-495 210 -530 420 L-700 420Z', {
    fill: `url(#${prefix}-curtain)`, stroke: main, 'stroke-width': 2.0, opacity: 0
  });
  const rightCurtain = path(root, 'M700 -420 L505 -420 Q480 -180 555 20 Q495 210 530 420 L700 420Z', {
    fill: `url(#${prefix}-curtain)`, stroke: main, 'stroke-width': 2.0, opacity: 0
  });

  const centerStar = glint(root, 0, -10, 190, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF7DF', opacity: 0 });

  // 确定性纸张剪影池：30 张书页在三个景深轨道上轮换！
  const rand = randomSource((opts.seed ?? 44) + 601);
  const pages = Array.from({ length: 30 }, (_, i) => ({
    angle0: (i / 30) * tau,
    phase: rand() * tau,
    depthOffset: (i % 3) * (tau / 3),
    orbitRx: 210 + (i % 4) * 95 + rand() * 55,
    orbitRy: 65 + rand() * 145,
    yBase: -35 + (rand() - 0.5) * 190,
    w: 44 + rand() * 24,
    h: 62 + rand() * 32,
    spinSpd: (rand() - 0.5) * 2.8,
    tiltSpd: 2.2 + rand() * 2.4,
    burstAng: rand() * tau,
    burstSpd: 320 + rand() * 560
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 聚光灯与舞台地面圈
    const spotOp = pulse(t, 0.04, 0.18, 0.86, 0.99);
    spotlight.setAttribute('opacity', (spotOp * (0.68 + 0.32 * pulse(t, 0.48, 0.55, 0.72, 0.84))).toFixed(2));
    stageRing.setAttribute('opacity', (spotOp * 0.72).toFixed(2));

    // 左右帷幕（开演拉开 → 尾声略合）
    const curtShift = lerp(120, 0, easeOutCubic(clamp((t - 0.02) / 0.18))) - lerp(0, 75, ramp(0.80, 1, t));
    put(leftCurtain, `translate(${(-curtShift).toFixed(1)} 0)`, (env * 0.92).toFixed(2));
    put(rightCurtain, `translate(${curtShift.toFixed(1)} 0)`, (env * 0.92).toFixed(2));

    // 中央第一对开本
    const bookOp = pulse(t, 0.08, 0.22, 0.82, 0.96);
    const bookSc = lerp(0.75, 1.08, easeOutCubic(clamp((t - 0.08) / 0.22))) * (1 + 0.14 * pulse(t, 0.48, 0.54, 0.68, 0.80));
    put(folioGroup, `translate(0 ${lerp(42, -10, easeOutCubic(clamp(t / 0.26))).toFixed(1)}) scale(${bookSc.toFixed(3)})`, bookOp.toFixed(2));

    // Beat 4 剧场光芒爆绽
    const rayOp = pulse(t, 0.485, 0.535, 0.68, 0.82);
    put(raysGroup, `rotate(${(t * 22).toFixed(1)}) scale(${lerp(0.45, 1.25, rayOp).toFixed(3)})`, (rayOp * 0.88).toFixed(2));
    const starOp = pulse(t, 0.42, 0.485, 0.56, 0.72);
    put(centerStar, `translate(0 -10) scale(${lerp(0.25, 1.5, starOp).toFixed(2)}) rotate(${t * 16})`, starOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.488 && t < 0.515 ? (0.48 * (1 - (t - 0.488) / 0.027)).toFixed(2) : 0);

    // 核心亮点：纸张剪影在三个景深（0=远 / 1=中 / 2=近）实时轮换排序！
    const pagesOp = pulse(t, 0.12, 0.22, 0.86, 0.98);
    if (pagesOp > 0.02) {
      const burstQ = easeOutCubic(clamp((t - 0.49) / 0.34));
      const rendered = pages.map((pg, i) => {
        // 三景深轮换相位：随时间连续在远景/中景/近景间切换
        const depthCycle = Math.sin(t * 3.8 + pg.depthOffset + i * 0.22); // [-1, 1]
        const depthLayer = depthCycle < -0.32 ? 0 : depthCycle < 0.36 ? 1 : 2;
        const depthScale = depthLayer === 0 ? 0.58 : depthLayer === 1 ? 0.96 : 1.48;
        const depthAlpha = depthLayer === 0 ? 0.48 : depthLayer === 1 ? 0.84 : 0.95;

        const orbitAng = pg.angle0 + t * 2.15;
        let px = Math.cos(orbitAng) * pg.orbitRx;
        let py = pg.yBase + Math.sin(orbitAng * 1.4 + pg.phase) * pg.orbitRy;

        // Beat 3 短暂向扇面聚拢
        const gather = pulse(t, 0.40, 0.46, 0.49, 0.52);
        if (gather > 0.01) {
          const fanA = lerp(-Math.PI * 0.92, -Math.PI * 0.08, i / (pages.length - 1));
          const fanR = 195 + (i % 3) * 65;
          px = lerp(px, Math.cos(fanA) * fanR, gather * 0.85);
          py = lerp(py, Math.sin(fanA) * fanR + 35, gather * 0.85);
        }

        // Beat 4 揭幕猛然翻涌四散
        if (burstQ > 0) {
          px += Math.cos(pg.burstAng) * pg.burstSpd * burstQ;
          py += Math.sin(pg.burstAng) * pg.burstSpd * 0.72 * burstQ;
        }

        return {
          depthLayer,
          depthScale,
          depthAlpha,
          px,
          py,
          rot: pg.phase + t * pg.spinSpd + burstQ * 2.4,
          tilt: pg.phase + t * pg.tiltSpd,
          w: pg.w * depthScale,
          h: pg.h * depthScale
        };
      });

      // 先画远景（back 层），再画中景，最后画近景（front 层），实现真实三景深轮换遮挡！
      rendered.filter((r) => r.depthLayer === 0).forEach((r) => {
        drawPaperSilhouette(back, r.px, r.py, r.w, r.h, r.rot, r.tilt, 0, pagesOp * r.depthAlpha, main, sub);
      });
      rendered.filter((r) => r.depthLayer === 1).forEach((r) => {
        drawPaperSilhouette(front, r.px, r.py, r.w, r.h, r.rot, r.tilt, 1, pagesOp * r.depthAlpha, main, sub);
      });
      rendered.filter((r) => r.depthLayer === 2).forEach((r) => {
        drawPaperSilhouette(front, r.px, r.py, r.w, r.h, r.rot, r.tilt, 2, pagesOp * r.depthAlpha, main, sub);
      });
    }

    // Beat 5: 孤页螺旋谢幕
    const soloQ = (t - 0.78) / 0.20;
    if (soloQ > 0 && soloQ < 1) {
      const sxLeaf = Math.sin(soloQ * tau * 1.4) * 110;
      const syLeaf = lerp(-240, 210, soloQ);
      drawPaperSilhouette(front, sxLeaf, syLeaf, 72, 98, soloQ * 2.6, soloQ * 4.5, 2, Math.sin(soloQ * Math.PI) * 0.92, main, sub);
    }

    // 金箔微尘
    const dustOp = pulse(t, 0.08, 0.22, 0.86, 1);
    for (let i = 0; i < Math.floor(pool.length * 0.32); i++) {
      const p = pool[i];
      const x = (p.u - 0.5) * 1180 + Math.sin(t * 2.6 + i) * 24;
      const y = -320 + ((t * 0.42 + p.v) % 1) * 680;
      light(front, x, y, 2.5 + p.w * 5.2, 2.5 + p.w * 5.2, dustOp * 0.48 * (0.4 + 0.6 * Math.sin(t * 9 + i)), i % 2 === 0);
    }
    if (t >= 0.48 && t < 0.78) {
      const bp = pulse(t, 0.48, 0.53, 0.68, 0.78);
      for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
        const p = pool[i];
        const r = 40 + ((t - 0.48) * 1120 + p.u * 320) % 720;
        spark(p.c * r * 1.2, p.s * r * 0.85, -p.c * 24, -p.s * 18, 1.0 + p.z * 1.8, bp * 0.78, i % 2 === 0);
      }
    }
  });
}
