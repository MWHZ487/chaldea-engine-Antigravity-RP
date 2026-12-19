/**
 * Chaldea Engine · V0.1.5 双模式纯净舞台主控
 * - 苍蓝渐变侧栏菜单（阅读历史 / 存档 / 读档 / 环境设置 / 返回标题）
 * - 深海夜蓝菱形发光滑块环境设置（音量：背景音乐/音效；文字与自动阅读：速度预设/字间隔/文字淡入/自动阅读间隔）
 * - 书本统一入口：STATUS（状态/地图/用语辞典） / EXTRA（CG回想/音乐室/历代记录）
 * - 裸浮放大无框无数字令咒 + 回合内阻塞确认弹窗
 */

import { createGenesisLoader } from "./vfx/genesis_loader.js";
import { COMMAND_SEAL_STYLES, playCommandSealVfx } from "./vfx/command_seal.js";
import { createAudioPlayer } from "./audio_player.js";

const STORAGE_KEY = "chaldea_stage_prefs_v3";
const SLOTS_KEY = "chaldea_reader_slots_v1";

const BODY_PART_LABELS = {
  head: "头部",
  chest: "胸 / 灵核",
  left_arm: "左臂",
  right_arm: "右臂",
  legs: "双腿",
  feet: "双足",
  attire: "衣装"
};

const SEAL_DEFAULT_CHANTS = {
  command: "以令咒命之——",
  boost: "以令咒命之，解放全灵基之出力！",
  save: "以令咒命之，即刻脱离死地！"
};

let selectedSealModalIntent = "command";

const FUYUKI_NODE_POS = {
  ryudou_temple:     { x: 560, y: 78 },
  fuyuki_bridge:     { x: 350, y: 158 },
  shinto_park:       { x: 160, y: 205 },
  fuyuki_church:     { x: 245, y: 84 },
  tohsaka_residence: { x: 470, y: 248 },
  emiya_residence:   { x: 565, y: 266 }
};
const FUYUKI_EDGES = [
  ["shinto_park", "fuyuki_church"],
  ["shinto_park", "fuyuki_bridge"],
  ["fuyuki_church", "fuyuki_bridge"],
  ["fuyuki_bridge", "ryudou_temple"],
  ["fuyuki_bridge", "tohsaka_residence"],
  ["tohsaka_residence", "emiya_residence"],
  ["ryudou_temple", "emiya_residence"]
];

const GenesisLoader = createGenesisLoader();
const AudioPlayer = createAudioPlayer();
const prefs = loadPrefs();

const stageState = {
  phase: "GENESIS",
  worldline: "fsn_fuyuki",
  turnNo: 0,
  location: "",
  locationId: "",
  timeSlot: "",
  commandSeals: 3,
  sealStyle: prefs.sealStyle || "fujimaru",
  sealArmed: false,
  sealIntent: null,
  commandLog: [],
  bodyStatus: {},
  cgArchive: [],
  activeCgId: null,
  turns: [],
  locationsData: { nodes: [], current_location: "", current_time: "", worldline: "fsn_fuyuki" },
  archiveEntities: [],
  inventoryItems: [],
  audioLibrary: { tags_enum: [], bgm: [] },
  activeMusicTag: "",
  musicSearch: ""
};

const vnCursor = {
  segments: [],
  index: 0,
  typingTimer: null,
  autoTimer: null,
  isTyping: false,
  fullText: "",
  autoPlay: false
};

const sealConfirmState = { requestId: null, intent: null, timer: null, deadline: 0, totalMs: 60000 };
let toastTimer = null;
let sealArmPending = false;
let activeVfxCleanup = null;
let perfCount = 0;

// DOM 引用
const bgImgEl = document.getElementById("stage-bg-image");
const cgImgEl = document.getElementById("stage-cg-image");
const novelStreamEl = document.getElementById("novel-stream");
const novelContainerEl = document.getElementById("novel-container");
const vnOverlayEl = document.getElementById("vn-overlay");
const vnSpeakerEl = document.getElementById("vn-speaker");
const vnTextEl = document.getElementById("vn-text");
const vnCueEl = document.getElementById("vn-cue");

const hudSealBtn = document.getElementById("hud-seal-btn");
const hudSealSvgEl = document.getElementById("hud-seal-svg");
const modalSealSvgEl = document.getElementById("modal-seal-svg");
const sealChantInputEl = document.getElementById("seal-chant-input");
const sealExecuteBtn = document.getElementById("seal-execute-btn");

const sealConfirmCardEl = document.getElementById("seal-confirm-card");
const sealConfirmReasonEl = document.getElementById("seal-confirm-reason");
const sealConfirmTimerEl = document.getElementById("seal-confirm-timer");
const sealConfirmBarEl = document.getElementById("seal-confirm-bar");
const sealConfirmOkBtn = document.getElementById("seal-confirm-ok");
const sealConfirmCancelBtn = document.getElementById("seal-confirm-cancel");

const statusMetaEl = document.getElementById("status-meta");
const statusBodyListEl = document.getElementById("status-body-list");
const statusCommandLogEl = document.getElementById("status-command-log");
const statusCommandLogListEl = document.getElementById("status-command-log-list");
const mapCurrentBannerEl = document.getElementById("map-current-banner");
const fuyukiMapSvgEl = document.getElementById("fuyuki-map-svg");
const mapNodeListEl = document.getElementById("map-node-list");
const loreRevealedListEl = document.getElementById("lore-revealed-list");
const itemsListEl = document.getElementById("items-list");

const archiveCountBadgeEl = document.getElementById("archive-count-badge");
const cgArchiveGridEl = document.getElementById("cg-archive-grid");
const cgLightboxEl = document.getElementById("cg-lightbox");
const cgLightboxImgEl = document.getElementById("cg-lightbox-img");
const cgLightboxCaptionEl = document.getElementById("cg-lightbox-caption");
const cgLightboxCloseBtn = document.getElementById("cg-lightbox-close");

const musicSearchEl = document.getElementById("music-search");
const musicTagBarEl = document.getElementById("music-tag-bar");
const musicTrackListEl = document.getElementById("music-track-list");
const musicNowPlayingEl = document.getElementById("music-now-playing");
const musicToggleBtn = document.getElementById("music-toggle-btn");

const menuBtnLogEl = document.getElementById("menu-btn-log");
const menuFeedbackEl = document.getElementById("menu-feedback");
const backlogListEl = document.getElementById("backlog-list");
const slotsModalTitleEl = document.getElementById("slots-modal-title");
const slotsListEl = document.getElementById("slots-list");
const interceptToastEl = document.getElementById("intercept-toast");
const viewportHintEl = document.getElementById("viewport-hint");
const vfxLayerEl = document.getElementById("vfx-layer");
const vfxRegistryMap = new Map();

// 滑块与数值框引用
const bgmSlider = document.getElementById("bgm-volume-slider");
const bgmNum = document.getElementById("bgm-vol-num");
const sfxSlider = document.getElementById("sfx-volume-slider");
const sfxNum = document.getElementById("sfx-vol-num");
const charDelaySlider = document.getElementById("char-delay-slider");
const charDelayNum = document.getElementById("char-delay-num");
const textFadeSlider = document.getElementById("text-fade-slider");
const textFadeNum = document.getElementById("text-fade-num");
const autoReadSlider = document.getElementById("auto-read-slider");
const autoReadNum = document.getElementById("auto-read-num");
const actAutoBtn = document.getElementById("act-auto");
const actMuteBtn = document.getElementById("act-mute");
const actRatioBtn = document.getElementById("act-ratio-16-9");

/* =====================================================================
   偏好设置与菱形滑块同步
   ===================================================================== */
