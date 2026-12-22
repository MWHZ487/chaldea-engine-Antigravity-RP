import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 031 · 弗拉德三世 · 极刑王（Kazikli Bey）
// 5.8s 四幕演出（严格对标 R2 分镜 031 + 新绘 031-earth.png）：
// 1. 0.00–0.22 地层裂缝与外圈短桩露尖：暗红翻起土层 031-earth.png 浮现，地面裂出红纹。
// 2. 0.22–0.58 近桩遮远桩，力从地底向上猛烈刺出！（严格禁止画成落箭！）
// 3. 0.58–0.78 最后一条中央窄缝在主帧合拢，极刑桩林遮天蔽日，猩红血雷闪耀。
// 4. 0.78–1.00 碎土先落，最靠近焦点的中央主桩依然矗立。
const earthTex = new URL('../media/031-earth.png', import.meta.url).href;
const defaults = { id: 'vlad_kazikli_bey', mainColor: '#D91A36', subColor: '#FF9888', durationMs: 5800 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 14 根自地底向上突刺的铁血长桩（先外后内、先远后近，严格近遮远）
const stakeSpecs = [
  { x: -460, y: 245, w: 28, h: 420, tilt: 16,  start: 0.22, layer: 0 },
  { x: 460,  y: 245, w: 28, h: 420, tilt: -16, start: 0.24, layer: 0 },
  { x: -330, y: 255, w: 32, h: 460, tilt: 11,  start: 0.29, layer: 0 },
  { x: 330,  y: 255, w: 32, h: 460, tilt: -11, start: 0.31, layer: 0 },
  { x: -205, y: 265, w: 36, h: 495, tilt: 6,   start: 0.37, layer: 1 },
  { x: 205,  y: 265, w: 36, h: 495, tilt: -6,  start: 0.39, layer: 1 },
  { x: -535, y: 280, w: 46, h: 580, tilt: 22,  start: 0.43, layer: 2 },
  { x: 535,  y: 280, w: 46, h: 580, tilt: -22, start: 0.45, layer: 2 },
  { x: -102, y: 278, w: 40, h: 540, tilt: 3,   start: 0.49, layer: 2 },
  { x: 102,  y: 278, w: 40, h: 540, tilt: -3,  start: 0.51, layer: 2 },
  { x: -12,  y: 295, w: 54, h: 640, tilt: 0,   start: 0.56, layer: 3 } // 中央最终主桩
];

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawVlad);
}

function drawVlad(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-vlad-bg-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#1C060A', 0.12], [0.55, '#4A0C16', 0.42], [1, '#0E0306', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-vlad-bg-g)` });

  // 绯红血月
  const moon = group(root, 'translate(0 -95)');
  halo(moon, 230, 230, 0.48);
  add(moon, 'circle', { r: 118, fill: '#B81C32', opacity: 0.88 });

  // 地面红光裂纹
  const crackGroup = group(root, 'translate(0 215)');
  path(crackGroup, 'M-620 0 H620', { stroke: sub, 'stroke-width': 3.5, opacity: 0.85 });

  // 桩群容器（远层 → 近层）
  const stakeLayer = group(root);
  const stakeNodes = stakeSpecs.map((sp) => {
    const g = group(stakeLayer);
    // 铁血菱形尖桩（力从地底向上）
    path(g, `M${-sp.w * 0.5} 0 L${-sp.w * 0.14} ${-sp.h * 0.72} L0 ${-sp.h} L${sp.w * 0.14} ${-sp.h * 0.72} L${sp.w * 0.5} 0Z`, {
      fill: sp.layer === 3 ? '#2B0810' : '#18060A', stroke: sp.layer >= 2 ? sub : main, 'stroke-width': sp.layer === 3 ? 2.8 : 1.8
    });
    path(g, `M0 ${-sp.h} L${sp.w * 0.14} ${-sp.h * 0.72} L${sp.w * 0.5} 0 L0 0Z`, {
      fill: main, 'fill-opacity': 0.28 + sp.layer * 0.08
    });
    return { g, sp };
  });

  // 前景翻起暗红地层 031-earth.png（正常 alpha 叠加）
  const earthImg = add(root, 'image', {
    href: earthTex, x: -580, y: 78, width: 1160, height: 326,
    preserveAspectRatio: 'xMidYMid meet'
  });
  earthImg.onerror = () => opts.onTextureError?.();

  const mainStar = glint(root, -12, 130, 170, '#FFD4DC');
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FF3655', opacity: 0 });

  const rand = randomSource(opts.seed ?? 31);
  const clods = Array.from({ length: 42 }, () => ({
    x: (rand() - 0.5) * 980, vx: (rand() - 0.5) * 180, vy: -240 - rand() * 340,
    sz: 5 + rand() * 14, rot: rand() * 6, start: 0.24 + rand() * 0.34
  }));

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    let amp = 0;
    stakeSpecs.forEach((sp) => {
      if (t >= sp.start && t < sp.start + 0.11) amp = Math.max(amp, (5 + sp.layer * 3.5) * (1 - (t - sp.start) / 0.11));
    });
    const sx = amp ? Math.sin(t * 250) * amp : 0;
    const sy = amp ? Math.cos(t * 210) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);
    moon.setAttribute('opacity', env);
    crackGroup.setAttribute('opacity', pulse(t, 0.08, 0.22, 0.78, 0.94));
    earthImg.setAttribute('opacity', pulse(t, 0.06, 0.18, 0.84, 0.98));

    // 自地底高速向上突刺（中央主桩留至最后）
    stakeNodes.forEach(({ g, sp }) => {
      const up = ramp(sp.start, sp.start + 0.085, t) ** 0.65;
      const out = sp.layer === 3 ? (1 - ramp(0.88, 1.0, t)) : (1 - ramp(0.76, 0.88, t));
      const yOff = lerp(sp.h * 0.95, 0, up);
      put(g, `translate(${sp.x} ${sp.y + yOff}) rotate(${sp.tilt})`, (up > 0.01 ? out : 0));
    });

    put(mainStar, `scale(${lerp(0.2, 1.35, pulse(t, 0.56, 0.59, 0.65, 0.78))})`, pulse(t, 0.56, 0.59, 0.65, 0.80));
    flash.setAttribute('opacity', (t >= 0.56 && t < 0.585) ? 0.35 : 0);

    // 碎土上抛下落
    clods.forEach((c) => {
      const q = (t - c.start) / 0.42;
      if (q > 0 && q < 1) {
        const px = c.x + c.vx * q;
        const py = 215 + c.vy * q + 440 * q * q;
        front.save();
        front.translate(px, py);
        front.rotate(c.rot + q * 5);
        front.globalAlpha = (1 - q) * 0.92;
        front.fillStyle = '#2B0D14';
        front.strokeStyle = main;
        front.lineWidth = 1.1;
        front.fillRect(-c.sz * 0.5, -c.sz * 0.35, c.sz, c.sz * 0.7);
        front.restore();
      }
    });
    if (t >= 0.24 && t < 0.94) {
      for (let i = 0; i < Math.floor(pool.length * 0.35); i++) {
        const p = pool[i];
        const y = 260 - ((t * 210 + p.u * 480) % 520);
        const x = (p.v - 0.5) * 1140;
        spark(x, y, 0, 22 + p.w * 24, 1.1 + p.z * 2.1, env * 0.55, i % 3 === 0);
      }
    }
  });
  return pass;
}
