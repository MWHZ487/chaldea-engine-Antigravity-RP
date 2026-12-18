/**
 * Chaldea Engine · V0.1 沉浸舞台主控
 * 负责：SSE 事件监听、小说/ADV/演出三模式渲染、HUD 弹窗、令咒与创世读条联动
 */

import { createGenesisLoader } from "./vfx/genesis_loader.js";
import { playCommandSealVfx, renderSealPicker } from "./vfx/command_seal.js";

const STORAGE_KEY = "chaldea_stage_prefs_v1";
const BODY_PART_LABELS = {
  head: "头部",
  chest: "胸 / 灵核",
  left_arm: "左臂",
  right_arm: "右臂",
  legs: "双腿",
  feet: "双足",
  attire: "衣装"
};

const GenesisLoader = createGenesisLoader();

// 本地偏好设置
const prefs = loadPrefs();

// 运行时舞台状态（仅只读镜像，真值在后端 data/state.json）
const stageState = {
  phase: "ACTIVE",
  turnNo: 0,
  location: "",
  timeSlot: "",
  commandSeals: 3,
  sealStyle: prefs.sealStyle || "fujimaru",
  sealArmed: false,
  sealIntent: null,
  commandLog: [],
  bodyStatus: {},
  turns: []
};

// ADV 模式逐段播放指针
const advCursor = {
  segments: [],
  index: 0,
  typingTimer: null,
  isTyping: false,
  fullText: ""
};

let toastTimer = null;

// DOM 引用
const bgImgEl = document.getElementById("stage-bg-image");
const portraitImgEl = document.getElementById("portrait-img");
const novelEmptyEl = document.getElementById("novel-empty");
const novelStreamEl = document.getElementById("novel-stream");
const novelContainerEl = document.getElementById("novel-container");
const advBoxEl = document.getElementById("adv-box");
const advSpeakerEl = document.getElementById("adv-speaker");
const advTextEl = document.getElementById("adv-text");
const advProgressEl = document.getElementById("adv-progress");
const hudSealBtn = document.getElementById("hud-seal-btn");
const hudSealLabelEl = document.getElementById("hud-seal-label");
const hudSealCountEl = document.getElementById("hud-seal-count");
const sealIntentBarEl = document.getElementById("seal-intent-bar");
const statusMetaEl = document.getElementById("status-meta");
const statusBodyListEl = document.getElementById("status-body-list");
const statusCommandLogEl = document.getElementById("status-command-log");
const statusCommandLogListEl = document.getElementById("status-command-log-list");
const sseStatusLabelEl = document.getElementById("sse-status-label");
const interceptToastEl = document.getElementById("intercept-toast");

let sealArmPending = false;

/* =====================================================================
   偏好设置与模式切换
   ===================================================================== */
function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { mode: "novel", typewriterSpeed: 26, sealStyle: "fujimaru" };
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch { /* ignore */ }
}

function applyMode(mode) {
  const valid = ["novel", "adv", "battle"].includes(mode) ? mode : "novel";
  prefs.mode = valid;
  document.body.dataset.mode = valid;
  document.querySelectorAll("#mode-switch .seg-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === valid);
  });
  savePrefs();
  if (valid !== "novel" && advCursor.segments.length > 0) {
    renderAdvSegment(advCursor.index, false);
  }
}

/* =====================================================================
   画面与立绘更新
   ===================================================================== */
function setBackground(bgPath) {
  if (!bgPath) return;
  const url = bgPath.startsWith("http") || bgPath.startsWith("/") ? bgPath : `/asset/background/${bgPath}`;
  bgImgEl.style.backgroundImage = `url("${url}")`;
  bgImgEl.classList.add("loaded");
}

function setPortrait(portrait) {
  if (!portrait || !portrait.entity) {
    portraitImgEl.classList.remove("visible");
    return;
  }
  const emotion = portrait.emotion || "default";
  const url = portrait.url || `/asset/portraits/${portrait.entity}_${emotion}.png`;
  portraitImgEl.onerror = () => portraitImgEl.classList.remove("visible");
  portraitImgEl.onload = () => portraitImgEl.classList.add("visible");
  portraitImgEl.src = url;
}

