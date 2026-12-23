function applyStatus(st) {
  if (!st) return;
  document.getElementById("chk-enabled").checked = Boolean(st.bridgeEnabled);
  document.getElementById("chk-autosend").checked = Boolean(st.autoSend);
  document.getElementById("chk-skill").checked = Boolean(st.useExternalSkill);
  document.getElementById("inp-skill").value = String(st.skillName || "chaldea-director");

  const engOk = Boolean(st.engine && st.engine.ok);
  document.getElementById("dot-engine").className = "dot" + (engOk ? " ok" : "");
  document.getElementById("txt-engine").textContent = engOk
    ? `${st.engine.worldline || "在线"} · 第${st.engine.turn_no ?? 0}幕`
    : "未启动";

  const gOk = (st.geminiTabCount || 0) > 0;
  document.getElementById("dot-gemini").className = "dot" + (gOk ? " ok" : "");
  document.getElementById("txt-gemini").textContent = gOk
    ? `已就绪 (${st.geminiTabCount})`
    : "首次发言自动后台打开";

  const turns = Number(st.chatTurnCount || 0);
  document.getElementById("dot-turns").className = "dot " + (turns >= 20 ? "warn" : "ok");
  document.getElementById("txt-turns").textContent = turns >= 20 ? `${turns} / 20（建议换新）` : `${turns} / 20`;
}

function refresh() {
  chrome.runtime.sendMessage({ type: "POPUP_GET_STATUS" }, applyStatus);
}

function pushPrefs(patch) {
  chrome.runtime.sendMessage({ type: "POPUP_SET_PREFS", ...patch }, () => refresh());
}

document.getElementById("chk-enabled").addEventListener("change", (e) => pushPrefs({ bridgeEnabled: e.target.checked }));
document.getElementById("chk-autosend").addEventListener("change", (e) => pushPrefs({ autoSend: e.target.checked }));
document.getElementById("chk-skill").addEventListener("change", (e) => pushPrefs({ useExternalSkill: e.target.checked }));
document.getElementById("inp-skill").addEventListener("change", (e) => pushPrefs({ skillName: e.target.value }));

document.getElementById("btn-open-stage").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "POPUP_OPEN_STAGE" }, () => window.close());
});
document.getElementById("btn-focus-gemini").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "POPUP_FOCUS_GEMINI" }, () => window.close());
});
document.getElementById("btn-grab").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "POPUP_GRAB_LATEST" }, () => window.close());
});
document.getElementById("btn-new").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "POPUP_NEW_CHAT" }, () => window.close());
});

refresh();
