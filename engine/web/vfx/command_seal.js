/**
 * Chaldea Engine · 五选一令咒破碎演出与选择器模块
 * 抽自 asset/vfx/previews/command_seal_preview.html 正式接入区
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export const COMMAND_SEAL_STYLES = {
  fujimaru: {
    label: "藤丸款",
    codeName: "CHALDEA STAR-WING",
    strokes: {
      1: {
        cx: 250, cy: 175,
        d: "M 250 56 C 258 102, 268 138, 284 166 L 263 196 C 257 228, 253 260, 250 294 C 247 260, 243 228, 237 196 L 216 166 C 232 138, 242 102, 250 56 Z"
      },
      2: {
        cx: 250, cy: 250,
        d: "M 250 314 L 224 218 L 206 168 C 176 176, 140 178, 106 172 C 132 188, 160 192, 194 190 L 198 198 L 154 202 C 166 214, 184 216, 206 216 L 210 226 L 192 234 L 250 362 L 308 234 L 290 226 L 294 216 C 316 216, 334 214, 346 202 L 302 198 L 306 190 C 340 192, 368 188, 394 172 C 360 178, 324 176, 294 168 L 276 218 Z"
      },
      3: {
        cx: 250, cy: 350,
        d: "M 56 168 C 108 214, 146 286, 158 358 C 156 376, 146 392, 122 412 C 144 408, 162 398, 182 382 C 206 398, 228 418, 250 448 C 272 418, 294 398, 318 382 C 338 398, 356 408, 378 412 C 354 392, 344 376, 342 358 C 354 286, 392 214, 444 168 C 378 204, 338 276, 312 346 C 294 378, 272 394, 250 404 C 228 394, 206 378, 188 346 C 162 276, 122 204, 56 168 Z"
      }
    }
  },
  emiya_shirou: {
    label: "士郎款",
    codeName: "AVALON SHEATH",
    strokes: {
      1: {
        cx: 250, cy: 135,
        d: "M 250 38 C 256 92, 265 138, 276 174 C 264 184, 256 196, 250 212 C 244 196, 236 184, 224 174 C 235 138, 244 92, 250 38 Z"
      },
      2: {
        cx: 250, cy: 235,
        d: "M 206 160 C 194 208, 176 250, 150 286 C 170 274, 186 258, 198 246 C 218 256, 232 274, 238 298 C 240 272, 230 248, 210 232 L 220 212 C 232 220, 242 230, 250 240 C 258 230, 268 220, 280 212 L 290 232 C 270 248, 260 272, 262 298 C 268 274, 282 256, 302 246 C 314 258, 330 274, 350 286 C 324 250, 306 208, 294 160 C 290 178, 286 192, 283 200 C 270 208, 258 218, 250 228 C 242 218, 230 208, 217 200 C 214 192, 210 178, 206 160 Z"
      },
      3: {
        cx: 250, cy: 380,
        d: "M 250 328 C 244 312, 232 302, 214 300 C 230 308, 236 324, 230 338 C 222 352, 200 354, 188 338 C 180 326, 182 312, 190 302 C 172 312, 166 334, 178 352 C 184 362, 194 368, 204 370 L 250 468 L 296 370 C 306 368, 316 362, 322 352 C 334 334, 328 312, 310 302 C 318 312, 320 326, 312 338 C 300 354, 278 352, 270 338 C 264 324, 270 308, 286 300 C 268 302, 256 312, 250 328 Z M 222 368 C 234 366, 244 360, 250 350 C 256 360, 266 366, 278 368 L 250 436 Z"
      }
    }
  },
  emiya_kiritsugu: {
    label: "切嗣款",
    codeName: "CALIBURN CROSS",
    strokes: {
      1: {
        cx: 250, cy: 175,
        d: "M 250 36 L 284 194 L 266 206 L 268 224 L 258 238 L 270 266 L 250 298 L 230 266 L 242 238 L 232 224 L 234 206 L 216 194 Z M 250 118 L 266 190 L 250 228 L 234 190 Z"
      },
      2: {
        cx: 250, cy: 334,
        d: "M 250 308 L 258 316 L 254 329 L 304 329 L 316 320 L 392 334 L 316 348 L 304 339 L 254 339 L 258 352 L 250 360 L 242 352 L 246 339 L 196 339 L 184 348 L 108 334 L 184 320 L 196 329 L 246 329 L 242 316 Z"
      },
      3: {
        cx: 250, cy: 416,
        d: "M 250 368 L 258 376 L 254 386 L 268 400 L 250 468 L 232 400 L 246 386 L 242 376 Z M 250 392 L 258 404 L 250 438 L 242 404 Z"
      }
    }
  },
  astral: {
    label: "棘冠星环",
    codeName: "THORNED ASTRAL",
    strokes: {
      1: {
        cx: 250, cy: 145,
        d: "M 250 52 L 274 104 C 300 98, 314 88, 328 76 L 324 118 C 374 142, 406 188, 412 244 C 390 202, 352 166, 302 152 L 284 172 L 268 146 L 250 166 L 232 146 L 216 172 L 198 152 C 148 166, 110 202, 88 244 C 94 188, 126 142, 176 118 L 172 76 C 186 88, 200 98, 226 104 Z M 250 86 L 262 118 L 250 140 L 238 118 Z"
      },
      2: {
        cx: 250, cy: 355,
        d: "M 100 256 C 124 298, 164 330, 214 342 L 232 320 L 250 350 L 268 320 L 286 342 C 336 330, 376 298, 400 256 C 394 308, 372 348, 342 374 L 362 396 L 316 392 C 288 408, 266 424, 250 452 C 234 424, 212 408, 184 392 L 138 396 L 158 374 C 128 348, 106 308, 100 256 Z M 250 368 L 264 394 L 250 424 L 236 394 Z"
      },
      3: {
        cx: 250, cy: 250,
        d: "M 250 174 L 268 232 L 378 250 L 268 268 L 250 322 L 232 268 L 122 250 L 232 232 Z M 250 226 L 274 250 L 250 274 L 226 250 Z"
      }
    }
  },
  trilance: {
    label: "三刃极光",
    codeName: "VALKYRIE TRI-LANCE",
    strokes: {
      1: {
        cx: 162, cy: 235,
        d: "M 152 72 L 194 134 L 176 154 C 170 228, 180 306, 210 410 C 162 350, 132 276, 126 200 L 92 222 L 128 156 C 134 126, 140 98, 152 72 Z M 158 172 C 154 228, 162 284, 180 340 C 170 282, 166 226, 170 172 Z"
      },
      2: {
        cx: 338, cy: 235,
        d: "M 348 72 L 306 134 L 324 154 C 330 228, 320 306, 290 410 C 338 350, 368 276, 374 200 L 408 222 L 372 156 C 366 126, 360 98, 348 72 Z M 342 172 C 346 228, 338 284, 320 340 C 330 282, 334 226, 330 172 Z"
      },
      3: {
        cx: 250, cy: 245,
        d: "M 250 48 L 274 126 L 260 144 L 264 208 L 302 236 L 264 258 L 268 346 L 250 452 L 232 346 L 236 258 L 198 236 L 236 208 L 240 144 L 226 126 Z M 250 96 L 258 124 L 250 152 L 242 124 Z M 250 218 L 270 236 L 250 254 L 230 236 Z M 250 274 L 255 340 L 250 398 L 245 340 Z"
      }
    }
  }
};

let activeCleanup = null;

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function spawnManaLightning(container, cx, cy, uid) {
  const timers = [];
  for (let b = 0; b < 6; b++) {
    const t = setTimeout(() => {
      const angle = (Math.PI * 2 * b) / 6 + (Math.random() * 0.5 - 0.25);
      const dist = 165 + Math.random() * 45;
      let x = cx + Math.cos(angle) * dist;
      let y = cy + Math.sin(angle) * dist;
      const pts = [`${x.toFixed(1)},${y.toFixed(1)}`];
      for (let s = 1; s < 5; s++) {
        const ratio = 1 - s / 5;
        const jitter = (Math.random() - 0.5) * 34;
        const nx = cx + Math.cos(angle) * dist * ratio - Math.sin(angle) * jitter;
        const ny = cy + Math.sin(angle) * dist * ratio + Math.cos(angle) * jitter;
        pts.push(`${nx.toFixed(1)},${ny.toFixed(1)}`);
      }
      pts.push(`${cx},${cy}`);

      const bolt = svgEl("polyline", {
        points: pts.join(" "),
        fill: "none",
        stroke: b % 2 === 0 ? "#ffffff" : "#ff3b5c",
        "stroke-width": b % 2 === 0 ? "2.2" : "1.6",
        filter: `url(#${uid}_glow)`
      });
      container.appendChild(bolt);
      bolt.animate([
        { opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { opacity: 0.2, offset: 0.5 },
        { opacity: 0.95, offset: 0.75 },
        { opacity: 0 }
      ], { duration: 260, fill: "forwards" }).finished.then(() => bolt.remove()).catch(() => {});
    }, b * 75);
    timers.push(t);
  }
  return timers;
}

function spawnRisingEmbers(container, cx, cy, count, uid) {
  for (let i = 0; i < count; i++) {
    const sz = 2.5 + Math.random() * 5.5;
    const sx = cx + (Math.random() * 130 - 65);
    const sy = cy + (Math.random() * 110 - 55);
    const ember = svgEl("polygon", {
      points: `${sx},${sy - sz} ${sx + sz * 0.65},${sy} ${sx},${sy + sz} ${sx - sz * 0.65},${sy}`,
      fill: i % 3 === 0 ? "#ffffff" : "#ff2a55",
      filter: i % 2 === 0 ? `url(#${uid}_glow)` : ""
    });
    container.appendChild(ember);

    const dx = (Math.random() - 0.5) * 160;
    const dy = -65 - Math.random() * 175;
    const rot = (Math.random() * 260 - 130).toFixed(0);

    ember.style.transformOrigin = `${sx}px ${sy}px`;
    ember.animate([
      { transform: "translate(0, 0) rotate(0deg) scale(1.1)", opacity: 1 },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot}deg) scale(0.1)`, opacity: 0 }
    ], {
      duration: 750 + Math.random() * 650,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "forwards"
    });
  }
}

/**
 * 令咒破碎演出播放器
 * @param {{ style?: string, strokeIndex?: number, chant?: string }} opts
 */
