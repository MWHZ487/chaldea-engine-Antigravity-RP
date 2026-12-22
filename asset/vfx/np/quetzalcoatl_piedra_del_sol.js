import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 077 · 魁札尔·科亚特尔 · 太阳历石（Piedra del Sol）
// 视觉方向：圆盘翻面，火羽贴着轨迹俯冲（媒体图缺失，采用多层精雕阿兹特克太阳历石 SVG）
const defaults = {
  id: 'quetzalcoatl_piedra_del_sol',
  mainColor: '#FF6D1A',
  subColor: '#FFE87A',
  durationMs: 6200,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInCubic = (x) => clamp(x) ** 3;
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSunStone);
}

const flipStart = 0.34;
const flipEnd = 0.48;
const diveStart = 0.46;
const impactT = 0.66;

// 圆盘俯冲抛物弧轨迹（从高处右偏翻转后猛砸向地面中央偏左）
function divePos(u) {
  const m = 1 - u;
  return {
    x: m * m * 18 + 2 * m * u * (-85) + u * u * 0,
    y: m * m * (-145) + 2 * m * u * (-35) + u * u * 238,
  };
}

function shake(t) {
  let amp = 0;
  if (t >= flipStart + 0.04 && t < diveStart) amp = 2.6 * ramp(flipStart + 0.04, diveStart, t);
  if (t >= impactT && t < impactT + 0.28) amp = Math.max(amp, 16.5 * (1 - (t - impactT) / 0.28) ** 1.45);
  else if (t >= diveStart && t < impactT) amp = Math.max(amp, 3.8 * ramp(diveStart, impactT, t));
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.6 + Math.cos(t * 412 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 236 + 1.1) * 0.62 + Math.sin(t * 348 + 2.0) * 0.38) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const bg = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(bg, 'stop', { offset: 0, 'stop-color': '#260c07', 'stop-opacity': 0.9 });
  add(bg, 'stop', { offset: 0.55, 'stop-color': '#3f1708', 'stop-opacity': 0.84 });
  add(bg, 'stop', { offset: 1, 'stop-color': '#180705', 'stop-opacity': 0.96 });

  const stone = add(defs, 'radialGradient', { id: `${prefix}-stone`, cx: 0.46, cy: 0.42, r: 0.6 });
  add(stone, 'stop', { offset: 0, 'stop-color': sub });
  add(stone, 'stop', { offset: 0.32, 'stop-color': '#d97a26' });
  add(stone, 'stop', { offset: 0.68, 'stop-color': '#783412' });
  add(stone, 'stop', { offset: 1, 'stop-color': '#2b1008' });

  const reverse = add(defs, 'radialGradient', { id: `${prefix}-rev`, cx: 0.5, cy: 0.5, r: 0.55 });
  add(reverse, 'stop', { offset: 0, 'stop-color': '#FFFFFF' });
  add(reverse, 'stop', { offset: 0.35, 'stop-color': sub });
  add(reverse, 'stop', { offset: 0.72, 'stop-color': main });
  add(reverse, 'stop', { offset: 1, 'stop-color': '#4f1206' });

  const solarHalo = add(defs, 'radialGradient', { id: `${prefix}-halo`, cx: 0.5, cy: 0.36, r: 0.62 });
  add(solarHalo, 'stop', { offset: 0, 'stop-color': sub, 'stop-opacity': 0.65 });
  add(solarHalo, 'stop', { offset: 0.42, 'stop-color': main, 'stop-opacity': 0.32 });
  add(solarHalo, 'stop', { offset: 1, 'stop-color': main, 'stop-opacity': 0 });

  return {
    bg: `url(#${prefix}-bg)`,
    stone: `url(#${prefix}-stone)`,
    reverse: `url(#${prefix}-rev)`,
    solarHalo: `url(#${prefix}-halo)`,
  };
}

