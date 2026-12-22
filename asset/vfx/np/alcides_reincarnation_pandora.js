import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 阿尔喀德斯 · 吹天风之篡夺者（Reincarnation Pandora）
// 6.2s 五幕编排：
// 1. 0.00–0.20 漆黑泥沼旋涡在右侧凝成一团黄金虚幻宝具辉光
// 2. 0.20–0.44 赤黑锁链与黑泥巨爪自左侧窜出缠死并强行撕扯剥离黄金辉光
// 3. 0.44–0.54 黄金辉光被黑泥彻底吞没染黑，化作一枚赤黑弑神箭芯顿拍凝滞
// 4. 0.54–0.80 锁步震屏，漆黑赤金漩涡巨束反向轰穿全屏撕裂夜空
// 5. 0.80–1.00 黑泥灰烬缓缓沉降，留下一道猩红焦痕
const defaults = { id: 'alcides_reincarnation_pandora', mainColor: '#C81E3A', subColor: '#FFD166', durationMs: 6200 };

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
  return playTemplate(container, opts, defaults, drawPandora);
}

function shake(t) {
  let amp = 0;
  if (t >= 0.34 && t < 0.52) amp = 3.2 * ramp(0.34, 0.52, t);
  if (t >= 0.54 && t < 0.78) amp = 14.0 * (1 - (t - 0.54) / 0.24) ** 1.3;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 272) * 0.6 + Math.sin(t * 421 + 1.0) * 0.4) * amp,
    sy: (Math.cos(t * 231 + 0.5) * 0.56 + Math.sin(t * 368 + 1.8) * 0.44) * amp
  };
}