/* =====================================================================
   场景渲染（Novel 纵向追加 + ADV/Battle 逐段播放）
   ===================================================================== */
function handleSceneEvent(payload) {
  if (!payload || !Array.isArray(payload.segments)) return;

  stageState.turns.push(payload);
  if (payload.turn_no != null) stageState.turnNo = payload.turn_no;
  if (payload.location) stageState.location = payload.location;
  if (payload.time_slot) stageState.timeSlot = payload.time_slot;
  if (payload.bg) setBackground(payload.bg);

  // 更新最新立绘
  const lastPortraitSeg = [...payload.segments].reverse().find(s => s.portrait);
  if (lastPortraitSeg) setPortrait(lastPortraitSeg.portrait);

  // 1. 渲染小说模式块
  novelEmptyEl.style.display = "none";
  const block = document.createElement("article");
  block.className = "turn-block";

  const header = document.createElement("div");
  header.className = "turn-header";
  const actText = payload.turn_no != null ? `第 ${payload.turn_no} 幕` : "SCENE";
  const metaParts = [actText, payload.location, payload.time_slot].filter(Boolean);
  header.textContent = metaParts.join(" · ");
  block.appendChild(header);

  for (const seg of payload.segments) {
    const p = document.createElement("p");
    p.className = `seg-item seg-${seg.type || "narration"}${seg.is_flashback ? " is-flashback" : ""}`;
    if (seg.type === "dialogue" && seg.speaker) {
      const sp = document.createElement("span");
      sp.className = "seg-speaker";
      sp.textContent = seg.speaker;
      p.appendChild(sp);
    }
    p.appendChild(document.createTextNode(seg.text || ""));
    block.appendChild(p);
  }

  novelStreamEl.appendChild(block);
  novelContainerEl.scrollTo({ top: novelContainerEl.scrollHeight, behavior: "smooth" });

  // 2. 更新 ADV / Battle 播放队列
  advCursor.segments = payload.segments;
  advCursor.index = 0;
  renderAdvSegment(0, true);
}

function renderAdvSegment(idx, animate = true) {
  clearInterval(advCursor.typingTimer);
  advCursor.isTyping = false;

  const seg = advCursor.segments[idx];
  if (!seg) return;

  if (seg.portrait) setPortrait(seg.portrait);

  advSpeakerEl.textContent = seg.type === "dialogue" ? (seg.speaker || "") : "";
  advTextEl.className = "adv-text"
    + (seg.type === "thought" ? " is-thought" : "")
    + (seg.is_flashback ? " is-flashback" : "");
  advProgressEl.textContent = `${idx + 1} / ${advCursor.segments.length}`;

  const text = seg.text || "";
  advCursor.fullText = text;

  const speed = Number(prefs.typewriterSpeed) || 0;
  if (!animate || speed <= 0 || prefs.mode === "battle") {
    advTextEl.textContent = text;
    return;
  }

  const chars = typeof Intl !== "undefined" && Intl.Segmenter
    ? Array.from(new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text), s => s.segment)
    : Array.from(text);

  advTextEl.textContent = "";
  advCursor.isTyping = true;
  let pos = 0;
  advCursor.typingTimer = setInterval(() => {
    advTextEl.textContent += chars[pos++];
    if (pos >= chars.length) {
      clearInterval(advCursor.typingTimer);
      advCursor.isTyping = false;
    }
  }, speed);
}

advBoxEl.addEventListener("click", () => {
  if (advCursor.isTyping) {
    clearInterval(advCursor.typingTimer);
    advCursor.isTyping = false;
    advTextEl.textContent = advCursor.fullText;
    return;
  }
  if (advCursor.index + 1 < advCursor.segments.length) {
    advCursor.index += 1;
    renderAdvSegment(advCursor.index, true);
  }
});

/* =====================================================================
   状态同步与体况渲染
   ===================================================================== */
