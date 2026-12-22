import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 071 · 吉尔伽美什（Caster） · 王之号炮（Melammu Dingir）
// 视觉方向：射口整排向上开火，弧线越过城墙
const defaults = {
  id: 'gilgamesh_caster_melammu',
  mainColor: '#FFB830',
  subColor: '#7CE4FF',
  durationMs: 6200,
};

const tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutQuad = (x) => {
  const u = clamp(x);
  return u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2;
};
const put = (el, transform, opacity) => {
  if (transform !== null) el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawMelammu);
}

// 乌鲁克城墙后的炮门阵型：左中侧整排向上倾斜开火，抛物线高高越过右侧远方城墙
const CANNONS = [
  { x: -490, y: 175, ang: -64, delay: 0.00, tx: 300, ty: 215, peak: -250, scale: 0.78 },
  { x: -435, y: 162, ang: -62, delay: 0.025, tx: 355, ty: 212, peak: -278, scale: 0.86 },
  { x: -375, y: 148, ang: -60, delay: 0.05, tx: 410, ty: 210, peak: -298, scale: 0.94 },
  { x: -312, y: 136, ang: -58, delay: 0.075, tx: 465, ty: 208, peak: -310, scale: 1.02 },
  { x: -245, y: 128, ang: -56, delay: 0.10, tx: 525, ty: 214, peak: -318, scale: 1.08 },
  { x: -178, y: 132, ang: -54, delay: 0.125, tx: 560, ty: 222, peak: -295, scale: 1.02 },
  { x: -112, y: 140, ang: -52, delay: 0.15, tx: 590, ty: 226, peak: -268, scale: 0.95 },
  { x: -48,  y: 152, ang: -50, delay: 0.175, tx: 612, ty: 230, peak: -240, scale: 0.88 },
  { x: 14,   y: 166, ang: -48, delay: 0.20, tx: 628, ty: 235, peak: -212, scale: 0.80 },
];

const fireBase = 0.45;

// 二次贝塞尔点与切线计算（抛物线弹道）
function bezier(p0, p1, p2, u) {
  const m = 1 - u;
  return {
    x: m * m * p0.x + 2 * m * u * p1.x + u * u * p2.x,
    y: m * m * p0.y + 2 * m * u * p1.y + u * u * p2.y,
    dx: 2 * m * (p1.x - p0.x) + 2 * u * (p2.x - p1.x),
    dy: 2 * m * (p1.y - p0.y) + 2 * u * (p2.y - p1.y),
  };
}

