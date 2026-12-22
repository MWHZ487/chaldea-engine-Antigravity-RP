import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 周瑜 · 连环计·赤壁烈焰（Red Cliffs Firestorm）
// 6.4s 五拍编排：铁锁连舟列于暗江，赤色火箭借东南风斜掠而至，引爆横贯天际的赤金火浪与漫天火星
// 1. 0.00–0.22 赤壁暗江连舟：七艘战船剪影以铁锁横连于暗夜江面，赤壁峭壁峙立两侧
// 2. 0.22–0.47 借东风・万箭飞蝗：赤色火箭如飞蝗自右上斜掠江面，风纹阵眼于东壁旋亮
// 3. 0.47–0.52 燃隙凝息：火箭没入篷帆，铁链间白金火星骤亮，风势一瞬紧绷
// 4. 0.52–0.82 连环爆炎：火浪自右向左连环引爆战船，滔天赤金火墙横贯全屏，木屑火星狂喷
// 5. 0.82–1.00 余烬照江：江面泛起炽红暗涌，零星火星随东风飘逝
const defaults = {
  id: 'zhou_yu_chibi',
  mainColor: '#FF5618',
  subColor: '#FFE27A',
  durationMs: 6400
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
  return playTemplate(container, opts, defaults, drawChibi);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.47 && t < 0.52) {
    amp = 2.0 * ramp(0.47, 0.52, t);
  } else if (t >= 0.52 && t < 0.78) {
    const env = 1 - (t - 0.52) / 0.26;
    const ripple = 0.65 + 0.35 * Math.sin((t - 0.52) * 58);
    amp = 17.0 * env * ripple;
  } else if (t >= 0.78 && t < 0.86) {
    amp = 3.0 * (1 - ramp(0.78, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 252) * 0.55 + Math.cos(t * 398 + 0.7) * 0.45) * amp,
    sy: (Math.cos(t * 288 + 0.9) * 0.55 + Math.sin(t * 424 + 1.6) * 0.45) * amp * 1.1
  };
}