function loadPrefs() {
  const defaults = {
    mode: "vn",
    charDelayMs: 25,
    textFadeMs: 160,
    autoReadSec: 1.5,
    speedPreset: "default",
    sealStyle: "fujimaru",
    lockAspect16x9: false
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaults, ...parsed, mode: parsed.mode === "novel" ? "novel" : "vn" };
    }
  } catch { /* ignore */ }
  return defaults;
}

function savePrefs() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

function paintSliderFill(sliderEl) {
  if (!sliderEl) return;
  const min = Number(sliderEl.min || 0);
  const max = Number(sliderEl.max || 100);
  const val = Number(sliderEl.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  sliderEl.style.setProperty("--fill-pct", `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`);
}

function syncConfigControls() {
  const audioState = AudioPlayer.getState();
  const bgmPct = Math.round(audioState.bgmVolume * 100);
  const sfxPct = Math.round(audioState.sfxVolume * 100);

  bgmSlider.value = String(bgmPct);
  bgmNum.value = String(bgmPct);
  paintSliderFill(bgmSlider);

  sfxSlider.value = String(sfxPct);
  sfxNum.value = String(sfxPct);
  paintSliderFill(sfxSlider);

  charDelaySlider.value = String(prefs.charDelayMs);
  charDelayNum.value = String(prefs.charDelayMs);
  paintSliderFill(charDelaySlider);

  textFadeSlider.value = String(prefs.textFadeMs);
  textFadeNum.value = String(prefs.textFadeMs);
  paintSliderFill(textFadeSlider);
  document.documentElement.style.setProperty("--char-fade-ms", `${prefs.textFadeMs}ms`);

  autoReadSlider.value = String(prefs.autoReadSec);
  autoReadNum.value = String(prefs.autoReadSec);
  paintSliderFill(autoReadSlider);

  document.querySelectorAll("#speed-preset-group .cfg-preset-btn").forEach(btn => {
    const isMatch = (btn.dataset.preset === "mid" && prefs.speedPreset === "mid")
      || (!btn.dataset.preset && btn.dataset.speed === "25" && prefs.speedPreset === "default")
      || (btn.dataset.speed !== "25" && Number(btn.dataset.speed) === Number(prefs.charDelayMs) && prefs.speedPreset === "custom");
    btn.classList.toggle("active", isMatch);
  });

  actAutoBtn.setAttribute("aria-pressed", String(vnCursor.autoPlay));
  actAutoBtn.textContent = `自动阅读：${vnCursor.autoPlay ? "开" : "关"}`;
  actMuteBtn.setAttribute("aria-pressed", String(audioState.muted));
  actMuteBtn.textContent = `静音：${audioState.muted ? "开" : "关"}`;
  actRatioBtn.setAttribute("aria-pressed", String(Boolean(prefs.lockAspect16x9)));
  actRatioBtn.textContent = `16:9 适配：${prefs.lockAspect16x9 ? "开" : "关"}`;
  document.body.classList.toggle("lock-aspect-16-9", Boolean(prefs.lockAspect16x9));

  updateViewportHint();
}

function updateViewportHint() {
  if (!viewportHintEl) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const tip = w < 900 ? "建议拖宽侧栏至 ≥ 960px，或开启「16:9 适配」" : "画幅处于舒适区间";
  viewportHintEl.textContent = `当前画幅：${w} × ${h} px ｜ ${tip}（Antigravity 沙箱限制网页主动拖动原生边栏宽度）`;
}
window.addEventListener("resize", updateViewportHint);

function applyMode(mode) {
  const valid = mode === "novel" ? "novel" : "vn";
  prefs.mode = valid;
  document.body.dataset.mode = valid;
  document.querySelectorAll("#mode-switch .cfg-preset-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === valid);
  });
  savePrefs();

  if (valid === "novel") {
    clearTimeout(vnCursor.autoTimer);
    if (typeof activeVfxCleanup === "function") {
      activeVfxCleanup();
      activeVfxCleanup = null;
    }
    perfCount = 0;
    document.body.classList.remove("is-performing");
    if (vfxLayerEl) vfxLayerEl.innerHTML = "";
    interceptToastEl.classList.remove("visible");
  } else if (vnCursor.segments.length > 0) {
    renderVnSegment(vnCursor.index, false);
  }
}

/* =====================================================================
   背景与异步 CG（小说模式严禁触发 CG 淡入，仅静默归档）
   ===================================================================== */
function setBackground(bgPath) {
  if (!bgPath) return;
  const url = bgPath.startsWith("http") || bgPath.startsWith("/") ? bgPath : `/asset/background/${bgPath}`;
  bgImgEl.style.backgroundImage = `url("${url}")`;
  bgImgEl.classList.add("loaded");
}

function clearActiveCg() {
  stageState.activeCgId = null;
  if (cgImgEl) cgImgEl.classList.remove("loaded");
}

function showStageCg(url, cgId) {
  if (!cgImgEl || !url || prefs.mode !== "vn") return;
  stageState.activeCgId = cgId || url;
  cgImgEl.style.backgroundImage = `url("${url}")`;
  cgImgEl.classList.add("loaded");
}

function archiveCgItem(item) {
  if (!item || !item.cg_id) return;
  const normalized = {
    cg_id: item.cg_id,
    turn_no: item.turn_no ?? null,
    url: item.url || `/asset/cg/${item.cg_id}.png`,
    title: item.title || item.cg_id,
    characters: Array.isArray(item.characters) ? item.characters : []
  };
  const idx = stageState.cgArchive.findIndex(x => x.cg_id === normalized.cg_id);
  if (idx >= 0) stageState.cgArchive[idx] = normalized;
  else stageState.cgArchive.push(normalized);
  renderCgArchive();
}

function handleCgReadyEvent(payload) {
  if (!payload || !payload.cg_id) return;
  const url = payload.url || `/asset/cg/${payload.cg_id}.png`;
  archiveCgItem({ ...payload, url });
  if (prefs.mode !== "vn") return;
  const eventTurn = payload.turn_no != null ? Number(payload.turn_no) : null;
  if (eventTurn === null || eventTurn === Number(stageState.turnNo)) {
    showStageCg(url, payload.cg_id);
  }
}

function openCgLightbox(item) {
  if (!cgLightboxEl || !item) return;
  cgLightboxImgEl.src = item.url;
  cgLightboxImgEl.alt = item.title || item.cg_id;
  const turnText = item.turn_no != null ? `第 ${item.turn_no} 幕 · ` : "";
  cgLightboxCaptionEl.textContent = `${turnText}${item.title || item.cg_id}`;
  cgLightboxEl.hidden = false;
}

function renderCgArchive() {
  if (archiveCountBadgeEl) archiveCountBadgeEl.textContent = String(stageState.cgArchive.length);
  if (!cgArchiveGridEl) return;
  if (stageState.cgArchive.length === 0) {
    cgArchiveGridEl.innerHTML = `<p class="muted-note">尚无已收录的剧情 CG。</p>`;
    return;
  }
  cgArchiveGridEl.innerHTML = "";
  for (const item of stageState.cgArchive) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cg-card";
    card.addEventListener("click", () => openCgLightbox(item));
    const img = document.createElement("img");
    img.className = "cg-card-thumb";
    img.src = item.url;
    img.alt = item.title || item.cg_id;
    const meta = document.createElement("div");
    meta.className = "cg-card-meta";
    meta.innerHTML = `<div class="cg-card-turn"></div><div class="cg-card-title"></div>`;
    meta.querySelector(".cg-card-turn").textContent = item.turn_no != null ? `ACT ${item.turn_no}` : "CG";
    meta.querySelector(".cg-card-title").textContent = item.title || item.cg_id;
    card.append(img, meta);
    cgArchiveGridEl.appendChild(card);
  }
}

