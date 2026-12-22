import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 042 · 阿喀琉斯 · 包围苍天的小世界（Akhilleus Kosmos）
// 5.8s 五拍编排：多重地貌环由盾心抬起
// 1. 0.00–0.20 海青神域落定：赫菲斯托斯锻造的青铜盾脐（Omphalos）浮现于画面中央偏下
// 2. 0.20–0.46 多重地貌环由盾心逐层抬起：日月星象环 → 群山城廓环 → 大洋波涛环 → 外缘星座金环，呈立体穹顶级联升起
// 3. 0.46–0.54 穹顶锁死瞬停：所有地貌环咬合锁定，一圈和谐光波自底向顶扫描
// 4. 0.54–0.80 小世界展开防壁：半球形苍青金纹星盘护盾全面点燃，弹开冲击弧光，沉稳震屏
// 5. 0.80–1.00 世界收束：多重地貌环柔和回落为纤细光痕，淡金星海微尘散去
const defaults = {
  id: 'achilles_akhilleus_kosmos',
  mainColor: '#54D8C6',
  subColor: '#F7D98A',
  durationMs: 5800
};

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const easeOutCubic = (x) => 1 - (1 - clamp(x)) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawKosmos);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.54 && t < 0.72) {
    amp = 9.5 * (1 - (t - 0.54) / 0.18) ** 1.3;
  } else if (t >= 0.72 && t < 0.82) {
    amp = 2.0 * (1 - ramp(0.72, 0.82, t));
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 195) * 0.6 + Math.cos(t * 310) * 0.4) * amp,
    sy: (Math.cos(t * 238 + 0.7) * 0.6 + Math.sin(t * 365) * 0.4) * amp
  };
}

