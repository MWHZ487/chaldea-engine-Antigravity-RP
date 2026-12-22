import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 072 · 伊什塔尔 · 山脉震撼明星之薪（An Gal Ta Ki Gal Šè）。
// 6.4s 五幕电影级演出，坐标以 1280 × 720 视口中心为原点：
// 1. 0.000–0.240 苍穹显星：暗紫黄昏压境，苏美尔星盘与八芒星展开，巨大金星（r=215→262px）沉降压顶。
// 2. 0.180–0.515 马安娜展翼与收束：巨弓（scale 0.68→1.24）扫入，同一颗金星沿弧线螺旋压缩入弓口（42%W, 44%H）。
// 3. 0.515–0.610 满弓顿拍：约 0.60s 极点蓄压，微颤、三重校准环骤锁、离弦前锐白八芒点火。
// 4. 0.610–0.678 离弦贯穿：剧烈后坐与震屏，短促炮口耀斑，金星概念光枪击穿五重马赫音爆环。
// 5. 0.675–1.000 山脉震撼：双帧高对比冲击、熔岩地裂、黑烟金柱喷涌、穹顶冲击波、碎岩抛射与余烬飘散。
const texture = new URL('../media/072-venus.png', import.meta.url).href;
const defaults = { id: 'ishtar_venus', mainColor: '#FFB53C', subColor: '#FFF0AC', durationMs: 6400 };
// 弓口焦点严格落在画面宽 42%、高 44% 处（1280×720 居中原点坐标）
const muzzle = { x: -102.4, y: -43.2 };
const impactPoint = { x: 378, y: 174 };
const dx = impactPoint.x - muzzle.x;
const dy = impactPoint.y - muzzle.y;
const distance = Math.hypot(dx, dy);
const angle = Math.atan2(dy, dx);
const degrees = angle * 180 / Math.PI;
const tailMax = 290;

// 072-venus.png 实测：1024×1024，球体 Alpha 包围盒 (103,103,921,921)，直径 818，球心 (512,512)
const venusHalf = 100 * 512 / 409;

// 6.4s 关键时间节点
const drawStart = .18;
const fullDraw = .515;
const release = .610;
const strike = .675;
const tau = Math.PI * 2;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawVenus);
}

// 确定性锁步震屏：SVG 根组与双层 Canvas 共享完全一致的 (sx, sy)
function shake(t) {
  let amp = 0;
  if (t >= release && t < release + .046) {
    const q = (t - release) / .046;
    amp = 7.5 * (1 - q) ** 1.3;
  }
  if (t >= strike && t < strike + .18) {
    const q = (t - strike) / .18;
    const hitAmp = 16.5 * (1 - q) ** 1.65;
    if (hitAmp > amp) amp = hitAmp;
  }
  if (amp < .05) return { sx: 0, sy: 0 };
  const sx = (Math.sin(t * 215) * .62 + Math.sin(t * 367 + 1.3) * .38) * amp;
  const sy = (Math.cos(t * 193 + .7) * .6 + Math.sin(t * 311 + 2.4) * .4) * amp;
  return { sx, sy };
}

function pose(t) {
  const enter = ramp(0, .195, t);
  const focus = ramp(.215, fullDraw, t);
  const draw = ramp(drawStart, fullDraw, t);
  const charge = ramp(fullDraw, release, t);
  const flightRaw = clamp((t - release) / (strike - release));
  const flight = flightRaw ** 1.24;
  const snap = pulse(t, release, release + .012, release + .022, strike + .014);
  const burst = pulse(t, strike, strike + .016, strike + .055, .89);
  const vanish = ramp(strike, strike + .028, t);

  // 第 1 幕：庞大金星在右上天穹缓慢沉降（r=215 → 262px）
  const skyX = lerp(218, 174, enter);
  const skyY = lerp(-112, -84, enter);
  // 第 2 幕：沿重力弧线螺旋压缩进马安娜弓口，再于飞行幕贯向落点
  const arcX = Math.sin(Math.PI * focus) * 44;
  const arcY = -Math.sin(Math.PI * focus) * 78;
  const x = lerp(skyX, muzzle.x, focus) + arcX + flight * dx;
  const y = lerp(skyY, muzzle.y, focus) + arcY + flight * dy;

  // 半径演进：215 → 262（压顶威压）→ 46（清晰可辨行星收束入弓）→ 32（满弓凝核）→ 22（高速弹体）→ 0
  const skyR = lerp(215, 262, enter);
  const drawnR = lerp(skyR, 46, focus ** .92) * (1 - .30 * charge);
  const r = drawnR * (1 - .32 * flight) * (1 - vanish);

  const planetRot = lerp(-6, 14, enter) + focus * 32 + charge * 44 + flight * 65;
  const tremor = charge * Math.sin(t * 260) * 1.45 * (1 - ramp(release, release + .01, t));
  const recoil = -72 * ramp(release, release + .024, t) * (1 - .25 * ramp(release + .04, .78, t)) - 58 * ramp(strike, .82, t);
  const near = pulse(t, 0, .09, strike, strike + .026);
  return { x, y, r, enter, focus, draw, charge, flight, flightRaw, snap, burst, recoil, tremor, planetRot, near };
}

