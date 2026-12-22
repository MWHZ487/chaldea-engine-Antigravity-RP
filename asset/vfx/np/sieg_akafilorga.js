import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 030 · 齐格 · 幻想大剑·龙血继承（Balmung / Sieg）
// 5.4s 龙血继承剑刃演出：以折角鳞片拼出刃形光带
// 1. 0.00–0.20 心核觉醒：靛暗空间浮现微弱人造人令咒心核与金青脉络。
// 2. 0.20–0.42 折角鳞片拼刃：数十枚带金边棱角的青蓝龙鳞自四方疾飞咬合，逐段拼出完整大剑形折角光带。
// 3. 0.42–0.50 心跳传递：一道淡金龙血脉动自剑柄沿鳞缝逐格点燃至剑尖，伴随细微震颤与星芒锁定。
// 4. 0.50–0.78 继承挥斩：拼合的鳞片刃带爆燃苍青金辉斜切全屏，外层鳞片短暂张翼化作折角光尾，锁步震屏。
// 5. 0.78–1.00 散鳞化烬：光带解构为飘升的半透明青金多边形鳞片，残留一道极细金色心脉裂线。

const defaults = {
  id: 'sieg_akafilorga',
  mainColor: '#48D4FF',
  subColor: '#FFF1A8',
  durationMs: 5400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutBack = (x) => {
  const u = clamp(x);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSiegBalmung);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.43 && t < 0.50) amp = 1.8 * ramp(0.43, 0.50, t);
  else if (t >= 0.50 && t < 0.69) amp = 14 * (1 - (t - 0.50) / 0.19) ** 1.4;
  else if (t >= 0.69 && t < 0.78) amp = 2.6 * (1 - (t - 0.69) / 0.09);
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 286) * 0.6 + Math.sin(t * 442 + 1.1) * 0.4) * amp,
    sy: (Math.cos(t * 238 + 0.6) * 0.55 + Math.sin(t * 379 + 2.0) * 0.45) * amp
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const mkGrad = (name, tag, attrs, stops) => {
    const id = `${prefix}-${name}`;
    const g = add(defs, tag, { id, ...attrs });
    for (const [offset, color, opacity = 1] of stops) {
      add(g, 'stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
    }
    return `url(#${id})`;
  };
  return {
    bg: mkGrad('bg', 'radialGradient', { cx: '45%', cy: '56%', r: '88%' }, [
      [0, '#0E2E4A', 0.90],
      [0.45, '#071628', 0.90],
      [1, '#02060E', 0.95]
    ]),
    scaleCyan: mkGrad('sc-c', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
      [0, '#E8FCFF'],
      [0.32, main],
      [0.78, '#0D4A78'],
      [1, '#051A2E']
    ]),
    scaleGold: mkGrad('sc-g', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
      [0, '#FFFFFF'],
      [0.42, sub],
      [0.85, '#48B8E8'],
      [1, '#0B3554']
    ]),
    coreRibbon: mkGrad('rib', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, sub, 0],
      [0.18, sub, 0.85],
      [0.52, '#FFFFFF', 1],
      [0.85, main, 0.92],
      [1, main, 0]
    ])
  };
}

// 折角鳞片 SVG 形状（尖锐菱形六边切面，带高亮金青折棱）
function makeScaleElement(fx, parent, paints, size, isUpper, idx) {
  const { group, path } = fx;
  const g = group(parent);
  const w = size * 1.18;
  const h = size * 0.56;
  // 折角外廓
  const pts = isUpper
    ? `M${-w} ${h * 0.25} L${-w * 0.15} ${-h} L${w} ${-h * 0.15} L${w * 0.15} ${h * 0.45} Z`
    : `M${-w} ${-h * 0.25} L${-w * 0.15} ${h} L${w} ${h * 0.15} L${w * 0.15} ${-h * 0.45} Z`;
  const fill = idx % 3 === 0 ? paints.scaleGold : paints.scaleCyan;
  const body = path(g, pts, {
    fill,
    stroke: idx % 2 === 0 ? '#FFF1A8' : '#E8FCFF',
    'stroke-width': 1.25,
    'stroke-linejoin': 'miter'
  });
  // 内部折角脊线
  const ridge = path(g, isUpper ? `M${-w * 0.72} ${h * 0.08} L${w * 0.65} ${-h * 0.24}` : `M${-w * 0.72} ${-h * 0.08} L${w * 0.65} ${h * 0.24}`, {
    stroke: '#FFFFFF',
    'stroke-width': 1.0,
    opacity: 0.85
  });
  return { g, body, ridge };
}

