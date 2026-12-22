import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 040 · 阿塔兰忒 · 诉状的箭书（Phoebus Catastrophe）
// 5.6s 五拍编排：斜向箭雨由远及近铺满上半幅
// 1. 0.00–0.18 苍翠猎夜开启：阿波罗日轮与阿耳忒弥斯弦月双徽在左上夜空共鸣
// 2. 0.18–0.36 天穹之弓 Tauropolos 张满：翠风缠绕双矢飞向天顶裂开金色神域裂隙
// 3. 0.36–0.42 星芒诉状瞬停：天顶炸开翡翠金双色十字星耀，箭雨蓄势待发
// 4. 0.42–0.80 斜向箭雨由远及近铺满上半幅：远景细金流线→中景翠羽光矢→近景巨幅疾箭三层视差覆盖全幅上半天空并斜击地面
// 5. 0.80–1.00 余羽流风：零星余矢掠过，翠色微风与淡金星屑安静消散
const defaults = {
  id: 'atalante_phoebus_catastrophe',
  mainColor: '#3CE09B',
  subColor: '#FFE47A',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawAtalante);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.42 && t < 0.78) {
    const wave = 0.65 + 0.35 * Math.sin(t * 78);
    amp = 6.2 * pulse(t, 0.42, 0.47, 0.70, 0.80) * wave;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 255) * 0.6 + Math.cos(t * 380) * 0.4) * amp,
    sy: (Math.cos(t * 224 + 0.8) * 0.6 + Math.sin(t * 342) * 0.4) * amp
  };
}

