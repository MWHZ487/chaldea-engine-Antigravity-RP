/* Chaldea Engine · Gemini 网页版桥接 v2 Service Worker（显式状态机 + 防风控节流阀） */
const ENGINE_BASE = "http://127.0.0.1:8765";
const GEMINI_URL = "https://gemini.google.com/app";
const MAX_FOLLOWUP_ROUNDS = 1; // 仅真正的 need_tools 允许补发 1 次
const MIN_SEND_GAP_MS = 4000;  // 两次发送最小硬冷却 4 秒
const ROLLOVER_HINT_TURNS = 20;
const JOB_STALE_MS = 190000;

const DEFAULT_PREFS = {
  bridgeEnabled: true,
  autoSend: true,
  useExternalSkill: true,
  skillName: "chaldea-director",
  chatTurnCount: 0,
};

async function getPrefs() {
  return chrome.storage.local.get(DEFAULT_PREFS);
}

async function setPrefs(patch) {
  await chrome.storage.local.set(patch);
  const next = await getPrefs();
  await broadcastPrefsToStageTabs(next);
  return next;
}

async function getSessionState() {
  return chrome.storage.session.get({ activeJob: null, lastSendAt: 0, lastDispatch: null });
}

async function setActiveJob(job) {
  await chrome.storage.session.set({ activeJob: job });
}

async function setLastDispatch(item) {
  await chrome.storage.session.set({ lastDispatch: item });
}

async function markSentNow() {
  await chrome.storage.session.set({ lastSendAt: Date.now() });
}

async function waitForSendCooldown(stageTabId, eventName) {
  const { lastSendAt } = await getSessionState();
  const waitMs = MIN_SEND_GAP_MS - (Date.now() - Number(lastSendAt || 0));
  if (waitMs > 0) {
    sendToStageTab(stageTabId, {
      status: "progress",
      eventName,
      message: `防风控节流冷却中（${(waitMs / 1000).toFixed(1)}s）……`,
    });
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

async function waitForTabComplete(tabId, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(onUpd);
      resolve();
    }, timeoutMs);
    function onUpd(id, info) {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(onUpd);
        setTimeout(resolve, 1200);
      }
    }
    chrome.tabs.onUpdated.addListener(onUpd);
  });
}

async function ensureGeminiTab(makeActive = false) {
  const tabs = await chrome.tabs.query({ url: "https://gemini.google.com/*" });
  if (tabs && tabs.length > 0) {
    if (makeActive) {
      await chrome.tabs.update(tabs[0].id, { active: true });
    }
    return tabs[0];
  }
  const created = await chrome.tabs.create({ url: GEMINI_URL, active: makeActive });
  await waitForTabComplete(created.id);
  return created;
}

function sendToStageTab(tabId, payload) {
  if (!tabId) return;
  chrome.tabs.sendMessage(tabId, { type: "CHALDEA_BRIDGE_STATUS", ...payload }).catch(() => {});
}

async function broadcastToStageTabs(msg) {
  const stageTabs = await chrome.tabs.query({ url: ["http://127.0.0.1:8765/*", "http://localhost:8765/*"] });
  for (const t of stageTabs || []) {
    chrome.tabs.sendMessage(t.id, msg).catch(() => {});
  }
}

async function broadcastPrefsToStageTabs(prefs) {
  await broadcastToStageTabs({
    type: "CHALDEA_BRIDGE_PREFS",
    bridgeEnabled: Boolean(prefs.bridgeEnabled),
    autoSend: Boolean(prefs.autoSend),
    useExternalSkill: Boolean(prefs.useExternalSkill),
    skillName: String(prefs.skillName || "chaldea-director"),
    chatTurnCount: Number(prefs.chatTurnCount || 0),
    rolloverSuggested: Number(prefs.chatTurnCount || 0) >= ROLLOVER_HINT_TURNS,
  });
}

async function pingGeminiTab(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, { type: "GEMINI_PING" }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.ok) {
        resolve(false);
        return;
      }
      resolve(true);
    });
  });
}

async function ensureGeminiContentScript(tabId) {
  if (await pingGeminiTab(tabId)) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["gemini_content.js"],
  });
  await new Promise((r) => setTimeout(r, 250));
  if (!(await pingGeminiTab(tabId))) {
    throw new Error("无法注入或连接 Gemini 内容脚本，请刷新 Gemini 标签页后重试");
  }
}

async function dispatchPromptToGemini(geminiTabId, turnToken, promptText, autoSend) {
  await ensureGeminiContentScript(geminiTabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(
      geminiTabId,
      { type: "GEMINI_START_TURN", turnToken, prompt: promptText, autoSend: Boolean(autoSend) },
      (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          reject(
            new Error(
              (chrome.runtime.lastError && chrome.runtime.lastError.message) ||
                "无法连接后台 Gemini 标签页，请刷新该页面后重试"
            )
          );
          return;
        }
        resolve();
      }
    );
  });
}

