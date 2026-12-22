import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 144 · 久远寺有珠 · 童话的怪物·三大童谣（Ploy Kickshaw · Great Three / 月之油 & 蔷薇猎犬）
// ★ 彻底推翻旧版简陋剪纸书本，从头到尾重新设计为 8.2s 极致华丽《魔法使之夜》暗黑维多利亚童话剧场：
// 1. 0.00–0.22 月之油雾界与古钟星盘：深靛紫午夜天穹、悬垂暗红蔷薇荆棘拱框、三层错相旋转的维多利亚古罗马数字钟表星盘与满月薄蚀。
// 2. 0.16–0.44 游星之卵（Flat Snark）降临：新绘精雕瓷偶星象卵 144-alice-ploy.png 伴随蓝紫月光浮现，知更鸟剪影群环绕飞舞，蔷薇花瓣随月之油逆流升起。
// 3. 0.38–0.62 桥之巨人（Thames Troll）与旺德斯纳奇（Wandersnatch）：两侧浮现伦蒂尼姆铁桥巨大剪影与猩金双眸，翡翠金雾与暗紫蔷薇锁链自四周绞向中心。
// 4. 0.62–0.80 童话终宴·碎镜月爆：极点凝滞后，游星之卵爆发出璀璨银蓝月芒与玫瑰窗碎镜、8 重银紫月华波纹与双帧冷白反差闪光！
// 5. 0.80–1.00 褪色之梦余韵：铁桥与钟表化雾消退，满月之下仅留静谧飘零的苍白羽毛与星屑。
const ployTex = new URL('../media/144-alice-ploy.png', import.meta.url).href;
const defaults = { id: 'alice_great_three', mainColor: '#9E7BFF', subColor: '#FFE8B6', durationMs: 8200 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAlice);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.62 && t < 0.80) amp = 11 * (1 - (t - 0.62) / 0.18) ** 1.6;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 215) * 0.65 + Math.sin(t * 340 + 1.1) * 0.35) * amp,
    sy: (Math.cos(t * 185 + 0.4) * 0.6 + Math.sin(t * 295 + 2.0) * 0.4) * amp
  };
}

