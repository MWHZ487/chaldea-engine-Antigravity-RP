import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 154 · 阿尔托莉雅·卡斯特〔狂〕 · 承继宿愿希望之剑（Hope Will Camelot）
// 7.2s 盛夏圣枪巨炮五幕重制（配新绘 154-lance.png 机械花瓣，彻底移除外翻海星与全屏竖条）：
// 1. 0.00–0.26 碧蓝夏穹与阿瓦隆妖精星盘：海面折光水波荡漾（y=146..215），双层铸金圆桌星盘与妖精回路展开。
// 2. 0.20–0.56 六瓣机械护枪内指聚能：6 片 154-lance.png 以底座齿轮铰接于金环上、枪尖向内聚焦环绕中央希望圣剑光刃，中央光缝点亮苍蓝等离子并螺旋吸聚星屑。
// 3. 0.56–0.60 极点顿拍压缩：剑格与枪阵骤锁耀白，画面微颤静止一拍。
// 4. 0.60–0.85 花瓣铰链绽开与同轴圣枪巨炮：巨炮自 y=-260 贯落至审判海面 y=146（严格避开字幕！），9 道湍流苍蓝炽金光带 + 8 重倾斜马赫锥 + 半球圣光穹顶 + 12 芒夏星耀斑 + 熔金海面裂纹。
// 5. 0.85–1.00 收束余韵：光柱凝作细金丝消散，白瓷花瓣优雅回位，金蓝妖精星尘升空。
const petalTex = new URL('../media/154-lance.png', import.meta.url).href;
const defaults = { id: 'castoria_hopeful_will', mainColor: '#3EC4FF', subColor: '#FFE89E', durationMs: 7200 };

const tau = Math.PI * 2;
const impactY = 146;
const originY = -258;
const beamLen = impactY - originY;
const fireStart = 0.60;
const fireEnd = 0.84;

// 154-lance.png (720×960) 实测：枪尖 (360,53)，机械安装座 (360,911)
const petalH = 196;
const petalW = petalH * 720 / 960; // 147
const socketY = petalH * (911 / 960); // 186.0

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawCastoria);
}

// 确定性锁步震屏
function shake(t) {
  let amp = 0;
  if (t >= 0.52 && t < fireStart) {
    amp = 1.8 * ramp(0.52, fireStart, t);
  }
  if (t >= fireStart && t < fireStart + 0.22) {
    amp = 15.0 * (1 - (t - fireStart) / 0.22) ** 1.45;
  } else if (t >= fireStart + 0.04 && t < fireEnd) {
    amp = 3.2 * pulse(t, fireStart + 0.04, fireStart + 0.09, fireEnd - 0.05, fireEnd);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 254) * 0.62 + Math.sin(t * 397 + 1.2) * 0.38) * amp,
    sy: (Math.cos(t * 218 + 0.7) * 0.58 + Math.sin(t * 341 + 2.1) * 0.42) * amp
  };
}

// 铸金阿瓦隆妖精星盘与圆桌刻度
function makeAvalonAstrolabe(fx, parent, main, sub) {
  const { group, path, ring, add } = fx;
  const g = group(parent, 'translate(0 -54)');
  const outer = group(g);
  const inner = group(g);

  ring(outer, 272, sub, 1.8, '58 14 10 14');
  ring(outer, 252, main, 1.2, '3 9');
  ring(outer, 224, sub, 2.2);
  for (let i = 0; i < 12; i++) {
    const sg = group(outer, `rotate(${i * 30})`);
    add(sg, 'line', { x1: 0, y1: -224, x2: 0, y2: -252, stroke: sub, 'stroke-width': i % 3 === 0 ? 2.4 : 1.1 });
    path(sg, 'M0 -276 L5 -264 L0 -256 L-5 -264Z', { fill: i % 2 ? '#FFFFFF' : sub, opacity: 0.9 });
  }
  ring(inner, 178, main, 1.8, '36 10');
  ring(inner, 138, '#FFFFFF', 1.1, '4 10');
  for (let i = 0; i < 6; i++) {
    const sg = group(inner, `rotate(${i * 60})`);
    path(sg, 'M-12 -138 Q0 -164 12 -138', { stroke: sub, 'stroke-width': 1.4, opacity: 0.8 });
    path(sg, 'M0 -184 L6 -170 L0 -158 L-6 -170Z', { fill: main, stroke: '#FFFFFF', 'stroke-width': 0.9 });
  }
  return { g, outer, inner };
}

