/* Chaldea Engine · 注入本地舞台 (localhost:8765) 的桥接层 + 极简 Shadow DOM 悬浮状态胶囊 */

const state = {
  bridgeEnabled: true,
  autoSend: true,
  useExternalSkill: true,
  skillName: "chaldea-director",
  chatTurnCount: 0,
  rolloverSuggested: false,
  phase: "idle", // idle | progress | waiting_manual | error | done
  message: "Gemini 网页桥接就绪",
  startedAt: 0,
  expanded: false,
};

const POS_STORAGE_KEY = "chaldea_bridge_pill_pos_v1";
const VIEWPORT_PAD = 6;

let pillEls = null;
let tickTimer = null;

function clampPosition(left, top) {
  if (!pillEls || !pillEls.host) return { left, top };
  const w = pillEls.host.offsetWidth || 120;
  const h = pillEls.host.offsetHeight || 28;
  const maxLeft = Math.max(VIEWPORT_PAD, window.innerWidth - w - VIEWPORT_PAD);
  const maxTop = Math.max(VIEWPORT_PAD, window.innerHeight - h - VIEWPORT_PAD);
  return {
    left: Math.min(Math.max(VIEWPORT_PAD, left), maxLeft),
    top: Math.min(Math.max(VIEWPORT_PAD, top), maxTop),
  };
}

function updateDrawerPlacement() {
  if (!pillEls || !pillEls.host || !pillEls.drawer) return;
  const rect = pillEls.host.getBoundingClientRect();
  const alignRight = rect.left + rect.width / 2 > window.innerWidth / 2;
  const placeTop = window.innerHeight - rect.bottom < 220 && rect.top > 220;
  pillEls.drawer.classList.toggle("align-right", alignRight);
  pillEls.drawer.classList.toggle("align-left", !alignRight);
  pillEls.drawer.classList.toggle("place-top", placeTop);
  pillEls.drawer.classList.toggle("place-bottom", !placeTop);
}

function applyPosition(left, top) {
  if (!pillEls || !pillEls.host) return { left, top };
  const clamped = clampPosition(left, top);
  pillEls.host.style.left = `${clamped.left}px`;
  pillEls.host.style.top = `${clamped.top}px`;
  pillEls.host.style.right = "auto";
  pillEls.host.style.bottom = "auto";
  updateDrawerPlacement();
  return { left: clamped.left, top: clamped.top };
}

function savePosition(pos) {
  try {
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
  } catch {}
  try {
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ pillPos: pos });
    }
  } catch {}
}

function restorePosition() {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (raw) {
      const pos = JSON.parse(raw);
      if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
        applyPosition(pos.left, pos.top);
      }
    }
  } catch {}
  try {
    if (chrome.storage && chrome.storage.local) {
      chrome.storage.local.get("pillPos", (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const pos = res && res.pillPos;
        if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
          applyPosition(pos.left, pos.top);
        }
      });
    }
  } catch {}
  updateDrawerPlacement();
}

function announce() {
  window.postMessage({ type: "CHALDEA_BRIDGE_READY", enabled: Boolean(state.bridgeEnabled) }, "*");
}