function drawAlice(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-alice-bg-g`, cx: '50%', cy: '46%', r: '74%' });
  for (const [o, c, a] of [[0, '#221542', 0.12], [0.48, '#0E0A22', 0.42], [1, '#04030C', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const moonGrad = add(defs, 'radialGradient', { id: `${prefix}-alice-moon-g`, cx: '38%', cy: '36%', r: '62%' });
  for (const [o, c] of [[0, '#FFFDF2'], [0.58, '#F6E2B8'], [1, '#CBB0E8']]) {
    add(moonGrad, 'stop', { offset: o, 'stop-color': c });
  }
  const moonEclipse = add(defs, 'radialGradient', { id: `${prefix}-alice-ecl-g`, cx: '50%', cy: '50%', r: '50%' });
  for (const [o, c, a] of [[0, '#0E0A22', 0.92], [0.76, '#0E0A22', 0.78], [0.93, '#221542', 0.28], [1, '#221542', 0]]) {
    add(moonEclipse, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const veilGrad = add(defs, 'linearGradient', { id: `${prefix}-alice-oil-g`, x1: '0', y1: '1', x2: '0', y2: '0' });
  for (const [o, c, a] of [[0, '#2C1454', 0.75], [0.45, '#5E389E', 0.32], [1, '#9E7BFF', 0]]) {
    add(veilGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-alice-bg-g)` });

  // 远景满月与薄蚀光晕
  const moonGroup = group(root, 'translate(0 -76)');
  const moonHalo = halo(moonGroup, 310, 310, 0.42);
  add(moonGroup, 'circle', { r: 162, fill: `url(#${prefix}-alice-moon-g)` });
  const moonMask = add(moonGroup, 'circle', { cx: 68, cy: -22, r: 158, fill: `url(#${prefix}-alice-ecl-g)`, opacity: 0.96 });

  // 伦蒂尼姆铁桥（Thames Troll 暗影构图）
  const bridge = group(root);
  path(bridge, 'M-680 185 H680 V260 H-680Z', { fill: '#090714' });
  path(bridge, 'M-680 185 Q-420 68 -160 185 Q0 112 160 185 Q420 68 680 185', {
    stroke: '#2E234E', 'stroke-width': 6, fill: 'none'
  });
  for (let x = -580; x <= 580; x += 72) {
    path(bridge, `M${x} 185 V${x % 144 === 0 ? 118 : 142}`, { stroke: '#231A3C', 'stroke-width': 3 });
  }
  // 泰晤士巨魔潜伏猩金双瞳（远景两侧）
  const trollEyes = group(bridge, 'translate(-340 42)');
  path(trollEyes, 'M-22 0 Q-10 -8 0 2 Q-10 6 -22 0Z M22 0 Q10 -8 0 2 Q10 6 22 0Z', { fill: '#FFBE55' });
  halo(trollEyes, 36, 14, 0.65);

  // 维多利亚古钟表星盘（三层反向错相）
  const clockOuter = group(root);
  ring(clockOuter, 290, sub, 1.5, '8 6');
  ring(clockOuter, 272, main, 2.2);
  ring(clockOuter, 240, sub, 1.0, '42 12 6 12');
  for (let i = 0; i < 12; i++) {
    const tick = group(clockOuter, `rotate(${i * 30})`);
    path(tick, 'M0 -272 V-254', { stroke: sub, 'stroke-width': i % 3 === 0 ? 3.2 : 1.5 });
    path(tick, 'M-6 -296 L0 -308 L6 -296Z', { fill: sub, opacity: 0.85 });
  }
  const clockInner = group(root);
  ring(clockInner, 198, main, 1.4, '24 10');
  // 哥特玫瑰窗星轨
  for (let i = 0; i < 8; i++) {
    path(group(clockInner, `rotate(${i * 45})`), 'M0 -198 Q26 -110 0 -22 Q-26 -110 0 -198Z', {
      stroke: main, 'stroke-width': 1.2, opacity: 0.55
    });
  }
  // 双指针（倒走指向午夜）
  const hourHand = path(root, 'M-4 22 L0 -122 L4 22Z', { fill: sub, opacity: 0.9 });
  const minHand = path(root, 'M-2.5 28 L0 -195 L2.5 28Z', { fill: '#FFFFFF', opacity: 0.92 });

  // 暗色月之油雾带（自底部升起）
  const oilMist = add(root, 'rect', { x: -700, y: 40, width: 1400, height: 380, fill: `url(#${prefix}-alice-oil-g)` });

  // 旺德斯纳奇（Wandersnatch）翡翠暗紫猎犬双弧吞噬纹
  const houndGroup = group(root);
  const houndArcs = [-1, 1].map((side) => path(houndGroup,
    `M${side * 560} -220 Q${side * 240} -40 0 18 Q${side * 280} 110 ${side * 560} 210`, {
      stroke: side > 0 ? '#5BF2A8' : '#C98BFF', 'stroke-width': 3.5, opacity: 0
    }
  ));

  // ★ 核心主体：新绘精雕瓷偶星象卵 144-alice-ploy.png（正常 alpha 叠加，拒绝滤色发虚）
  const relicWrap = group(root);
  const relicImg = add(relicWrap, 'image', {
    href: ployTex, x: -195, y: -195, width: 390, height: 390,
    preserveAspectRatio: 'xMidYMid meet'
  });
  relicImg.onerror = () => opts.onTextureError?.();
  const relicHalo = halo(relicWrap, 215, 215, 0.55);

  // 飞舞的知更鸟剪影群（围绕星象卵旋飞）
  const birds = Array.from({ length: 10 }, (_, i) => {
    const g = group(root);
    path(g, 'M-18 -2 Q-8 -11 0 -2 Q9 -10 19 -1 Q9 -3 0 5 Q-9 -3 -18 -2Z', {
      fill: i % 3 === 0 ? sub : '#EDE6FF', opacity: 0.92
    });
    return { g, phase: i * tau / 10, rad: 185 + (i % 3) * 58, spd: 1.15 + (i % 4) * 0.25 };
  });

  // 两侧暗紫蔷薇荆棘枝影
  const thornFrame = group(root);
  path(thornFrame, 'M-640 -360 Q-470 -160 -520 80 Q-560 220 -460 360', { stroke: '#2A184A', 'stroke-width': 12, fill: 'none' });
  path(thornFrame, 'M640 -360 Q470 -160 520 80 Q560 220 460 360', { stroke: '#2A184A', 'stroke-width': 12, fill: 'none' });

  // 终宴月爆：8 重银蓝月华波纹与碎镜星芒
  const waveGroup = group(root);
  const waves = Array.from({ length: 6 }, () => ring(waveGroup, 40, sub, 3.2));
  const burstCore = halo(root, 340, 340, 0);
  const burstStar = glint(root, 0, -12, 240, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#EAE2FF', opacity: 0 });

  // Canvas 双层粒子：碎镜棱片、月之油光泡、苍白羽屑与星尘
  const rand = randomSource(opts.seed ?? 144);
  const glass = Array.from({ length: 42 }, () => ({
    a: rand() * tau, sp: 160 + rand() * 420, sz: 6 + rand() * 16, rot: rand() * 6,
    col: rand() < 0.35 ? '#FFE8B6' : (rand() < 0.5 ? '#B89EFF' : '#E8F4FF')
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.86, 1);
    bg.setAttribute('opacity', env);
    thornFrame.setAttribute('opacity', env * 0.85);

    // 1. 满月与薄蚀（逐渐转为明亮满月）
    const moonOp = pulse(t, 0.02, 0.16, 0.88, 1);
    moonGroup.setAttribute('opacity', moonOp);
    moonHalo.setAttribute('opacity', lerp(0.32, 0.72, pulse(t, 0.2, 0.62, 0.78, 0.96)));
    moonMask.setAttribute('cx', String(lerp(56, 210, ramp(0.10, 0.64, t))));

    // 2. 铁桥与巨魔双眸
    const brOp = pulse(t, 0.28, 0.44, 0.72, 0.86);
    put(bridge, `translate(0 ${lerp(90, 0, ramp(0.28, 0.48, t))})`, brOp);
    trollEyes.setAttribute('opacity', pulse(t, 0.40, 0.48, 0.62, 0.74));

    // 3. 钟表星盘逆转蓄压
    const ckOp = pulse(t, 0.06, 0.22, 0.78, 0.92);
    put(clockOuter, `rotate(${-t * 42}) scale(${lerp(0.75, 1.05, ramp(0.06, 0.42, t))})`, ckOp * 0.9);
    put(clockInner, `rotate(${t * 68}) scale(${lerp(0.65, 1.08, ramp(0.1, 0.56, t))})`, ckOp * 0.8);
    const handAng = lerp(-165, 0, ramp(0.12, 0.61, t) ** 1.35);
    put(hourHand, `rotate(${handAng * 0.4})`, ckOp);
    put(minHand, `rotate(${handAng * 2.2})`, ckOp);

    // 4. 旺德斯纳奇翠金吞噬弧
    const hOp = pulse(t, 0.42, 0.54, 0.64, 0.80);
    houndArcs.forEach((a, i) => {
      a.setAttribute('opacity', hOp * 0.88);
      a.setAttribute('transform', `scale(${lerp(1.25, 0.68, ramp(0.42, 0.63, t))}) rotate(${(i ? -1 : 1) * (1 - hOp) * 6})`);
    });

    // 5. 游星之卵实体登场 + 呼吸漂浮 + 终宴放大震颤
    const rEnter = ramp(0.12, 0.30, t);
    const rExit = 1 - ramp(0.80, 0.95, t);
    const rTrem = pulse(t, 0.54, 0.60, 0.62, 0.65) * Math.sin(t * 280) * 4;
    const rSc = lerp(0.42, 0.92, rEnter) * (1 + 0.14 * pulse(t, 0.56, 0.62, 0.68, 0.84));
    const rBob = Math.sin(t * 7.5) * 9;
    put(relicWrap, `translate(${rTrem} ${rBob - 10}) scale(${rSc}) rotate(${Math.sin(t * 3.8) * 3.5})`, rEnter * rExit);
    relicHalo.setAttribute('opacity', pulse(t, 0.16, 0.32, 0.68, 0.88) * 0.65);

    // 6. 知更鸟群旋飞散开
    const birdBurst = ramp(0.62, 0.88, t);
    birds.forEach((b) => {
      const ang = b.phase + t * b.spd * 2.8;
      const rad = b.rad + birdBurst * 390;
      const bx = Math.cos(ang) * rad * 1.18;
      const by = Math.sin(ang) * rad * 0.58 - 20;
      const bOp = pulse(t, 0.16, 0.28, 0.82, 0.98);
      const wing = 0.72 + 0.28 * Math.sin(t * 28 + b.phase * 4);
      put(b.g, `translate(${bx} ${by}) rotate(${ang * 180 / Math.PI + 90}) scale(${lerp(0.65, 1.15, wing)} ${wing})`, bOp);
    });

    oilMist.setAttribute('opacity', pulse(t, 0.04, 0.22, 0.74, 0.96) * 0.65);

    // 7. 终宴月爆
    const bOp = pulse(t, 0.62, 0.65, 0.70, 0.86);
    burstCore.setAttribute('opacity', bOp * 0.92);
    put(burstStar, `scale(${lerp(0.2, 1.55, bOp)}) rotate(${t * 45})`, bOp);
    flash.setAttribute('opacity', (t >= 0.62 && t < 0.642) ? 0.65 : (t >= 0.642 && t < 0.66) ? 0.25 : 0);

    waves.forEach((w, i) => {
      const q = (t - 0.62 - i * 0.026) / 0.28;
      if (q > 0 && q < 1) {
        put(w, `scale(${lerp(0.6, 13.5, q ** 0.78)})`, (1 - q) * 0.82);
      } else {
        w.setAttribute('opacity', 0);
      }
    });

    // 8. Canvas 粒子：月之油上浮微光 + 碎镜飞散 + 苍白余羽
    for (let i = 0; i < Math.floor(pool.length * 0.55); i++) {
      const p = pool[i];
      const y = 320 - ((t * 145 + p.u * 640) % 660);
      const x = (p.v - 0.5) * 1160 + Math.sin(t * 3.2 + p.a) * 44;
      const a = env * (0.25 + 0.55 * Math.sin(t * 9 + i)) * (t > 0.62 ? 0.9 : 0.55);
      light(back, x, y, 4 + p.w * 11, 4 + p.w * 11, a, i % 3 === 0);
    }
    if (t >= 0.62 && t < 0.96) {
      const q = (t - 0.62) / 0.34;
      glass.forEach((g) => {
        const dist = g.sp * q ** 0.76;
        const gx = Math.cos(g.a) * dist * 1.25;
        const gy = Math.sin(g.a) * dist * 0.88 - 10;
        const sz = g.sz * (1 - q * 0.55);
        front.save();
        front.translate(gx, gy);
        front.rotate(g.rot + q * 5.2);
        front.globalAlpha = (1 - q) * 0.9;
        front.fillStyle = g.col;
        front.beginPath();
        front.moveTo(0, -sz);
        front.lineTo(sz * 0.62, 0);
        front.lineTo(0, sz * 0.8);
        front.lineTo(-sz * 0.45, 0);
        front.closePath();
        front.fill();
        front.restore();
      });
      for (let i = 0; i < Math.floor(pool.length * 0.35); i++) {
        const p = pool[i];
        const r = (30 + p.u * 480) * q ** 0.7;
        spark(p.c * r * 1.2, p.s * r * 0.8, -p.c * 30 * (1 - q), -p.s * 20 * (1 - q), 1.3 + p.w * 2.5, (1 - q) * 0.8, i % 2 === 0);
      }
    }
  });
  return pass;
}