/* =====================================================================
   场景渲染（纯净小说无杂讯追加 + 纯《魔夜》VN 逐字淡入透明覆写）
   ===================================================================== */
function appendTurnToNovelStream(payload) {
  const group = document.createElement("article");
  group.className = "novel-turn-group";
  for (const seg of payload.segments || []) {
    const p = document.createElement("p");
    const kind = seg.type || "narration";
    p.className = `novel-para is-${kind}${seg.is_flashback ? " is-flashback" : ""}`;
    if (kind === "dialogue" && seg.speaker) {
      const sp = document.createElement("span");
      sp.className = "novel-speaker";
      sp.textContent = seg.speaker;
      p.appendChild(sp);
    }
    p.appendChild(document.createTextNode(seg.text || ""));
    group.appendChild(p);
  }
  novelStreamEl.appendChild(group);
}

function rebuildNovelStream() {
  novelStreamEl.innerHTML = "";
  for (const turn of stageState.turns) appendTurnToNovelStream(turn);
  novelContainerEl.scrollTop = novelContainerEl.scrollHeight;
}

function syncMenuHistoryState() {
  if (!menuBtnLogEl) return;
  const hasHistory = stageState.turns.length > 0;
  menuBtnLogEl.disabled = !hasHistory;
}

/* =====================================================================
   VN 展示层智能分句器（不改 commit_turn schema 与纯净小说段落）
   - 优先尊重显式换行 \n（用于戏剧性断拍）
   - 旁白/心理按 。！？…… 切句，保护成对引号「」『』（）内部不被拆散
   - 对话短句保持完整；仅在长对话（> 52 字）且含句末标点时按句软切并沿用 speaker
   - 极短碎片（< 6 字）自动并入相邻句，避免空拍碎击
   ===================================================================== */
function splitBySentencesSafe(text) {
  const results = [];
  let buf = "";
  let quoteDepth = 0;
  const openers = new Set(["「", "『", "“", "（", "("]);
  const closers = new Set(["」", "』", "”", "）", ")"]);
  const stops = new Set(["。", "！", "？", "!", "?"]);

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    buf += ch;
    if (openers.has(ch)) {
      quoteDepth += 1;
      continue;
    }
    if (closers.has(ch)) {
      quoteDepth = Math.max(0, quoteDepth - 1);
      const nextCh = text[i + 1] || "";
      const continuesClause = nextCh === "，" || nextCh === "、" || nextCh === "；" || nextCh === ",";
      // 句末标点后紧跟闭引号/括号，且后面不是逗号/顿号续句时才断句
      if (quoteDepth === 0 && !continuesClause && i > 0 && (stops.has(text[i - 1]) || text[i - 1] === "…")) {
        const trimmed = buf.trim();
        if (trimmed) results.push(trimmed);
        buf = "";
      }
      continue;
    }
    if (quoteDepth === 0) {
      const isEllipsisEnd = ch === "…" && text[i + 1] !== "…";
      if (stops.has(ch) || isEllipsisEnd) {
        // 吸收连续句末标点或紧随的闭引号
        while (i + 1 < text.length && (stops.has(text[i + 1]) || closers.has(text[i + 1]) || text[i + 1] === "…")) {
          i += 1;
          buf += text[i];
          if (closers.has(text[i])) quoteDepth = Math.max(0, quoteDepth - 1);
        }
        const trimmed = buf.trim();
        if (trimmed) results.push(trimmed);
        buf = "";
      }
    }
  }
  const rest = buf.trim();
  if (rest) results.push(rest);

  // 合并过短碎片（仅当存在多句时）
  const merged = [];
  for (const part of results) {
    if (merged.length > 0 && part.replace(/[\s。！？、…「」『』（）()]/g, "").length < 6) {
      merged[merged.length - 1] += part;
    } else {
      merged.push(part);
    }
  }
  return merged.length > 0 ? merged : [text.trim()].filter(Boolean);
}

function splitSegmentsForVn(segments) {
  const out = [];
  for (const seg of segments || []) {
    const raw = String(seg.text || "");
    if (!raw.trim()) continue;
    const hardBlocks = raw.split(/\r?\n+/).map(s => s.trim()).filter(Boolean);
    for (const block of hardBlocks) {
      if (seg.type === "dialogue") {
        if (block.length <= 52) {
          out.push({ ...seg, text: block });
          continue;
        }
        // 对话整体被「」『』“”包裹时，先剥离外层引号分句，再把开/闭引号留给首尾拍
        const pairMatch = block.match(/^([「『“])([\s\S]*)([」』”])$/);
        if (pairMatch) {
          const innerChunks = splitBySentencesSafe(pairMatch[2]);
          if (innerChunks.length <= 1) {
            out.push({ ...seg, text: block });
          } else {
            innerChunks.forEach((c, idx) => {
              const prefix = idx === 0 ? pairMatch[1] : "";
              const suffix = idx === innerChunks.length - 1 ? pairMatch[3] : "";
              out.push({ ...seg, text: `${prefix}${c}${suffix}` });
            });
          }
          continue;
        }
      }
      const chunks = splitBySentencesSafe(block);
      for (const chunk of chunks) {
        out.push({ ...seg, text: chunk });
      }
    }
  }
  return out;
}

function handleSceneEvent(payload) {
  if (!payload || !Array.isArray(payload.segments)) return;

  stageState.turns.push(payload);
  syncMenuHistoryState();
  if (payload.turn_no != null && Number(payload.turn_no) !== Number(stageState.turnNo)) {
    clearActiveCg();
  }
  if (payload.turn_no != null) stageState.turnNo = payload.turn_no;
  if (payload.location) stageState.location = payload.location;
  if (payload.location_id) stageState.locationId = payload.location_id;
  if (payload.time_slot) stageState.timeSlot = payload.time_slot;
  if (payload.bg) setBackground(payload.bg);

  appendTurnToNovelStream(payload);
  novelContainerEl.scrollTop = novelContainerEl.scrollHeight;

  vnCursor.segments = splitSegmentsForVn(payload.segments);
  vnCursor.index = 0;
  if (prefs.mode === "vn") renderVnSegment(0, true);
}

function scheduleAutoAdvance() {
  clearTimeout(vnCursor.autoTimer);
  if (!vnCursor.autoPlay || prefs.mode !== "vn") return;
  if (vnCursor.index + 1 >= vnCursor.segments.length) return;
  const delayMs = Math.max(500, Math.round(Number(prefs.autoReadSec || 1.5) * 1000));
  vnCursor.autoTimer = setTimeout(() => {
    if (vnCursor.autoPlay && prefs.mode === "vn" && !vnCursor.isTyping && vnCursor.index + 1 < vnCursor.segments.length) {
      vnCursor.index += 1;
      renderVnSegment(vnCursor.index, true);
    }
  }, delayMs);
}

function renderVnSegment(idx, animate = true) {
  clearInterval(vnCursor.typingTimer);
  clearTimeout(vnCursor.autoTimer);
  vnCursor.isTyping = false;
  vnCueEl.classList.remove("ready");

  const seg = vnCursor.segments[idx];
  if (!seg) return;

  vnSpeakerEl.textContent = seg.type === "dialogue" ? (seg.speaker || "") : "";
  vnTextEl.className = "vn-text"
    + (seg.type === "thought" ? " is-thought" : "")
    + (seg.is_flashback ? " is-flashback" : "");

  const text = seg.text || "";
  vnCursor.fullText = text;
  const delay = Math.max(0, Number(prefs.charDelayMs) || 0);

  if (!animate || delay <= 0) {
    vnTextEl.textContent = text;
    vnCueEl.classList.add("ready");
    scheduleAutoAdvance();
    return;
  }

  const chars = typeof Intl !== "undefined" && Intl.Segmenter
    ? Array.from(new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text), s => s.segment)
    : Array.from(text);

  vnTextEl.innerHTML = "";
  const spans = chars.map(ch => {
    const s = document.createElement("span");
    s.className = "vn-char";
    s.textContent = ch;
    vnTextEl.appendChild(s);
    return s;
  });

  vnCursor.isTyping = true;
  let pos = 0;
  vnCursor.typingTimer = setInterval(() => {
    if (pos < spans.length) spans[pos++].classList.add("shown");
    if (pos >= spans.length) {
      clearInterval(vnCursor.typingTimer);
      vnCursor.isTyping = false;
      vnCueEl.classList.add("ready");
      scheduleAutoAdvance();
    }
  }, delay);
}