function mountPill() {
  if (pillEls || !document.body) return;
  const host = document.createElement("div");
  host.id = "chaldea-gemini-bridge-host";
  host.style.cssText = "position:fixed;top:10px;right:12px;z-index:999999;font-family:'Segoe UI',system-ui,sans-serif;";
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      .wrap { position:relative; user-select:none; }
      .pill {
        display:flex; align-items:center; gap:7px; padding:5px 11px;
        border-radius:999px; font-size:11.5px; line-height:1;
        color:#e2e8f0; background:rgba(15,23,42,0.82);
        border:1px solid rgba(148,163,184,0.28);
        backdrop-filter:blur(8px); cursor:grab; touch-action:none;
        box-shadow:0 4px 14px rgba(0,0,0,0.35);
        transition:border-color .18s, background .18s;
      }
      .pill:hover { border-color:rgba(125,211,252,0.65); background:rgba(15,23,42,0.95); }
      .pill.dragging { cursor:grabbing; transition:none; border-color:rgba(125,211,252,0.85); }
      .dot { width:7px; height:7px; border-radius:50%; background:#22c55e; flex-shrink:0; }
      .dot.busy { background:#38bdf8; box-shadow:0 0 8px #38bdf8; }
      .dot.warn { background:#f59e0b; box-shadow:0 0 6px #f59e0b; }
      .dot.err { background:#ef4444; box-shadow:0 0 8px #ef4444; }
      .dot.off { background:#64748b; }
      .drawer {
        position:absolute; top:calc(100% + 6px); right:0; left:auto; bottom:auto;
        width:238px; padding:10px; border-radius:10px;
        background:rgba(15,23,42,0.94); border:1px solid rgba(148,163,184,0.28);
        backdrop-filter:blur(10px); color:#e2e8f0;
        box-shadow:0 10px 26px rgba(0,0,0,0.45);
        display:none; flex-direction:column; gap:7px; font-size:11.5px;
      }
      .drawer.align-left { left:0; right:auto; }
      .drawer.align-right { right:0; left:auto; }
      .drawer.place-top { bottom:calc(100% + 6px); top:auto; }
      .drawer.place-bottom { top:calc(100% + 6px); bottom:auto; }
      .drawer.open { display:flex; }
      .msg { color:#cbd5e1; line-height:1.45; word-break:break-word; }
      .meta { color:#94a3b8; font-size:10.5px; display:flex; justify-content:space-between; }
      .btns { display:grid; grid-template-columns:1fr 1fr; gap:5px; margin-top:2px; }
      button {
        padding:6px 6px; border-radius:6px; font-size:11px; cursor:pointer;
        border:1px solid rgba(148,163,184,0.28); background:#1e293b; color:#f1f5f9;
      }
      button:hover { background:#334155; }
      button.primary { background:#0369a1; border-color:#0284c7; grid-column:span 2; }
      button.primary:hover { background:#0284c7; }
    </style>
    <div class="wrap">
      <div class="pill" id="pill" title="点击展开面板，按住拖动位置">
        <img id="logo" alt="" draggable="false" style="width:14px;height:14px;flex-shrink:0;display:block;pointer-events:none;" />
        <span class="dot" id="dot"></span>
        <span id="label">Gemini · 0/20</span>
      </div>
      <div class="drawer" id="drawer">
        <div class="meta">
          <span id="meta-mode">全自动 · 外部Skill</span>
          <span id="meta-turn">0 / 20 轮</span>
        </div>
        <div class="msg" id="msg">Gemini 网页桥接就绪</div>
        <div class="btns">
          <button class="primary" id="btn-grab">抓最新回复重提交（零重发）</button>
          <button id="btn-resend" style="grid-column:span 2;">重发本轮 / 发送首幕</button>
          <button id="btn-focus">切去 Gemini</button>
          <button id="btn-new">换新对话续团</button>
          <button id="btn-auto" style="grid-column:span 2;">切换：全自动 / 半自动</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(host);
  const logoEl = shadow.getElementById("logo");
  if (logoEl && chrome.runtime && chrome.runtime.getURL) {
    logoEl.src = chrome.runtime.getURL("icons/logo.svg");
  }
  pillEls = {
    host,
    pill: shadow.getElementById("pill"),
    dot: shadow.getElementById("dot"),
    label: shadow.getElementById("label"),
    drawer: shadow.getElementById("drawer"),
    metaMode: shadow.getElementById("meta-mode"),
    metaTurn: shadow.getElementById("meta-turn"),
    msg: shadow.getElementById("msg"),
    btnGrab: shadow.getElementById("btn-grab"),
    btnResend: shadow.getElementById("btn-resend"),
    btnFocus: shadow.getElementById("btn-focus"),
    btnNew: shadow.getElementById("btn-new"),
    btnAuto: shadow.getElementById("btn-auto"),
  };

  let dragging = false;
  let moved = false;
  let suppressClick = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;
  let activePointerId = null;

  pillEls.pill.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const rect = host.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    dragging = true;
    moved = false;
    activePointerId = e.pointerId;
    try {
      pillEls.pill.setPointerCapture(e.pointerId);
    } catch {}
  });

  pillEls.pill.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!moved && Math.hypot(dx, dy) <= 4) return;
    if (!moved) {
      moved = true;
      pillEls.pill.classList.add("dragging");
    }
    applyPosition(origLeft + dx, origTop + dy);
  });

  function finishDrag(e) {
    if (!dragging || e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
    try {
      pillEls.pill.releasePointerCapture(e.pointerId);
    } catch {}
    pillEls.pill.classList.remove("dragging");
    if (moved) {
      const rect = host.getBoundingClientRect();
      savePosition({ left: Math.round(rect.left), top: Math.round(rect.top) });
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
  }

  pillEls.pill.addEventListener("pointerup", finishDrag);
  pillEls.pill.addEventListener("pointercancel", finishDrag);

  pillEls.pill.addEventListener("click", () => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    state.expanded = !state.expanded;
    renderPill();
    updateDrawerPlacement();
  });
  pillEls.btnGrab.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "BRIDGE_GRAB_LATEST" });
  });
  pillEls.btnResend.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "BRIDGE_RESEND_LAST" });
  });
  pillEls.btnFocus.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "BRIDGE_FOCUS_GEMINI" });
  });
  pillEls.btnNew.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "BRIDGE_NEW_CHAT" });
  });
  pillEls.btnAuto.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "BRIDGE_SET_PREFS", autoSend: !state.autoSend });
  });

  window.addEventListener("resize", () => {
    if (host.style.left) {
      applyPosition(parseFloat(host.style.left), parseFloat(host.style.top));
    } else {
      updateDrawerPlacement();
    }
  });

  renderPill();
  restorePosition();
}