// 苏美尔星盘与伊什塔尔八芒星天穹法阵
function makeAstrolabe(fx, parent, alloy) {
  const { group, path, ring, add, main, sub } = fx;
  const root = group(parent);
  const outer = group(root);
  const inner = group(root);

  ring(outer, 415, main, 1.4, '76 18 10 18');
  ring(outer, 396, sub, .75, '2 10');
  ring(outer, 330, main, 2.1, '128 14 22 14');
  for (let i = 0; i < 48; i++) {
    const a = i * 7.5;
    const major = i % 6 === 0;
    const g = group(outer, `rotate(${a})`);
    add(g, 'line', {
      x1: 0, y1: major ? -324 : -332, x2: 0, y2: major ? -352 : -342,
      stroke: major ? sub : main, 'stroke-width': major ? 1.8 : .95, opacity: major ? .82 : .42
    });
  }
  for (let i = 0; i < 8; i++) {
    const g = group(outer, `rotate(${i * 45})`);
    path(g, 'M0 -428 L8 -408 0 -394 -8 -408Z', { fill: alloy, opacity: .78 });
    path(g, 'M-16 -362 Q0 -370 16 -362', { stroke: sub, 'stroke-width': 1.1, opacity: .6 });
  }

  ring(inner, 250, sub, 1.5);
  ring(inner, 236, main, 1.0, '30 8 3 8');
  for (let i = 0; i < 8; i++) {
    const g = group(inner, `rotate(${i * 45})`);
    const len = i % 2 ? 236 : 318;
    const w = i % 2 ? 12 : 20;
    path(g, `M-${w} -54 L0 -${len} L${w} -54 L0 -18Z`, {
      fill: main, 'fill-opacity': i % 2 ? .05 : .09,
      stroke: i % 2 ? main : sub, 'stroke-width': i % 2 ? 1.05 : 1.5, opacity: .74
    });
    path(g, `M0 -56 L0 -${len - 18}`, { stroke: sub, 'stroke-width': .8, opacity: .5 });
  }

  return (t, p) => {
    const scale = lerp(.72, 1.06, p.enter) * (1 - .42 * p.focus) * (1 - .18 * p.charge);
    const tx = lerp(176, muzzle.x, p.focus);
    const ty = lerp(-86, muzzle.y, p.focus);
    const alpha = pulse(t, 0, .14, release - .01, release + .035) * (.56 + .24 * p.charge);
    put(root, `translate(${tx} ${ty}) scale(${scale})`, alpha);
    put(outer, `rotate(${t * 28 - 10})`);
    put(inner, `rotate(${-t * 48 + 22})`);
  };
}

// 前后景倾斜行星轨道与金星硫云气流
function makeOrbits(fx, rear, fore) {
  const { group, path, ring, add, main, sub } = fx;
  const stars = group(rear);
  const circles = group(rear);
  const rim = group(fore);

  for (let j = 0; j < 3; j++) {
    const g = group(stars, `rotate(${-21 + j * 11})`);
    add(g, 'ellipse', {
      rx: 318 + j * 88, ry: 88 + j * 34,
      stroke: j % 2 ? sub : main, opacity: .66 - j * .12,
      'stroke-width': j === 0 ? 1.85 : 1.25,
      'stroke-dasharray': j === 1 ? '44 8 3 8' : j === 2 ? '3 9' : 'none'
    });
    // 轨道菱形星标
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? -1 : 1;
      path(g, `M${side * (318 + j * 88)} -6 l5 6 -5 6 -5 -6Z`, { fill: sub, opacity: .88 - j * .18 });
    }
  }

  ring(circles, 108, main, .95);
  ring(circles, 114, sub, .85, '46 4 2 4');
  ring(circles, 120, main, 2.2, '1 5.8');
  for (let i = 0; i < 8; i++) {
    const g = group(circles, `rotate(${i * 45})`);
    path(g, 'M0 -128 L3.6 -117 0 -108 -3.6 -117Z', { fill: sub });
  }

  // 贴合 072-venus.png 真实右上受光面的月牙高光弧与极区硫云流线（绝不碰左下深酒红暗面）
  path(rim, 'M-64 -77 A100 100 0 0 1 77 64', {
    stroke: '#fff7d4', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: .78
  });
  path(rim, 'M-34 -94 A100 100 0 0 1 94 34', {
    stroke: main, 'stroke-width': 1.15, 'stroke-linecap': 'round', opacity: .52
  });
  path(rim, 'M-132 54 C-72 48 64 -26 124 -88', {
    stroke: sub, 'stroke-width': 1.05, 'stroke-dasharray': '54 14 10 18', opacity: .58
  });
  path(rim, 'M-118 32 C-42 18 76 -46 138 -72', {
    stroke: main, 'stroke-width': .85, 'stroke-dasharray': '32 16', opacity: .44
  });

  return (t, p) => {
    const { x, y, r, near } = p;
    const translate = `translate(${x} ${y})`;
    const orbitScale = (.48 + r / 260) * (1 - .46 * p.charge);
    put(stars, `${translate} rotate(${t * 38 - 8 + 20 * p.charge}) scale(${orbitScale})`,
      pulse(t, 0, .09, release - .006, release + .03));
    put(circles, `${translate} scale(${r / 100}) rotate(${t * 78})`,
      near * (1 - ramp(release, strike, t)));
    put(rim, `${translate} scale(${r / 100}) rotate(${t * 10 - 4})`,
      near * (1 - ramp(.49, .58, t)));
  };
}

