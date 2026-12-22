import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 阿尔喀德斯 · 十二荣光·射杀百头（King's Order / Nine Lives）
// 6.4s 五拍编排：黑泥十二荣光展阵 → 巨弓蓄弦九箭齐显 → 满月凝滞 → 九道折跃箭光汇点引爆 → 血烟灰烬
// 1. 0.00–0.21 黑泥与荣光环阵：漆黑黑泥触须侵蚀四缘，十二刻痕青铜赤轮与战神军带、黑狮毛皮幻影环绕
// 2. 0.21–0.44 巨弓拉满：漆黑赤纹赫拉克勒斯巨弓张弦，九道弑神箭影呈扇面浮现，靶心锁死右侧杀点
// 3. 0.44–0.50 满月死寂：弓弦高频震颤，九箭依次闪耀赤白锋芒，十字准星咔哒锁死
// 4. 0.50–0.80 射杀百头折跃连射：九道漆黑赤边箭光高速折跃穿过几何杀网汇于一点，终幕爆发黑日赤冕弑神轰爆
// 5. 0.80–1.00 黑灰散尽：残存折跃伤痕与暗红火星缓缓熄灭
const defaults = {
  id: 'alcides_twelve_labors',
  mainColor: '#D91E36',
  subColor: '#2E1A22',
  durationMs: 6400
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAlcides);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.44 && t < 0.50) {
    amp = 2.8 * ramp(0.44, 0.50, t);
  } else if (t >= 0.50 && t < 0.66) {
    // 每次折跃命中脉冲抖动
    const pulseHit = Math.abs(Math.sin((t - 0.50) * 110));
    amp = 4.2 + pulseHit * 6.4;
  } else if (t >= 0.66 && t < 0.84) {
    // 九箭汇点引爆黑日冲击重震
    amp = 19.0 * (1 - (t - 0.66) / 0.18) ** 1.4;
  } else if (t >= 0.84 && t < 0.92) {
    amp = 3.2 * (1 - ramp(0.84, 0.92, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.55 + Math.cos(t * 424 + 0.4) * 0.45) * amp,
    sy: (Math.cos(t * 308 + 1.1) * 0.6 + Math.sin(t * 456 + 1.8) * 0.4) * amp * 0.9
  };
}

// 十二荣光锯齿刻度环
function laborNotchesPath(rIn, rOut, count = 12) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * tau;
    const da = 0.08;
    parts.push(
      `M${(Math.cos(a - da) * rIn).toFixed(1)} ${(Math.sin(a - da) * rIn).toFixed(1)} ` +
      `L${(Math.cos(a) * rOut).toFixed(1)} ${(Math.sin(a) * rOut).toFixed(1)} ` +
      `L${(Math.cos(a + da) * rIn).toFixed(1)} ${(Math.sin(a + da) * rIn).toFixed(1)}Z`
    );
  }
  return parts.join(' ');
}

// 放射弑神尖刺（黑日引爆）
function blastSpikePath(innerR, outerR, rays, rand) {
  const parts = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * tau + (rand() - 0.5) * 0.12;
    const r = outerR * (0.58 + rand() * 0.55);
    const spread = 0.032 + rand() * 0.04;
    parts.push(
      `M${(Math.cos(a - spread) * innerR).toFixed(1)} ${(Math.sin(a - spread) * innerR).toFixed(1)} ` +
      `L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)} ` +
      `L${(Math.cos(a + spread) * innerR).toFixed(1)} ${(Math.sin(a + spread) * innerR).toFixed(1)}Z`
    );
  }
  return parts.join(' ');
}