async function grabLatestFromGeminiTab(geminiTabId) {
  await ensureGeminiContentScript(geminiTabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(geminiTabId, { type: "GEMINI_GRAB_LATEST" }, (resp) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message || "无法连接 Gemini 标签页，请刷新该页面"));
        return;
      }
      if (!resp || !resp.ok) {
        reject(new Error((resp && resp.error) || "未在 Gemini 页面找到可提交的回复"));
        return;
      }
      resolve(String(resp.reply || ""));
    });
  });
}

async function startBridgeTurn(stageTabId, eventName, playerText) {
  await setLastDispatch({ eventName, playerText });
  const { activeJob } = await getSessionState();
  if (activeJob && Date.now() - Number(activeJob.startedAt || 0) < JOB_STALE_MS) {
    sendToStageTab(stageTabId, {
      status: "error",
      eventName,
      message: "上一轮仍在处理中；若网页端已生成完毕，可点胶囊「抓最新回复重提交」。",
    });
    return;
  }

  const prefs = await getPrefs();
  try {
    sendToStageTab(stageTabId, {
      status: "progress",
      eventName,
      message: "正在打包黑盒上下文并连接后台 Gemini 标签页……",
    });

    const prepRes = await fetch(`${ENGINE_BASE}/api/web_bridge/prepare_turn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: eventName,
        player_text: playerText,
        force_full: eventName === "genesis_complete",
        use_external_skill: Boolean(prefs.useExternalSkill),
        skill_name: String(prefs.skillName || "chaldea-director"),
      }),
    });
    const prepData = await prepRes.json();
    if (!prepRes.ok || !prepData.ok || !prepData.prompt) {
      throw new Error(prepData.error || "本地引擎打包回合失败");
    }

    await waitForSendCooldown(stageTabId, eventName);

    const gTab = await ensureGeminiTab(false);
    const turnToken = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setActiveJob({
      turnToken,
      stageTabId,
      geminiTabId: gTab.id,
      eventName,
      playerText,
      round: 1,
      startedAt: Date.now(),
    });
    await markSentNow();

    sendToStageTab(stageTabId, {
      status: "progress",
      eventName,
      startedAt: Date.now(),
      message: prefs.autoSend
        ? "已发送至后台 Gemini 网页端 · 正在等待生成……"
        : "正在填入后台 Gemini 输入框（半自动模式）……",
    });
    await dispatchPromptToGemini(gTab.id, turnToken, prepData.prompt, prefs.autoSend);
  } catch (err) {
    await setActiveJob(null);
    sendToStageTab(stageTabId, {
      status: "error",
      eventName,
      message: `Gemini 网页桥接中断：${err.message || err}`,
    });
  }
}

async function submitRawReplyToEngine({ stageTabId, geminiTabId, eventName, playerText, rawReply, round, allowFollowup }) {
  const prefs = await getPrefs();
  sendToStageTab(stageTabId, {
    status: "progress",
    eventName,
    message: "已收到回复 · 正在由本地黑盒验收落盘……",
  });

  const subRes = await fetch(`${ENGINE_BASE}/api/web_bridge/submit_reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: eventName,
      player_text: playerText,
      raw_reply: String(rawReply || ""),
      use_external_skill: Boolean(prefs.useExternalSkill),
      skill_name: String(prefs.skillName || "chaldea-director"),
    }),
  });
  const subData = await subRes.json();

  if (subData.status === "committed" && subData.ok) {
    await setActiveJob(null);
    const nextCount = Number(prefs.chatTurnCount || 0) + 1;
    await setPrefs({ chatTurnCount: nextCount });
    sendToStageTab(stageTabId, {
      status: "done",
      eventName,
      receipt: subData.receipt || "",
      chatTurnCount: nextCount,
      rolloverSuggested: nextCount >= ROLLOVER_HINT_TURNS,
    });
    return { ok: true, receipt: subData.receipt || "" };
  }

  // 严格只允许真正的 need_tools 回填 1 次；绝不对 rejected 自动重发
  if (allowFollowup && subData.status === "need_followup" && subData.followup_prompt && round <= MAX_FOLLOWUP_ROUNDS) {
    await waitForSendCooldown(stageTabId, eventName);
    const nextRound = round + 1;
    const nextToken = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setActiveJob({
      turnToken: nextToken,
      stageTabId,
      geminiTabId,
      eventName,
      playerText,
      round: nextRound,
      startedAt: Date.now(),
    });
    await markSentNow();
    sendToStageTab(stageTabId, {
      status: "progress",
      eventName,
      startedAt: Date.now(),
      message: prefs.autoSend
        ? `已算出黑盒结果，正在回填给后台 Gemini（第 ${nextRound} 步）……`
        : "已将黑盒结果填入 Gemini 输入框，请切过去点发送……",
    });
    await dispatchPromptToGemini(geminiTabId, nextToken, subData.followup_prompt, prefs.autoSend);
    return { ok: true, followup: true };
  }

  throw new Error(subData.error || JSON.stringify(subData.errors || "落盘校验失败"));
}