// 天舟马安娜巨弓：黑曜琉璃青珐琅 + 铸金双翼（14 片羽翼）+ 绿松石菱饰 + 八芒红宝石核 + 三层光弦
function makeBow(fx, parent, metal, metalDark, enamel, jewel) {
  const { group, path, add, main, sub } = fx;
  const bow = group(parent);
  const arms = [];

  for (const sign of [-1, 1]) {
    const joint = group(group(bow, `scale(1 ${sign})`));
    const arm = group(joint, 'translate(-152 0)');
    const feathers = [];

    // 背侧暗铸金与青金石主体翼骨，压实暗面体积
    path(arm, 'M-22 6 Q-4 148 274 248 Q160 182 96 66 L26 2Z', { fill: '#070818', opacity: .9 });
    path(arm, 'M-18 4 Q-2 142 268 242 Q154 176 92 64 L24 4Z', { fill: enamel, stroke: main, 'stroke-width': 2.3 });
    path(arm, 'M-15 4 Q8 140 268 242 Q116 156 44 33 L10 -8Z', { fill: metal, stroke: sub, 'stroke-width': 1.45 });
    path(arm, 'M36 52 Q94 152 248 228 Q104 162 52 86Z', { fill: '#4c2011' });
    path(arm, 'M18 18 Q94 166 268 242 Q128 144 82 60 L66 80Z', { fill: enamel, stroke: main, 'stroke-width': 2.6 });
    path(arm, 'M24 34 Q94 128 216 176 Q122 118 90 58 L73 68Z', { fill: metal, stroke: sub, 'stroke-width': 1.25 });
    path(arm, 'M44 48 Q92 118 182 156', { stroke: '#fff7d4', 'stroke-width': 1.35, opacity: .88 });
    path(arm, 'M10 18 Q54 114 198 206', { stroke: metalDark, 'stroke-width': 2.1, opacity: .72 });

    // 每侧 7 片错层黄金翼羽（共 14 片），修长收拢贴合弯弓轮廓
    for (let i = 0; i < 7; i++) {
      const socket = group(arm, `translate(${8 + i * 19 + i * i * 2.1} ${46 + i * 26}) rotate(${-10 - i * 2.4})`);
      const plume = group(socket);
      const len = 104 - i * 7.2;
      path(plume, `M6 -10 Q-20 4 -${len} ${20 + i * 2.1} Q-44 30 14 14Z`, { fill: '#5b2814', stroke: main, 'stroke-width': 1.0 });
      path(plume, `M4 -8 Q-18 4 -${len - 5} ${18 + i * 1.9} Q-38 24 10 11Z`, { fill: metal, stroke: sub, 'stroke-width': 1.15 });
      path(plume, `M-${len} ${20 + i * 2.1} Q-34 11 4 -7`, { stroke: '#fff8dc', 'stroke-width': 1.1, opacity: .9 });
      feathers.push(plume);
    }

    // 绿松石菱形嵌饰
    for (let j = 0; j < 7; j++) {
      const bead = group(arm, `translate(${36 + 15.5 * j + 1.5 * j * j} ${44 + 19.5 * j}) rotate(-20)`);
      path(bead, 'M0 -9 4.6 0 0 9 -4.6 0Z', { fill: '#22adc9', stroke: sub, 'stroke-width': 1.1 });
      path(bead, 'M0 -7.5 0 4.5 -3.4 0Z', { fill: '#dcffff' });
    }
    arms.push({ joint, feathers });
  }

  // 三层发光弓弦
  const strGlow = path(bow, '', { stroke: main, 'stroke-width': 7.2, opacity: .34, 'stroke-linejoin': 'round' });
  const strMid = path(bow, '', { stroke: sub, 'stroke-width': 2.8, opacity: .88, 'stroke-linejoin': 'round' });
  const strCore = path(bow, '', { stroke: '#ffffff', 'stroke-width': 1.25, opacity: .98, 'stroke-linejoin': 'round' });

  // 弓心八芒星红宝石圣核
  const gem = group(bow, 'translate(-152 0)');
  for (let j = 0; j < 8; j++) {
    path(group(gem, `rotate(${j * 45})`), `M-6 -16 0 -${j % 2 ? 52 : 84} 6 -16Z`,
      { fill: metal, stroke: sub, 'stroke-width': .95 });
  }
  add(gem, 'circle', { r: 42, fill: '#17081f', stroke: main, 'stroke-width': 3.4 });
  add(gem, 'circle', { r: 34, fill: 'none', stroke: sub, 'stroke-width': 1.1, 'stroke-dasharray': '6 4' });
  path(gem, 'M-25 0 0 -39 25 0 0 39Z', { fill: jewel, stroke: '#fff3ba', 'stroke-width': 2.2 });
  path(gem, 'M-25 0 0 -39 0 -6Z M0 -6 25 0 0 39Z', { fill: '#ffbcc1', opacity: .72 });
  path(gem, 'M-25 0 0 -6 25 0 0 39Z', { fill: '#4e0522', opacity: .48 });
  const gemHot = path(gem, 'M-18 0 0 -29 18 0 0 29Z', { fill: '#fff5ce', opacity: 0 });

  return (t, p) => {
    const reveal = ramp(.12, .37, t);
    const snapKick = ramp(release, release + .022, t) * (1 - ramp(release + .04, .76, t));
    const scale = lerp(.66, 1.08, reveal) - .06 * p.snap;
    const offsetX = -56 * (1 - reveal) + p.recoil + p.tremor;
    const offsetY = lerp(128, 16, reveal);
    const alpha = pulse(t, .11, .24, .655, .745);
    put(bow, `translate(${offsetX} ${offsetY}) scale(${scale})`, alpha);

    const tension = (p.draw + .05 * p.charge) * (1 - ramp(release, release + .018, t));
    const hinge = -38 * (1 - reveal) + 12.5 * tension - 9 * snapKick;
    for (const { joint, feathers } of arms) {
      put(joint, `rotate(${hinge} -152 0)`);
      feathers.forEach((plume, i) => {
        const open = ramp(.16 + i * .022, .36 + i * .02, t);
        const flutter = p.charge * Math.sin(t * 210 + i * .9) * 1.6 * (1 - ramp(release, release + .01, t));
        put(plume, `rotate(${(1 - open) * 58 - snapKick * (i * 2.1 + 4) + flutter}) scale(${.36 + .64 * open})`, open);
      });
    }

    gemHot.setAttribute('opacity', (p.charge * .78 + p.snap * .95).toFixed(3));

    const rad = hinge * Math.PI / 180;
    const tipX = -152 + 268 * Math.cos(rad) - 242 * Math.sin(rad);
    const tipY = 268 * Math.sin(rad) + 242 * Math.cos(rad);
    const postWave = t > release ? Math.sin((t - release) * 160) * 18 * Math.exp(-(t - release) * 28) : 0;
    const nock = lerp(tipX, -118, tension) + postWave + p.tremor * 1.2;
    const dStr = `M${tipX} ${-tipY} L${nock} 0 ${tipX} ${tipY}`;
    strGlow.setAttribute('d', dStr);
    strMid.setAttribute('d', dStr);
    strCore.setAttribute('d', dStr);
    return nock * scale + offsetX;
  };
}

