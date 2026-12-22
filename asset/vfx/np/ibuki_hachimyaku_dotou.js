import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 155 · 伊吹童子〔狂〕 · 伊吹御灵·八脉怒涛（Hachimyaku Dotou）
// 6.6s 浮世绘北斋巨型海啸五幕重制（参考 084 反创世纪 5 段水平仿射剪切翻卷架构 + 新绘 155-hokusai-tsunami.png）：
// 1. 0.00–0.18 靛蓝暮海与金箔霞云：江户金箔云带（suyari-gasumi）与旋转八勾玉金纹环开启，远空炸开分形金雷预兆。
// 2. 0.14–0.56 单股葛饰北斋巨型海啸压境：唯一一股遮天蔽日的普鲁士蓝浮世绘巨浪自右向左轰然隆起推进（绝无镜像双浪！），4 层随行传统版画波浪前呼后拥。
// 3. 0.56–0.78 浪峰前扑怒涛溃落：5 段水平仿射剪切驱动白浪爪向前猛烈扑卷砸落，触发重度锁步震屏、4 道递归分叉鎏金神雷劈贯浪脊、盛夏海雾彩虹与版画白沫爆裂。
// 4. 0.78–1.00 随行余浪与飞沫消散：数百粒墨边白沫水珠按抛物线洒坠，海面归于青蓝金光余韵。
const waveTex = new URL('../media/155-hokusai-tsunami.png', import.meta.url).href;
const defaults = { id: 'ibuki_hachimyaku_dotou', mainColor: '#1FB6FF', subColor: '#FFE88A', durationMs: 6600 };

const tau = Math.PI * 2;
const texW = 1344;
const texH = 756;
// 5 段水平仿射切片边界（参考 084 tiamat_black_tide.js）
const rows = [0, 155, 285, 445, 565, texH];
// 实测 155-hokusai-tsunami.png 浪脊与左侧白浪爪像素坐标（供确定性飞沫抛射）
const ridgePts = [
  [549, 270], [568, 235], [595, 218], [670, 145], [745, 102],
  [820, 74], [895, 79], [970, 94], [1045, 136], [1120, 190], [1195, 261]
];
const climaxT = 0.62;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawIbukiTsunami);
}

// 确定性锁步震屏：海啸涌起微震 + 浪爪砸落重震
function shake(t) {
  let amp = 0;
  if (t >= 0.42 && t < climaxT) {
    amp = 3.2 * ramp(0.42, climaxT, t);
  }
  if (t >= climaxT && t < climaxT + 0.24) {
    amp = 15.0 * (1 - (t - climaxT) / 0.24) ** 1.45;
  } else if (t >= climaxT + 0.04 && t < 0.86) {
    amp = 3.4 * pulse(t, climaxT + 0.04, climaxT + 0.10, 0.78, 0.86);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 248) * 0.62 + Math.sin(t * 397 + 1.2) * 0.38) * amp,
    sy: (Math.cos(t * 214 + 0.7) * 0.58 + Math.sin(t * 339 + 2.2) * 0.42) * amp
  };
}

// 连续横截面翻卷姿态（单股巨型北斋海啸自右向左压境，右侧裁边始终封在画幅外 >= 646！）
function wavePose(t) {
  const rise = ramp(0.10, 0.46, t);
  const surge = ramp(0.18, 0.60, t);
  const roll = ramp(0.50, 0.72, t);
  const fall = ramp(0.68, 0.88, t);
  const weight = rise * (1 - fall * 0.78);
  const dip = weight * roll;

  const sx = 0.86 + 0.44 * surge + 0.14 * roll;
  const sy = 0.10 + 0.94 * weight;
  // 右边界锚点始终 >= 654，杜绝右端露切边！
  const rightEdge = 668 + 260 * (1 - surge);
  const level = 236 - 16 * rise + 34 * fall;

  // 各水平切片相对推进偏移：顶排浪爪率先大幅前扑向左俯压，底根沉稳滞后
  const draw = weight * (1 - surge);
  const offsets = [
    -110 * draw - 295 * dip,
    -58 * draw - 185 * dip,
    -12 * draw - 68 * dip,
    18 * roll,
    46 * roll,
    72 * roll
  ];
  const bend = [0, 34, 62, 26, 0, 0];

  const slices = rows.map((y, i) => ({
    x: rightEdge + offsets[i],
    y: level + (y - 610) * sy + bend[i] * dip + (y === texH ? 96 * (1 - weight * 0.85) : 0)
  }));
  return {
    slices,
    xx: sx,
    weight,
    roll,
    alpha: pulse(t, 0.10, 0.20, 0.83, 0.94)
  };
}

