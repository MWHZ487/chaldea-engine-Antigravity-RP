import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 043 · 斯巴达克斯 · 疵兽咆哮（Crying Warmonger）
// 5.2s 五拍编排：脉冲从内向外撑裂不等宽石块
// 1. 0.00–0.18 压迫石幕合拢：不等宽不规则多边形角斗场巨石拼合封死视野，缝隙透出暗绯脉光
// 2. 0.18–0.38 内部脉动膨胀：两次渐强的心跳压迫脉冲自中心击出，石缝撑开漏出炽热桃白光芒
// 3. 0.38–0.45 濒裂临界瞬停：所有石块高频颤抖，裂纹蛛网爆亮到极限白热
// 4. 0.45–0.76 由内向外撑裂炸飞：剧烈咆哮脉冲将全部不等宽石块径向猛烈推飞翻滚，双层猩红激波与熔热光晕吞没屏幕，重型锁步震屏
// 5. 0.76–1.00 余烬落灰：碎石轮廓减速淡出，猩红火星与余热缓散
const defaults = {
  id: 'spartacus_crying_warmonger',
  mainColor: '#FF2E4D',
  subColor: '#FFC8B2',
  durationMs: 5200
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeOutQuint = (x) => 1 - (1 - clamp(x)) ** 5;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSpartacus);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.22 && t < 0.28) amp = 5.5 * (1 - (t - 0.22) / 0.06);
  else if (t >= 0.33 && t < 0.39) amp = 8.2 * (1 - (t - 0.33) / 0.06);
  else if (t >= 0.39 && t < 0.45) amp = 3.8 * ramp(0.39, 0.45, t);
  else if (t >= 0.45 && t < 0.68) amp = 19.0 * (1 - (t - 0.45) / 0.23) ** 1.3;
  else if (t >= 0.68 && t < 0.80) amp = 3.2 * (1 - ramp(0.68, 0.80, t));
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * 0.6 + Math.cos(t * 412 + 0.5) * 0.4) * amp,
    sy: (Math.cos(t * 234 + 1.2) * 0.6 + Math.sin(t * 380 + 2.0) * 0.4) * amp
  };
}

// 生成不等宽不规则石块矩阵（围绕中心 (0,0) 切分）
function buildUnequalBlocks(seed) {
  const rand = randomSource(seed);
  const blocks = [];
  // 4 行不等高石带
  const rowEdges = [-370, -185, -18, 165, 370];
  for (let r = 0; r < rowEdges.length - 1; r++) {
    const y0 = rowEdges[r];
    const y1 = rowEdges[r + 1];
    // 每行随机不等宽切分（4~6 块）
    const cols = 4 + Math.floor(rand() * 3);
    const cuts = [-650];
    for (let c = 1; c < cols; c++) {
      const base = lerp(-650, 650, c / cols);
      cuts.push(base + (rand() - 0.5) * 145);
    }
    cuts.push(650);
    cuts.sort((a, b) => a - b);

    for (let c = 0; c < cuts.length - 1; c++) {
      const x0 = cuts[c];
      const x1 = cuts[c + 1];
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      // 顶点微扰制造手工石块边缘
      const pts = [
        [x0 + (rand() - 0.5) * 14, y0 + (rand() - 0.5) * 10],
        [(x0 + x1) * 0.5 + (rand() - 0.5) * 26, y0 + (rand() - 0.5) * 10],
        [x1 + (rand() - 0.5) * 14, y0 + (rand() - 0.5) * 10],
        [x1 + (rand() - 0.5) * 12, (y0 + y1) * 0.5 + (rand() - 0.5) * 14],
        [x1 + (rand() - 0.5) * 14, y1 + (rand() - 0.5) * 10],
        [(x0 + x1) * 0.5 + (rand() - 0.5) * 26, y1 + (rand() - 0.5) * 10],
        [x0 + (rand() - 0.5) * 14, y1 + (rand() - 0.5) * 10],
        [x0 + (rand() - 0.5) * 12, (y0 + y1) * 0.5 + (rand() - 0.5) * 14]
      ];
      // 以块心为局部坐标
      const local = pts.map(([px, py]) => `${(px - cx).toFixed(1)} ${(py - cy).toFixed(1)}`);
      const dist = Math.hypot(cx, cy) || 1;
      const nx = cx / dist;
      const ny = cy / dist;
      blocks.push({
        cx,
        cy,
        dist,
        nx,
        ny,
        d: `M${local.join(' L')}Z`,
        shade: 18 + Math.floor(rand() * 24),
        pushDist: 280 + (1 - Math.min(1, dist / 680)) * 290 + rand() * 140,
        spin: (rand() - 0.5) * 78,
        delay: Math.min(0.06, (dist / 780) * 0.055),
        crackStroke: rand() < 0.45
      });
    }
  }
  return blocks;
}

