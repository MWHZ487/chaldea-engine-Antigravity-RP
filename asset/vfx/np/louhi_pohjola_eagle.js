import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 157 · 娄希 · 极星天球壳循环（Polaris Circulation）
// 7.0s 北境极光四幕重制（配新绘 157-aurora.png，彻底移除塑料巨环与双翼断档）：
// 1. 0.00–0.28 五层极光幕帘与三宝磨盘浑天仪：Canvas 2D 翡翠/冰青/极光紫极光幕帘波动，青铜鎏金刻度浑天球壳展开锁定北极钉星。
// 2. 0.20–0.52 极光巨鹫合翼积能：实测肩关节锚点 (0.879w, 0.684h) 精准衔接中央羽肩斗篷与八芒三宝磨盘星核（零悬浮缝隙！），双翼先向内收拢汇聚冰屑。
// 3. 0.52–0.82 振翼展翅与北极星柱爆发：双翼猛然全力张开伴锁步微震，迸射 Canvas 2D 羽化极光冲击幕、36 枚棱面冰晶羽刃与北极天顶光柱贯穿。
// 4. 0.82–1.00 极光余韵：双翼缓落，飘雪与极光垂帘静谧退场。
const wingTex = new URL('../media/157-aurora.png', import.meta.url).href;
const defaults = { id: 'louhi_pohjola_eagle', mainColor: '#2EE5B5', subColor: '#B89EFF', durationMs: 7000 };

const tau = Math.PI * 2;
const hub = { x: 0, y: 12 };
const spreadStart = 0.52;

// 157-aurora.png (1200×675) 实测左翼肩根位于 (1055, 462) = (0.879w, 0.684h)
const wingW = 620;
const wingH = wingW * 675 / 1200; // 348.75
const wingAnchorX = wingW * 0.879; // 545.0
const wingAnchorY = wingH * 0.684; // 238.5

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawLouhi);
}

// 确定性锁步微震
function shake(t) {
  let amp = 0;
  if (t >= spreadStart && t < spreadStart + 0.22) {
    amp = 10.5 * (1 - (t - spreadStart) / 0.22) ** 1.45;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 244) * 0.6 + Math.sin(t * 387 + 1.2) * 0.4) * amp,
    sy: (Math.cos(t * 212 + 0.8) * 0.6 + Math.sin(t * 331 + 2.1) * 0.4) * amp
  };
}

