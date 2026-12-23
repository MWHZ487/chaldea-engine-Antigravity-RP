/* Chaldea Engine · Gemini 网页版内容脚本 v2（异常早停 + 双模发送 + JSON 完成态检测 + 零重发重抓） */

(() => {
  if (window.__CHALDEA_GEMINI_CONTENT_V2__) return;
  window.__CHALDEA_GEMINI_CONTENT_V2__ = true;

function findInputEl() {
  const selectors = [
    'rich-textarea div[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    'div.ql-editor[contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"][aria-label*="Gemini"]',
    'textarea[aria-label]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.offsetParent !== null) return el;
  }
  return null;
}

async function waitForInputEl(timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const anomaly = detectAnomaly();
    if (anomaly) {
      throw new Error(anomaly.error || anomaly.code || "Gemini 页面异常");
    }
    const el = findInputEl();
    if (el) return el;
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

function findSendButton() {
  const selectors = [
    "button.send-button",
    'button[data-test-id="send-button"]',
    ".send-button-container button",
    'button[aria-label*="Send"]',
    'button[aria-label*="发送"]',
    'button[aria-label*="提交"]',
    'button[mattooltip*="Send"]',
    'button[mattooltip*="发送"]',
  ];
  for (const sel of selectors) {
    const btn = document.querySelector(sel);
    if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true" && btn.offsetParent !== null) {
      return btn;
    }
  }
  return null;
}

async function waitForSendButton(timeoutMs = 1500) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const btn = findSendButton();
    if (btn) return btn;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

function detectAnomaly() {
  const host = String(location.hostname || "").toLowerCase();
  if (host.includes("accounts.google.com")) {
    return { code: "LOGIN_REQUIRED", error: "Gemini 需要重新登录，请切到该标签页登录" };
  }
  const captchaSelectors = [
    'iframe[src*="recaptcha"]',
    'iframe[src*="turnstile"]',
    'iframe[src*="hcaptcha"]',
    ".g-recaptcha",
  ];
  for (const sel of captchaSelectors) {
    const el = document.querySelector(sel);
    if (el && el.offsetParent !== null) {
      return { code: "CAPTCHA_DETECTED", error: "检测到安全验证弹窗，请切到 Gemini 标签页手动完成" };
    }
  }
  const input = findInputEl();
  if (!input) {
    const loginBtn = Array.from(document.querySelectorAll("a, button")).find((el) => {
      const t = String(el.innerText || el.textContent || "").trim().toLowerCase();
      return el.offsetParent !== null && (t === "sign in" || t === "登录");
    });
    if (loginBtn) {
      return { code: "LOGIN_REQUIRED", error: "Gemini 当前未登录，请切到该标签页登录后重试" };
    }
  }
  return null;
}

function detectResponseErrorBanner(beforeRespCount) {
  const resps = Array.from(document.querySelectorAll("model-response"));
  if (resps.length <= beforeRespCount) return null;
  const latest = resps[resps.length - 1];
  const txt = String(latest.innerText || "").trim();
  if (!txt || txt.length > 260) return null;
  const lower = txt.toLowerCase();
  const errMarkers = [
    "something went wrong",
    "reached your limit",
    "please try again later",
    "出了点问题",
    "请求过多",
    "已达到上限",
    "暂时无法回答",
  ];
  if (errMarkers.some((m) => lower.includes(m) || txt.includes(m))) {
    return { code: "GEMINI_ERROR", error: `Gemini 网页端提示异常：${txt.slice(0, 80)}` };
  }
  return null;
}

function cleanJsonText(raw) {
  return String(raw || "").replace(/[\ufeff\u200b\u200c\u200d]/g, "").trim();
}

function tryExtractCompleteJson(raw) {
  const text = cleanJsonText(raw);
  if (!text) return null;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  const cand = text.slice(start, end + 1);
  for (const variant of [cand, cand.replace(/,\s*([}\]])/g, "$1")]) {
    try {
      const obj = JSON.parse(variant);
      if (
        obj &&
        typeof obj === "object" &&
        (obj.mode || obj.commit_turn || obj.segments || obj.calls || obj.matched_achievements)
      ) {
        return cand;
      }
    } catch {
      /* streaming or partial */
    }
  }
  return null;
}

function collectCandidateBlocks() {
  const blocks = [];
  const codeEls = Array.from(document.querySelectorAll("pre code, pre, code-block code"));
  for (const el of codeEls) {
    const t = String(el.innerText || el.textContent || "").trim();
    if (
      t.includes("{") &&
      (t.includes("commit_turn") ||
        t.includes("need_tools") ||
        t.includes("archive_campaign") ||
        t.includes("choices") ||
        t.includes("segments"))
    ) {
      blocks.push(t);
    }
  }
  const respEls = Array.from(document.querySelectorAll("model-response, message-content, .response-container"));
  for (const el of respEls) {
    const t = String(el.innerText || el.textContent || "").trim();
    if (t) blocks.push(t);
  }
  return blocks;
}

async function clickCodeToggleIfPresent() {
  const resps = Array.from(document.querySelectorAll("model-response"));
  const latest = resps.length > 0 ? resps[resps.length - 1] : document.body;
  if (!latest) return;
  const buttons = Array.from(latest.querySelectorAll("button, [role='tab']"));
  for (const b of buttons) {
    const label = String(b.innerText || b.textContent || "").trim();
    if (label === "代码" || label.toLowerCase() === "code") {
      if (b.getAttribute("aria-selected") !== "true") {
        b.click();
        await new Promise((r) => setTimeout(r, 300));
      }
      break;
    }
  }
}

function getLatestJsonSnapshot() {
  const blocks = collectCandidateBlocks();
  for (let i = blocks.length - 1; i >= 0; i--) {
    const valid = tryExtractCompleteJson(blocks[i]);
    if (valid) return valid;
  }
  return "";
}

function setInputText(el, text) {
  el.focus();
  if (el.classList) el.classList.remove("ql-blank");
  if (el.tagName === "TEXTAREA") {
    el.value = text;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  el.innerHTML = "";
  const lines = String(text).split("\n");
  for (const line of lines) {
    const p = document.createElement("p");
    p.textContent = line || "\u200B";
    el.appendChild(p);
  }
  el.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: true, inputType: "insertText", data: text }));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function setInputTextExecCommandFallback(el, text) {
  el.focus();
  if (el.classList) el.classList.remove("ql-blank");
  if (el.tagName === "TEXTAREA") {
    el.value = text;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  try {
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand("insertText", false, text);
  } catch {
    setInputText(el, text);
    return;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

async function runPromptAsync(turnToken, promptText, autoSend = true, timeoutMs = 180000) {
  try {
    const anomaly = detectAnomaly();
    if (anomaly) {
      chrome.runtime.sendMessage({ type: "GEMINI_TURN_REPLY", turnToken, ok: false, ...anomaly });
      return;
    }
    const input = await waitForInputEl(12000);
    if (!input) {
      throw new Error("未找到 Gemini 输入框（请确认后台标签页已登录 gemini.google.com）");
    }

    const beforeJson = getLatestJsonSnapshot();
    const beforeRespCount = document.querySelectorAll("model-response").length;

    setInputText(input, promptText);
    await new Promise((r) => setTimeout(r, 350));

    if (autoSend) {
      let sendBtn = await waitForSendButton(1200);
      if (!sendBtn) {
        setInputTextExecCommandFallback(input, promptText);
        sendBtn = await waitForSendButton(1500);
      }
      if (sendBtn) {
        sendBtn.click();
      } else {
        input.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
        );
      }
      await new Promise((r) => setTimeout(r, 1200));
      const stillInBox =
        String(input.innerText || input.value || "").trim().length >= Math.min(40, Math.floor(promptText.length * 0.5));
      const respGrew = document.querySelectorAll("model-response").length > beforeRespCount;
      if (stillInBox && !respGrew) {
        chrome.runtime.sendMessage({
          type: "GEMINI_WAITING_MANUAL_SEND",
          turnToken,
          message: "提示词已填入 Gemini 输入框但未触发自动发送，请切到 Gemini 标签页点一下发送，回复后会自动抓回落盘。",
        });
      }
    } else {
      chrome.runtime.sendMessage({ type: "GEMINI_WAITING_MANUAL_SEND", turnToken });
    }

    const start = Date.now();
    let seenValidJson = "";
    let validStableSince = 0;

    while (Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 700));
      const midAnomaly = detectAnomaly();
      if (midAnomaly) {
        chrome.runtime.sendMessage({ type: "GEMINI_TURN_REPLY", turnToken, ok: false, ...midAnomaly });
        return;
      }
      const errBanner = detectResponseErrorBanner(beforeRespCount);
      if (errBanner) {
        chrome.runtime.sendMessage({ type: "GEMINI_TURN_REPLY", turnToken, ok: false, ...errBanner });
        return;
      }
      await clickCodeToggleIfPresent();
      const curJson = getLatestJsonSnapshot();
      if (!curJson || curJson === beforeJson) {
        continue;
      }
      if (curJson !== seenValidJson) {
        seenValidJson = curJson;
        validStableSince = Date.now();
      } else if (Date.now() - validStableSince >= 1400) {
        chrome.runtime.sendMessage({
          type: "GEMINI_TURN_REPLY",
          turnToken,
          ok: true,
          reply: seenValidJson,
        });
        return;
      }
    }
    if (seenValidJson) {
      chrome.runtime.sendMessage({ type: "GEMINI_TURN_REPLY", turnToken, ok: true, reply: seenValidJson });
      return;
    }
    throw new Error("等待 Gemini 网页端输出完整 JSON 超时");
  } catch (err) {
    chrome.runtime.sendMessage({
      type: "GEMINI_TURN_REPLY",
      turnToken,
      ok: false,
      error: err.message || String(err),
    });
  }
}

async function grabLatestReply() {
  await clickCodeToggleIfPresent();
  const valid = getLatestJsonSnapshot();
  if (valid) return valid;
  const resps = Array.from(document.querySelectorAll("model-response"));
  if (resps.length > 0) {
    const raw = String(resps[resps.length - 1].innerText || "").trim();
    if (raw) return raw;
  }
  throw new Error("当前 Gemini 页面没有找到可抓取的回复");
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return false;
  if (msg.type === "GEMINI_PING") {
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "GEMINI_START_TURN") {
    sendResponse({ ok: true });
    runPromptAsync(msg.turnToken, msg.prompt, msg.autoSend !== false);
    return false;
  }
  if (msg.type === "GEMINI_GRAB_LATEST") {
    grabLatestReply()
      .then((reply) => sendResponse({ ok: true, reply }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }
  return false;
});
})();