function applyStatePatch(data) {
  if (!data || typeof data !== "object") return;
  if (data.phase) stageState.phase = data.phase;
  if (data.glo_turn != null) stageState.turnNo = data.glo_turn;
  if (data.turn_no != null) stageState.turnNo = data.turn_no;
  if (data.glo_location != null) stageState.location = data.glo_location;
  if (data.glo_time != null) stageState.timeSlot = data.glo_time;
  if (data.command_seals != null) {
    stageState.commandSeals = Math.max(0, Math.min(3, Number(data.command_seals)));
    if (stageState.commandSeals === 0) {
      stageState.sealArmed = false;
      stageState.sealIntent = null;
    }
  }
  if (typeof data.seal_armed === "boolean") {
    stageState.sealArmed = stageState.commandSeals > 0 ? data.seal_armed : false;
    if (!stageState.sealArmed) stageState.sealIntent = null;
  }
  if ("seal_intent" in data) {
    stageState.sealIntent = stageState.sealArmed ? (data.seal_intent || null) : null;
  }
  if (Array.isArray(data.command_log)) {
    stageState.commandLog = data.command_log;
  }
  if (data.seal_style) {
    stageState.sealStyle = data.seal_style;
    prefs.sealStyle = data.seal_style;
    savePrefs();
  }
  if (data.body_status && typeof data.body_status === "object") {
    stageState.bodyStatus = data.body_status;
  }
  renderHudAndStatus();
}

const SEAL_INTENT_LABELS = {
  command: "绝对命令",
  boost: "强行强化",
  save: "紧急保命"
};

function renderSealHud() {
  const isEmpty = stageState.commandSeals <= 0;
  const isArmed = !isEmpty && stageState.sealArmed;

  hudSealCountEl.textContent = String(stageState.commandSeals);
  hudSealBtn.disabled = isEmpty;
  hudSealBtn.classList.toggle("is-empty", isEmpty);
  hudSealBtn.classList.toggle("is-armed", isArmed);
  hudSealBtn.setAttribute("aria-pressed", String(isArmed));

  if (isEmpty) {
    hudSealLabelEl.textContent = "令咒已尽";
    hudSealBtn.title = "令咒已全部消耗（无保险状态）";
  } else if (isArmed) {
    const intentSuffix = stageState.sealIntent && SEAL_INTENT_LABELS[stageState.sealIntent]
      ? `·${SEAL_INTENT_LABELS[stageState.sealIntent]}`
      : "";
    hudSealLabelEl.textContent = `待命${intentSuffix}`;
    hudSealBtn.title = "令咒待命中：将在下一轮发送时随后端结算扣减一划（再次点击可取消待命）";
  } else {
    hudSealLabelEl.textContent = "令咒";
    hudSealBtn.title = "点击点亮令咒待命开关（仅待命，不立即扣减）";
  }

  sealIntentBarEl.hidden = !isArmed;
  sealIntentBarEl.querySelectorAll(".seal-intent-chip").forEach(chip => {
    chip.classList.toggle("active", isArmed && chip.dataset.intent === stageState.sealIntent);
  });
}