// Canvas 2D：五层北境极光幕帘（翡翠青 / 冰蓝 / 极光紫竖向辉丝）
function drawNordicAurora(ctx, t, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  const cols = [main, '#5FF6FF', sub, '#22C9E8', '#C8FFF0'];
  for (let c = 0; c < 5; c++) {
    const baseY = -278 + c * 36;
    const amp = 26 + c * 7;
    const height = 108 + c * 22;
    const phase = t * (2.4 + c * 0.65) + c * 1.35;
    ctx.beginPath();
    ctx.moveTo(-690, baseY - 120);
    for (let x = -690; x <= 690; x += 60) {
      const y = baseY + Math.sin(x * 0.0048 + phase) * amp + Math.cos(x * 0.0092 - phase * 0.7) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(690, baseY + height);
    for (let x = 690; x >= -690; x -= 60) {
      const y = baseY + height + Math.sin(x * 0.0048 + phase) * amp * 0.72;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, baseY - 48, 0, baseY + height);
    g.addColorStop(0, 'rgba(46,229,181,0)');
    g.addColorStop(0.45, cols[c]);
    g.addColorStop(0.82, c % 2 ? sub : main);
    g.addColorStop(1, 'rgba(46,229,181,0)');
    ctx.globalAlpha = alpha * (c % 2 ? 0.14 : 0.18);
    ctx.fillStyle = g;
    ctx.fill();

    // 竖向极光辉丝
    ctx.strokeStyle = c === 2 ? '#D0B8FF' : '#D8FFF4';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = alpha * 0.15;
    for (let r = -6; r <= 6; r++) {
      const rx = r * 98 + Math.sin(t * 1.9 + r + c) * 28;
      const ry = baseY + Math.sin(rx * 0.0048 + phase) * amp;
      ctx.beginPath();
      ctx.moveTo(rx, ry - 48);
      ctx.lineTo(rx + r * 2.6, ry + height * 0.8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 精雕青铜鎏金与寒青三宝磨盘浑天仪
function makeArmillarySphere(fx, parent, defs, prefix, main, sub) {
  const { group, path, ring, add } = fx;
  const g = group(parent, `translate(${hub.x} ${hub.y - 24})`);
  const bronzeG = add(defs, 'linearGradient', { id: `${prefix}-lou-bronze-g`, x1: '0', y1: '0', x2: '1', y2: '1' });
  for (const [o, c] of [[0, '#FFF2C6'], [0.45, '#D8A658'], [0.85, '#7A5420'], [1, '#FFE6A0']]) {
    add(bronzeG, 'stop', { offset: o, 'stop-color': c });
  }
  const brass = `url(#${prefix}-lou-bronze-g)`;

  const outer = group(g);
  ring(outer, 286, brass, 2.2, '68 14 8 14');
  ring(outer, 266, main, 1.4, '4 10');
  ring(outer, 240, brass, 2.6);
  for (let i = 0; i < 36; i++) {
    const major = i % 3 === 0;
    add(group(outer, `rotate(${i * 10})`), 'line', {
      x1: 0, y1: -240, x2: 0, y2: major ? -264 : -251,
      stroke: major ? brass : main, 'stroke-width': major ? 1.8 : 0.9, opacity: major ? 0.88 : 0.45
    });
  }
  // 9 锁星钉菱标
  for (let i = 0; i < 9; i++) {
    path(group(outer, `rotate(${i * 40})`), 'M0 -298 L5 -286 L0 -274 L-5 -286Z', {
      fill: i % 3 === 0 ? '#FFFFFF' : sub, stroke: brass, 'stroke-width': 0.9, opacity: 0.9
    });
  }

  // 倾斜黄道经纬环
  const hoops = group(g);
  [[-22, 236, 72, main], [28, 236, 62, sub], [84, 234, 88, brass]].forEach(([deg, rx, ry, col]) => {
    add(hoops, 'ellipse', { rx, ry, stroke: col, 'stroke-width': 1.5, opacity: 0.72, transform: `rotate(${deg})` });
  });

  return { g, outer, hoops };
}

// 中央羽肩斗篷 + 芬兰《卡勒瓦拉》八芒三宝磨盘星核（无缝衔接左右双翼！）
function makeEagleMantleAndSampo(fx, parent, defs, prefix, main, sub) {
  const { group, path, ring, add } = fx;
  const g = group(parent, `translate(${hub.x} ${hub.y})`);

  // 深蓝夜羽肩斗篷（遮住两翼根部衔接处，塑造巨鹫剪影）
  path(g, 'M-68 -6 Q-46 -32 0 -46 Q46 -32 68 -6 Q52 24 22 44 Q0 62 -22 44 Q-52 24 -68 -6Z', {
    fill: '#131932', stroke: main, 'stroke-width': 1.6, opacity: 0.98
  });
  path(g, 'M-48 2 Q-26 -18 0 -28 Q26 -18 48 2 Q32 22 0 36 Q-32 22 -48 2Z', {
    fill: '#1E2C4D', stroke: '#B89EFF', 'stroke-width': 1.1, opacity: 0.92
  });
  // 下垂羽尾尖簇
  path(g, 'M-22 36 L-12 72 L0 56 L12 72 L22 36Z', { fill: '#182442', stroke: main, 'stroke-width': 1.1 });

  // 八芒三宝磨盘旋转星核
  const mill = group(g);
  ring(mill, 34, `url(#${prefix}-lou-bronze-g)`, 2.4);
  ring(mill, 24, main, 1.3, '6 5');
  for (let i = 0; i < 8; i++) {
    path(group(mill, `rotate(${i * 45})`), 'M-4 -10 L0 -32 L4 -10Z', {
      fill: i % 2 ? sub : main, stroke: '#FFFFFF', 'stroke-width': 0.7
    });
  }
  add(g, 'circle', { r: 10, fill: '#FFFFFF' });
  return { g, mill };
}

// Canvas 2D：天顶北极钉星垂直锥光（底部柔和羽化融入磨盘星核，无平切底边）
function drawPolarisBeam(ctx, t, power, main, sub) {
  if (power <= 0.01) return;
  ctx.save();
  const topY = -360;
  const botY = hub.y + 82;
  const maxW = 42 * power;

  // 竖向透明渐隐遮罩效果（用多段渐变柔化底端）
  const g = ctx.createLinearGradient(0, topY, 0, botY);
  g.addColorStop(0, main);
  g.addColorStop(0.55, 'rgba(184,158,255,0.68)');
  g.addColorStop(0.84, 'rgba(46,229,181,0.22)');
  g.addColorStop(1, 'rgba(46,229,181,0)');
  ctx.globalAlpha = power * 0.54;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-maxW * 0.42, topY);
  ctx.lineTo(maxW * 0.42, topY);
  ctx.lineTo(maxW * 1.9, botY);
  ctx.lineTo(-maxW * 1.9, botY);
  ctx.closePath();
  ctx.fill();

  // 炽白细星束（底端收尖于星核）
  const coreG = ctx.createLinearGradient(0, topY, 0, botY);
  coreG.addColorStop(0, '#FFFFFF');
  coreG.addColorStop(0.76, '#FFFFFF');
  coreG.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = power * 0.96;
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.moveTo(-3.5 * power, topY);
  ctx.lineTo(3.5 * power, topY);
  ctx.lineTo(10 * power, hub.y + 24);
  ctx.lineTo(0, botY);
  ctx.lineTo(-10 * power, hub.y + 24);
  ctx.closePath();
  ctx.fill();

  // 星核交汇光晕
  const fg = ctx.createRadialGradient(0, hub.y, 4, 0, hub.y, 88 * power);
  fg.addColorStop(0, '#FFFFFF');
  fg.addColorStop(0.38, main);
  fg.addColorStop(1, 'rgba(46,229,181,0)');
  ctx.globalAlpha = power * 0.72;
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.arc(0, hub.y, 88 * power, 0, tau); ctx.fill();
  ctx.restore();
}

// Canvas 2D：棱面极光冰晶羽刃
function drawIceShard(ctx, x, y, sz, rot, alpha, main, sub) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha * 0.92;
  ctx.fillStyle = '#E8FFF9';
  ctx.beginPath();
  ctx.moveTo(sz * 1.4, 0);
  ctx.lineTo(0, -sz * 0.36);
  ctx.lineTo(-sz * 0.9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = main;
  ctx.globalAlpha = alpha * 0.85;
  ctx.beginPath();
  ctx.moveTo(sz * 1.4, 0);
  ctx.lineTo(0, sz * 0.36);
  ctx.lineTo(-sz * 0.9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = sub;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
}

function drawLouhi(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-lou-bg-g`, cx: '50%', cy: '36%', r: '78%' });
  for (const [o, c, a] of [[0, '#0F3C48', 0.14], [0.55, '#0A1736', 0.44], [1, '#030512', 0.82]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-lou-bg-g)` });

  // 三宝磨盘青铜浑天球壳
  const armillary = makeArmillarySphere(fx, root, defs, prefix, main, sub);

  // ★ 同一张极光鹰翼素材 157-aurora.png 以肩根精确枢轴左右镜像成双翼
  const wingL = group(root);
  const imgL = add(wingL, 'image', {
    href: wingTex, x: -wingAnchorX, y: -wingAnchorY, width: wingW, height: wingH,
    preserveAspectRatio: 'xMidYMid meet'
  });
  imgL.onerror = () => opts.onTextureError?.();

  const wingR = group(root);
  add(wingR, 'image', {
    href: wingTex, x: -wingAnchorX, y: -wingAnchorY, width: wingW, height: wingH,
    preserveAspectRatio: 'xMidYMid meet'
  });

  // 中央羽肩斗篷与八芒三宝磨盘星核（无缝桥接双翼！）
  const mantle = makeEagleMantleAndSampo(fx, root, defs, prefix, main, sub);

  // 北极钉星（天顶）与核心星辉
  const zenithStar = glint(root, 0, -264, 108, '#FFFFFF');
  const polarisHalo = halo(root, 260, 260, 0.42);
  const coreStar = glint(root, hub.x, hub.y, 185, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#D4FFF4', opacity: 0 });

  // 36 枚极光冰晶羽刃
  const rand = randomSource((opts.seed ?? 157) + 601);
  const shards = Array.from({ length: 36 }, (_, i) => ({
    ang: (i / 36) * tau + (rand() - 0.5) * 0.14,
    dist: 240 + rand() * 340,
    sz: 9 + rand() * 14,
    delay: rand() * 0.08
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 五层北境极光幕帘
    drawNordicAurora(back, t, env * (0.85 + 0.35 * pulse(t, spreadStart, spreadStart + 0.08, 0.8, 0.94)), main, sub);

    // 浑天仪旋转
    const spScale = lerp(0.74, 1.12, ramp(0, 0.58, t));
    put(armillary.g, `translate(${hub.x} ${hub.y - 24}) scale(${spScale})`, env * 0.9);
    put(armillary.outer, `rotate(${t * 22})`);
    put(armillary.hoops, `rotate(${-t * 36})`);

    // 双翼先收后展（精准围绕肩关节枢轴旋转，与中央斗篷无缝贴合！）
    const enter = easeOutCubic(clamp((t - 0.08) / 0.22));
    const fold = ramp(0.18, 0.48, t);
    const spread = easeOutCubic(clamp((t - spreadStart) / 0.18));
    const flapDeg = lerp(-10, -48, fold) + spread * 54;
    const wSc = lerp(0.74, 0.90, fold) * lerp(1.0, 1.15, spread);
    const wOp = enter * (1 - ramp(0.84, 0.99, t));
    put(wingL, `translate(${hub.x - 16} ${hub.y + 8}) rotate(${flapDeg}) scale(${wSc})`, wOp);
    put(wingR, `translate(${hub.x + 16} ${hub.y + 8}) scale(-${wSc} ${wSc}) rotate(${flapDeg})`, wOp);

    // 中央斗篷与磨盘星核
    put(mantle.g, `translate(${hub.x} ${hub.y}) scale(${lerp(0.78, 1.06, enter) * (1 + spread * 0.08)})`, wOp);
    put(mantle.mill, `rotate(${t * (spread > 0.1 ? 140 : 48)})`);

    // 北极星柱贯穿与羽化极光冲击幕
    const bOp = pulse(t, spreadStart, spreadStart + 0.05, 0.72, 0.88);
    drawPolarisBeam(front, t, bOp, main, sub);

    for (let k = 0; k < 2; k++) {
      const rq = (t - (spreadStart + k * 0.05)) / 0.34;
      if (rq > 0 && rq < 1) {
        const rg = front.createRadialGradient(hub.x, hub.y, lerp(20, 420, easeOutCubic(rq)) - 34, hub.x, hub.y, lerp(20, 420, easeOutCubic(rq)) + 16);
        rg.addColorStop(0, 'rgba(46,229,181,0)');
        rg.addColorStop(0.65, k === 0 ? main : sub);
        rg.addColorStop(0.86, '#FFFFFF');
        rg.addColorStop(1, 'rgba(255,255,255,0)');
        front.save();
        front.globalAlpha = (1 - rq) ** 1.35 * 0.72;
        front.fillStyle = rg;
        front.beginPath();
        front.arc(hub.x, hub.y, lerp(40, 490 + k * 55, easeOutCubic(rq)), 0, tau);
        front.fill();
        front.restore();
      }
    }

    // 36 枚棱面极光冰晶羽刃激射
    if (t >= spreadStart && t < 0.94) {
      shards.forEach((sh) => {
        const q = (t - spreadStart - sh.delay) / 0.34;
        if (q <= 0 || q >= 1) return;
        const r = lerp(42, sh.dist, easeOutCubic(q));
        drawIceShard(front, hub.x + Math.cos(sh.ang) * r * 1.18, hub.y + Math.sin(sh.ang) * r * 0.78, sh.sz, sh.ang, (1 - q) ** 1.1, main, sub);
      });
    }

    put(zenithStar, `translate(0 -264) scale(${lerp(0.55, 1.35, bOp)}) rotate(${t * 36})`, env);
    put(polarisHalo, `translate(${hub.x} ${hub.y})`);
    polarisHalo.setAttribute('opacity', lerp(0.32, 0.90, bOp));
    put(coreStar, `translate(${hub.x} ${hub.y}) scale(${lerp(0.28, 1.48, bOp)}) rotate(${-t * 48})`, env);
    flash.setAttribute('opacity', (t >= spreadStart && t < spreadStart + 0.024) ? 0.48 : 0);

    // 极光暴雪旋涡粒子
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      const ang = p.a + t * (t >= spreadStart ? 2.2 : 0.75);
      const rad = (50 + p.u * 550) * (t >= spreadStart ? 1.08 : 0.88);
      const x = Math.cos(ang) * rad * 1.22;
      const y = hub.y + Math.sin(ang) * rad * 0.76;
      if (t >= spreadStart && i % 3 === 0) {
        spark(x, y, -Math.sin(ang) * 28, Math.cos(ang) * 20, 1.1 + p.w * 2.1, env * 0.78, i % 2 === 0);
      } else {
        light(back, x, y, 3.5 + p.w * 7.5, 3.5 + p.w * 7.5, env * 0.34, i % 2 === 0);
      }
    }
  });
  return pass;
}