// 精雕阿兹特克太阳历石（正面雕刻纹样 + 背面熔金符阵）
function makeSunStoneDisc(fx, parent, paints, main, sub) {
  const { group, add, path } = fx;
  const g = group(parent);

  // 正面
  const obverse = group(g);
  add(obverse, 'circle', { r: 162, fill: paints.stone, stroke: sub, 'stroke-width': 4 });
  add(obverse, 'circle', { r: 146, stroke: main, 'stroke-width': 2.5, 'stroke-dasharray': '12 6' });
  add(obverse, 'circle', { r: 118, stroke: sub, 'stroke-width': 2.2, opacity: 0.9 });
  add(obverse, 'circle', { r: 82, fill: '#471b0b', stroke: sub, 'stroke-width': 2.2 });
  // 8 大三角太阳光芒指针
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    const grp = group(obverse, `rotate(${(a * 180) / Math.PI})`);
    path(grp, 'M-16 -122 L0 -160 L16 -122 Z', { fill: i % 2 === 0 ? sub : main, stroke: '#3d1507', 'stroke-width': 1.4 });
  }
  // 20 节历法雕格
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20;
    path(obverse, `M${Math.cos(a) * 86} ${Math.sin(a) * 86} L${Math.cos(a) * 116} ${Math.sin(a) * 116}`, {
      stroke: sub, 'stroke-width': 1.8, opacity: 0.85,
    });
  }
  // 四象限 Ollin 运动纹章
  for (let i = 0; i < 4; i++) {
    const a = 45 + i * 90;
    const qg = group(obverse, `rotate(${a})`);
    add(qg, 'rect', { x: -16, y: -66, width: 32, height: 22, rx: 3, fill: '#6b270d', stroke: sub, 'stroke-width': 1.6 });
  }
  // 中央太阳神面具剪影
  add(obverse, 'circle', { r: 34, fill: '#2e1007', stroke: sub, 'stroke-width': 2.4 });
  path(obverse, 'M-18 -8 H-6 M6 -8 H18 M-12 10 Q0 22 12 10 M-5 2 L0 -12 L5 2', {
    stroke: sub, 'stroke-width': 2.4, 'stroke-linecap': 'round',
  });

  // 背面（翻面后绽放的灼白太阳核心印）
  const rev = group(g);
  add(rev, 'circle', { r: 162, fill: paints.reverse, stroke: '#FFFFFF', 'stroke-width': 5 });
  add(rev, 'circle', { r: 128, stroke: '#FFF7D6', 'stroke-width': 3, 'stroke-dasharray': '20 10' });
  for (let i = 0; i < 12; i++) {
    const a = (i * 30);
    const rg = group(rev, `rotate(${a})`);
    path(rg, 'M-8 -44 L0 -150 L8 -44 Z', { fill: '#FFFFFF', opacity: 0.72 });
  }
  add(rev, 'circle', { r: 42, fill: '#FFFFFF', stroke: main, 'stroke-width': 3 });

  return { g, obverse, rev };
}

