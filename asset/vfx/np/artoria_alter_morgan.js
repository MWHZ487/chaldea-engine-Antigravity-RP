import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 003 · 阿尔托莉雅〔Alter〕 · 黑圣剑（Excalibur Morgan）。
// 7.4s 完整 FGO 节奏：
// 黑钢圣剑显影 → 暗红冷紫逆卷蓄能 → 顿拍压暗 → 挥剑解放黑红光炮（沿右上 7° 轴贯穿全屏）→
// 暗焰外缘贴图（003-embers.png）上下包夹黑红束芯 → 分叉暗紫电弧/黑曜石碎屑/猩红白闪 → 焦焰余烬消散。
const swordTex = new URL('../media/003-excalibur-morgan.png', import.meta.url).href;
const embersTex = new URL('../media/003-embers.png', import.meta.url).href;
const defaults = { id: 'artoria_alter_morgan', mainColor: '#E01E4A', subColor: '#FF8DA8', durationMs: 7400 };

const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const pulse = (t, a, b, c, d) => ramp(a, b, t) * (1 - ramp(c, d, t));
const put = (el, transform, opacity) => {
  el.setAttribute('transform', transform);
  if (opacity !== undefined) el.setAttribute('opacity', opacity);
};

const origin = { x: -346, y: 78 };
const beamAngle = -7 * Math.PI / 180;
const beamLen = 1120;

export function play(container, opts = {}) {
  return playTemplate(container, opts, defaults, drawExcaliburMorgan);
}