function advanceVn() {
  if (prefs.mode !== "vn" || vnCursor.segments.length === 0) return;
  if (vnCursor.isTyping) {
    clearInterval(vnCursor.typingTimer);
    vnCursor.isTyping = false;
    vnTextEl.textContent = vnCursor.fullText;
    vnCueEl.classList.add("ready");
    scheduleAutoAdvance();
    return;
  }
  if (vnCursor.index + 1 < vnCursor.segments.length) {
    vnCursor.index += 1;
    renderVnSegment(vnCursor.index, true);
  }
}

vnOverlayEl.addEventListener("click", advanceVn);
window.addEventListener("keydown", e => {
  if (prefs.mode !== "vn") return;
  if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  const anyOverlayOpen = document.querySelector(".modal-backdrop:not([hidden]), .menu-backdrop:not([hidden]), .config-overlay:not([hidden])");
  if (!anyOverlayOpen && (e.code === "Space" || e.code === "Enter")) {
    e.preventDefault();
    advanceVn();
  }
});

/* =====================================================================
   令咒图标（裸浮放大，无边框无数字）与状态同步
   ===================================================================== */
function renderSealCrestInto(svgEl, { highlightNext = false } = {}) {
  if (!svgEl) return;
  const styleDef = COMMAND_SEAL_STYLES[stageState.sealStyle] || COMMAND_SEAL_STYLES.fujimaru;
  const usedCount = Math.max(0, 3 - stageState.commandSeals);
  const nextStroke = stageState.commandSeals > 0 ? usedCount + 1 : -1;
  const isArmed = stageState.commandSeals > 0 && stageState.sealArmed;

  svgEl.innerHTML = "";
  const ns = "http://www.w3.org/2000/svg";
  [1, 2, 3].forEach(strokeIdx => {
    const stroke = styleDef.strokes[strokeIdx];
    if (!stroke) return;
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", stroke.d);
    if (strokeIdx <= usedCount) {
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", "rgba(180, 194, 214, 0.14)");
      p.setAttribute("stroke-width", "10");
    } else if (isArmed || (highlightNext && strokeIdx === nextStroke)) {
      p.setAttribute("fill", "#ff274d");
      p.setAttribute("stroke", "#ffe4e6");
      p.setAttribute("stroke-width", "8");
    } else {
      p.setAttribute("fill", "rgba(210, 26, 56, 0.9)");
      p.setAttribute("stroke", "rgba(255, 190, 204, 0.24)");
      p.setAttribute("stroke-width", "5");
    }
    svgEl.appendChild(p);
  });
}

function renderSealIconSvg() {
  renderSealCrestInto(hudSealSvgEl);
  renderSealCrestInto(modalSealSvgEl, { highlightNext: true });
}

function renderSealHud() {
  const isEmpty = stageState.commandSeals <= 0;
  const isArmed = !isEmpty && stageState.sealArmed;
  hudSealBtn.disabled = isEmpty;
  hudSealBtn.classList.toggle("is-empty", isEmpty);
  hudSealBtn.classList.toggle("is-armed", isArmed);
  renderSealIconSvg();
}

function applyStatePatch(data) {
  if (!data || typeof data !== "object") return;
  if (data.phase) stageState.phase = data.phase;
  if (data.worldline) stageState.worldline = data.worldline;
  if (data.glo_turn != null) stageState.turnNo = data.glo_turn;
  if (data.turn_no != null) stageState.turnNo = data.turn_no;
  if (data.glo_location) stageState.locationId = data.glo_location;
  if (data.glo_time) stageState.timeSlot = data.glo_time;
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
  if ("seal_intent" in data) stageState.sealIntent = stageState.sealArmed ? (data.seal_intent || null) : null;
  if (Array.isArray(data.command_log)) stageState.commandLog = data.command_log;
  if (data.seal_style) {
    stageState.sealStyle = data.seal_style;
    prefs.sealStyle = data.seal_style;
    savePrefs();
  }
  if (data.body_status && typeof data.body_status === "object") stageState.bodyStatus = data.body_status;
  renderSealHud();
  renderSessionArchive();
}

/* =====================================================================
   令咒阻塞确认卡
   ===================================================================== */
function hideSealConfirmCard() {
  clearInterval(sealConfirmState.timer);
  sealConfirmState.timer = null;
  sealConfirmState.requestId = null;
  sealConfirmCardEl.hidden = true;
}

function showSealConfirmPrompt(payload) {
  if (!payload || !payload.request_id) return;
  clearInterval(sealConfirmState.timer);
  sealConfirmState.requestId = payload.request_id;
  sealConfirmState.intent = payload.intent || null;
  sealConfirmState.totalMs = Math.max(5000, Number(payload.timeout_s || 60) * 1000);
  sealConfirmState.deadline = Date.now() + sealConfirmState.totalMs;
  sealConfirmReasonEl.textContent = payload.reason || "检测到你可能想在本轮行使令咒，是否点亮待命开关？";
  sealConfirmCardEl.querySelectorAll("[data-confirm-intent]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.confirmIntent === sealConfirmState.intent);
  });
  sealConfirmCardEl.hidden = false;
  const tick = () => {
    const remain = Math.max(0, sealConfirmState.deadline - Date.now());
    sealConfirmTimerEl.textContent = `${Math.ceil(remain / 1000)}s`;
    sealConfirmBarEl.style.transform = `scaleX(${(remain / sealConfirmState.totalMs).toFixed(3)})`;
    if (remain <= 0) hideSealConfirmCard();
  };
  tick();
  sealConfirmState.timer = setInterval(tick, 200);
}

async function submitSealConfirm(approved) {
  const reqId = sealConfirmState.requestId;
  if (!reqId) return;
  const intent = sealConfirmState.intent;
  hideSealConfirmCard();
  try {
    await fetch("/api/seal/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request_id: reqId, approved: Boolean(approved), intent })
    });
  } catch { /* ignore */ }
}

sealConfirmCardEl.querySelectorAll("[data-confirm-intent]").forEach(btn => {
  btn.addEventListener("click", () => {
    const v = btn.dataset.confirmIntent;
    sealConfirmState.intent = sealConfirmState.intent === v ? null : v;
    sealConfirmCardEl.querySelectorAll("[data-confirm-intent]").forEach(b => {
      b.classList.toggle("active", b.dataset.confirmIntent === sealConfirmState.intent);
    });
  });
});
sealConfirmOkBtn.addEventListener("click", () => submitSealConfirm(true));
sealConfirmCancelBtn.addEventListener("click", () => submitSealConfirm(false));

/* =====================================================================
   书本入口：STATUS / EXTRA 渲染
   ===================================================================== */
