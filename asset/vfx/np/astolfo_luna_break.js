import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 033 · 阿斯托尔福 · 寄予恐惧的魔笛（La Black Luna）
// 4.8s 音压号角精雕演出：数层音压推开细尘
// 1. 0.00–0.22 静尘夜幕：金粉细尘在暗靛暮色中无声悬浮，左侧浮现弯月音纹封印。
// 2. 0.22–0.42 魔笛入场：精雕多层 SVG 黑月弯号（象牙金螺旋管身、黑曜喇叭口、粉绸飘带）浮现左侧，细尘略微向笛口倒吸聚集。
// 3. 0.42–0.49 声压蓄满：喇叭口凝结薄如蝉翼的震颤音膜环，高频微颤与金芒蓄势。
// 4. 0.49–0.80 数层音压推开细尘：6 道带谐波涟漪的弧形音压波峰接力炸开横扫全屏，确定性 640+ 细尘随每层波峰真实受推扩散与卷涡，锁步脉冲震屏！
// 5. 0.80–1.00 余音散尘：最外层残余音弧化作金粉淡出，被推开的细尘缓慢沉降。

const defaults = {
  id: 'astolfo_luna_break',
  mainColor: '#FFD166',
  subColor: '#FF9FD0',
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
  return playTemplate(container, opts, defaults, drawLuna);
}

function makeShake(t) {
  // 随前三道强音压脉冲产生锁步震动
  let amp = 0;
  for (const [start, peak] of [[0.49, 13], [0.555, 8.5], [0.62, 5.2]]) {
    if (t >= start && t < start + 0.085) {
      amp = Math.max(amp, peak * (1 - (t - start) / 0.085) ** 1.5);
    }
  }
  if (t >= 0.42 && t < 0.49) amp = Math.max(amp, 1.8 * ramp(0.42, 0.49, t));
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 310) * 0.65 + Math.cos(t * 485) * 0.35) * amp,
    sy: (Math.cos(t * 265 + 0.7) * 0.55 + Math.sin(t * 405) * 0.45) * amp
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
    sky: mkGrad('sky', 'radialGradient', { cx: '22%', cy: '50%', r: '92%' }, [
      [0, '#362338', 0.90],
      [0.45, '#191426', 0.90],
      [1, '#07060D', 0.95]
    ]),
    brass: mkGrad('brass', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
      [0, '#FFF3CC'],
      [0.36, main],
      [0.75, '#9E6222'],
      [1, '#3D220D']
    ]),
    bellDark: mkGrad('bell', 'radialGradient', { cx: '58%', cy: '50%', r: '58%' }, [
      [0, '#0B0612'],
      [0.62, '#2B1633'],
      [1, main]
    ]),
    ribbon: mkGrad('rib', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, sub, 0.95],
      [0.6, '#FFFFFF', 0.88],
      [1, sub, 0.15]
    ])
  };
}

// 精雕魔笛 La Black Luna（局部坐标：原点位于喇叭口中心，开口朝 +X）
function buildHorn(fx, parent, paints, main, sub) {
  const { group, add, path, halo } = fx;
  const g = group(parent);

  const glow = group(g);
  halo(glow, 115, 115, 0.55);

  // 飘带挂饰
  const ribbon = path(g, 'M-158 58 Q-204 86 -248 64 T-312 88 L-304 104 Q-254 84 -204 106 Q-168 92 -144 66 Z', {
    fill: paints.ribbon, opacity: 0.85
  });

  // 弯月号角主体管身（粗→细→吹口）
  path(g,
    'M-212 -18 C-230 34 -188 92 -124 88 C-62 84 -26 44 -4 88 L-4 -88 C-34 -32 -78 24 -128 28 C-168 30 -184 2 -176 -26 Z',
    { fill: paints.brass, stroke: '#FFF6D8', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }
  );
  // 雕花金箍环
  path(g, 'M-182 -14 L-168 2 M-148 30 L-138 78 M-86 24 L-76 68', {
    stroke: '#FFF4C8', 'stroke-width': 4.2, 'stroke-linecap': 'round', opacity: 0.82
  });
  // 粉金星纹装饰
  add(g, 'circle', { cx: -112, cy: 52, r: 6.5, fill: sub, stroke: '#FFFFFF', 'stroke-width': 1 });

  // 深黑曜石喇叭口内膛
  add(g, 'ellipse', { cx: -2, cy: 0, rx: 28, ry: 90, fill: paints.bellDark, stroke: '#FFF3C4', 'stroke-width': 3.2 });
  add(g, 'ellipse', { cx: 2, cy: 0, rx: 14, ry: 68, fill: '#100818', stroke: sub, 'stroke-width': 1.2, opacity: 0.85 });

  // 蓄压震颤音膜环
  const meniscus = add(g, 'ellipse', { cx: 8, cy: 0, rx: 16, ry: 74, stroke: '#FFFFFF', 'stroke-width': 2.5, opacity: 0 });

  return { g, glow, ribbon, meniscus };
}