function drawSunStone(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `quetzalcoatl_piedra_del_sol-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(77077);

  const world = group(scene);

  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });
  const halo = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.solarHalo, opacity: 0 });

  // 地面历石余印（撞击后冷却发光）
  const imprint = group(world, 'translate(0 250)');
  add(imprint, 'ellipse', { rx: 320, ry: 58, stroke: main, 'stroke-width': 3, opacity: 0.9 });
  add(imprint, 'ellipse', { rx: 230, ry: 42, stroke: sub, 'stroke-width': 2, 'stroke-dasharray': '16 8', opacity: 0.85 });
  add(imprint, 'ellipse', { rx: 120, ry: 22, fill: main, opacity: 0.45 });
  imprint.setAttribute('opacity', 0);

  // 英雄主体：太阳历石圆盘
  const discLayer = group(world);
  const disc = makeSunStoneDisc(fx, discLayer, paints, main, sub);

  // 翻面锐利太阳星芒
  const flipGlint = glint(world, 18, -145, 42, '#FFFFFF');
  flipGlint.setAttribute('opacity', 0);

  // 火羽阵列（贴合俯冲轨迹飞坠的羽蛇炎羽！）
  const feathers = Array.from({ length: 34 }, (_, i) => {
    const lane = (i / 33) - 0.5;
    const g = group(world);
    path(g, 'M0 -18 C8 -8 9 10 0 22 C-9 10 -8 -8 0 -18 Z', {
      fill: i % 3 === 0 ? sub : main, stroke: '#FFF9D8', 'stroke-width': 0.9, opacity: 0.95,
    });
    path(g, 'M0 -14 V18', { stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.85 });
    g.setAttribute('opacity', 0);
    return {
      g,
      offsetU: rand() * 0.45,
      lateral: lane * 115 + (rand() - 0.5) * 24,
      scale: 0.72 + rand() * 0.88,
      wobble: rand() * tau,
    };
  });

  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFF0B8', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.14, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.94);
    halo.setAttribute('opacity', env * (0.45 + 0.55 * pulse(t, 0.30, 0.46, 0.66, 0.88)));

    // 太阳历石：升起旋转 → 3D 翻面（cos(theta) 缩放 Y 轴） → 俯冲砸落 → 崩散留印
    const appear = easeOutCubic(ramp(0.08, 0.28, t));
    const exit = ramp(0.70, 0.86, t);
    let dx = 18;
    let dy = lerp(-260, -145, appear);
    let sc = lerp(0.55, 0.92, appear);
    let flipCos = 1;
    let spin = t * 88;

    if (t >= flipStart && t <= flipEnd) {
      const fu = clamp((t - flipStart) / (flipEnd - flipStart));
      flipCos = Math.cos(fu * Math.PI); // +1 正面 → 0 侧面刃光 → -1 背面
    } else if (t > flipEnd) {
      flipCos = -1;
    }

    if (t >= diveStart && t <= impactT) {
      const du = easeInCubic((t - diveStart) / (impactT - diveStart));
      const p = divePos(du);
      dx = p.x; dy = p.y;
      sc = lerp(0.92, 1.24, du);
      spin = t * 180;
      flipCos = -Math.max(0.32, Math.abs(Math.cos(du * Math.PI * 0.65)));
    } else if (t > impactT) {
      dx = 0; dy = 238;
      sc = lerp(1.24, 1.55, easeOutCubic(ramp(impactT, 0.82, t)));
      flipCos = -0.3;
    }

    const sy = Math.max(0.04, Math.abs(flipCos)) * sc;
    const isRev = flipCos < 0;
    const discOp = ramp(0.08, 0.18, t) * (1 - exit);
    put(disc.g, `translate(${dx.toFixed(1)} ${dy.toFixed(1)}) scale(${sc.toFixed(3)} ${sy.toFixed(3)}) rotate(${spin.toFixed(1)})`, discOp);
    disc.obverse.setAttribute('opacity', isRev ? 0 : 1);
    disc.rev.setAttribute('opacity', isRev ? 1 : 0);

    // 翻面侧刃一瞬强闪
    const edgeT = (flipStart + flipEnd) * 0.5;
    const fg = pulse(t, edgeT - 0.04, edgeT, edgeT + 0.02, edgeT + 0.08);
    put(flipGlint, `translate(18 -145) scale(${lerp(0.3, 2.8, fg)}) rotate(${t * 80})`, fg);

    // 火羽贴着俯冲轨迹疾坠！
    feathers.forEach((f) => {
      const start = diveStart - 0.06 + f.offsetU * 0.16;
      const q = (t - start) / 0.30;
      if (q <= 0 || q >= 1.15) { f.g.setAttribute('opacity', 0); return; }
      const u = clamp(q);
      const p = divePos(u);
      const pNext = divePos(Math.min(1, u + 0.03));
      const ang = (Math.atan2(pNext.y - p.y, pNext.x - p.x) * 180) / Math.PI + 90;
      const lat = f.lateral * (0.65 + 0.55 * (1 - Math.abs(u - 0.5))) + Math.sin(t * 22 + f.wobble) * 8;
      const op = ramp(0, 0.12, q) * (1 - ramp(0.88, 1.15, q));
      put(f.g, `translate(${(p.x + lat).toFixed(1)} ${(p.y - (1 - u) * 35).toFixed(1)}) rotate(${ang.toFixed(1)}) scale(${f.scale.toFixed(2)})`, op);
    });

    // 撞击后的地面历石余印
    const impOp = pulse(t, impactT - 0.02, impactT + 0.06, 0.84, 0.98);
    const impSc = lerp(0.55, 1.18, easeOutCubic(clamp((t - impactT) / 0.25)));
    put(imprint, `translate(0 250) scale(${impSc.toFixed(3)})`, impOp);

    const fp = pulse(t, impactT, impactT + 0.015, impactT + 0.03, impactT + 0.08);
    flash.setAttribute('opacity', fp * 0.42);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.16, 0.86, 1.0);

    // 俯冲轨迹火焰拖尾弧
    if (t >= diveStart - 0.02 && t <= impactT + 0.18) {
      const headU = clamp((t - diveStart) / (impactT - diveStart));
      const fade = 1 - ramp(impactT + 0.02, impactT + 0.20, t);
      front.save();
      front.lineCap = 'round';
      front.beginPath();
      for (let i = 0; i <= 24; i++) {
        const p = divePos(lerp(Math.max(0, headU - 0.8), headU, i / 24));
        if (i === 0) front.moveTo(p.x, p.y); else front.lineTo(p.x, p.y);
      }
      front.strokeStyle = main;
      front.lineWidth = 72 * fade;
      front.globalAlpha = 0.46 * fade;
      front.stroke();

      front.strokeStyle = sub;
      front.lineWidth = 30 * fade;
      front.globalAlpha = 0.78 * fade;
      front.stroke();

      front.strokeStyle = '#FFFFFF';
      front.lineWidth = 10 * fade;
      front.globalAlpha = 0.94 * fade;
      front.stroke();
      front.restore();
    }

    // 撞击太阳爆发
    const iAge = (t - impactT) / 0.30;
    if (iAge > 0 && iAge < 1) {
      const k = easeOutCubic(iAge);
      const fade = (1 - iAge) ** 1.3;
      light(front, 0, 225, 160 + k * 280, 120 + k * 140, fade * 0.96, true);
      light(back, 0, 210, 240 + k * 340, 160 + k * 160, fade * 0.65, false);
      arc(front, 0, 245, 70 + k * 520, 18 + k * 92, 0, tau, '#FFFFFF', 4.6 * fade, fade);
      arc(front, 0, 240, 45 + k * 380, 12 + k * 64, 0, tau, sub, 3.2 * fade, fade * 0.92);
    }

    // 炽热火星与金羽残光
    const count = Math.min(pool.length, 260);
    for (let i = 0; i < count; i++) {
      const p = pool[i];
      if (t >= impactT) {
        const q = (t - impactT) / 0.38;
        if (q < 1) {
          const r = easeOutCubic(q) * (120 + p.w * 420);
          const x = p.c * r;
          const y = 240 - Math.abs(p.s) * r * 0.72 + q * q * 95;
          spark(x, y, -p.c * 14, p.s * 12, 1.2 + p.z * 2.2, (1 - q) * 0.92, i % 2 === 0);
        }
      } else {
        const x = (p.u - 0.5) * 1180;
        const y = 320 - ((t * 0.9 + p.w) % 1) * 640;
        spark(x, y, 0, 14 + p.z * 16, 0.9 + p.z * 1.4, env * 0.55, i % 3 === 0);
      }
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
