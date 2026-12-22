import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 贞德〔Lancer/FSR〕 · 吾主在此·黑焰异变（Black Flame Luminosité）
// 6.0s 五拍编排：焦黑残破长枪旗帜插地展开，暗红与漆黑业火如日蚀光冕向外喷薄形成扭曲圣盾穹顶与灰烬风暴
// 1. 0.00–0.22 焦土插旗：残破焦黑的长枪旗帜自天坠落钉入焦土，暗红残旗烈风翻卷
// 2. 0.22–0.47 日蚀黑炎：旗后升起漆黑日蚀球与锯齿暗红业火光冕，碎裂哥特玫瑰窗光环悬绕
// 3. 0.47–0.53 圣焰凝死：业火光冕内缩微颤，枪尖绽出锋利猩红十字星芒，地缝灼亮
// 4. 0.53–0.82 扭曲圣盾穹顶：黑红业火向外喷薄铸成扭曲圣盾穹顶，灰烬风暴席卷全屏
// 5. 0.82–1.00 烬羽余晖：穹顶剥裂散作黑红灰烬升空，孤旗残影立于余烬之中
const defaults = {
  id: 'jeanne_lancer_black_flame',
  mainColor: '#FF2A3B',
  subColor: '#1A0A12',
  durationMs: 6000
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBlackFlame);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.08 && t < 0.16) {
    // 长枪插地初震
    amp = 7.5 * (1 - (t - 0.08) / 0.08) ** 1.4;
  } else if (t >= 0.47 && t < 0.53) {
    amp = 2.6 * ramp(0.47, 0.53, t);
  } else if (t >= 0.53 && t < 0.74) {
    amp = 16.0 * (1 - (t - 0.53) / 0.21) ** 1.3;
  } else if (t >= 0.74 && t < 0.85) {
    amp = 2.8 * (1 - ramp(0.74, 0.85, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.55 + Math.cos(t * 416 + 0.4) * 0.45) * amp,
    sy: (Math.cos(t * 312 + 0.8) * 0.55 + Math.sin(t * 462 + 1.9) * 0.45) * amp * 1.1
  };
}

// 锯齿日蚀火焰光冕路径
function eclipseCoronaPath(rIn, rOut, spikes, wobble) {
  const parts = [];
  for (let i = 0; i < spikes; i++) {
    const a0 = (i / spikes) * tau;
    const a1 = ((i + 0.5) / spikes) * tau;
    const a2 = ((i + 1) / spikes) * tau;
    const tipR = rOut * (0.82 + 0.34 * Math.abs(Math.sin(i * 1.9 + wobble)));
    const p0x = Math.cos(a0) * rIn, p0y = Math.sin(a0) * rIn;
    const p1x = Math.cos(a1) * tipR, p1y = Math.sin(a1) * tipR;
    const p2x = Math.cos(a2) * rIn, p2y = Math.sin(a2) * rIn;
    parts.push(`M${p0x.toFixed(1)} ${p0y.toFixed(1)} L${p1x.toFixed(1)} ${p1y.toFixed(1)} L${p2x.toFixed(1)} ${p2y.toFixed(1)}Z`);
  }
  return parts.join(' ');
}

