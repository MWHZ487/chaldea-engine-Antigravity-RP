import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 004 · 吉尔伽美什 · 王之财宝（Gate of Babylon）。
// 6.4s 「星轨与断面」视觉开发标准重制（严格对标分镜：近门遮远门、兵器沿三条不同消失线射出、迟发一柄划破留白）：
// · 深邃巴比伦暮金夜幕 + 三道斜贯画幅的金色透视光束；
// · 18 座严格按远→中→近 Z 序叠压的液态黄金苏美尔涟漪门扉（近门清晰遮挡远门）；
// · 18 柄双面暗钢/暖金折光王库神兵（阔剑 / 双叉圣枪 / 弯月战戟 / 黄金战斧），每柄均带锐利金边与枪尖四芒针耀；
// · 3 条明显错开的消失线齐射 → 连锁黄金爆环与震屏 → 门扉收敛留白 → 1 柄巨型迟发终结圣枪撕开余尘！
const defaults = { id: 'gilgamesh_gob', mainColor: '#F5B700', subColor: '#FFF3C4', durationMs: 6400 };
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 三条不同消失线目标点（分镜明文要求）
const VP = [
  { x: 560, y: 80 },   // 上线
  { x: 520, y: 185 },  // 中线
  { x: 340, y: 245 }   // 下线
];

const gates = [
  // 远层（6 座）
  { x: -490, y: -210, s: .54, vp: 0, open: .04, fire: .46, kind: 0 },
  { x: -340, y: -245, s: .52, vp: 1, open: .06, fire: .50, kind: 1 },
  { x: -190, y: -195, s: .56, vp: 2, open: .08, fire: .54, kind: 2 },
  { x: -440, y:  -88, s: .58, vp: 1, open: .10, fire: .56, kind: 3 },
  { x: -275, y:  -62, s: .55, vp: 0, open: .11, fire: .59, kind: 1 },
  { x: -120, y: -135, s: .52, vp: 2, open: .13, fire: .62, kind: 0 },
  // 中层（6 座，部分叠压远门）
  { x: -530, y: -135, s: .78, vp: 1, open: .15, fire: .44, kind: 2 },
  { x: -375, y: -188, s: .82, vp: 0, open: .17, fire: .48, kind: 3 },
  { x: -215, y: -162, s: .76, vp: 2, open: .19, fire: .52, kind: 0 },
  { x: -320, y:  -78, s: .84, vp: 1, open: .21, fire: .55, kind: 1 },
  { x: -155, y:  -92, s: .76, vp: 0, open: .23, fire: .58, kind: 2 },
  { x: -468, y:   12, s: .80, vp: 2, open: .24, fire: .61, kind: 3 },
  // 近层（5 座，明确遮挡远中门扉！）
  { x: -445, y: -198, s: 1.08, vp: 0, open: .25, fire: .43, kind: 1 },
  { x: -270, y: -212, s: 1.04, vp: 1, open: .27, fire: .47, kind: 0 },
  { x: -510, y:  -28, s: 1.14, vp: 2, open: .29, fire: .51, kind: 3 },
  { x: -348, y:   -6, s: 1.06, vp: 1, open: .31, fire: .57, kind: 2 },
  { x: -178, y:  -54, s: .98,  vp: 2, open: .33, fire: .64, kind: 0 },
  // 迟发一柄终结王兵划破留白
  { x: -445, y: -145, s: 1.32, vp: 1, open: .70, fire: .80, kind: 1, late: true }
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawGob);
}