function renderSessionArchive() {
  const metaParts = [
    `世界线：${stageState.worldline || "fsn_fuyuki"}`,
    `第 ${stageState.turnNo} 幕`,
    stageState.location || stageState.locationId || "未定地点",
    stageState.timeSlot || "未知时段",
    `令咒：${stageState.commandSeals}/3${stageState.sealArmed ? "（待命）" : ""}`
  ];
  statusMetaEl.textContent = metaParts.join("  ｜  ");

  const entries = Object.entries(stageState.bodyStatus || {});
  if (entries.length === 0) {
    statusBodyListEl.innerHTML = `<p class="muted-note">暂无角色体况数据。</p>`;
  } else {
    statusBodyListEl.innerHTML = "";
    for (const [charId, parts] of entries) {
      const entityMeta = stageState.archiveEntities.find(e => e.char_id === charId);
      const card = document.createElement("div");
      card.className = "char-body-card";
      const title = document.createElement("div");
      title.className = "char-body-title";
      const displayName = entityMeta ? `${entityMeta.true_name}${entityMeta.class_name ? `（${entityMeta.class_name}）` : ""}` : charId;
      title.innerHTML = `<span></span><span class="muted-note">${entityMeta ? entityMeta.vital : ""}</span>`;
      title.firstChild.textContent = displayName;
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

  const logs = Array.isArray(stageState.commandLog) ? stageState.commandLog : [];
  statusCommandLogEl.hidden = logs.length === 0;
  statusCommandLogListEl.innerHTML = "";
  for (const entry of logs) {
    const li = document.createElement("li");
    const turnTag = entry.turn_no != null ? `第 ${entry.turn_no} 幕` : "令咒";
    const intentTag = entry.intent && SEAL_INTENT_LABELS[entry.intent] ? ` [${SEAL_INTENT_LABELS[entry.intent]}]` : "";
    li.textContent = `${turnTag}${intentTag} — ${entry.summary || entry.chant || "（已行使）"}`;
    statusCommandLogListEl.appendChild(li);
  }

  if (stageState.archiveEntities.length === 0) {
    loreRevealedListEl.innerHTML = `<p class="muted-note">创世物化完成后，本局公开角色资料将自动汇入此处。</p>`;
  } else {
    loreRevealedListEl.innerHTML = "";
    for (const ent of stageState.archiveEntities) {
      const card = document.createElement("div");
      card.className = "lore-entity-card";
      card.innerHTML = `<div class="lore-entity-name"></div><div class="lore-entity-meta"></div>`;
      card.querySelector(".lore-entity-name").textContent = ent.true_name;
      card.querySelector(".lore-entity-meta").textContent = [
        ent.class_name ? `职阶：${ent.class_name}` : "身份：御主 / 人类",
        `状态：${ent.vital}${ent.present ? "（当前在场）" : ""}`,
        ent.alignment ? `阵营：${ent.alignment}` : "",
        ent.attribute ? `属性：${ent.attribute}` : ""
      ].filter(Boolean).join(" · ");
      loreRevealedListEl.appendChild(card);
    }
  }

  if (itemsListEl) {
    if (!Array.isArray(stageState.inventoryItems) || stageState.inventoryItems.length === 0) {
      itemsListEl.innerHTML = `<p class="muted-note">当前尚未持有特殊道具、礼装或圣遗物。</p>`;
    } else {
      itemsListEl.innerHTML = "";
      for (const item of stageState.inventoryItems) {
        const card = document.createElement("div");
        card.className = "item-card";
        const name = typeof item === "string" ? item : (item.name || item.id || "未命名物品");
        const desc = typeof item === "string" ? "" : (item.desc || item.description || "");
        card.innerHTML = `<strong></strong><span></span>`;
        card.querySelector("strong").textContent = name;
        card.querySelector("span").textContent = desc || "随身持有物";
        itemsListEl.appendChild(card);
      }
    }
  }
}

function renderSessionMap() {
  const nodes = stageState.locationsData.nodes || [];
  const curId = stageState.locationId || stageState.locationsData.current_location || "";
  const curNode = nodes.find(n => n.id === curId);

  mapCurrentBannerEl.textContent = curNode
    ? `当前坐标：${curNode.name}（${stageState.timeSlot || stageState.locationsData.current_time || "时段未明"}）`
    : `当前坐标：${curId || "未进入局内节点"}`;

  const ns = "http://www.w3.org/2000/svg";
  fuyukiMapSvgEl.innerHTML = "";
  const river = document.createElementNS(ns, "path");
  river.setAttribute("d", "M 320,0 C 310,110 385,205 340,340");
  river.setAttribute("fill", "none");
  river.setAttribute("stroke", "rgba(76, 201, 250, 0.14)");
  river.setAttribute("stroke-width", "36");
  fuyukiMapSvgEl.appendChild(river);

  for (const [a, b] of FUYUKI_EDGES) {
    const pa = FUYUKI_NODE_POS[a], pb = FUYUKI_NODE_POS[b];
    if (!pa || !pb) continue;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", pa.x); line.setAttribute("y1", pa.y);
    line.setAttribute("x2", pb.x); line.setAttribute("y2", pb.y);
    line.setAttribute("stroke", "rgba(176, 208, 244, 0.24)");
    line.setAttribute("stroke-width", "1.4");
    line.setAttribute("stroke-dasharray", "4 5");
    fuyukiMapSvgEl.appendChild(line);
  }

  for (const node of nodes) {
    const pos = FUYUKI_NODE_POS[node.id];
    if (!pos) continue;
    const isCurrent = node.id === curId;
    const g = document.createElementNS(ns, "g");
    if (isCurrent) {
      const halo = document.createElementNS(ns, "circle");
      halo.setAttribute("cx", pos.x); halo.setAttribute("cy", pos.y); halo.setAttribute("r", "22");
      halo.setAttribute("fill", "rgba(76, 201, 250, 0.2)");
      halo.setAttribute("stroke", "#4cc9fa"); halo.setAttribute("stroke-width", "1.3");
      g.appendChild(halo);
    }
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", pos.x); dot.setAttribute("cy", pos.y); dot.setAttribute("r", isCurrent ? "8" : "5.5");
    dot.setAttribute("fill", isCurrent ? "#d6e7fa" : "#15233a");
    dot.setAttribute("stroke", isCurrent ? "#ffffff" : "rgba(176, 208, 244, 0.55)");
    dot.setAttribute("stroke-width", "1.5");
    g.appendChild(dot);

    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", pos.x); text.setAttribute("y", pos.y + (isCurrent ? 34 : 24));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("fill", isCurrent ? "#ffffff" : "#b8cce4");
    text.setAttribute("font-size", isCurrent ? "13" : "12");
    text.textContent = node.name || node.id;
    g.appendChild(text);
    fuyukiMapSvgEl.appendChild(g);
  }

  mapNodeListEl.innerHTML = "";
  for (const node of nodes) {
    const chip = document.createElement("div");
    chip.className = "map-node-chip" + (node.id === curId ? " current" : "");
    chip.innerHTML = `<strong></strong><span></span>`;
    chip.querySelector("strong").textContent = `${node.name}${node.id === curId ? " · 当前" : ""}`;
    chip.querySelector("span").textContent = `隐蔽度：${node.concealment || "未知"}`;
    mapNodeListEl.appendChild(chip);
  }
}

function renderMusicRoom() {
  const { tags_enum, bgm } = stageState.audioLibrary;
  const audioState = AudioPlayer.getState();
  musicNowPlayingEl.textContent = audioState.currentBgmId
    ? `当前曲目：${audioState.currentBgmId}${audioState.isPlaying ? "（播放中）" : "（已暂停）"}`
    : "当前未播放曲目";

  musicTagBarEl.innerHTML = "";
  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "music-tag-chip" + (!stageState.activeMusicTag ? " active" : "");
  allBtn.textContent = "全部";
  allBtn.addEventListener("click", () => { stageState.activeMusicTag = ""; renderMusicRoom(); });
  musicTagBarEl.appendChild(allBtn);

  for (const tag of tags_enum || []) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "music-tag-chip" + (stageState.activeMusicTag === tag ? " active" : "");
    btn.textContent = tag;
    btn.addEventListener("click", () => { stageState.activeMusicTag = tag; renderMusicRoom(); });
    musicTagBarEl.appendChild(btn);
  }

  const kw = stageState.musicSearch.trim().toLowerCase();
  const filtered = (bgm || []).filter(item => {
    const tagMatch = !stageState.activeMusicTag || (item.tags || []).includes(stageState.activeMusicTag);
    const kwMatch = !kw || item.title.toLowerCase().includes(kw) || (item.tags || []).some(t => t.toLowerCase().includes(kw));
    return tagMatch && kwMatch;
  });

  if (filtered.length === 0) {
    musicTrackListEl.innerHTML = `<p class="muted-note">没有匹配的曲目。</p>`;
    return;
  }
  musicTrackListEl.innerHTML = "";
  for (const track of filtered) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "music-track-row" + (audioState.currentBgmId === track.bgm_id ? " playing" : "");
    row.innerHTML = `<span class="music-track-title"></span><span class="music-track-tags"></span>`;
    row.querySelector(".music-track-title").textContent = track.title;
    row.querySelector(".music-track-tags").textContent = (track.tags || []).join(" / ");
    row.addEventListener("click", () => {
      AudioPlayer.unlock();
      AudioPlayer.crossfadeBgm({ bgm_id: track.bgm_id, url: track.url, volume: track.volume, loop: track.loop, fade_ms: 800 });
      renderMusicRoom();
    });
    musicTrackListEl.appendChild(row);
  }
}

