import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 146 · 苍崎橙子 · 原初卢恩 · 魔偶代行（Primordial Rune & Puppet）
// 5.8s 四幕演出：双重燃烧古卢恩星环 → 两具错位苍白人偶剪影前后景交错交换 → 橙红魔眼破空与卢恩灼烧炸裂 → 碎灰余烬消散。
const defaults = { id: 'touko_rune_puppet', mainColor: '#FF5A36', subColor: '#FFE09E', durationMs: 5800 };
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 简化古卢恩刻符路径
const runes = [
  'M0 -14 V14 M0 -10 L9 -2 M0 2 L9 10',
  'M-6 14 V-14 L7 -2 L-4 14',
  'M-6 14 V-14 L6 14 V-14',
  'M0 -14 V14 M-8 -6 L0 -14 L8 -6',
  'M-7 -12 L7 12 M7 -12 L-7 12',
  'M-6 14 V-14 L7 -7 L-6 0 L8 14'
];

function makePuppet(fx, parent, fill, stroke) {
  const g = fx.group(parent);
  // 高挑优雅的人偶/代行体剪影（头颅、大衣肩线、细长颈部、裂解关节线）
  fx.path(g, 'M0 -152 C14 -152 24 -138 24 -122 C24 -105 13 -94 0 -94 C-13 -94 -24 -105 -24 -122 C-24 -138 -14 -152 0 -152Z', {
    fill, stroke, 'stroke-width': 2
  });
  fx.path(g, 'M-10 -94 L-38 -80 L-58 -16 L-44 65 L-56 155 L48 155 L38 62 L58 -18 L36 -80 L10 -94Z', {
    fill, stroke, 'stroke-width': 2
  });
  // 人偶细缝关节线
  fx.path(g, 'M-36 -78 L36 -78 M-20 -40 L20 -40 M0 -94 L0 140 M-48 -14 L-18 -14 M18 -14 L48 -14', {
    stroke, 'stroke-width': 1.2, opacity: 0.55
  });
  // 眼镜反光 / 猩红双瞳
  const eyeL = fx.add(g, 'ellipse', { cx: -8, cy: -124, rx: 4.5, ry: 2.2, fill: '#FF2A3B', opacity: 0 });
  const eyeR = fx.add(g, 'ellipse', { cx: 8, cy: -124, rx: 4.5, ry: 2.2, fill: '#FF2A3B', opacity: 0 });
  return { g, eyeL, eyeR };
}

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawTouko);
}