async function handleGeminiTurnReply(msg) {
  const { activeJob } = await getSessionState();
  if (!activeJob || (msg.turnToken && activeJob.turnToken !== msg.turnToken)) return;

  try {
    if (!msg.ok) {
      throw new Error(msg.error || "Gemini 网页端未返回有效内容");
    }
    await submitRawReplyToEngine({
      stageTabId: activeJob.stageTabId,
      geminiTabId: activeJob.geminiTabId,
      eventName: activeJob.eventName,
      playerText: activeJob.playerText,
      rawReply: msg.reply,
      round: activeJob.round || 1,
      allowFollowup: true,
    });
  } catch (err) {
    await setActiveJob(null);
    sendToStageTab(activeJob.stageTabId, {
      status: "error",
      eventName: activeJob.eventName,
      message: `桥接未落盘：${err.message || err}（已保留网页回复，排查后可点「抓最新回复重提交」）`,
    });
  }
}

async function handleGrabLatest(senderTabId) {
  const stageTabs = await chrome.tabs.query({ url: ["http://127.0.0.1:8765/*", "http://localhost:8765/*"] });
  const targetStageId = senderTabId || (stageTabs && stageTabs[0] ? stageTabs[0].id : null);
  const { activeJob } = await getSessionState();
  const eventName = (activeJob && activeJob.eventName) || "player_action";
  const playerText = (activeJob && activeJob.playerText) || "";

  try {
    const gTab = await ensureGeminiTab(false);
    sendToStageTab(targetStageId, { status: "progress", eventName, message: "正在直接抓取 Gemini 页面最新回复（零重发）……" });
    const rawReply = await grabLatestFromGeminiTab(gTab.id);
    await submitRawReplyToEngine({
      stageTabId: targetStageId,
      geminiTabId: gTab.id,
      eventName,
      playerText,
      rawReply,
      round: (activeJob && activeJob.round) || 1,
      allowFollowup: true,
    });
    return { ok: true };
  } catch (err) {
    await setActiveJob(null);
    const errMsg = `重抓失败：${err.message || err}`;
    sendToStageTab(targetStageId, { status: "error", eventName, message: errMsg });
    return { ok: false, error: errMsg };
  }
}

async function handleNewChat(senderTabId) {
  const stageTabs = await chrome.tabs.query({ url: ["http://127.0.0.1:8765/*", "http://localhost:8765/*"] });
  const targetStageId = senderTabId || (stageTabs && stageTabs[0] ? stageTabs[0].id : null);
  try {
    await setActiveJob(null);
    const gTabs = await chrome.tabs.query({ url: "https://gemini.google.com/*" });
    if (gTabs && gTabs.length > 0) {
      const curUrl = String(gTabs[0].url || "").replace(/\/+$/, "");
      if (curUrl === GEMINI_URL) {
        await chrome.tabs.reload(gTabs[0].id);
      } else {
        await chrome.tabs.update(gTabs[0].id, { url: GEMINI_URL, active: false });
      }
      await waitForTabComplete(gTabs[0].id);
      await ensureGeminiContentScript(gTabs[0].id).catch(() => {});
    } else {
      const created = await ensureGeminiTab(false);
      await ensureGeminiContentScript(created.id).catch(() => {});
    }
    await fetch(`${ENGINE_BASE}/api/web_bridge/reset_context`, { method: "POST" }).catch(() => {});
    const prefs = await setPrefs({ chatTurnCount: 0 });
    const note = prefs.useExternalSkill
      ? `已在后台新开 Gemini 对话并重置档案缓存；若需调用 ${prefs.skillName} Skill，请切过去触发一次后继续。`
      : "已在后台新开 Gemini 对话并重置档案缓存，下一回合将自动补发完整规则与档案。";
    sendToStageTab(targetStageId, { status: "done", receipt: note, chatTurnCount: 0, rolloverSuggested: false });
    return { ok: true, message: note };
  } catch (err) {
    const errMsg = `新开对话失败：${err.message || err}`;
    sendToStageTab(targetStageId, { status: "error", message: errMsg });
    return { ok: false, error: errMsg };
  }
}