/* =====================================================================
   信息迷雾与 VFX（严格仅 VN 模式触发）
   ===================================================================== */
function showInterceptToast(payload) {
  if (prefs.mode !== "vn") return;
  const msg = payload?.message || `信息迷雾拦截：${payload?.actor || "角色"} 当前无从得知该情报`;
  clearTimeout(toastTimer);
  interceptToastEl.textContent = msg;
  interceptToastEl.classList.add("visible");
  toastTimer = setTimeout(() => interceptToastEl.classList.remove("visible"), 4800);
}

function beginPerf() { perfCount += 1; document.body.classList.add("is-performing"); }
function endPerf() { perfCount = Math.max(0, perfCount - 1); if (perfCount === 0) document.body.classList.remove("is-performing"); }

async function fetchVfxRegistry() {
  try {
    const res = await fetch("/asset/vfx/registry.json");
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) list.forEach(item => { if (item?.vfx_id && item?.module) vfxRegistryMap.set(item.vfx_id, item); });
    }
  } catch { /* ignore */ }
}

async function handleVfxEvent(payload) {
  if (!payload || prefs.mode !== "vn") return;
  const vfxId = payload.vfx_id || payload.event_id;
  const params = payload.params || payload;
  if (vfxId === "command_seal") {
    const strokeIndex = params.strokeIndex ?? params.stroke_index ?? (4 - Math.max(1, stageState.commandSeals));
    beginPerf();
    try { playCommandSealVfx({ style: params.style || stageState.sealStyle, strokeIndex, chant: params.chant || "" }); }
    finally { setTimeout(endPerf, 2400); }
    return;
  }
  const entry = vfxRegistryMap.get(vfxId);
  if (!entry || !vfxLayerEl) return;
  if (typeof activeVfxCleanup === "function") { activeVfxCleanup(); activeVfxCleanup = null; endPerf(); }
  beginPerf();
  try {
    const mod = await import(`/asset/vfx/${entry.module.replace(/^\.\//, "")}`);
    if (typeof mod.play === "function") {
      activeVfxCleanup = mod.play(vfxLayerEl, {
        ...(entry.default_colors || {}),
        durationMs: entry.duration_ms,
        chant: typeof params.chant === "string" ? params.chant : "",
        ...params,
        onDone: () => { activeVfxCleanup = null; endPerf(); }
      });
    } else endPerf();
  } catch { endPerf(); }
}

/* =====================================================================
   SSE 与数据拉取
   ===================================================================== */
function parseEventData(e) { try { return JSON.parse(e.data); } catch { return { raw: e.data }; } }

function connectSSE() {
  if (typeof EventSource === "undefined") return;
  const es = new EventSource("/events");
  es.addEventListener("genesis_start", e => {
    const d = parseEventData(e);
    GenesisLoader.start({ mode: d.mode || "summon", worldline: d.worldline || "CHALDEA ENGINE // GENESIS", bgTextureUrl: d.bgTextureUrl || "" });
  });
  es.addEventListener("genesis_progress", e => {
    const d = parseEventData(e);
    GenesisLoader.setProgress(d.percent, d.phase, d.log);
  });
  es.addEventListener("genesis_complete", e => {
    const d = parseEventData(e);
    GenesisLoader.finish({ title: d.title, log: d.log });
  });
  es.addEventListener("scene", e => handleSceneEvent(parseEventData(e)));
  es.addEventListener("state", e => applyStatePatch(parseEventData(e)));
  es.addEventListener("vfx", e => handleVfxEvent(parseEventData(e)));
  es.addEventListener("intercept", e => showInterceptToast(parseEventData(e)));
  es.addEventListener("cg_ready", e => handleCgReadyEvent(parseEventData(e)));
  es.addEventListener("audio", e => {
    const d = parseEventData(e);
    if (d?.action === "crossfade_bgm") AudioPlayer.crossfadeBgm(d);
    else if (d?.action === "play_sfx") AudioPlayer.playSfx(d);
  });
  es.addEventListener("seal_confirm_prompt", e => showSealConfirmPrompt(parseEventData(e)));
  es.addEventListener("seal_confirm_resolved", e => {
    const d = parseEventData(e);
    if (d.request_id && d.request_id === sealConfirmState.requestId) hideSealConfirmCard();
  });
}

async function fetchInitialData() {
  try {
    const res = await fetch("/api/state");
    if (res.ok) applyStatePatch(await res.json());
  } catch { /* ignore */ }
  await Promise.all([refreshLocations(), refreshSessionArchive(), fetchCgArchive(), fetchAudioLibrary(), fetchVfxRegistry()]);
}

async function refreshLocations() {
  try {
    const res = await fetch("/api/locations");
    if (res.ok) {
      const data = await res.json();
      stageState.locationsData = data;
      if (data.current_bg && !stageState.activeCgId) setBackground(data.current_bg);
      renderSessionMap();
    }
  } catch { /* ignore */ }
}

async function refreshSessionArchive() {
  try {
    const res = await fetch("/api/archive/session");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.entities)) stageState.archiveEntities = data.entities;
      if (Array.isArray(data.items)) stageState.inventoryItems = data.items;
      renderSessionArchive();
    }
  } catch { /* ignore */ }
}

async function fetchCgArchive() {
  try {
    const res = await fetch("/asset/cg/index.json");
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) list.forEach(item => archiveCgItem(item));
    }
  } catch { /* ignore */ }
}

async function fetchAudioLibrary() {
  try {
    const res = await fetch("/api/audio/library");
    if (res.ok) {
      stageState.audioLibrary = await res.json();
      renderMusicRoom();
    }
  } catch { /* ignore */ }
}

/* =====================================================================
   弹窗与事件绑定
   ===================================================================== */
function openEl(id) { const el = document.getElementById(id); if (el) el.hidden = false; }
function closeEl(id) { const el = document.getElementById(id); if (el) el.hidden = true; }

function makeReaderSnapshot() {
  return { savedAt: new Date().toLocaleString(), turnNo: stageState.turnNo, mode: prefs.mode, vnIndex: vnCursor.index, turns: stageState.turns };
}