function drawSiegBalmung(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.bg, opacity: 0 });

  // 心核与齐格风格三道锐利契约印环
  const heart = group(root);
  put(heart, 'translate(-355 120)');
  halo(heart, 130, 130, 0.55);
  add(heart, 'circle', { r: 62, stroke: sub, 'stroke-width': 1.8, opacity: 0.85 });
  add(heart, 'circle', { r: 84, stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '12 8', opacity: 0.72 });
  // 简洁人造人龙心三棱几何印
  path(heart, 'M0 -52 L16 -12 L52 -8 L12 10 L0 54 L-12 10 L-52 -8 L-16 -12 Z', {
    stroke: sub, 'stroke-width': 1.6, fill: 'rgba(255,241,168,0.08)'
  });

  // 刃形光带主轴组（从左下 -390,145 斜指右上 +480,-165）
  const bladeAxis = group(root);
  const ribbonCore = path(bladeAxis, 'M-44 0 L840 0', {
    stroke: paints.coreRibbon, 'stroke-width': 16, 'stroke-linecap': 'round', opacity: 0
  });
  const ribbonEdge = path(bladeAxis, 'M-30 0 L895 0', {
    stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-linecap': 'round', opacity: 0
  });
  const goldSeam = path(bladeAxis, 'M-20 0 L860 0', {
    stroke: sub, 'stroke-width': 6.5, 'stroke-linecap': 'round', 'stroke-dasharray': '90 1200', opacity: 0
  });

  // 确定性构建 24 枚上下交错折角鳞片（拼出巨大宽刃轮廓！）
  const rand = randomSource((opts.seed ?? 30) + 409);
  const scaleCount = 13;
  const scales = [];
  for (let i = 0; i < scaleCount; i++) {
    const f = i / (scaleCount - 1);
    const tx = lerp(18, 790, f);
    // 剑刃宽窄包络：护手附近宽，中段微收再展，尖端急收
    const halfSpan = f < 0.14 ? lerp(58, 42, f / 0.14) : f > 0.8 ? lerp(42, 6, (f - 0.8) / 0.2) : 44 + 8 * Math.sin(f * Math.PI);
    const size = lerp(38, 22, f * 0.55) * (f > 0.86 ? 0.72 : 1);
    for (const side of [-1, 1]) {
      const idx = i * 2 + (side > 0 ? 1 : 0);
      const el = makeScaleElement(fx, bladeAxis, paints, size, side < 0, idx);
      scales.push({
        ...el,
        idx,
        f,
        tx,
        ty: side * halfSpan * 0.74,
        side,
        startX: tx + (rand() - 0.5) * 420,
        startY: side * (220 + rand() * 210),
        startRot: (rand() - 0.5) * 160,
        assembleAt: 0.16 + f * 0.22 + (side > 0 ? 0.015 : 0),
        fanY: side * (48 + f * 72 + rand() * 28),
        fanRot: side * (16 + rand() * 24),
        driftVx: (rand() - 0.25) * 260,
        driftVy: -90 - rand() * 220
      });
    }
  }

  const tipGlint = glint(bladeAxis, 845, 0, 145, '#FFFFFF');
  const hiltGlint = glint(bladeAxis, 0, 0, 118, sub);
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#F0FAFF', opacity: 0 });

  // 余韵斜向金色心脉裂线
  const scar = path(root, 'M-520 190 L580 -210', {
    stroke: paints.coreRibbon, 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0
  });

  const baseAngle = -19.8; // deg
  const baseOriginX = -355;
  const baseOriginY = 120;

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.87, 1);
    bg.setAttribute('opacity', env);

    // 心核呼吸与旋转
    const heartOp = pulse(t, 0.02, 0.16, 0.72, 0.90);
    const beat = 1 + 0.08 * Math.sin(t * 24) * ramp(0.12, 0.48, t);
    put(heart, `translate(${baseOriginX} ${baseOriginY}) rotate(${t * 36}) scale(${beat})`, heartOp * 0.9);

    // 剑轴本身：微抬 → 临界颤振 → 继承猛挥前贯
    const swing = easeOutCubic(clamp((t - 0.50) / 0.16));
    const tremor = (t >= 0.42 && t < 0.50) ? Math.sin(t * 160) * 1.4 : 0;
    const axisX = baseOriginX - 30 * swing;
    const axisY = baseOriginY + 12 * swing + tremor;
    const axisRot = baseAngle + lerp(6, -2, ramp(0.20, 0.48, t)) - 2 * swing;
    put(bladeAxis, `translate(${axisX} ${axisY}) rotate(${axisRot})`, env);

    // 逐枚折角鳞片动画：飞入咬合 → 心跳亮缝 → 挥斩张翼 → 解构升烬
    const firePow = pulse(t, 0.50, 0.535, 0.70, 0.80);
    const disperse = clamp((t - 0.74) / 0.24);
    const pulseWavePos = clamp((t - 0.41) / 0.09);

    for (const sc of scales) {
      const enter = easeOutBack(clamp((t - sc.assembleAt) / 0.12));
      const fanOut = pulse(t, 0.50, 0.56, 0.68, 0.78);
      const localBeat = Math.exp(-(((sc.f - pulseWavePos) * 7.5) ** 2)) * pulse(t, 0.41, 0.43, 0.49, 0.52);

      let x = lerp(sc.startX, sc.tx, enter);
      let y = lerp(sc.startY, sc.ty, enter) + sc.fanY * fanOut * 0.62;
      let rot = lerp(sc.startRot, sc.side * -9, enter) + sc.fanRot * fanOut;
      let s = lerp(0.4, 1.0, enter) * (1 + 0.18 * localBeat + 0.16 * firePow);

      if (disperse > 0) {
        const dEase = easeOutCubic(disperse);
        x += sc.driftVx * dEase;
        y += sc.driftVy * dEase;
        rot += sc.side * disperse * 75;
        s *= (1 - disperse * 0.45);
      }

      const op = ramp(sc.assembleAt - 0.02, sc.assembleAt + 0.05, t) * (1 - disperse);
      put(sc.g, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${s.toFixed(3)})`, op);
      sc.ridge.setAttribute('opacity', (0.65 + 0.35 * localBeat + 0.35 * firePow).toFixed(2));
    }

    // 剑脊连贯光带（鳞片拼满后点燃！）
    const ribOp = pulse(t, 0.36, 0.44, 0.71, 0.82);
    ribbonCore.setAttribute('opacity', ribOp * (0.45 + 0.55 * firePow));
    ribbonCore.setAttribute('stroke-width', (14 + 36 * firePow).toFixed(1));
    ribbonEdge.setAttribute('opacity', ribOp * 0.95);
    ribbonEdge.setAttribute('stroke-width', (2.6 + 6.4 * firePow).toFixed(1));

    // 心跳金线沿刃疾驰
    const seamOp = pulse(t, 0.41, 0.43, 0.49, 0.52);
    goldSeam.setAttribute('opacity', seamOp);
    goldSeam.setAttribute('stroke-dashoffset', lerp(90, -860, pulseWavePos).toFixed(1));

    // 剑柄与剑尖耀斑
    const hgOp = pulse(t, 0.40, 0.45, 0.56, 0.68);
    put(hiltGlint, `translate(0 0) scale(${lerp(0.2, 1.4, hgOp)}) rotate(${t * 38})`, hgOp);
    const tgOp = pulse(t, 0.49, 0.525, 0.68, 0.80);
    put(tipGlint, `translate(${lerp(820, 910, swing)} 0) scale(${lerp(0.3, 1.65, tgOp)}) rotate(${-t * 42})`, tgOp);

    flash.setAttribute('opacity', t >= 0.50 && t < 0.528 ? 0.5 * (1 - (t - 0.50) / 0.028) : 0);

    // 余韵裂线
    const scarOp = pulse(t, 0.72, 0.78, 0.90, 1.0);
    scar.setAttribute('opacity', scarOp * 0.88);
    scar.setAttribute('stroke-width', lerp(3.6, 1.0, ramp(0.78, 0.98, t)).toFixed(2));

    // Canvas 2D：挥斩折角光尾与金色脉冲火花
    if (firePow > 0.02) {
      front.save();
      front.translate(axisX, axisY);
      front.rotate((axisRot * Math.PI) / 180);
      // 折角鳞片外扩光带
      for (let k = 0; k < 7; k++) {
        const x = lerp(80, 940, (k / 6));
        const hw = (70 + k * 24) * firePow;
        front.strokeStyle = k % 2 === 0 ? sub : main;
        front.lineWidth = (3.4 - k * 0.28) * firePow;
        front.globalAlpha = firePow * 0.75;
        front.beginPath();
        front.moveTo(x - 65, -hw);
        front.lineTo(x + 30, 0);
        front.lineTo(x - 65, hw);
        front.stroke();
      }
      front.restore();

      const rad = (axisRot * Math.PI) / 180;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const dist = lerp(0, 1180, (p.u + t * 2.4) % 1);
        const offset = (p.v - 0.5) * (110 + dist * 0.14);
        const x = axisX + Math.cos(rad) * dist - Math.sin(rad) * offset;
        const y = axisY + Math.sin(rad) * dist + Math.cos(rad) * offset;
        spark(x, y, -Math.cos(rad) * (28 + p.w * 64), -Math.sin(rad) * (28 + p.w * 64), 1.0 + p.z * 2.1, firePow * 0.85, i % 3 === 0);
      }
    } else if (t < 0.50) {
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const r = lerp(340, 20, (p.u + t * 1.1) % 1);
        const x = baseOriginX + Math.cos(p.a) * r + lerp(0, 420, p.w * 0.75);
        const y = baseOriginY + Math.sin(p.a) * r * 0.65 - lerp(0, 160, p.w * 0.75);
        light(back, x, y, 2.8 + p.z * 5.2, 2.8 + p.z * 5.2, env * 0.38, p.v > 0.56);
      }
    } else {
      for (let i = 0; i < Math.floor(pool.length * 0.28); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1120;
        const y = (p.v - 0.5) * 520 - (t - 0.74) * 260 * (0.4 + p.w);
        light(back, x, y, 3.0 + p.z * 5.5, 3.0 + p.z * 5.5, scarOp * 0.45, p.v > 0.52);
      }
    }
  });
}
