import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 125 · 爱尔奎特 · 空想具现化·原初千年城（Marble Phantasm / Millennium Castle）
// 7.2s 苍月圣殿四幕重制（配新绘 125-spires.png，彻底移除塑料白环、死板平板湖与廉价三角碎片）：
// 1. 0.00–0.24 静止满月与活体镜湖：带月海暗纹的冷白满月悬于天穹，湖面（y=116）荡漾 32 道透视银白月影波光，16 枚 3D 棱面水晶棱镜悬空折射。
// 2. 0.22–0.54 千年城冰晶降临：125-spires.png 自月面向下凝结悬停于水线之上（y=88），窗棂点亮暖金微光，镜湖同步浮现微微波动的倒影与同心水波。
// 3. 0.50–0.76 朱月真祖共鸣与空间重组：月轮边缘泛起真祖绯红微晕（#FF5A92），Canvas 2D 羽化银紫行星共鸣冲击波扩张、透云月华光柱洒照尖塔。
// 4. 0.72–1.00 城影先散、水线留月（严格保留 R2 诗意收尾）：城堡率先隐去，镜湖倒影与最亮水平水线滞留半拍静映冷月。
const spiresTex = new URL('../media/125-spires.png', import.meta.url).href;
const defaults = { id: 'arcueid_marble_phantasm', mainColor: '#9AC2FF', subColor: '#F2FAFF', durationMs: 7200 };

const tau = Math.PI * 2;
const moonPos = { x: 0, y: -138 };
const waterY = 116;
const burstStart = 0.50;

// 125-spires.png (1200×675) 实测：尖顶 y=36，底部晶尖 y=563
const spireW = 900;
const spireH = spireW * 675 / 1200; // 506.25
const spireScale = spireW / 1200; // 0.75
const spireImgY = 88 - 563 * spireScale; // 让底部晶尖诗意悬停在水面 y=116 上方 28px (y=88)！

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawArcueid);
}

// 精雕冷白满月（月海阴影纹理 + 银蓝大气月冕 + 真祖绯红共鸣边）
function makeMoon(fx, parent, defs, prefix, main, sub) {
  const { group, add, ring } = fx;
  const g = group(parent, `translate(${moonPos.x} ${moonPos.y})`);

  const moonG = add(defs, 'radialGradient', { id: `${prefix}-arc-moon-g`, cx: '42%', cy: '38%', r: '62%' });
  for (const [o, c] of [[0, '#FFFFFF'], [0.58, '#E6F0FF'], [0.88, '#AFC8EE'], [1, '#7CA2DA']]) {
    add(moonG, 'stop', { offset: o, 'stop-color': c });
  }
  const moonClip = add(defs, 'clipPath', { id: `${prefix}-arc-moon-clip` });
  add(moonClip, 'circle', { r: 126 });

  add(g, 'circle', { r: 126, fill: `url(#${prefix}-arc-moon-g)` });

  // 月海暗纹（裁切在月面内部）
  const maria = group(g);
  maria.setAttribute('clip-path', `url(#${prefix}-arc-moon-clip)`);
  [
    [-38, -28, 42, 34, 0.14], [32, -46, 28, 22, 0.11], [-18, 26, 36, 26, 0.10],
    [44, 18, 30, 38, 0.13], [-58, 36, 24, 18, 0.09], [8, -12, 22, 18, 0.08]
  ].forEach(([cx, cy, rx, ry, op]) => {
    add(maria, 'ellipse', { cx, cy, rx, ry, fill: '#7B98C8', opacity: op });
  });

  // 真祖朱月共鸣绯红薄光环
  const crimsonRim = add(g, 'circle', { r: 127, stroke: '#FF6A9E', 'stroke-width': 3.2, opacity: 0 });
  const outerRing = ring(g, 158, main, 1.3, '48 16 6 16');
  const midRing = ring(g, 188, sub, 0.9, '3 11');
  const outerHalo = ring(g, 228, main, 0.75, '84 22');
  return { g, crimsonRim, outerRing, midRing, outerHalo };
}