// Canvas 2D 黑红暗焰光炮主束（高反差黑紫暗芯 + 猩红洋红湍流边）
function drawDarkBeam(ctx, t, power, main, sub) {
  if (power <= .01) return;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);

  const maxW = 92 * power + 20 * Math.sin(t * 58) * power;

  // 洋红冷紫外晕
  const outer = ctx.createLinearGradient(0, -maxW * 2.0, 0, maxW * 2.0);
  outer.addColorStop(0, 'rgba(130,15,60,0)');
  outer.addColorStop(.28, '#4e0a3c');
  outer.addColorStop(.45, main);
  outer.addColorStop(.55, sub);
  outer.addColorStop(.72, main);
  outer.addColorStop(1, 'rgba(130,15,60,0)');
  ctx.globalAlpha = power * .68;
  ctx.fillStyle = outer;
  ctx.fillRect(0, -maxW * 2.0, beamLen, maxW * 4.0);

  // 猩红与冷紫交错狂暴条纹
  for (let b = 0; b < 7; b++) {
    const phase = t * 48 + b * 1.9;
    const spread = (b - 3) * (maxW * .35);
    ctx.beginPath();
    ctx.moveTo(0, spread * .25);
    for (let s = 1; s <= 14; s++) {
      const f = s / 14;
      const wave = Math.cos(f * 11 - phase) * (9 + f * 18) * power;
      ctx.lineTo(beamLen * f, spread * (.55 + f * .82) + wave);
    }
    ctx.strokeStyle = b === 3 ? sub : b % 2 ? '#c0187a' : main;
    ctx.lineWidth = (b === 3 ? 24 : 8 + (b % 2) * 6) * power;
    ctx.lineCap = 'round';
    ctx.globalAlpha = power * .86;
    ctx.stroke();
  }

  // 标志性的黑圣剑「黑紫暗芯」（source-over 压出强烈黑红对比！）
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(12, 2, 10, ${power * .9})`;
  ctx.beginPath();
  ctx.moveTo(0, -14 * power);
  ctx.lineTo(beamLen, -44 * power);
  ctx.lineTo(beamLen, 44 * power);
  ctx.lineTo(0, 14 * power);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 黑芯两侧炙热绯红利边
  for (const sign of [-1, 1]) {
    ctx.globalAlpha = power * .96;
    ctx.strokeStyle = sign > 0 ? '#ffd0de' : '#ff4d7d';
    ctx.lineWidth = 4.2 * power;
    ctx.beginPath();
    ctx.moveTo(0, sign * 14 * power);
    ctx.lineTo(beamLen, sign * 44 * power);
    ctx.stroke();
  }

  ctx.restore();
}

// Canvas 2D 分叉猩红紫电弧
function drawDarkArcs(ctx, t, power, main, sub) {
  if (power <= .01) return;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(beamAngle);
  for (let i = 0; i < 6; i++) {
    const sign = i % 2 ? 1 : -1;
    const startX = 40 + ((i * 195 + Math.floor(t * 22) * 43) % 720);
    ctx.beginPath();
    ctx.moveTo(startX, sign * 16 * power);
    for (let s = 1; s <= 5; s++) {
      const jit = Math.sin(s * 13.7 + i * 4.3 + Math.floor(t * 18) * 2.3) * (16 + s * 7);
      ctx.lineTo(startX + s * 38, sign * (24 + s * 22) * power + jit);
    }
    ctx.globalAlpha = power * .58;
    ctx.strokeStyle = '#7e22ce';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.globalAlpha = power * .95;
    ctx.strokeStyle = i % 2 ? sub : main;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  ctx.restore();
}

function drawExcaliburMorgan(fx) {
  const { scene, group, add, ring, glint, main, sub, opts } = fx;

  const sigil = group(scene);
  const flameWrap = group(scene);
  const swordWrap = group(scene);
  const fore = group(scene);

  // 黑化暗紫几何环
  ring(sigil, 152, main, 1.4, '18 10 4 10');
  ring(sigil, 188, '#9333ea', .95, '4 10');
  ring(sigil, 226, main, .7, '42 14');

  // 003-embers.png 上下包夹光束轴线（底边垂直镜像）
  const emW = 1140, emH = emW * 756 / 1344;
  const topFlame = add(flameWrap, 'image', {
    x: origin.x - 40, y: origin.y - emH * .66, width: emW, height: emH, href: embersTex
  });
  const botFlame = add(flameWrap, 'image', {
    x: origin.x - 40, y: origin.y - emH * .66, width: emW, height: emH, href: embersTex,
    transform: `translate(0 ${origin.y * 2 + 24}) scale(1 -0.82)`
  });
  topFlame.addEventListener('error', () => opts.onTextureError?.(), { once: true });
  botFlame.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  // 003-excalibur-morgan.png 黑圣剑本体贴图
  const swH = 385, swW = swH * 756 / 1344;
  const swordImg = add(swordWrap, 'image', {
    x: -swW / 2, y: -swH * .82, width: swW, height: swH, href: swordTex
  });
  swordImg.addEventListener('error', () => opts.onTextureError?.(), { once: true });

  const muzzleGlint = group(fore);
  glint(muzzleGlint, 0, 0, 128, '#ffd4e2');
  ring(muzzleGlint, 46, main, 1.7);

  const flashScreen = add(scene, 'rect', { x: -640, y: -380, width: 1280, height: 760, fill: '#ffe8ef', opacity: 0 });

  const fireStart = .52;
  const fireEnd = .78;

  const pass = luminousPass(fx, ({ back, front, pool, light, spark }) => t => {
    const enter = pulse(t, 0, .20, .86, 1);
    const gather = pulse(t, .14, .34, .48, .55);
    const hold = pulse(t, .44, .49, .51, .55);
    const firePower = pulse(t, fireStart, fireStart + .04, fireEnd - .05, fireEnd + .06);
    const afterEmber = pulse(t, fireEnd - .04, fireEnd + .04, .89, 1);

    // 黑化底晕
    light(back, origin.x, origin.y - 30, 330, 260, enter * .3 + gather * .3 + hold * .34, false);
    if (firePower > 0) {
      light(back, 160, 18, 560, 195, firePower * .52, false);
      drawDarkBeam(front, t, firePower, main, sub);
      drawDarkArcs(front, t, firePower, main, sub);

      // 沿轴线高速撕开的猩红暗紫马赫环
      front.save();
      front.translate(origin.x, origin.y);
      front.rotate(beamAngle);
      for (let m = 0; m < 5; m++) {
        const mq = ((t - fireStart - m * .045) % .22) / .22;
        if (t < fireStart + m * .045 || mq <= 0 || mq >= 1) continue;
        const dist = 45 + mq * (beamLen * .88);
        const ry = (58 + mq * 124) * firePower;
        front.globalAlpha = (1 - mq) * firePower * .86;
        front.strokeStyle = m % 2 ? sub : '#9333ea';
        front.lineWidth = (4.2 - mq * 2.5);
        front.beginPath();
        front.ellipse(dist, 0, ry * .22, ry, 0, 0, tau);
        front.stroke();
      }
      front.restore();

      // 黑曜石与焦炭碎屑（source-over 强化暗黑压迫感）
      front.save();
      front.globalCompositeOperation = 'source-over';
      for (let k = 0; k < 22; k++) {
        const prog = ((t - fireStart) * (1.8 + (k % 5) * .35) + k * .17) % 1;
        const dist = prog * beamLen * .95;
        const side = k % 2 ? 1 : -1;
        const spread = side * (36 + (k % 4) * 28 + prog * 75);
        const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
        const px = origin.x + dist * cs - spread * sn;
        const py = origin.y + dist * sn + spread * cs;
        const sz = (5 + (k % 4) * 2.8) * (1 - prog * .45);
        front.save();
        front.translate(px, py);
        front.rotate(prog * 6 + k);
        front.globalAlpha = Math.sin(prog * Math.PI) * firePower * .88;
        front.fillStyle = k % 3 === 0 ? '#14030c' : '#2e0820';
        front.beginPath();
        front.moveTo(0, -sz); front.lineTo(sz * .55, -sz * .1); front.lineTo(sz * .2, sz * .85); front.lineTo(-sz * .5, sz * .2);
        front.closePath();
        front.fill();
        front.restore();
      }
      front.restore();
    }

    // 粒子池：逆卷黑红蓄能 / 狂暴逆流红屑 / 焦焰余烬
    for (const { i, u, v, w, z } of pool) {
      if (i % 3 === 0) {
        if (gather <= 0) continue;
        const pull = ramp(.16, .51, t);
        const rad = (1 - pull * .82) * (130 + 390 * u);
        const ang = v * tau - t * (2.0 + w * 1.1);
        spark(origin.x + Math.cos(ang) * rad, origin.y - 38 + Math.sin(ang) * rad * .72,
          Math.cos(ang) * (20 + 26 * pull), Math.sin(ang) * (16 + 20 * pull),
          1.2 + z * 1.9, gather * (.45 + .48 * w), z > .5);
      } else if (i % 3 === 1) {
        if (firePower <= 0) continue;
        const prog = (t * (3.4 + u * 2.5) + v) % 1;
        const dist = prog * beamLen;
        const offY = (w - .5) * (190 + prog * 175);
        const cs = Math.cos(beamAngle), sn = Math.sin(beamAngle);
        const px = origin.x + dist * cs - offY * sn;
        const py = origin.y + dist * sn + offY * cs;
        const streak = 26 + z * 58;
        spark(px, py, -cs * streak, -sn * streak, 1.25 + z * 2.1,
          Math.sin(prog * Math.PI) * firePower * .92, z > .42);
      } else if (afterEmber > 0) {
        const px = origin.x + 90 + u * 980 - t * 48 * w;
        const py = origin.y + 40 - v * 210 + Math.cos(t * 8 + z * 11) * 18;
        spark(px, py, 12 * w, 6, 1.0 + z * 1.5, afterEmber * (.28 + .4 * w), z > .45);
      }
    }
  });

  return t => {
    const enter = ramp(0, .20, t);
    const windup = ramp(.38, .48, t);
    const swing = ramp(.48, .535, t);
    const fadeOut = 1 - ramp(.88, .99, t);

    const sigShrink = 1 - .25 * pulse(t, .44, .50, .54, .60);
    put(sigil, `translate(${origin.x} ${origin.y - 35}) rotate(${-t * 46}) scale(${(.65 + .35 * enter) * sigShrink})`,
      pulse(t, .06, .22, .68, .82) * .7);

    const swordAngle = lerp(0, -24, windup) + lerp(0, 107, swing);
    const sx = origin.x + lerp(0, -34, windup) + lerp(0, 26, swing);
    const sy = origin.y + lerp(28, -22, windup) + lerp(0, 14, swing);
    put(swordWrap, `translate(${sx} ${sy}) rotate(${swordAngle}) scale(${.86 + .14 * enter})`,
      pulse(t, .02, .16, .74, .88) * fadeOut);

    // 上下暗焰贴图随光炮撑开，束芯消散后余焰渐隐
    const emIn = ramp(fireStart + .01, fireStart + .07, t);
    const emScale = .88 + .15 * ramp(fireStart, .92, t);
    put(flameWrap, `translate(${origin.x * (1 - emScale)} ${origin.y * (1 - emScale)}) scale(${emScale})`,
      emIn * (1 - ramp(.84, .99, t)));

    const mg = pulse(t, fireStart - .01, fireStart + .03, fireEnd - .05, fireEnd + .04);
    put(muzzleGlint, `translate(${origin.x} ${origin.y}) scale(${.35 + 1.15 * ramp(fireStart, fireStart + .12, t)}) rotate(${-7 + t * 14})`, mg);

    const flash = pulse(t, .70, .74, .76, .82);
    flashScreen.setAttribute('opacity', (flash * .55).toFixed(3));

    return pass?.(t) ?? 0;
  };
}