function drawTouko(fx) {
  const { scene, svg, add, group, path, ring, halo, glint, main, sub } = fx;
  const defs = svg.querySelector('defs');
  const prefix = defs.firstElementChild.id;
  const bgGrad = add(defs, 'radialGradient', { id: `${prefix}-touko-bg-g`, r: '72%' });
  for (const [o, c, a] of [[0, '#361314', 0.12], [0.6, '#14080D', 0.42], [1, '#060307', 0.78]]) {
    add(bgGrad, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a });
  }

  const root = group(scene);
  const bg = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: `url(#${prefix}-touko-bg-g)` });

  // 双重燃烧古卢恩星环
  const ringBack = group(root);
  ring(ringBack, 278, main, 2.2, '60 12');
  ring(ringBack, 240, sub, 1.2, '4 12');
  ring(ringBack, 198, main, 1.6);
  for (let i = 0; i < 12; i++) {
    const rg = group(ringBack, `rotate(${i * 30}) translate(0 -259)`);
    path(rg, runes[i % runes.length], { stroke: sub, 'stroke-width': 2, 'stroke-linecap': 'round' });
  }

  // 前后景错位交换的双人偶剪影（核心意象）
  const puppetA = makePuppet(fx, root, '#120C14', sub);
  const puppetB = makePuppet(fx, root, '#E8ECF2', main);

  // 交错魔偶提线与猩红卢恩裂斩
  const strings = group(root);
  const stringLines = Array.from({ length: 8 }, (_, i) => {
    const x0 = (i - 3.5) * 90;
    return path(strings, `M${x0} -360 Q${x0 * 0.4} -120 ${(i - 3.5) * 28} 10`, {
      stroke: sub, 'stroke-width': 1.1, opacity: 0.45
    });
  });

  // 炎之卢恩三角封印阵与爆燃光柱
  const runeSeal = group(root);
  path(runeSeal, 'M0 -185 L160 95 L-160 95Z', { stroke: main, 'stroke-width': 3.5, opacity: 0.9 });
  path(runeSeal, 'M0 155 L160 -125 L-160 -125Z', { stroke: sub, 'stroke-width': 2, opacity: 0.75 });
  const sealHalo = halo(runeSeal, 220, 220, 0.7);
  const burstFlash = glint(root, 0, -25, 190, '#FFFFFF');
  const flashRect = add(root, 'rect', { x: -700, y: -420, width: 1400, height: 840, fill: '#FFD8B0', opacity: 0 });

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const shakeAmp = (t >= 0.56 && t < 0.76) ? 10 * (1 - (t - 0.56) / 0.2) ** 1.5 : 0;
    const sx = shakeAmp ? Math.sin(t * 230) * shakeAmp : 0;
    const sy = shakeAmp ? Math.cos(t * 190) * shakeAmp : 0;
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.84, 1);
    bg.setAttribute('opacity', env);
    put(ringBack, `rotate(${t * 52}) scale(${lerp(0.65, 1.08, ramp(0, 0.35, t))})`, env * 0.92);

    // 0.22–0.56 双人偶前后景错位交换（模拟「哪个才是本尊」）
    const swap = Math.sin(Math.PI * ramp(0.24, 0.54, t));
    const ax = lerp(-120, 120, ramp(0.22, 0.56, t));
    const bx = lerp(120, -120, ramp(0.22, 0.56, t));
    const pOp = pulse(t, 0.08, 0.22, 0.72, 0.88);
    put(puppetA.g, `translate(${ax} ${14 - swap * 18}) scale(${lerp(0.92, 1.08, swap)})`, pOp * 0.95);
    put(puppetB.g, `translate(${bx} ${14 + swap * 18}) scale(${lerp(1.06, 0.88, swap)})`, pOp * 0.72);
    const eyeOp = pulse(t, 0.34, 0.44, 0.58, 0.74);
    puppetA.eyeL.setAttribute('opacity', eyeOp);
    puppetA.eyeR.setAttribute('opacity', eyeOp);
    puppetB.eyeL.setAttribute('opacity', eyeOp * 0.55);
    puppetB.eyeR.setAttribute('opacity', eyeOp * 0.55);

    strings.setAttribute('opacity', pulse(t, 0.1, 0.25, 0.56, 0.64));
    stringLines.forEach((l, i) => l.setAttribute('stroke-dashoffset', String(t * 80 * (i % 2 ? 1 : -1))));

    const sealOp = pulse(t, 0.46, 0.56, 0.68, 0.86);
    put(runeSeal, `rotate(${-t * 68}) scale(${lerp(0.4, 1.45, ramp(0.50, 0.74, t))})`, sealOp);
    sealHalo.setAttribute('opacity', sealOp * 0.8);

    const hit = pulse(t, 0.56, 0.585, 0.62, 0.76);
    put(burstFlash, `scale(${lerp(0.2, 1.6, hit)}) rotate(18)`, hit);
    flashRect.setAttribute('opacity', (t >= 0.56 && t < 0.585) ? 0.55 : 0);

    // 火焰火星与卢恩灼烬
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (t >= 0.55 && t < 0.94) {
        const q = (t - 0.55) / 0.39;
        const r = (40 + p.u * 480) * q ** 0.75;
        const x = p.c * r;
        const y = p.s * r * 0.75 - q * 80;
        spark(x, y, -p.c * 32 * (1 - q), -p.s * 24 * (1 - q) + 12, 1.4 + p.w * 2.8, (1 - q) * 0.88, i % 3 === 0);
      } else {
        const y = 260 - ((t * 160 + p.u * 560) % 560);
        const x = (p.v - 0.5) * 860 + Math.sin(t * 5 + p.a) * 24;
        light(back, x, y, 5 + p.w * 9, 8 + p.w * 14, env * 0.35, i % 2 === 0);
      }
    }
  });
  return pass;
}