function renderHudAndStatus() {
  renderSealHud();

  const metaParts = [
    `PHASE: ${stageState.phase}`,
    `TURN: ${stageState.turnNo}`,
    stageState.location || "未知地点",
    stageState.timeSlot || "未知时段",
    `令咒: ${stageState.commandSeals}/3${stageState.sealArmed ? " (待命)" : ""}`
  ];
  statusMetaEl.textContent = metaParts.join("  //  ");

  const entries = Object.entries(stageState.bodyStatus || {});
  if (entries.length === 0) {
    statusBodyListEl.innerHTML = `<p class="muted-note">暂无角色体况数据。</p>`;
  } else {
    statusBodyListEl.innerHTML = "";
    for (const [charId, parts] of entries) {
      const card = document.createElement("div");
      card.className = "char-body-card";

      const title = document.createElement("div");
      title.className = "char-body-title";
      title.textContent = charId;
      card.appendChild(title);

      const grid = document.createElement("div");
      grid.className = "body-parts-grid";
      for (const [k, label] of Object.entries(BODY_PART_LABELS)) {
        const val = (parts && parts[k]) || "完好";
        const item = document.createElement("div");
        item.className = "body-part-item" + (val !== "完好" ? " damaged" : "");
        item.innerHTML = `${label}：<span></span>`;
        item.querySelector("span").textContent = val;
        grid.appendChild(item);
      }
      card.appendChild(grid);
      statusBodyListEl.appendChild(card);
    }
  }

  // 令咒行使记录（只读）
  const logs = Array.isArray(stageState.commandLog) ? stageState.commandLog : [];
  if (logs.length === 0) {
    statusCommandLogEl.hidden = true;
    statusCommandLogListEl.innerHTML = "";
  } else {
    statusCommandLogEl.hidden = false;
    statusCommandLogListEl.innerHTML = "";
    for (const entry of logs) {
      const li = document.createElement("li");
      const turnTag = entry.turn_no != null ? `第 ${entry.turn_no} 幕` : "令咒";
      const intentTag = entry.intent && SEAL_INTENT_LABELS[entry.intent] ? ` [${SEAL_INTENT_LABELS[entry.intent]}]` : "";
      const summary = entry.summary || entry.chant || "（已行使）";
      li.textContent = `${turnTag}${intentTag} — ${summary}`;
      statusCommandLogListEl.appendChild(li);
    }
  }
}

/* =====================================================================
   信息迷雾瞬时拦截提示（不进历史回看）
   ===================================================================== */
function showInterceptToast(payload) {
  const actor = payload?.actor || "角色";
  const items = Array.isArray(payload?.unknown_items) ? payload.unknown_items.join("、") : "";
  const msg = payload?.message || `⚠ 信息迷雾拦截：${actor} 当前不知道 ${items || "该情报"}，本轮未推进。`;

  clearTimeout(toastTimer);
  interceptToastEl.textContent = msg;
  interceptToastEl.classList.add("visible");
  toastTimer = setTimeout(() => {
    interceptToastEl.classList.remove("visible");
  }, 5200);
}

/* =====================================================================
   VFX 事件分发
   ===================================================================== */
function handleVfxEvent(payload) {
  if (!payload) return;
  const vfxId = payload.vfx_id || payload.event_id;
  const params = payload.params || payload;
  if (vfxId === "command_seal") {
    const strokeIndex = params.strokeIndex ?? params.stroke_index ?? (4 - Math.max(1, stageState.commandSeals));
    const chant = typeof params.chant === "string" ? params.chant : "";
    playCommandSealVfx({
      style: params.style || stageState.sealStyle,
      strokeIndex,
      chant
    });
  }
}

/* =====================================================================
   SSE 后台协同事件流（/events）
   ===================================================================== */
function parseEventData(e) {
  try {
    return JSON.parse(e.data);
  } catch {
    return { raw: e.data };
  }
}

function connectSSE() {
  if (typeof EventSource === "undefined") {
    sseStatusLabelEl.textContent = "浏览器不支持 SSE";
    return;
  }

  const es = new EventSource("/events");

  es.onopen = () => {
    sseStatusLabelEl.textContent = "已连接";
  };

  es.onerror = () => {
    sseStatusLabelEl.textContent = "等待重连…";
  };

  // 创世协同读条 3 事件
  es.addEventListener("genesis_start", e => {
    const d = parseEventData(e);
    GenesisLoader.start({
      mode: d.mode || "summon",
      worldline: d.worldline || "CHALDEA ENGINE // GENESIS",
      bgTextureUrl: d.bgTextureUrl || ""
    });
  });

  es.addEventListener("genesis_progress", e => {
    const d = parseEventData(e);
    GenesisLoader.setProgress(d.percent, d.phase, d.log);
  });

  es.addEventListener("genesis_complete", e => {
    const d = parseEventData(e);
    GenesisLoader.finish({
      title: d.title,
      log: d.log
    });
  });

  // 常规跑团事件
  es.addEventListener("scene", e => handleSceneEvent(parseEventData(e)));
  es.addEventListener("state", e => applyStatePatch(parseEventData(e)));
  es.addEventListener("vfx", e => handleVfxEvent(parseEventData(e)));
  es.addEventListener("intercept", e => showInterceptToast(parseEventData(e)));
}