function drawAlcides(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 999) + 47);

  const bowX = -290;
  const bowY = 12;
  const targetX = 248;
  const targetY = -12;

  // 压抑黑泥赤血背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '58%', cy: '48%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#3A0A14', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#18080E', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#050204', 'stop-opacity': 0.98 });

  // 战神军带渐变
  const sashGrad = add(defs, 'linearGradient', { id: `${prefix}-sash`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(sashGrad, 'stop', { offset: '0%', 'stop-color': '#5C0814', 'stop-opacity': 0 });
  add(sashGrad, 'stop', { offset: '45%', 'stop-color': main, 'stop-opacity': 0.92 });
  add(sashGrad, 'stop', { offset: '100%', 'stop-color': '#FF6B7E', 'stop-opacity': 0.85 });

  // 黑日核心渐变
  const eclipseGrad = add(defs, 'radialGradient', { id: `${prefix}-eclipse`, cx: '50%', cy: '50%', r: '50%' });
  add(eclipseGrad, 'stop', { offset: '0%', 'stop-color': '#050103', 'stop-opacity': 1 });
  add(eclipseGrad, 'stop', { offset: '58%', 'stop-color': '#1A050B', 'stop-opacity': 0.98 });
  add(eclipseGrad, 'stop', { offset: '82%', 'stop-color': main, 'stop-opacity': 0.95 });
  add(eclipseGrad, 'stop', { offset: '100%', 'stop-color': '#FFB5BF', 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 四缘蠕动黑泥暗影触须
  const mudGroup = group(root);
  const mudTendrils = Array.from({ length: 12 }, (_, i) => {
    const edge = i % 4;
    const u = ((Math.floor(i / 4) + 0.5) / 3) * 2 - 1;
    let d;
    if (edge === 0) d = `M${(u * 520).toFixed(0)} -380 Q${(u * 380 + 40).toFixed(0)} -220 ${(u * 290).toFixed(0)} -130`;
    else if (edge === 1) d = `M${(u * 520).toFixed(0)} 380 Q${(u * 380 - 40).toFixed(0)} 220 ${(u * 290).toFixed(0)} 140`;
    else if (edge === 2) d = `M-660 ${(u * 260).toFixed(0)} Q-460 ${(u * 210 + 30).toFixed(0)} -350 ${(u * 150).toFixed(0)}`;
    else d = `M660 ${(u * 260).toFixed(0)} Q460 ${(u * 210 - 30).toFixed(0)} 360 ${(u * 150).toFixed(0)}`;
    return {
      rim: path(mudGroup, d, { stroke: main, 'stroke-width': 18, 'stroke-linecap': 'round', opacity: 0.4 }),
      core: path(mudGroup, d, { stroke: '#090306', 'stroke-width': 13, 'stroke-linecap': 'round', opacity: 0.96 })
    };
  });

  // Beat 1-2: 十二荣光暗轮（环绕弓手）
  const laborsWheel = group(root, `translate(${bowX} ${bowY})`);
  const wOuter = group(laborsWheel);
  add(wOuter, 'circle', { r: 215, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '36 16', opacity: 0.85 });
  path(wOuter, laborNotchesPath(186, 232, 12), { fill: '#2B0911', stroke: main, 'stroke-width': 1.8 });
  const wInner = group(laborsWheel);
  add(wInner, 'circle', { r: 152, stroke: '#FF6B7E', 'stroke-width': 1.4, 'stroke-dasharray': '12 10', opacity: 0.72 });
  // 黑狮毛皮幻影锯齿鬣环
  path(wInner, blastSpikePath(112, 168, 22, rand), { fill: '#12070C', stroke: main, 'stroke-width': 1.1, opacity: 0.82 });

  // 战神军带（S形赤红飘带环绕巨弓）
  const sashPath = path(root, `M${bowX - 180} ${bowY - 190} C${bowX - 40} ${bowY - 90} ${bowX - 120} ${bowY + 120} ${bowX + 95} ${bowY + 145} C${bowX + 205} ${bowY + 158} ${bowX + 240} ${bowY + 30} ${bowX + 185} ${bowY - 95}`, {
    stroke: `url(#${prefix}-sash)`,
    'stroke-width': 20,
    'stroke-linecap': 'round',
    fill: 'none',
    opacity: 0
  });
  sashPath.setAttribute('stroke-dasharray', '960 960');

  // Beat 2: 赫拉克勒斯黑泥赤纹巨弓
  const bowGroup = group(root, `translate(${bowX} ${bowY})`);
  // 弓臂（厚重双曲神弓，内黑外赤）
  path(bowGroup, 'M-18 -196 C66 -152 88 -74 58 -24 L42 0 L58 24 C88 74 66 152 -18 196 C38 136 52 72 28 20 L18 0 L28 -20 C52 -72 38 -136 -18 -196Z', {
    fill: '#14060B',
    stroke: main,
    'stroke-width': 2.6
  });
  // 赤血神纹脉络
  path(bowGroup, 'M-6 -166 C44 -128 58 -68 38 -18 M-6 166 C44 128 58 68 38 18', { stroke: '#FF6B7E', 'stroke-width': 2.2, opacity: 0.9 });
  // 动态拉满弓弦
  const bowString = add(bowGroup, 'path', { d: `M-18 -196 L-18 0 L-18 196`, stroke: '#FF9EAA', 'stroke-width': 2.4, opacity: 0.95 });
  // 蓄能主箭
  const nockedArrow = group(bowGroup);
  add(nockedArrow, 'line', { x1: -110, y1: 0, x2: 146, y2: 0, stroke: main, 'stroke-width': 7.5, 'stroke-linecap': 'round' });
  add(nockedArrow, 'line', { x1: -110, y1: 0, x2: 146, y2: 0, stroke: '#0C0306', 'stroke-width': 3.8, 'stroke-linecap': 'round' });
  path(nockedArrow, 'M130 -12 L176 0 L130 12 L144 0Z', { fill: '#FF6B7E', stroke: '#FFFFFF', 'stroke-width': 1.2 });

  // 九道扇面待发箭影
  const fanArrows = Array.from({ length: 9 }, (_, i) => {
    const a = lerp(-34, 34, i / 8);
    const g = group(bowGroup, `rotate(${a.toFixed(1)})`);
    add(g, 'line', { x1: -55, y1: 0, x2: 96, y2: 0, stroke: main, 'stroke-width': 4.5, 'stroke-linecap': 'round', opacity: 0.9 });
    add(g, 'line', { x1: -50, y1: 0, x2: 92, y2: 0, stroke: '#0A0205', 'stroke-width': 2.0 });
    g.setAttribute('opacity', 0);
    return g;
  });

  // 右侧靶心锁定准星
  const reticle = group(root, `translate(${targetX} ${targetY})`);
  add(reticle, 'circle', { r: 62, stroke: main, 'stroke-width': 2.0, 'stroke-dasharray': '18 10', opacity: 0.85 });
  add(reticle, 'circle', { r: 34, stroke: '#FF9EAA', 'stroke-width': 1.6, opacity: 0.9 });
  add(reticle, 'path', { d: 'M-82 0 L-44 0 M44 0 L82 0 M0 -82 L0 -44 M0 44 L0 82', stroke: main, 'stroke-width': 2.4 });
  reticle.setAttribute('opacity', 0);

  // Beat 4: 九道漆黑赤边弑神折跃箭光
  const latticeGroup = group(root);
  const ninePaths = Array.from({ length: 9 }, (_, i) => {
    const midAngle = lerp(-2.35, 2.35, i / 8);
    const bendR = i === 4 ? 0 : 145 + (i % 3) * 72;
    const x1 = bowX + 60;
    const y1 = bowY + (i - 4) * 14;
    const x2 = i === 4 ? lerp(x1, targetX, 0.5) : 12 + Math.cos(midAngle) * bendR * 0.92;
    const y2 = i === 4 ? targetY : Math.sin(midAngle) * bendR;
    // 锋利的二次折跃折线
    const x3 = lerp(x2, targetX, 0.52) + (i % 2 === 0 ? 48 : -48);
    const y3 = lerp(y2, targetY, 0.52) + (i % 2 === 0 ? -42 : 42);
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${x3.toFixed(1)} ${y3.toFixed(1)} L${targetX} ${targetY}`;
    const aura = path(latticeGroup, d, {
      stroke: main,
      'stroke-width': i === 4 ? 14 : 9.5,
      'stroke-linejoin': 'miter',
      'stroke-linecap': 'round',
      opacity: 0
    });
    const core = path(latticeGroup, d, {
      stroke: '#070104',
      'stroke-width': i === 4 ? 6.2 : 4.2,
      'stroke-linejoin': 'miter',
      'stroke-linecap': 'round',
      opacity: 0
    });
    const edge = path(latticeGroup, d, {
      stroke: '#FFC0C9',
      'stroke-width': 1.2,
      'stroke-linejoin': 'miter',
      opacity: 0
    });
    const len = 1120 + Math.abs(i - 4) * 120;
    aura.setAttribute('stroke-dasharray', `${len} ${len}`);
    core.setAttribute('stroke-dasharray', `${len} ${len}`);
    edge.setAttribute('stroke-dasharray', `${len} ${len}`);
    const hitRing = add(latticeGroup, 'circle', { cx: targetX, cy: targetY, r: 24, stroke: i % 2 === 0 ? '#FF8F9E' : main, 'stroke-width': 4, fill: 'none', opacity: 0 });
    return { aura, core, edge, hitRing, len, startT: 0.50 + i * 0.017 };
  });

  // Beat 4 终幕：九箭汇点引爆黑日赤冕
  const blastGroup = group(root, `translate(${targetX} ${targetY})`);
  const blastHalo = halo(blastGroup, 420, 420, 0);
  const blastSpikes = path(blastGroup, blastSpikePath(48, 390, 26, rand), { fill: main, opacity: 0 });
  const blastSpikesDark = path(blastGroup, blastSpikePath(28, 320, 18, rand), { fill: '#080104', stroke: '#FF9EAA', 'stroke-width': 1.1, opacity: 0 });
  const eclipseCore = add(blastGroup, 'circle', { r: 108, fill: `url(#${prefix}-eclipse)`, opacity: 0 });
  const blastGlint = glint(blastGroup, 0, 0, 1, '#FFFFFF');
  const blastRing = add(blastGroup, 'circle', { r: 80, stroke: '#FFC4CD', 'stroke-width': 12, fill: 'none', opacity: 0 });

  // 瞬赤黑闪屏
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFD8DE', opacity: 0 });

  // Canvas 叠加层：黑泥血雾与九箭引爆赤黑火星
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // Beat 1-3: 弓手周围汇集的赤血雷丝
    const charge = ramp(0.14, 0.48, t) * (1 - ramp(0.54, 0.62, t));
    if (charge > 0.01) {
      light(back, bowX, bowY, 240 * charge, 240 * charge, charge * 0.55, false);
      for (const p of pool) {
        if (p.i > 190) break;
        const prog = (t * (1.2 + p.u * 1.6) + p.v) % 1;
        const dist = lerp(260, 20, easeOutCubic(prog));
        const ang = p.a + prog * 1.4;
        const x = bowX + Math.cos(ang) * dist;
        const y = bowY + Math.sin(ang) * dist;
        spark(x, y, Math.cos(ang) * 18, Math.sin(ang) * 18, 1.4 + p.w * 1.8, Math.sin(prog * Math.PI) * charge * 0.82, p.i % 4 === 0);
      }
    }

    // Beat 4: 折跃连射沿途火花
    const barrage = pulse(t, 0.50, 0.53, 0.65, 0.72);
    if (barrage > 0.01) {
      light(front, targetX, targetY, 170 * barrage, 170 * barrage, barrage * 0.85, false);
      for (const p of pool) {
        if (p.i > 260) break;
        const prog = ((t - 0.50) * (3.2 + p.u * 3.0) + p.v) % 1;
        const x = lerp(bowX + 40, targetX, prog);
        const y = lerp(bowY, targetY, prog) + (p.w - 0.5) * 260 * Math.sin(prog * Math.PI);
        spark(x, y, -32, 0, 1.4 + p.z * 2.1, Math.sin(prog * Math.PI) * barrage * 0.9, p.i % 3 === 0);
      }
    }

    // Beat 4 终幕：黑日赤冕径向爆散
    const boom = pulse(t, 0.66, 0.685, 0.82, 0.98);
    if (boom > 0.01) {
      const dt = clamp((t - 0.66) / 0.30);
      light(front, targetX, targetY, 460 * easeOutExpo(dt), 460 * easeOutExpo(dt), boom * 0.9, false);
      for (const p of pool) {
        const dist = easeOutExpo(dt) * (80 + p.u * 590);
        const x = targetX + p.c * dist;
        const y = targetY + p.s * dist;
        spark(x, y, -p.c * 34 * (1 - dt), -p.s * 34 * (1 - dt), 1.6 + p.w * 2.8, (1 - dt) * boom * 0.92, p.i % 4 === 0);
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0.0, 0.14, 0.84, 1.0);
    bg.setAttribute('opacity', bgOp.toFixed(3));

    // 黑泥触须蔓延
    const mudIn = easeOutCubic(clamp(t / 0.22));
    const mudOut = 1 - ramp(0.82, 1.0, t);
    mudGroup.setAttribute('opacity', (mudIn * mudOut).toFixed(3));

    // 十二荣光暗轮旋转
    const wheelOp = pulse(t, 0.04, 0.20, 0.72, 0.88);
    put(laborsWheel, `translate(${bowX} ${bowY}) scale(${lerp(0.65, 1.0, easeOutCubic(clamp(t / 0.24))).toFixed(3)})`, wheelOp.toFixed(3));
    wOuter.setAttribute('transform', `rotate(${(t * 28).toFixed(1)})`);
    wInner.setAttribute('transform', `rotate(${(-t * 42).toFixed(1)})`);

    // 战神军带飘涌
    const sashIn = easeOutCubic(clamp((t - 0.10) / 0.26));
    sashPath.setAttribute('stroke-dashoffset', (960 * (1 - sashIn)).toFixed(1));
    sashPath.setAttribute('opacity', (sashIn * (1 - ramp(0.70, 0.86, t)) * 0.86).toFixed(3));

    // 巨弓张弦拉满
    const bowIn = easeOutCubic(clamp((t - 0.18) / 0.18));
    const bowOut = 1 - ramp(0.68, 0.82, t);
    const drawAmt = easeOutCubic(clamp((t - 0.22) / 0.22));
    const release = t >= 0.50 ? easeOutExpo(clamp((t - 0.50) / 0.04)) : 0;
    const pullX = lerp(-18, -124, drawAmt) + release * 106;
    const vib = t >= 0.44 && t < 0.50 ? Math.sin(t * 420) * 3.2 : 0;
    bowString.setAttribute('d', `M-18 -196 L${(pullX + vib).toFixed(1)} 0 L-18 196`);
    put(nockedArrow, `translate(${(pullX + 108 + vib).toFixed(1)} 0)`, (1 - ramp(0.50, 0.53, t)).toFixed(3));
    put(bowGroup, `translate(${bowX} ${bowY}) scale(${lerp(0.78, 1.02, bowIn).toFixed(3)})`, (bowIn * bowOut).toFixed(3));

    // 九箭扇面依次点亮
    fanArrows.forEach((fg, i) => {
      const fOp = pulse(t, 0.26 + i * 0.016, 0.30 + i * 0.016, 0.495 + i * 0.012, 0.53 + i * 0.012);
      fg.setAttribute('opacity', fOp.toFixed(3));
    });

    // 目标准星锁定
    const retIn = pulse(t, 0.28, 0.40, 0.65, 0.72);
    const retScale = lerp(1.9, 0.92, easeOutCubic(clamp((t - 0.28) / 0.18)));
    put(reticle, `translate(${targetX} ${targetY}) scale(${retScale.toFixed(3)}) rotate(${(t * 58).toFixed(1)})`, retIn.toFixed(3));

    // 九道漆黑赤边折跃箭光高速连射
    ninePaths.forEach(({ aura, core, edge, hitRing, len, startT }, i) => {
      const p = clamp((t - startT) / 0.09);
      const fade = 1 - ramp(0.74, 0.90, t);
      const dash = (len * (1 - easeOutExpo(p))).toFixed(1);
      [aura, core, edge].forEach((el, k) => {
        el.setAttribute('stroke-dashoffset', dash);
        el.setAttribute('opacity', (p > 0 ? fade * (k === 1 ? 0.96 : 0.9) : 0).toFixed(3));
      });
      // 每次命中环闪
      const hp = clamp((t - (startT + 0.05)) / 0.14);
      hitRing.setAttribute('r', lerp(18, 128 + i * 6, easeOutCubic(hp)).toFixed(1));
      hitRing.setAttribute('opacity', (hp > 0 && hp < 1 ? (1 - hp) ** 1.4 * 0.85 : 0).toFixed(3));
    });

    // 终幕黑日赤冕引爆
    const bp = clamp((t - 0.66) / 0.28);
    const bIn = easeOutExpo(clamp((t - 0.66) / 0.05));
    const bOut = 1 - ramp(0.76, 0.96, t);
    const bOp = t >= 0.66 ? bIn * bOut : 0;
    put(blastSpikes, `scale(${lerp(0.25, 1.38, easeOutCubic(bp)).toFixed(3)}) rotate(${(bp * 16).toFixed(1)})`, bOp.toFixed(3));
    put(blastSpikesDark, `scale(${lerp(0.18, 1.18, easeOutCubic(bp)).toFixed(3)}) rotate(${(-bp * 12).toFixed(1)})`, (bOp * 0.92).toFixed(3));
    put(eclipseCore, `scale(${lerp(0.2, 1.65, easeOutExpo(clamp((t - 0.66) / 0.16))).toFixed(3)})`, (bOp * 0.98).toFixed(3));
    blastHalo.setAttribute('opacity', (bOp * 0.9).toFixed(3));
    put(blastGlint, `scale(${lerp(36, 360, bIn).toFixed(1)})`, (pulse(t, 0.66, 0.68, 0.72, 0.84)).toFixed(3));
    blastRing.setAttribute('r', lerp(36, 460, easeOutExpo(bp)).toFixed(1));
    blastRing.setAttribute('opacity', (bp > 0 && bp < 1 ? (1 - bp) ** 1.35 * 0.94 : 0).toFixed(3));

    // 瞬闪
    const fl = pulse(t, 0.658, 0.672, 0.685, 0.74);
    flash.setAttribute('opacity', (fl * 0.64).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