function restoreReaderSnapshot(snap) {
  if (!snap || !Array.isArray(snap.turns)) return false;
  stageState.turns = snap.turns;
  stageState.turnNo = Number(snap.turnNo || 0);
  syncMenuHistoryState();
  rebuildNovelStream();
  const lastTurn = snap.turns[snap.turns.length - 1];
  if (lastTurn && Array.isArray(lastTurn.segments)) {
    vnCursor.segments = splitSegmentsForVn(lastTurn.segments);
    vnCursor.index = Math.min(Math.max(0, vnCursor.segments.length - 1), Math.max(0, Number(snap.vnIndex || 0)));
    renderVnSegment(vnCursor.index, false);
  }
  if (snap.mode) applyMode(snap.mode);
  return true;
}

function openSlotsModal(actionMode) {
  slotsModalTitleEl.textContent = actionMode === "save" ? "存档" : "读档";
  let slots = {};
  try { slots = JSON.parse(localStorage.getItem(SLOTS_KEY) || "{}"); } catch { slots = {}; }
  slotsListEl.innerHTML = "";
  for (let i = 1; i <= 3; i += 1) {
    const key = `slot_${i}`, snap = slots[key];
    const row = document.createElement("div");
    row.className = "slot-row";
    row.innerHTML = `<div class="slot-meta"><strong>档案 ${i}</strong><small></small></div><button type="button" class="btn-ghost"></button>`;
    row.querySelector("small").textContent = snap ? `第 ${snap.turnNo} 幕 · ${snap.savedAt}` : "空槽位";
    const btn = row.querySelector("button");
    btn.textContent = actionMode === "save" ? "写入" : "读取";
    btn.disabled = actionMode === "load" && !snap;
    btn.addEventListener("click", () => {
      if (actionMode === "save") {
        slots[key] = makeReaderSnapshot();
        try { localStorage.setItem(SLOTS_KEY, JSON.stringify(slots)); } catch { /* ignore */ }
        closeEl("modal-slots");
      } else if (restoreReaderSnapshot(snap)) {
        closeEl("modal-slots");
        closeEl("modal-menu");
      }
    });
    slotsListEl.appendChild(row);
  }
  openEl("modal-slots");
}

function openBacklog() {
  backlogListEl.innerHTML = "";
  const allSegs = stageState.turns.flatMap(t => t.segments || []);
  for (const seg of allSegs) {
    const div = document.createElement("div");
    div.className = "backlog-item";
    if (seg.type === "dialogue" && seg.speaker) {
      const sp = document.createElement("div");
      sp.className = "backlog-speaker";
      sp.textContent = seg.speaker;
      div.appendChild(sp);
    }
    const txt = document.createElement("div");
    txt.textContent = seg.text || "";
    div.appendChild(txt);
    backlogListEl.appendChild(div);
  }
  openEl("modal-backlog");
}

// 令咒待命开关
async function setSealArmState(armed, intent = null) {
  if (sealArmPending || (armed && stageState.commandSeals <= 0)) return;
  const payload = { armed: Boolean(armed), intent: armed && intent ? intent : null };
  sealArmPending = true;
  try {
    const res = await fetch("/api/seal/arm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const d = await res.json();
      applyStatePatch({ command_seals: d.command_seals ?? stageState.commandSeals, seal_armed: d.seal_armed ?? payload.armed, seal_intent: "seal_intent" in d ? d.seal_intent : payload.intent });
    }
  } catch {
    applyStatePatch({ seal_armed: payload.armed, seal_intent: payload.intent });
  } finally { sealArmPending = false; }
}

const SEAL_INTENT_LABELS = { command: "绝对命令", boost: "强行强化", save: "紧急保命" };

function openSealModal() {
  if (stageState.commandSeals <= 0) return;
  selectedSealModalIntent = "command";
  document.querySelectorAll("#seal-preset-row .seal-preset-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.intent === selectedSealModalIntent);
  });
  sealChantInputEl.value = SEAL_DEFAULT_CHANTS.command;
  sealExecuteBtn.disabled = false;
  renderSealCrestInto(modalSealSvgEl, { highlightNext: true });
  openEl("modal-seal");
  setTimeout(() => sealChantInputEl.focus(), 60);
}

async function executeCommandSeal() {
  if (stageState.commandSeals <= 0 || sealArmPending) return;
  const chant = sealChantInputEl.value.trim();
  const intent = selectedSealModalIntent;
  sealArmPending = true;
  sealExecuteBtn.disabled = true;
  closeEl("modal-seal");
  try {
    const res = await fetch("/api/seal/use", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent, chant })
    });
    if (res.ok) {
      // 后端已通过 SSE 广播 state（扣 1 划）与 command_seal 破碎动画
      const d = await res.json();
      applyStatePatch({
        command_seals: d.command_seals,
        seal_armed: false,
        seal_intent: null,
        command_log: d.command_log
      });
    }
  } catch {
    // 离线预览兜底：本地少一划并播破碎动画
    const strokeIndex = 4 - stageState.commandSeals;
    stageState.commandSeals = Math.max(0, stageState.commandSeals - 1);
    renderSealHud();
    handleVfxEvent({ vfx_id: "command_seal", stroke_index: strokeIndex, chant });
  } finally {
    sealArmPending = false;
    sealExecuteBtn.disabled = stageState.commandSeals <= 0;
  }
}

hudSealBtn.addEventListener("click", openSealModal);
document.querySelectorAll("#seal-preset-row .seal-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    selectedSealModalIntent = btn.dataset.intent;
    document.querySelectorAll("#seal-preset-row .seal-preset-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.intent === selectedSealModalIntent);
    });
    sealChantInputEl.value = SEAL_DEFAULT_CHANTS[selectedSealModalIntent] || "";
    sealChantInputEl.focus();
  });
});
sealExecuteBtn.addEventListener("click", executeCommandSeal);
sealChantInputEl.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    executeCommandSeal();
  }
});

// 齿轮 -> 苍蓝渐变菜单
document.getElementById("hud-gear-btn").addEventListener("click", () => {
  syncMenuHistoryState();
  menuFeedbackEl.textContent = "";
  openEl("modal-menu");
});
document.getElementById("modal-menu").addEventListener("click", e => {
  if (e.target.id === "modal-menu") closeEl("modal-menu");
});
menuBtnLogEl.addEventListener("click", () => { if (!menuBtnLogEl.disabled) { closeEl("modal-menu"); openBacklog(); } });
document.getElementById("menu-btn-save").addEventListener("click", () => openSlotsModal("save"));
document.getElementById("menu-btn-load").addEventListener("click", () => openSlotsModal("load"));
document.getElementById("menu-btn-config").addEventListener("click", () => {
  closeEl("modal-menu");
  syncConfigControls();
  openEl("modal-settings");
});
document.getElementById("menu-btn-title").addEventListener("click", () => {
  menuFeedbackEl.textContent = "标题界面将于 V0.2 创世流程实装后接入。";
});

// 左上书本 -> 纯图书馆与收藏（EXTRA）
document.getElementById("hud-book-btn").addEventListener("click", () => {
  refreshSessionArchive();
  renderMusicRoom();
  openEl("modal-book");
});

// 右下角 -> 个人状态/物品/地图 & 快捷 SAVE / LOAD
document.getElementById("hud-personal-btn").addEventListener("click", () => {
  refreshLocations();
  refreshSessionArchive();
  openEl("modal-personal");
});
document.getElementById("hud-save-btn").addEventListener("click", () => openSlotsModal("save"));
document.getElementById("hud-load-btn").addEventListener("click", () => openSlotsModal("load"));