// 16 枚 3D 棱面水晶空间碎片
function makeCrystalPrisms(fx, parent, seed, main, sub) {
  const { group, path } = fx;
  const rand = randomSource(seed + 1250);
  return Array.from({ length: 16 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const sx = side * (162 + rand() * 380);
    const sy = -245 + rand() * 315;
    const sz = 14 + rand() * 24;
    const g = group(parent);
    // 左上亮冰面
    path(g, `M0 ${-sz * 1.15} L${sz * 0.72} ${-sz * 0.15} L0 ${sz * 0.18} L${-sz * 0.78} ${-sz * 0.25}Z`, {
      fill: '#F0FAFF', 'fill-opacity': 0.34, stroke: sub, 'stroke-width': 0.9
    });
    // 右下折射青蓝面
    path(g, `M0 ${sz * 0.18} L${sz * 0.72} ${-sz * 0.15} L${sz * 0.18} ${sz * 1.05} L${-sz * 0.65} ${sz * 0.62}Z`, {
      fill: main, 'fill-opacity': 0.24, stroke: '#D2A6FF', 'stroke-width': 0.9
    });
    // 锐利棱脊高光
    path(g, `M0 ${-sz * 1.15} L0 ${sz * 0.18} L${-sz * 0.65} ${sz * 0.62}`, {
      stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.78
    });
    return { g, sx, sy, rot: rand() * 360, spd: 8 + rand() * 14, bobPhase: rand() * tau, bobAmp: 8 + rand() * 10 };
  });
}

// Canvas 2D：透视镜湖月光倒影柱（32 条横向水波光带）与城下同心涟漪
function drawMirrorLake(ctx, t, alpha, castleIn, crimsonMix, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  // 镜湖月影光柱
  for (let i = 0; i < 32; i++) {
    const f = i / 31;
    const y = waterY + 4 + f * f * 175;
    const w = lerp(22, 230, f) * (0.72 + 0.28 * Math.sin(t * 2.8 + i * 1.9));
    const xOff = Math.sin(t * 3.4 + i * 1.3) * (4 + f * 22);
    ctx.globalAlpha = alpha * (0.48 - f * 0.34);
    ctx.fillStyle = crimsonMix > 0.2 && i % 4 === 0 ? '#FFB8D2' : i % 2 === 0 ? '#FFFFFF' : main;
    ctx.beginPath();
    ctx.ellipse(xOff, y, w, 1.4 + f * 2.8, 0, 0, tau);
    ctx.fill();
  }

  // 千年城悬浮晶尖正下方的同心圣洁水波
  if (castleIn > 0.02) {
    for (let r = 0; r < 4; r++) {
      const q = (t * 0.9 + r * 0.25) % 1;
      ctx.globalAlpha = (1 - q) * castleIn * alpha * 0.78;
      ctx.strokeStyle = r % 2 === 0 ? '#FFFFFF' : main;
      ctx.lineWidth = Math.max(0.7, (1 - q) * 2.4);
      ctx.beginPath();
      ctx.ellipse(0, waterY + 12, lerp(28, 250, easeOutCubic(q)), lerp(5, 34, easeOutCubic(q)), 0, 0, tau);
      ctx.stroke();
    }
  }

  // 水天相接的高亮银白水线
  const lineG = ctx.createLinearGradient(-640, waterY, 640, waterY);
  lineG.addColorStop(0, 'rgba(242,250,255,0)');
  lineG.addColorStop(0.2, main);
  lineG.addColorStop(0.5, '#FFFFFF');
  lineG.addColorStop(0.8, main);
  lineG.addColorStop(1, 'rgba(242,250,255,0)');
  ctx.globalAlpha = alpha * 0.96;
  ctx.fillStyle = lineG;
  ctx.fillRect(-640, waterY - 1.5, 1280, 3);
  ctx.restore();
}