function drawLuna(fx) {
  const { scene, svg, add, group, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 喇叭口发射坐标
  const bellX = -325;
  const bellY = 0;

  // 左侧弯月音纹阵
  const sigil = group(root);
  put(sigil, `translate(${bellX} ${bellY})`);
  add(sigil, 'circle', { r: 122, stroke: main, 'stroke-width': 1.2, 'stroke-dasharray': '10 8', opacity: 0.65 });
  add(sigil, 'circle', { r: 158, stroke: sub, 'stroke-width': 0.9, 'stroke-dasharray': '22 14', opacity: 0.45 });

  const horn = buildHorn(fx, root, paints, main, sub);
  const mouthGlint = glint(root, bellX + 10, bellY, 130, '#FFFFFF');
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF7DF', opacity: 0 });

  // 确定性构建 620 粒细尘池（将被 6 层音压物理推开！）
  const rand = randomSource((opts.seed ?? 33) + 512);
  const dust = Array.from({ length: 620 }, () => ({
    x0: -260 + rand() * 900,
    y0: (rand() - 0.5) * 650,
    size: 0.9 + rand() * 2.4,
    mass: 0.55 + rand() * 0.95,
    phase: rand() * tau,
    warm: rand() > 0.42
  }));

  // 6 层接力音压波峰
  const waves = [
    { start: 0.49, dur: 0.34, speed: 1120, thick: 12, color: '#FFFFFF' },
    { start: 0.528, dur: 0.34, speed: 1060, thick: 9.5, color: main },
    { start: 0.566, dur: 0.34, speed: 1010, thick: 8.5, color: sub },
    { start: 0.604, dur: 0.33, speed: 960, thick: 7.0, color: main },
    { start: 0.642, dur: 0.32, speed: 910, thick: 5.5, color: '#FFFFFF' },
    { start: 0.680, dur: 0.30, speed: 860, thick: 4.5, color: sub }
  ];

  return luminousPass(fx, ({ back, front }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.87, 1);
    bg.setAttribute('opacity', env);

    const sigOp = pulse(t, 0.04, 0.20, 0.72, 0.88);
    put(sigil, `translate(${bellX} ${bellY}) rotate(${t * 22})`, sigOp * 0.8);

    // 魔笛入场、蓄压微退与吹响后坐
    const enter = easeOutCubic(clamp((t - 0.10) / 0.24));
    const recoil = -38 * pulse(t, 0.49, 0.525, 0.68, 0.82);
    const curBellX = lerp(-490, bellX, enter) + recoil;
    const hScale = lerp(0.84, 1.02, enter) * (1 + 0.045 * pulse(t, 0.42, 0.49, 0.49, 0.54));
    put(horn.g, `translate(${curBellX} ${bellY}) scale(${hScale})`, pulse(t, 0.08, 0.22, 0.78, 0.92));

    // 飘带随声浪剧烈翻飞
    const flutter = t >= 0.49 ? Math.sin(t * 72) * 8 : Math.sin(t * 14) * 3;
    put(horn.ribbon, `translate(0 ${flutter})`);

    const chg = ramp(0.28, 0.49, t) * (1 - ramp(0.72, 0.86, t));
    horn.glow.setAttribute('opacity', 0.25 + chg * 0.75);
    const mOp = pulse(t, 0.38, 0.46, 0.49, 0.52);
    horn.meniscus.setAttribute('opacity', mOp);
    put(horn.meniscus, `translate(${8 + Math.sin(t * 140) * 3} 0) scale(${1 + 0.15 * Math.sin(t * 90)})`);

    const mgOp = pulse(t, 0.47, 0.505, 0.60, 0.74);
    put(mouthGlint, `translate(${curBellX + 10} ${bellY}) scale(${lerp(0.25, 1.5, mgOp)}) rotate(${t * 32})`, mgOp);
    flash.setAttribute('opacity', t >= 0.49 && t < 0.515 ? 0.38 * (1 - (t - 0.49) / 0.025) : 0);

    // Canvas 2D：绘制 6 层谐波弧形音压波峰
    for (let wi = 0; wi < waves.length; wi++) {
      const w = waves[wi];
      const q = (t - w.start) / w.dur;
      if (q <= 0 || q >= 1) continue;
      const r = 34 + easeOutCubic(q) * w.speed;
      const alpha = (1 - q) ** 1.15 * 0.92;
      const lw = Math.max(1.2, w.thick * (1 - q * 0.65));

      // 主弧面 + 谐波微涟漪
      front.save();
      front.translate(curBellX, bellY);
      front.strokeStyle = w.color;
      front.lineWidth = lw;
      front.globalAlpha = alpha;
      front.beginPath();
      const segs = 36;
      const maxAng = 0.86 + q * 0.28;
      for (let s = 0; s <= segs; s++) {
        const a = lerp(-maxAng, maxAng, s / segs);
        const ripple = Math.sin(a * 14 + t * 55 + wi * 1.4) * (4.5 * (1 - q) + 1.2);
        const rr = r + ripple;
        const px = Math.cos(a) * rr * 1.08;
        const py = Math.sin(a) * rr * 0.88;
        if (s === 0) front.moveTo(px, py);
        else front.lineTo(px, py);
      }
      front.stroke();

      // 宽羽半透明声压带
      front.strokeStyle = wi % 2 === 0 ? main : sub;
      front.lineWidth = lw * 3.8;
      front.globalAlpha = alpha * 0.22;
      front.stroke();
      front.restore();
    }

    // 物理响应：620 粒细尘随各层音压依次受推排开（无源时略微向笛口倒吸！）
    const suck = pulse(t, 0.26, 0.48, 0.49, 0.51);
    let dustCount = 0;
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      let x = d.x0 + Math.sin(t * 2.8 + d.phase) * 10;
      let y = d.y0 + Math.cos(t * 2.4 + d.phase) * 8;
      const dx0 = x - bellX;
      const dy0 = y - bellY;
      const dist0 = Math.hypot(dx0, dy0) || 1;
      const dirX = dx0 / dist0;
      const dirY = dy0 / dist0;

      // 吸气蓄压
      if (suck > 0.01) {
        const pull = suck * 34 * (1 - clamp(dist0 / 900));
        x -= dirX * pull;
        y -= dirY * pull;
      }

      // 累计每一道越过此粒子的音压波推力
      let crestEnergy = 0;
      for (const w of waves) {
        const q = (t - w.start) / w.dur;
        if (q <= 0) continue;
        const r = 34 + easeOutCubic(Math.min(1, q)) * w.speed;
        const over = r - dist0;
        if (over > 0) {
          const push = Math.min(260, over * 0.28) * d.mass * (1 - clamp(dist0 / 1200) * 0.35);
          x += dirX * push;
          y += dirY * push * 0.72 + Math.sin(d.phase + over * 0.03) * 14 * clamp(over / 180);
          if (over < 55) crestEnergy = Math.max(crestEnergy, 1 - over / 55);
        }
      }

      // 余韵缓慢沉降
      if (t > 0.78) {
        const settle = (t - 0.78) / 0.22;
        y += settle * settle * 48 * d.mass;
      }

      if (x < -660 || x > 680 || y < -380 || y > 380) continue;
      dustCount++;

      const alpha = env * (0.28 + crestEnergy * 0.72);
      const rad = d.size * (1 + crestEnergy * 0.85);
      front.fillStyle = crestEnergy > 0.55 ? '#FFFFFF' : (d.warm ? main : sub);
      front.globalAlpha = Math.min(1, alpha);
      front.beginPath();
      front.arc(x, y, rad, 0, tau);
      front.fill();

      // 被波峰拍中的细尘拖出极短流光尾痕
      if (crestEnergy > 0.25) {
        front.strokeStyle = d.warm ? main : sub;
        front.lineWidth = Math.max(0.7, rad * 0.45);
        front.globalAlpha = crestEnergy * 0.7;
        front.beginPath();
        front.moveTo(x, y);
        front.lineTo(x - dirX * (16 + crestEnergy * 24), y - dirY * (16 + crestEnergy * 24));
        front.stroke();
      }
    }
    return dustCount;
  });
}