async function fetchInitialState() {
  try {
    const res = await fetch("/api/state");
    if (res.ok) {
      applyStatePatch(await res.json());
    }
  } catch {
    // 后端尚未启动时静默忽略
  }
}

/* =====================================================================
   HUD 弹窗交互
   ===================================================================== */
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.hidden = false;
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.hidden = true;
}

async function setSealArmState(armed, intent = null) {
  if (sealArmPending) return;
  if (armed && stageState.commandSeals <= 0) return;

  const payload = { armed: Boolean(armed) };
  if (payload.armed && intent) {
    payload.intent = intent;
  } else {
    payload.intent = null;
  }

  sealArmPending = true;
  try {
    const res = await fetch("/api/seal/arm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const data = await res.json();
      // 后端返回权威状态（不扣减划数）
      applyStatePatch({
        command_seals: data.command_seals ?? stageState.commandSeals,
        seal_armed: data.seal_armed ?? payload.armed,
        seal_intent: "seal_intent" in data ? data.seal_intent : payload.intent
      });
    }
  } catch {
    // 后端未启动时仅允许本地切换待命 UI 预览（绝不扣减 commandSeals）
    applyStatePatch({
      seal_armed: payload.armed,
      seal_intent: payload.intent
    });
  } finally {
    sealArmPending = false;
  }
}

hudSealBtn.addEventListener("click", () => {
  if (stageState.commandSeals <= 0) return;
  const nextArmed = !stageState.sealArmed;
  setSealArmState(nextArmed, nextArmed ? stageState.sealIntent : null);
});

sealIntentBarEl.querySelectorAll(".seal-intent-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    if (!stageState.sealArmed || stageState.commandSeals <= 0) return;
    const clickedIntent = chip.dataset.intent;
    const nextIntent = stageState.sealIntent === clickedIntent ? null : clickedIntent;
    setSealArmState(true, nextIntent);
  });
});

document.getElementById("hud-status-btn").addEventListener("click", () => {
  renderHudAndStatus();
  openModal("modal-status");
});
document.getElementById("hud-settings-btn").addEventListener("click", () => openModal("modal-settings"));

document.querySelectorAll("[data-close]").forEach(btn => {
  btn.addEventListener("click", () => closeModal(btn.dataset.close));
});
document.querySelectorAll(".modal-backdrop").forEach(bd => {
  bd.addEventListener("click", e => {
    if (e.target === bd) bd.hidden = true;
  });
});

// 设置面板控件
document.querySelectorAll("#mode-switch .seg-btn").forEach(btn => {
  btn.addEventListener("click", () => applyMode(btn.dataset.mode));
});

const speedSlider = document.getElementById("typewriter-speed");
const speedValEl = document.getElementById("speed-val");
speedSlider.value = String(prefs.typewriterSpeed);
speedValEl.textContent = String(prefs.typewriterSpeed);
speedSlider.addEventListener("input", () => {
  prefs.typewriterSpeed = Number(speedSlider.value);
  speedValEl.textContent = speedSlider.value;
  savePrefs();
});

renderSealPicker(document.getElementById("settings-seal-picker"), stageState.sealStyle, selected => {
  stageState.sealStyle = selected;
  prefs.sealStyle = selected;
  savePrefs();
});

/* =====================================================================
   启动与控制台调试接口（后端未就绪时也可直接预览）
   ===================================================================== */
applyMode(prefs.mode);
renderHudAndStatus();
fetchInitialState();
connectSSE();

window.ChaldeaStage = {
  genesis: GenesisLoader,
  armSeal: (armed = true, intent = null) => setSealArmState(armed, intent),
  playSeal: (strokeIndex = 1, chant = "") =>
    playCommandSealVfx({ style: stageState.sealStyle, strokeIndex, chant }),
  pushScene: handleSceneEvent,
  updateState: applyStatePatch,
  showIntercept: showInterceptToast
};