// 中心同轴希望圣剑光影（Excalibur 黄金十字剑柄 + 炽白光刃）
function makeHopeSword(fx, parent, defs, prefix, main, sub) {
  const { group, path } = fx;
  const goldG = defs.querySelector(`#${prefix}-cas-gold-g`);
  const g = group(parent);

  // 垂直光刃（剑尖指向下方 impactY，剑柄在上方 originY）
  path(g, 'M-22 -140 L-12 72 L0 120 L12 72 L22 -140Z', { fill: main, opacity: 0.34 });
  path(g, 'M-11 -136 L-6 68 L0 108 L6 68 L11 -136Z', { fill: sub, opacity: 0.9 });
  path(g, 'M-5 -134 L-3 66 L0 98 L3 66 L5 -134Z', { fill: '#FFFFFF', opacity: 0.99 });

  // 黄金圣剑护手与宝石
  const hilt = group(g, 'translate(0 -142)');
  path(hilt, 'M-46 -6 Q-22 -16 0 -22 Q22 -16 46 -6 Q24 8 0 12 Q-24 8 -46 -6Z', {
    fill: goldG ? `url(#${prefix}-cas-gold-g)` : sub, stroke: '#FFF7D4', 'stroke-width': 1.4
  });
  path(hilt, 'M-7 -68 L7 -68 L8 -14 L-8 -14Z', { fill: '#16386B', stroke: sub, 'stroke-width': 1.3 });
  for (let i = 0; i < 4; i++) {
    const gy = -60 + i * 11;
    path(hilt, `M-7 ${gy} L7 ${gy + 5}`, { stroke: sub, 'stroke-width': 1.6 });
  }
  path(hilt, 'M0 -84 L10 -72 L0 -62 L-10 -72Z', { fill: sub, stroke: '#FFFFFF', 'stroke-width': 1.1 });
  path(hilt, 'M0 -12 L8 -2 L0 8 L-8 -2Z', { fill: '#FFFFFF', stroke: main, 'stroke-width': 1.4 });
  return g;
}

// 10 道圣光金裂（审判海面落点）
function makeImpactRays(fx, parent, main, sub) {
  const { group, path } = fx;
  const g = group(parent, `translate(0 ${impactY})`);
  const rand = randomSource(1542);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * tau + (rand() - 0.5) * 0.22;
    const maxLen = 130 + rand() * 290;
    let d = 'M0 0';
    for (let s = 1; s <= 4; s++) {
      const f = s / 4;
      const jit = (rand() - 0.5) * 24;
      const px = Math.cos(ang) * maxLen * f - Math.sin(ang) * jit;
      const py = (Math.sin(ang) * maxLen * f + Math.cos(ang) * jit) * 0.2;
      d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    path(g, d, { stroke: main, 'stroke-width': 6.5, 'stroke-linecap': 'round', opacity: 0.45 });
    path(g, d, { stroke: sub, 'stroke-width': 2.8, 'stroke-linecap': 'round', opacity: 0.92 });
    path(g, d, { stroke: '#FFFFFF', 'stroke-width': 1.1, 'stroke-linecap': 'round', opacity: 0.98 });
  }
  return g;
}

