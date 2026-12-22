import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 028 · 卫宫切嗣 · 固有时制御·四倍速（Time Alter · Square Accel）
// 视觉方向：三重运动残像拉开不等间距
// 五幕编排：
// 1. 0.00–0.18 冷峻枪铁灰蓝暗场，四周精密机械表盘刻度与细密心跳基线浮现
// 2. 0.18–0.44 左侧怀表纹章与首道疾走剪影锁定，指针由 1x→2x→4x 指数加速旋转
// 3. 0.44–0.54 瞬间静滞：尖锐金属反光闪过，扫描细线微颤，时间压缩环紧收
// 4. 0.54–0.78 四倍速爆发：三重冷蓝金边运动残像横向飙出并拉开显著不等间距（尾密→中宽→首爆跃迁！）
// 5. 0.78–1.00 三重残像逐帧断灭，留下一道减速归零的时间轴细痕
const defaults = {
  id: 'kiritsugu_time_alter',
  mainColor: '#6BD8FF',
  subColor: '#FFE5B4',
  durationMs: 4600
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
  return playTemplate(container, opts, defaults, drawKiritsugu);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.46 && t < 0.54) amp = 1.4 * ramp(0.46, 0.54, t);
  else if (t >= 0.54 && t < 0.68) amp = 10.5 * (1 - (t - 0.54) / 0.14) ** 1.6;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 315) * 0.7 + Math.sin(t * 480 + 0.8) * 0.3) * amp,
    sy: (Math.cos(t * 255 + 0.4) * 0.5 + Math.sin(t * 395 + 2.0) * 0.5) * amp
  };
}

// 锐利风衣疾驰与刀/枪线残像剪影
function buildAfterimage(fx, parent, main, sub, isLead) {
  const { add, group, path } = fx;
  const g = group(parent);
  const strokeCol = isLead ? '#FFFFFF' : main;
  const fillCol = isLead ? sub : main;

  // 斜掠风衣与锐利运动折刃剪影
  path(g, 'M-62 -118 L-18 -132 L26 -96 L12 -38 L66 -12 L18 18 L42 118 L-14 82 L-38 136 L-78 96 L-44 12 L-92 -22 L-32 -52Z', {
    fill: fillCol, opacity: isLead ? 0.34 : 0.20, stroke: strokeCol, 'stroke-width': isLead ? 2.4 : 1.5
  });
  // 前冲锋锐斜切速度 chevron
  path(g, 'M-22 -145 L46 -18 L-12 142', { stroke: strokeCol, 'stroke-width': isLead ? 3.2 : 1.8, 'stroke-linecap': 'round', opacity: isLead ? 0.96 : 0.76 });
  path(g, 'M-48 -110 L14 -16 L-36 105', { stroke: sub, 'stroke-width': 1.2, opacity: isLead ? 0.85 : 0.55 });
  // 水平扫描线切片（加强时空滞帧感）
  [-74, -22, 24, 68].forEach((sy) => {
    path(g, `M-112 ${sy} H${isLead ? 72 : 34}`, { stroke: strokeCol, 'stroke-width': 1.2, opacity: 0.65 });
  });
  if (isLead) {
    add(g, 'circle', { cx: 46, cy: -18, r: 9, fill: '#FFFFFF', opacity: 0.95 });
  }
  return g;
}