async function handleResendLast(senderTabId) {
  const stageTabs = await chrome.tabs.query({ url: ["http://127.0.0.1:8765/*", "http://localhost:8765/*"] });
  const targetStageId = senderTabId || (stageTabs && stageTabs[0] ? stageTabs[0].id : null);
  await setActiveJob(null);
  const { lastDispatch } = await getSessionState();
  let eventName = "";
  let playerText = "";
  if (lastDispatch && lastDispatch.eventName) {
    eventName = lastDispatch.eventName;
    playerText = lastDispatch.playerText || "";
  } else {
    const eng = await fetch(`${ENGINE_BASE}/api/web_bridge/status`).then((r) => r.json()).catch(() => ({ ok: false }));
    if (eng.ok && eng.phase === "ACTIVE" && Number(eng.turn_no || 0) === 0) {
      eventName = "genesis_complete";
      playerText = "开团：创世已完成，请严格按玩家设定直接写出第 1 幕（附带 3 项 choices 选项）并落账。";
    } else {
      sendToStageTab(targetStageId, {
        status: "error",
        message: "当前没有可重发的回合，请在舞台点击行动选项或输入行动。",
      });
      return { ok: false };
    }
  }
  await startBridgeTurn(targetStageId, eventName, playerText);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return false;
  const senderTabId = sender && sender.tab ? sender.tab.id : null;

  if (msg.type === "CHALDEA_BRIDGE_DISPATCH") {
    getPrefs().then((prefs) => {
      if (!prefs.bridgeEnabled) {
        sendResponse({ ok: false, disabled: true });
        return;
      }
      startBridgeTurn(senderTabId, msg.eventName || "player_action", msg.text || "");
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "GEMINI_WAITING_MANUAL_SEND") {
    getSessionState().then(({ activeJob }) => {
      if (!activeJob || (msg.turnToken && activeJob.turnToken !== msg.turnToken)) return;
      sendToStageTab(activeJob.stageTabId, {
        status: "waiting_manual",
        eventName: activeJob.eventName,
        message: msg.message || "半自动：提示词已填入后台 Gemini 输入框，请切过去点发送，回复完成后自动抓回落盘。",
      });
    });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "GEMINI_TURN_REPLY") {
    handleGeminiTurnReply(msg);
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "BRIDGE_GRAB_LATEST" || msg.type === "POPUP_GRAB_LATEST") {
    handleGrabLatest(senderTabId).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === "BRIDGE_RESEND_LAST" || msg.type === "POPUP_RESEND_LAST") {
    handleResendLast(senderTabId).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === "BRIDGE_NEW_CHAT" || msg.type === "POPUP_NEW_CHAT") {
    handleNewChat(senderTabId).then((res) => sendResponse(res));
    return true;
  }

  if (msg.type === "BRIDGE_GET_STATUS" || msg.type === "POPUP_GET_STATUS") {
    Promise.all([
      getPrefs(),
      getSessionState(),
      chrome.tabs.query({ url: "https://gemini.google.com/*" }),
      fetch(`${ENGINE_BASE}/api/web_bridge/status`).then((r) => r.json()).catch(() => ({ ok: false })),
    ]).then(([prefs, sess, gTabs, eng]) => {
      sendResponse({
        ...prefs,
        rolloverSuggested: Number(prefs.chatTurnCount || 0) >= ROLLOVER_HINT_TURNS,
        busy: Boolean(sess.activeJob && Date.now() - Number(sess.lastSendAt || 0) < JOB_STALE_MS),
        geminiTabCount: (gTabs || []).length,
        engine: eng,
      });
    });
    return true;
  }

  if (msg.type === "BRIDGE_SET_PREFS" || msg.type === "POPUP_SET_PREFS") {
    const patch = {};
    if (typeof msg.bridgeEnabled === "boolean") patch.bridgeEnabled = msg.bridgeEnabled;
    if (typeof msg.autoSend === "boolean") patch.autoSend = msg.autoSend;
    if (typeof msg.useExternalSkill === "boolean") patch.useExternalSkill = msg.useExternalSkill;
    if (typeof msg.skillName === "string") patch.skillName = msg.skillName.trim() || "chaldea-director";
    setPrefs(patch).then((next) => sendResponse({ ok: true, prefs: next }));
    return true;
  }

  if (msg.type === "BRIDGE_OPEN_STAGE" || msg.type === "POPUP_OPEN_STAGE") {
    (async () => {
      await ensureGeminiTab(false);
      const stageTabs = await chrome.tabs.query({ url: ["http://127.0.0.1:8765/*", "http://localhost:8765/*"] });
      if (stageTabs && stageTabs.length > 0) {
        await chrome.tabs.update(stageTabs[0].id, { active: true });
      } else {
        await chrome.tabs.create({ url: `${ENGINE_BASE}/`, active: true });
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === "BRIDGE_FOCUS_GEMINI" || msg.type === "POPUP_FOCUS_GEMINI") {
    ensureGeminiTab(true).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});
