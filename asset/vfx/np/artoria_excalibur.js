import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 001 · 阿尔托莉雅 · 誓约胜利之剑（Excalibur）。
// 7.2s 完整 FGO 节奏：
// 圣剑显影 → 风王解除与星光汇聚 → 顿拍后仰 → 挥剑解放光炮（沿右上 7° 轴贯穿全屏）→
// 金色尘浪贴图（001-sunwake.png）被主束撑开 → 多层冲击马赫环/耀斑/白闪 → 光束先收、贴地暖尘余韵消散。
const swordTex = new URL('../media/001-excalibur.png', import.meta.url).href;
const wakeTex = new URL('../media/001-sunwake.png', import.meta.url).href;
const defaults = { id: 'artoria_excalibur', mainColor: '#FFC845', subColor: '#FFF6CE', durationMs: 7200 };

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

// 发射原点与右上仰约 7° 光炮轴（与 001-sunwake.png 通道精准契合）
const origin = { x: -346, y: 78 };
const beamAngle = -7 * Math.PI / 180;
const beamLen = 1120;

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawExcalibur);
}

// Canvas 2D 金色湍流光炮主束
function drawGoldenBeam(ctx, t, power, main, sub) {
  if (power <= .01) return;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);

  const maxW = 86 * power + 18 * Math.sin(t * 54) * power;

  // 宽幅金白外晕
  const outer = ctx.createLinearGradient(0, -maxW * 1.9, 0, maxW * 1.9);
  outer.addColorStop(0, 'rgba(255,200,69,0)');
  outer.addColorStop(.32, main);
  outer.addColorStop(.5, sub);
  outer.addColorStop(.68, main);
  outer.addColorStop(1, 'rgba(255,200,69,0)');
  ctx.globalAlpha = power * .58;
  ctx.fillStyle = outer;
  ctx.fillRect(0, -maxW * 1.9, beamLen, maxW * 3.8);

  // 多条高速涌动金色能量带
  for (let b = 0; b < 7; b++) {
    const phase = t * 44 + b * 1.5;
    const spread = (b - 3) * (maxW * .32);
    ctx.beginPath();
    ctx.moveTo(0, spread * .25);
    for (let s = 1; s <= 14; s++) {
      const f = s / 14;
      const wave = Math.sin(f * 10 - phase) * (6 + f * 15) * power;
      ctx.lineTo(beamLen * f, spread * (.55 + f * .8) + wave);
    }
    ctx.strokeStyle = b % 3 === 0 ? '#ffffff' : b % 2 ? sub : main;
    ctx.lineWidth = (b === 3 ? 28 : 7 + (b % 2) * 6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * (b === 3 ? .95 : .72);
    ctx.stroke();
  }

  // 炽白剑辉核心（略微锥形扩张）
  ctx.globalAlpha = power * .98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -14 * power);
  ctx.lineTo(beamLen, -42 * power);
  ctx.lineTo(beamLen, 42 * power);
  ctx.lineTo(0, 14 * power);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

