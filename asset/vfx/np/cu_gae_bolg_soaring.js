import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 012 · 库·丘林 · 突穿死翔之枪（Gáe Bolg · Soaring）
// 视觉方向：一道抛物线下坠，末段扇开棘刺
// 五幕编排：
// 1. 0.00–0.18 猩红暮云与高空凯尔特卢恩启动环在左上角展开
// 2. 0.18–0.42 魔枪沿大弧抛物线破空飞跃全屏，拖拽赤雷蒸汽轨迹
// 3. 0.42–0.50 末段俯冲定格蓄势：锐利枪尖锁定右下落点靶环，微颤与星芒闪耀
// 4. 0.50–0.78 贯地绽放棘刺：末段剧烈锁步震屏，扇形赤红骨棘狂暴绽开撕裂右半天穹
// 5. 0.78–1.00 抛物线余痕与焦红火花缓缓沉寂
const defaults = {
  id: 'cu_gae_bolg_soaring',
  mainColor: '#FF2448',
  subColor: '#FFD09C',
  durationMs: 5200
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInQuad = (x) => clamp(x) ** 2;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 二次贝塞尔抛物线（左上投出 → 高空拱顶 → 右下贯地）
const P0 = { x: -535, y: -185 };
const P1 = { x: 45, y: -440 };
const P2 = { x: 315, y: 190 };
function quadPt(u) {
  const m = 1 - u;
  return {
    x: m * m * P0.x + 2 * m * u * P1.x + u * u * P2.x,
    y: m * m * P0.y + 2 * m * u * P1.y + u * u * P2.y
  };
}
function quadAngle(u) {
  const dx = 2 * (1 - u) * (P1.x - P0.x) + 2 * u * (P2.x - P1.x);
  const dy = 2 * (1 - u) * (P1.y - P0.y) + 2 * u * (P2.y - P1.y);
  return Math.atan2(dy, dx) * (180 / Math.PI);
}

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGaeBolg);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.43 && t < 0.50) amp = 2.0 * ramp(0.43, 0.50, t);
  else if (t >= 0.51 && t < 0.72) amp = 16.5 * (1 - (t - 0.51) / 0.21) ** 1.45;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 270) * 0.6 + Math.sin(t * 425 + 1.5) * 0.4) * amp,
    sy: (Math.cos(t * 228 + 0.6) * 0.58 + Math.sin(t * 360 + 2.1) * 0.42) * amp
  };
}