function shake(t) {
  let amp = 0;
  for (const g of gates) {
    const hitT = g.fire + .095;
    if (t >= hitT && t < hitT + .065) {
      const v = (g.late ? 12 : 4.8 * g.s) * (1 - (t - hitT) / .065) ** 1.45;
      if (v > amp) amp = v;
    }
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  return { sx: Math.sin(t * 258) * amp, sy: Math.cos(t * 228) * amp };
}

// 精雕暗钢×暖金折光神兵（严格统一「星轨与断面」锐利双面折光审美）
function makeNobleWeapon(fx, parent, darkSteel, litGold, ruby, kind) {
  const { group, path } = fx;
  const g = group(parent);
  if (kind === 0) {
    // 双面阔剑
    path(g, 'M-78 -3 L-48 -3 -48 3 -78 3 Z', { fill: '#26141a', stroke: litGold, 'stroke-width': .9 });
    path(g, 'M-52 -16 L-40 -6 -40 6 -52 16 -34 6 -34 -6 Z', { fill: litGold });
    path(g, 'M-38 -8 L52 -5 L76 0 L-38 0 Z', { fill: litGold });
    path(g, 'M-38 0 L76 0 L52 5 L-38 8 Z', { fill: darkSteel, stroke: litGold, 'stroke-width': .9 });
    path(g, 'M-36 0 L76 0', { stroke: '#fffbe6', 'stroke-width': 1.2 });
    path(g, 'M-42 0 L-32 -4.5 -22 0 -32 4.5 Z', { fill: ruby });
  } else if (kind === 1) {
    // 皇室双叉圣枪
    path(g, 'M-88 -2.2 L34 -2.2 34 2.2 -88 2.2 Z', { fill: '#221414', stroke: litGold, 'stroke-width': .9 });
    path(g, 'M22 -14 L38 -4 38 4 22 14 44 3 44 -3 Z', { fill: litGold });
    path(g, 'M36 -8 L84 0 L36 0 Z', { fill: '#fff8d6' });
    path(g, 'M36 0 L84 0 L36 8 Z', { fill: darkSteel, stroke: litGold, 'stroke-width': 1.0 });
    path(g, 'M28 0 L38 -4 48 0 38 4 Z', { fill: ruby });
  } else if (kind === 2) {
    // 弯月战戟
    path(g, 'M-84 -2.2 L42 -2.2 42 2.2 -84 2.2 Z', { fill: darkSteel, stroke: litGold, 'stroke-width': .9 });
    path(g, 'M16 -22 Q48 -14 52 0 Q38 -4 26 -6 Z', { fill: litGold });
    path(g, 'M16 22 Q48 14 52 0 Q38 4 26 6 Z', { fill: darkSteel, stroke: litGold, 'stroke-width': .9 });
    path(g, 'M40 -6 L82 0 40 6 Z', { fill: '#fff8d6' });
  } else {
    // 巴比伦新月战斧
    path(g, 'M-82 -2.6 L36 -2.6 36 2.6 -82 2.6 Z', { fill: litGold });
    path(g, 'M14 -26 Q62 -16 54 0 Q28 -6 24 -10 Z', { fill: litGold, stroke: '#fff7d4', 'stroke-width': 1 });
    path(g, 'M14 26 Q62 16 54 0 Q28 6 24 10 Z', { fill: darkSteel, stroke: litGold, 'stroke-width': 1 });
    path(g, 'M26 -10 Q42 -4 42 0 Q42 4 26 10 Z', { fill: ruby, opacity: .88 });
  }
  // 针尖四芒星耀
  path(g, 'M74 -14 L76 -1.5 L88 0 L76 1.5 L74 14 L72 1.5 L60 0 L72 -1.5 Z', { fill: '#fffce8', opacity: .92 });
  return g;
}

// 近门可遮远门的液态黄金苏美尔门扉
function makeGate(fx, parent, main, sub) {
  const { group, ring, path, add } = fx;
  const g = group(parent);
  // 深黑中心遮挡底盘（确保近门真的遮住远门！）
  add(g, 'ellipse', { rx: 22, ry: 60, fill: '#120a04', opacity: .94 });
  add(g, 'ellipse', { rx: 19, ry: 54, fill: main, opacity: .38 });
  add(g, 'ellipse', { rx: 12, ry: 38, fill: '#fff6d0', opacity: .76 });
  const wheel = group(g, 'scale(.38 1)');
  ring(wheel, 58, main, 2.8, '28 10 4 10');
  ring(wheel, 48, '#fff7cf', 1.5);
  ring(wheel, 36, '#d99a1e', 2.0, '4 6');
  for (let i = 0; i < 8; i++) {
    path(group(wheel, `rotate(${i * 45})`), 'M0 -60 L4 -46 0 -36 -4 -46 Z', { fill: sub });
  }
  return { root: g, wheel };
}

function drawGob(fx) {
  const { scene, svg, group, path, add, main, sub } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;
  const grad = (id, stops, x2 = 1, y2 = 1) => {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1: 0, y1: 0, x2, y2 });
    stops.forEach(([off, col]) => add(g, 'stop', { offset: off, 'stop-color': col }));
    return `url(#${prefix}-${id})`;
  };
  const skyFill = grad('gob-sky', [[0, '#140c18'], [.46, '#2a1812'], [.82, '#5c3614'], [1, '#120a06']], 0, 1);
  const darkSteel = grad('gob-ds', [[0, '#3a3038'], [1, '#140e14']]);
  const litGold = grad('gob-lg', [[0, '#fff7d4'], [.48, main], [1, '#a0680c']]);
  const ruby = grad('gob-rb', [[0, '#ff8ea4'], [.5, '#d91438'], [1, '#4c0416']]);

  const root = group(scene);
  add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: skyFill });
  // 三条贯穿画幅的金色透视光束（引导三条消失线）
  const shaftLayer = group(root);
  for (const vp of VP) {
    path(shaftLayer, `M-680 ${vp.y - 310} L${vp.x} ${vp.y} L-680 ${vp.y - 245} Z`,
      { fill: '#ffe59c', opacity: .075 });
  }

  // 严格按 Z 序远 → 中 → 近分组，使近门与近兵自然遮挡远层
  const portalLayer = group(root);
  const trailLayer = group(root);
  const weaponLayer = group(root);

  const items = gates.map(g => {
    const tgt = VP[g.vp];
    const ang = Math.atan2(tgt.y - g.y, tgt.x - g.x);
    const deg = ang * 180 / Math.PI;
    const portal = makeGate(fx, portalLayer, main, sub);
    const trail = path(trailLayer, `M${g.x} ${g.y} L${tgt.x} ${tgt.y}`,
      { stroke: g.late ? '#fff8d6' : main, 'stroke-width': (g.late ? 6 : 2.2 * g.s), opacity: 0 });
    const weapon = makeNobleWeapon(fx, weaponLayer, darkSteel, litGold, ruby, g.kind);
    return { ...g, tx: tgt.x, ty: tgt.y, ang, deg, dist: Math.hypot(tgt.x - g.x, tgt.y - g.y), portal, trail, weapon };
  });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    light(back, -340, -120, 480, 320, pulse(t, .04, .22, .72, .94) * .42, true);

    for (const it of items) {
      const openA = pulse(t, it.open, it.open + .06, it.fire + .06, it.fire + .14);
      if (openA > 0) light(back, it.x, it.y, 48 * it.s, 76 * it.s, openA * .72, true);

      const fq = (t - it.fire) / .095;
      if (fq > 0 && fq < 1.15) {
        const cl = Math.min(1, fq);
        const cx = lerp(it.x, it.tx, cl), cy = lerp(it.y, it.ty, cl);
        const tailLen = Math.min(it.dist * cl, it.late ? 340 : 210);
        const tg = front.createLinearGradient(cx - Math.cos(it.ang) * tailLen, cy - Math.sin(it.ang) * tailLen, cx, cy);
        tg.addColorStop(0, 'rgba(245,183,0,0)');
        tg.addColorStop(.62, main);
        tg.addColorStop(1, '#ffffff');
        front.save();
        front.globalAlpha = (1 - Math.max(0, fq - .85) * 3) * (it.late ? .96 : .84);
        front.strokeStyle = tg;
        front.lineWidth = (it.late ? 13 : 6) * it.s;
        front.lineCap = 'round';
        front.beginPath();
        front.moveTo(cx - Math.cos(it.ang) * tailLen, cy - Math.sin(it.ang) * tailLen);
        front.lineTo(cx, cy);
        front.stroke();
        front.restore();
      }
      const hq = (t - (it.fire + .095)) / (it.late ? .24 : .16);
      if (hq > 0 && hq < 1) {
        const rad = (24 + (it.late ? 220 : 120) * Math.sqrt(hq)) * it.s;
        arc(front, it.tx, it.ty, rad, rad * .24, 0, tau, hq < .35 ? '#ffffff' : main,
          (it.late ? 4.8 : 2.8) * (1 - hq * .65), (1 - hq) ** 1.25);
        light(front, it.tx, it.ty, (it.late ? 160 : 88) * it.s, (it.late ? 110 : 60) * it.s, (1 - hq) * .9, true);
      }
    }

    for (const { i, u, v, w, z, c, s } of pool) {
      if (i % 3 === 0) {
        spark(-560 + u * 1120 + t * 44 * w, -280 + v * 520 + Math.sin(t * 9 + z * 8) * 18,
          -12 * w, -4, .85 + z * 1.4, pulse(t, .02, .16, .86, .99) * (.26 + .40 * w), z > .42);
      } else {
        const g = items[i % items.length];
        const q = (t - (g.fire + .095) - u * .03) / (.12 + v * .16);
        if (q <= 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (44 + 190 * z) * g.s;
        spark(g.tx + c * d, g.ty - Math.abs(s) * d * .78 + q * q * 110,
          -c * 24 * (1 - q), Math.abs(s) * 20 * (1 - q), 1.2 + v * 2.0,
          ramp(0, .07, q) * (1 - q) * .92, w > .38);
      }
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    const fadeIn = ramp(0, .10, t);
    const fadeOut = 1 - ramp(.92, 1.0, t);
    put(root, `translate(${sx} ${sy})`, fadeIn * fadeOut);
    put(shaftLayer, '', pulse(t, .08, .28, .72, .94));

    for (const it of items) {
      const openQ = ramp(it.open, it.open + .065, t);
      const closeA = 1 - ramp(it.fire + .08, it.fire + .15, t);
      put(it.portal.root, `translate(${it.x} ${it.y}) rotate(${it.deg}) scale(${it.s * openQ})`, openQ * closeA);
      put(it.portal.wheel, `scale(.38 1) rotate(${t * 68})`);

      const emerge = ramp(it.open + .03, it.open + .10, t);
      const flyQ = clamp((t - it.fire) / .095);
      const posAlong = lerp(-24 + 44 * emerge, it.dist, flyQ);
      const wx = it.x + Math.cos(it.ang) * posAlong;
      const wy = it.y + Math.sin(it.ang) * posAlong;
      const wAlpha = ramp(it.open + .025, it.open + .055, t) * (1 - ramp(it.fire + .095, it.fire + .115, t));
      put(it.weapon, `translate(${wx} ${wy}) rotate(${it.deg}) scale(${it.s})`, wAlpha);
      it.trail.setAttribute('opacity', (pulse(t, it.fire - .01, it.fire + .03, it.fire + .08, it.fire + .16) * (it.late ? .72 : .42)).toFixed(3));
    }
    return pass?.(t) ?? 0;
  };
}