function drawSpartacus(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 炽热内部熔心渐变
  const coreGrad = add(defs, 'radialGradient', { id: `${prefix}-core`, cx: '50%', cy: '50%', r: '64%' });
  add(coreGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(coreGrad, 'stop', { offset: '26%', 'stop-color': sub, 'stop-opacity': 0.96 });
  add(coreGrad, 'stop', { offset: '55%', 'stop-color': main, 'stop-opacity': 0.90 });
  add(coreGrad, 'stop', { offset: '100%', 'stop-color': '#2B0409', 'stop-opacity': 0.98 });

  // 石块压迫质感渐变
  const stoneGrad = add(defs, 'linearGradient', { id: `${prefix}-stone`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(stoneGrad, 'stop', { offset: '0%', 'stop-color': '#3A2C2E' });
  add(stoneGrad, 'stop', { offset: '52%', 'stop-color': '#21181B' });
  add(stoneGrad, 'stop', { offset: '100%', 'stop-color': '#120C0E' });

  const root = group(scene);

  // 底层咆哮炽热背景（透过石缝显露）
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-core)`, opacity: 0 });
  const roarHalo = halo(root, 440, 340, 0);

  // 不等宽石块阵（Beat 1 合拢 → Beat 2-3 被脉冲撑裂 → Beat 4 向外猛烈炸开）
  const blocksData = buildUnequalBlocks((opts.seed ?? 43) + 217);
  const wallGroup = group(root);
  const blockNodes = blocksData.map((b) => {
    const g = group(wallGroup);
    // 灼热内边光框
    const rim = path(g, b.d, {
      fill: 'none',
      stroke: main,
      'stroke-width': 3.5,
      opacity: 0.45
    });
    const slab = path(g, b.d, {
      fill: `url(#${prefix}-stone)`,
      stroke: '#090506',
      'stroke-width': 2.5,
      opacity: 0.96
    });
    // 表面裂纹装饰
    if (b.crackStroke) {
      path(g, 'M-22 -12 L0 4 L18 -8 M0 4 L6 24', { stroke: '#FF6B7D', 'stroke-width': 1.2, opacity: 0.52 });
    }
    return { g, rim, slab, b };
  });

  // 由内而外扩展的猩红咆哮脉冲环
  const pulseRings = [0, 1, 2, 3, 4].map((i) =>
    add(root, 'circle', {
      r: 40,
      stroke: i % 2 === 0 ? '#FFFFFF' : i === 1 ? sub : main,
      'stroke-width': i === 0 ? 7.5 : 4.2,
      opacity: 0
    })
  );

  // 放射状撕裂压力弧
  const burstGroup = group(root);
  const burstRays = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * tau + (i % 2) * 0.08;
    const x1 = Math.cos(a) * 60;
    const y1 = Math.sin(a) * 60;
    const x2 = Math.cos(a) * (540 + (i % 3) * 110);
    const y2 = Math.sin(a) * (540 + (i % 3) * 110);
    return add(burstGroup, 'line', {
      x1: x1.toFixed(1), y1: y1.toFixed(1),
      x2: x2.toFixed(1), y2: y2.toFixed(1),
      stroke: i % 3 === 0 ? '#FFFFFF' : sub,
      'stroke-width': i % 3 === 0 ? 4.2 : 2.2,
      opacity: 0.85
    });
  });

  const centerFlare = glint(root, 0, 0, 220, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFE7DF', opacity: 0 });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.08, 0.88, 1);
    bg.setAttribute('opacity', (env * (0.28 + 0.72 * pulse(t, 0.22, 0.48, 0.70, 0.88))).toFixed(3));
    roarHalo.setAttribute('opacity', (pulse(t, 0.20, 0.48, 0.66, 0.84) * 0.92).toFixed(2));

    // 心跳压迫脉冲：两次预震 + 第三次猛烈撑裂爆发
    const beat1 = pulse(t, 0.20, 0.23, 0.25, 0.30);
    const beat2 = pulse(t, 0.31, 0.34, 0.36, 0.41);
    const preSplit = beat1 * 18 + beat2 * 34 + ramp(0.38, 0.45, t) * 26;
    const explode = easeOutQuint(clamp((t - 0.45) / 0.30));

    // 更新所有不等宽石块位置与裂隙炽光
    const wallOp = pulse(t, 0.02, 0.14, 0.76, 0.92);
    wallGroup.setAttribute('opacity', wallOp.toFixed(3));
    blockNodes.forEach(({ g, rim, slab, b }) => {
      const locEx = easeOutCubic(clamp((t - 0.45 - b.delay) / 0.32));
      const trem = t >= 0.37 && t < 0.45 ? Math.sin(t * 280 + b.cx) * 3.8 * ramp(0.37, 0.45, t) : 0;
      const spread = (preSplit * (1 - Math.min(0.65, b.dist / 780))) + b.pushDist * locEx;
      const px = b.cx + b.nx * spread + trem;
      const py = b.cy + b.ny * spread + trem * 0.7;
      const rot = b.spin * locEx;
      const sc = lerp(0.985, 0.86, clamp(preSplit / 120)) * lerp(1.0, 0.62, locEx);
      const bOp = 1 - ramp(0.68, 0.92, t);
      put(g, `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sc.toFixed(3)})`, bOp.toFixed(3));
      const rimGlow = Math.min(1, 0.25 + beat1 * 0.45 + beat2 * 0.65 + ramp(0.38, 0.46, t) * 0.95);
      rim.setAttribute('opacity', rimGlow.toFixed(2));
      rim.setAttribute('stroke', t >= 0.40 ? '#FFFFFF' : t >= 0.31 ? sub : main);
      rim.setAttribute('stroke-width', (2.5 + rimGlow * 4.5).toFixed(1));
      slab.setAttribute('opacity', (0.96 - explode * 0.18).toFixed(2));
    });

    // 预裂脉冲环（t=0.22 / 0.33）+ 主爆裂环（t=0.45+）
    const pulseStarts = [0.21, 0.32, 0.45, 0.50, 0.56];
    pulseRings.forEach((el, i) => {
      const dur = i < 2 ? 0.16 : 0.28;
      const q = (t - pulseStarts[i]) / dur;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      const maxR = i < 2 ? 260 + i * 110 : 760 + (i - 2) * 90;
      el.setAttribute('r', (32 + maxR * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.25 * (i < 2 ? 0.72 : 0.95)).toFixed(3));
    });

    // 放射撕裂压力光束
    const rayOp = pulse(t, 0.448, 0.475, 0.62, 0.76);
    if (rayOp > 0.01) {
      put(burstGroup, `scale(${lerp(0.35, 1.38, easeOutCubic(clamp((t - 0.45) / 0.18))).toFixed(3)})`, rayOp.toFixed(3));
      light(front, 0, 0, 340 * rayOp, 340 * rayOp, rayOp * 0.92, true);
    } else {
      burstGroup.setAttribute('opacity', 0);
    }

    const flOp = pulse(t, 0.445, 0.47, 0.58, 0.72);
    put(centerFlare, `scale(${lerp(0.3, 1.65, flOp).toFixed(2)}) rotate(${t * 36})`, flOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.45 && t < 0.48 ? (0.64 * (1 - (t - 0.45) / 0.030)).toFixed(2) : 0);

    // 猩红咆哮火花粒子
    if (t >= 0.22 && t < 0.45) {
      const heat = ramp(0.22, 0.45, t);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const r = 40 + ((t * 1.8 + p.u) % 1) * 320;
        spark(p.c * r * 1.2, p.s * r * 0.85, p.c * 16, p.s * 12, 1.0 + p.z * 1.8, heat * 0.68, i % 3 === 0);
      }
    } else if (t >= 0.45 && t < 0.88) {
      const bp = pulse(t, 0.45, 0.49, 0.72, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.64); i++) {
        const p = pool[i];
        const dist = ((t - 0.45) * 1450 + p.u * 420) % 860;
        spark(p.c * dist * 1.2, p.s * dist * 0.9, -p.c * (28 + p.w * 56), -p.s * (22 + p.w * 42), 1.3 + p.z * 2.4, bp * 0.86, i % 2 === 0);
      }
    } else if (t >= 0.82) {
      const emb = pulse(t, 0.82, 0.86, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1160;
        const y = 260 - ((t - 0.80) * 620 + p.v * 340) % 520;
        light(front, x, y, 3.0 + p.w * 5.2, 3.0 + p.w * 5.2, emb * 0.45, i % 3 === 0);
      }
    }
  });
}
