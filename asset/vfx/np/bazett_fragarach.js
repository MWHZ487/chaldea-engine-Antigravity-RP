import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 巴泽特 · 斩抉战神之剑（Fragarach）
// 5.4s 五拍编排：银色光球蓄压对峙敌方光波 → 逆时针时间卢恩环 → 时间逆流碎裂敌波定格 → 金红尖锥逆向贯穿全屏拉出音爆十字 → 逆因果细痕消散
const defaults = {
  id: 'bazett_fragarach',
  mainColor: '#FFD145',
  subColor: '#FF2E55',
  durationMs: 5400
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
  return playTemplate(container, opts, defaults, drawFragarach);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.51) {
    amp = 2.8 * ramp(0.44, 0.51, t);
  } else if (t >= 0.51 && t < 0.72) {
    amp = 21.0 * (1 - (t - 0.51) / 0.21) ** 1.5;
  } else if (t >= 0.72 && t < 0.85) {
    amp = 3.2 * (1 - ramp(0.72, 0.85, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 270) * 0.5 + Math.cos(t * 425 + 0.3) * 0.5) * amp * 1.25,
    sy: (Math.cos(t * 310 + 0.9) * 0.55 + Math.sin(t * 465 + 1.4) * 0.45) * amp * 0.82
  };
}

