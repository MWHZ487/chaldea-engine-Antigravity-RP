import { playTemplate } from '../core/player.js';
import { luminousPass, ramp, randomSource } from '../core/light.js';

// 046 · 贞德 · 吾主在此（Luminosité Eternelle）
// 5.6s 圣女战旗守护演出：旗面沿风向展开为防护弧面
// 备注：media/046-jeanne-banner.png 当前未落盘，故以精雕多层 SVG 鸢尾花圣旗与十字枪杆代替，零 404。
// 1. 0.00–0.20 教堂晨辉：深蓝暮空降下斜向圣金光束，中央玫瑰窗微光浮现。
// 2. 0.20–0.42 圣旗立驻：精雕金色十字枪杆稳稳插入左中轴 (-220, 0) 迸发星火，印有鸢尾花徽章的纯白金边旗面随左侧来风拂动展展。
// 3. 0.42–0.50 旗面绷直：狂风掠过，旗缘金线逐一亮起，旗枪尖端绽放耀眼十字圣星。
// 4. 0.50–0.80 沿风展开为防护弧面：旗面沿风向向右平滑延展化作数层重迭的金色拱形圣盾弧面（(-140,-290) 弧绕至 (+210,0) 再收 (-140,+290)），几何光格依次锁合，外侧飞来的暗灰火星撞击弧面迸散白金涟漪！轻度锁步震屏。
// 5. 0.80–1.00 余韵护佑：弧面柔和消散为上浮的圣金光羽与微弱光带。

const defaults = {
  id: 'jeanne_luminosite',
  mainColor: '#FFE07D',
  subColor: '#FFFFFF',
  durationMs: 5600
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
  return playTemplate(container, opts, defaults, drawLuminosite);
}

function makeShake(t) {
  let amp = 0;
  if (t >= 0.22 && t < 0.28) amp = 5.5 * (1 - (t - 0.22) / 0.06);
  else if (t >= 0.50 && t < 0.62) amp = 8.0 * (1 - (t - 0.50) / 0.12) ** 1.4;
  if (amp < 0.05) return { sx: 0, sy: 0 };
  return {
    sx: (Math.sin(t * 260) * 0.58 + Math.cos(t * 410 + 0.7) * 0.42) * amp,
    sy: (Math.cos(t * 224 + 0.5) * 0.6 + Math.sin(t * 360 + 1.5) * 0.4) * amp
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
    sky: mkGrad('sky', 'radialGradient', { cx: '34%', cy: '44%', r: '92%' }, [
      [0, '#3C3320', 0.88],
      [0.44, '#182034', 0.90],
      [1, '#070B14', 0.95]
    ]),
    shaft: mkGrad('shaft', 'linearGradient', { x1: 0, y1: 0, x2: 0.4, y2: 1 }, [
      [0, main, 0.36],
      [0.55, '#FFFFFF', 0.14],
      [1, main, 0]
    ]),
    pole: mkGrad('pole', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, '#8A6728'],
      [0.5, '#FFF2B8'],
      [1, '#4C3612']
    ]),
    banner: mkGrad('ban', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0.15 }, [
      [0, '#FFFFFF', 0.96],
      [0.55, '#FFF6DA', 0.90],
      [1, main, 0.68]
    ]),
    shieldArc: mkGrad('arc', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
      [0, main, 0.04],
      [0.52, main, 0.28],
      [0.86, '#FFFFFF', 0.86],
      [1, main, 0.45]
    ])
  };
}

// 简洁金色鸢尾花（Fleur-de-lis）纹章
function addFleur(path, parent, cx, cy, s, fill) {
  path(parent,
    `M${cx} ${cy - s} C${cx + s * 0.25} ${cy - s * 0.4} ${cx + s * 0.28} ${cy + s * 0.1} ${cx} ${cy + s * 0.45} C${cx - s * 0.28} ${cy + s * 0.1} ${cx - s * 0.25} ${cy - s * 0.4} ${cx} ${cy - s} Z ` +
    `M${cx} ${cy + s * 0.2} C${cx + s * 0.55} ${cy - s * 0.4} ${cx + s * 0.95} ${cy - s * 0.05} ${cx + s * 0.45} ${cy + s * 0.35} Z ` +
    `M${cx} ${cy + s * 0.2} C${cx - s * 0.55} ${cy - s * 0.4} ${cx - s * 0.95} ${cy - s * 0.05} ${cx - s * 0.45} ${cy + s * 0.35} Z`,
    { fill, opacity: 0.9 }
  );
}