// Canvas 2D 剑口八芒星耀斑
function drawMuzzleStar(ctx, q, size, main, sub) {
  if (q <= 0 || q >= 1) return;
  const a = ramp(0, .08, q) * (1 - q) ** 1.15;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = (i % 2 ? size * .58 : size * 1.18) * (.65 + q * .6);
    const w = (i % 2 ? 4 : 7) * (1 - q * .5);
    ctx.fillStyle = i % 2 ? sub : '#ffffff';
    ctx.globalAlpha = a * (i % 2 ? .72 : .94);
    ctx.beginPath();
    ctx.moveTo(0, -len); ctx.lineTo(w, 0); ctx.lineTo(0, len); ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawExcalibur(fx) {
  const { scene, group, add, ring, glint, main, sub, opts } = fx;

  const sigil = group(scene);
  const wakeWrap = group(scene);
  const swordWrap = group(scene);
  const fore = group(scene);

  // 极简圣剑术式光环
  ring(sigil, 152, main, 1.35, '24 10 4 10');
  ring(sigil, 186, sub, .9, '4 9');
  ring(sigil, 224, main, .65, '54 12');

  // 001-sunwake.png 贴图（1344×756，起点在宽 23.5%、高 64%，恰好对齐 origin）
  const wakeW = 1280, wakeH = wakeW * 756 / 1344;
  const wakeImg = add(wakeWrap, 'image', {
    x: origin.x - wakeW * .235,
    y: origin.y - wakeH * .64,
    width: wakeW, height: wakeH, href: wakeTex
  });
  wakeImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  // 001-excalibur.png 贴图（756×1344，剑柄靠下做旋转支点）
  const swH = 380, swW = swH * 756 / 1344;
  const swordImg = add(swordWrap, 'image', {
    x: -swW / 2, y: -swH * .82, width: swW, height: swH, href: swordTex
  });
  swordImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  const muzzleGlint = group(fore);
  glint(muzzleGlint, 0, 0, 128, '#ffffff');
  ring(muzzleGlint, 44, sub, 1.6);

  const whiteout = add(scene, 'rect', { x: -640, y: -380, width: 1280, height: 760, fill: '#fffdf2', opacity: 0 });

  const fireStart = .52;
  const fireEnd = .76;

  const pass = luminousPass(fx, ({ back, front, pool, light, spark, arc }) => t => {
    const enter = pulse(t, 0, .20, .86, 1);
    const gather = pulse(t, .14, .34, .48, .55);
    const hold = pulse(t, .44, .49, .51, .55);
    const firePower = pulse(t, fireStart, fireStart + .04, fireEnd - .05, fireEnd + .06);
    const afterDust = pulse(t, fireEnd - .04, fireEnd + .04, .88, 1);

    // 剑周柔和金光底晕
    light(back, origin.x, origin.y - 30, 320, 260, enter * .32 + gather * .28 + hold * .3, true);
    if (firePower > 0) {
      light(back, 160, 18, 560, 185, firePower * .56, false);
      drawGoldenBeam(front, t, firePower, main, sub);

      // 沿光炮轴线推进的 5 道金色马赫冲击环
      front.save();
      front.translate(origin.x, origin.y);
      front.rotate(beamAngle);
      for (let m = 0; m < 5; m++) {
        const mq = ((t - fireStart - m * .045) % .22) / .22;
        if (t < fireStart + m * .045 || mq <= 0 || mq >= 1) continue;
        const dist = 45 + mq * (beamLen * .88);
        const ry = (54 + mq * 115) * firePower;
        front.globalAlpha = (1 - mq) * firePower * .86;
        front.strokeStyle = m % 2 ? '#ffffff' : sub;
        front.lineWidth = (4.2 - mq * 2.6);
        front.beginPath();
        front.ellipse(dist, 0, ry * .22, ry, 0, 0, tau);
        front.stroke();
      }
      front.restore();

      drawMuzzleStar(front, (t - fireStart) / .24, 210, main, sub);
    }

    // 粒子池：风王星光聚拢 / 光炮高速飞流金屑 / 余韵贴地暖尘
    for (const { i, u, v, w, z } of pool) {
      if (i % 3 === 0) {
        if (gather <= 0) continue;
        const pull = ramp(.16, .51, t);
        const rad = (1 - pull * .8) * (120 + 380 * u);
        const ang = v * tau + t * (1.8 + w * .9);
        spark(origin.x + Math.cos(ang) * rad, origin.y - 38 + Math.sin(ang) * rad * .72,
          Math.cos(ang) * (18 + 26 * pull), Math.sin(ang) * (14 + 20 * pull),
          1.15 + z * 1.9, gather * (.42 + .48 * w), z > .36);
      } else if (i % 3 === 1) {
        if (firePower <= 0) continue;
        const prog = (t * (3.2 + u * 2.4) + v) % 1;
        const dist = prog * beamLen;
        const offY = (w - .5) * (180 + prog * 160);
        const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
        const px = origin.x + dist * cs - offY * sn;
        const py = origin.y + dist * sn + offY * cs;
        const streak = 26 + z * 54;
        spark(px, py, -cs * streak, -sn * streak, 1.2 + z * 2.1,
          Math.sin(prog * Math.PI) * firePower * .92, w > .4);
      } else if (afterDust > 0) {
        const px = origin.x + 120 + u * 960 + t * 55 * w;
        const py = origin.y + 42 - v * 190 + Math.sin(t * 7 + z * 9) * 16;
        spark(px, py, -14 * w, 3, 1.0 + z * 1.4, afterDust * (.24 + .38 * w), w > .5);
      }
    }
  });

  return t => {
    const enter = ramp(0, .20, t);
    const windup = ramp(.38, .48, t);
    const swing = ramp(.48, .535, t);
    const fadeOut = 1 - ramp(.88, .99, t);

    // 剑周术式环
    const sigShrink = 1 - .25 * pulse(t, .44, .50, .54, .60);
    put(sigil, `translate(${origin.x} ${origin.y - 35}) rotate(${t * 42}) scale(${(.65 + .35 * enter) * sigShrink})`,
      pulse(t, .06, .22, .68, .82) * .68);

    // 誓约胜利之剑：直立蓄光 → 后仰顿拍 → 挥剑平指光炮轴线
    const swordAngle = lerp(0, -24, windup) + lerp(0, 107, swing);
    const sx = origin.x + lerp(0, -34, windup) + lerp(0, 26, swing);
    const sy = origin.y + lerp(28, -22, windup) + lerp(0, 14, swing);
    put(swordWrap, `translate(${sx} ${sy}) rotate(${swordAngle}) scale(${.86 + .14 * enter})`,
      pulse(t, .02, .16, .74, .88) * fadeOut);

    // 金色尘浪贴图：光炮撑开后才揭露，光炮收束后保留贴地余韵
    const wakeIn = ramp(fireStart + .01, fireStart + .08, t);
    const wakeScale = .88 + .16 * ramp(fireStart, .92, t);
    put(wakeWrap, `translate(${origin.x * (1 - wakeScale)} ${origin.y * (1 - wakeScale)}) scale(${wakeScale})`,
      wakeIn * (1 - ramp(.84, .99, t)));

    // 剑口十字耀斑
    const mg = pulse(t, fireStart - .01, fireStart + .03, fireEnd - .05, fireEnd + .04);
    put(muzzleGlint, `translate(${origin.x} ${origin.y}) scale(${.35 + 1.15 * ramp(fireStart, fireStart + .12, t)}) rotate(${-7 + t * 14})`, mg);

    // 高潮短促白闪
    const flash = pulse(t, .68, .73, .75, .82);
    whiteout.setAttribute('opacity', (flash * .62).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