function drawFragarach(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const rand = randomSource((opts.seed ?? 8217) ^ 0xF4A6);

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '26%', cy: '50%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3E0B1A', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#18050D', 'stop-opacity': 0.96 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#050104', 'stop-opacity': 0.98 });

  // 逆因果尖锥光带渐变
  const spearGrad = add(defs, 'linearGradient', { id: `${prefix}-spear`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(spearGrad, 'stop', { offset: '0%', 'stop-color': sub, 'stop-opacity': 0 });
  add(spearGrad, 'stop', { offset: '28%', 'stop-color': sub, 'stop-opacity': 0.92 });
  add(spearGrad, 'stop', { offset: '66%', 'stop-color': main, 'stop-opacity': 0.98 });
  add(spearGrad, 'stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  const orbX = -320;
  const clashX = 90;

  // 敌方袭来的暗红紫光波（将在 Beat 3 碎裂倒流）
  const enemyWave = group(root);
  const enemyCone = path(enemyWave, 'M690 -240 L-120 -36 L-120 36 L690 240 Z', {
    fill: '#581248', stroke: '#FF4E8A', 'stroke-width': 4.5, opacity: 0.85
  });
  const enemyFront = add(enemyWave, 'ellipse', { cx: -120, cy: 0, rx: 46, ry: 120, fill: '#FF3878', opacity: 0.72 });

  // 银色小光球悬停蓄压 + 逆时针时钟卢恩环
  const orbGroup = group(root, `translate(${orbX} 0)`);
  const orbHalo = halo(orbGroup, 130, 130, 0);
  const timeRings = [148, 108, 74].map((r, i) => add(orbGroup, 'circle', {
    r, stroke: i === 1 ? main : (i === 0 ? sub : '#FFFFFF'),
    'stroke-width': i === 0 ? 2.4 : 1.8,
    'stroke-dasharray': i === 0 ? '26 12' : (i === 1 ? '10 8' : 'none'), opacity: 0
  }));
  // 银色小光球本体
  add(orbGroup, 'circle', { r: 22, fill: '#FFFFFF', stroke: '#D4E4FF', 'stroke-width': 4 });
  const orbGlint = glint(orbGroup, 0, 0, 1, main);
  orbGlint.setAttribute('opacity', 0);

  // Beat 4: 金红逆因果尖锥贯穿全屏
  const fragGroup = group(root);
  const tailRibbon = path(fragGroup, `M${orbX} -18 L690 -7 L690 7 L${orbX} 18 Z`, {
    fill: `url(#${prefix}-spear)`, opacity: 0
  });
  const outerBeam = add(fragGroup, 'rect', { x: -720, y: -64, width: 1440, height: 128, fill: sub, opacity: 0 });
  const midBeam = add(fragGroup, 'rect', { x: -720, y: -32, width: 1440, height: 64, fill: main, opacity: 0 });
  const coreBeam = add(fragGroup, 'rect', { x: -720, y: -12, width: 1440, height: 24, fill: '#FFFFFF', opacity: 0 });

  // 音爆尖锥环
  const shockCones = Array.from({ length: 5 }, (_, i) => add(root, 'ellipse', {
    cx: clashX, cy: 0, rx: 18, ry: 95,
    stroke: i % 2 === 0 ? '#FFFFFF' : main, 'stroke-width': i === 0 ? 6 : 3, opacity: 0
  }));

  // 音爆十字光芒（撞击中心）
  const crossGroup = group(root, `translate(${clashX} 0)`);
  const crossV = add(crossGroup, 'rect', { x: -16, y: -380, width: 32, height: 760, fill: sub, opacity: 0 });
  const crossVCore = add(crossGroup, 'rect', { x: -5, y: -380, width: 10, height: 760, fill: '#FFFFFF', opacity: 0 });
  const crossStar = glint(crossGroup, 0, 0, 1, '#FFFFFF');
  crossStar.setAttribute('opacity', 0);

  // Beat 5: 逆因果细痕
  const needle = add(root, 'line', { x1: -720, y1: 0, x2: 720, y2: 0, stroke: main, 'stroke-width': 2.6, opacity: 0 });

  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF2DC', opacity: 0 });

  // 确定性敌波碎裂碎片（Canvas 2D）
  const waveShards = Array.from({ length: 58 }, (_, i) => ({
    x: clashX + (rand() - 0.35) * 440,
    y: (rand() - 0.5) * 260,
    vx: 160 + rand() * 520,
    vy: (rand() - 0.5) * 420,
    size: 12 + rand() * 26,
    rot0: rand() * tau,
    spin: (rand() - 0.5) * 14,
    crimson: i % 3 === 0
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.setTransform(back.getTransform().translate(sx, sy));
    front.setTransform(front.getTransform().translate(sx, sy));

    bg.setAttribute('opacity', pulse(t, 0.0, 0.12, 0.86, 1.0).toFixed(3));

    // 敌方光波推进 → 时间逆流微退并消失
    const waveAdv = easeOutCubic(ramp(0.06, 0.42, t));
    const waveRetreat = ramp(0.44, 0.51, t) * 48;
    const waveX = lerp(460, 0, waveAdv) + waveRetreat;
    const waveOp = pulse(t, 0.06, 0.16, 0.49, 0.54);
    put(enemyWave, `translate(${waveX.toFixed(1)} 0)`, waveOp.toFixed(3));
    enemyCone.setAttribute('opacity', (waveOp * 0.82).toFixed(2));
    enemyFront.setAttribute('opacity', (waveOp * 0.72).toFixed(2));

    // 银色小光球与逆时针时钟环
    const orbOp = pulse(t, 0.04, 0.16, 0.50, 0.55);
    const orbTrem = t >= 0.42 && t < 0.505 ? Math.sin(t * 390) * 3.0 : 0;
    put(orbGroup, `translate(${(orbX + orbTrem).toFixed(1)} 0)`, orbOp.toFixed(3));
    orbHalo.setAttribute('opacity', (orbOp * 0.88).toFixed(2));
    timeRings.forEach((c, i) => {
      c.setAttribute('opacity', (orbOp * 0.92).toFixed(2));
      const dir = i % 2 === 0 ? -1 : 1;
      const sc = lerp(1.38, 0.55, ramp(0.18, 0.49, t));
      c.setAttribute('transform', `scale(${sc.toFixed(3)}) rotate(${(dir * t * (280 + i * 140)).toFixed(1)})`);
    });
    put(orbGlint, `scale(${(lerp(0.2, 1.9, ramp(0.40, 0.50, t)) * 96).toFixed(1)})`, pulse(t, 0.42, 0.49, 0.52, 0.56).toFixed(2));

    // Beat 4: 逆因果金红尖锥贯穿全屏
    const fireOp = pulse(t, 0.51, 0.535, 0.72, 0.86);
    if (fireOp > 0.01) {
      const syBeam = lerp(1.35, 0.14, ramp(0.58, 0.86, t));
      tailRibbon.setAttribute('opacity', (fireOp * 0.96).toFixed(2));
      outerBeam.setAttribute('opacity', (fireOp * 0.52).toFixed(2));
      outerBeam.setAttribute('transform', `scale(1 ${(syBeam * 1.4).toFixed(3)})`);
      midBeam.setAttribute('opacity', (fireOp * 0.9).toFixed(2));
      midBeam.setAttribute('transform', `scale(1 ${syBeam.toFixed(3)})`);
      coreBeam.setAttribute('opacity', (fireOp * 0.98).toFixed(2));
      coreBeam.setAttribute('transform', `scale(1 ${(syBeam * 0.82).toFixed(3)})`);

      light(back, clashX, 0, 520 * fireOp, 200 * fireOp, fireOp * 0.52, false);
      light(front, clashX, 0, 320 * fireOp, 180 * fireOp, fireOp * 0.85, true);
    } else {
      tailRibbon.setAttribute('opacity', 0);
      outerBeam.setAttribute('opacity', 0);
      midBeam.setAttribute('opacity', 0);
      coreBeam.setAttribute('opacity', 0);
    }

    // 音爆十字与锥环
    const crossOp = pulse(t, 0.512, 0.54, 0.68, 0.82);
    crossV.setAttribute('opacity', (crossOp * 0.72).toFixed(2));
    crossVCore.setAttribute('opacity', (crossOp * 0.95).toFixed(2));
    put(crossStar, `scale(${(lerp(0.5, 2.2, crossOp) * 185).toFixed(1)})`, crossOp.toFixed(2));

    shockCones.forEach((c, i) => {
      const q = (t - 0.515 - i * 0.032) / 0.24;
      if (q <= 0 || q >= 1) {
        c.setAttribute('opacity', 0);
        return;
      }
      const cx = lerp(orbX, 560, i * 0.22 + 0.14);
      c.setAttribute('cx', cx.toFixed(1));
      c.setAttribute('rx', (14 + 34 * easeOutCubic(q)).toFixed(1));
      c.setAttribute('ry', (48 + 205 * easeOutCubic(q)).toFixed(1));
      c.setAttribute('opacity', ((1 - q) * 0.92).toFixed(2));
    });

    flash.setAttribute('opacity', t >= 0.508 && t < 0.546 ? (0.82 * (1 - (t - 0.508) / 0.038)).toFixed(2) : 0);
    needle.setAttribute('opacity', (pulse(t, 0.78, 0.84, 0.94, 1.0) * 0.88).toFixed(2));

    // Canvas 2D: 敌波碎裂碎片向右侧炸飞
    if (t >= 0.44 && t < 0.86) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      waveShards.forEach((sh) => {
        const q = (t - 0.44) / 0.42;
        if (q <= 0 || q >= 1) return;
        const burst = t >= 0.51 ? easeOutCubic((t - 0.51) / 0.35) : 0;
        const px = sh.x + sh.vx * burst;
        const py = sh.y + sh.vy * burst;
        front.save();
        front.translate(px, py);
        front.rotate(sh.rot0 + sh.spin * burst);
        front.globalAlpha = (1 - ramp(0.55, 1.0, q)) * 0.9;
        front.fillStyle = sh.crimson ? '#FF4E8A' : '#3C0A30';
        front.strokeStyle = main;
        front.lineWidth = 1.2;
        front.beginPath();
        front.moveTo(-sh.size * 0.5, -sh.size * 0.3);
        front.lineTo(sh.size * 0.6, 0);
        front.lineTo(-sh.size * 0.2, sh.size * 0.42);
        front.closePath();
        front.fill();
        front.stroke();
        front.restore();
      });
      front.restore();
    }

    // 逆因果高速星尘
    if (t >= 0.51 && t < 0.86) {
      const spAmt = pulse(t, 0.51, 0.55, 0.72, 0.86);
      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const x = orbX + ((t - 0.51) * 2400 + p.u * 980) % 1080;
        const y = (p.v - 0.5) * 260 * (0.2 + p.w * 0.9);
        spark(x, y, -88 - p.w * 72, (p.z - 0.5) * 18, 1.2 + p.z * 2.2, spAmt * 0.88, i % 2 === 0);
      }
    }
  });
}