// 地面崩山八芒封印与放射状熔岩裂纹
function makeImpactGround(fx, parent) {
  const { group, path, ring, main, sub } = fx;
  const g = group(parent);
  const seal = group(g, 'scale(1 .24)');

  ring(seal, 290, '#c2341c', 12, '130 16 32 8');
  ring(seal, 258, main, 6, '92 14 22 6');
  ring(seal, 224, sub, 3.2);
  ring(seal, 182, '#fff5d6', 2.2, '4 12');
  for (let i = 0; i < 8; i++) {
    const seg = group(seal, `rotate(${i * 45})`);
    path(seg, 'M-64 -152 0 -276 64 -152 0 -92Z', { fill: main, 'fill-opacity': .1, stroke: sub, 'stroke-width': 2.6 });
  }

  // 10 道放射锯齿熔岩裂纹（外层赤红光晕 + 内层炽金白裂芯）
  const rand = randomSource(7209);
  const cracks = group(g);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * tau + (rand() - .5) * .25;
    const maxLen = 195 + rand() * 270;
    let d = 'M0 0';
    for (let s = 1; s <= 5; s++) {
      const f = s / 5;
      const jit = (rand() - .5) * 34 * (1 - f * .35);
      const px = Math.cos(ang) * maxLen * f - Math.sin(ang) * jit;
      const py = (Math.sin(ang) * maxLen * f + Math.cos(ang) * jit) * .26;
      d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    path(cracks, d, { stroke: '#d43018', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .66 });
    path(cracks, d, { stroke: main, 'stroke-width': 4.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .9 });
    path(cracks, d, { stroke: '#fffbe2', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .98 });
  }
  return g;
}

// Canvas 2D：离弦短促八芒炮口耀斑
function drawMuzzleFlare(ctx, q, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .08, q) * (1 - q) ** 1.45;
  ctx.save();
  ctx.translate(muzzle.x, muzzle.y);
  ctx.rotate(angle);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = (i % 2 ? 96 : 192) * (.55 + q * .85);
    const w = (i % 2 ? 4.5 : 8.5) * (1 - q * .6);
    ctx.fillStyle = i % 2 ? sub : '#ffffff';
    ctx.globalAlpha = a * (i % 2 ? .76 : .98);
    ctx.beginPath();
    ctx.moveTo(0, -len); ctx.lineTo(w, 0); ctx.lineTo(0, len); ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
  }
  const r = 34 + q * 168;
  ctx.globalAlpha = a * .82;
  ctx.strokeStyle = main;
  ctx.lineWidth = 5 * (1 - q * .7);
  ctx.beginPath(); ctx.ellipse(16, 0, r * .26, r, 0, 0, tau); ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8 * (1 - q * .6);
  ctx.beginPath(); ctx.ellipse(16, 0, r * .26, r, 0, 0, tau); ctx.stroke();
  ctx.restore();
}

