import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 037 · 开膛手杰克 · 解体圣母（Maria the Ripper）
// 4.8s 雾夜暗杀精密演出：数道极短切口从不同高度浮出
// 1. 0.00–0.24 伦敦夜雾：冷灰蓝夜雾层层漫卷遮蔽舞台，远处血红煤气灯晕隐现。
// 2. 0.24–0.42 寒刃潜伏：夜雾凝滞拉丝，三处不同高度闪烁极冷银蓝手术刃芒后骤暗。
// 3. 0.42–0.48 死寂一瞬：呼吸停摆，微弱深红雾脉低沉搏动，上右角落冷光一线闪现。
// 4. 0.48–0.80 数道极短切口从不同高度浮出：9 道极短、针尖般锐利的切口在不同高度（y: -215 至 +205）先后浮现，初瞬冷银切开→血红刃边渗开并喷溅垂直雾丝，伴轻脆短促锁步微震与双刃幻影残像；0.68 全切口齐燃！
// 5. 0.80–1.00 雾回血敛：切口细化为寒银丝线没入夜雾，缓慢坠落数滴绯红雾露。

const defaults = {
  id: 'jack_maria_the_ripper',
  mainColor: '#D91C42',
  subColor: '#9FB3C8',
  durationMs: 4800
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
  return playTemplate(container, opts, defaults, drawMaria);
}

function makeShake(t, slits) {
  let amp = 0;
  for (const s of slits) {
    if (t >= s.at && t < s.at + 0.045) {
      amp = Math.max(amp, 5.2 * (1 - (t - s.at) / 0.045));
    }
  }
  if (t >= 0.68 && t < 0.78) {
    amp = Math.max(amp, 11 * (1 - (t - 0.68) / 0.10) ** 1.5);
  }
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 340) * 0.6 + Math.cos(t * 512 + 0.8) * 0.4) * amp,
    sy: (Math.cos(t * 290 + 0.4) * 0.55 + Math.sin(t * 440 + 1.9) * 0.45) * amp
  };
}

function buildDefs(svg, add, prefix, main, sub) {
  const defs = svg.querySelector('defs') || add(svg, 'defs');
  const mkGrad = (name, tag, attrs, stops) => {
    const id = `${prefix}-${name}`;
    const g = add(defs, tag, { id, ...attrs });
    for (const [offset, color, opacity = 1] of stops) {
      add(g, 'stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
    }
    return `url(#${id})`;
  };
  return {
    fogSky: mkGrad('sky', 'radialGradient', { cx: '50%', cy: '54%', r: '88%' }, [
      [0, '#1B2330', 0.90],
      [0.48, '#0D121A', 0.93],
      [1, '#04060A', 0.97]
    ]),
    gaslamp: mkGrad('lamp', 'radialGradient', { cx: '50%', cy: '50%', r: '50%' }, [
      [0, main, 0.38],
      [0.45, '#5C0B1C', 0.18],
      [1, '#000000', 0]
    ]),
    slitRed: mkGrad('sred', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, main, 0],
      [0.2, main, 0.92],
      [0.5, '#FF3E64', 1],
      [0.8, main, 0.92],
      [1, main, 0]
    ]),
    slitSilver: mkGrad('ssil', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, sub, 0],
      [0.24, '#E8F2FC', 0.95],
      [0.5, '#FFFFFF', 1],
      [0.76, '#E8F2FC', 0.95],
      [1, sub, 0]
    ])
  };
}