export function playCommandSealVfx({ style = "fujimaru", strokeIndex = 1, chant = "" } = {}) {
  if (activeCleanup) activeCleanup();

  const layer = document.getElementById("vfx-layer");
  if (!layer) return;

  const preset = COMMAND_SEAL_STYLES[style] || COMMAND_SEAL_STYLES.fujimaru;
  const idx = Math.max(1, Math.min(3, Number(strokeIndex) || 1));
  const targetData = preset.strokes[idx];
  const chantLine = typeof chant === "string" ? chant.trim() : "";
  const hasChant = chantLine.length > 0;
  const uid = "cs_" + Date.now();

  const root = document.createElement("div");
  root.className = "seal-vfx-instance" + (hasChant ? " has-chant" : "");

  const svgWrap = document.createElement("div");
  svgWrap.className = "seal-svg-wrap";

  const svg = svgEl("svg", {
    viewBox: "0 0 500 500",
    style: "width:100%;height:100%;overflow:visible;background:transparent;"
  });

  const { cx, cy } = targetData;

  svg.innerHTML = `
    <defs>
      <linearGradient id="${uid}_grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ff4d6d" />
        <stop offset="50%" stop-color="#e11d48" />
        <stop offset="100%" stop-color="#881337" />
      </linearGradient>
      <filter id="${uid}_glow" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="4" result="b1" />
        <feGaussianBlur stdDeviation="13" result="b2" />
        <feMerge>
          <feMergeNode in="b2" />
          <feMergeNode in="b1" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      <clipPath id="${uid}_clipA" clipPathUnits="userSpaceOnUse">
        <polygon points="0,0 500,0 ${cx + 55},${cy - 28} ${cx - 12},${cy + 6} 0,${cy + 70}" />
      </clipPath>
      <clipPath id="${uid}_clipB" clipPathUnits="userSpaceOnUse">
        <polygon points="${cx + 55},${cy - 28} 500,0 500,${cy + 34} ${cx + 18},${cy + 26} 0,${cy + 120} 0,${cy + 70} ${cx - 12},${cy + 6}" />
      </clipPath>
      <clipPath id="${uid}_clipC" clipPathUnits="userSpaceOnUse">
        <polygon points="0,${cy + 120} ${cx + 18},${cy + 26} 500,${cy + 34} 500,500 0,500" />
      </clipPath>
    </defs>
  `;

  const ringGroup = svgEl("g", { opacity: "0.82" });
  const outerRing = svgEl("circle", {
    cx: 250, cy: 250, r: 215,
    fill: "none", stroke: "#ff2a55",
    "stroke-width": idx === 3 ? "2" : "1.2",
    "stroke-dasharray": "1355", "stroke-dashoffset": "1355",
    filter: `url(#${uid}_glow)`
  });
  const tickRing = svgEl("circle", {
    cx: 250, cy: 250, r: 196,
    fill: "none", stroke: "rgba(255, 160, 178, 0.42)",
    "stroke-width": "1", "stroke-dasharray": "6 14"
  });
  ringGroup.append(outerRing, tickRing);
  svg.appendChild(ringGroup);

  const strokeEls = {};
  for (let i = 1; i <= 3; i++) {
    const isSpent = i < idx;
    const p = svgEl("path", {
      d: preset.strokes[i].d,
      "fill-rule": "evenodd",
      fill: isSpent ? "rgba(255, 255, 255, 0.04)" : `url(#${uid}_grad)`,
      stroke: isSpent ? "rgba(255, 150, 170, 0.22)" : "#ffb3c1",
      "stroke-width": isSpent ? "1" : "1.5"
    });
    if (isSpent) {
      p.setAttribute("stroke-dasharray", "5 4");
    } else {
      p.setAttribute("filter", `url(#${uid}_glow)`);
    }
    svg.appendChild(p);
    strokeEls[i] = p;
  }

  const fxGroup = svgEl("g");
  svg.appendChild(fxGroup);
  svgWrap.appendChild(svg);
  root.appendChild(svgWrap);

  let charCount = 0;
  if (hasChant) {
    const chantBar = document.createElement("div");
    chantBar.className = "seal-chant-bar";

    const microLabel = document.createElement("div");
    microLabel.className = "seal-chant-micro";
    microLabel.textContent = `COMMAND SPELL // ${preset.codeName} · STROKE 0${idx}`;

    const ruleEl = document.createElement("div");
    ruleEl.className = "seal-chant-rule";
    ruleEl.innerHTML = `<span class="seal-chant-diamond"></span>`;

    const textEl = document.createElement("div");
    textEl.className = "seal-chant-text";

    const chars = Array.from(chantLine);
    charCount = chars.length;
    const charSpans = chars.map(ch => {
      const sp = document.createElement("span");
      sp.className = "chant-char";
      sp.textContent = ch === " " ? "\u00A0" : ch;
      textEl.appendChild(sp);
      return sp;
    });

    chantBar.append(microLabel, ruleEl, textEl);
    root.appendChild(chantBar);

    microLabel.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }], {
      duration: 260, delay: 60, fill: "forwards"
    });
    ruleEl.animate([
      { opacity: 0, transform: "scaleX(0.05)" },
      { opacity: 1, transform: "scaleX(1)" }
    ], { duration: 360, delay: 40, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });

    charSpans.forEach((sp, i) => {
      sp.animate([
        { opacity: 0, transform: "translateY(10px) scale(1.45)", filter: "brightness(3)" },
        { opacity: 1, transform: "translateY(0) scale(1)", filter: "brightness(1)" }
      ], {
        duration: 240,
        delay: 90 + i * 24,
        easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
        fill: "forwards"
      });
    });
  }

  layer.appendChild(root);

  svgWrap.animate([
    { transform: "scale(1.16)", opacity: 0 },
    { transform: "scale(1)", opacity: 1 }
  ], { duration: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });

  outerRing.animate([{ strokeDashoffset: 1355 }, { strokeDashoffset: 0 }], {
    duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards"
  });
  tickRing.style.transformOrigin = "250px 250px";
  tickRing.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${idx === 3 ? -110 : 45}deg)` }], {
    duration: 2200, easing: "ease-out"
  });

  const lightningTimers = spawnManaLightning(fxGroup, cx, cy, uid);
  const targetStroke = strokeEls[idx];
  targetStroke.style.transformOrigin = `${cx}px ${cy}px`;
  targetStroke.animate([
    { fill: "#e11d48", stroke: "#ffb3c1", transform: "scale(1) translate(0,0)" },
    { fill: "#ff2a55", stroke: "#ffffff", transform: "scale(1.03) translate(-2px, 1px)", offset: 0.45 },
    { fill: "#ffffff", stroke: "#ffffff", transform: "scale(1.06) translate(2px, -2px)", offset: 0.85 },
    { fill: "#ffffff", stroke: "#ffffff", transform: "scale(1.07) translate(0,0)" }
  ], { duration: 580, easing: "ease-in", fill: "forwards" });

  const shatterTimer = setTimeout(() => {
    targetStroke.getAnimations().forEach(a => a.cancel());
    targetStroke.removeAttribute("filter");
    targetStroke.setAttribute("fill", "rgba(255, 255, 255, 0.04)");
    targetStroke.setAttribute("stroke", "rgba(255, 150, 170, 0.22)");
    targetStroke.setAttribute("stroke-width", "1");
    targetStroke.setAttribute("stroke-dasharray", "5 4");

    const vectors = [
      { clip: `${uid}_clipA`, dx: -26, dy: -22, rot: -6 },
      { clip: `${uid}_clipB`, dx: 34, dy: -14, rot: 4 },
      { clip: `${uid}_clipC`, dx: 20, dy: 26, rot: 7 }
    ];
    vectors.forEach(v => {
      const piece = svgEl("path", {
        d: targetData.d,
        "fill-rule": "evenodd",
        fill: "#fff0f3",
        stroke: "#ff1e42",
        "stroke-width": "2",
        "clip-path": `url(#${v.clip})`,
        filter: `url(#${uid}_glow)`
      });
      fxGroup.appendChild(piece);
      piece.style.transformOrigin = `${cx}px ${cy}px`;
      piece.animate([
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${v.dx * 0.45}px, ${v.dy * 0.45}px) rotate(${v.rot * 0.4}deg)`, opacity: 0.95, offset: 0.25 },
        { transform: `translate(${v.dx * 1.5}px, ${v.dy * 1.5}px) rotate(${v.rot}deg)`, opacity: 0 }
      ], { duration: 680, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
    });

    const slash = svgEl("polygon", {
      points: `${cx - 195},${cy + 82} ${cx},${cy - 7} ${cx + 195},${cy - 82} ${cx},${cy + 7}`,
      fill: "#ffffff",
      filter: `url(#${uid}_glow)`
    });
    fxGroup.appendChild(slash);
    slash.style.transformOrigin = `${cx}px ${cy}px`;
    slash.animate([
      { opacity: 1, transform: "scale(0.6)" },
      { opacity: 1, transform: "scale(1.15)", offset: 0.25 },
      { opacity: 0, transform: "scale(1.35)" }
    ], { duration: 420, easing: "ease-out", fill: "forwards" });

    const waveCount = idx === 3 ? 3 : 2;
    for (let r = 0; r < waveCount; r++) {
      const ring = svgEl("circle", {
        cx, cy, r: 16,
        fill: "none",
        stroke: r === 0 ? "#ffffff" : "#ff2a55",
        "stroke-width": r === 0 ? "3" : "1.8",
        filter: `url(#${uid}_glow)`
      });
      fxGroup.appendChild(ring);
      ring.animate([
        { r: 16, opacity: 0.95 },
        { r: 150 + r * 42, opacity: 0 }
      ], { duration: 560 + r * 140, delay: r * 60, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
    }

    if (idx === 3) {
      outerRing.setAttribute("stroke-dasharray", "28 18 10 22");
      ringGroup.style.transformOrigin = "250px 250px";
      ringGroup.animate([
        { transform: "scale(1)", opacity: 0.9 },
        { transform: "scale(1.26)", opacity: 0 }
      ], { duration: 720, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });

      const crossV = svgEl("polygon", {
        points: `${cx},30 ${cx + 6},${cy} ${cx},470 ${cx - 6},${cy}`,
        fill: "#ffe4e8", filter: `url(#${uid}_glow)`
      });
      fxGroup.appendChild(crossV);
      crossV.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 540, fill: "forwards" });
    }

    spawnRisingEmbers(fxGroup, cx, cy, idx === 3 ? 38 : 24, uid);
  }, 600);

  const totalMs = hasChant ? Math.max(2500, 950 + charCount * 26 + 900) : 1850;
  const fadeTimer = setTimeout(() => {
    root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: "ease-in", fill: "forwards" });
  }, totalMs - 330);

  const removeTimer = setTimeout(() => {
    root.remove();
    activeCleanup = null;
  }, totalMs);

  activeCleanup = () => {
    lightningTimers.forEach(clearTimeout);
    clearTimeout(shatterTimer);
    clearTimeout(fadeTimer);
    clearTimeout(removeTimer);
    root.remove();
    activeCleanup = null;
  };
}

/**
 * 渲染五选一令咒缩略图选择器（用于设置弹窗或开局面板）
 */
export function renderSealPicker(containerEl, initialStyle, onSelect) {
  if (!containerEl) return;
  containerEl.innerHTML = "";
  for (const [key, cfg] of Object.entries(COMMAND_SEAL_STYLES)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seal-card" + (key === initialStyle ? " active" : "");
    btn.dataset.style = key;

    const miniSvg = svgEl("svg", { viewBox: "0 0 500 500" });
    for (let i = 1; i <= 3; i++) {
      miniSvg.appendChild(svgEl("path", {
        d: cfg.strokes[i].d,
        "fill-rule": "evenodd",
        fill: "#e11d48"
      }));
    }

    const span = document.createElement("span");
    span.textContent = cfg.label;
    btn.append(miniSvg, span);

    btn.addEventListener("click", () => {
      containerEl.querySelectorAll(".seal-card").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      onSelect(key);
    });
    containerEl.appendChild(btn);
  }
}
