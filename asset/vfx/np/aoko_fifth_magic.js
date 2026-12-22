import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 136 · 苍崎青子 · 逆行银河·地光星弓（Earthlight Starbow / 第五魔法）
// 6.8s 五幕电影级演出：对标 R2 分镜 136 并全面升级为《魔法使之夜》超级青子质感：
// 1. 0.00–0.22 苍蓝星界开启：四座倾斜透视焦面校准环错位悬空，青蓝魔弹点阵逐一点亮。
// 2. 0.18–0.44 逆行魔弹连射与红蓝移碎晶：五发高能蓝白魔弹沿折斜轨迹破空穿梭，伴随红移赤橙与蓝移苍青时空折射裂片。
// 3. 0.44–0.56 六平面凝滞顿拍：四环骤然共线旋转校准，折斜光路蓄压拉紧，画面微颤并点亮近侧星核。
// 4. 0.56–0.78 地光星弓拉直贯穿：粗冽的苍蓝白炽主光束一瞬间拉直连穿四道焦面，引发马赫折射环、时空碎镜与重度震屏。
// 5. 0.76–1.00 独星余韵：最后一道远环先暗，时空余烬缓缓消散，远端静静留下一颗针尖般的苍蓝孤星。
const defaults = { id: 'aoko_fifth_magic', mainColor: '#3EC4FF', subColor: '#E8FCFF', durationMs: 6800 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 四道透视焦面环（从左下近景斜向右上远方）
const focalPlanes = [
  { x: -340, y: 112, rx: 46, ry: 118, tilt: -14, colorOff: '#3EC4FF' },
  { x: -110, y: 40,  rx: 38, ry: 96,  tilt: -14, colorOff: '#7BE0FF' },
  { x: 135,  y: -36, rx: 31, ry: 78,  tilt: -14, colorOff: '#4BA4FF' },
  { x: 370,  y: -112, rx: 24, ry: 60, tilt: -14, colorOff: '#B8F2FF' }
];
const beamAngleDeg = Math.atan2(-112 - 112, 370 - (-340)) * 180 / Math.PI;
const beamLen = Math.hypot(370 + 340, -112 - 112) + 460;

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawAoko);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.56 && t < 0.74) {
    amp = 13.5 * (1 - (t - 0.56) / 0.18) ** 1.5;
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 240) * 0.65 + Math.sin(t * 390 + 1.2) * 0.35) * amp,
    sy: (Math.cos(t * 210 + 0.5) * 0.6 + Math.sin(t * 330 + 2.1) * 0.4) * amp
  };
}