// Canvas 2D：盛夏海岸浅水折光与涟漪（位于 y=146..210，绝不挡字幕）
function drawSummerCaustics(ctx, t, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  for (let r = 0; r < 6; r++) {
    const y = impactY + 4 + r * 9;
    const halfW = 360 + r * 52;
    ctx.globalAlpha = alpha * (0.28 - r * 0.036);
    ctx.strokeStyle = r % 2 === 0 ? '#FFFFFF' : main;
    ctx.lineWidth = Math.max(0.8, 2.2 - r * 0.22);
    ctx.beginPath();
    for (let x = -halfW; x <= halfW; x += 28) {
      const wy = y + Math.sin(x * 0.022 + t * 5.2 + r * 1.4) * (2.5 + r * 0.6);
      if (x === -halfW) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  // 浅海光斑倒影
  const cg = ctx.createRadialGradient(0, impactY + 6, 8, 0, impactY + 12, 340);
  cg.addColorStop(0, '#FFFFFF');
  cg.addColorStop(0.28, sub);
  cg.addColorStop(0.62, main);
  cg.addColorStop(1, 'rgba(62,196,255,0)');
  ctx.globalAlpha = alpha * 0.36;
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.ellipse(0, impactY + 10, 350, 34, 0, 0, tau); ctx.fill();
  ctx.restore();
}

// Canvas 2D：同轴希望圣枪巨炮（纤细炽白剑芯 + 柔羽苍蓝金带 + 圆顶弧冠，绝不过曝成白灯泡！）
function drawHopeTorrent(ctx, t, power, surge, main, sub) {
  if (power <= 0.01 || surge <= 0.01) return;
  const maxW = 54 * power + 10 * Math.sin(t * 58) * power;
  const curLen = beamLen * surge;

  ctx.save();
  ctx.translate(0, originY);

  // 1. 柔和圆顶苍蓝炽金光羽（顶部平滑渐隐，无硬切平边！）
  const og = ctx.createLinearGradient(-maxW * 2.1, 0, maxW * 2.1, 0);
  og.addColorStop(0, 'rgba(62,196,255,0)');
  og.addColorStop(0.24, 'rgba(62,196,255,0.34)');
  og.addColorStop(0.42, sub);
  og.addColorStop(0.5, '#FFFFFF');
  og.addColorStop(0.58, sub);
  og.addColorStop(0.76, 'rgba(62,196,255,0.34)');
  og.addColorStop(1, 'rgba(62,196,255,0)');
  ctx.globalAlpha = power * 0.56;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(0, -34 * power);
  ctx.quadraticCurveTo(-maxW * 1.15, curLen * 0.14, -maxW * 1.65, curLen);
  ctx.lineTo(maxW * 1.65, curLen);
  ctx.quadraticCurveTo(maxW * 1.15, curLen * 0.14, 0, -34 * power);
  ctx.closePath();
  ctx.fill();

  // 2. 9 条高速螺旋湍流苍蓝/炽金光带（鲜明可读，不被白芯吞没！）
  for (let b = 0; b < 9; b++) {
    const phase = t * 46 + b * 1.25;
    const spread = (b - 4) * (maxW * 0.34);
    ctx.beginPath();
    for (let s = 0; s <= 14; s++) {
      const f = s / 14;
      const y = f * curLen;
      const wave = Math.sin(f * 9.2 - phase) * (10 + f * 22) * power * ramp(0, 0.16, f);
      const x = spread * (0.28 + f * 0.92) + wave;
      if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = b === 4 ? '#FFFFFF' : b % 3 === 0 ? sub : main;
    ctx.lineWidth = (b === 4 ? 10 : 3.6 + (b % 2) * 3.0) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 4 ? 0.96 : 0.78);
    ctx.stroke();
  }

  // 3. 纤细炽白核心光枪（锋锐如剑而非宽胖梯形！）
  ctx.globalAlpha = power * 0.94;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -24 * power);
  ctx.quadraticCurveTo(-8 * power, curLen * 0.16, -12 * power, curLen);
  ctx.lineTo(12 * power, curLen);
  ctx.quadraticCurveTo(8 * power, curLen * 0.16, 0, -24 * power);
  ctx.closePath();
  ctx.fill();

  // 4. 8 道下冲透视黄金/冰白马赫音爆环
  for (let m = 0; m < 8; m++) {
    const mq = ((t - fireStart - m * 0.028) % 0.19) / 0.19;
    if (t < fireStart + m * 0.028 || mq <= 0 || mq >= 1) continue;
    const my = mq * curLen;
    const rx = (42 + mq * 136) * power;
    ctx.globalAlpha = (1 - mq) * power * 0.90;
    ctx.strokeStyle = m % 2 === 0 ? '#FFFFFF' : sub;
    ctx.lineWidth = Math.max(0.8, 3.8 - mq * 2.4);
    ctx.beginPath(); ctx.ellipse(0, my, rx, rx * 0.21, 0, 0, tau); ctx.stroke();
  }

  // 5. 柔和炮口聚能星晕
  const mg = ctx.createRadialGradient(0, 0, 4, 0, 0, 96 * power);
  mg.addColorStop(0, '#FFFFFF');
  mg.addColorStop(0.28, sub);
  mg.addColorStop(0.62, 'rgba(62,196,255,0.45)');
  mg.addColorStop(1, 'rgba(62,196,255,0)');
  ctx.globalAlpha = power * 0.80;
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.ellipse(0, 0, 96 * power, 68 * power, 0, 0, tau); ctx.fill();

  ctx.restore();
}

// 12 芒盛夏衍射星芒
function drawSummerStar(ctx, cx, cy, size, rot, alpha, main, sub) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(tau / 12);
    const len = i % 3 === 0 ? size : i % 2 === 0 ? size * 0.62 : size * 0.36;
    const w = i % 3 === 0 ? size * 0.08 : size * 0.04;
    ctx.globalAlpha = alpha * (i % 3 === 0 ? 0.94 : 0.62);
    ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? sub : main;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w);
    ctx.lineTo(-w * 0.5, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCastoria(fx) {
  const { scene, svg, add, group, halo, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-cas-bg-g`, cx: '50%', cy: '44%', r: '78%' });
  for (const [o, c, a] of [[0, '#1A4B8E', 0.14], [0.55, '#091E46', 0.44], [1, '#030818', 0.82]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const goldG = add(defs, 'linearGradient', { id: `${prefix}-cas-gold-g`, x1: '0', y1: '0', x2: '1', y2: '1' });
  for (const [o, c] of [[0, '#FFF7CC'], [0.42, '#FFD25A'], [0.78, '#B87616'], [1, '#FFF1A8']]) {
    add(goldG, 'stop', { offset: o, 'stop-color': c });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-cas-bg-g)` });

  // 阿瓦隆圆桌金环星盘
  const astro = makeAvalonAstrolabe(fx, root, main, sub);

  // 落点海面金裂
  const fissures = makeImpactRays(fx, root, main, sub);

  // 6 片白瓷机械护枪花瓣（底座齿轮铰接于圆环，枪尖内指聚能 → 击发时铰链绽放成炮口光圈！）
  const ringPivot = group(root, 'translate(0 -54)');
  const petals = Array.from({ length: 6 }, (_, i) => {
    const spoke = group(ringPivot);
    const mover = group(spoke);
    // 机械连接臂 + 苍蓝发光缝芯 + 154-lance.png 贴图
    const img = add(mover, 'image', {
      href: petalTex, x: -petalW / 2, y: -socketY, width: petalW, height: petalH,
      preserveAspectRatio: 'xMidYMid meet'
    });
    if (i === 0) img.onerror = () => opts.onTextureError?.();
    // 底座金色铰链节点
    add(mover, 'circle', { cx: 0, cy: 0, r: 9, fill: '#122A54', stroke: sub, 'stroke-width': 2.2 });
    add(mover, 'circle', { cx: 0, cy: 0, r: 3.5, fill: '#FFFFFF' });
    // 花瓣中央光缝等离子辉光条
    const slitGlow = add(mover, 'rect', { x: -4.2, y: -146, width: 8.4, height: 96, rx: 4, fill: main, opacity: 0 });
    return { spoke, mover, slitGlow, ang: i * 60 };
  });

  // 中心希望圣剑光刃
  const sword = makeHopeSword(fx, root, defs, prefix, main, sub);

  const impactHalo = halo(root, 320, 180, 0);
  const flashBlue = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#DDF6FF', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    // 盛夏浅海折光水波
    drawSummerCaustics(back, t, env * 0.9, main, sub);

    // 妖精圆桌星盘
    const aScale = lerp(0.82, 1.08, ramp(0, 0.54, t)) * (1 + 0.08 * pulse(t, fireStart, fireStart + 0.08, fireEnd - 0.06, fireEnd));
    put(astro.g, `translate(0 -54) scale(${aScale})`, env * 0.88);
    put(astro.outer, `rotate(${t * 28})`);
    put(astro.inner, `rotate(${-t * 46})`);

    // 6 片白瓷机械花瓣：外环入场 → 内指锁定聚能舱 → 击发瞬间绽开后坐！
    const enter = easeOutCubic(clamp((t - 0.08) / 0.24));
    const lock = ramp(0.26, 0.54, t);
    const bloom = easeOutCubic(clamp((t - fireStart) / 0.14));
    const exit = 1 - ramp(0.86, 0.99, t);
    const rad = lerp(252, 208, lock) + bloom * 68;
    const petalRot = 180 + lerp(28, 0, lock) - bloom * 18; // 180° 让枪尖精准朝内指向中心 (0,0)！
    const globalSpin = lerp(-38, 0, lock) + bloom * 30 + t * 14;
    const slitPow = ramp(0.30, 0.56, t) * (1 - ramp(0.82, 0.95, t));

    put(ringPivot, `translate(0 -54) rotate(${globalSpin})`, enter * exit);
    petals.forEach((p, idx) => {
      put(p.spoke, `rotate(${p.ang})`);
      put(p.mover, `translate(0 ${-rad}) rotate(${petalRot}) scale(${lerp(0.66, 0.98, enter) * (1 + bloom * 0.10)})`);
      p.slitGlow.setAttribute('opacity', slitPow * (0.65 + 0.35 * Math.sin(t * 22 + idx)));
    });

    // 中心希望圣剑蓄能显现（击发瞬间融进圣枪巨炮）
    const swIn = ramp(0.22, 0.44, t);
    const swOut = 1 - ramp(fireStart + 0.02, fireStart + 0.16, t);
    const tremor = pulse(t, 0.52, fireStart, fireStart, fireStart + 0.01) * Math.sin(t * 240) * 1.8;
    put(sword, `translate(${tremor} ${lerp(-120, -40, swIn)}) scale(${lerp(0.75, 1.06, ramp(0.30, 0.58, t))})`, swIn * swOut * 0.96);

    // 第四幕：同轴圣枪巨炮轰击（terminates cleanly at impactY=146）
    const bSurge = easeOutCubic(clamp((t - fireStart) / 0.048));
    const bPow = pulse(t, fireStart, fireStart + 0.025, fireEnd - 0.10, fireEnd + 0.04);
    drawHopeTorrent(front, t, bPow, bSurge, main, sub);

    // 落点半球阿瓦隆圣光穹顶 + 地面裂纹 + 扩散波环
    fissures.setAttribute('opacity', pulse(t, fireStart + 0.03, fireStart + 0.08, 0.84, 0.98));
    if (bPow > 0.04) {
      const domeR = lerp(36, 225, bPow);
      const dg = front.createRadialGradient(0, impactY, 8, 0, impactY, domeR);
      dg.addColorStop(0, '#FFFFFF');
      dg.addColorStop(0.24, 'rgba(255,232,158,0.68)');
      dg.addColorStop(0.62, 'rgba(62,196,255,0.34)');
      dg.addColorStop(1, 'rgba(62,196,255,0)');
      front.save();
      front.globalAlpha = bPow * 0.58;
      front.fillStyle = dg;
      front.beginPath();
      front.ellipse(0, impactY, domeR * 1.28, domeR * 0.64, 0, Math.PI, tau);
      front.closePath();
      front.fill();
      front.restore();
    }
    for (let k = 0; k < 3; k++) {
      const rq = (t - (fireStart + 0.02 + k * 0.045)) / 0.30;
      if (rq > 0 && rq < 1) {
        front.save();
        front.globalAlpha = (1 - rq) ** 1.3 * 0.88;
        front.strokeStyle = k === 0 ? '#FFFFFF' : sub;
        front.lineWidth = Math.max(0.8, (1 - rq) * 5.2);
        front.beginPath();
        front.ellipse(0, impactY, lerp(44, 480 + k * 70, easeOutCubic(rq)), lerp(10, 96 + k * 16, easeOutCubic(rq)), 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    // 12 芒盛夏星耀斑（极点顿拍 + 落点爆闪）
    const preStar = pulse(t, 0.54, fireStart - 0.008, fireStart, fireStart + 0.03);
    drawSummerStar(front, 0, -54, lerp(36, 175, preStar), t * 2.2, preStar * 0.96, main, sub);
    drawSummerStar(front, 0, impactY - 12, lerp(60, 240, bPow), -t * 1.8, bPow * 0.94, main, sub);

    put(impactHalo, `translate(0 ${impactY})`);
    impactHalo.setAttribute('opacity', bPow * 0.82);
    flashBlue.setAttribute('opacity', (t >= fireStart && t < fireStart + 0.026) ? 0.56 : 0);

    // 粒子：蓄能期向中心吸聚，击发期喷溅金蓝星火，尾声飘升妖精尘
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (t >= 0.30 && t < fireStart) {
        const q = ramp(0.30, fireStart, t);
        const rad = lerp(290 + p.u * 260, 18, q ** 1.15);
        const ang = p.a + t * 3.6;
        spark(Math.cos(ang) * rad * 1.15, -54 + Math.sin(ang) * rad * 0.92, -Math.cos(ang) * 20, -Math.sin(ang) * 16, 1.0 + p.w * 1.9, q * 0.78, i % 2 === 0);
      } else if (t >= fireStart && t < 0.94) {
        const q = (t - fireStart) / 0.34;
        const r = (40 + p.u * 540) * q ** 0.72;
        spark(p.c * r * 1.25, impactY + p.s * r * 0.56 - q * 80, -p.c * 32, -p.s * 20, 1.2 + p.w * 2.4, (1 - q) * 0.85, i % 2 === 0);
      } else {
        const y = 210 - ((t * 115 + p.u * 560) % 560);
        const x = (p.v - 0.5) * 1140 + Math.sin(t * 3.2 + p.a) * 28;
        light(back, x, y, 3.5 + p.w * 8, 3.5 + p.w * 8, env * 0.32, i % 3 === 0);
      }
    }
  });
  return pass;
}