// Canvas 2D：尖塔背后轻柔月华放射光柱
function drawLunarGodRays(ctx, t, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(moonPos.x, moonPos.y);
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.1 + (i / 7) * Math.PI * 1.2 + Math.sin(t * 0.6 + i) * 0.05;
    const len = 320 + (i % 3) * 85;
    const rg = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
    rg.addColorStop(0, 'rgba(242,250,255,0.42)');
    rg.addColorStop(0.55, 'rgba(154,194,255,0.16)');
    rg.addColorStop(1, 'rgba(154,194,255,0)');
    ctx.globalAlpha = alpha * (0.28 + 0.14 * Math.sin(t * 2 + i));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang - 0.06) * 90, Math.sin(ang - 0.06) * 90);
    ctx.lineTo(Math.cos(ang - 0.14) * len, Math.sin(ang - 0.14) * len);
    ctx.lineTo(Math.cos(ang + 0.14) * len, Math.sin(ang + 0.14) * len);
    ctx.lineTo(Math.cos(ang + 0.06) * 90, Math.sin(ang + 0.06) * 90);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawArcueid(fx) {
  const { scene, svg, add, group, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-arc-bg-g`, cx: '50%', cy: '32%', r: '78%' });
  for (const [o, c, a] of [[0, '#1D2F62', 0.14], [0.54, '#0B1430', 0.44], [1, '#030612', 0.84]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const waterGrad = add(defs, 'linearGradient', { id: `${prefix}-arc-water-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#3D5D9B', 0.44], [0.22, '#142346', 0.72], [1, '#050916', 0.94]]) {
    add(waterGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const clipAbove = add(defs, 'clipPath', { id: `${prefix}-arc-above-water` });
  add(clipAbove, 'rect', { x: -700, y: -420, width: 1400, height: 420 + waterY });
  const clipBelow = add(defs, 'clipPath', { id: `${prefix}-arc-below-water` });
  add(clipBelow, 'rect', { x: -700, y: waterY, width: 1400, height: 320 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-arc-bg-g)` });

  // 月晕与精致满月
  const moonHalo = halo(root, 290, 290, 0.54);
  const moon = makeMoon(fx, root, defs, prefix, main, sub);

  // 透视镜湖底层
  const water = add(root, 'rect', { x: -700, y: waterY, width: 1400, height: 304, fill: `url(#${prefix}-arc-water-g)` });

  // 千年城倒影（翻转裁切于水线之下，收尾滞留一拍）
  const reflWrap = group(root);
  reflWrap.setAttribute('clip-path', `url(#${prefix}-arc-below-water)`);
  const reflInner = group(reflWrap);
  const reflImg = add(reflInner, 'image', {
    href: spiresTex, x: -spireW / 2, y: spireImgY, width: spireW, height: spireH,
    preserveAspectRatio: 'xMidYMid meet', opacity: 0.34
  });
  reflImg.onerror = () => opts.onTextureError?.();

  // 千年城主体（自月面向下重构，晶尖悬停于水线 y=88）
  const castleWrap = group(root);
  castleWrap.setAttribute('clip-path', `url(#${prefix}-arc-above-water)`);
  const castleInner = group(castleWrap);
  const castleImg = add(castleInner, 'image', {
    href: spiresTex, x: -spireW / 2, y: spireImgY, width: spireW, height: spireH,
    preserveAspectRatio: 'xMidYMid meet'
  });
  castleImg.onerror = () => opts.onTextureError?.();

  // 16 枚 3D 棱面水晶空间碎片
  const prisms = makeCrystalPrisms(fx, root, opts.seed ?? 125, main, sub);

  // 真祖月华耀斑与双帧淡紫白闪
  const topStar = glint(root, moonPos.x, moonPos.y, 195, '#FFFFFF');
  const winGlowA = glint(root, -4, -148, 22, '#FFF2C0');
  const winGlowB = glint(root, 4, -84, 18, '#FFEAA8');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#F2EFFF', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const env = pulse(t, 0, 0.14, 0.88, 1);
    bg.setAttribute('opacity', env);
    water.setAttribute('opacity', env);

    const crimsonMix = pulse(t, burstStart - 0.04, burstStart + 0.08, 0.68, 0.84);
    put(moonHalo, `translate(${moonPos.x} ${moonPos.y}) scale(${lerp(0.9, 1.32, crimsonMix)})`);
    moonHalo.setAttribute('opacity', lerp(0.45, 0.86, crimsonMix) * env);
    moon.g.setAttribute('opacity', env);
    moon.crimsonRim.setAttribute('opacity', crimsonMix * 0.85);
    put(moon.outerRing, `rotate(${t * 14})`);
    put(moon.midRing, `rotate(${-t * 22})`);
    put(moon.outerHalo, `rotate(${t * 9})`);

    // 月华透云光柱
    drawLunarGodRays(back, t, env * (0.65 + 0.55 * crimsonMix), main, sub);

    // 千年城自月面向下接上（城先隐去，倒影滞留半拍）
    const cIn = easeOutCubic(clamp((t - 0.20) / 0.24));
    const cOut = 1 - ramp(0.71, 0.85, t);
    const rOut = 1 - ramp(0.80, 0.94, t);
    const cY = lerp(-42, 0, cIn) + Math.sin(t * 2.2) * 3.5;
    const cSc = lerp(0.84, 1.04, cIn);
    put(castleInner, `translate(0 ${cY}) scale(${cSc})`, cIn * cOut);
    put(reflInner, `translate(${Math.sin(t * 3.6) * 2.5} ${waterY * 2 - cY * 0.35}) scale(${cSc} -${cSc * 0.84})`, cIn * rOut);

    // 城堡暖金窗灯闪烁
    const wgOp = cIn * cOut * (0.65 + 0.35 * Math.sin(t * 8));
    put(winGlowA, `translate(-4 ${-148 + cY}) scale(${lerp(0.7, 1.1, wgOp)})`, wgOp);
    put(winGlowB, `translate(4 ${-84 + cY}) scale(${lerp(0.65, 1.05, wgOp)})`, wgOp * 0.88);

    // 活体透视镜湖倒影与城下涟漪
    drawMirrorLake(back, t, pulse(t, 0.04, 0.16, 0.92, 1), cIn * rOut, crimsonMix, main, sub);

    // 16 枚棱面水晶空间碎片悬浮
    prisms.forEach((pr, i) => {
      const floatY = Math.sin(t * 3.2 + pr.bobPhase) * pr.bobAmp;
      const op = pulse(t, 0.06 + i * 0.015, 0.22 + i * 0.015, 0.78, 0.95);
      put(pr.g, `translate(${pr.sx} ${pr.sy + floatY}) rotate(${pr.rot + t * pr.spd})`, op * 0.92);
    });

    // 第三幕：Canvas 2D 羽化银紫/绯红行星共鸣波环（彻底告别塑料巨环）
    for (let k = 0; k < 3; k++) {
      const rq = (t - (burstStart + k * 0.055)) / 0.34;
      if (rq > 0 && rq < 1) {
        const rr = lerp(120, 560 + k * 60, easeOutCubic(rq));
        const ringG = front.createRadialGradient(moonPos.x, moonPos.y, Math.max(0, rr - 34), moonPos.x, moonPos.y, rr + 14);
        ringG.addColorStop(0, 'rgba(154,194,255,0)');
        ringG.addColorStop(0.62, k === 1 ? '#FF80B4' : main);
        ringG.addColorStop(0.88, '#FFFFFF');
        ringG.addColorStop(1, 'rgba(255,255,255,0)');
        front.save();
        front.globalAlpha = (1 - rq) ** 1.3 * 0.74;
        front.fillStyle = ringG;
        front.beginPath();
        front.arc(moonPos.x, moonPos.y, rr + 14, 0, tau);
        front.fill();
        front.restore();
      }
    }

    const sOp = pulse(t, burstStart - 0.02, burstStart + 0.06, 0.64, 0.80);
    put(topStar, `translate(${moonPos.x} ${moonPos.y}) scale(${lerp(0.18, 1.48, sOp)}) rotate(${t * 16})`, sOp);
    flash.setAttribute('opacity', (t >= burstStart && t < burstStart + 0.024) ? 0.42 : 0);

    // 细腻菱形月尘星光
    for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
      const p = pool[i];
      const y = 240 - ((t * 92 + p.u * 580) % 580);
      const x = (p.v - 0.5) * 1200 + Math.sin(t * 2.2 + p.a) * 28;
      if (t >= burstStart && t < 0.88 && i % 3 === 0) {
        spark(x, y, 0, 14, 1.0 + p.w * 1.9, env * 0.62, i % 6 === 0);
      } else {
        light(back, x, y, 3 + p.w * 6.5, 3 + p.w * 6.5, env * 0.34, i % 3 === 0);
      }
    }
  });
  return pass;
}
