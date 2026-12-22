import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 025+026 · 兰斯洛特〔Berserker〕 · 骑士不徒手而亡 / 无毁的湖光（Knight of Owner / Arondight）。
// 6.4s 对标分镜（边缘升起黑雾与逆向侵蚀纹 → 长刃背侧聚起紫焰 → 重斩拖出双面折光，暗焰停在地面一拍）：
// 1. 0.00–0.28 狂雾侵蚀：紫黑夜幕边缘翻涌猩红黑雾与爬行侵蚀裂脉，4 道猩黑幻刃连环撕掠。
// 2. 0.24–0.50 湖光燃焰：精雕阔身圣剑「无毁的湖光」（双面折光银紫阔刃 + 暗金羽翼剑格 + 脊线猩红狂化裂纹），背侧燃起狂暴紫红暗焰！
// 3. 0.50–0.82 十字重斩与地面暗焰：t=0.520/0.570 两记全屏双面折光锥形新月重斩交错撕裂（10 道紫青狂雷 + 32 块甲屑石片 + 地震级震屏），并留下在地面剧烈舔舐燃烧的**紫黑暗焰**！
// 4. 0.82–1.00 余烬消散：暗焰沉入紫红星屑。
const defaults = { id: 'lancelot_arondight', mainColor: '#7C3AED', subColor: '#FF2A5F', durationMs: 6400 };
const tau = Math.PI * 2;
const slash1 = .52, slash2 = .57;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawArondight);
}

function shake(t) {
  let amp = 0;
  if (t >= slash1 && t < slash1 + .08) amp = 10.5 * (1 - (t - slash1) / .08) ** 1.4;
  if (t >= slash2 && t < slash2 + .24) amp = Math.max(amp, 16.5 * (1 - (t - slash2) / .24) ** 1.45);
  if (amp < .06) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 268) * .62 + Math.cos(t * 394) * .38) * amp,
    sy: (Math.cos(t * 234 + .6) * .58 + Math.sin(t * 348) * .42) * amp
  };
}

// 精雕无毁的湖光（Arondight：银紫双面阔刃 + 暗金狂蚀剑格 + 背侧狂化裂纹）
function makeArondight(fx, parent, bladeG, main, sub) {
  const { group, path, add } = fx;
  const g = group(parent);
  // 尖棱剑首与暗革缠柄
  path(g, 'M-240 0 L-220 -14 L-206 0 L-220 14 Z', { fill: '#281038', stroke: '#ff758f', 'stroke-width': 1.2 });
  path(g, 'M-206 -9 L-126 -8 L-126 8 L-206 9 Z', { fill: '#14061e', stroke: '#d8b4fe', 'stroke-width': 1.1 });
  for (let i = 0; i < 6; i++) {
    add(g, 'line', { x1: -196 + i * 11, y1: -8, x2: -191 + i * 11, y2: 8, stroke: sub, 'stroke-width': 1.5, opacity: .85 });
  }
  // 暗紫展翼剑格
  path(g, 'M-134 -12 L-148 -38 L-108 -52 L-82 -34 L-96 -14 L-96 14 L-82 34 L-108 52 L-148 38 L-134 12 Z',
    { fill: '#1c082a', stroke: '#ff5c8a', 'stroke-width': 1.6 });
  path(g, 'M-118 0 L-106 -11 L-92 0 L-106 11 Z', { fill: '#ff2a5f', stroke: '#ffffff', 'stroke-width': 1.0 });
  // 双面折光湖光阔刃（上银紫亮面 + 下暗黑蚀面）
  path(g, 'M-96 -22 L152 -19 L212 0 L-96 0 Z', { fill: bladeG, stroke: '#f0e5ff', 'stroke-width': 1.3 });
  path(g, 'M-96 22 L152 19 L212 0 L-96 0 Z', { fill: '#180528', stroke: main, 'stroke-width': 1.2 });
  // 剑脊猩红狂化裂纹
  path(g, 'M-92 0 L-28 -4 L34 5 L98 -3 L166 2 L208 0', { stroke: '#ff2a5f', 'stroke-width': 2.6, fill: 'none' });
  path(g, 'M-92 0 L208 0', { stroke: '#fff0f8', 'stroke-width': 1.0, fill: 'none', opacity: .85 });
  return g;
}