function drawLuminosite(fx) {
  const { scene, svg, add, group, path, halo, glint, main, sub, opts } = fx;
  const prefix = `${defaults.id}-` + Math.random().toString(36).slice(2, 7);
  const paints = buildDefs(svg, add, prefix, main, sub);

  const root = group(scene);
  const sky = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: paints.sky, opacity: 0 });

  // 斜向教堂晨辉光束
  const shafts = group(root);
  for (const [x, w] of [[-460, 140], [-190, 210], [110, 160], [380, 120]]) {
    path(shafts, `M${x} -420 L${x + w} -420 L${x + w + 180} 420 L${x + 180} 420 Z`, { fill: paints.shaft, opacity: 0.55 });
  }

  // 圣旗与十字枪杆（位于左中轴 x = -220）
  const poleX = -220;
  const poleGroup = group(root);
  const poleHalo = group(poleGroup);
  put(poleHalo, 'translate(0 -120)');
  halo(poleHalo, 150, 190, 0.48);

  // 枪杆
  add(poleGroup, 'rect', { x: -4.5, y: -275, width: 9, height: 550, rx: 3, fill: paints.pole, stroke: '#FFF7D6', 'stroke-width': 0.9 });
  // 十字枪尖装饰
  path(poleGroup, 'M0 -322 L12 -272 L0 -260 L-12 -272 Z', { fill: '#FFFFFF', stroke: main, 'stroke-width': 1.4 });
  path(poleGroup, 'M-34 -268 L34 -268 M-20 -268 L-30 -256 M20 -268 L30 -256', { stroke: '#FFF2B8', 'stroke-width': 3.5, 'stroke-linecap': 'round' });

  // 动态旗面（随 t 沿风向飘动并无缝延展成右侧巨大防护弧面！）
  const flagPath = path(poleGroup, '', { fill: paints.banner, stroke: main, 'stroke-width': 2.2, 'stroke-linejoin': 'round' });
  const flagTrim = path(poleGroup, '', { stroke: '#FFFFFF', 'stroke-width': 1.6, fill: 'none', opacity: 0.85 });
  const fleurGroup = group(poleGroup);
  addFleur(path, fleurGroup, 74, -148, 20, '#D49A2A');
  addFleur(path, fleurGroup, 142, -138, 17, '#D49A2A');
  addFleur(path, fleurGroup, 108, -76, 17, '#D49A2A');

  // 旗面展开化作的多层金色防护弧面
  const arcGroup = group(root);
  const arcShell = path(arcGroup, '', { fill: paints.shieldArc, stroke: '#FFFFFF', 'stroke-width': 3.2 });
  const arcInner = path(arcGroup, '', { stroke: main, 'stroke-width': 2.0, fill: 'none', 'stroke-dasharray': '18 10' });
  const arcOuter = path(arcGroup, '', { stroke: main, 'stroke-width': 6.5, fill: 'none', opacity: 0.42 });

  // 弧面内侧几何教堂肋骨纹
  const ribLines = Array.from({ length: 5 }, () => path(arcGroup, '', { stroke: '#FFF4C8', 'stroke-width': 1.2, opacity: 0.55 }));

  const spearGlint = glint(root, poleX, -285, 118, '#FFFFFF');
  const plantGlint = glint(root, poleX, 265, 104, main);
  const shieldFlash = add(root, 'rect', { x: -720, y: -420, width: 1440, height: 840, fill: '#FFF9E0', opacity: 0 });

  // 外侧袭来并被弧面弹开的暗灰/余烬火星
  const rand = randomSource((opts.seed ?? 46) + 707);
  const sparksIn = Array.from({ length: 18 }, (_, i) => ({
    hitY: lerp(-210, 210, rand()),
    startAt: 0.53 + (i / 18) * 0.24,
    dur: 0.14
  }));

  return luminousPass(fx, ({ back, front, pool, light, spark }) => (t) => {
    const { sx, sy } = makeShake(t);
    put(root, `translate(${sx} ${sy})`);
    back.translate(sx, sy);
    front.translate(sx, sy);

    const env = pulse(t, 0, 0.14, 0.87, 1);
    sky.setAttribute('opacity', env);
    shafts.setAttribute('opacity', env * (0.6 + 0.4 * pulse(t, 0.46, 0.62, 0.78, 0.94)));

    // 圣旗垂直插地入场
    const plant = easeOutCubic(clamp((t - 0.10) / 0.14));
    const pY = lerp(-460, 0, plant);
    put(poleGroup, `translate(${poleX} ${pY})`, pulse(t, 0.08, 0.18, 0.84, 0.98));

    const pgOp = pulse(t, 0.22, 0.24, 0.30, 0.38);
    put(plantGlint, `translate(${poleX} 265) scale(${lerp(0.4, 1.45, pgOp)})`, pgOp);
    const sgOp = pulse(t, 0.38, 0.48, 0.72, 0.88);
    put(spearGlint, `translate(${poleX} ${pY - 285}) scale(${lerp(0.25, 1.35, sgOp)}) rotate(${t * 14})`, sgOp);

    // 动态旗面轮廓：随风波浪→向右大幅舒展拉伸为前缘光翼
    const unfurl = easeOutCubic(clamp((t - 0.42) / 0.20));
    const wave = Math.sin(t * 16) * (12 * (1 - unfurl * 0.55));
    const wave2 = Math.cos(t * 13 + 1.1) * (16 * (1 - unfurl * 0.55));
    const reachX = lerp(215, 365, unfurl);
    const dFlag = `M4 -238 Q${reachX * 0.45} ${-248 + wave} ${reachX} ${-226 - 30 * unfurl + wave2} ` +
                  `Q${reachX + 36 * unfurl} ${-110 + wave} ${reachX - 24 * (1 - unfurl)} ${-16 + 115 * unfurl + wave2} ` +
                  `Q${reachX * 0.42} ${-8 + 135 * unfurl - wave} 4 ${-42 + 125 * unfurl} Z`;
    flagPath.setAttribute('d', dFlag);
    flagTrim.setAttribute('d', dFlag);
    put(fleurGroup, `translate(${lerp(0, 56, unfurl)} ${lerp(0, 28, unfurl)}) scale(${lerp(1, 1.18, unfurl)})`, ramp(0.18, 0.30, t) * (1 - ramp(0.76, 0.92, t)));

    // 防护弧面沿风向右展开！
    const arcProg = easeOutCubic(clamp((t - 0.49) / 0.16));
    const arcOp = pulse(t, 0.49, 0.56, 0.78, 0.94);
    if (arcProg > 0.01) {
      const tipX = lerp(-120, 255, arcProg);
      const midX = lerp(-150, 38, arcProg);
      const spanY = lerp(165, 295, arcProg);
      const dArc = `M-155 ${-spanY} Q${tipX} ${-spanY * 0.55} ${tipX + 32} 0 Q${tipX} ${spanY * 0.55} -155 ${spanY} Q${midX} 0 -155 ${-spanY} Z`;
      const dEdge = `M-155 ${-spanY} Q${tipX} ${-spanY * 0.55} ${tipX + 32} 0 Q${tipX} ${spanY * 0.55} -155 ${spanY}`;
      arcShell.setAttribute('d', dArc);
      arcInner.setAttribute('d', dEdge);
      arcOuter.setAttribute('d', dEdge);
      arcGroup.setAttribute('opacity', arcOp);

      ribLines.forEach((rEl, i) => {
        const f = (i - 2) / 2;
        const ry = f * spanY * 0.72;
        const rx = lerp(tipX + 32, -85, Math.abs(f) * 0.55);
        rEl.setAttribute('d', `M-135 ${ry * 0.85} Q${rx * 0.45} ${ry * 1.1} ${rx} ${ry * 0.68}`);
      });
    } else {
      arcGroup.setAttribute('opacity', 0);
    }

    shieldFlash.setAttribute('opacity', t >= 0.50 && t < 0.53 ? 0.36 * (1 - (t - 0.50) / 0.03) : 0);

    // Canvas 2D：袭来火星撞击金色防护弧面并弹出白金涟漪！
    for (const sp of sparksIn) {
      const q = (t - sp.startAt) / sp.dur;
      if (q <= 0 || q >= 1) continue;
      const hitX = 240 - Math.abs(sp.hitY / 295) * 145;
      if (q < 0.45) {
        const p = q / 0.45;
        const sx0 = lerp(620, hitX, p);
        front.save();
        front.strokeStyle = '#FF9C66';
        front.lineWidth = 2.4;
        front.globalAlpha = 0.88;
        front.beginPath();
        front.moveTo(sx0 + 38, sp.hitY - 8);
        front.lineTo(sx0, sp.hitY);
        front.stroke();
        front.restore();
      } else {
        const p = (q - 0.45) / 0.55;
        const r = 8 + p * 54;
        front.save();
        front.translate(hitX, sp.hitY);
        front.strokeStyle = p < 0.35 ? '#FFFFFF' : main;
        front.lineWidth = Math.max(0.8, 3.2 * (1 - p));
        front.globalAlpha = (1 - p) * 0.9;
        front.beginPath();
        front.ellipse(0, 0, r * 0.38, r, 0, 0, tau);
        front.stroke();
        front.restore();
      }
    }

    // 圣光风丝与缓升金羽微粒
    for (let i = 0; i < Math.floor(pool.length * 0.36); i++) {
      const p = pool[i];
      if (arcOp > 0.2) {
        const x = lerp(-215, 310, (p.u + t * 0.95) % 1);
        const y = (p.v - 0.5) * 520 + Math.sin(t * 9 + i) * 18;
        spark(x, y, -20 - p.w * 24, -4, 0.9 + p.z * 1.5, arcOp * 0.48, i % 2 === 0);
      } else {
        const x = (p.u - 0.5) * 1160;
        const y = 300 - ((p.v + t * 0.26) % 1) * 620;
        light(back, x, y, 2.6 + p.w * 5.2, 2.6 + p.w * 5.2, env * 0.38, i % 3 === 0);
      }
    }
  });
}