// 绘制单支斜向光箭（Canvas 2D）
function drawArrow(ctx, x, y, len, thick, angle, color, coreColor, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  // 外层光羽尾迹
  const g = ctx.createLinearGradient(-len, 0, len * 0.25, 0);
  g.addColorStop(0, 'rgba(60,224,155,0)');
  g.addColorStop(0.65, color);
  g.addColorStop(1, coreColor);
  ctx.strokeStyle = g;
  ctx.lineWidth = thick * 1.9;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.lineTo(len * 0.14, 0);
  ctx.stroke();

  // 锐利白金箭芯
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(0.8, thick * 0.55);
  ctx.beginPath();
  ctx.moveTo(-len * 0.55, 0);
  ctx.lineTo(len * 0.22, 0);
  ctx.stroke();

  // 箭头菱形锋尖
  const hw = thick * 2.1;
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.moveTo(len * 0.34, 0);
  ctx.lineTo(len * 0.08, -hw);
  ctx.lineTo(len * 0.14, 0);
  ctx.lineTo(len * 0.08, hw);
  ctx.closePath();
  ctx.fill();

  // 尾羽（近中景可见）
  if (thick >= 2.0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.8, thick * 0.45);
    ctx.beginPath();
    ctx.moveTo(-len * 0.72, 0);
    ctx.lineTo(-len * 0.9, -hw * 1.15);
    ctx.moveTo(-len * 0.72, 0);
    ctx.lineTo(-len * 0.9, hw * 1.15);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAtalante(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 翡翠夜空渐变
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-bg`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#08291E', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '48%', 'stop-color': '#071B1A', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#040B0C', 'stop-opacity': 0.95 });

  // 天顶裂缝光带
  const riftGrad = add(defs, 'linearGradient', { id: `${prefix}-rift`, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
  add(riftGrad, 'stop', { offset: '0%', 'stop-color': main, 'stop-opacity': 0 });
  add(riftGrad, 'stop', { offset: '35%', 'stop-color': sub, 'stop-opacity': 0.92 });
  add(riftGrad, 'stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(riftGrad, 'stop', { offset: '65%', 'stop-color': main, 'stop-opacity': 0.9 });
  add(riftGrad, 'stop', { offset: '100%', 'stop-color': sub, 'stop-opacity': 0 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // Beat 1: 双神徽记（阿波罗日轮 + 阿耳忒弥斯弦月）
  const crestGroup = group(root);
  const apolloG = group(crestGroup, 'translate(-355 -175)');
  add(apolloG, 'circle', { r: 62, stroke: sub, 'stroke-width': 2.0, 'stroke-dasharray': '12 8', opacity: 0.85 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau;
    add(apolloG, 'line', {
      x1: (Math.cos(a) * 66).toFixed(1), y1: (Math.sin(a) * 66).toFixed(1),
      x2: (Math.cos(a) * 86).toFixed(1), y2: (Math.sin(a) * 86).toFixed(1),
      stroke: sub, 'stroke-width': i % 2 === 0 ? 2.4 : 1.2, opacity: 0.8
    });
  }
  const artemisG = group(crestGroup, 'translate(-225 -175)');
  path(artemisG, 'M-16 -54 A54 54 0 1 1 -16 54 A40 46 0 1 0 -16 -54Z', {
    fill: 'none', stroke: main, 'stroke-width': 2.6, opacity: 0.9
  });
  add(artemisG, 'circle', { r: 68, stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '4 10', opacity: 0.65 });

  // Beat 2: 精雕天穹之弓 Tauropolos（左上位置斜指天顶）
  const bowGroup = group(root);
  // 双弧玄黑翠金弓身
  path(bowGroup, 'M-78 96 Q-12 42 0 0 Q-12 -42 -78 -96', { stroke: '#0F3D2D', 'stroke-width': 11, 'stroke-linecap': 'round' });
  path(bowGroup, 'M-78 96 Q-12 42 0 0 Q-12 -42 -78 -96', { stroke: main, 'stroke-width': 4.5, 'stroke-linecap': 'round' });
  path(bowGroup, 'M-76 94 Q-10 40 2 0 Q-10 -40 -76 -94', { stroke: sub, 'stroke-width': 1.6, 'stroke-linecap': 'round' });
  const bowStr = path(bowGroup, 'M-78 -96 L-120 0 L-78 96', { stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0.92 });
  // 诉状双矢
  const twinArrow = group(bowGroup);
  path(twinArrow, 'M-118 -5 L68 -5 L88 -5 M66 -12 L88 -5 L66 2', { stroke: sub, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  path(twinArrow, 'M-118 5 L68 5 L88 5 M66 -2 L88 5 L66 12', { stroke: main, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  halo(twinArrow, 48, 18, 0.72);

  // 天顶金色裂隙（诉状上达双神后撕开苍穹）
  const skyRift = group(root);
  path(skyRift, 'M-620 -252 Q-120 -305 620 -225 L620 -202 Q-120 -268 -620 -238Z', {
    fill: `url(#${prefix}-rift)`, opacity: 0.88
  });
  const skyFlare = glint(root, -40, -255, 195, '#FFFFFF');

  // 飞升的诉状双矢
  const ascentArrow = group(root);
  add(ascentArrow, 'line', { x1: 0, y1: 0, x2: -135, y2: 75, stroke: sub, 'stroke-width': 4.0, opacity: 0.9 });
  add(ascentArrow, 'line', { x1: 0, y1: -8, x2: -135, y2: 67, stroke: main, 'stroke-width': 3.0, opacity: 0.85 });
  halo(ascentArrow, 28, 28, 0.85);

  // 确定性三层视差斜向箭雨池（far / mid / near 铺满上半幅并由远及近推进！）
  const rand = randomSource((opts.seed ?? 40) + 331);
  const rainAngle = 0.44; // 约 25° 斜向右下俯冲
  const dirX = Math.cos(rainAngle);
  const dirY = Math.sin(rainAngle);

  const farArrows = Array.from({ length: 68 }, () => ({
    x0: -780 + rand() * 1480,
    y0: -430 + rand() * 210,
    delay: 0.41 + rand() * 0.24,
    dur: 0.22 + rand() * 0.14,
    len: 75 + rand() * 85,
    thick: 1.0 + rand() * 0.7,
    isGold: rand() < 0.55
  }));
  const midArrows = Array.from({ length: 48 }, () => ({
    x0: -760 + rand() * 1440,
    y0: -440 + rand() * 220,
    delay: 0.45 + rand() * 0.24,
    dur: 0.19 + rand() * 0.12,
    len: 140 + rand() * 120,
    thick: 2.2 + rand() * 1.4,
    isGold: rand() < 0.42
  }));
  const nearArrows = Array.from({ length: 24 }, () => ({
    x0: -720 + rand() * 1360,
    y0: -450 + rand() * 220,
    delay: 0.49 + rand() * 0.22,
    dur: 0.16 + rand() * 0.10,
    len: 230 + rand() * 150,
    thick: 3.8 + rand() * 2.2,
    isGold: rand() < 0.36
  }));

  // 上半幅翠金散射天幕光带
  const canopyGlow = halo(root, 680, 210, 0);
  put(canopyGlow, 'translate(40 -175)');

  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FFF5', opacity: 0 });

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.88, 1);
    bg.setAttribute('opacity', env);

    // Beat 1: 双神徽记
    const crestOp = pulse(t, 0.02, 0.14, 0.36, 0.50);
    put(crestGroup, `translate(0 0) scale(${lerp(0.92, 1.04, ramp(0, 0.36, t)).toFixed(3)})`, (crestOp * 0.82).toFixed(2));
    apolloG.setAttribute('transform', `translate(-355 -175) rotate(${(t * 28).toFixed(1)})`);

    // Beat 2: 弓身出现并拉弦发射
    const bowOp = pulse(t, 0.08, 0.18, 0.36, 0.48);
    const pull = ramp(0.14, 0.29, t) * (1 - ramp(0.29, 0.315, t));
    put(bowGroup, `translate(-410 45) rotate(-52) scale(1.05)`, bowOp.toFixed(2));
    bowStr.setAttribute('d', `M-78 -96 L${lerp(-82, -138, pull).toFixed(1)} 0 L-78 96`);
    put(twinArrow, `translate(${lerp(0, -52, pull).toFixed(1)} 0)`, (bowOp * (1 - ramp(0.295, 0.31, t))).toFixed(2));

    // 双矢飞向天顶
    const ascQ = clamp((t - 0.295) / 0.095);
    const ascOp = pulse(t, 0.295, 0.31, 0.37, 0.40);
    put(ascentArrow, `translate(${lerp(-350, -40, ascQ).toFixed(1)} ${lerp(-15, -255, ascQ).toFixed(1)})`, ascOp.toFixed(2));

    // Beat 3: 天顶裂隙开启 & 双神星芒爆发
    const riftOp = pulse(t, 0.36, 0.41, 0.72, 0.86);
    skyRift.setAttribute('opacity', (riftOp * 0.92).toFixed(2));
    canopyGlow.setAttribute('opacity', (riftOp * 0.56).toFixed(2));
    const flareOp = pulse(t, 0.365, 0.40, 0.44, 0.58);
    put(skyFlare, `translate(-40 -255) scale(${lerp(0.2, 1.48, flareOp).toFixed(2)}) rotate(${t * 22})`, flareOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.385 && t < 0.412 ? (0.45 * (1 - (t - 0.385) / 0.027)).toFixed(2) : 0);

    // Beat 4: 三层视差斜向箭雨（由远及近铺满上半幅）
    const rainActive = t >= 0.40 && t <= 0.88;
    if (rainActive) {
      front.save();
      front.globalCompositeOperation = 'lighter';

      // 远景（细密金翠流线覆盖整个上半天空）
      farArrows.forEach((ar) => {
        const q = (t - ar.delay) / ar.dur;
        if (q <= 0 || q >= 1) return;
        const dist = 540 * q;
        const x = ar.x0 + dirX * dist;
        const y = ar.y0 + dirY * dist;
        if (y > 85) return; // 主要铺满上半幅营造天际箭幕
        const a = Math.sin(q * Math.PI) * 0.58;
        drawArrow(front, x, y, ar.len, ar.thick, rainAngle, ar.isGold ? sub : main, '#FFF7CE', a);
      });

      // 中景（清晰翡翠/黄金羽矢）
      midArrows.forEach((ar) => {
        const q = (t - ar.delay) / ar.dur;
        if (q <= 0 || q >= 1) return;
        const dist = 820 * q;
        const x = ar.x0 + dirX * dist;
        const y = ar.y0 + dirY * dist;
        const a = Math.sin(q * Math.PI) * 0.82;
        drawArrow(front, x, y, ar.len, ar.thick, rainAngle, ar.isGold ? sub : main, '#FFFFFF', a);
        if (q > 0.72 && y > 130 && y < 270) {
          light(front, x, y, 24, 10, (1 - q) * 1.4, true);
        }
      });

      // 近景（巨大疾矢划过镜头前缘，强化纵深感）
      nearArrows.forEach((ar) => {
        const q = (t - ar.delay) / ar.dur;
        if (q <= 0 || q >= 1) return;
        const dist = 1080 * q;
        const x = ar.x0 + dirX * dist;
        const y = ar.y0 + dirY * dist;
        const a = Math.sin(q * Math.PI) * 0.96;
        drawArrow(front, x, y, ar.len, ar.thick, rainAngle, ar.isGold ? sub : main, '#FFFFFF', a);
      });

      front.restore();
    }

    // 风流与星屑粒子
    if (t >= 0.40 && t < 0.84) {
      const rp = pulse(t, 0.40, 0.46, 0.72, 0.84);
      for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
        const p = pool[i];
        const f = (t * 2.4 + p.u) % 1;
        const x = -640 + f * 1360;
        const y = -340 + p.v * 420 + f * 190;
        spark(x, y, -dirX * (22 + p.w * 42), -dirY * (22 + p.w * 42), 0.9 + p.z * 1.5, rp * 0.65, i % 3 === 0);
      }
    } else if (t >= 0.80) {
      const fade = pulse(t, 0.80, 0.84, 0.94, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.2); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1180 + Math.sin(t * 4 + i) * 18;
        const y = -280 + p.v * 460;
        light(front, x, y, 2.8 + p.w * 5.2, 2.8 + p.w * 5.2, fade * 0.42, i % 2 === 0);
      }
    }
  });
}