function projectPt(p, x, y) {
  const i = Math.max(0, Math.min(rows.length - 2, rows.findIndex((v) => v > y) - 1));
  const a = p.slices[i];
  const b = p.slices[i + 1];
  const u = (y - rows[i]) / (rows[i + 1] - rows[i]);
  return {
    x: a.x + (b.x - a.x) * u + p.xx * (x - texW),
    y: a.y + (b.y - a.y) * u
  };
}

// 预制浮世绘版画木刻色阶
function makePaints({ svg, add, main, sub }) {
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const grad = (name, stops, horiz = false) => {
    const id = `${prefix}-${name}`;
    const g = add(defs, 'linearGradient', { id, x1: 0, y1: 0, x2: horiz ? 1 : 0, y2: horiz ? 0 : 1 });
    for (const [o, c, a = 1] of stops) add(g, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
    return `url(#${id})`;
  };
  return {
    prefix,
    bgSky: grad('ibu-sky', [[0, '#0B1D3E', 0.16], [0.46, '#143D6E', 0.42], [0.78, '#0D264C', 0.64], [1, '#07142C', 0.84]]),
    beroDeep: grad('ibu-bero-deep', [[0, '#1B5A94'], [0.22, '#0F366A'], [0.58, '#091E42'], [1, '#061229']]),
    beroMid: grad('ibu-bero-mid', [[0, '#3088B8'], [0.20, '#1B578C'], [0.56, '#0E2E5C'], [1, '#081834']]),
    beroNear: grad('ibu-bero-near', [[0, '#2370A6'], [0.24, '#133F72'], [0.62, '#0A2146'], [1, '#051128']]),
    foamCream: grad('ibu-foam', [[0, '#FFFDF2'], [0.55, '#E4F4F5'], [1, '#9CC9DA']]),
    goldBand: grad('ibu-gold', [[0, sub, 0], [0.3, sub, 0.22], [0.65, '#E6B84C', 0.18], [1, sub, 0]], true),
    rimGlow: grad('ibu-rim', [[0, main, 0], [0.25, '#FFFDF2', 0.92], [0.55, sub, 0.92], [0.85, main, 0.7], [1, main, 0]], true)
  };
}

// 5 段水平切片贴图（155-hokusai-tsunami.png）
function makeHokusaiSheet({ svg, add, path, opts, sub }, paints) {
  const defs = svg.querySelector('defs');
  const id = `${paints.prefix}-hokusai-sheet`;
  const sheet = add(defs, 'g', { id });
  const image = add(sheet, 'image', { width: texW, height: texH, href: waveTex });
  image.addEventListener('error', () => {
    if (!svg.isConnected) return;
    image.remove();
    path(sheet, 'M1344 300 C1180 210 1050 90 880 78 C740 72 620 150 560 245 C650 205 760 230 810 340 C780 490 610 580 300 756 H1344Z', {
      fill: paints.beroDeep, stroke: '#FFFDF2', 'stroke-width': 2
    });
    opts.onTextureError?.();
  }, { once: true });

  // 沿浪脊加绘微弱流动金箔水光细线（保留原版画墨线为主体）
  const glints = add(sheet, 'g', {});
  for (const [d, col, w] of [
    ['M1180 250 Q1050 132 885 82 Q760 76 645 162', sub, 2.4],
    ['M1070 164 Q935 112 805 116 Q695 135 595 222', '#FFFDF2', 2.0]
  ]) {
    path(glints, d, {
      stroke: col, 'stroke-width': w, 'stroke-linecap': 'round',
      'stroke-dasharray': '54 78 6 44 24 140'
    });
  }

  const bands = rows.slice(0, -1).map((y, i) => {
    const clip = add(defs, 'clipPath', { id: `${id}-b${i}` });
    path(clip, `M0 ${y - 2} H${texW} V${rows[i + 1] + 2} H0Z`, { fill: 'white' });
    return `url(#${id}-b${i})`;
  });
  return { href: `#${id}`, bands, glints };
}

function makeMainTsunami({ scene, group, add }, sheet) {
  const root = group(scene);
  const parts = sheet.bands.map((clip) => add(root, 'use', { href: sheet.href, 'clip-path': clip }));
  return (t) => {
    const p = wavePose(t);
    root.setAttribute('opacity', p.alpha);
    parts.forEach((el, i) => {
      const a = p.slices[i];
      const b = p.slices[i + 1];
      const dy = rows[i + 1] - rows[i];
      const xy = (b.x - a.x) / dy;
      const yy = (b.y - a.y) / dy;
      put(el, `matrix(${p.xx} 0 ${xy} ${yy} ${a.x - xy * texW * 0 - p.xx * texW - xy * rows[i]} ${a.y - yy * rows[i]})`);
    });
    return p;
  };
}

// 4 层浮世绘北斋风格随行波浪层（墨线外轮廓 + 普鲁士蓝波体 + 平行木刻白纹 + 卷沫浪冠）
function makeUkiyoBank(fx, paints, index) {
  const { scene, group, path } = fx;
  const root = group(scene);
  const rand = randomSource(1550 + index * 73);
  const amp = 22 + (3 - index) * 7;
  const freq = 0.0115 + index * 0.0022;
  const phase0 = index * 1.9;
  const surface = (x) => (
    amp * Math.sin(x * freq + phase0)
    + amp * 0.42 * Math.sin(x * freq * 1.92 - 1.3 + index)
    + 4.5 * Math.cos(x * 0.055 + index)
  );

  // 顶部波动轮廓
  const pts = [];
  for (let x = -1120; x <= 1120; x += 14) pts.push([x, Number(surface(x).toFixed(1))]);
  let edge = `M${pts[0][0]} ${pts[0][1]}`;
  for (let j = 1; j < pts.length; j++) {
    const [x0, y0] = pts[j - 1];
    const [x1, y1] = pts[j];
    edge += ` Q${x0} ${y0} ${((x0 + x1) * 0.5).toFixed(1)} ${((y0 + y1) * 0.5).toFixed(1)}`;
  }

  const fill = index === 0 ? paints.beroDeep : index === 1 ? paints.beroMid : paints.beroNear;
  // 波体填充
  path(root, `${edge} L1140 310 H-1140Z`, { fill });
  // 传统北斋墨蓝木刻轮廓线
  path(root, edge, { stroke: '#071428', 'stroke-width': 4.4 - index * 0.5, 'stroke-linejoin': 'round' });
  // 奶白沫冠内边线
  path(root, edge, { stroke: paints.foamCream, 'stroke-width': 3.6 - index * 0.4, opacity: 0.92 });

  // 平行木刻水流白筋纹（北斋最具辨识度的版画细节！）
  let ribs = '';
  let foamCrests = '';
  for (let r = 0; r < 3; r++) {
    const depth = 16 + r * 22 + index * 5;
    for (let x = -1040; x <= 980; x += 110 + (r % 2) * 30) {
      const w = 68 + rand() * 52;
      ribs += `M${x} ${(surface(x) + depth).toFixed(1)} Q${x + w * 0.45} ${(surface(x + w * 0.45) + depth - 6).toFixed(1)} ${x + w} ${(surface(x + w) + depth + 4).toFixed(1)} `;
    }
  }
  path(root, ribs, {
    stroke: index % 2 ? '#D9F0F8' : '#7BC4E2',
    'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.48 - index * 0.06
  });

  // 浪峰顶端的奶白爪状翻沫簇
  for (let x = -920; x <= 920; x += 175 + index * 22) {
    const px = x + (rand() - 0.5) * 42;
    const py = surface(px);
    foamCrests += `M${px - 22} ${py + 5} Q${px - 18} ${py - 12} ${px - 6} ${py - 8} Q${px - 10} ${py - 20} ${px + 4} ${py - 11} Q${px + 12} ${py - 16} ${px + 18} ${py - 2} Q${px + 26} ${py - 6} ${px + 28} ${py + 6}Z `;
  }
  path(root, foamCrests, {
    fill: paints.foamCream, stroke: '#0D274C', 'stroke-width': 1.35, opacity: 0.88 - index * 0.08
  });

  return (t, surge, crash) => {
    // 整体从右向左澎湃奔涌
    const speed = 285 + index * 115;
    const shiftX = 240 - ((t - 0.06) * speed) + Math.sin(t * 9 + index * 1.4) * 18;
    const baseY = 178 + index * 36 - surge * (34 - index * 8) - crash * (24 - index * 5);
    const scaleY = 0.25 + surge * (0.58 + index * 0.08) + crash * 0.22;
    const op = pulse(t, 0.06 + index * 0.025, 0.18 + index * 0.025, 0.84, 0.97 - index * 0.015);
    put(root, `translate(${shiftX} ${baseY}) scale(1 ${scaleY})`, op);
  };
}

// 浪爪拍落时翻涌的北斋碎浪水雾（用细腻多层版画波沫线条替代呆板白云团！）
function makeFoamCrash(fx, paints) {
  const { scene, group, path } = fx;
  const g = group(scene);
  const rand = randomSource(1559);
  for (let k = 0; k < 5; k++) {
    const cx = -240 + k * 95;
    const h = 42 + (k === 2 ? 32 : k % 2 ? 18 : 6);
    const d = `M${cx - 58} 120 Q${cx - 32} ${120 - h * 0.8} ${cx - 8} ${120 - h * 0.55} Q${cx + 4} ${120 - h} ${cx + 22} ${120 - h * 0.52} Q${cx + 44} ${120 - h * 0.72} ${cx + 62} 120Z`;
    path(g, d, {
      fill: k % 2 === 0 ? paints.foamCream : '#D9F2FA',
      stroke: '#0D274C', 'stroke-width': 1.4, opacity: 0.72 - k * 0.06
    });
  }
  // 碎沫细丝
  let streaks = '';
  for (let i = 0; i < 14; i++) {
    const sx = -290 + i * 44;
    const sy = 104 - rand() * 58;
    streaks += `M${sx} ${sy.toFixed(1)} Q${sx - 28} ${(sy - 14).toFixed(1)} ${sx - 52} ${(sy + 8).toFixed(1)} `;
  }
  path(g, streaks, { stroke: '#FFFDF2', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.78 });
  return (t) => {
    const lift = pulse(t, 0.58, 0.65, 0.72, 0.85);
    const spread = ramp(0.57, 0.85, t);
    put(g, `translate(${lerp(-20, -210, spread)} 118) scale(${lerp(0.6, 1.32, spread)} ${0.08 + lift * 0.68})`, pulse(t, 0.58, 0.63, 0.76, 0.86) * 0.82);
  };
}

// 江户金箔霞云（suyari-gasumi）与八勾玉神环
function makeEdoSkyDecor(fx, paints, main, sub) {
  const { scene, group, path, ring } = fx;
  const sky = group(scene);
  // 上方古典金箔云霞带（淡淡点缀，绝不喧宾夺主）
  path(sky, 'M-640 -220 H-320 Q-290 -220 -290 -206 Q-290 -192 -320 -192 H-410 Q-430 -192 -430 -178 Q-430 -164 -410 -164 H-640Z', { fill: paints.goldBand });
  path(sky, 'M640 -265 H240 Q210 -265 210 -251 Q210 -237 240 -237 H360 Q382 -237 382 -223 Q382 -209 360 -209 H640Z', { fill: paints.goldBand });

  // 淡金八勾玉神纹背环
  const magatama = group(sky, 'translate(-150 -80)');
  ring(magatama, 210, sub, 1.3, '36 14 8 14');
  ring(magatama, 184, '#36E8BA', 0.9, '8 10');
  for (let i = 0; i < 8; i++) {
    path(group(magatama, `rotate(${i * 45}) translate(0 -197) rotate(24)`),
      'M0 -10 C7 -10 10 -2 6 4 C3 9 -2 9 -5 5 C-1 6 1 3 0 -1 C-3 -1 -6 -3 -6 -6 C-6 -9 -3 -10 0 -10Z',
      { fill: i % 2 ? sub : '#62EBD2', opacity: 0.72 }
    );
  }
  return (t, env) => {
    sky.setAttribute('opacity', env * 0.85);
    put(magatama, `translate(-150 -80) rotate(${t * 28}) scale(${lerp(0.84, 1.08, ramp(0, 0.62, t))})`, env * 0.62);
  };
}

// 确定性递归中点位移分形金雷（点缀海啸高潮！）
function buildFractalPts(x0, y0, x1, y1, disp, depth, rand) {
  let pts = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
  let d = disp;
  for (let l = 0; l < depth; l++) {
    const next = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const off = (rand() - 0.5) * 2 * d;
      next.push({ x: (a.x + b.x) * 0.5 + (-dy / len) * off, y: (a.y + b.y) * 0.5 + (dx / len) * off });
      next.push(b);
    }
    pts = next;
    d *= 0.54;
  }
  return pts;
}