function drawMaria(fx) {
  const { scene, svg, add, group, path, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.fogSky, opacity: 0 });
  const lampGlow = add(root, 'ellipse', { cx: -260, cy: -80, rx: 320, ry: 220, fill: paints.gaslamp, opacity: 0 });

  // 9 道极短、高低错落的关键切口定义（刻意缩短长度 74–156px，突出“极短切口从不同高度浮出”）
  const slits = [
    { x: -175, y: -195, len: 92,  rot: -9,  at: 0.48 },
    { x: 142,  y: -148, len: 112, rot: 7,   at: 0.505 },
    { x: -42,  y: -82,  len: 138, rot: -4,  at: 0.53 },
    { x: -248, y: -14,  len: 88,  rot: 11,  at: 0.555 },
    { x: 206,  y: 26,   len: 122, rot: -12, at: 0.58 },
    { x: 18,   y: 88,   len: 156, rot: 5,   at: 0.605 },
    { x: -158, y: 146,  len: 98,  rot: -8,  at: 0.63 },
    { x: 116,  y: 196,  len: 108, rot: 10,  at: 0.65 },
    { x: 8,    y: -18,  len: 148, rot: -17, at: 0.68 }
  ];

  // 为每道切口构建：深红渗血刃口 + 极细针尖冷银裂线 + 两端微光
  const slitNodes = slits.map((s) => {
    const g = group(root);
    const hl = s.len / 2;
    // 极细梭形出血切口
    const blood = path(g,
      `M${-hl} 0 Q0 -8 ${hl} 0 Q0 8 ${-hl} 0 Z`,
      { fill: paints.slitRed }
    );
    // 锐利手术刀冷白裂线
    const core = path(g,
      `M${-hl * 1.12} 0 Q0 -2.2 ${hl * 1.12} 0 Q0 2.2 ${-hl * 1.12} 0 Z`,
      { fill: paints.slitSilver }
    );
    const flare = glint(g, 0, 0, 44, '#FFFFFF');
    return { ...s, g, blood, core, flare };
  });

  // 三处潜伏银芒提示（Beat 2）
  const hints = [
    glint(root, -175, -195, 28, sub),
    glint(root, 206, 26, 28, sub),
    glint(root, -42, -82, 34, '#FFFFFF')
  ];

  const crimsonFlash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#D91C42', opacity: 0 });

  // 确定性夜雾云团池（Canvas source-over 绘制柔和厚雾）
  const rand = randomSource((opts.seed ?? 37) + 919);
  const fogBanks = Array.from({ length: 18 }, (_, i) => ({
    x0: -760 + rand() * 1520,
    y: -260 + (i / 17) * 560,
    rx: 220 + rand() * 240,
    ry: 58 + rand() * 64,
    speed: (i % 2 === 0 ? 1 : -1) * (24 + rand() * 32),
    alpha: 0.14 + rand() * 0.14
  }));

  const droplets = Array.from({ length: 38 }, (_, i) => {
    const s = slits[i % slits.length];
    return {
      x0: s.x + (rand() - 0.5) * s.len * 0.85,
      y0: s.y,
      delay: s.at + 0.02 + rand() * 0.08,
      vx: (rand() - 0.5) * 48,
      vy: 30 + rand() * 130,
      r: 1.4 + rand() * 2.4
    };
  });

  return luminousPass(fx, ({ back, front, pool, light }) => (t) => {
    const { sx, sy } = makeShake(t, slits);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.87, 1);
    sky.setAttribute('opacity', env);
    lampGlow.setAttribute('opacity', env * (0.65 + 0.35 * Math.sin(t * 8)));

    // Canvas 2D 背景厚重伦敦夜雾（source-over）
    back.save();
    back.globalCompositeOperation = 'source-over';
    for (const f of fogBanks) {
      const fxPos = ((f.x0 + t * f.speed * 4.5 + 900) % 1800) - 900;
      const g = back.createRadialGradient(fxPos, f.y, 10, fxPos, f.y, f.rx);
      g.addColorStop(0, `rgba(159,179,200,${(f.alpha * env).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(42,54,70,${(f.alpha * 0.5 * env).toFixed(3)})`);
      g.addColorStop(1, 'rgba(13,18,26,0)');
      back.fillStyle = g;
      back.beginPath();
      back.ellipse(fxPos, f.y, f.rx, f.ry, 0, 0, tau);
      back.fill();
    }
    back.restore();

    // Beat 2 潜伏寒刃微闪
    hints.forEach((h, i) => {
      const start = 0.24 + i * 0.055;
      const op = pulse(t, start, start + 0.02, start + 0.05, start + 0.08);
      const pts = [[-175, -195], [206, 26], [-42, -82]][i];
      put(h, `translate(${pts[0]} ${pts[1]}) scale(${lerp(0.4, 1.15, op)})`, op);
    });

    // Beat 4：9 道极短切口逐个从不同高度浮出，0.68 齐燃！
    const climaxBurst = pulse(t, 0.68, 0.70, 0.75, 0.86);
    for (const s of slitNodes) {
      const open = easeOutCubic(clamp((t - s.at) / 0.035));
      const holdFade = 1 - ramp(0.79, 0.96, t);
      const op = open * holdFade;
      const flashLocal = pulse(t, s.at, s.at + 0.015, s.at + 0.04, s.at + 0.08);
      const syScale = lerp(0.15, 1.0, pulse(t, s.at, s.at + 0.022, 0.74, 0.88)) * (1 + climaxBurst * 0.85);

      put(s.g, `translate(${s.x} ${s.y}) rotate(${s.rot}) scale(${lerp(0.12, 1.0 + climaxBurst * 0.14, open)} ${syScale.toFixed(3)})`, op);
      s.blood.setAttribute('opacity', (0.35 + 0.65 * ramp(s.at + 0.02, s.at + 0.07, t)).toFixed(2));
      s.core.setAttribute('opacity', (0.85 + 0.15 * climaxBurst).toFixed(2));
      put(s.flare, `translate(0 0) scale(${lerp(0.2, 1.45, Math.max(flashLocal, climaxBurst * 0.8))}) rotate(${t * 40})`, Math.max(flashLocal, climaxBurst * 0.75));

      // 切开瞬间垂直喷射极细雾血丝
      if (t >= s.at && t < s.at + 0.22) {
        const q = (t - s.at) / 0.22;
        front.save();
        front.translate(s.x, s.y);
        front.rotate((s.rot * Math.PI) / 180);
        front.strokeStyle = q < 0.25 ? '#E8F2FC' : main;
        front.lineWidth = Math.max(0.8, 2.2 * (1 - q));
        front.globalAlpha = (1 - q) * 0.8;
        const spread = 12 + q * 46;
        for (const sign of [-1, 1]) {
          front.beginPath();
          front.moveTo(-s.len * 0.22, sign * 4);
          front.lineTo(-s.len * 0.34, sign * spread);
          front.moveTo(0, sign * 5);
          front.lineTo(0, sign * spread * 1.25);
          front.moveTo(s.len * 0.22, sign * 4);
          front.lineTo(s.len * 0.34, sign * spread);
          front.stroke();
        }
        front.restore();
      }
    }

    // 0.68 齐燃瞬间的深红暗闪
    crimsonFlash.setAttribute('opacity', t >= 0.68 && t < 0.725 ? 0.32 * (1 - (t - 0.68) / 0.045) : 0);

    // 缓慢坠落的绯红雾滴
    for (const d of droplets) {
      const q = (t - d.delay) / 0.44;
      if (q <= 0 || q >= 1) continue;
      const x = d.x0 + d.vx * q;
      const y = d.y0 + d.vy * q * q;
      front.save();
      front.globalAlpha = (1 - q) * 0.82;
      front.fillStyle = q < 0.16 ? '#E8F2FC' : main;
      front.beginPath();
      front.ellipse(x, y, d.r * 0.72, d.r * 1.45, 0, 0, tau);
      front.fill();
      front.restore();
    }

    // 漂浮的冷灰微尘粒子
    for (let i = 0; i < Math.floor(pool.length * 0.22); i++) {
      const p = pool[i];
      const x = (p.u - 0.5) * 1240 + Math.sin(t * 4 + i) * 20;
      const y = (p.v - 0.5) * 640 + Math.cos(t * 3 + i) * 14;
      light(back, x, y, 2.2 + p.w * 4.5, 2.2 + p.w * 4.5, env * 0.24, p.z > 0.72);
    }
  });
}
