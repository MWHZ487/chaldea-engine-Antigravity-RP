import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 苍白骑士 · 死之苍白骑士（Doomsday Come）
// 6.2s 五拍编排：灰白病疫雾幕 → 菌丝蹄印与启示录四印 → 第四印裂开凝寂 → 幽绿镰影横斩 → 尸雾余寒
// 1. 0.00–0.22 灰白雾幕降临：冷青灰病疫雾幕吞没全景，腐朽气旋缓慢翻涌
// 2. 0.22–0.46 菌丝蹄印与四印圆环：腐朽菌丝自下角蔓延，六枚幽绿骸骨蹄印依次踏落，天穹浮现启示录四印苍白圆环
// 3. 0.46–0.54 第四印启封死寂：第四枚苍白蜡印骤然崩裂，幽冷白光与死寂微颤锁死天幕
// 4. 0.54–0.82 幽绿镰影横斩：巨型苍白死神镰刃横斩全屏，劈碎四印圆环并迸发剧烈孢子与骨屑冲击
// 5. 0.82–1.00 尸雾散尽：横斩裂痕冷却为纤细苍白光丝，随冷灰尘埃缓缓熄灭
const defaults = {
  id: 'pale_rider_doomsday',
  mainColor: '#7CD6C6',
  subColor: '#1A2930',
  durationMs: 6200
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
  return playTemplate(container, opts, defaults, drawPaleRider);
}

function shake(t) {
  let amp = 0;
  let biasX = 1;
  if (t >= 0.46 && t < 0.54) {
    amp = 2.0 * ramp(0.46, 0.54, t);
  } else if (t >= 0.54 && t < 0.74) {
    amp = 15.5 * (1 - (t - 0.54) / 0.20) ** 1.4;
    biasX = 1.55;
  } else if (t >= 0.74 && t < 0.86) {
    amp = 2.6 * (1 - ramp(0.74, 0.86, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 238) * 0.6 + Math.cos(t * 384 + 0.5) * 0.4) * amp * biasX,
    sy: (Math.cos(t * 282 + 1.1) * 0.55 + Math.sin(t * 412 + 2.0) * 0.45) * amp * 0.72
  };
}