function drawAoko(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const beamGrad = add(defs, 'linearGradient', { id: `${prefix}-aoko-beam-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, main, 0], [0.2, main, 0.75], [0.42, sub, 0.95], [0.5, '#FFFFFF', 1], [0.58, sub, 0.95], [0.8, main, 0.75], [1, main, 0]]) {
    add(beamGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-aoko-sky-g`, cx: '58%', cy: '40%', r: '72%' });
  for (const [o, c, a] of [[0, '#0D2A58', 0.12], [0.55, '#07132B', 0.42], [1, '#020612', 0.78]]) {
    add(skyGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-aoko-sky-g)` });

  // 背景星象与逆行时间齿轮虚弧
  const astro = group(root);
  const astroOuter = group(astro);
  ring(astroOuter, 390, main, 1.1, '54 16 8 16');
  ring(astroOuter, 340, '#FF6B7B', 0.8, '12 24');
  ring(astroOuter, 285, sub, 0.9, '110 18');
  for (let i = 0; i < 24; i++) {
    const a = i * 15;
    add(group(astroOuter, `rotate(${a})`), 'line', {
      x1: 0, y1: i % 3 === 0 ? -328 : -335, x2: 0, y2: i % 3 === 0 ? -354 : -344,
      stroke: i % 6 === 0 ? '#FF8896' : sub, 'stroke-width': i % 3 === 0 ? 1.7 : 0.9, opacity: 0.55
    });
  }

  // 未共线的折斜参考光路（蓄力期跳动，击发前骤然拉直）
  const kinkLine = path(root, '', { stroke: main, 'stroke-width': 2.2, opacity: 0, 'stroke-linecap': 'round' });
  const kinkHot = path(root, '', { stroke: '#FFFFFF', 'stroke-width': 0.9, opacity: 0 });

  // 四道焦面校准环
  const planeNodes = focalPlanes.map((fp) => {
    const g = group(root);
    const outer = add(g, 'ellipse', { rx: fp.rx * 1.18, ry: fp.ry * 1.18, stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '14 8', opacity: 0.65 });
    const mid = add(g, 'ellipse', { rx: fp.rx, ry: fp.ry, stroke: fp.colorOff, 'stroke-width': 2.6, opacity: 0.95 });
    const inner = add(g, 'ellipse', { rx: fp.rx * 0.72, ry: fp.ry * 0.72, stroke: '#FFFFFF', 'stroke-width': 1.1, opacity: 0.75 });
    const flare = halo(g, fp.rx * 1.6, fp.ry * 1.1, 0.4);
    return { g, outer, mid, inner, flare, fp };
  });

  // 魔弹连射前奏轨迹
  const bulletGroup = group(root);
  const bulletPaths = [-1, 1, -0.5, 0.6, 0].map((offset, idx) => {
    const el = group(bulletGroup);
    const trail = path(el, 'M-150 0 L0 0', { stroke: idx % 2 === 0 ? main : '#FF728A', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.75 });
    const core = add(el, 'ellipse', { rx: 14, ry: 4.5, fill: '#FFFFFF' });
    const g = halo(el, 28, 14, 0.8);
    return { el, trail, core, g, offset, start: 0.16 + idx * 0.055 };
  });

  // 主体光炮（严格沿着四焦面共线轴射出）
  const beamAxis = group(root, `translate(-460 150) rotate(${beamAngleDeg})`);
  const beamRect = add(beamAxis, 'rect', { x: -80, y: -60, width: beamLen + 200, height: 120, fill: `url(#${prefix}-aoko-beam-g)`, opacity: 0 });
  const beamCore = add(beamAxis, 'rect', { x: -80, y: -12, width: beamLen + 200, height: 24, fill: '#FFFFFF', opacity: 0 });
  const beamShiftRed = add(beamAxis, 'rect', { x: -80, y: -38, width: beamLen + 200, height: 8, fill: '#FF5478', opacity: 0 });
  const beamShiftCyan = add(beamAxis, 'rect', { x: -80, y: 30, width: beamLen + 200, height: 8, fill: '#6BF3FF', opacity: 0 });

  // 击发原点星弓与近侧聚焦星芒
  const originGroup = group(root, 'translate(-395 130)');
  const originStar = glint(originGroup, 0, 0, 95, '#FFFFFF');
  const originHalo = halo(originGroup, 140, 140, 0.7);
  const bowArc = path(originGroup, 'M-40 -145 Q75 0 -40 145', {
    stroke: sub, 'stroke-width': 4, opacity: 0, transform: `rotate(${beamAngleDeg})`
  });

  // 远端针尖孤星（尾声安静留亮）
  const endStarGroup = group(root, 'translate(485 -148)');
  const endStarHalo = halo(endStarGroup, 42, 42, 0.6);
  const endStarCore = glint(endStarGroup, 0, 0, 26, '#FFFFFF');

  // 瞬态反差闪帧
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FCFF', opacity: 0 });

  // Canvas 双层粒子：蓝移/红移时空碎晶、高速光丝与冲击波
  const rand = randomSource(opts.seed ?? 136);
  const shards = Array.from({ length: 48 }, () => ({
    s: rand(), u: rand(), v: rand(), w: rand(),
    redShift: rand() < 0.28,
    ang: (rand() - 0.5) * 2.2
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    // 1. 震屏同步
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const bgAlpha = pulse(t, 0, 0.14, 0.84, 1);
    bg.setAttribute('opacity', bgAlpha);
    put(astroOuter, `rotate(${-t * 48}) scale(${lerp(0.84, 1.08, t)})`, bgAlpha * pulse(t, 0.02, 0.18, 0.80, 0.96));

    // 2. 四道焦面环从错位漂移到 0.44-0.56 共线锁定
    const align = ramp(0.32, 0.52, t);
    const lockTremor = pulse(t, 0.46, 0.52, 0.56, 0.60) * Math.sin(t * 280) * 3;
    const coords = [];
    planeNodes.forEach(({ g, outer, mid, inner, flare, fp }, idx) => {
      const enter = ramp(0.02 + idx * 0.045, 0.18 + idx * 0.045, t);
      // 远环先暗（严格对标 R2 136 节拍）
      const fadeOut = 1 - ramp(0.76 + (3 - idx) * 0.038, 0.88 + (3 - idx) * 0.03, t);
      const driftX = (1 - align) * (idx % 2 === 0 ? -42 : 46);
      const driftY = (1 - align) * (idx % 2 === 0 ? -28 : 34);
      const px = fp.x + driftX + lockTremor * (idx % 2 ? 1 : -1);
      const py = fp.y + driftY;
      coords.push([px, py]);
      const sc = lerp(0.55, 1.0, enter) * (1 + 0.14 * pulse(t, 0.56, 0.59, 0.66, 0.82));
      put(g, `translate(${px} ${py}) rotate(${fp.tilt + (1 - align) * 14}) scale(${sc})`, enter * fadeOut);
      const rot = t * (idx % 2 ? 180 : -180);
      outer.setAttribute('transform', `scale(${1 + 0.06 * Math.sin(t * 28 + idx)})`);
      mid.setAttribute('opacity', lerp(0.55, 1, align));
      inner.setAttribute('opacity', lerp(0.25, 0.9, align) + 0.2 * Math.sin(rot * 0.05));
      flare.setAttribute('opacity', pulse(t, 0.55, 0.59, 0.65, 0.78) * 0.95);
    });

    // 3. 折斜光路蓄压 -> 拉直
    const lineOp = pulse(t, 0.12, 0.24, 0.56, 0.62);
    if (coords.length === 4 && lineOp > 0.01) {
      const dStr = `M-430 142 L${coords[0][0]} ${coords[0][1]} L${coords[1][0]} ${coords[1][1]} L${coords[2][0]} ${coords[2][1]} L${coords[3][0]} ${coords[3][1]} L485 -148`;
      kinkLine.setAttribute('d', dStr);
      kinkHot.setAttribute('d', dStr);
      kinkLine.setAttribute('opacity', lineOp * 0.8);
      kinkHot.setAttribute('opacity', lineOp * 0.95);
    } else {
      kinkLine.setAttribute('opacity', 0);
      kinkHot.setAttribute('opacity', 0);
    }

    // 4. 魔弹连射前奏
    bulletPaths.forEach((b) => {
      const q = (t - b.start) / 0.18;
      if (q > 0 && q < 1) {
        const bx = lerp(-540, 485, q ** 1.12);
        const by = lerp(180 + b.offset * 120, -148 + b.offset * 28, q) + Math.sin(q * Math.PI) * b.offset * 48;
        put(b.el, `translate(${bx} ${by}) rotate(${beamAngleDeg + b.offset * 6})`, Math.sin(q * Math.PI));
      } else {
        b.el.setAttribute('opacity', 0);
      }
    });

    // 5. 星弓与主光炮爆发
    const bowOp = pulse(t, 0.40, 0.51, 0.62, 0.82);
    bowArc.setAttribute('opacity', bowOp * 0.85);
    const originOp = pulse(t, 0.44, 0.55, 0.59, 0.78);
    put(originStar, `scale(${lerp(0.3, 1.35, pulse(t, 0.48, 0.56, 0.60, 0.75))}) rotate(${t * 90})`, originOp);
    originHalo.setAttribute('opacity', originOp * 0.85);

    const beamOn = pulse(t, 0.56, 0.585, 0.70, 0.825);
    const beamWidth = lerp(0.18, 1.0, ramp(0.56, 0.59, t)) * (1 - 0.82 * ramp(0.70, 0.82, t));
    const flicker = 0.92 + 0.08 * Math.sin(t * 210);
    beamRect.setAttribute('opacity', beamOn * 0.95);
    beamRect.setAttribute('transform', `scale(1 ${beamWidth * 1.35 * flicker})`);
    beamCore.setAttribute('opacity', beamOn);
    beamCore.setAttribute('transform', `scale(1 ${beamWidth * 0.92})`);
    beamShiftRed.setAttribute('opacity', beamOn * 0.78);
    beamShiftRed.setAttribute('transform', `translate(0 ${-18 * beamWidth}) scale(1 ${beamWidth})`);
    beamShiftCyan.setAttribute('opacity', beamOn * 0.82);
    beamShiftCyan.setAttribute('transform', `translate(0 ${18 * beamWidth}) scale(1 ${beamWidth})`);

    // 双帧高对比闪烁
    const fl = (t >= 0.56 && t < 0.578) ? 0.62 : (t >= 0.578 && t < 0.592) ? 0.25 : 0;
    flash.setAttribute('opacity', fl);

    // 6. 远端独星余韵
    const endOp = pulse(t, 0.57, 0.62, 0.90, 1.0);
    put(endStarCore, `scale(${lerp(1.4, 0.55, ramp(0.68, 0.90, t))})`, endOp);
    endStarHalo.setAttribute('opacity', endOp * lerp(0.95, 0.45, ramp(0.7, 0.95, t)));

    // 7. Canvas 高速光丝、蓝移/红移碎片与魔力星尘
    const beamCos = Math.cos(beamAngleDeg * Math.PI / 180);
    const beamSin = Math.sin(beamAngleDeg * Math.PI / 180);
    if (beamOn > 0.04) {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const prog = (p.u + t * (1.8 + p.v * 2.4)) % 1;
        const along = lerp(-430, 560, prog);
        const spread = (p.w - 0.5) * (95 + 140 * p.z) * beamOn;
        const x = along * beamCos - spread * beamSin;
        const y = along * beamSin + spread * beamCos - 10;
        const speed = 28 + p.v * 68;
        spark(x, y, -beamCos * speed, -beamSin * speed, 1.2 + p.z * 2.4, beamOn * (0.4 + p.u * 0.5), i % 3 === 0);
      }
      shards.forEach((sh) => {
        const q = clamp((t - 0.56 - sh.s * 0.09) / 0.28);
        if (q <= 0 || q >= 1) return;
        const px = lerp(-320, 480, sh.u) + Math.cos(sh.ang) * q * (90 + sh.v * 240);
        const py = lerp(90, -140, sh.u) + Math.sin(sh.ang) * q * (70 + sh.w * 200);
        const sz = (1 - q) * (6 + sh.v * 14);
        front.save();
        front.translate(px, py);
        front.rotate(sh.ang + q * 3.8);
        front.globalAlpha = (1 - q) * 0.85;
        front.fillStyle = sh.redShift ? '#FF5E7E' : '#8CF4FF';
        front.beginPath();
        front.moveTo(-sz * 1.4, 0);
        front.lineTo(0, -sz * 0.45);
        front.lineTo(sz * 1.4, 0);
        front.lineTo(0, sz * 0.45);
        front.closePath();
        front.fill();
        front.restore();
      });
    } else {
      // 蓄力与余韵期间漂浮苍蓝星屑
      const amb = pulse(t, 0.04, 0.2, 0.85, 1);
      for (let i = 0; i < Math.floor(pool.length * 0.3); i++) {
        const p = pool[i];
        const x = (p.u - 0.5) * 1100 + Math.sin(t * 2 + p.a) * 30;
        const y = (p.v - 0.5) * 560 - t * 35;
        light(back, x, y, 4 + p.w * 10, 4 + p.w * 10, amb * 0.32 * (0.4 + 0.6 * Math.sin(t * 8 + i)), i % 2 === 0);
      }
    }
  });
  return pass;
}