// 生成环绕椭圆的简化地貌剪影（群山 / 波浪 / 城垛）
function terrainEllipsePath(rx, ry, style, count, amp, phase = 0) {
  const pts = [];
  const segs = count * 4;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * tau;
    let h = 0;
    if (style === 'mountain') {
      const m = Math.abs(Math.sin(i * (Math.PI / 4) + phase));
      h = m * amp * (0.7 + 0.3 * Math.cos(a * 3));
    } else if (style === 'wave') {
      h = Math.sin(a * count + phase) * amp * 0.65;
    } else if (style === 'citadel') {
      h = Math.floor(i / 2) % 2 === 0 ? amp * 0.7 : 0;
    }
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry - h;
    pts.push(`${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  return `M${pts.join(' L')}Z`;
}

function drawKosmos(fx) {
  const { scene, svg, add, main, sub, group, path, halo, glint, opts } = fx;
  const prefix = `${defaults.id}-${Math.random().toString(36).slice(2, 7)}`;
  const defs = add(svg, 'defs');

  // 苍青地中海宇宙背景
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '58%', r: '78%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#0F3B3A', 'stop-opacity': 0.92 });
  add(bgGrad, 'stop', { offset: '55%', 'stop-color': '#071D22', 'stop-opacity': 0.95 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#030B0F', 'stop-opacity': 0.97 });

  // 半球护盾穹顶渐变
  const domeGrad = add(defs, 'radialGradient', { id: `${prefix}-dome`, cx: '50%', cy: '38%', r: '62%' });
  add(domeGrad, 'stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.14 });
  add(domeGrad, 'stop', { offset: '58%', 'stop-color': main, 'stop-opacity': 0.24 });
  add(domeGrad, 'stop', { offset: '88%', 'stop-color': sub, 'stop-opacity': 0.42 });
  add(domeGrad, 'stop', { offset: '100%', 'stop-color': main, 'stop-opacity': 0 });

  const root = group(scene);
  const baseY = 92; // 盾心位于画面偏下，让多重地貌环有充足向上抬起空间！

  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 底座光晕
  const baseGlow = halo(root, 490, 150, 0);
  put(baseGlow, `translate(0 ${baseY})`);

  // 穹顶天幕（Beat 4 点燃）
  const domeGroup = group(root);
  path(domeGroup, `M-440 ${baseY} A440 315 0 0 1 440 ${baseY} A440 120 0 0 1 -440 ${baseY}Z`, {
    fill: `url(#${prefix}-dome)`, stroke: sub, 'stroke-width': 1.8, opacity: 0.92
  });
  // 经线星轨
  for (let i = -3; i <= 3; i++) {
    const rx = Math.abs(i) * 126 + 4;
    add(domeGroup, 'ellipse', { cx: 0, cy: baseY, rx, ry: 312, stroke: i === 0 ? sub : main, 'stroke-width': 1.1, opacity: 0.35, 'stroke-dasharray': '10 8' });
  }

  // Beat 1: 青铜盾脐（Omphalos 中心）
  const coreBoss = group(root);
  add(coreBoss, 'ellipse', { rx: 92, ry: 30, fill: '#123A36', stroke: sub, 'stroke-width': 3.2 });
  add(coreBoss, 'ellipse', { rx: 64, ry: 20, stroke: main, 'stroke-width': 1.8, 'stroke-dasharray': '10 6' });
  add(coreBoss, 'ellipse', { rx: 28, ry: 9, fill: sub });
  halo(coreBoss, 96, 36, 0.72);

  // Beat 2: 5 重地貌环（由内而外从盾心逐层抬起！）
  const ringConfigs = [
    { rx: 145, ry: 44, liftY: -228, style: 'wave', count: 14, amp: 10, stroke: '#FFFFFF', fill: 'rgba(247,217,138,0.12)', w: 2.2, dash: '16 8' },
    { rx: 225, ry: 68, liftY: -168, style: 'citadel', count: 12, amp: 16, stroke: sub, fill: 'rgba(247,217,138,0.10)', w: 2.0, dash: 'none' },
    { rx: 310, ry: 92, liftY: -108, style: 'mountain', count: 10, amp: 24, stroke: main, fill: 'rgba(84,216,198,0.14)', w: 2.6, dash: 'none' },
    { rx: 392, ry: 116, liftY: -46, style: 'wave', count: 18, amp: 14, stroke: '#6EE8DA', fill: 'rgba(84,216,198,0.10)', w: 2.2, dash: '22 10' },
    { rx: 468, ry: 138, liftY: 0, style: 'none', count: 0, amp: 0, stroke: sub, fill: 'none', w: 3.4, dash: '32 10 6 10' }
  ];

  const terrainRings = ringConfigs.map((cfg, i) => {
    const g = group(root);
    add(g, 'ellipse', { rx: cfg.rx, ry: cfg.ry, stroke: cfg.stroke, 'stroke-width': cfg.w, 'stroke-dasharray': cfg.dash, opacity: 0.92 });
    if (cfg.style !== 'none') {
      path(g, terrainEllipsePath(cfg.rx, cfg.ry, cfg.style, cfg.count, cfg.amp, i * 0.9), {
        fill: cfg.fill, stroke: i % 2 === 0 ? sub : main, 'stroke-width': 1.5, opacity: 0.88
      });
    } else {
      // 最外环星座刻点
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * tau;
        add(g, 'circle', {
          cx: (Math.cos(a) * cfg.rx).toFixed(1),
          cy: (Math.sin(a) * cfg.ry).toFixed(1),
          r: k % 3 === 0 ? 4.2 : 2.2,
          fill: k % 3 === 0 ? '#FFFFFF' : sub
        });
      }
    }
    // 垂直连接光柱（让层次立体关系一目了然）
    const pillars = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * tau + 0.4 + i * 0.25;
      const px = Math.cos(a) * cfg.rx;
      const py = Math.sin(a) * cfg.ry;
      pillars.push(add(g, 'line', {
        x1: px.toFixed(1), y1: py.toFixed(1),
        x2: px.toFixed(1), y2: (py + 28).toFixed(1),
        stroke: main, 'stroke-width': 1.0, opacity: 0.35
      }));
    }
    return { g, cfg };
  });

  // 穹顶扫描和谐光环
  const scanRing = add(root, 'ellipse', { cx: 0, cy: baseY, rx: 460, ry: 130, stroke: '#FFFFFF', 'stroke-width': 3.5, opacity: 0 });
  // 冲击外扩防壁环
  const waveRings = [0, 1, 2].map((i) =>
    add(root, 'ellipse', { cx: 0, cy: baseY - 80, rx: 80, ry: 40, stroke: i === 0 ? '#FFFFFF' : i === 1 ? sub : main, 'stroke-width': 4 - i * 0.9, opacity: 0 })
  );

  // 日月微标（顶环内侧）
  const apexStar = glint(root, 0, baseY - 265, 138, '#FFFFFF');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E5FFF9', opacity: 0 });

  const rand = randomSource((opts.seed ?? 42) + 809);
  const stars = Array.from({ length: 42 }, () => ({
    a: rand() * tau,
    r: 120 + rand() * 340,
    yOff: -rand() * 240,
    size: 1.4 + rand() * 2.4,
    isGold: rand() < 0.45
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx.toFixed(2)} ${sy.toFixed(2)})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    baseGlow.setAttribute('opacity', (env * (0.42 + 0.48 * pulse(t, 0.45, 0.56, 0.72, 0.86))).toFixed(2));

    // Beat 1: 盾脐出现
    const bossOp = pulse(t, 0.02, 0.14, 0.88, 1);
    const bossSc = lerp(0.5, 1.0, easeOutCubic(clamp((t - 0.02) / 0.18)));
    put(coreBoss, `translate(0 ${baseY}) scale(${bossSc.toFixed(3)})`, bossOp.toFixed(2));

    // Beat 2-5: 多重地貌环由盾心逐层抬起 → 锁定展开 → 温柔回落
    terrainRings.forEach(({ g, cfg }, i) => {
      const delay = 0.16 + (4 - i) * 0.048; // 外环先稳基，内环逐级抬升
      const liftUp = easeOutCubic(clamp((t - delay) / 0.24));
      const settleDown = easeInOutCubic(clamp((t - 0.80 - i * 0.015) / 0.18));
      const y = baseY + cfg.liftY * liftUp * (1 - settleDown * 0.72);
      const sc = lerp(0.28, 1.0, liftUp) * lerp(1.0, 0.88, settleDown);
      const op = pulse(t, delay - 0.03, delay + 0.08, 0.86, 0.99);
      const pulseExpand = 1 + 0.06 * pulse(t, 0.54, 0.60, 0.68, 0.78);
      put(g, `translate(0 ${y.toFixed(1)}) scale(${(sc * pulseExpand).toFixed(3)} ${sc.toFixed(3)})`, op.toFixed(3));
    });

    // Beat 3: 和谐扫描光环自底向顶
    const scanQ = (t - 0.44) / 0.11;
    if (scanQ > 0 && scanQ < 1) {
      const syPos = lerp(baseY + 20, baseY - 260, easeOutCubic(scanQ));
      const sRx = lerp(475, 110, scanQ);
      scanRing.setAttribute('cy', syPos.toFixed(1));
      scanRing.setAttribute('rx', sRx.toFixed(1));
      scanRing.setAttribute('ry', (sRx * 0.28).toFixed(1));
      scanRing.setAttribute('opacity', (Math.sin(scanQ * Math.PI) * 0.94).toFixed(2));
    } else {
      scanRing.setAttribute('opacity', 0);
    }

    // Beat 4: 小世界半球护盾点燃与防壁波
    const domeOp = pulse(t, 0.50, 0.58, 0.76, 0.90);
    domeGroup.setAttribute('opacity', (domeOp * 0.94).toFixed(2));
    const apexOp = pulse(t, 0.52, 0.56, 0.66, 0.80);
    put(apexStar, `translate(0 ${baseY - 265}) scale(${lerp(0.25, 1.38, apexOp).toFixed(2)}) rotate(${t * 18})`, apexOp.toFixed(2));
    flash.setAttribute('opacity', t >= 0.535 && t < 0.565 ? (0.42 * (1 - (t - 0.535) / 0.030)).toFixed(2) : 0);

    waveRings.forEach((el, i) => {
      const q = (t - 0.54 - i * 0.052) / 0.28;
      if (q <= 0 || q >= 1) {
        el.setAttribute('opacity', 0);
        return;
      }
      const ease = easeOutCubic(q);
      el.setAttribute('rx', (120 + 540 * ease).toFixed(1));
      el.setAttribute('ry', (48 + 310 * ease).toFixed(1));
      el.setAttribute('opacity', ((1 - q) ** 1.3 * 0.88).toFixed(3));
    });

    // 穹顶内旋转星点（Canvas 2D）
    const stOp = pulse(t, 0.28, 0.44, 0.80, 0.96);
    if (stOp > 0.02) {
      stars.forEach((st, i) => {
        const ang = st.a + t * 0.65;
        const x = Math.cos(ang) * st.r;
        const y = baseY + st.yOff + Math.sin(ang) * st.r * 0.22;
        const twinkle = 0.55 + 0.45 * Math.sin(t * 12 + i);
        light(front, x, y, st.size * 3.8, st.size * 3.8, stOp * twinkle * 0.62, st.isGold);
      });
    }

    // 粒子：盾心抬升光尘 → 防壁爆发辉光
    if (t >= 0.16 && t < 0.54) {
      const riseAmt = ramp(0.16, 0.50, t);
      for (let i = 0; i < Math.floor(pool.length * 0.34); i++) {
        const p = pool[i];
        const f = (t * 1.4 + p.u) % 1;
        const x = (p.v - 0.5) * 840;
        const y = baseY + 40 - f * 320;
        spark(x, y, 0, 18 + p.w * 28, 0.9 + p.z * 1.5, riseAmt * Math.sin(f * Math.PI) * 0.72, i % 2 === 0);
      }
    } else if (t >= 0.54 && t < 0.88) {
      const bp = pulse(t, 0.54, 0.58, 0.76, 0.88);
      for (let i = 0; i < Math.floor(pool.length * 0.44); i++) {
        const p = pool[i];
        const rad = 180 + p.u * 380;
        const x = p.c * rad * 1.25;
        const y = baseY - 80 + p.s * rad * 0.7;
        spark(x, y, p.c * 18, p.s * 12, 1.0 + p.z * 1.8, bp * 0.78, i % 3 === 0);
      }
    }
  });
}