document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => closeEl(btn.dataset.close)));
document.querySelectorAll(".modal-backdrop").forEach(bd => bd.addEventListener("click", e => { if (e.target === bd) bd.hidden = true; }));

// 环境设置滑块与步进按钮绑定
function bindNumericPair(slider, numBox, min, max, isFloat, onChange) {
  const applyVal = raw => {
    let v = Number(raw);
    if (!Number.isFinite(v)) return;
    v = Math.max(min, Math.min(max, isFloat ? Math.round(v * 10) / 10 : Math.round(v)));
    slider.value = String(v);
    numBox.value = String(v);
    paintSliderFill(slider);
    onChange(v);
  };
  slider.addEventListener("input", () => applyVal(slider.value));
  numBox.addEventListener("change", () => applyVal(numBox.value));
  return applyVal;
}

const applyBgm = bindNumericPair(bgmSlider, bgmNum, 0, 100, false, v => AudioPlayer.setBgmVolume(v / 100));
const applySfx = bindNumericPair(sfxSlider, sfxNum, 0, 100, false, v => AudioPlayer.setSfxVolume(v / 100));
const applyCharDelay = bindNumericPair(charDelaySlider, charDelayNum, 0, 100, false, v => {
  prefs.charDelayMs = v;
  prefs.speedPreset = v === 25 ? "default" : "custom";
  savePrefs();
  syncConfigControls();
});
const applyTextFade = bindNumericPair(textFadeSlider, textFadeNum, 0, 400, false, v => {
  prefs.textFadeMs = v;
  savePrefs();
  document.documentElement.style.setProperty("--char-fade-ms", `${v}ms`);
});
const applyAutoRead = bindNumericPair(autoReadSlider, autoReadNum, 0.5, 8, true, v => {
  prefs.autoReadSec = v;
  savePrefs();
});

const stepMap = {
  bgm: () => [Number(bgmSlider.value), applyBgm],
  sfx: () => [Number(sfxSlider.value), applySfx],
  charDelay: () => [Number(charDelaySlider.value), applyCharDelay],
  textFade: () => [Number(textFadeSlider.value), applyTextFade],
  autoRead: () => [Number(autoReadSlider.value), applyAutoRead]
};
document.querySelectorAll("[data-step-target]").forEach(btn => {
  btn.addEventListener("click", () => {
    const fn = stepMap[btn.dataset.stepTarget];
    if (!fn) return;
    const [cur, setter] = fn();
    setter(cur + Number(btn.dataset.step));
  });
});

document.querySelectorAll("#speed-preset-group .cfg-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const sp = Number(btn.dataset.speed);
    prefs.charDelayMs = sp;
    prefs.speedPreset = btn.dataset.preset === "mid" ? "mid" : sp === 25 ? "default" : "custom";
    savePrefs();
    syncConfigControls();
  });
});

document.querySelectorAll("#mode-switch .cfg-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => applyMode(btn.dataset.mode));
});
actAutoBtn.addEventListener("click", () => {
  vnCursor.autoPlay = !vnCursor.autoPlay;
  syncConfigControls();
  if (vnCursor.autoPlay && !vnCursor.isTyping) scheduleAutoAdvance();
  else clearTimeout(vnCursor.autoTimer);
});
actMuteBtn.addEventListener("click", () => AudioPlayer.setMuted(!AudioPlayer.getState().muted));
actRatioBtn.addEventListener("click", () => {
  prefs.lockAspect16x9 = !prefs.lockAspect16x9;
  savePrefs();
  syncConfigControls();
});

// 书本（图书馆与收藏）左侧切换
document.querySelectorAll("#collection-nav .fate-nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    const pane = btn.dataset.pane;
    document.querySelectorAll("#collection-nav .fate-nav-item").forEach(b => b.classList.toggle("active", b.dataset.pane === pane));
    ["gallery", "music", "lore", "chronicle"].forEach(p => {
      document.getElementById(`collection-pane-${p}`).hidden = p !== pane;
    });
    if (pane === "music") renderMusicRoom();
    if (pane === "lore") refreshSessionArchive();
  });
});

// 右下角个人状态独立弹窗左侧切换
document.querySelectorAll("#personal-nav .fate-nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    const pane = btn.dataset.pane;
    document.querySelectorAll("#personal-nav .fate-nav-item").forEach(b => b.classList.toggle("active", b.dataset.pane === pane));
    ["status", "items", "map"].forEach(p => {
      document.getElementById(`personal-pane-${p}`).hidden = p !== pane;
    });
    if (pane === "map") refreshLocations();
    if (pane === "status" || pane === "items") refreshSessionArchive();
  });
});

musicSearchEl.addEventListener("input", () => { stageState.musicSearch = musicSearchEl.value; renderMusicRoom(); });
musicToggleBtn.addEventListener("click", () => {
  if (AudioPlayer.getState().isPlaying) AudioPlayer.pauseBgm();
  else AudioPlayer.resumeBgm();
  renderMusicRoom();
});
cgLightboxCloseBtn.addEventListener("click", () => { cgLightboxEl.hidden = true; });
cgLightboxEl.addEventListener("click", e => { if (e.target === cgLightboxEl) cgLightboxEl.hidden = true; });

AudioPlayer.subscribe(() => {
  syncConfigControls();
  if (!document.getElementById("collection-pane-music").hidden) renderMusicRoom();
});

/* =====================================================================
   初始化与调试接口
   ===================================================================== */
function maybeLoadDemoScene() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("demo") !== "1") return;
  applyMode("vn");
  handleSceneEvent({
    turn_no: 1,
    location: "冬木大桥",
    location_id: "fuyuki_bridge",
    time_slot: "深夜",
    bg: "/asset/background/demo_fuyuki_bridge_night.svg",
    segments: [
      { type: "narration", text: "过了午夜之后，海风沿着未远川的河道逆流而上，潮湿的寒意顺着铁桥的栏杆一路爬进袖口。" },
      { type: "narration", text: "对岸新都的霓虹熄了大半。只有赤红的钢骨吊塔还在雾气里亮着两盏冷清的航空灯，像某种沉默注视着城市呼吸的眼睛。" },
      { type: "thought", text: "（——刚才那一瞬，河面上的空气确实滞住了。）" },
      { type: "dialogue", speaker: "黑发少女", text: "「站在这里吹风，是打算替对方省掉找你的功夫么？」" },
      { type: "narration", text: "脚步声停在身后三步之外。既没有刻意压轻，也没有多余的防备，仿佛只是恰好在同一座桥上撞见了晚归的熟人。" }
    ]
  });
}

applyMode(prefs.mode);
syncConfigControls();
syncMenuHistoryState();
renderSealHud();
renderSessionArchive();
renderCgArchive();
fetchInitialData();
connectSSE();
maybeLoadDemoScene();

window.ChaldeaStage = {
  genesis: GenesisLoader,
  audio: AudioPlayer,
  splitForVn: splitSegmentsForVn,
  setMode: applyMode,
  setSealStyle: style => {
    if (!COMMAND_SEAL_STYLES[style]) return;
    stageState.sealStyle = style;
    prefs.sealStyle = style;
    savePrefs();
    renderSealIconSvg();
  },
  armSeal: (armed = true, intent = null) => setSealArmState(armed, intent),
  promptSealConfirm: showSealConfirmPrompt,
  playSeal: (strokeIndex = 1, chant = "") => handleVfxEvent({ vfx_id: "command_seal", stroke_index: strokeIndex, chant }),
  playVfx: (vfxId, params = {}) => handleVfxEvent({ vfx_id: vfxId, ...params }),
  pushScene: handleSceneEvent,
  pushCgReady: handleCgReadyEvent,
  updateState: applyStatePatch,
  showIntercept: showInterceptToast
};