function drawKiritsugu(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '58%', cy: '50%', r: '78%' });
  for (const [o, c, a] of [[0, '#102A3A', 0.28], [0.58, '#07131D', 0.66], [1, '#02060B', 0.92]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)` });

  // 水平时间轴基线与不等间距标尺刻度
  const axisGroup = group(root);
  path(axisGroup, 'M-640 0 H640', { stroke: main, 'stroke-width': 1.2, opacity: 0.45 });
  // 刻意呈指数拉开的竖向刻度（视觉强化 Square Accel 不等距！）
  [-480, -420, -330, -180, 60, 410].forEach((tx, idx) => {
    path(axisGroup, `M${tx} ${-26 - idx * 6} V${26 + idx * 6}`, {
      stroke: idx >= 4 ? sub : main, 'stroke-width': idx >= 4 ? 1.8 : 1.1, opacity: 0.68
    });
  });

  // 左侧精密怀表 / 固有时制御星轮（位于 x: -380）
  const clock = group(root, 'translate(-380 0)');
  ring(clock, 152, main, 1.8, '18 8 4 8');
  ring(clock, 126, sub, 1.2);
  ring(clock, 86, main, 1.0, '3 9');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * tau;
    const r0 = i % 3 === 0 ? 112 : 120;
    path(clock, `M${(Math.cos(a) * r0).toFixed(1)} ${(Math.sin(a) * r0).toFixed(1)} L${(Math.cos(a) * 134).toFixed(1)} ${(Math.sin(a) * 134).toFixed(1)}`, {
      stroke: i % 3 === 0 ? sub : main, 'stroke-width': i % 3 === 0 ? 2.4 : 1.2
    });
  }
  const handFast = path(clock, 'M0 18 V-118', { stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  const handSlow = path(clock, 'M0 12 V-78', { stroke: sub, 'stroke-width': 3.4, 'stroke-linecap': 'round' });

  // 三重运动残像连接速度带（拉开不等间距！）
  const ribbonLayer = group(root);
  const trailBand = path(ribbonLayer, '', { fill: main, opacity: 0 });
  const trailEdge = path(ribbonLayer, '', { fill: 'none', stroke: sub, 'stroke-width': 2.0, opacity: 0 });

  // ★ 三重运动残像（1：尾影 / 2：中跃影 / 3：四倍速领先本体）
  const ghost1 = buildAfterimage(fx, root, main, sub, false);
  const ghost2 = buildAfterimage(fx, root, main, sub, false);
  const ghost3 = buildAfterimage(fx, root, main, sub, true);

  // 前冲星芒与压缩爆心
  const leadHalo = halo(root, 170, 145, 0);
  const leadStar = glint(root, 0, -18, 195, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E4F9FF', opacity: 0 });

  const rand = randomSource((opts.seed ?? 28) + 828);
  const tickLines = Array.from({ length: 18 }, () => ({
    y: (rand() - 0.5) * 480,
    w: 75 + rand() * 210,
    spd: 2.2 + rand() * 2.5,
    phase: rand()
  }));

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.1, 0.88, 1);
    bg.setAttribute('opacity', env);
    axisGroup.setAttribute('opacity', pulse(t, 0.04, 0.18, 0.82, 0.96));

    // 怀表指针加速转动（Square Accel：指数角速度！）
    const accelProg = clamp((t - 0.12) / 0.42);
    const fastDeg = 360 * (accelProg + 3.2 * accelProg * accelProg * accelProg) + t * 180;
    const slowDeg = fastDeg * 0.18;
    const clkOp = pulse(t, 0.06, 0.18, 0.72, 0.88);
    put(clock, `translate(-380 0) scale(${lerp(0.82, 1.0, easeOutCubic(clamp(t / 0.22)))})`, clkOp);
    put(handFast, `rotate(${fastDeg})`);
    put(handSlow, `rotate(${slowDeg})`);

    // 三重残像的不等间距位置计算！
    // 爆发前全部停在左侧 -380；爆发后展开至：
    //   ghost1 = -275  (尾影：与起点距 105px)
    //   ghost2 =  -85  (中跃：与 ghost1 距 190px)
    //   ghost3 = +360  (四倍速首影：与 ghost2 距 445px！明显不等距递增！)
    const burst = easeOutExpo(clamp((t - 0.54) / 0.18));
    const exit = ramp(0.80, 0.98, t);
    const tremor = (t >= 0.44 && t < 0.54) ? Math.sin(t * 260) * 2.0 : 0;

    const x1 = lerp(-380, -275, burst) + tremor * 0.5;
    const x2 = lerp(-380, -85, burst) + tremor * 0.75;
    const x3 = lerp(-380, 360, burst) + tremor;

    // 退场时残像按先后顺序逐帧断灭（1→2→3）
    const op1 = pulse(t, 0.16, 0.28, 0.74, 0.82) * 0.56;
    const op2 = pulse(t, 0.53, 0.56, 0.80, 0.89) * 0.78;
    const op3 = pulse(t, 0.53, 0.56, 0.86, 0.96) * 0.98;

    put(ghost1, `translate(${x1} 0) scale(${lerp(0.86, 0.92, burst)})`, op1);
    put(ghost2, `translate(${x2} 0) scale(${lerp(0.90, 0.98, burst)})`, op2);
    put(ghost3, `translate(${x3} 0) scale(${lerp(0.95, 1.08, burst) * (1 - exit * 0.08)})`, op3);

    // 串联三重残像的渐宽速度拖尾带
    const bandOp = pulse(t, 0.54, 0.57, 0.72, 0.86);
    if (bandOp > 0.01) {
      trailBand.setAttribute('d', `M${x1} -52 L${x2} -78 L${x3 + 12} -18 L${x2} 66 L${x1} 42Z`);
      trailEdge.setAttribute('d', `M${x1} 0 L${x2} -8 L${x3 + 42} -18`);
    }
    trailBand.setAttribute('opacity', bandOp * 0.24);
    trailEdge.setAttribute('opacity', bandOp * 0.88);

    // 领头残像爆闪
    const hitPow = pulse(t, 0.54, 0.565, 0.66, 0.82);
    leadHalo.setAttribute('opacity', hitPow * 0.82);
    put(leadHalo, `translate(${x3 + 38} -18)`);
    put(leadStar, `translate(${x3 + 46} -18) rotate(${t * 32}) scale(${195 * lerp(0.15, 1.38, hitPow)})`, hitPow);
    flash.setAttribute('opacity', (t >= 0.54 && t < 0.57) ? 0.38 * (1 - (t - 0.54) / 0.03) : 0);

    // Canvas 2D：时间压缩扫描细线与水平高速星针
    if (hitPow > 0.04) {
      front.save();
      tickLines.forEach((tl, idx) => {
        const tx = lerp(-640, 640, (tl.phase + (t - 0.54) * tl.spd) % 1);
        front.strokeStyle = idx % 3 === 0 ? sub : main;
        front.lineWidth = idx % 4 === 0 ? 2.0 : 1.0;
        front.globalAlpha = hitPow * 0.62;
        front.beginPath();
        front.moveTo(tx - tl.w, tl.y);
        front.lineTo(tx, tl.y);
        front.stroke();
      });
      front.restore();

      // 三处残像落点依次点亮不等距竖直光脉冲
      [x1, x2, x3].forEach((gx, idx) => {
        light(front, gx, 0, 38 + idx * 36, 120 + idx * 35, hitPow * (0.28 + idx * 0.22), idx === 2);
      });

      for (let i = 0; i < Math.floor(pool.length * 0.68); i++) {
        const p = pool[i];
        const px = lerp(-360, 620, (p.u + (t - 0.54) * 3.1) % 1);
        const py = (p.v - 0.5) * 290;
        spark(px, py, -(42 + p.w * 88), 0, 0.9 + p.z * 2.0, hitPow * 0.80, i % 3 === 0);
      }
    } else if (t >= 0.14 && t < 0.54) {
      // 蓄压期表盘周缘汇聚微光
      for (let i = 0; i < Math.floor(pool.length * 0.24); i++) {
        const p = pool[i];
        const ang = p.a + t * (1.8 + accelProg * 3.6);
        const rr = lerp(210, 60, accelProg) * (0.6 + 0.4 * p.v);
        light(back, -380 + Math.cos(ang) * rr, Math.sin(ang) * rr, 5 + p.w * 9, 5 + p.w * 9, clkOp * 0.42, i % 2 === 0);
      }
    }
  });
  return pass;
}
