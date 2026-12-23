/**
 * Chaldea Engine · 满月剑冢初始化读条控制器
 * 抽自 asset/vfx/previews/initial_anime.html 正式接入区
 * 对接 SSE 事件：genesis_start / genesis_progress / genesis_complete
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export function createGenesisLoader({ onSkip, onRetry } = {}) {
  const overlay = document.getElementById("genesis-overlay");
  const flashEl = document.getElementById("genesis-flash");
  const texBg = document.getElementById("genesis-texture-bg");
  const worldlineEl = document.getElementById("g-worldline");
  const phaseEl = document.getElementById("g-phase");
  const logEl = document.getElementById("g-log");
  const pctEl = document.getElementById("g-pct");
  const barFill = document.getElementById("g-bar-fill");
  const actionsEl = document.getElementById("g-hud-actions");
  const skipBtn = document.getElementById("g-skip-wait-btn");
  const retryBtn = document.getElementById("g-retry-prompt-btn");
  const pillar = document.getElementById("completion-pillar");
  const swords = Array.from(document.querySelectorAll(".sword-unit"));
  const embersLayer = document.getElementById("embers-layer");
  const starLayer = document.getElementById("starfield-layer");

  let currentPct = 0;
  let targetPct = 0;
  let creepTimer = null;
  let emberTimer = null;
  let elapsedTimer = null;
  let waitStartMs = 0;
  let isDespair = false;
  let isRunning = false;

  function ensureWaitNoticeEl() {
    let el = document.getElementById("g-wait-eta");
    if (!el && logEl && logEl.parentElement) {
      el = document.createElement("div");
      el.id = "g-wait-eta";
      el.style.cssText =
        "margin-top:6px;font-size:12px;letter-spacing:0.06em;opacity:0.86;" +
        "color:rgba(186,230,253,0.92);text-shadow:0 1px 6px rgba(2,6,23,0.85);";
      logEl.insertAdjacentElement("afterend", el);
    }
    return el;
  }

  function updateWaitNotice() {
    const el = ensureWaitNoticeEl();
    if (!el) return;
    const sec = Math.max(0, Math.floor((Date.now() - waitStartMs) / 1000));
    const mm = String(Math.floor(sec / 60)).padStart(2, "0");
    const ss = String(sec % 60).padStart(2, "0");
    el.style.color = isDespair ? "rgba(253,164,175,0.94)" : "rgba(186,230,253,0.92)";
    el.textContent = `首次开团初始化与编织第 1 幕可能需要等待约 1–2 分钟，请勿关闭页面 · 已等待 ${mm}:${ss}`;
  }

  if (skipBtn) {
    skipBtn.addEventListener("click", () => {
      if (typeof onSkip === "function") onSkip();
    });
  }
  if (retryBtn) {
    retryBtn.addEventListener("click", () => {
      if (typeof onRetry === "function") onRetry();
    });
  }

  function setActionsVisibility({ showSkip = false, showRetry = false } = {}) {
    if (skipBtn) skipBtn.hidden = !showSkip;
    if (retryBtn) retryBtn.hidden = !showRetry;
    if (actionsEl) actionsEl.hidden = !(showSkip || showRetry);
  }

  // 初始化背景微星（只生成一次）
  if (starLayer && starLayer.childElementCount === 0) {
    for (let i = 0; i < 95; i++) {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", (Math.random() * 1600).toFixed(1));
      c.setAttribute("cy", (Math.random() * 580).toFixed(1));
      c.setAttribute("r", (0.6 + Math.random() * 1.5).toFixed(1));
      c.setAttribute("fill", "#ffffff");
      c.setAttribute("opacity", (0.18 + Math.random() * 0.65).toFixed(2));
      starLayer.appendChild(c);
    }
  }

  function applyTheme(despairMode) {
    isDespair = despairMode;
    overlay.classList.toggle("mode-despair", despairMode);

    const main = despairMode ? "#ff2e58" : "#4cc9fa";
    const sub = despairMode ? "#fda4af" : "#bae6fd";

    document.getElementById("moon-halo").setAttribute("fill", `url(#moon-halo-${despairMode ? "despair" : "summon"})`);
    document.getElementById("moon-disc").setAttribute("fill", `url(#moon-body-${despairMode ? "despair" : "summon"})`);
    document.getElementById("horizon-mist").setAttribute("fill", `url(#horizon-mist-${despairMode ? "despair" : "summon"})`);

    ["mc-outer", "mc-tri1", "mc-inner", "mc-sq1"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.setAttribute("stroke", main);
    });
    ["mc-mid", "mc-tri2", "mc-sq2"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.setAttribute("stroke", sub);
    });
  }

  function renderProgress(pct) {
    currentPct = Math.max(0, Math.min(100, pct));
    barFill.style.width = `${currentPct.toFixed(1)}%`;
    pctEl.textContent = `${Math.floor(currentPct)}%`;

    swords.forEach(sw => {
      const th = Number(sw.dataset.threshold || 100);
      sw.classList.toggle("ignited", currentPct >= th);
    });
  }

  function spawnAmbientEmber() {
    if (!isRunning) return;
    const x = 160 + Math.random() * 1280;
    const y = 660 + Math.random() * 130;
    const sz = 2 + Math.random() * 3.8;
    const p = document.createElementNS(SVG_NS, "polygon");
    p.setAttribute("points", `${x},${y - sz} ${x + sz * 0.65},${y} ${x},${y + sz} ${x - sz * 0.65},${y}`);
    p.setAttribute("fill", Math.random() > 0.35 ? (isDespair ? "#fb7185" : "#7dd3fc") : "#fef08a");
    p.style.animation = `emberRise ${(2.8 + Math.random() * 2.6).toFixed(2)}s ease-out forwards`;
    embersLayer.appendChild(p);
    setTimeout(() => p.remove(), 5600);
  }

  return {
    /** 1. 启动读条（对应 SSE: genesis_start） */
    start({ mode = "summon", difficulty = "STANDARD", worldline = "A.D.2004 // FUYUKI 5TH HGW", bgTextureUrl = "" } = {}) {
      clearInterval(creepTimer);
      clearInterval(emberTimer);
      clearInterval(elapsedTimer);

      const diffUpper = String(difficulty || "").toUpperCase();
      applyTheme(mode === "despair" || diffUpper === "DESPAIR" || diffUpper === "HARDCORE");
      worldlineEl.textContent = worldline;
      phaseEl.textContent = "正在校准世界线坐标与灵脉拓扑……";
      logEl.textContent = "[PYTHON] 启动初始化流程，锁定 commit_turn 写入门禁";
      if (bgTextureUrl) texBg.style.backgroundImage = `url("${bgTextureUrl}")`;

      pillar.setAttribute("opacity", "0");
      swords.forEach(s => s.classList.remove("ignited"));
      setActionsVisibility({ showSkip: false, showRetry: false });
      currentPct = 0;
      targetPct = 4;
      renderProgress(2);

      waitStartMs = Date.now();
      updateWaitNotice();
      elapsedTimer = setInterval(() => {
        if (isRunning) updateWaitNotice();
      }, 1000);

      overlay.style.opacity = "1";
      overlay.classList.add("active");
      isRunning = true;

      // 后台 AI 思考耗时较长时极慢呼吸蠕动，平滑跨越 1–2 分钟等待，绝不假死也不自行冲到 100%
      creepTimer = setInterval(() => {
        if (!isRunning) return;
        const cap = Math.min(94, targetPct + 12);
        if (currentPct < cap) {
          renderProgress(currentPct + 0.12);
        }
      }, 500);

      emberTimer = setInterval(spawnAmbientEmber, 180);
    },

    /** 2. 更新后台实时进度（对应 SSE: genesis_progress） */
    setProgress(percent, phaseTitle, logLine) {
      if (!isRunning) return;
      targetPct = Math.min(96, Math.max(currentPct, Number(percent) || 0));
      renderProgress(targetPct);
      if (phaseTitle) phaseEl.textContent = phaseTitle;
      if (logLine) logEl.textContent = logLine;
    },

    /** 3. 可选：运行时切换背景贴图 */
    setTexture(url) {
      texBg.style.backgroundImage = url ? `url("${url}")` : "none";
    },

    /** 3.5 更新等待 AI 提示文案与底部逃生按钮 */
    setWaitingHint({ phase, log, showSkip = false, showRetry = false } = {}) {
      if (!isRunning) return;
      if (phase) phaseEl.textContent = phase;
      if (log) logEl.textContent = log;
      setActionsVisibility({ showSkip, showRetry });
    },

    /** 3.8 静默中断/跳过读条（重置或玩家手动先入舞台） */
    abort() {
      isRunning = false;
      clearInterval(creepTimer);
      clearInterval(emberTimer);
      clearInterval(elapsedTimer);
      setActionsVisibility({ showSkip: false, showRetry: false });
      overlay.style.opacity = "0";
      setTimeout(() => {
        if (!isRunning) overlay.classList.remove("active");
      }, 320);
    },

    /** 4. 仅在后台初始化及第 1 幕落盘完毕后调用（对应 SSE: genesis_complete） */
    finish({ title = "世界线构建完毕 · 契约成立", log = "[ENGINE] state.json 已锁单，正在切入第 1 幕舞台...", onRevealed = null } = {}) {
      if (!isRunning) {
        if (typeof onRevealed === "function") onRevealed();
        return;
      }
      isRunning = false;
      clearInterval(creepTimer);
      clearInterval(emberTimer);
      clearInterval(elapsedTimer);
      setActionsVisibility({ showSkip: false, showRetry: false });

      renderProgress(100);
      phaseEl.textContent = title;
      logEl.textContent = log;

      pillar.setAttribute("fill", isDespair ? "#ffe4e6" : "#ffffff");
      pillar.animate([
        { opacity: 0 },
        { opacity: 0.95, offset: 0.25 },
        { opacity: 0.85, offset: 0.65 },
        { opacity: 0 }
      ], { duration: 1150, easing: "ease-out", fill: "forwards" });

      flashEl.style.background = isDespair
        ? "radial-gradient(circle at 50% 45%, #fff1f2 0%, rgba(225,29,72,0.75) 65%, transparent 100%)"
        : "radial-gradient(circle at 50% 45%, #ffffff 0%, rgba(56,189,248,0.65) 65%, transparent 100%)";

      setTimeout(() => {
        flashEl.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.3 }, { opacity: 0 }], {
          duration: 750, easing: "ease-out"
        });
        overlay.style.opacity = "0";
        if (typeof onRevealed === "function") onRevealed();
      }, 550);

      setTimeout(() => {
        if (!isRunning) overlay.classList.remove("active");
      }, 1200);
    },

    isRunning() {
      return isRunning;
    }
  };
}