function drawGaeBolg(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '62%', cy: '62%', r: '78%' });
  for (const [o, c, a] of [[0, '#3D0A1A', 0.34], [0.55, '#19050E', 0.68], [1, '#070208', 0.92]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const spearGrad = add(defs, 'linearGradient', { id: `${prefix}-spear`, x1: 0, y1: 0, x2: 1, y2: 0 });
  add(spearGrad, 'stop', { offset: 0, 'stop-color': '#520612' });
  add(spearGrad, 'stop', { offset: 0.45, 'stop-color': '#C4102F' });
  add(spearGrad, 'stop', { offset: 0.85, 'stop-color': '#FF385A' });
  add(spearGrad, 'stop', { offset: 1, 'stop-color': '#FFF3E0' });

  const thornGrad = add(defs, 'linearGradient', { id: `${prefix}-thorn`, x1: 0, y1: 0, x2: 1, y2: 0 });
  add(thornGrad, 'stop', { offset: 0, 'stop-color': '#7A081D' });
  add(thornGrad, 'stop', { offset: 0.58, 'stop-color': '#FF1F45' });
  add(thornGrad, 'stop', { offset: 1, 'stop-color': '#FFF2DE' });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 左上起跳凯尔特卢恩环
  const launchRing = group(root, `translate(${P0.x} ${P0.y})`);
  ring(launchRing, 86, main, 2.0, '18 8 4 8');
  ring(launchRing, 58, sub, 1.2, '6 6');
  path(launchRing, 'M-96 0 H96 M0 -96 V96 M-68 -68 L68 68 M68 -68 L-68 68', { stroke: main, 'stroke-width': 1.0, opacity: 0.55 });

  // 抛物线路径轨迹（主红光 + 炽白内芯 + 虚线辅助弧）
  const arcD = `M${P0.x} ${P0.y} Q${P1.x} ${P1.y} ${P2.x} ${P2.y}`;
  const arcGlow = path(root, arcD, { stroke: main, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0 });
  const arcMid = path(root, arcD, { stroke: sub, 'stroke-width': 4.5, 'stroke-linecap': 'round', opacity: 0 });
  const arcCore = path(root, arcD, { stroke: '#FFFFFF', 'stroke-width': 2.0, 'stroke-linecap': 'round', opacity: 0 });
  const arcLen = 1090;
  [arcGlow, arcMid, arcCore].forEach((p) => {
    p.setAttribute('stroke-dasharray', `${arcLen}`);
    p.setAttribute('stroke-dashoffset', `${arcLen}`);
  });

  // 落点地面透视锁靶环
  const targetRing = group(root, `translate(${P2.x} ${P2.y})`);
  add(targetRing, 'ellipse', { rx: 148, ry: 42, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '22 10', opacity: 0.9 });
  add(targetRing, 'ellipse', { rx: 92, ry: 26, stroke: sub, 'stroke-width': 1.5, opacity: 0.85 });
  path(targetRing, 'M-175 0 H-45 M45 0 H175 M0 -52 V52', { stroke: sub, 'stroke-width': 1.2, opacity: 0.65 });

  // 末段扇形绽开的棘刺冠冕（围绕落点 P2 朝上方扇开！）
  const thornFan = group(root, `translate(${P2.x} ${P2.y})`);
  const rand = randomSource((opts.seed ?? 12) + 312);
  const thornCount = 13;
  const thorns = Array.from({ length: thornCount }, (_, i) => {
    const f = i / (thornCount - 1);
    const deg = lerp(-158, -18, f) + (rand() - 0.5) * 6;
    const len = lerp(220, 490, 1 - Math.abs(f - 0.45) * 1.4) * (0.85 + rand() * 0.25);
    const w = 12 + (i % 3) * 5;
    const barbX = len * (0.58 + rand() * 0.14);
    const g = group(thornFan, `rotate(${deg})`);
    // 锯齿状倒钩赤棘
    const d = `M0 ${-w * 0.6} L${barbX * 0.55} ${-w * 0.85} L${barbX} ${-w * 1.9} L${barbX * 0.88} ${-w * 0.38} L${len} 0 L${barbX * 0.88} ${w * 0.38} L${barbX} ${w * 1.9} L${barbX * 0.55} ${w * 0.85} L0 ${w * 0.6}Z`;
    const body = path(g, d, { fill: `url(#${prefix}-thorn)`, stroke: '#FFF0DC', 'stroke-width': 0.9 });
    const vein = path(g, `M10 0 L${len * 0.94} 0`, { stroke: '#FFFFFF', 'stroke-width': 1.4, opacity: 0.85 });
    return { g, deg, len, body, vein, delay: Math.abs(f - 0.5) * 0.055 };
  });

  // 穿刺魔枪本体（带倒钩矛头与长枪杆）
  const spear = group(root);
  path(spear, 'M-155 -2.6 H66 L66 2.6 H-155Z', { fill: '#2B0810', stroke: main, 'stroke-width': 1.0 });
  path(spear, 'M-135 -4.5 H-85 M-30 -4.5 H25', { stroke: '#FFD09C', 'stroke-width': 1.6, opacity: 0.85 });
  // 矛头倒钩红钢
  path(spear, 'M44 -14 L64 -6 L82 -19 L74 -4 L132 0 L74 4 L82 19 L64 6 L44 14 L52 0Z', {
    fill: `url(#${prefix}-spear)`, stroke: '#FFFFFF', 'stroke-width': 0.95
  });
  path(spear, 'M52 0 L128 0', { stroke: '#FFFFFF', 'stroke-width': 1.7 });
  halo(spear, 118, 22, 0.8);

  // 冲击爆心与耀斑
  const impactHalo = halo(root, 260, 145, 0);
  const impactStar = glint(root, P2.x, P2.y, 265, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFD8D8', opacity: 0 });

  const lightningSeeds = Array.from({ length: 7 }, (_, i) => ({
    angle: lerp(-152, -26, i / 6),
    phase: rand() * tau,
    len: 210 + rand() * 210
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.1, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 起跳环
    put(launchRing, `translate(${P0.x} ${P0.y}) rotate(${t * 72}) scale(${lerp(0.4, 1.1, easeOutCubic(clamp(t / 0.18)))})`, pulse(t, 0.02, 0.12, 0.34, 0.52));

    // 抛物线飞行进度：0.16–0.43 快速掠至末段 0.86；0.43–0.50 定格蓄势；0.50–0.53 贯地命中！
    let u = 0;
    if (t < 0.16) u = 0;
    else if (t < 0.43) u = 0.84 * easeOutCubic((t - 0.16) / 0.27);
    else if (t < 0.50) u = 0.84 + 0.035 * ((t - 0.43) / 0.07);
    else u = lerp(0.875, 1.0, easeInQuad(clamp((t - 0.50) / 0.03)));

    const pos = quadPt(u);
    const ang = quadAngle(u);
    const holdShake = (t >= 0.43 && t < 0.50) ? Math.sin(t * 250) * 2.2 : 0;

    // 抛物线轨迹绘入与余痕退去
    const trailOffset = (1 - u) * arcLen;
    const trailOp = pulse(t, 0.14, 0.22, 0.72, 0.96);
    arcGlow.setAttribute('stroke-dashoffset', `${trailOffset}`);
    arcMid.setAttribute('stroke-dashoffset', `${trailOffset}`);
    arcCore.setAttribute('stroke-dashoffset', `${trailOffset}`);
    arcGlow.setAttribute('opacity', trailOp * 0.46);
    arcMid.setAttribute('opacity', trailOp * 0.92);
    arcCore.setAttribute('opacity', trailOp * (1 - ramp(0.76, 0.92, t) * 0.55));

    // 魔枪主体：命中后微微嵌入地面并随余韵淡出
    const spearOp = pulse(t, 0.10, 0.18, 0.76, 0.92);
    put(spear, `translate(${pos.x + holdShake} ${pos.y}) rotate(${ang}) scale(${t < 0.50 ? 1.08 : 1.02})`, spearOp);

    // 落点靶环锁定
    const tgtOp = pulse(t, 0.22, 0.34, 0.74, 0.92);
    const tgtSc = lerp(1.38, 0.92, ramp(0.28, 0.49, t)) + 0.55 * easeOutCubic(clamp((t - 0.51) / 0.22));
    put(targetRing, `translate(${P2.x} ${P2.y}) scale(${tgtSc})`, tgtOp);

    // 第四幕：末段扇开赤红棘刺！
    const bloomT = clamp((t - 0.515) / 0.18);
    const fadeThorn = 1 - ramp(0.76, 0.96, t);
    thorns.forEach((th) => {
      const lt = easeOutCubic(clamp((bloomT - th.delay) / 0.72));
      const sxTh = lerp(0.02, 1.0, lt);
      const syTh = lerp(0.35, 1.0, lt) * fadeThorn;
      put(th.g, `rotate(${th.deg}) scale(${sxTh} ${syTh})`, lt > 0.01 ? fadeThorn * 0.96 : 0);
    });

    const impPow = pulse(t, 0.51, 0.54, 0.68, 0.86);
    impactHalo.setAttribute('opacity', impPow * 0.88);
    put(impactHalo, `translate(${P2.x} ${P2.y}) scale(${lerp(0.5, 1.45, bloomT)})`);
    put(impactStar, `translate(${P2.x} ${P2.y}) rotate(${t * 36}) scale(${265 * lerp(0.2, 1.45, pulse(t, 0.51, 0.54, 0.62, 0.76))})`, impPow);
    flash.setAttribute('opacity', (t >= 0.515 && t < 0.548) ? 0.5 * (1 - (t - 0.515) / 0.033) : 0);

    // Canvas 2D：飞掠赤雷尾迹与末段贯地棘刺雷暴
    if (t >= 0.16 && t < 0.52) {
      light(front, pos.x, pos.y, 75, 42, 0.78, true);
      for (let i = 0; i < 28; i++) {
        const backU = Math.max(0, u - i * 0.014);
        const bp = quadPt(backU);
        const a = (1 - i / 28) * 0.78;
        light(front, bp.x, bp.y, 18 + (1 - i / 28) * 20, 18 + (1 - i / 28) * 20, a, i < 6);
      }
    }

    if (impPow > 0.02) {
      const q = clamp((t - 0.515) / 0.28);
      // 地面透视激波环
      front.save();
      for (let r = 0; r < 3; r++) {
        const rq = clamp((q - r * 0.09) / 0.72);
        if (rq <= 0 || rq >= 1) continue;
        front.strokeStyle = r === 0 ? '#FFFFFF' : r === 1 ? sub : main;
        front.lineWidth = Math.max(0.8, 5.2 * (1 - rq));
        front.globalAlpha = (1 - rq) * impPow * 0.92;
        front.beginPath();
        front.ellipse(P2.x, P2.y, 60 + rq * 430, 18 + rq * 125, 0, 0, tau);
        front.stroke();
      }
      // 棘刺间隙跳跃的赤白闪电
      lightningSeeds.forEach((ls, idx) => {
        const rad = ls.angle * (Math.PI / 180);
        const len = ls.len * easeOutCubic(q);
        front.beginPath();
        front.moveTo(P2.x, P2.y);
        for (let s = 1; s <= 6; s++) {
          const sf = s / 6;
          const jitter = Math.sin(t * 72 + s * 2.4 + ls.phase) * 24 * (1 - sf * 0.35);
          const lx = P2.x + Math.cos(rad) * len * sf - Math.sin(rad) * jitter;
          const ly = P2.y + Math.sin(rad) * len * sf + Math.cos(rad) * jitter;
          front.lineTo(lx, ly);
        }
        front.strokeStyle = idx % 2 === 0 ? '#FFFFFF' : sub;
        front.lineWidth = 2.0 + (idx % 2) * 1.1;
        front.globalAlpha = impPow * (1 - q * 0.55) * 0.9;
        front.stroke();
      });
      front.restore();

      for (let i = 0; i < Math.floor(pool.length * 0.8); i++) {
        const p = pool[i];
        const angRad = lerp(-Math.PI * 0.94, -Math.PI * 0.06, p.u);
        const dist = (140 + p.v * 560) * easeOutCubic(q);
        const sxP = P2.x + Math.cos(angRad) * dist;
        const syP = P2.y + Math.sin(angRad) * dist + q * q * 95;
        spark(sxP, syP, -Math.cos(angRad) * (16 + p.w * 42), -Math.sin(angRad) * (16 + p.w * 42), 1.1 + p.z * 2.2, (1 - q * 0.85) * impPow, i % 3 === 0);
      }
    }
  });
  return pass;
}