// 递归生成腐朽菌丝分叉 SVG 路径
function buildMycelium(startX, startY, angle, len, depth, rand, out) {
  if (depth <= 0 || len < 14) return;
  const cx = startX + Math.cos(angle + (rand() - 0.5) * 0.35) * len * 0.52;
  const cy = startY + Math.sin(angle + (rand() - 0.5) * 0.35) * len * 0.52;
  const ex = startX + Math.cos(angle) * len;
  const ey = startY + Math.sin(angle) * len;
  out.push(`M${startX.toFixed(1)} ${startY.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
  const branches = depth >= 3 ? 2 : rand() > 0.3 ? 2 : 1;
  for (let i = 0; i < branches; i++) {
    const spread = (i === 0 ? -1 : 1) * (0.28 + rand() * 0.42);
    buildMycelium(ex, ey, angle + spread, len * (0.64 + rand() * 0.18), depth - 1, rand, out);
  }
}

// 幽绿骸骨蹄印形状
function hoofprintPath() {
  return 'M-18 -12 C-24 2 -16 18 0 22 C16 18 24 2 18 -12 C11 -6 6 -4 0 -5 C-6 -4 -11 -6 -18 -12 Z';
}

function drawPaleRider(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const existingDefs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${existingDefs?.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;
  const defs = existingDefs || add(svg, 'defs');
  const rand = randomSource((opts.seed ?? 666) + 23);

  // 灰白冷雾末世背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '40%', r: '92%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#2B444A', 'stop-opacity': 0.88 });
  add(bgGrad, 'stop', { offset: '52%', 'stop-color': '#132026', 'stop-opacity': 0.94 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#060C0E', 'stop-opacity': 0.98 });

  // 病疫雾幕渐变
  const mistGrad = add(defs, 'linearGradient', { id: `${prefix}-mist`, x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
  add(mistGrad, 'stop', { offset: '0%', 'stop-color': '#C6DAD8', 'stop-opacity': 0.16 });
  add(mistGrad, 'stop', { offset: '55%', 'stop-color': '#8FB8B3', 'stop-opacity': 0.24 });
  add(mistGrad, 'stop', { offset: '100%', 'stop-color': '#1A2930', 'stop-opacity': 0.45 });

  // 巨型幽绿镰影刃渐变
  const scytheGrad = add(defs, 'linearGradient', { id: `${prefix}-scythe`, x1: '0%', y1: '50%', x2: '100%', y2: '50%' });
  add(scytheGrad, 'stop', { offset: '0%', 'stop-color': '#7CD6C6', 'stop-opacity': 0 });
  add(scytheGrad, 'stop', { offset: '22%', 'stop-color': main, 'stop-opacity': 0.85 });
  add(scytheGrad, 'stop', { offset: '62%', 'stop-color': '#DDFEF8', 'stop-opacity': 0.98 });
  add(scytheGrad, 'stop', { offset: '86%', 'stop-color': '#FFFFFF', 'stop-opacity': 1 });
  add(scytheGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0.25 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });
  const mistCurtain = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-mist)`, opacity: 0 });

  // 缓慢翻涌的灰白雾层带
  const fogGroup = group(root);
  const fogBands = Array.from({ length: 6 }, (_, i) => {
    const y = -220 + i * 94 + (rand() - 0.5) * 26;
    const rx = 320 + rand() * 240;
    const ry = 42 + rand() * 34;
    const el = add(fogGroup, 'ellipse', {
      cx: (rand() - 0.5) * 420,
      cy: y,
      rx,
      ry,
      fill: i % 2 === 0 ? '#BFD6D2' : '#7BA6A1',
      opacity: 0.08 + (i % 3) * 0.04
    });
    return { el, baseX: parseFloat(el.getAttribute('cx')), drift: (i % 2 === 0 ? 1 : -1) * (48 + rand() * 44) };
  });

  // Beat 2: 腐朽菌丝脉络（自左右下角向内侵蚀）
  const mycGroup = group(root);
  const mycLeft = [];
  const mycRight = [];
  buildMycelium(-650, 320, -0.58, 130, 4, rand, mycLeft);
  buildMycelium(-580, 340, -0.22, 120, 3, rand, mycLeft);
  buildMycelium(650, 320, Math.PI + 0.58, 130, 4, rand, mycRight);
  buildMycelium(580, 340, Math.PI + 0.22, 120, 3, rand, mycRight);
  const mycPaths = [...mycLeft, ...mycRight].map((d, idx) => {
    const el = path(mycGroup, d, {
      stroke: idx % 3 === 0 ? '#CBEBE5' : main,
      'stroke-width': idx % 4 === 0 ? 2.4 : 1.3,
      'stroke-linecap': 'round',
      opacity: 0
    });
    el.setAttribute('stroke-dasharray', '180 180');
    return { el, delay: (idx % 7) * 0.025 };
  });

  // Beat 2: 六枚幽绿骸骨蹄印（沿地平踏印行进）
  const hoofGroup = group(root);
  const hoofprints = Array.from({ length: 6 }, (_, i) => {
    const x = lerp(-440, 420, i / 5);
    const y = 212 + (i % 2 === 0 ? -18 : 16);
    const g = group(hoofGroup, `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(i % 2 === 0 ? 8 : -6) + 90}) scale(1.15)`);
    add(g, 'ellipse', { rx: 32, ry: 22, fill: main, opacity: 0.14 });
    path(g, hoofprintPath(), { stroke: '#D6F5EF', 'stroke-width': 2.2, fill: '#12262A', opacity: 0.92 });
    path(g, 'M-6 -4 L2 14 M8 -2 L4 12', { stroke: main, 'stroke-width': 1.4, opacity: 0.72 });
    g.setAttribute('opacity', 0);
    return { g, startT: 0.18 + i * 0.042 };
  });

  // Beat 2-3: 天穹启示录四印苍白圆环
  const sealCenterY = -98;
  const sealWheel = group(root, `translate(0 ${sealCenterY})`);
  const sealHalo = halo(sealWheel, 240, 240, 0);
  const outerRing = add(sealWheel, 'circle', { r: 178, stroke: '#D6EAE6', 'stroke-width': 2.2, 'stroke-dasharray': '28 14', opacity: 0.85 });
  const midRing = add(sealWheel, 'circle', { r: 138, stroke: main, 'stroke-width': 1.8, opacity: 0.88 });
  const innerRing = add(sealWheel, 'circle', { r: 96, stroke: '#D6EAE6', 'stroke-width': 1.4, 'stroke-dasharray': '10 10', opacity: 0.78 });
  // 四枚启示录蜡印（上下左右，第四枚居中下最耀眼）
  const fourSeals = [0, 1, 2, 3].map((idx) => {
    const a = (idx / 4) * tau - Math.PI / 2;
    const x = Math.cos(a) * 158;
    const y = Math.sin(a) * 158;
    const g = group(sealWheel, `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    const isFourth = idx === 2;
    path(g, 'M0 -24 L18 0 L0 24 L-18 0Z', {
      fill: isFourth ? main : '#243C42',
      stroke: isFourth ? '#FFFFFF' : '#CBE4DF',
      'stroke-width': isFourth ? 2.4 : 1.6
    });
    path(g, 'M-6 0 L6 0 M0 -8 L0 8', { stroke: isFourth ? '#0B1B1E' : main, 'stroke-width': 1.8 });
    return g;
  });
  // 第四印启封裂纹
  const sealCrack = path(sealWheel, 'M-190 -40 L-62 -10 L0 24 L74 -16 L186 28 M0 -160 L-14 -42 L0 24 L20 148', {
    stroke: '#E8FFF9',
    'stroke-width': 2.4,
    'stroke-linecap': 'round',
    opacity: 0
  });

  // Beat 3: 寒芒凝点
  const holdGlint = glint(root, 0, sealCenterY, 1, '#E8FFF9');

  // Beat 4: 巨型幽绿死神镰影横斩
  const scytheGroup = group(root);
  const scytheHalo = halo(scytheGroup, 580, 140, 0);
  // 外层弧形苍白镰刃
  const scytheOuter = path(scytheGroup, 'M-720 112 Q-60 -138 740 -82 Q-40 -26 -720 112 Z', {
    fill: `url(#${prefix}-scythe)`,
    opacity: 0
  });
  // 内层白炽锋线
  const scytheEdge = path(scytheGroup, 'M-720 108 Q-40 -106 740 -80', {
    stroke: '#FFFFFF',
    'stroke-width': 5.5,
    'stroke-linecap': 'round',
    fill: 'none',
    opacity: 0
  });
  // 背面暗影撕裂带
  const scytheShadow = path(scytheGroup, 'M-710 132 Q-30 -64 730 -54 Q-50 28 -710 132 Z', {
    fill: '#0A161A',
    opacity: 0
  });
  // 第二道交错副镰痕
  const scytheSub = path(scytheGroup, 'M-690 -42 Q60 120 710 -12 Q40 44 -690 -42 Z', {
    fill: main,
    opacity: 0
  });

  // 余痕苍白横裂线
  const scarLine = add(root, 'line', { x1: -680, y1: 38, x2: 680, y2: -38, stroke: '#DCFAF4', 'stroke-width': 2.2, opacity: 0 });

  // 冷青白闪屏
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#D9FAF2', opacity: 0 });

  // Canvas 叠加层：病疫雾孢子、幽绿蹄火与横斩骨屑风暴
  const drawParticles = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    back.save();
    front.save();
    back.translate(sx, sy);
    front.translate(sx, sy);

    // Beat 1-3: 弥漫病疫尘埃孢子
    const sporeOp = pulse(t, 0.04, 0.22, 0.80, 0.98);
    if (sporeOp > 0.01) {
      for (const p of pool) {
        if (p.i > 220) break;
        const drift = (t * (0.28 + p.u * 0.45) + p.v) % 1;
        const x = (p.w - 0.5) * 1240 + Math.sin(drift * tau + p.z * 6) * 42;
        const y = lerp(-290, 290, (p.z + drift * 0.35) % 1);
        const a = sporeOp * (0.24 + p.u * 0.42);
        spark(x, y, -8, 10, 1.3 + p.v * 1.9, a, p.i % 4 === 0);
      }
    }

    // Beat 3: 第四印启封寒光
    const sealHold = pulse(t, 0.46, 0.51, 0.535, 0.56);
    if (sealHold > 0.01) {
      light(front, 0, sealCenterY, 210 * sealHold, 210 * sealHold, sealHold * 0.8, true);
    }

    // Beat 4: 幽绿镰影横斩爆发骨屑与苍白气浪
    const slashPop = pulse(t, 0.54, 0.565, 0.72, 0.90);
    if (slashPop > 0.01) {
      const dt = clamp((t - 0.54) / 0.28);
      light(front, lerp(-420, 420, easeOutExpo(dt)), 0, 460 * (1 - dt * 0.3), 130, slashPop * 0.85, true);
      for (const p of pool) {
        if (p.i < 220) continue;
        const travel = easeOutExpo(dt) * (160 + p.u * 540);
        const dir = p.i % 2 === 0 ? 1 : -1;
        const x = (p.w - 0.5) * 920 + dir * travel * 0.45;
        const y = (p.v - 0.5) * 110 + (p.z - 0.5) * 320 * dt;
        const a = (1 - dt) * slashPop * 0.9;
        spark(x, y, -dir * 38 * (1 - dt), (p.z - 0.5) * -12, 1.5 + p.u * 2.5, a, p.i % 3 === 0);
      }
    }

    front.restore();
    back.restore();
  });

  return (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);

    const bgOp = pulse(t, 0.0, 0.16, 0.84, 1.0);
    bg.setAttribute('opacity', bgOp.toFixed(3));
    mistCurtain.setAttribute('opacity', (pulse(t, 0.02, 0.20, 0.80, 0.98) * 0.95).toFixed(3));

    // 雾带漂流
    fogGroup.setAttribute('opacity', pulse(t, 0.02, 0.18, 0.82, 0.98).toFixed(3));
    fogBands.forEach(({ el, baseX, drift }) => {
      el.setAttribute('cx', (baseX + t * drift).toFixed(1));
    });

    // 腐朽菌丝蔓延
    const mycFade = 1 - ramp(0.84, 1.0, t);
    mycPaths.forEach(({ el, delay }) => {
      const p = easeOutCubic(clamp((t - (0.14 + delay)) / 0.28));
      el.setAttribute('stroke-dashoffset', (180 * (1 - p)).toFixed(1));
      el.setAttribute('opacity', (p * mycFade * 0.72).toFixed(3));
    });

    // 六枚幽绿骸骨蹄印依次踏落
    hoofprints.forEach(({ g, startT }) => {
      const p = pulse(t, startT, startT + 0.04, 0.78, 0.94);
      g.setAttribute('opacity', (p * 0.92).toFixed(3));
    });

    // 启示录四印苍白圆环（Beat 4 被横斩劈开消散）
    const sealIn = easeOutCubic(clamp((t - 0.18) / 0.22));
    const sealBreak = clamp((t - 0.54) / 0.16);
    const sealOp = pulse(t, 0.18, 0.34, 0.54, 0.70);
    const sealScale = lerp(0.72, 1.0, sealIn) * (1 + sealBreak * 0.42);
    put(sealWheel, `translate(0 ${sealCenterY}) scale(${sealScale.toFixed(3)})`, sealOp.toFixed(3));
    outerRing.setAttribute('transform', `rotate(${(t * 24).toFixed(1)})`);
    midRing.setAttribute('transform', `rotate(${(-t * 32).toFixed(1)})`);
    innerRing.setAttribute('transform', `rotate(${(t * 48).toFixed(1)})`);
    sealHalo.setAttribute('opacity', (sealOp * 0.7).toFixed(3));
    fourSeals.forEach((sg, idx) => {
      if (idx === 2) {
        const pulse4 = 1 + pulse(t, 0.42, 0.49, 0.52, 0.56) * 0.45;
        const a = (idx / 4) * tau - Math.PI / 2;
        sg.setAttribute('transform', `translate(${(Math.cos(a) * 158).toFixed(1)} ${(Math.sin(a) * 158).toFixed(1)}) scale(${pulse4.toFixed(3)})`);
      }
    });
    sealCrack.setAttribute('opacity', pulse(t, 0.46, 0.51, 0.56, 0.66).toFixed(3));

    // 寒芒十字星
    const hg = pulse(t, 0.46, 0.51, 0.535, 0.56);
    put(holdGlint, `translate(0 ${sealCenterY}) scale(${lerp(20, 210, hg).toFixed(1)})`, hg.toFixed(3));

    // Beat 4: 巨型幽绿镰影横斩（由左向右极速挥掠）
    const sp = clamp((t - 0.54) / 0.24);
    const swipeIn = easeOutExpo(clamp((t - 0.54) / 0.08));
    const swipeOut = 1 - ramp(0.62, 0.80, t);
    const sOp = t >= 0.54 ? swipeIn * swipeOut : 0;
    const sweepX = lerp(-240, 120, swipeIn);
    put(scytheGroup, `translate(${sweepX.toFixed(1)} ${lerp(-18, 12, sp).toFixed(1)}) scale(${lerp(0.85, 1.12, swipeIn).toFixed(3)} ${lerp(0.35, 1.18, swipeIn).toFixed(3)})`);
    scytheOuter.setAttribute('opacity', (sOp * 0.94).toFixed(3));
    scytheEdge.setAttribute('opacity', (sOp * 0.98).toFixed(3));
    scytheShadow.setAttribute('opacity', (sOp * 0.72).toFixed(3));
    scytheSub.setAttribute('opacity', (sOp * 0.58).toFixed(3));
    scytheHalo.setAttribute('opacity', (sOp * 0.85).toFixed(3));

    // 余痕裂线
    scarLine.setAttribute('opacity', (pulse(t, 0.60, 0.68, 0.86, 1.0) * 0.82).toFixed(3));

    // 瞬冷白闪
    const fl = pulse(t, 0.538, 0.552, 0.565, 0.62);
    flash.setAttribute('opacity', (fl * 0.62).toFixed(3));

    return drawParticles?.(t) ?? 0;
  };
}