function renderPill() {
  if (!pillEls) return;
  let dotCls = "dot";
  let text = `Gemini · ${state.chatTurnCount}/20`;
  if (!state.bridgeEnabled) {
    dotCls += " off";
    text = "桥接已关闭";
  } else if (state.phase === "progress") {
    dotCls += " busy";
    const sec = state.startedAt ? Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000)) : 0;
    text = `等待 Gemini (${sec}s)`;
  } else if (state.phase === "waiting_manual") {
    dotCls += " warn";
    text = "待手动点发送";
  } else if (state.phase === "error") {
    dotCls += " err";
    text = "需处理 · 点我展开";
  } else if (state.rolloverSuggested) {
    dotCls += " warn";
    text = `建议换新对话 (${state.chatTurnCount}/20)`;
  }

  pillEls.dot.className = dotCls;
  pillEls.label.textContent = text;
  pillEls.metaMode.textContent = `${state.autoSend ? "全自动" : "半自动"} · ${state.useExternalSkill ? "外部Skill" : "内置SKILL"}`;
  pillEls.metaTurn.textContent = `${state.chatTurnCount} / 20 轮`;
  pillEls.msg.textContent = state.message || "Gemini 网页桥接就绪";
  pillEls.btnAuto.textContent = state.autoSend ? "当前全自动（点切半自动）" : "当前半自动（点切全自动）";
  pillEls.drawer.classList.toggle("open", state.expanded);
  if (state.expanded) {
    updateDrawerPlacement();
  }

  if (state.phase === "progress" && !tickTimer) {
    tickTimer = setInterval(renderPill, 1000);
  } else if (state.phase !== "progress" && tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function syncInitialPrefs() {
  chrome.runtime.sendMessage({ type: "BRIDGE_GET_STATUS" }, (st) => {
    if (chrome.runtime.lastError || !st) return;
    state.bridgeEnabled = Boolean(st.bridgeEnabled);
    state.autoSend = Boolean(st.autoSend);
    state.useExternalSkill = Boolean(st.useExternalSkill);
    state.skillName = String(st.skillName || "chaldea-director");
    state.chatTurnCount = Number(st.chatTurnCount || 0);
    state.rolloverSuggested = Boolean(st.rolloverSuggested);
    announce();
    mountPill();
    renderPill();
  });
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", syncInitialPrefs);
} else {
  syncInitialPrefs();
}

window.addEventListener("message", (ev) => {
  if (ev.source !== window || !ev.data || ev.data.type !== "CHALDEA_BRIDGE_DISPATCH") return;
  chrome.runtime.sendMessage(
    {
      type: "CHALDEA_BRIDGE_DISPATCH",
      eventName: ev.data.eventName || "player_action",
      text: ev.data.text || "",
    },
    (resp) => {
      if (chrome.runtime.lastError || (resp && resp.disabled)) {
        window.postMessage(
          { type: "CHALDEA_BRIDGE_FALLBACK", eventName: ev.data.eventName, text: ev.data.text },
          "*"
        );
      }
    }
  );
});

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "CHALDEA_BRIDGE_STATUS") {
    state.phase = msg.status === "done" ? "idle" : msg.status || "idle";
    state.message = msg.message || msg.receipt || state.message;
    if (msg.startedAt) state.startedAt = msg.startedAt;
    if (msg.status === "progress" && !state.startedAt) state.startedAt = Date.now();
    if (msg.status === "done") state.startedAt = 0;
    if (typeof msg.chatTurnCount === "number") state.chatTurnCount = msg.chatTurnCount;
    if (typeof msg.rolloverSuggested === "boolean") state.rolloverSuggested = msg.rolloverSuggested;
    if (msg.status === "error" || msg.status === "waiting_manual") {
      state.expanded = true;
    }
    mountPill();
    renderPill();
    window.postMessage(msg, "*");
  } else if (msg.type === "CHALDEA_BRIDGE_PREFS") {
    state.bridgeEnabled = Boolean(msg.bridgeEnabled);
    state.autoSend = Boolean(msg.autoSend);
    state.useExternalSkill = Boolean(msg.useExternalSkill);
    state.skillName = String(msg.skillName || "chaldea-director");
    state.chatTurnCount = Number(msg.chatTurnCount || 0);
    state.rolloverSuggested = Boolean(msg.rolloverSuggested);
    announce();
    mountPill();
    renderPill();
  }
});