function shake(t) {
  let amp = 0;
  if (t >= 0.39 && t < fireBase) {
    amp = 2.2 * ramp(0.39, fireBase, t);
  }
  for (let i = 0; i < CANNONS.length; i++) {
    const f0 = fireBase + CANNONS[i].delay * 0.55;
    if (t >= f0 && t < f0 + 0.08) {
      const k = 1 - (t - f0) / 0.08;
      amp = Math.max(amp, 7.5 * k * k);
    }
    const hit0 = f0 + 0.19;
    if (t >= hit0 && t < hit0 + 0.11) {
      const k = 1 - (t - hit0) / 0.11;
      amp = Math.max(amp, 9.2 * k * k);
    }
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 240) * 0.6 + Math.cos(t * 395 + 0.9) * 0.4) * amp,
    sy: (Math.cos(t * 212 + 1.4) * 0.65 + Math.sin(t * 332 + 0.5) * 0.35) * amp,
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');

  const sky = add(defs, 'linearGradient', { id: `${prefix}-sky`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(sky, 'stop', { offset: 0, 'stop-color': '#090b1d', 'stop-opacity': 0.92 });
  add(sky, 'stop', { offset: 0.45, 'stop-color': '#18142e', 'stop-opacity': 0.78 });
  add(sky, 'stop', { offset: 0.78, 'stop-color': '#3b241e', 'stop-opacity': 0.72 });
  add(sky, 'stop', { offset: 1, 'stop-color': '#1a1211', 'stop-opacity': 0.94 });

  const wallGrad = add(defs, 'linearGradient', { id: `${prefix}-wall`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(wallGrad, 'stop', { offset: 0, 'stop-color': '#4d3a24' });
  add(wallGrad, 'stop', { offset: 0.35, 'stop-color': '#2b1e16' });
  add(wallGrad, 'stop', { offset: 1, 'stop-color': '#0e0a0b' });

  const farWallGrad = add(defs, 'linearGradient', { id: `${prefix}-farwall`, x1: 0, y1: 0, x2: 0, y2: 1 });
  add(farWallGrad, 'stop', { offset: 0, 'stop-color': '#3b2c25', 'stop-opacity': 0.92 });
  add(farWallGrad, 'stop', { offset: 1, 'stop-color': '#140e12', 'stop-opacity': 0.98 });

  const portalGrad = add(defs, 'radialGradient', { id: `${prefix}-portal`, cx: 0.5, cy: 0.5, r: 0.5 });
  add(portalGrad, 'stop', { offset: 0, 'stop-color': '#fffbe8', 'stop-opacity': 1 });
  add(portalGrad, 'stop', { offset: 0.25, 'stop-color': sub, 'stop-opacity': 0.95 });
  add(portalGrad, 'stop', { offset: 0.58, 'stop-color': main, 'stop-opacity': 0.72 });
  add(portalGrad, 'stop', { offset: 1, 'stop-color': main, 'stop-opacity': 0 });

  const horizonGlow = add(defs, 'radialGradient', { id: `${prefix}-horizon`, cx: 0.5, cy: 0.82, r: 0.65 });
  add(horizonGlow, 'stop', { offset: 0, 'stop-color': main, 'stop-opacity': 0.55 });
  add(horizonGlow, 'stop', { offset: 0.45, 'stop-color': '#7a3b14', 'stop-opacity': 0.24 });
  add(horizonGlow, 'stop', { offset: 1, 'stop-color': '#090b1d', 'stop-opacity': 0 });

  return {
    sky: `url(#${prefix}-sky)`,
    wall: `url(#${prefix}-wall)`,
    farWall: `url(#${prefix}-farwall)`,
    portal: `url(#${prefix}-portal)`,
    horizon: `url(#${prefix}-horizon)`,
  };
}

function makeWallPath(yBase, xStart, xEnd, teethCount, toothH) {
  let d = `M${xStart} 390 L${xStart} ${yBase}`;
  const step = (xEnd - xStart) / teethCount;
  for (let i = 0; i < teethCount; i++) {
    const x0 = xStart + i * step;
    const x1 = x0 + step * 0.22;
    const x2 = x0 + step * 0.62;
    const x3 = x0 + step * 0.82;
    d += ` L${x1.toFixed(1)} ${yBase} L${x1.toFixed(1)} ${(yBase - toothH).toFixed(1)} L${x2.toFixed(1)} ${(yBase - toothH).toFixed(1)} L${x2.toFixed(1)} ${yBase} L${x3.toFixed(1)} ${yBase}`;
  }
  d += ` L${xEnd} ${yBase} L${xEnd} 390 Z`;
  return d;
}

function drawMelammu(fx) {
  const { scene, svg, add, group, path, glint, main, sub } = fx;
  const prefix = `gilgamesh_caster_melammu-${Math.random().toString(36).slice(2, 7)}`;
  const paints = buildDefs(svg, add, prefix, main, sub);
  const rand = randomSource(71071);

  const world = group(scene);

  // Beat 1: 黄昏天幕与乌鲁克地平光晕
  const bg = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });
  const glow = add(world, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.horizon, opacity: 0 });

  // 远景乌鲁克城墙与高塔轮廓（弹道必须越过它）
  const farGroup = group(world);
  path(farGroup,
    `M110 380 L110 212 L152 212 L152 178 L184 178 L184 148 L224 148 L224 178 L256 178 L256 212 ` +
    `L318 212 L318 194 L344 194 L344 212 L374 212 L374 194 L402 194 L402 212 ` +
    `L448 212 L448 164 L496 164 L496 138 L528 138 L528 164 L574 164 L574 202 L680 202 L680 380 Z`,
    { fill: paints.farWall, stroke: main, 'stroke-opacity': 0.28, 'stroke-width': 1.4 }
  );
  // 远墙金色楔形纹发光线
  path(farGroup, 'M184 186 H256 M318 228 H448 M496 176 H574 M140 248 H660', {
    stroke: main, 'stroke-width': 1.6, 'stroke-dasharray': '14 8 3 8', opacity: 0.48,
  });

  // 瞄准弧线预演轨迹（虚线，蓄力时锁定）
  const guideLayer = group(world);
  const guides = CANNONS.map((c) => {
    const p0 = { x: c.x, y: c.y };
    const p2 = { x: c.tx, y: c.ty };
    const p1 = { x: (c.x + c.tx) * 0.5 - 65, y: c.peak };
    const d = `M${p0.x} ${p0.y} Q${p1.x} ${p1.y} ${p2.x} ${p2.y}`;
    const el = path(guideLayer, d, {
      stroke: sub, 'stroke-width': 1.1, 'stroke-dasharray': '6 10', opacity: 0,
    });
    return { el, p0, p1, p2 };
  });

  // 近景主城墙垛口（炮门整齐部署在城墙上方）
  const nearWall = group(world);
  path(nearWall, makeWallPath(214, -700, 175, 16, 22), {
    fill: paints.wall, stroke: main, 'stroke-opacity': 0.42, 'stroke-width': 1.8,
  });
  // 城墙垛口上的神圣金线与砖石缝
  path(nearWall, 'M-680 236 H160 M-680 264 H155 M-680 298 H145', {
    stroke: main, 'stroke-width': 1.2, 'stroke-opacity': 0.25, 'stroke-dasharray': '28 12 6 12',
  });
  // 右下方矮护城堤
  path(nearWall, 'M140 244 L230 236 L340 248 L520 242 L700 260 L700 400 L120 400 Z', {
    fill: '#130e10', stroke: '#4d3622', 'stroke-width': 1.4,
  });

  // 炮门阵列：9 座王之号炮（Dingir 魔导砲口，苏美尔八芒星+青蓝魔纹）
  const cannonsLayer = group(world);
  const cannonEls = CANNONS.map((c, idx) => {
    const g = group(cannonsLayer);
    const halo = add(g, 'ellipse', { rx: 38, ry: 52, fill: paints.portal, opacity: 0.72 });
    // 八芒几何星框
    const sq1 = add(g, 'rect', {
      x: -24, y: -24, width: 48, height: 48,
      stroke: main, 'stroke-width': 2.2, fill: 'rgba(18,16,32,0.58)',
    });
    const sq2 = add(g, 'rect', {
      x: -24, y: -24, width: 48, height: 48, transform: 'rotate(45)',
      stroke: sub, 'stroke-width': 1.8, fill: 'none',
    });
    // 炮身射口（沿局部 +X 方向朝上倾斜）
    const barrel = group(g);
    path(barrel, 'M-8 -16 L24 -11 L34 -16 L34 16 L24 11 L-8 16 Z', {
      fill: '#231a15', stroke: main, 'stroke-width': 2,
    });
    path(barrel, 'M0 -8 L26 -6 L26 6 L0 8 Z', {
      fill: sub, opacity: 0.65,
    });
    const chargeRing = add(g, 'circle', {
      cx: 34, cy: 0, r: 24, stroke: sub, 'stroke-width': 2, 'stroke-dasharray': '10 6', opacity: 0,
    });
    const muzzleStar = glint(g, 34, 0, 18, '#FFFBE8');
    muzzleStar.setAttribute('opacity', 0);
    return { g, halo, sq1, sq2, barrel, chargeRing, muzzleStar, c, idx };
  });

  // 远端主旗舰十字星闪（Beat 3 张力蓄满）
  const apexFlash = glint(world, -245, 128, 38, '#FFFFFF');
  apexFlash.setAttribute('opacity', 0);

  // 碎金楔形粒子预生成
  const runes = Array.from({ length: 24 }, () => ({
    x: lerp(-580, 580, rand()),
    y: lerp(150, 320, rand()),
    vx: (rand() - 0.5) * 18,
    vy: -(35 + rand() * 85),
    s: 0.6 + rand() * 1.1,
    ph: rand() * tau,
  }));

  // 全屏瞬时开火闪光层
  const flash = add(world, 'rect', {
    x: -720, y: -420, width: 1440, height: 840, fill: '#FFF4CC', opacity: 0,
  });

  const updateSvg = (t) => {
    const sh = shake(t);
    put(world, `translate(${sh.sx.toFixed(2)} ${sh.sy.toFixed(2)})`);

    const env = pulse(t, 0.0, 0.14, 0.86, 1.0);
    bg.setAttribute('opacity', env * 0.94);
    glow.setAttribute('opacity', env * (0.45 + 0.55 * pulse(t, 0.42, 0.52, 0.72, 0.92)));

    // 城墙自下方升起稳固地平线
    const wallRise = easeOutCubic(ramp(0.03, 0.22, t));
    const wallExit = ramp(0.88, 1.0, t);
    put(farGroup, `translate(0 ${(1 - wallRise) * 120 + wallExit * 80})`, env * 0.95);
    put(nearWall, `translate(0 ${(1 - wallRise) * 160 + wallExit * 100})`, env);

    // 轨迹引导虚线（Beat 2–3 锁定，发射时迅速褪去）
    guides.forEach(({ el }, i) => {
      const a = pulse(t, 0.24 + i * 0.015, 0.36 + i * 0.015, 0.46 + i * 0.01, 0.56 + i * 0.01);
      el.setAttribute('opacity', a * 0.55);
    });

    // 9 座炮门展开、旋转蓄能、逐一后坐开火
    cannonEls.forEach(({ g, halo, sq1, sq2, barrel, chargeRing, muzzleStar, c }, i) => {
      const appear = easeOutCubic(ramp(0.14 + i * 0.018, 0.28 + i * 0.018, t));
      const exit = 1 - ramp(0.82 + i * 0.01, 0.95, t);
      const op = appear * exit;
      const fireT = fireBase + c.delay * 0.55;
      const recoil = Math.exp(-Math.max(0, (t - fireT) * 26)) * (t >= fireT ? 1 : 0);
      const rx = c.x - Math.cos(c.ang * Math.PI / 180) * recoil * 18;
      const ry = c.y - Math.sin(c.ang * Math.PI / 180) * recoil * 18;
      put(g, `translate(${rx.toFixed(1)} ${ry.toFixed(1)}) rotate(${c.ang}) scale(${(appear * c.scale).toFixed(3)})`, op);

      const spin = t * 90 + i * 25;
      sq1.setAttribute('transform', `rotate(${spin})`);
      sq2.setAttribute('transform', `rotate(${45 - spin * 1.15})`);

      const ch = pulse(t, 0.28 + i * 0.012, 0.42, fireT + 0.04, fireT + 0.14);
      const ringR = lerp(38, 12, easeOutCubic(ramp(0.28, fireT, t)));
      chargeRing.setAttribute('r', ringR.toFixed(1));
      chargeRing.setAttribute('opacity', ch * 0.95);
      halo.setAttribute('opacity', op * (0.42 + 0.55 * ch + 0.4 * recoil));
      put(barrel, `translate(${(-recoil * 8).toFixed(1)} 0)`);

      const mf = pulse(t, fireT - 0.005, fireT + 0.012, fireT + 0.05, fireT + 0.12);
      put(muzzleStar, `translate(34 0) scale(${lerp(0.4, 2.2, mf)}) rotate(${t * 140 + i})`, mf);
    });

    // Beat 3 张力锁定闪光
    const af = pulse(t, 0.40, 0.435, 0.45, 0.485);
    put(apexFlash, `translate(-245 128) scale(${lerp(0.3, 2.8, af)}) rotate(${t * 60})`, af);

    // 齐射首瞬闪白
    const fPeak = pulse(t, fireBase, fireBase + 0.01, fireBase + 0.02, fireBase + 0.045);
    flash.setAttribute('opacity', fPeak * 0.34);
  };

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => (t) => {
    const sh = shake(t);
    back.save();
    front.save();
    back.translate(sh.sx, sh.sy);
    front.translate(sh.sx, sh.sy);

    const env = pulse(t, 0.02, 0.15, 0.86, 1.0);

    // 炮门下方蓄能光柱（背层）
    for (let i = 0; i < CANNONS.length; i++) {
      const c = CANNONS[i];
      const chargeOp = pulse(t, 0.22 + i * 0.015, 0.40, 0.72, 0.88);
      if (chargeOp > 0.02) {
        light(back, c.x, c.y, 75 * c.scale, 55 * c.scale, chargeOp * 0.45, i % 2 === 0);
      }
    }

    // Beat 4: 抛物线炮击光弧越过城墙 + 炮口音爆环 + 远墙爆炸
    for (let i = 0; i < CANNONS.length; i++) {
      const c = CANNONS[i];
      const rad = (c.ang * Math.PI) / 180;
      const mx = c.x + Math.cos(rad) * 34 * c.scale;
      const my = c.y + Math.sin(rad) * 34 * c.scale;
      const p0 = { x: mx, y: my };
      const p2 = { x: c.tx, y: c.ty };
      const p1 = { x: (mx + c.tx) * 0.5 - 62, y: c.peak };
      const f0 = fireBase + c.delay * 0.55;
      const flightDur = 0.19;
      const u = clamp((t - f0) / flightDur);

      // 炮口冲击环
      const ringAge = (t - f0) / 0.10;
      if (ringAge > 0 && ringAge < 1) {
        front.save();
        front.translate(mx, my);
        front.rotate(rad);
        arc(front, 6 + ringAge * 36, 0, 10 + ringAge * 18, 22 + ringAge * 44, 0, tau, sub, 3.2 * (1 - ringAge), 1 - ringAge);
        arc(front, 2 + ringAge * 24, 0, 6 + ringAge * 12, 14 + ringAge * 28, 0, tau, '#FFFBE8', 2 * (1 - ringAge), (1 - ringAge) * 0.9);
        front.restore();
      }

      // 抛物线尾迹（发射后保留并渐渐消散）
      const trailFade = 1 - ramp(f0 + flightDur + 0.08, f0 + flightDur + 0.34, t);
      if (t >= f0 && trailFade > 0.01) {
        const headU = u;
        const tailU = Math.max(0, u - 0.52 - (1 - trailFade) * 0.25);
        const steps = 22;
        front.save();
        front.lineCap = 'round';
        // 外层金色辉光轨迹
        front.beginPath();
        for (let s = 0; s <= steps; s++) {
          const k = lerp(tailU, headU, s / steps);
          const pt = bezier(p0, p1, p2, k);
          if (s === 0) front.moveTo(pt.x, pt.y);
          else front.lineTo(pt.x, pt.y);
        }
        front.strokeStyle = main;
        front.lineWidth = (18 * (0.4 + 0.6 * trailFade)) * c.scale;
        front.globalAlpha = 0.52 * trailFade;
        front.stroke();

        // 青蓝魔导折射边
        front.strokeStyle = sub;
        front.lineWidth = (8.5 * trailFade) * c.scale;
        front.globalAlpha = 0.68 * trailFade;
        front.stroke();

        // 白热星芯
        front.strokeStyle = '#FFFDF0';
        front.lineWidth = (4.2 * trailFade) * c.scale;
        front.globalAlpha = 0.92 * trailFade;
        front.stroke();
        front.restore();

        // 弹头亮芯与火星尾流
        if (u > 0 && u < 1) {
          const head = bezier(p0, p1, p2, u);
          light(front, head.x, head.y, 44 * c.scale, 44 * c.scale, 0.95, true);
          const norm = Math.hypot(head.dx, head.dy) || 1;
          spark(head.x, head.y, (-head.dx / norm) * 42, (-head.dy / norm) * 42, 3.2 * c.scale, 0.95, true);
        }
      }

      // 越过城墙后的落地爆裂
      const hitT = f0 + flightDur;
      const imp = (t - hitT) / 0.22;
      if (imp > 0 && imp < 1) {
        const boom = easeOutCubic(imp);
        const fade = (1 - imp) ** 1.35;
        light(front, p2.x, p2.y, 65 + boom * 95, 52 + boom * 68, fade * 0.92, true);
        light(back, p2.x, p2.y, 90 + boom * 130, 80 + boom * 95, fade * 0.55, false);
        arc(front, p2.x, p2.y, 18 + boom * 88, 10 + boom * 36, 0, tau, '#FFF4C8', 3.4 * fade, fade);
        // 喷射金柱
        front.save();
        front.globalAlpha = fade * 0.85;
        const g = front.createLinearGradient(p2.x, p2.y, p2.x, p2.y - 160 * boom);
        g.addColorStop(0, '#FFFFFF');
        g.addColorStop(0.35, main);
        g.addColorStop(1, 'rgba(255,184,48,0)');
        front.fillStyle = g;
        front.beginPath();
        front.moveTo(p2.x - 16 * (1 - imp * 0.4), p2.y);
        front.lineTo(p2.x - 42 * boom, p2.y - 185 * boom);
        front.lineTo(p2.x + 42 * boom, p2.y - 185 * boom);
        front.lineTo(p2.x + 16 * (1 - imp * 0.4), p2.y);
        front.closePath();
        front.fill();
        front.restore();
      }
    }

    // Beat 5: 乌鲁克火雨余烬上升与粒子流
    const emberCount = Math.min(pool.length, 260);
    for (let i = 0; i < emberCount; i++) {
      const p = pool[i];
      const ex = (p.u - 0.5) * 1240 + Math.sin(t * 4 + p.a) * 18;
      const ey = 280 - ((t * (1.1 + p.v * 0.9) + p.w) % 1) * 620;
      const a = env * (0.28 + 0.55 * pulse(t, 0.44, 0.56, 0.82, 0.98));
      spark(ex, ey, Math.cos(p.a) * 4, 14 + p.z * 18, 0.9 + p.z * 1.6, a * (0.4 + 0.6 * p.w), i % 3 === 0);
    }

    // 浮游楔形金尘
    for (const r of runes) {
      const rx = r.x + r.vx * t;
      const ry = r.y + r.vy * t;
      const ra = env * (0.35 + 0.45 * Math.sin(t * 9 + r.ph));
      light(front, rx, ry, 5 * r.s, 5 * r.s, ra * 0.5, r.s > 1.2);
    }

    back.restore();
    front.restore();
  });

  return (t) => {
    updateSvg(t);
    return pass ? pass(t) : 0;
  };
}