function drawGoldenBolt(ctx, x0, y0, x1, y1, seed, th, alpha, main, sub) {
  if (alpha <= 0.02) return;
  const rand = randomSource(seed >>> 0);
  const segLen = Math.hypot(x1 - x0, y1 - y0);
  const mainPts = buildFractalPts(x0, y0, x1, y1, segLen * 0.13, 5, rand);
  const strokePts = (pts, w) => {
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = main; ctx.lineWidth = w * 3.6; ctx.globalAlpha = alpha * 0.30; ctx.stroke();
    ctx.strokeStyle = sub; ctx.lineWidth = w * 1.6; ctx.globalAlpha = alpha * 0.86; ctx.stroke();
    ctx.strokeStyle = '#FFFEE8'; ctx.lineWidth = Math.max(0.8, w * 0.62); ctx.globalAlpha = alpha * 0.99; ctx.stroke();
  };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokePts(mainPts, th);
  const brIdx = 3 + Math.floor(rand() * Math.max(1, mainPts.length - 7));
  const rp = mainPts[brIdx];
  const ang = Math.atan2(y1 - y0, x1 - x0) + (rand() > 0.5 ? 1 : -1) * (0.4 + rand() * 0.55);
  strokePts(buildFractalPts(rp.x, rp.y, rp.x + Math.cos(ang) * segLen * 0.32, rp.y + Math.sin(ang) * segLen * 0.32, segLen * 0.045, 4, rand), th * 0.45);
  ctx.restore();
}

