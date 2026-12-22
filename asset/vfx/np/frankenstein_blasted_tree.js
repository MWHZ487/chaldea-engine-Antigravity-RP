import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 036 · 弗兰肯斯坦 · 磔刑之雷树（Blasted Tree）
// 5.6s 四幕演出（严格对标 R2 分镜 036）：
// 1. 0.00–0.28 两极细电弧向地面同一点蓄压。
// 2. 0.28–0.64 能量集中树根，白青主干自下而上轰然劈出，一级分叉后逐级长出细枝雷冠！
// 3. 0.64–0.74 单次高亮峰值爆裂与地面雷纹环。
// 4. 0.74–1.00 主干先断，散开的细梢电枝残留一瞬。
const defaults = { id: 'frankenstein_blasted_tree', mainColor: '#3ED8FF', subColor: '#FFFFFF', durationMs: 5600 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawBlastedTree);
}

function drawBlastedTree(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'linearGradient', { id: `${prefix}-frk-bg-g`, x1: '0', y1: '0', x2: '0', y2: '1' });
  for (const [o, c, a] of [[0, '#07142A', 0.12], [0.65, '#112D52', 0.42], [1, '#050E1E', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }
  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-frk-bg-g)` });

  // 两极蓄压电弧
  const poleArcL = path(root, 'M-260 -210 L-160 -90 L-210 20 L-75 110 L0 195', { stroke: main, 'stroke-width': 3.5, opacity: 0 });
  const poleArcR = path(root, 'M260 -210 L170 -85 L220 25 L80 115 L0 195', { stroke: main, 'stroke-width': 3.5, opacity: 0 });

  // 递归生成分形雷树（由下向上）
  const rand = randomSource(opts.seed ?? 36);
  const branchGroups = [[], [], []];
  function buildBranch(x, y, ang, len, depth) {
    const x2 = x + Math.sin(ang) * len;
    const y2 = y - Math.cos(ang) * len;
    const mx = (x + x2) * 0.5 + (rand() - 0.5) * len * 0.25;
    const my = (y + y2) * 0.5 + (rand() - 0.5) * len * 0.12;
    const d = `M${x.toFixed(1)} ${y.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
    const width = depth === 0 ? 18 : depth === 1 ? 7.5 : 2.8;
    const gEl = path(root, d, { stroke: main, 'stroke-width': width * 1.9, opacity: 0, 'stroke-linecap': 'round' });
    const cEl = path(root, d, { stroke: sub, 'stroke-width': width * 0.72, opacity: 0, 'stroke-linecap': 'round' });
    branchGroups[depth].push({ gEl, cEl });
    if (depth < 2) {
      const forks = depth === 0 ? 4 : 3;
      for (let i = 0; i < forks; i++) {
        const na = ang + (i - (forks - 1) / 2) * (depth === 0 ? 0.56 : 0.48) + (rand() - 0.5) * 0.22;
        buildBranch(x2, y2, na, len * (0.62 + rand() * 0.18), depth + 1);
      }
    }
  }
  buildBranch(0, 195, 0, 165, 0);

  const rootGlow = halo(root, 180, 72, 0);
  rootGlow.setAttribute('cy', '195');
  const rootStar = glint(root, 0, 195, 160, '#FFFFFF');
  const groundWave = add(root, 'ellipse', { cx: 0, cy: 195, rx: 14, ry: 5, stroke: main, 'stroke-width': 3.5, opacity: 0 });
  const flash = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#E8FCFF', opacity: 0 });

  const pass = luminousPass(fx, ({ front, pool, spark }) => (t) => {
    const amp = (t >= 0.42 && t < 0.70) ? 14 * (1 - (t - 0.42) / 0.28) ** 1.5 : 0;
    const sx = amp ? Math.sin(t * 275) * amp : 0;
    const sy = amp ? Math.cos(t * 230) * amp : 0;
    put(root, `translate(${sx} ${sy})`);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.12, 0.88, 1);
    bg.setAttribute('opacity', env);

    const arcOp = pulse(t, 0.06, 0.22, 0.40, 0.50);
    poleArcL.setAttribute('opacity', arcOp * 0.9);
    poleArcR.setAttribute('opacity', arcOp * 0.9);

    // 主干先亮且先断；细梢晚亮且晚隐！
    const d0 = pulse(t, 0.38, 0.42, 0.68, 0.76);
    const d1 = pulse(t, 0.44, 0.48, 0.74, 0.84);
    const d2 = pulse(t, 0.49, 0.54, 0.82, 0.95);
    [d0, d1, d2].forEach((op, depth) => {
      const flicker = 0.78 + 0.22 * Math.sin(t * 95 + depth * 2);
      branchGroups[depth].forEach((b) => {
        b.gEl.setAttribute('opacity', op * flicker * 0.8);
        b.cEl.setAttribute('opacity', op * flicker);
      });
    });

    rootGlow.setAttribute('opacity', pulse(t, 0.18, 0.44, 0.66, 0.84) * 0.92);
    put(rootStar, `scale(${lerp(0.25, 1.5, pulse(t, 0.38, 0.45, 0.64, 0.76))})`, pulse(t, 0.38, 0.45, 0.64, 0.78));
    flash.setAttribute('opacity', (t >= 0.44 && t < 0.462) ? 0.36 : 0);

    const wQ = (t - 0.38) / 0.36;
    if (wQ > 0 && wQ < 1) {
      groundWave.setAttribute('opacity', (1 - wQ) * 0.9);
      groundWave.setAttribute('rx', String(30 + wQ * 420));
      groundWave.setAttribute('ry', String(10 + wQ * 68));
    } else groundWave.setAttribute('opacity', 0);

    if (t >= 0.40 && t < 0.94) {
      const q = (t - 0.40) / 0.54;
      for (let i = 0; i < Math.floor(pool.length * 0.45); i++) {
        const p = pool[i];
        const r = (40 + p.u * 480) * q ** 0.75;
        spark(p.c * r * 1.15, 120 - Math.abs(p.s) * r * 0.95, -p.c * 24, 18, 1.2 + p.w * 2.3, (1 - q) * 0.85, i % 3 === 0);
      }
    }
  });
  return pass;
}