function drawArondight(fx) {
  const { scene, svg, group, path, add, main, sub, opts } = fx;
  const defs = svg.querySelector('defs'), prefix = defs.firstElementChild.id;

  const skyGrad = add(defs, 'radialGradient', { id: `${prefix}-la-sky`, cx: .5, cy: .5, r: .80 });
  [[0, '#240634', .92], [.50, '#0f0218', .96], [1, '#030008', .99]]
    .forEach(([off, col, op]) => add(skyGrad, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op }));
  const bladeG = add(defs, 'linearGradient', { id: `${prefix}-la-blade`, x1: 0, y1: 0, x2: 1, y2: 0 });
  [[0, '#4c1d95'], [.52, '#a78bfa'], [.88, '#f5d0fe'], [1, '#ffffff']].forEach(([off, col]) => add(bladeG, 'stop', { offset: off, 'stop-color': col }));

  const root = group(scene);
  const skyVeil = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: `url(#${prefix}-la-sky)`, opacity: 0 });

  // 四角逆向侵蚀黑红裂脉（Knight of Owner）
  const veins = group(root);
  const vRand = randomSource((opts.seed ?? 137) + 2501);
  [[-640, -340], [640, -340], [-640, 340], [640, 340]].forEach(([vx, vy]) => {
    for (let k = 0; k < 3; k++) {
      let d = `M${vx} ${vy}`;
      let px = vx, py = vy;
      for (let s = 1; s <= 5; s++) {
        px = lerp(vx, 0, s * .14) + (vRand() - .5) * 62;
        py = lerp(vy, 0, s * .14) + (vRand() - .5) * 48;
        d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      path(veins, d, { stroke: k === 0 ? sub : main, 'stroke-width': k === 0 ? 3.2 : 1.8, fill: 'none', opacity: .88 });
    }
  });

  // 前段连环猩黑侵蚀爪斩
  const clawSlashes = [-18, 22, -42, 46].map((deg, idx) => {
    const g = group(root, `rotate(${deg})`);
    path(g, 'M-460 0 Q0 -16 460 0 Q0 16 -460 0Z', { fill: '#14020e', stroke: sub, 'stroke-width': 3.2 });
    return { at: .16 + idx * .068, node: g };
  });

  // 精雕无毁的湖光
  const sword = makeArondight(fx, root, `url(#${prefix}-la-blade)`, main, sub);

  // 高潮：双面折光十字重斩
  const cross1 = group(root);
  path(cross1, 'M-640 0 Q0 -40 640 0 Q0 40 -640 0 Z', { fill: main, opacity: .85 });
  path(cross1, 'M-610 0 Q0 -14 610 0 Q0 14 -610 0 Z', { fill: '#e8dcff' });

  const cross2 = group(root);
  path(cross2, 'M-640 0 Q0 -34 640 0 Q0 34 -640 0 Z', { fill: sub, opacity: .80 });
  path(cross2, 'M-595 0 Q0 -11 595 0 Q0 11 -595 0 Z', { fill: '#ffffff' });

  // 地面暗焰条（对标分镜「暗焰停在地面一拍」）
  const groundLine = path(root, 'M-660 228 L660 228', { stroke: '#ff2a5f', 'stroke-width': 3.5, opacity: 0 });

  const darkFlash = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#100018', opacity: 0 });
  const whiteout = add(root, 'rect', { x: -660, y: -380, width: 1320, height: 760, fill: '#f0e5ff', opacity: 0 });

  // 飞散暗甲碎石
  const shRand = randomSource((opts.seed ?? 137) + 2600);
  const shards = Array.from({ length: 32 }, () => ({
    vx: (shRand() - .5) * 780, vy: -(180 + shRand() * 420), sz: 6 + shRand() * 12, rot: shRand() * tau, spin: (shRand() - .5) * 14, delay: shRand() * .06
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const { sx, sy } = shake(t);
    back.save(); front.save();
    back.translate(sx, sy); front.translate(sx, sy);

    // 翻涌暗黑猩红雾障
    const fogA = pulse(t, .02, .16, .66, .84);
    if (fogA > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 10; k++) {
        const px = ((k * 160 + t * 90) % 1360) - 680;
        const py = Math.sin(k * 2.3 + t * 4) * 140;
        const rad = 110 + (k % 3) * 38;
        const fg = front.createRadialGradient(px, py, 10, px, py, rad);
        fg.addColorStop(0, `rgba(10, 2, 16, ${fogA * .72})`);
        fg.addColorStop(.55, `rgba(72, 10, 38, ${fogA * .36})`);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        front.fillStyle = fg;
        front.beginPath(); front.arc(px, py, rad, 0, tau); front.fill();
      }
      front.restore();
    }

    // 二幕：剑脊背侧狂舞紫焰（0.26..0.51）
    const bladeFlame = pulse(t, .26, .34, .49, .53);
    if (bladeFlame > 0) {
      light(back, -20, 0, 260, 120, bladeFlame * .55, false);
      for (let i = 0; i < 9; i++) {
        const fx0 = -100 + i * 32;
        const h = 34 + Math.sin(t * 28 + i * 1.4) * 18 + (i % 3) * 12;
        front.fillStyle = i % 2 ? main : sub;
        front.globalAlpha = bladeFlame * .74;
        front.beginPath();
        front.moveTo(fx0 - 12, -14); front.lineTo(fx0 + 4, -14 - h); front.lineTo(fx0 + 18, -14);
        front.closePath(); front.fill();
      }
    }

    // 三幕：十字重斩爆裂、10 道紫青雷弧与甲屑
    const sq = (t - slash2) / .42;
    if (sq > 0 && sq < 1) {
      light(back, 0, 0, 480, 240, (1 - sq) * .8, false);
      light(front, 0, 0, 340, 120, (1 - sq) * .9, true);
      for (let j = 0; j < 4; j++) {
        const rq = clamp((t - slash2 - j * .038) / .24);
        if (rq <= 0 || rq >= 1) continue;
        arc(front, 0, 0, 48 + 460 * Math.sqrt(rq), (48 + 460 * Math.sqrt(rq)) * .28, 0, tau, j % 2 ? sub : '#c4b5fd', 4.2 - 2.8 * rq, (1 - rq) ** 1.2);
      }
      for (let i = 0; i < 10; i++) {
        const sign = i % 2 ? 1 : -1;
        const x0 = -540 + i * 120;
        front.beginPath();
        front.moveTo(x0, 0);
        for (let s = 1; s <= 4; s++) front.lineTo(x0 + s * 36, sign * s * 30 + Math.sin(s * 12 + i * 3 + Math.floor(t * 22)) * 24);
        front.strokeStyle = i % 2 ? '#e9d5ff' : sub;
        front.lineWidth = 2.6 * (1 - sq);
        front.globalAlpha = (1 - sq) * .92;
        front.stroke();
      }
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (const sh of shards) {
        const q = clamp((t - slash2 - sh.delay) / .38);
        if (q <= 0 || q >= 1) continue;
        const rx = sh.vx * q, ry = sh.vy * q + .5 * 580 * q * q;
        const sz = sh.sz * (1 - q * .35);
        front.save(); front.translate(rx, ry); front.rotate(sh.rot + q * sh.spin);
        front.globalAlpha = (1 - q) * .95;
        front.fillStyle = '#160622'; front.strokeStyle = sub; front.lineWidth = 1.1;
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .7, 0); front.lineTo(0, sz * .85); front.lineTo(-sz * .65, 0);
        front.closePath(); front.fill(); front.stroke();
        front.restore();
      }
      front.restore();
    }

    // 地面停留舔舐燃烧的不规则狂暴紫黑暗焰（非规则尖锐火舌！）
    const gFlame = pulse(t, .56, .64, .82, .94);
    if (gFlame > 0) {
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 22; i++) {
        const seed = i * 73.1;
        const gx = -590 + i * 56 + Math.sin(seed) * 18 + Math.sin(t * 14 + i * 1.7) * 8;
        const w = 14 + (i % 4) * 9;
        const sway = Math.sin(t * 22 + i * 2.3) * 16;
        const gh = (32 + ((i * 29) % 72) + Math.sin(t * 28 + i * 1.9) * 20) * gFlame;
        front.fillStyle = i % 3 === 0 ? 'rgba(18, 4, 30, .92)' : i % 3 === 1 ? 'rgba(110, 42, 224, .58)' : 'rgba(218, 32, 82, .48)';
        front.strokeStyle = i % 2 ? '#ff3a6e' : '#e0c8ff';
        front.lineWidth = i % 2 ? 1.4 : 1.0;
        front.globalAlpha = gFlame * .88;
        front.beginPath();
        front.moveTo(gx - w, 232);
        front.quadraticCurveTo(gx - w * .5 + sway * .3, 232 - gh * .55, gx + sway, 232 - gh * 1.15);
        front.quadraticCurveTo(gx + w * .6 + sway * .4, 232 - gh * .5, gx + w, 232);
        front.closePath(); front.fill(); front.stroke();
      }
      front.restore();
    }

    for (const { i, u, v, w, z, c, s } of pool) {
      const q = (t - slash2 - u * .08) / (.18 + v * .26);
      if (q <= 0 || q >= 1) continue;
      const d = (1 - (1 - q) ** 2.1) * (100 + 440 * z);
      spark(c * d, s * d, -c * 32 * (1 - q), -s * 32 * (1 - q), 1.3 + v * 2.2, (1 - q) * .95, w > .44);
    }
    back.restore(); front.restore();
  });

  return t => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    skyVeil.setAttribute('opacity', pulse(t, .01, .14, .88, .99).toFixed(3));
    put(veins, '', (pulse(t, .04, .18, .48, .64) * .85).toFixed(3));

    for (const cs of clawSlashes) {
      const a = pulse(t, cs.at - .015, cs.at + .015, cs.at + .10, cs.at + .20);
      put(cs.node, `scale(${(.4 + .65 * ramp(cs.at - .015, cs.at + .05, t)).toFixed(2)} 1)`, a.toFixed(3));
    }

    const swIn = ramp(.24, .34, t);
    put(sword, `translate(${lerp(-180, 0, swIn).toFixed(1)} ${lerp(24, 0, swIn).toFixed(1)}) rotate(${lerp(-22, -16, swIn).toFixed(1)}) scale(${(1.0 + .16 * ramp(.34, .50, t)).toFixed(2)})`,
      pulse(t, .24, .32, .52, .60).toFixed(3));

    const c1 = pulse(t, slash1 - .015, slash1 + .02, .74, .90);
    const c2 = pulse(t, slash2 - .015, slash2 + .02, .78, .94);
    put(cross1, `rotate(-16) scale(${(.35 + .7 * ramp(slash1 - .015, slash1 + .04, t)).toFixed(2)} ${(.5 + .5 * c1).toFixed(2)})`, c1.toFixed(3));
    put(cross2, `rotate(18) scale(${(.35 + .7 * ramp(slash2 - .015, slash2 + .04, t)).toFixed(2)} ${(.5 + .5 * c2).toFixed(2)})`, c2.toFixed(3));

    groundLine.setAttribute('opacity', (pulse(t, .56, .64, .82, .94) * .78).toFixed(3));

    darkFlash.setAttribute('opacity', (pulse(t, slash2 - .004, slash2 + .001, slash2 + .004, slash2 + .006) * .56).toFixed(3));
    whiteout.setAttribute('opacity', (pulse(t, slash2 + .001, slash2 + .004, slash2 + .007, slash2 + .012) * .48).toFixed(3));
    return pass?.(t) ?? 0;
  };
}