// 盛夏海雾棱镜彩虹拱弧
function drawSeaRainbow(ctx, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ['#FF6B8A', '#FFD166', '#6EF2B2', '#42D8FF', '#9B8CFF'].forEach((c, i) => {
    ctx.globalAlpha = alpha * 0.22;
    ctx.strokeStyle = c;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.ellipse(-60, 150, 560 - i * 16, 370 - i * 14, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  });
  ctx.restore();
}

function drawIbukiTsunami(fx) {
  fx.svg.style.overflow = 'hidden';
  const { scene, svg, add, group, main, sub, opts } = fx;
  const paints = makePaints(fx);

  const bg = add(scene, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: paints.bgSky });
  const updateSky = makeEdoSkyDecor(fx, paints, main, sub);

  // 远景 2 层随行海浪（主海啸背后）
  const farBank0 = makeUkiyoBank(fx, paints, 0);
  const farBank1 = makeUkiyoBank(fx, paints, 1);

  // ★ 核心主角：唯一一股葛饰北斋巨型海啸（5 段仿射剪切翻卷）
  const sheet = makeHokusaiSheet(fx, paints);
  const updateMainWave = makeMainTsunami(fx, sheet);

  // 前景白沫砸浪扇 + 近景 2 层随行木刻浪墙
  const updateCrash = makeFoamCrash(fx, paints);
  const nearBank2 = makeUkiyoBank(fx, paints, 2);
  const nearBank3 = makeUkiyoBank(fx, paints, 3);

  const flash = add(scene, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#EBF8FF', opacity: 0 });

  // 确定性弹道飞沫水珠（墨边白珠，从实测北斋浪脊与爪尖甩飞！）
  const rand = randomSource((opts.seed ?? 155) + 884);
  const drops = Array.from({ length: 240 }, (_, i) => {
    const born = i % 5 === 0 ? 0.56 + 0.14 * rand() : 0.14 + 0.62 * rand();
    const u = rand();
    const f = u * (ridgePts.length - 1);
    const j = Math.min(ridgePts.length - 2, Math.floor(f));
    const a = ridgePts[j];
    const b = ridgePts[j + 1];
    const x0 = a[0] + (b[0] - a[0]) * (f - j);
    const y0 = a[1] + (b[1] - a[1]) * (f - j) + (rand() - 0.5) * 18;
    const pose0 = wavePose(born);
    const src = projectPt(pose0, x0, y0);
    return {
      born,
      life: 0.14 + 0.18 * rand(),
      x: src.x,
      y: src.y,
      dx: -(120 + rand() * 340),
      dy: -60 - rand() * 290,
      r: 1.8 + rand() ** 2 * 6.4,
      warm: i % 7 === 0
    };
  });

  const climaxBolts = [
    [-460, -340, -180, -30, 4.4, 0.00],
    [-120, -350, -38, 48, 5.2, 0.015],
    [210, -340, 22, -62, 4.2, 0.025],
    [430, -320, 185, -8, 3.8, 0.035]
  ];

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(scene, `translate(${640 + sx} ${334 + sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    updateSky(t, env);

    // 盛夏海雾彩虹拱弧
    drawSeaRainbow(back, pulse(t, 0.54, 0.64, 0.82, 0.96));

    // 远景随行波浪
    const surge = pulse(t, 0.08, 0.44, 0.78, 0.96);
    const crash = pulse(t, 0.56, 0.68, 0.76, 0.90);
    farBank0(t, surge, crash);
    farBank1(t, surge, crash);

    // ★ 单股巨型北斋海啸推进与前扑
    sheet.glints.setAttribute('stroke-dashoffset', String(-t * 580));
    sheet.glints.setAttribute('opacity', String((0.46 + 0.18 * Math.cos(16 * t)) * surge));
    updateMainWave(t);

    // 浪爪拍落白沫扇与近景随行波浪
    updateCrash(t);
    nearBank2(t, surge, crash);
    nearBank3(t, surge, crash);

    // 高潮分形金雷劈贯巨浪
    const bucket = Math.floor(t * 22);
    if (t >= 0.08 && t < 0.22) {
      drawGoldenBolt(back, -300, -330, -110, -120, ((opts.seed ?? 155) + bucket * 59) >>> 0, 2.2, pulse(t, 0.08, 0.12, 0.18, 0.22) * 0.7, main, sub);
    }
    if (t >= climaxT - 0.02 && t < 0.86) {
      const bEnv = pulse(t, climaxT - 0.02, climaxT + 0.02, 0.74, 0.86);
      climaxBolts.forEach(([x0, y0, x1, y1, th, d], i) => {
        if (t < climaxT - 0.02 + d) return;
        const flick = Math.sin(bucket * 4.1 + i * 2.5) > -0.35 ? 1 : 0.34;
        drawGoldenBolt(front, x0, y0, x1, y1, ((opts.seed ?? 155) + bucket * 137 + i * 947) >>> 0, th, bEnv * flick, main, sub);
      });
    }

    // 墨边北斋白沫水珠抛射（使用 source-over 保留浮世绘版画实心珠感！）
    front.save();
    front.globalCompositeOperation = 'source-over';
    drops.forEach((d) => {
      const age = (t - d.born) / d.life;
      if (age <= 0 || age >= 1) return;
      const x = d.x + d.dx * age;
      const y = d.y + age * (d.dy + age * 460);
      if (y > 350 || x < -660 || x > 660) return;
      const a = pulse(age, 0, 0.12, 0.65, 1) * env;
      front.globalAlpha = a * 0.96;
      front.fillStyle = d.warm ? '#FFF6CE' : '#FFFDF2';
      front.strokeStyle = '#0D264C';
      front.lineWidth = Math.max(0.7, d.r * 0.28);
      front.beginPath();
      front.arc(x, y, d.r, 0, tau);
      front.fill();
      front.stroke();
    });
    front.restore();

    flash.setAttribute('opacity', (t >= climaxT && t < climaxT + 0.016) ? 0.24 : 0);

    // 细腻青金海雾微光
    if (t >= climaxT - 0.04 && t < 0.94) {
      const q = (t - climaxT + 0.04) / 0.36;
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const x = lerp(380, -640, (p.u + q * 0.95) % 1);
        const y = -160 + (p.v - 0.5) * 340 + q * 95;
        spark(x, y, 22, -6, 1.0 + p.w * 1.9, (1 - q) * 0.72, i % 3 === 0);
      }
    }
  });
  return pass;
}
