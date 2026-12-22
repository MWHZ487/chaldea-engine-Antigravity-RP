import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 145 · 静希草十郎 · 坐标不明·恶灵击杀（Mountain Blow / 山之舍身一击）
// 4.6s 极简冷冽冲击演出：深沉压抑心跳蓄势 → 水墨黑白反差瞬闪定格 2 帧 → 极重水墨直线拳压与 4 重白色音爆环撕开画面 → 碎石尘烟。
const defaults = { id: 'soujuurou_mountain_blow', mainColor: '#D8E3F2', subColor: '#FF5C5C', durationMs: 4600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawSoujuurou);
}

function drawSoujuurou(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-souj-bg-g`, r: '70%' });
  for (const [o, c, a] of [[0, '#1C222E', 0.12], [0.7, '#090C12', 0.42], [1, '#020306', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-souj-bg-g)` });

  // 心跳收缩定界环
  const pulseRing = ring(root, 260, main, 2.2);
  const focusCross = group(root);
  path(focusCross, 'M-220 0 H-45 M45 0 H220 M0 -160 V-35 M0 35 V160', { stroke: main, 'stroke-width': 1.5, opacity: 0.7 });

  // 黑白反差 Impact Frame
  const impactBg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#08090C', opacity: 0 });
  const impactFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFFFFF', opacity: 0 });

  // 水墨直线气爆与 4 重音爆锥
  const strikeGroup = group(root, 'rotate(-6)');
  const cones = [0, 1, 2, 3].map((i) => {
    const el = add(strikeGroup, 'ellipse', {
      cx: -90 + i * 95, cy: 0, rx: 28 + i * 16, ry: 95 + i * 52,
      stroke: i === 0 ? sub : '#FFFFFF', 'stroke-width': 5 - i * 0.9, opacity: 0
    });
    return el;
  });
  const inkLance = path(strikeGroup, 'M-560 -6 L320 -58 L540 0 L320 58 L-560 6Z', { fill: '#FFFFFF', opacity: 0 });
  const inkCore = path(strikeGroup, 'M-480 -2 L280 -22 L460 0 L280 22 L-480 2Z', { fill: sub, opacity: 0 });
  const hitStar = glint(root, 120, -10, 210, '#FFFFFF');
  const hitHalo = halo(root, 240, 210, 0.7);

  // 放射性水墨速度线
  const speedLines = group(root);
  const rays = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const r0 = 130 + (i % 5) * 35;
    const r1 = 680;
    return path(speedLines, `M${Math.cos(a) * r0 + 80} ${Math.sin(a) * r0} L${Math.cos(a) * r1 + 80} ${Math.sin(a) * r1}`, {
      stroke: i % 4 === 0 ? sub : '#FFFFFF', 'stroke-width': 2 + (i % 3) * 1.6, opacity: 0
    });
  });

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const hitAmp = (t >= 0.44 && t < 0.72) ? 18 * (1 - (t - 0.44) / 0.28) ** 1.6 : 0;
    const sx = hitAmp ? Math.sin(t * 270) * hitAmp : 0;
    const sy = hitAmp ? Math.cos(t * 235) * hitAmp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    bg.setAttribute('opacity', pulse(t, 0, 0.12, 0.85, 1));

    // 蓄力收缩
    const lock = ramp(0.06, 0.40, t);
    const prOp = pulse(t, 0.04, 0.14, 0.40, 0.45);
    put(pulseRing, `scale(${lerp(1.45, 0.16, lock)})`, prOp);
    put(focusCross, `scale(${lerp(1.2, 0.35, lock)}) rotate(${lock * 45})`, prOp * 0.85);

    // 2 帧黑白冲击帧（Anime Impact Frame）
    const isBlack = t >= 0.42 && t < 0.445;
    const isWhite = t >= 0.445 && t < 0.468;
    impactBg.setAttribute('opacity', isBlack ? 0.92 : 0);
    impactFlash.setAttribute('opacity', isWhite ? 0.88 : 0);

    // 主拳压贯穿
    const stOp = pulse(t, 0.44, 0.47, 0.56, 0.78);
    inkLance.setAttribute('opacity', stOp * 0.92);
    inkLance.setAttribute('transform', `scale(1 ${lerp(1.5, 0.18, ramp(0.47, 0.78, t))})`);
    inkCore.setAttribute('opacity', stOp * 0.82);
    inkCore.setAttribute('transform', `scale(1 ${lerp(1.2, 0.1, ramp(0.47, 0.76, t))})`);

    cones.forEach((c, i) => {
      const cq = (t - 0.445 - i * 0.025) / 0.28;
      if (cq > 0 && cq < 1) {
        put(c, `translate(${cq * 55} 0) scale(${lerp(0.45, 1.55, cq)})`, (1 - cq) * 0.92);
      } else {
        c.setAttribute('opacity', 0);
      }
    });

    const starOp = pulse(t, 0.445, 0.47, 0.52, 0.68);
    put(hitStar, `scale(${lerp(0.2, 1.4, starOp)}) rotate(-6)`, starOp);
    hitHalo.setAttribute('opacity', starOp * 0.7);

    const rayOp = pulse(t, 0.44, 0.47, 0.55, 0.72);
    rays.forEach((r) => r.setAttribute('opacity', rayOp * 0.72));

    // 碎石与气浪火星
    if (t >= 0.45 && t < 0.94) {
      const q = (t - 0.45) / 0.49;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const dist = (60 + p.u * 540) * q ** 0.65;
        const x = 90 + Math.cos(p.a) * dist * 1.35;
        const y = Math.sin(p.a) * dist * 0.85;
        spark(x, y, -Math.cos(p.a) * 38 * (1 - q), -Math.sin(p.a) * 24 * (1 - q), 1.3 + p.w * 2.5, (1 - q) * 0.78, i % 5 === 0);
      }
    }
  });
  return pass;
}