function drawBlackFlame(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 焦土灰烬暗红天幕
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '45%', r: '80%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3A0A14', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#050204', 'stop-opacity': 0.99 });

  // 扭曲圣盾穹顶渐变
  const domeGrad = add(defs, 'radialGradient', { id: `${prefix}-dome`, cx: '50%', cy: '65%', r: '65%' });
  add(domeGrad, 'stop', { offset: '0%', 'stop-color': '#0D0408', 'stop-opacity': 0.55 });
  add(domeGrad, 'stop', { offset: '62%', 'stop-color': '#2B060E', 'stop-opacity': 0.78 });
  add(domeGrad, 'stop', { offset: '88%', 'stop-color': main, 'stop-opacity': 0.88 });
  add(domeGrad, 'stop', { offset: '100%', 'stop-color': '#FF9AA4', 'stop-opacity': 0 });

  // 黑红残旗渐变
  const bannerGrad = add(defs, 'linearGradient', { id: `${prefix}-banner`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(bannerGrad, 'stop', { offset: '0%', 'stop-color': '#14060B' });
  add(bannerGrad, 'stop', { offset: '60%', 'stop-color': '#2E0912' });
  add(bannerGrad, 'stop', { offset: '100%', 'stop-color': main });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  const groundY = 216;
  const ground = add(root, 'rect', { x: -720, y: groundY, width: 1440, height: 220, fill: '#0C0306', opacity: 0 });
  const groundHalo = halo(root, 580, 68, 0);
  put(groundHalo, `translate(0 ${groundY})`);

  // 地面灼裂纹
  const cracksGroup = group(root);
  [
    'M0 216 L-95 245 L-175 232 L-290 278',
    'M0 216 L88 248 L190 236 L320 285',
    'M0 216 L-34 275 L-72 325',
    'M0 216 L46 270 L118 330'
  ].forEach((d) => {
    path(cracksGroup, d, { stroke: main, 'stroke-width': 3.2, 'stroke-linejoin': 'round', opacity: 0.9 });
    path(cracksGroup, d, { stroke: '#FFD6DA', 'stroke-width': 1.1, 'stroke-linejoin': 'round', opacity: 0.85 });
  });

  // Beat 2: 漆黑日蚀光冕（暗黑内核 + 猩红锯齿火焰）
  const eclipseGroup = group(root);
  const coronaOuter = path(eclipseGroup, eclipseCoronaPath(112, 232, 24, 0.4), {
    fill: main, opacity: 0.82
  });
  const coronaDark = path(eclipseGroup, eclipseCoronaPath(106, 198, 18, 1.3), {
    fill: '#0A0306', stroke: main, 'stroke-width': 2.2
  });
  add(eclipseGroup, 'circle', { r: 102, fill: '#070205', stroke: '#FF6B78', 'stroke-width': 3.5 });
  add(eclipseGroup, 'circle', { r: 94, fill: '#040103', stroke: '#FFFFFF', 'stroke-width': 1.2, opacity: 0.72 });

  // 碎裂哥特玫瑰窗光环
  const roseGroup = group(root);
  add(roseGroup, 'circle', { r: 162, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '22 14', opacity: 0.78 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau;
    const x1 = Math.cos(a) * 116, y1 = Math.sin(a) * 116;
    const x2 = Math.cos(a) * 162, y2 = Math.sin(a) * 162;
    add(roseGroup, 'line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: '#FF8A94', 'stroke-width': 1.8, opacity: 0.72 });
  }

  // Beat 4: 扭曲圣盾穹顶（多层哥特拱肋 + 黑红业火膜）
  const domeGroup = group(root);
  path(domeGroup, 'M-460 220 Q-455 -205 0 -295 Q455 -205 460 220 Z', {
    fill: `url(#${prefix}-dome)`, stroke: main, 'stroke-width': 4.5
  });
  // 扭曲拱肋
  [-260, -130, 0, 130, 260].forEach((offsetX) => {
    path(domeGroup, `M${offsetX * 1.45} 220 Q${offsetX * 1.15} -160 0 -295`, {
      stroke: offsetX === 0 ? '#FFD8DC' : main,
      'stroke-width': offsetX === 0 ? 3.2 : 2.2,
      'stroke-dasharray': offsetX === 0 ? 'none' : '18 10',
      opacity: 0.85
    });
  });
  // 穹顶横向束环
  path(domeGroup, 'M-420 20 Q0 -48 420 20', { stroke: main, 'stroke-width': 2.5, opacity: 0.72 });
  path(domeGroup, 'M-315 -140 Q0 -190 315 -140', { stroke: '#FF8A94', 'stroke-width': 2.0, opacity: 0.65 });

  // Beat 4: 喷薄黑焰尖柱（以 source-over 漆黑主体 + 猩红描边突出黑炎质感）
  const flameLances = group(root);
  [-380, -255, -145, 145, 255, 380].forEach((fx0, i) => {
    const dir = fx0 < 0 ? -1 : 1;
    const h = 235 + (i % 2) * 85;
    path(flameLances,
      `M${fx0 - 38} ${groundY} Q${fx0 + dir * 22} ${groundY - h * 0.55} ${fx0 + dir * 56} ${groundY - h} Q${fx0 + dir * 8} ${groundY - h * 0.6} ${fx0 + 38} ${groundY}Z`,
      { fill: '#0A0206', stroke: main, 'stroke-width': 3.2 }
    );
  });

  // Beat 1: 焦黑残破长枪旗帜
  const bannerGroup = group(root);
  // 残破旗布
  const flag = path(bannerGroup,
    'M6 -196 L156 -172 L128 -142 L188 -118 L122 -86 L152 -54 L86 -48 L6 -18Z',
    { fill: `url(#${prefix}-banner)`, stroke: main, 'stroke-width': 2.2 }
  );
  // 旗面残损鸢尾花纹
  path(bannerGroup, 'M52 -136 Q66 -156 80 -136 Q66 -126 52 -136Z M66 -160 L66 -104', {
    stroke: '#FFD2D8', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.72
  });
  // 焦黑枪杆与枪尖
  add(bannerGroup, 'line', { x1: 0, y1: -226, x2: 0, y2: groundY + 18, stroke: '#1F0C12', 'stroke-width': 9 });
  add(bannerGroup, 'line', { x1: 0, y1: -226, x2: 0, y2: groundY + 18, stroke: main, 'stroke-width': 1.8, opacity: 0.78 });
  path(bannerGroup, 'M0 -278 L14 -226 L0 -208 L-14 -226Z', { fill: '#1A070C', stroke: '#FFB8C2', 'stroke-width': 2.0 });
  add(bannerGroup, 'line', { x1: -26, y1: -224, x2: 26, y2: -224, stroke: main, 'stroke-width': 3.5, 'stroke-linecap': 'round' });

  // Beat 3: 枪尖猩红十字星芒
  const spearGlint = glint(root, 0, -252, 1.0, '#FFFFFF');
  spearGlint.setAttribute('opacity', 0);

  // 猩红爆闪
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FF5C6C', opacity: 0 });

  // 确定性灰烬与黑火片池（Canvas 2D 绘制）
  const rand = randomSource(opts.seed ?? 1431);
  const ashes = Array.from({ length: 110 }, () => ({
    angle: rand() * tau,
    r0: 85 + rand() * 320,
    speed: 0.7 + rand() * 1.4,
    rise: 80 + rand() * 260,
    size: 4 + rand() * 10,
    isEmber: rand() < 0.36
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    ground.setAttribute('opacity', (bgOp * 0.96).toFixed(3));

    // 长枪旗帜坠地钉入
    const drop = easeInCubic(ramp(0, 0.085, t));
    const flagFade = 1 - ramp(0.90, 1, t);
    const wave = Math.sin(t * 26) * (t >= 0.47 && t < 0.53 ? 0.08 : 0.14);
    put(bannerGroup, `translate(0 ${lerp(-420, 0, drop).toFixed(1)})`, (ramp(0, 0.03, t) * flagFade).toFixed(3));
    flag.setAttribute('transform', `skewY(${(wave * 18).toFixed(1)})`);

    // 地面裂纹灼亮
    cracksGroup.setAttribute('opacity', (pulse(t, 0.08, 0.14, 0.76, 0.94) * 0.92).toFixed(3));
    groundHalo.setAttribute('opacity', (pulse(t, 0.08, 0.20, 0.80, 0.96) * 0.85).toFixed(3));

    // 日蚀黑炎光冕展开 & Beat 3 内缩
    const ecIn = easeOutCubic(ramp(0.18, 0.36, t));
    const ecPinch = ramp(0.47, 0.525, t) * 0.24;
    const ecBlast = easeOutCubic(ramp(0.53, 0.68, t)) * 0.55;
    const ecFade = 1 - ramp(0.82, 0.96, t);
    const ecScale = lerp(0.3, 1.02, ecIn) - ecPinch + ecBlast;
    put(eclipseGroup, `translate(0 -48) scale(${ecScale.toFixed(3)}) rotate(${(t * 16).toFixed(1)})`, (ecIn * ecFade).toFixed(3));
    put(coronaOuter, `rotate(${(t * 48).toFixed(1)})`);
    put(coronaDark, `rotate(${(-t * 32).toFixed(1)})`);

    const roseOp = pulse(t, 0.22, 0.38, 0.72, 0.88);
    put(roseGroup, `translate(0 -48) rotate(${(-t * 38).toFixed(1)}) scale(${lerp(0.6, 1.24, ramp(0.22, 0.68, t)).toFixed(3)})`, (roseOp * 0.88).toFixed(3));

    // Beat 3 枪尖星芒
    const glOp = pulse(t, 0.47, 0.51, 0.54, 0.58);
    put(spearGlint, `translate(0 -252) scale(${lerp(20, 165, glOp).toFixed(1)}) rotate(${(t * 120).toFixed(1)})`, (glOp * 0.98).toFixed(3));

    // Beat 4 扭曲圣盾穹顶爆发
    const domeOpen = easeOutCubic(ramp(0.53, 0.64, t));
    const domeFade = 1 - ramp(0.78, 0.92, t);
    const domeWobble = t >= 0.53 && t < 0.80 ? Math.sin(t * 44) * 0.018 : 0;
    put(domeGroup, `translate(0 0) scale(${(lerp(0.2, 1.08, domeOpen) + domeWobble).toFixed(3)} ${lerp(0.15, 1.06, domeOpen).toFixed(3)})`, (domeOpen * domeFade * 0.92).toFixed(3));

    // 黑焰尖柱喷薄
    const lanceRise = easeOutCubic(ramp(0.53, 0.66, t));
    const lanceFade = 1 - ramp(0.76, 0.90, t);
    put(flameLances, `translate(0 ${lerp(180, 0, lanceRise).toFixed(1)}) scale(1 ${lerp(0.1, 1.08, lanceRise).toFixed(3)})`, (lanceRise * lanceFade).toFixed(3));

    flash.setAttribute('opacity', t >= 0.528 && t < 0.565 ? (0.48 * (1 - (t - 0.528) / 0.037)).toFixed(3) : '0');

    // Canvas 2D: 漆黑灰烬风暴（source-over 确保黑灰烬清晰可见！）
    front.save();
    front.globalCompositeOperation = 'source-over';
    const ashOp = pulse(t, 0.24, 0.45, 0.80, 0.98);
    if (ashOp > 0.01) {
      ashes.forEach((a) => {
        const ang = a.angle + t * a.speed * (t >= 0.53 ? 2.4 : 1.0);
        const rad = a.r0 * (t >= 0.53 ? 1.25 : 0.85);
        const px = Math.cos(ang) * rad;
        const py = 40 + Math.sin(ang) * rad * 0.55 - ((t * a.rise) % 280);
        front.save();
        front.translate(px, py);
        front.rotate(ang * 2);
        front.globalAlpha = ashOp * (a.isEmber ? 0.92 : 0.72);
        front.fillStyle = a.isEmber ? main : '#0B0306';
        front.fillRect(-a.size / 2, -a.size * 0.35, a.size, a.size * 0.7);
        if (!a.isEmber) {
          front.strokeStyle = main;
          front.lineWidth = 0.8;
          front.strokeRect(-a.size / 2, -a.size * 0.35, a.size, a.size * 0.7);
        }
        front.restore();
      });
    }
    front.restore();

    // 叠加辉光粒子：仅用主色猩红与微白余烬确保高对比
    if (t >= 0.16 && t < 0.53) {
      const pull = ramp(0.16, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.35); i++) {
        const p = pool[i];
        const f = 1 - ((t * 1.7 + p.u) % 1);
        const r = 60 + f * 300;
        spark(p.c * r * 1.15, -48 + p.s * r * 0.85, -p.c * 22, -p.s * 22, 0.9 + p.z * 1.7, pull * (1 - f) * 0.78, false);
      }
    } else if (t >= 0.53 && t < 0.86) {
      const blast = pulse(t, 0.53, 0.57, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.62); i++) {
        const p = pool[i];
        const r = ((t - 0.53) * 1240 + p.v * 520) % 620;
        spark(p.c * r * 1.18, -20 + p.s * r * 0.78, p.c * 32, p.s * 24 - 18, 1.0 + p.z * 2.1, blast * 0.86, false);
      }
      light(back, 0, -40, 480, 320, blast * 0.55, false);
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 900;
        const y = groundY - ((t - 0.84) * 520 + p.v * 320) % 460;
        light(front, x, y, 2.8 + p.w * 4.8, 2.8 + p.w * 4.8, emb * 0.45, false);
      }
    }
  });
}