// Canvas 2D：离弦湍流光枪尾流
function drawLanceWake(ctx, t, flight, travel, main, sub) {
  if (travel <= .01) return;
  const headDist = distance * flight;
  const wakeLen = Math.min(tailMax * 1.45, headDist + 48);
  ctx.save();
  ctx.translate(muzzle.x, muzzle.y);
  ctx.rotate(angle);

  const g = ctx.createLinearGradient(headDist - wakeLen, 0, headDist, 0);
  g.addColorStop(0, 'rgba(255,95,25,0)');
  g.addColorStop(.45, main);
  g.addColorStop(.82, sub);
  g.addColorStop(1, '#ffffff');
  ctx.globalAlpha = travel * .72;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(headDist - wakeLen, -6);
  ctx.lineTo(headDist, -58 * travel);
  ctx.lineTo(headDist + 24, 0);
  ctx.lineTo(headDist, 58 * travel);
  ctx.lineTo(headDist - wakeLen, 6);
  ctx.closePath();
  ctx.fill();

  for (let b = 0; b < 5; b++) {
    const spread = (b - 2) * 16 * travel;
    ctx.beginPath();
    ctx.moveTo(headDist - wakeLen, spread * .25);
    for (let s = 1; s <= 10; s++) {
      const f = s / 10;
      const wx = headDist - wakeLen + wakeLen * f;
      const wy = spread * f + Math.sin(f * 11 - t * 90 + b * 1.7) * 9 * travel * f;
      ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = b === 2 ? '#ffffff' : b % 2 ? sub : '#ff7b24';
    ctx.lineWidth = b === 2 ? 12 * travel : 4.2 * travel;
    ctx.lineCap = 'round';
    ctx.globalAlpha = travel * (b === 2 ? .96 : .78);
    ctx.stroke();
  }
  ctx.restore();
}

// Canvas 2D：崩山巨柱（无平顶截断：通天渐隐光柱 + 基部黑红火山烟云衬边 + 穹顶冲击波 + 黑曜碎岩）
function drawImpactPillar(ctx, t, q, main, sub, rocks) {
  if (q <= 0 || q >= 1) return;
  const cx = impactPoint.x;
  const cy = impactPoint.y;
  const rise = 1 - (1 - clamp(q / .20)) ** 2.8;
  const pillarA = ramp(0, .05, q) * (1 - ramp(.44, .96, q));
  const smokeA = ramp(.03, .12, q) * (1 - ramp(.62, 1, q));
  const domeQ = clamp(q / .58);
  // 柱高延伸到视口顶缘 (-360) 之外（cy=174, 174-680=-506），杜绝平顶盒状截断
  const h = 680 * rise;
  const coreW = lerp(118, 60, ramp(.30, .96, q));

  // 1. 厚重暗黑火山烟云（source-over，赋予日式动画爆炸的实体重量；重压在陨坑颈部与中段）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const collarPuffs = [
    [-210, 12, 74], [-152, -16, 86], [-118, -72, 76], [-108, -165, 68], [-98, -268, 66], [-92, -372, 62],
    [210, 12, 74], [152, -16, 86], [118, -72, 76], [108, -165, 68], [98, -268, 66], [92, -372, 62],
    [-168, -42, 64], [168, -42, 64], [-126, -320, 58], [126, -320, 58]
  ];
  for (let s = 0; s < collarPuffs.length; s++) {
    const [ox, oy, baseRad] = collarPuffs[s];
    const side = ox < 0 ? -1 : 1;
    const heightRatio = Math.max(0, -oy / 420);
    if (heightRatio > rise * 1.15) continue;
    const spread = 1 + q * (.22 + heightRatio * .18);
    const px = cx + ox * spread + Math.sin(s * 2.7 + t * 5.2) * 14;
    const py = cy + oy * (.6 + .52 * rise) - q * 24 * (1 - heightRatio * .3);
    const rad = baseRad * (.58 + .52 * rise) * (1 + .18 * q);
    const sg = ctx.createRadialGradient(px - side * rad * .18, py, rad * .08, px, py, rad);
    sg.addColorStop(0, `rgba(18, 5, 10, ${smokeA * .90})`);
    sg.addColorStop(.52, `rgba(52, 13, 14, ${smokeA * .68})`);
    sg.addColorStop(.82, `rgba(110, 28, 12, ${smokeA * .26})`);
    sg.addColorStop(1, 'rgba(30, 8, 12, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.ellipse(px, py, rad * 1.22, rad * .82, 0, 0, tau); ctx.fill();
  }

  // 32 块黑曜玄武岩碎片沿抛物线爆飞（带炽金受光边）
  for (const rk of rocks) {
    const rq = (q - rk.delay) / rk.dur;
    if (rq <= 0 || rq >= 1) continue;
    const rx = cx + rk.vx * rq;
    const ry = cy - 10 + rk.vy * rq + .5 * 540 * rq * rq;
    const sz = rk.sz * (1 - rq * .42);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rk.rot + rq * rk.spin);
    ctx.globalAlpha = ramp(0, .05, rq) * (1 - rq) * .96;
    ctx.fillStyle = rk.dark ? '#170a0d' : '#2d1414';
    ctx.strokeStyle = rk.lit ? main : '#7d2f18';
    ctx.lineWidth = rk.lit ? 1.5 : .8;
    ctx.beginPath();
    ctx.moveTo(0, -sz);
    ctx.lineTo(sz * .72, -sz * .22);
    ctx.lineTo(sz * .38, sz * .86);
    ctx.lineTo(-sz * .65, sz * .32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 2. 通天柔边炽金白能量柱（底宽微腰、上段自然收束并越出顶边，绝无平顶硬切）
  ctx.save();
  // 外层宽幅赤金能量羽晕
  const outerW = coreW * 2.4;
  const og = ctx.createLinearGradient(cx - outerW, 0, cx + outerW, 0);
  og.addColorStop(0, 'rgba(220,62,18,0)');
  og.addColorStop(.26, 'rgba(232,73,23,.42)');
  og.addColorStop(.42, main);
  og.addColorStop(.5, '#ffffff');
  og.addColorStop(.58, main);
  og.addColorStop(.74, 'rgba(232,73,23,.42)');
  og.addColorStop(1, 'rgba(220,62,18,0)');
  ctx.globalAlpha = pillarA * .88;
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.moveTo(cx - outerW * 1.15, cy + 36);
  ctx.quadraticCurveTo(cx - outerW * .78, cy - h * .38, cx - outerW * .88, cy - h);
  ctx.lineTo(cx + outerW * .88, cy - h);
  ctx.quadraticCurveTo(cx + outerW * .78, cy - h * .38, cx + outerW * 1.15, cy + 36);
  ctx.closePath();
  ctx.fill();

  // 中层高亮度炽金白芯柱
  const innerW = coreW * .82;
  const ig = ctx.createLinearGradient(cx - innerW, 0, cx + innerW, 0);
  ig.addColorStop(0, 'rgba(255,215,110,0)');
  ig.addColorStop(.32, sub);
  ig.addColorStop(.5, '#ffffff');
  ig.addColorStop(.68, sub);
  ig.addColorStop(1, 'rgba(255,215,110,0)');
  ctx.globalAlpha = pillarA * .96;
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.moveTo(cx - innerW * 1.45, cy + 20);
  ctx.quadraticCurveTo(cx - innerW * .82, cy - h * .40, cx - innerW * .66, cy - h);
  ctx.lineTo(cx + innerW * .66, cy - h);
  ctx.quadraticCurveTo(cx + innerW * .82, cy - h * .40, cx + innerW * 1.45, cy + 20);
  ctx.closePath();
  ctx.fill();

  // 柱内湍流能量肋（全部穿过顶缘）
  for (let b = 0; b < 7; b++) {
    const off = (b - 3) * coreW * .26;
    ctx.beginPath();
    for (let s = 0; s <= 14; s++) {
      const f = s / 14;
      const wx = cx + off * (1 - f * .16) + Math.sin(f * 11 - t * 34 + b * 1.4) * (12 + f * 10) * pillarA;
      const wy = cy + 16 - f * h;
      if (s === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = (b === 3 || b === 2 || b === 4) ? '#ffffff' : sub;
    ctx.lineWidth = (b === 3 ? 18 : (b === 2 || b === 4 ? 10 : 5)) * pillarA;
    ctx.lineCap = 'round';
    ctx.globalAlpha = pillarA * (b === 3 ? .98 : .74);
    ctx.stroke();
  }

  // 基部火山火冠翻涌光晕
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, coreW * 2.3);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(.28, sub);
  bg.addColorStop(.62, main);
  bg.addColorStop(1, 'rgba(255,100,20,0)');
  ctx.globalAlpha = pillarA * .92;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(cx, cy, coreW * 2.3, coreW * .66, 0, 0, tau); ctx.fill();

  // 半球状大气冲击波穹顶
  if (domeQ < 1) {
    const dr = 95 + 520 * (1 - (1 - domeQ) ** 2.3);
    const da = (1 - domeQ) ** 1.45;
    const dg = ctx.createRadialGradient(cx, cy, dr * .28, cx, cy, dr);
    dg.addColorStop(0, 'rgba(255,255,255,0)');
    dg.addColorStop(.72, main);
    dg.addColorStop(.92, sub);
    dg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = da * .48;
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, dr, dr * .6, 0, Math.PI, tau);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = da * .94;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.2 * (1 - domeQ * .72);
    ctx.beginPath();
    ctx.ellipse(cx, cy, dr, dr * .6, 0, Math.PI, tau);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVenus(fx) {
  const { scene, svg, group, path, add, ring, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;

  function linear(id, stops, x1 = 0, y1 = 0, x2 = .78, y2 = 1) {
    const g = add(defs, 'linearGradient', { id: `${prefix}-${id}`, x1, y1, x2, y2 });
    stops.forEach(([off, col, op = 1]) => add(g, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
    return `url(#${prefix}-${id})`;
  }
  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-sky-crush`, cx: .5, cy: .5, r: .68 });
  [[0, '#140718', 0], [.45, '#120616', .24], [.78, '#0c0412', .52], [1, '#07020c', .76]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));

  const metal = linear('alloy', [[0, sub], [.26, '#c77a32'], [.52, main], [.76, '#fff0a4'], [1, '#8c4723']]);
  const metalDark = linear('alloy-dark', [[0, '#783c1c'], [.5, '#b66928'], [1, '#4a2011']]);
  const enamel = linear('enamel', [[0, '#0b0d24'], [.38, '#1a2456'], [.74, '#0f3858'], [1, '#09091b']]);
  const jewel = linear('ruby', [[0, '#ffa282'], [.44, '#e61332'], [1, '#580424']]);

  // 独立根组用于锁步震屏，不覆盖 player.js 挂载在 scene 上的居中变换
  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-sky-crush)`, opacity: 0 });
  const rear = group(root);
  const astrolabe = makeAstrolabe(fx, rear, metal);

  const bowAxis = group(root, `translate(${muzzle.x} ${muzzle.y}) rotate(${degrees})`);
  const bow = makeBow(fx, bowAxis, metal, metalDark, enamel, jewel);
  const tail = group(bowAxis);
  const shaft = group(bowAxis);
  const nockedArrow = group(bowAxis);

  // 锻造黄金概念箭矢
  for (const [w, col, op] of [[4.6, main, .56], [2.1, sub, .96]])
    path(nockedArrow, `M-248 ${-w} L0 0 -248 ${w}Z`, { fill: col, opacity: op });
  path(nockedArrow, 'M-244 -2.2 L-12 -2.2 0 0 -12 2.2 -244 2.2Z', { fill: '#47221b' });
  path(nockedArrow, 'M-238 -1.2 L-9 -1.2 0 0 -9 1.2 -238 1.2Z', { fill: '#fff8d8' });
  path(nockedArrow, 'M0 0 -22 -10 -15 0 -22 10Z', { fill: '#fff5bc', stroke: sub, 'stroke-width': .9 });
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 4; j++)
      path(nockedArrow, `M-${192 + j * 11} 0 L-${214 + j * 11} ${sign * (10 + j * 1.4)}`, { stroke: main, 'stroke-width': 1.65 });
  }

  // 金星主体：仅保留透明 PNG（棋盘格下无双描边）；加载失败时才插入兜底圆
  const planet = group(root);
  const image = add(planet, 'image', {
    x: -venusHalf, y: -venusHalf, width: 2 * venusHalf, height: 2 * venusHalf, href: texture
  });
  image.addEventListener('error', () => {
    if (!svg.isConnected) return;
    image.remove();
    add(planet, 'circle', { r: 99, fill: metal, opacity: .94 });
    opts.onTextureError?.();
  }, { once: true });

  const fore = group(root);
  const orbit = makeOrbits(fx, rear, fore);

  // 三重校准锁星环与八芒准星（第 3 幕骤锁于 bow muzzle）
  const lockRig = group(fore);
  ring(lockRig, 118, main, 2.0, '26 10');
  ring(lockRig, 88, sub, 1.5, '6 8');
  ring(lockRig, 56, '#fff8da', 1.9);
  for (let i = 0; i < 8; i++) {
    path(group(lockRig, `rotate(${i * 45})`),
      `M-${i % 2 ? 3.5 : 5} 0 L0 -${i % 2 ? 64 : 108} L${i % 2 ? 3.5 : 5} 0Z`,
      { fill: i % 2 ? sub : '#fffef0' });
  }

  // 离弦后的飞行尾焰与概念枪芯
  for (const [w, col, op] of [[42, '#ff6a1c', .34], [24, main, .78], [13, sub, .96], [4.5, '#ffffff', 1]])
    path(tail, `M0 0 L-${tailMax} ${-w} L-${tailMax} ${w}Z`, { fill: col, opacity: op });
  for (const side of [-1, 1])
    path(tail, `M0 0 Q-${tailMax * .48} ${side * 66} -${tailMax} 0`, { stroke: sub, 'stroke-width': 1.5, opacity: .82 });
  path(shaft, 'M-2 -3.2 L-238 -3.2 -268 0 -238 3.2 -2 3.2Z', { fill: sub });
  path(shaft, 'M-4 -1.1 L-232 -1.1', { stroke: '#ffffff', 'stroke-width': 1.6 });

  const impactGround = makeImpactGround(fx, root);

  // 高对比冲击双帧闪光（先暗红压反差，再炽金白闪屏）
  const crimsonFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#2c030e', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#fff8de', opacity: 0 });

  // 预生成 32 块确定性黑曜碎岩数据
  const rockRand = randomSource(opts.seed ? opts.seed + 72 : 7201);
  const rocks = Array.from({ length: 32 }, (_, i) => {
    const spread = (rockRand() - .5) * 1.95;
    const spd = 210 + rockRand() * 440;
    return {
      vx: Math.sin(spread) * spd * 1.05,
      vy: -(240 + Math.cos(spread) * 280 + rockRand() * 140),
      sz: 6 + rockRand() * 11,
      rot: rockRand() * tau,
      spin: (rockRand() - .5) * 9,
      delay: rockRand() * .07,
      dur: .42 + rockRand() * .34,
      dark: i % 3 === 0,
      lit: i % 2 === 0
    };
  });

  const pass = luminousPass(fx, ({ back, front, pool, arc, light, spark }) => t => {
    const p = pose(t);
    const { sx, sy } = shake(t);
    const { x, y, r, draw, flight, snap, burst } = p;
    const chargeGlow = pulse(t, .30, fullDraw, release, release + .02) * (.56 + .44 * p.charge);
    const travel = pulse(t, release, release + .01, strike - .008, strike + .014);
    const impactQ = (t - strike) / (1 - strike);
    const after = pulse(t, strike, strike + .016, .80, 1);

    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 1. 金星大气日冕与背光晕染
    light(back, x, y, r * 1.85, r * 1.85, p.near * .62);
    light(back, x + r * .58, y - r * .58, r * .92, r * .82, p.near * .64, true);
    light(back, muzzle.x - 140, muzzle.y - 68, 320, 290, .44 * pulse(t, .20, .46, .58, .72));

    // 右上受光高光耀斑
    if (p.near > .01) {
      light(front, x + r * .68, y - r * .68, 108 * (r / 220 + .35), 4.8, p.near * .85, true);
      light(front, x + r * .68, y - r * .68, 7.5, 42 * (r / 220 + .35), p.near * .88, true);
    }

    // 2. 满弓蓄极与离弦前 0.585–0.608 锐利八芒点火
    light(front, x, y, 220, 9, chargeGlow * .92, true);
    light(front, x, y, 13, 210, chargeGlow * .78, true);
    light(front, x, y, 130, 130, chargeGlow * .55 + snap * .75, true);

    const ignite = pulse(t, .582, .600, .606, .622);
    if (ignite > 0) {
      front.save();
      front.translate(muzzle.x, muzzle.y);
      front.rotate(angle);
      for (let i = 0; i < 8; i++) {
        front.rotate(Math.PI / 4);
        const len = (i % 2 ? 78 : 162) * ignite;
        front.globalAlpha = ignite * (i % 2 ? .72 : .98);
        front.fillStyle = i % 2 ? sub : '#ffffff';
        front.beginPath();
        front.moveTo(0, -len); front.lineTo(5, 0); front.lineTo(0, len); front.lineTo(-5, 0);
        front.closePath();
        front.fill();
      }
      front.restore();
    }

    // 3. 离弦短促炮口耀斑 + 湍流光枪尾流 + 五重马赫音爆环
    drawMuzzleFlare(front, (t - release) / .062, main, sub);
    if (travel > 0) {
      drawLanceWake(front, t, flight, travel, main, sub);
      light(front, x, y, 132, 86, travel, true);
    }
    for (let i = 0; i < 5; i++) {
      const life = (t - release - .002 - i * .0095) / .064;
      if (life <= 0 || life >= 1) continue;
      const along = distance * (.16 + i * .19);
      front.save();
      front.translate(muzzle.x + along * Math.cos(angle), muzzle.y + along * Math.sin(angle));
      front.rotate(angle);
      const size = 38 + 118 * life;
      const alpha = .88 * Math.sin(life * Math.PI);
      arc(front, 0, 0, size * .27, size, 0, tau, main, 6.2, alpha * .42);
      arc(front, 0, 0, size * .27, size, 0, tau, sub, 1.8, alpha);
      arc(front, 0, 0, size * .31, size * 1.12, -1.28, 1.28, '#ffffff', 2.0, alpha * .92);
      front.restore();
    }

    // 4. 山脉震撼：黑烟金柱爆发 + 五重宽幅横扫地波
    if (impactQ > 0) {
      light(back, impactPoint.x, impactPoint.y - 60, 520, 320, burst * .82);
      drawImpactPillar(front, t, impactQ, main, sub, rocks);
      light(front, impactPoint.x, impactPoint.y, 490, 22, after * .95, true);
      light(front, impactPoint.x, impactPoint.y, 260, 150, burst * .86, true);
      for (let j = 0; j < 5; j++) {
        const rq = (t - strike - j * .026) / .24;
        if (rq <= 0 || rq >= 1) continue;
        const rad = 54 + 540 * Math.sqrt(rq);
        arc(front, impactPoint.x, impactPoint.y, rad, rad * .22, 0, tau,
          j === 0 ? '#ffffff' : j % 2 ? main : sub, 5.2 - 3.6 * rq, (1 - rq) ** 1.15);
      }
    }

    // 5. 确定性粒子池：蓄力涡旋 / 极点径向抽吸 / 音爆火星 / 崩山余烬
    const gather = pulse(t, .02, .20, release - .014, release);
    for (const { i, u, v, w, z, c, s, a } of pool) {
      const mod = i % 5;
      if (mod === 0 || mod === 1) {
        if (!gather) continue;
        const d = (1 - draw * .58) * (1 - p.charge * .84) * (270 + 430 * u);
        const phase = a + .95 * t + p.charge * .65;
        const px = d * Math.cos(phase);
        const py = .42 * d * Math.sin(phase);
        spark(x + px * .926 + py * .375, y + py * .926 - px * .375,
          s * w * 14, c * w * 8, 1.3 + 2.2 * z,
          gather * (.5 + .42 * Math.cos(v * 12 + 18 * t)), w > .52);
      } else if (mod === 2) {
        if (p.charge <= .05 || t >= release) continue;
        const q = ((t - fullDraw) * 5.2 + u) % 1;
        const d = lerp(460 + 180 * v, 36, q ** .8);
        spark(muzzle.x + c * d, muzzle.y + s * d * .65,
          c * (22 + 34 * q), s * (16 + 22 * q), 1.0 + z * 1.8,
          Math.sin(q * Math.PI) * p.charge * .9, w > .45);
      } else if (mod === 3) {
        const life = (t - release - .003 - .034 * u) / .082;
        if (life < 0 || life > 1) continue;
        const d = life * (150 + 380 * w);
        const slope = v > .5 ? 1 : -1;
        const sx0 = muzzle.x + d * dx / distance;
        const sy0 = muzzle.y + d * dy / distance;
        spark(sx0 + s * 22, sy0 + slope * (8 + 108 * z * z) * life,
          -52 * w, -24 * w, 1.05 + 2.1 * v, Math.sin(life * Math.PI) * .92, z > .42);
      } else if (impactQ > 0) {
        const q = (t - strike - .006 - .08 * w) / (.16 + .28 * u);
        if (q < 0 || q >= 1) continue;
        const d = (1 - (1 - q) ** 2.1) * (88 + 440 * z);
        const vx = c * 1.18;
        const vy = -Math.abs(s) * (.76 + .72 * u);
        const streak = (1 - q) ** 1.6 * (24 + 86 * v);
        spark(impactPoint.x + vx * d, impactPoint.y + vy * d + q * q * 190,
          -vx * streak, -vy * streak, 1.4 + v * 2.8,
          ramp(0, .06, q) * (1 - q) * after, w > .38);
      }
    }

    back.restore(); front.restore();
    return 1;
  });

  return t => {
    const p = pose(t);
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);

    // 黄昏压境暗角
    skyVeil.setAttribute('opacity', pulse(t, .01, .20, .80, .99).toFixed(3));

    astrolabe(t, p);
    orbit(t, p);
    const nock = bow(t, p);

    // 概念箭矢紧扣弦槽并在蓄极时轻微震颤
    put(nockedArrow, `translate(${nock + 228} ${p.tremor * .6}) scale(${228 / 248} 1)`,
      pulse(t, .29, .38, release, release + .012));

    put(planet, `translate(${p.x} ${p.y}) rotate(${p.planetRot}) scale(${p.r / 100})`, p.near);

    // 校准锁星环：0.44→0.58 骤缩锁定弓口
    const lockScale = lerp(1.75, .78, ramp(.44, .585, t)) * (1 - .42 * p.flight);
    put(lockRig, `translate(${p.x} ${p.y}) rotate(${degrees + t * 54 + 55 * p.flight}) scale(${lockScale})`,
      pulse(t, .42, .51, release, release + .022));

    put(shaft, `translate(${distance * p.flight} 0) scale(${Math.min(1, distance * p.flight / 190)} 1)`,
      pulse(t, release - .005, release + .012, strike - .008, strike + .02));
    put(tail, `translate(${distance * p.flight} 0) scale(${Math.min(1, distance * p.flight / tailMax)} ${.68 + .58 * p.snap + .72 * p.flight})`,
      pulse(t, release, release + .012, strike, strike + .035));

    // 地面八芒封印与熔岩裂纹
    put(impactGround, `translate(${impactPoint.x} ${impactPoint.y}) scale(${.22 + .88 * ramp(strike, strike + .13, t)})`,
      pulse(t, strike, strike + .02, .79, .99));

    // 双帧高对比冲击：暗红反差帧 + 炽金白闪（0.712 前干净收束，避免崩山关键帧发灰）
    crimsonFlash.setAttribute('opacity', (pulse(t, strike - .004, strike + .003, strike + .009, strike + .018) * .56).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, strike + .004, strike + .011, strike + .018, strike + .038) * .82).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
