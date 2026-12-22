import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 068 · 阿拉什 · 流星一条（Stella）
// 6.4s 极壮美宽景演出（严格对标 R2 分镜 068）：
// 1. 0.00–0.28 拉满的弓弦与唯一单箭近景特写。
// 2. 0.28–0.74 镜头拉远，群山夜空之下**永远只有一颗箭头**沿璀璨彩色长弧越过群山，顶点唯一爆亮！
// 3. 0.74–1.00 弧尾先消失，破晓金线浮起，右上角安静留一颗针尖大小的孤星。
const defaults = { id: 'arash_stella', mainColor: '#FFB53C', subColor: '#FFF6D4', durationMs: 6400 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 二次贝塞尔长弧（群山之上唯一流星轨迹）
function arcPos(u) {
  const x0 = -560, y0 = 225, cx = 20, cy = -310, x1 = 480, y1 = -165;
  const k = 1 - u;
  return {
    x: k * k * x0 + 2 * k * u * cx + u * u * x1,
    y: k * k * y0 + 2 * k * u * cy + u * u * y1
  };
}

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawStella);
}

function drawStella(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const skyGrad = add(defs, 'linearGradient', { id: `${prefix}-ste-sky-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#070F24', 0.14], [0.58, '#1B2D52', 0.36], [0.84, '#A86644', 0.56], [1, '#2B2230', 0.78]]) {
    add(skyGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const arcGrad = add(defs, 'linearGradient', { id: `${prefix}-ste-arc-g`, x1: '0', y1: '1', x2: '1', y2: '0' });
  for (const [o, c] of [[0, '#FF6836'], [0.42, main], [0.75, '#7BE8FF'], [1, '#FFFFFF']]) {
    add(arcGrad, 'stop', { offset: o, 'stop-color': c });
  }
  const root = group(scene);
  const sky = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-ste-sky-g)` });

  // 远山剪影
  const mtns = path(root, 'M-680 340 L-460 155 L-260 225 L-40 128 L210 215 L440 142 L680 250 V380 H-680Z', {
    fill: '#0D1322', opacity: 0.94
  });

  // 第一幕：拉满的弓弦与唯一单箭近景特写
  const bowClose = group(root, 'translate(-120 10) rotate(-32)');
  path(bowClose, 'M-18 -210 Q110 0 -18 210', { stroke: main, 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round' });
  const closeString = path(bowClose, 'M-18 -210 L-110 0 L-18 210', { stroke: sub, 'stroke-width': 2.5 });
  path(bowClose, 'M-110 0 H185', { stroke: '#FFFFFF', 'stroke-width': 4 });
  path(bowClose, 'M180 -9 L215 0 L180 9Z', { fill: '#FFFFFF' });
  halo(bowClose, 85, 42, 0.8);

  // 第二幕：彩色流星长弧（单一箭轨，顶点唯一爆亮）
  const fullArcD = 'M-560 225 Q20 -310 480 -165';
  const arcGlow = path(root, fullArcD, { stroke: `url(#${prefix}-ste-arc-g)`, 'stroke-width': 18, opacity: 0, 'stroke-linecap': 'round' });
  const arcCore = path(root, fullArcD, { stroke: '#FFFFFF', 'stroke-width': 5, opacity: 0, 'stroke-linecap': 'round' });
  const arcLen = 1140;
  arcGlow.setAttribute('stroke-dasharray', `${arcLen} ${arcLen}`);
  arcCore.setAttribute('stroke-dasharray', `${arcLen} ${arcLen}`);

  // 唯一箭头星芒
  const head = group(root);
  const headHalo = halo(head, 95, 95, 0.88);
  const headStar = glint(head, 0, 0, 68, '#FFFFFF');
  // 顶点爆亮闪光（仅一次）
  const zenithFlash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFF7DA', opacity: 0 });
  // 尾声右上角针尖孤星
  const endStar = glint(root, 480, -165, 28, '#FFF6D4');

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const env = pulse(t, 0, 0.12, 0.90, 1);
    sky.setAttribute('opacity', env);
    mtns.setAttribute('opacity', pulse(t, 0.24, 0.36, 0.88, 1));

    // 近景拉弓（0.00–0.30）
    const bOp = pulse(t, 0.02, 0.12, 0.24, 0.32);
    const draw = ramp(0.04, 0.24, t);
    put(bowClose, `translate(${lerp(-140, -100, draw)} 10) rotate(-32) scale(${lerp(0.95, 1.08, draw)})`, bOp);
    closeString.setAttribute('d', `M-18 -210 L${lerp(-20, -118, draw)} 0 L-18 210`);

    // 宽景唯一流星长弧（0.28–0.88）
    const flight = ramp(0.28, 0.72, t);
    const tailFade = ramp(0.68, 0.86, t);
    const dashOffset = lerp(arcLen, 0, flight) - tailFade * arcLen * 0.92;
    const arcOp = pulse(t, 0.28, 0.32, 0.76, 0.88);
    arcGlow.setAttribute('opacity', arcOp * 0.82);
    arcCore.setAttribute('opacity', arcOp);
    arcGlow.setAttribute('stroke-dashoffset', String(dashOffset));
    arcCore.setAttribute('stroke-dashoffset', String(dashOffset));

    if (flight > 0.01 && flight < 0.99 && t < 0.76) {
      const p = arcPos(flight);
      const peak = Math.sin(flight * Math.PI);
      put(head, `translate(${p.x} ${p.y}) scale(${lerp(0.8, 1.55, peak)})`, pulse(t, 0.28, 0.31, 0.70, 0.76));
      headHalo.setAttribute('opacity', 0.9);
      headStar.setAttribute('opacity', 1);
    } else {
      head.setAttribute('opacity', 0);
    }

    // 顶点唯一高亮峰值
    zenithFlash.setAttribute('opacity', (t >= 0.49 && t < 0.525) ? 0.52 : 0);
    // 尾声半秒安静与针尖孤星
    put(endStar, `scale(${lerp(1.3, 0.65, ramp(0.76, 0.96, t))})`, pulse(t, 0.70, 0.78, 0.94, 1.0));

    if (flight > 0.02 && flight < 0.98 && t < 0.84) {
      for (let i = 0; i < Math.floor(pool.length * 0.4); i++) {
        const pt = pool[i];
        const u = Math.max(0, flight - pt.u * 0.32);
        const pos = arcPos(u);
        const jitter = (pt.v - 0.5) * 32 * (1 - pt.u);
        spark(pos.x + jitter, pos.y + (pt.w - 0.5) * 28, -16, 12, 1.0 + pt.z * 2.0, (1 - pt.u) * 0.78, i % 2 === 0);
      }
    }
  });
  return pass;
}