// 古代战船剪影（弧形木 hull + 楼阁 + 桅杆风帆）
function shipSilhouette(parent, x, y, scale, fill, stroke) {
  const g = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})`);
  const addEl = (tag, attrs) => {
    const n = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    g.append(n);
    return n;
  };
  // 船体
  addEl('path', { d: 'M-58 0 Q-44 -8 -36 -18 L36 -18 Q48 -8 62 -24 L48 10 L-44 10Z', fill, stroke, 'stroke-width': 1.4 });
  // 船楼
  addEl('rect', { x: -24, y: -32, width: 48, height: 14, fill, stroke, 'stroke-width': 1.2 });
  // 桅杆与方帆
  addEl('line', { x1: 0, y1: -18, x2: 0, y2: -94, stroke, 'stroke-width': 2.5 });
  addEl('path', { d: 'M-26 -86 Q-14 -58 -24 -36 L22 -36 Q32 -58 20 -86Z', fill, stroke, 'stroke-width': 1.4 });
  // 帆肋
  for (let i = -72; i <= -48; i += 12) {
    addEl('line', { x1: -22, y1: i, x2: 20, y2: i, stroke: '#5C2214', 'stroke-width': 1.1 });
  }
  // 战旗
  addEl('polygon', { points: '0,-94 -22,-88 0,-80', fill: '#9E1B12' });
  parent.append(g);
  return g;
}

// 火焰巨浪舌路径
function flameWavePath(seedOffset, width, height) {
  return [
    `M${(-width * 0.5).toFixed(1)} 210`,
    `Q${(-width * 0.36).toFixed(1)} ${(210 - height * 0.85).toFixed(1)}, ${(-width * 0.22).toFixed(1)} ${(210 - height * (0.72 + 0.1 * Math.sin(seedOffset))).toFixed(1)}`,
    `Q${(-width * 0.12).toFixed(1)} ${(210 - height * 1.15).toFixed(1)}, 0 ${(210 - height * 0.92).toFixed(1)}`,
    `Q${(width * 0.14).toFixed(1)} ${(210 - height * 1.22).toFixed(1)}, ${(width * 0.26).toFixed(1)} ${(210 - height * 0.78).toFixed(1)}`,
    `Q${(width * 0.4).toFixed(1)} ${(210 - height * 0.95).toFixed(1)}, ${(width * 0.5).toFixed(1)} 210Z`
  ].join(' ');
}

function drawChibi(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  // 深夜长江火光天幕
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#120508', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '60%', 'stop-color': '#2E0905', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#120403', 'stop-opacity': 0.98 });

  // 江面赤红火浪倒影
  const riverGrad = add(defs, 'linearGradient', { id: `${prefix}-river`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(riverGrad, 'stop', { offset: '0%', 'stop-color': '#4F1208', 'stop-opacity': 0.95 });
  add(riverGrad, 'stop', { offset: '55%', 'stop-color': '#1C0503', 'stop-opacity': 0.98 });
  add(riverGrad, 'stop', { offset: '100%', 'stop-color': '#080101', 'stop-opacity': 1 });

  // 赤金火浪渐变
  const fireGrad = add(defs, 'linearGradient', { id: `${prefix}-fire`, x1: '0%', y1: '100%', x2: '0%', y2: '0%' });
  add(fireGrad, 'stop', { offset: '0%', 'stop-color': '#FFF7CC', 'stop-opacity': 0.98 });
  add(fireGrad, 'stop', { offset: '28%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(fireGrad, 'stop', { offset: '62%', 'stop-color': main, 'stop-opacity': 0.94 });
  add(fireGrad, 'stop', { offset: '100%', 'stop-color': '#7A0A04', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 两侧赤壁峭壁剪影
  const cliffs = group(root);
  path(cliffs, 'M-740 200 L-740 -260 L-580 -190 L-525 -65 L-495 140 L-520 200Z', { fill: '#120303', stroke: '#4A120A', 'stroke-width': 2 });
  path(cliffs, 'M740 200 L740 -295 L560 -215 L505 -80 L470 155 L505 200Z', { fill: '#120303', stroke: '#4A120A', 'stroke-width': 2 });

  // 东南风阵印（右上壁尖）
  const windSeal = group(root);
  add(windSeal, 'circle', { r: 78, stroke: sub, 'stroke-width': 2.0, 'stroke-dasharray': '14 8', opacity: 0.78 });
  add(windSeal, 'circle', { r: 54, stroke: main, 'stroke-width': 2.5, opacity: 0.85 });
  path(windSeal, 'M-36 -18 Q0 -36 36 -18 M-44 0 Q0 -16 44 0 M-32 18 Q0 4 32 18', { stroke: sub, 'stroke-width': 2.4, 'stroke-linecap': 'round' });

  const riverY = 185;
  const river = add(root, 'rect', { x: -720, y: riverY, width: 1440, height: 240, fill: `url(#${prefix}-river)`, opacity: 0 });
  const riverGlow = halo(root, 640, 88, 0);
  put(riverGlow, `translate(0 ${riverY})`);

  // 铁锁连舟舰队（7 艘战船 + 垂坠铁链）
  const fleetGroup = group(root);
  const shipXs = [-405, -270, -135, 0, 135, 270, 405];
  shipXs.forEach((sx, idx) => {
    shipSilhouette(fleetGroup, sx, riverY + 6, 0.82 + (idx % 2) * 0.08, '#140504', '#5A1B10');
  });
  // 铁锁连环
  for (let i = 0; i < shipXs.length - 1; i++) {
    const x0 = shipXs[i] + 44;
    const x1 = shipXs[i + 1] - 44;
    path(fleetGroup, `M${x0} ${riverY - 6} Q${(x0 + x1) / 2} ${riverY + 12} ${x1} ${riverY - 6}`, {
      stroke: '#8B4A38', 'stroke-width': 3.5, 'stroke-dasharray': '7 4', opacity: 0.92
    });
  }

  // Beat 3: 连环引燃星芒（自右至左）
  const sparkGlint = glint(root, 270, riverY - 40, 1.0, '#FFF5C0');
  sparkGlint.setAttribute('opacity', 0);

  // Beat 4: 横贯天际的赤金火浪（3 层叠涌）
  const waveGroup = group(root);
  const fireBack = path(waveGroup, flameWavePath(1.2, 1520, 560), { fill: main, opacity: 0 });
  const fireMid = path(waveGroup, flameWavePath(2.4, 1440, 460), { fill: `url(#${prefix}-fire)`, opacity: 0 });
  const fireFront = path(waveGroup, flameWavePath(3.6, 1320, 320), { fill: '#FFF4C2', opacity: 0 });

  // 横向热浪冲击弧
  const blastRings = [0, 1, 2].map(() => add(root, 'ellipse', {
    cx: 0, cy: riverY - 24, rx: 40, ry: 18, stroke: sub, 'stroke-width': 3.5, opacity: 0
  }));

  // 冲击闪光
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFD88A', opacity: 0 });

  // 确定性火箭飞蝗池（右上 → 左下）
  const rand = randomSource(opts.seed ?? 208);
  const arrows = Array.from({ length: 92 }, () => ({
    x0: 360 + rand() * 580,
    y0: -430 + rand() * 240,
    x1: -500 + rand() * 940,
    y1: riverY - 60 + rand() * 75,
    delay: 0.21 + rand() * 0.22,
    dur: 0.16 + rand() * 0.08,
    len: 28 + rand() * 34
  }));

  // 爆裂木屑碎片
  const debris = Array.from({ length: 42 }, () => ({
    x: (rand() - 0.5) * 920,
    y: riverY - 12,
    vx: (rand() - 0.5) * 520,
    vy: -(240 + rand() * 440),
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 16,
    w: 10 + rand() * 18,
    h: 4 + rand() * 5,
    delay: 0.52 + rand() * 0.16
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgOp = ramp(0, 0.12, t) * (1 - ramp(0.90, 1, t));
    bg.setAttribute('opacity', bgOp.toFixed(3));
    cliffs.setAttribute('opacity', (bgOp * 0.96).toFixed(3));
    river.setAttribute('opacity', (bgOp * 0.96).toFixed(3));

    // 东南风阵印旋亮
    const wsOp = pulse(t, 0.10, 0.24, 0.46, 0.62);
    put(windSeal, `translate(430 -205) rotate(${(-t * 85).toFixed(1)}) scale(${lerp(0.55, 1.08, ramp(0.10, 0.28, t)).toFixed(3)})`, wsOp.toFixed(3));

    // 铁锁连舟（在 Beat 4 火浪中化为焦红剪影淡没）
    const fOp = ramp(0.04, 0.18, t) * (1 - ramp(0.76, 0.92, t));
    const fleetSink = easeOutCubic(ramp(0.54, 0.84, t)) * 26;
    put(fleetGroup, `translate(0 ${fleetSink.toFixed(1)})`, fOp.toFixed(3));

    // Beat 3 引燃星芒
    const sgOp = pulse(t, 0.465, 0.495, 0.525, 0.555);
    put(sparkGlint, `translate(270 ${riverY - 40}) scale(${lerp(22, 160, sgOp).toFixed(1)}) rotate(${(t * 95).toFixed(1)})`, (sgOp * 0.98).toFixed(3));

    // Beat 4 横贯天际的赤金火浪（从右向左扫荡爆发）
    const wRise = easeOutCubic(ramp(0.52, 0.65, t));
    const wFade = 1 - ramp(0.74, 0.92, t);
    const wOp = wRise * wFade;
    const wShift = lerp(240, -140, easeOutCubic(ramp(0.52, 0.82, t)));
    put(waveGroup, `translate(${wShift.toFixed(1)} ${lerp(180, -35, wRise).toFixed(1)}) scale(${lerp(0.65, 1.15, wRise).toFixed(3)} ${lerp(0.18, 1.18, wRise).toFixed(3)})`);
    fireBack.setAttribute('opacity', (wOp * 0.72).toFixed(3));
    fireMid.setAttribute('opacity', (wOp * 0.96).toFixed(3));
    fireFront.setAttribute('opacity', (wOp * 0.85).toFixed(3));

    blastRings.forEach((el, i) => {
      const q = (t - 0.53 - i * 0.05) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', '0');
        return;
      }
      const ez = easeOutCubic(q);
      el.setAttribute('rx', (50 + ez * 650).toFixed(1));
      el.setAttribute('ry', (16 + ez * 195).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.2 * 0.85).toFixed(3));
    });

    riverGlow.setAttribute('opacity', (pulse(t, 0.36, 0.56, 0.82, 0.98) * 0.92).toFixed(3));
    flash.setAttribute('opacity', t >= 0.52 && t < 0.56 ? (0.58 * (1 - (t - 0.52) / 0.04)).toFixed(3) : '0');

    // Canvas 2D: 飞蝗火箭斜掠而至
    front.save();
    front.globalCompositeOperation = 'lighter';
    arrows.forEach((ar) => {
      const q = (t - ar.delay) / ar.dur;
      if (q <= 0 || q >= 1.15) return;
      const clampedQ = Math.min(1, q);
      const px = lerp(ar.x0, ar.x1, clampedQ);
      const py = lerp(ar.y0, ar.y1, clampedQ);
      const dx = ar.x1 - ar.x0;
      const dy = ar.y1 - ar.y0;
      const dist = Math.hypot(dx, dy) || 1;
      const tx = (dx / dist) * ar.len;
      const ty = (dy / dist) * ar.len;
      front.globalAlpha = q > 1 ? Math.max(0, (1.15 - q) / 0.15) * 0.8 : 0.92;
      front.strokeStyle = main;
      front.lineWidth = 4.2;
      front.beginPath();
      front.moveTo(px - tx * 1.4, py - ty * 1.4);
      front.lineTo(px, py);
      front.stroke();
      front.strokeStyle = sub;
      front.lineWidth = 2.0;
      front.beginPath();
      front.moveTo(px - tx, py - ty);
      front.lineTo(px, py);
      front.stroke();
      front.fillStyle = '#FFFFFF';
      front.fillRect(px - 2.2, py - 2.2, 4.4, 4.4);
    });
    front.restore();

    // Canvas 2D: 燃碎船木飞屑
    front.save();
    front.globalCompositeOperation = 'source-over';
    debris.forEach((d) => {
      const q = (t - d.delay) / 0.42;
      if (q <= 0 || q >= 1) return;
      const px = d.x + d.vx * q;
      const py = d.y + d.vy * q + 560 * q * q;
      front.save();
      front.translate(px, py);
      front.rotate(d.rot0 + d.spin * q);
      front.globalAlpha = (1 - q) ** 1.2 * 0.9;
      front.fillStyle = '#2B0905';
      front.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      front.strokeStyle = main;
      front.lineWidth = 1;
      front.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
      front.restore();
    });
    front.restore();

    // 叠加辉光粒子：东南风火星 → 火浪冲天 → 飘逝余烬
    if (t >= 0.18 && t < 0.52) {
      const wind = ramp(0.18, 0.46, t);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const f = ((t * 2.2 + p.u) % 1);
        const x = 640 - f * 1280;
        const y = -300 + p.v * 420 + f * 260;
        spark(x, y, -32, 16, 0.9 + p.z * 1.4, wind * (1 - f) * 0.65, i % 3 === 0);
      }
    } else if (t >= 0.52 && t < 0.86) {
      const fire = pulse(t, 0.52, 0.56, 0.74, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.72); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1220 - ((t - 0.52) * 260) % 240;
        const y = riverY - ((t - 0.52) * 980 + p.v * 480) % 580;
        spark(x, y, -22 + (p.w - 0.5) * 32, 34 + p.z * 58, 1.1 + p.z * 2.4, fire * 0.9, i % 2 === 0);
      }
      light(back, 0, riverY - 60, 620, 260, fire * 0.52, true);
    } else if (t >= 0.84) {
      const emb = pulse(t, 0.84, 0.88, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1100 - (t - 0.84) * 320;
        const y = riverY - ((t - 0.84) * 420 + p.v * 340) % 440;
        light(front, x, y, 2.8 + p.w * 5.2, 2.8 + p.w * 5.2, emb * 0.48, i % 2 === 0);
      }
    }
  });
}