function drawPandora(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub, opts } = fx;
  const defs = svg.querySelector('defs');
  const prefix = `${defaults.id}-${defs.firstElementChild?.id || Math.random().toString(36).slice(2, 7)}`;

  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-bg`, cx: '50%', cy: '50%', r: '85%' });
  add(bgGrad, 'stop', { offset: '0%', 'stop-color': '#2B0812', 'stop-opacity': 0.78 });
  add(bgGrad, 'stop', { offset: '60%', 'stop-color': '#100308', 'stop-opacity': 0.90 });
  add(bgGrad, 'stop', { offset: '100%', 'stop-color': '#040103', 'stop-opacity': 0.96 });

  const root = group(scene);
  const bg = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: `url(#${prefix}-bg)`, opacity: 0 });

  // 右侧被锁定的敌方黄金宝具虚影
  const targetGroup = group(root, 'translate(290 0)');
  const targetHalo = halo(targetGroup, 128, 128, 0.7);
  ring(targetGroup, 96, sub, 2.8, '22 10');
  ring(targetGroup, 68, '#FFF4C8', 1.6);
  path(targetGroup, 'M0 -84 L16 -16 L84 0 L16 16 L0 84 L-16 16 L-84 0 L-16 -16 Z', {
    fill: sub, opacity: 0.75, stroke: '#FFFFFF', 'stroke-width': 1.2
  });

  // 左侧黑泥旋风与 6 条篡夺锁链
  const vortex = group(root, 'translate(-300 0)');
  for (let i = 0; i < 4; i++) {
    ring(vortex, 72 + i * 36, i % 2 === 0 ? main : '#2E0A16', 5.5 - i * 0.8, `${44 + i * 18} 18`);
  }
  const coreDark = add(vortex, 'circle', { r: 54, fill: '#0A0206', stroke: main, 'stroke-width': 3 });

  const chains = Array.from({ length: 6 }, (_, i) => {
    const outer = path(root, '', { fill: 'none', stroke: '#120308', 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0 });
    const inner = path(root, '', { fill: 'none', stroke: i % 2 === 0 ? main : sub, 'stroke-width': 3.4, 'stroke-dasharray': '14 8', opacity: 0 });
    return { outer, inner, i };
  });

  const stolenStar = glint(root, 0, 0, 160, '#FFFFFF');
  stolenStar.setAttribute('opacity', 0);
  const flash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFD0D6', opacity: 0 });

  const rand = randomSource((opts.seed ?? 202) + 888);
  const mudDrops = Array.from({ length: 36 }, () => ({
    angle: rand() * tau,
    dist: 60 + rand() * 320,
    sz: 3 + rand() * 8,
    spd: 0.6 + rand() * 1.4
  }));

  return luminousPass(fx, ({ back, front, light, spark }) => (t) => {
    const { sx, sy } = shake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.10, 0.86, 1.0);
    bg.setAttribute('opacity', env);

    // 敌方黄金辉光显现 -> 被拽往左侧 -> 被黑泥吞噬
    const pull = easeOutCubic(clamp((t - 0.30) / 0.20));
    const tx = lerp(290, -280, pull);
    const tFade = ramp(0.03, 0.16, t) * (1 - ramp(0.46, 0.56, t));
    put(targetGroup, `translate(${tx.toFixed(1)} 0) rotate(${t * 60}) scale(${lerp(1.0, 0.55, pull)})`, tFade);
    targetHalo.setAttribute('opacity', (1 - pull * 0.6) * tFade);

    // 左侧黑泥旋风蓄压
    const vOp = pulse(t, 0.04, 0.18, 0.78, 0.94);
    put(vortex, `translate(-300 0) rotate(${-t * (95 + ramp(0.3, 0.54, t) * 260)}) scale(${lerp(0.6, 1.25, ramp(0.3, 0.54, t))})`, vOp);
    coreDark.setAttribute('r', (46 + 18 * Math.sin(t * 28) * ramp(0.3, 0.54, t)).toFixed(1));

    // 六条黑泥锁链探出 -> 扣死黄金目标 -> 拽回
    const shoot = easeOutCubic(clamp((t - 0.16) / 0.16));
    const cOp = pulse(t, 0.15, 0.24, 0.48, 0.60);
    chains.forEach(({ outer, inner, i }) => {
      const ang = (i / 6 - 0.5) * 1.15;
      const ex = lerp(-300, tx, shoot);
      const ey = lerp(0, Math.sin(ang) * 90 * (1 - pull), shoot);
      const cx = lerp(-300, ex, 0.5);
      const cy = Math.sin(ang) * 155 * (1 - pull * 0.4) + Math.sin(t * 16 + i) * 18;
      const d = `M-300 0 Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      outer.setAttribute('d', d);
      inner.setAttribute('d', d);
      outer.setAttribute('opacity', cOp * 0.9);
      inner.setAttribute('opacity', cOp);
    });

    // 第四幕：被篡夺扭曲的赤黑黄金弑神巨炮反向贯射
    const firePow = pulse(t, 0.54, 0.58, 0.74, 0.88);
    if (firePow > 0.01) {
      const len = 980 * easeOutCubic(clamp((t - 0.54) / 0.06));
      const bw = 72 * firePow;
      front.save();
      front.translate(-290, 0);
      // 暗红黑泥羽化外焰
      const gr = front.createLinearGradient(0, -bw * 2.1, 0, bw * 2.1);
      gr.addColorStop(0, 'rgba(200,30,58,0)');
      gr.addColorStop(0.24, 'rgba(200,30,58,0.62)');
      gr.addColorStop(0.45, '#120208');
      gr.addColorStop(0.5, sub);
      gr.addColorStop(0.55, '#120208');
      gr.addColorStop(0.76, 'rgba(200,30,58,0.62)');
      gr.addColorStop(1, 'rgba(200,30,58,0)');
      front.globalAlpha = firePow * 0.95;
      front.fillStyle = gr;
      front.fillRect(0, -bw * 2.1, len, bw * 4.2);

      // 8 条螺旋黑红金闪电丝
      for (let b = 0; b < 8; b++) {
        front.beginPath();
        for (let s = 0; s <= 14; s++) {
          const f = s / 14;
          const y = (b - 3.5) * bw * 0.28 + Math.sin(f * 12 - t * 48 + b) * 18 * firePow;
          if (s === 0) front.moveTo(f * len, y); else front.lineTo(f * len, y);
        }
        front.strokeStyle = b % 3 === 0 ? sub : main;
        front.lineWidth = (b % 3 === 0 ? 4.2 : 6.0) * firePow;
        front.stroke();
      }
      front.restore();

      for (let k = 0; k < 28; k++) {
        const y = ((k * 71) % 360) - 180;
        const x = lerp(-240, 640, ((k * 0.13 + t * 2.6) % 1));
        spark(x, y, -(48 + (k % 5) * 16), 0, 1.8 + (k % 3), firePow * 0.85, k % 2 === 0);
      }
    }

    put(stolenStar, `translate(-280 0) scale(${lerp(0.2, 1.65, pulse(t, 0.48, 0.54, 0.58, 0.72))}) rotate(${t * 36})`, pulse(t, 0.48, 0.54, 0.62, 0.76));
    flash.setAttribute('opacity', (t >= 0.54 && t < 0.568) ? 0.34 : 0);

    // 环绕黑泥碎滴
    mudDrops.forEach((md, i) => {
      const ang = md.angle + t * md.spd;
      const r = md.dist * (0.65 + 0.35 * ramp(0.54, 0.82, t));
      const x = -120 + Math.cos(ang) * r;
      const y = Math.sin(ang) * r * 0.56;
      light(back, x, y, md.sz * 2.2, md.sz * 2.2, env * 0.42, i % 3 === 0);
    });
  });
}
