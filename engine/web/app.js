/**
 * Chaldea Engine · V0.1.5 双模式纯净舞台主控
 * - 苍蓝渐变侧栏菜单（阅读历史 / 存档 / 读档 / 环境设置 / 返回标题）
 * - 深海夜蓝菱形发光滑块环境设置（音量：背景音乐/音效；文字与自动阅读：速度预设/字间隔/文字淡入/自动阅读间隔）
 * - 书本统一入口：STATUS（状态/地图/用语辞典） / EXTRA（CG回想/音乐室/历代记录）
 * - 裸浮放大无框无数字令咒 + 回合内阻塞确认弹窗
 */

import { createGenesisLoader } from "./vfx/genesis_loader.js?v=20261220v6";
import { createGenesisEntry } from "./genesis_entry.js?v=20261220v6";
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
  // 新都侧（西岸）
  einzbern_forest:        { x: 64,  y: 44  },
  edelfelt_mansion:       { x: 158, y: 36  },
  kotomine_church:        { x: 242, y: 66  },
  fuyuki_church:          { x: 242, y: 66  },
  shinto_station:         { x: 74,  y: 112 },
  shinto_central:         { x: 162, y: 122 },
  fuyuki_center_building: { x: 246, y: 138 },
  shinto_park:            { x: 186, y: 196 },
  fuyuki_hyatt:           { x: 82,  y: 204 },
  fuyuki_warehouse:       { x: 96,  y: 282 },
  seaside_park:           { x: 234, y: 282 },
  // 未远川与大桥（中轴）
  fuyuki_bridge:          { x: 334, y: 154 },
  mion_riverbank:         { x: 344, y: 242 },
  // 深山町与圆藏山（东岸）
  mount_enzou_cavern:     { x: 608, y: 42  },
  ryuudou_temple:         { x: 536, y: 84  },
  homurahara_academy:     { x: 446, y: 148 },
  miyama_shopping:        { x: 442, y: 222 },
  emiya_residence:        { x: 568, y: 172 },
  tohsaka_residence:      { x: 540, y: 246 },
  matou_residence:        { x: 622, y: 284 }
};
const FUYUKI_EDGES = [
  ["einzbern_forest", "edelfelt_mansion"],
  ["edelfelt_mansion", "kotomine_church"],
  ["kotomine_church", "shinto_central"],
  ["shinto_station", "shinto_central"],
  ["shinto_central", "fuyuki_center_building"],
  ["shinto_central", "shinto_park"],
  ["shinto_station", "fuyuki_hyatt"],
  ["fuyuki_hyatt", "fuyuki_warehouse"],
  ["shinto_park", "seaside_park"],
  ["fuyuki_warehouse", "seaside_park"],
  ["fuyuki_center_building", "fuyuki_bridge"],
  ["seaside_park", "fuyuki_bridge"],
  ["shinto_park", "mion_riverbank"],
  ["fuyuki_bridge", "mion_riverbank"],
  ["fuyuki_bridge", "homurahara_academy"],
  ["mion_riverbank", "miyama_shopping"],
  ["homurahara_academy", "ryuudou_temple"],
  ["ryuudou_temple", "mount_enzou_cavern"],
  ["homurahara_academy", "emiya_residence"],
  ["miyama_shopping", "tohsaka_residence"],
  ["emiya_residence", "tohsaka_residence"],
  ["tohsaka_residence", "matou_residence"],
  ["ryuudou_temple", "emiya_residence"]
];

let awaitingOpeningReveal = false;
let openingFallbackTimer = null;
let pendingOpeningVnRender = false;
let lastOpeningPromptText = "";

function formatDayLabel(day) {
  const d = Number.isFinite(Number(day)) ? Math.trunc(Number(day)) : 1;
  if (d === 0) return "序幕前夜";
  if (d < 0) return `开战前 ${Math.abs(d)} 日`;
  return `第 ${d} 日`;
}

function clearOpeningWaitTimers() {
  if (openingFallbackTimer) {
    clearTimeout(openingFallbackTimer);
    openingFallbackTimer = null;
  }
}

const GenesisLoader = createGenesisLoader({
  onSkip: () => {
    clearOpeningWaitTimers();
    const shouldRevealVn = pendingOpeningVnRender;
    awaitingOpeningReveal = false;
    pendingOpeningVnRender = false;
    GenesisLoader.abort();
    if (shouldRevealVn && prefs.mode === "vn" && vnCursor.segments.length > 0) {
      renderVnSegment(0, true);
    }
  },
  onRetry: () => {
    if (!lastOpeningPromptText) return;
    GenesisLoader.setWaitingHint({
      phase: "正在重新向导演发送开场指令……",
      log: "[HOST] 重新触发开团指令，等待 AI 落盘第 1 幕...",
      showSkip: true,
      showRetry: false
    });
    notifyParentAutoPrompt("genesis_complete", lastOpeningPromptText);
  }
});
const AudioPlayer = createAudioPlayer();
let GenesisEntry = null;
const prefs = loadPrefs();

const DIVERGENCE_BAND_LABELS = {
  CONVERGENCE: "收束",
  DRIFT: "偏离",
  SINGULARITY: "特异化",
  PRUNING_ALERT: "剪定警戒"
};

const stageState = {
  phase: "GENESIS",
  worldline: "fsn_fuyuki",
  difficulty: "STANDARD",
  startMode: "master",
  masterId: null,
  day: 1,
  turnNo: 0,
  location: "",
  locationId: "",
  timeSlot: "",
  divergenceBand: "CONVERGENCE",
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
  sessionRecords: { arcs: [], recent_entries: [], covenants: [] },
  fogEnforced: false,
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
  autoPlay: false,
  pendingVfxCues: []
};

const sealConfirmState = { requestId: null, intent: null, timer: null, deadline: 0, totalMs: 60000 };
let toastTimer = null;
let sealArmPending = false;
let activeVfxCleanup = null;
let perfCount = 0;
const vfxQueue = [];
let isVfxRunning = false;
let pendingAdvanceAfterVfx = false;

// DOM 引用
const bgImgEl = document.getElementById("stage-bg-image");
const cgImgEl = document.getElementById("stage-cg-image");
const novelStreamEl = document.getElementById("novel-stream");
const novelContainerEl = document.getElementById("novel-container");
const novelPageMetaEl = document.getElementById("novel-page-meta");
const novelCueEl = document.getElementById("novel-cue");
const vnOverlayEl = document.getElementById("vn-overlay");
const vnSpeakerEl = document.getElementById("vn-speaker");
const vnTextEl = document.getElementById("vn-text");
const vnCueEl = document.getElementById("vn-cue");
const stageChoiceOverlayEl = document.getElementById("stage-choice-overlay");
const stageChoiceListEl = document.getElementById("stage-choice-list");
const stageChoiceFormEl = document.getElementById("stage-choice-custom-form");
const stageChoiceInputEl = document.getElementById("stage-choice-input");
const stagePendingPillEl = document.getElementById("stage-pending-pill");
const stagePendingTextEl = document.getElementById("stage-pending-text");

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
const recordsCovenantsBoxEl = document.getElementById("records-covenants-box");
const recordsArcsBoxEl = document.getElementById("records-arcs-box");
const recordsRecentBoxEl = document.getElementById("records-recent-box");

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
const slotsSaveBarEl = document.getElementById("slots-save-bar");
const slotsLabelInputEl = document.getElementById("slots-label-input");
const slotsFeedbackEl = document.getElementById("slots-feedback");
const legacyArchiveListEl = document.getElementById("legacy-archive-list");
const legacyEndingTitleEl = document.getElementById("legacy-ending-title");
const legacyFgoTagsEl = document.getElementById("legacy-fgo-tags");
const legacyFinalSummaryEl = document.getElementById("legacy-final-summary");
const legacyArchiveFeedbackEl = document.getElementById("legacy-archive-feedback");
const legacyArchiveSubmitEl = document.getElementById("legacy-archive-submit");
let currentSlotsMode = "save";
let pendingDeleteSlotId = null;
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
    renderNvlPage(false);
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
function isPlayerSpeaker(rawSpeaker) {
  const s = String(rawSpeaker || "").trim();
  if (!s) return false;
  if (stageState.startMode === "servant" || stageState.startMode === "inherit_servant") {
    return s === "player_servant";
  }
  return s === "master" || s === "player_master" || (stageState.masterId && s === stageState.masterId);
}

function resolveSpeakerDisplayName(rawSpeaker) {
  const s = String(rawSpeaker || "").trim();
  if (!s) return "";
  const entities = Array.isArray(stageState.archiveEntities) ? stageState.archiveEntities : [];
  const hit = entities.find(e => e && e.char_id === s);
  if (hit) {
    if (hit.display_name && hit.display_name !== s) return hit.display_name;
    if (hit.true_name_known && hit.true_name && hit.true_name !== s) return hit.true_name;
    if (hit.class_name) return hit.class_name;
  }
  if (s === "player_servant") return "从者";
  if (s === "player_master" || s === "master") return "御主";
  return s;
}

async function dispatchBackendDirectorFallback(eventName, text) {
  try {
    const res = await fetch("/api/director/auto_prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: eventName,
        text,
        reset_session: eventName === "genesis_complete"
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      if (eventName === "genesis_complete" && GenesisLoader.isRunning()) {
        GenesisLoader.setProgress(66, "已在后台新建导演会话 · 等待编织第 1 幕序章……", "[BACKEND] 已通过后台常驻会话自动开团");
      } else if (eventName === "player_action") {
        setStagePendingState(true, "后台导演会话已接单 · 正在推演下一幕……");
      } else {
        showInterceptToast({ message: "已在后台自动拉起导演会话接续当前局面。" });
      }
      return true;
    }
  } catch { /* fallback below */ }
  return false;
}

function handleAutoPromptFailure(eventName, text, reason = "") {
  const isNoSurface = !reason || reason === "no_conversation_surface";
  if (GenesisLoader.isRunning()) {
    GenesisLoader.setWaitingHint({
      phase: isNoSurface
        ? "请从项目窗口内的右侧副窗格（+ > Chaldea Stage）打开，或配置 agy CLI"
        : "世界线已就绪 · 后台会话唤醒未成功",
      log: isNoSurface
        ? "最左侧全局栏脱离当前项目工作区；在项目内右侧栏 + 打开即可无对话自动在后台建新会话"
        : `后台触发未成功（${reason}），可点击重试`,
      showSkip: true,
      showRetry: true
    });
  } else {
    setStagePendingState(false);
    if (text) { try { navigator.clipboard?.writeText(text); } catch { /* ignore */ } }
    showInterceptToast({
      message: isNoSurface
        ? "最左侧全局栏脱离项目工作区；请从项目内右侧栏（+ > Chaldea Stage）进入以启用无对话后台自动开新会话。"
        : `自动唤醒后台会话未成功（${reason}），请重试。`
    });
  }
}

async function notifyParentAutoPrompt(eventName, text) {
  if (!text) return;
  if (eventName === "genesis_complete") lastOpeningPromptText = text;
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "chaldea:auto_prompt", event: eventName, text }, "*");
      return;
    }
  } catch { /* ignore outside iframe host */ }
  const ok = await dispatchBackendDirectorFallback(eventName, text);
  if (!ok) handleAutoPromptFailure(eventName, text, "standalone_browser");
}

window.addEventListener("message", async ev => {
  const d = ev.data;
  if (!d || d.type !== "chaldea:auto_prompt_result") return;
  if (d.ok) {
    const isBgNew = d.mode === "antigravity_bg_new";
    if (d.event === "genesis_complete" && GenesisLoader.isRunning()) {
      GenesisLoader.setProgress(
        66,
        isBgNew ? "已在后台新建专属跑团对话 · 正在编织第 1 幕……" : "已唤醒导演 · 等待编织第 1 幕序章……",
        isBgNew ? "[HOST] 已自动在项目后台新建对话并原地绑定舞台" : "[HOST] 已自动向当前绑定对话发送开团指令"
      );
    } else if (d.event === "player_action") {
      setStagePendingState(true, isBgNew ? "已在后台唤醒新对话接续抉择 · 等待下一幕……" : "已传达抉择 · 等待导演编织下一幕……");
    } else {
      showInterceptToast({ message: isBgNew ? "已在后台自动新建对话并接续当前存档。" : "已自动向当前对话发送开场/续团指令。" });
    }
    return;
  }
  // 若宿主 iframe 无法走 ui/message（如处在脱离项目工作区的最左侧全局栏），自动降级尝试后端常驻 agy 后台会话
  const fallbackText = d.text || (d.event === "genesis_complete" ? lastOpeningPromptText : "");
  const backendOk = fallbackText ? await dispatchBackendDirectorFallback(d.event || "player_action", fallbackText) : false;
  if (!backendOk) {
    handleAutoPromptFailure(d.event || "player_action", fallbackText, d.reason || "send_failed");
  }
});

/* =====================================================================
   《魔法使之夜》式全屏分页电子小说阅读器（NVL Paginator）+ 舞台内选项面板
   ===================================================================== */
const nvlCursor = {
  pages: [],
  pageIndex: 0,
  revealedInPage: 0
};

const choiceState = {
  choices: [],
  turnNo: 0,
  isOpen: false,
  submittedTurnNo: -1,
  awaitingNextTurn: false
};

function setStagePendingState(active, text = "已传达抉择 · 等待导演编织下一幕……") {
  choiceState.awaitingNextTurn = Boolean(active);
  if (stagePendingTextEl && text) stagePendingTextEl.textContent = text;
  if (stagePendingPillEl) stagePendingPillEl.hidden = !active;
}

function hideStageChoices() {
  choiceState.isOpen = false;
  document.body.classList.remove("choices-open");
  if (stageChoiceOverlayEl) stageChoiceOverlayEl.hidden = true;
}

function openStageChoices() {
  if (stageState.turns.length === 0) return;
  if (choiceState.awaitingNextTurn && choiceState.submittedTurnNo === stageState.turnNo) return;
  choiceState.isOpen = true;
  document.body.classList.add("choices-open");
  if (!stageChoiceOverlayEl || !stageChoiceListEl) return;

  const items = Array.isArray(choiceState.choices) ? choiceState.choices.slice(0, 3) : [];
  stageChoiceListEl.innerHTML = "";
  items.forEach((ch, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const tone = ch.tone ? ` tone-${ch.tone}` : "";
    btn.className = `stage-choice-btn${tone}`;
    const roman = ["I", "II", "III"][idx] || String(idx + 1);
    const glyph = document.createElement("span");
    glyph.className = "stage-choice-index";
    glyph.textContent = roman;
    const txt = document.createElement("span");
    txt.className = "stage-choice-text";
    txt.textContent = ch.text || "";
    btn.appendChild(glyph);
    btn.appendChild(txt);
    btn.addEventListener("click", e => {
      e.stopPropagation();
      submitStagePlayerAction(ch.text || "");
    });
    stageChoiceListEl.appendChild(btn);
  });

  stageChoiceOverlayEl.hidden = false;
}

function submitStagePlayerAction(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return;
  choiceState.submittedTurnNo = stageState.turnNo;
  if (stageChoiceInputEl) stageChoiceInputEl.value = "";
  hideStageChoices();
  setStagePendingState(true, `已抉择「${text.slice(0, 22)}${text.length > 22 ? "…" : ""}」· 等待下一幕……`);
  notifyParentAutoPrompt("player_action", text);
}

if (stageChoiceFormEl) {
  stageChoiceFormEl.addEventListener("submit", e => {
    e.preventDefault();
    e.stopPropagation();
    const val = (stageChoiceInputEl?.value || "").trim();
    if (val) submitStagePlayerAction(val);
  });
}
if (stageChoiceOverlayEl) {
  stageChoiceOverlayEl.addEventListener("click", e => e.stopPropagation());
}

function buildNvlPagesForTurn(payload) {
  const segs = Array.isArray(payload?.segments) ? payload.segments.filter(s => String(s?.text || "").trim()) : [];
  if (!segs.length) return [];
  const pages = [];
  let curPage = [];
  let curChars = 0;
  const MAX_PARAS_PER_PAGE = 5;
  const MAX_CHARS_PER_PAGE = 290;

  for (const seg of segs) {
    const tLen = String(seg.text || "").length;
    if (curPage.length > 0 && (curPage.length >= MAX_PARAS_PER_PAGE || curChars + tLen > MAX_CHARS_PER_PAGE)) {
      pages.push(curPage);
      curPage = [];
      curChars = 0;
    }
    curPage.push(seg);
    curChars += tLen;
  }
  if (curPage.length > 0) pages.push(curPage);
  return pages;
}

function createNvlParagraphEl(seg, animate = true) {
  const p = document.createElement("p");
  const kind = seg.type || "narration";
  p.className = `novel-para is-${kind}${seg.is_flashback ? " is-flashback" : ""}${animate ? " is-entering" : ""}`;
  if ((kind === "dialogue" || kind === "thought") && seg.speaker) {
    const sp = document.createElement("span");
    const isPlayer = isPlayerSpeaker(seg.speaker);
    sp.className = "novel-speaker" + (isPlayer ? " is-player" : "") + (kind === "thought" ? " is-thought" : "");
    const label = resolveSpeakerDisplayName(seg.speaker);
    sp.textContent = kind === "thought" ? `${label}（心声）` : label;
    p.appendChild(sp);
  }
  p.appendChild(document.createTextNode(seg.text || ""));
  if (animate) {
    requestAnimationFrame(() => p.classList.remove("is-entering"));
  }
  return p;
}

function updateNvlFooter() {
  const totalPages = nvlCursor.pages.length;
  const page = nvlCursor.pages[nvlCursor.pageIndex] || [];
  if (novelPageMetaEl) {
    if (!totalPages) {
      novelPageMetaEl.textContent = "";
    } else {
      const actLabel = stageState.turnNo ? `ACT ${String(stageState.turnNo).padStart(2, "0")}` : "PROLOGUE";
      const locLabel = stageState.location ? ` · ${stageState.location}` : "";
      novelPageMetaEl.textContent = `${actLabel}${locLabel}  //  PAGE ${nvlCursor.pageIndex + 1} / ${totalPages}`;
    }
  }
  if (novelCueEl) {
    const hasMore = totalPages > 0 && !(nvlCursor.pageIndex >= totalPages - 1 && nvlCursor.revealedInPage >= page.length && choiceState.isOpen);
    novelCueEl.classList.toggle("ready", hasMore && !choiceState.awaitingNextTurn);
  }
}

function renderNvlPage(animateLast = false) {
  if (!novelStreamEl) return;
  novelStreamEl.innerHTML = "";
  const page = nvlCursor.pages[nvlCursor.pageIndex] || [];
  const count = Math.min(page.length, Math.max(1, nvlCursor.revealedInPage || 1));
  nvlCursor.revealedInPage = count;
  for (let i = 0; i < count; i += 1) {
    const shouldAnim = animateLast && i === count - 1;
    novelStreamEl.appendChild(createNvlParagraphEl(page[i], shouldAnim));
  }
  updateNvlFooter();
}

function advanceNvl() {
  if (prefs.mode !== "novel" || !nvlCursor.pages.length || choiceState.isOpen) return;
  const page = nvlCursor.pages[nvlCursor.pageIndex] || [];
  if (nvlCursor.revealedInPage < page.length) {
    nvlCursor.revealedInPage += 1;
    if (novelStreamEl) {
      novelStreamEl.appendChild(createNvlParagraphEl(page[nvlCursor.revealedInPage - 1], true));
    }
    updateNvlFooter();
    return;
  }
  if (nvlCursor.pageIndex + 1 < nvlCursor.pages.length) {
    if (novelStreamEl) novelStreamEl.classList.add("is-flipping");
    setTimeout(() => {
      nvlCursor.pageIndex += 1;
      nvlCursor.revealedInPage = 1;
      if (novelStreamEl) novelStreamEl.classList.remove("is-flipping");
      renderNvlPage(true);
    }, 180);
    return;
  }
  openStageChoices();
  updateNvlFooter();
}

if (novelContainerEl) {
  novelContainerEl.addEventListener("click", () => {
    if (prefs.mode === "novel") advanceNvl();
  });
}

function appendTurnToNovelStream(payload) {
  nvlCursor.pages = buildNvlPagesForTurn(payload);
  nvlCursor.pageIndex = 0;
  nvlCursor.revealedInPage = nvlCursor.pages.length ? 1 : 0;
  renderNvlPage(true);
}

function rebuildNovelStream() {
  const lastTurn = stageState.turns[stageState.turns.length - 1];
  if (!lastTurn) {
    nvlCursor.pages = [];
    nvlCursor.pageIndex = 0;
    nvlCursor.revealedInPage = 0;
    if (novelStreamEl) novelStreamEl.innerHTML = "";
    updateNvlFooter();
    return;
  }
  nvlCursor.pages = buildNvlPagesForTurn(lastTurn);
  nvlCursor.pageIndex = Math.max(0, nvlCursor.pages.length - 1);
  const lastPage = nvlCursor.pages[nvlCursor.pageIndex] || [];
  nvlCursor.revealedInPage = lastPage.length;
  renderNvlPage(false);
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
  (segments || []).forEach((seg, sourceIdx) => {
    const raw = String(seg.text || "");
    if (!raw.trim()) return;
    const produced = [];
    const emitChunk = (text) => {
      produced.push({ ...seg, text, _sourceIndex: sourceIdx, _isFirstChunk: false, _isLastChunk: false });
    };
    const hardBlocks = raw.split(/\r?\n+/).map(s => s.trim()).filter(Boolean);
    for (const block of hardBlocks) {
      if (seg.type === "dialogue") {
        if (block.length <= 52) {
          emitChunk(block);
          continue;
        }
        // 对话整体被「」『』“”包裹时，先剥离外层引号分句，再把开/闭引号留给首尾拍
        const pairMatch = block.match(/^([「『“])([\s\S]*)([」』”])$/);
        if (pairMatch) {
          const innerChunks = splitBySentencesSafe(pairMatch[2]);
          if (innerChunks.length <= 1) {
            emitChunk(block);
          } else {
            innerChunks.forEach((c, idx) => {
              const prefix = idx === 0 ? pairMatch[1] : "";
              const suffix = idx === innerChunks.length - 1 ? pairMatch[3] : "";
              emitChunk(`${prefix}${c}${suffix}`);
            });
          }
          continue;
        }
      }
      const chunks = splitBySentencesSafe(block);
      for (const chunk of chunks) {
        emitChunk(chunk);
      }
    }
    if (produced.length > 0) {
      produced[0]._isFirstChunk = true;
      produced[produced.length - 1]._isLastChunk = true;
      out.push(...produced);
    }
  });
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

  hideStageChoices();
  setStagePendingState(false);
  choiceState.choices = Array.isArray(payload.choices) ? payload.choices : [];
  choiceState.turnNo = Number(payload.turn_no || stageState.turns.length);

  appendTurnToNovelStream(payload);

  vnCursor.segments = splitSegmentsForVn(payload.segments);
  vnCursor.index = 0;
  pendingAdvanceAfterVfx = false;
  vnCursor.pendingVfxCues = Array.isArray(payload.vfx_cues)
    ? payload.vfx_cues.map(c => ({ ...c, timing: (c.timing || "after").toLowerCase(), _fired: false }))
    : [];
  if (prefs.mode === "vn") {
    // 若第 1 幕到达时满月剑冢读条仍在遮罩，则暂缓逐字打字，待光柱揭幕那一刻同步起笔
    if (awaitingOpeningReveal && GenesisLoader.isRunning() && Number(payload.turn_no) === 1) {
      pendingOpeningVnRender = true;
    } else {
      renderVnSegment(0, true);
    }
  }
}

function getUnfiredSegmentVfxCues(seg, timing) {
  if (!seg || !Array.isArray(vnCursor.pendingVfxCues) || vnCursor.pendingVfxCues.length === 0) return [];
  if (timing === "before" && !seg._isFirstChunk) return [];
  if (timing === "after" && !seg._isLastChunk) return [];
  return vnCursor.pendingVfxCues.filter(
    c => !c._fired && (c.timing || "after") === timing && Number(c.segment_index) === Number(seg._sourceIndex)
  );
}

function fireSegmentVfxCues(seg, timing) {
  const hits = getUnfiredSegmentVfxCues(seg, timing);
  if (hits.length === 0) return false;
  for (const cue of hits) {
    cue._fired = true;
    handleVfxEvent(cue);
  }
  return true;
}

function scheduleAutoAdvance() {
  clearTimeout(vnCursor.autoTimer);
  if (!vnCursor.autoPlay || prefs.mode !== "vn" || isVfxRunning) return;
  const curSeg = vnCursor.segments[vnCursor.index];
  const hasAfterVfx = getUnfiredSegmentVfxCues(curSeg, "after").length > 0;
  if (!hasAfterVfx && vnCursor.index + 1 >= vnCursor.segments.length) return;
  const delayMs = Math.max(500, Math.round(Number(prefs.autoReadSec || 1.5) * 1000));
  vnCursor.autoTimer = setTimeout(() => {
    if (!vnCursor.autoPlay || prefs.mode !== "vn" || vnCursor.isTyping || isVfxRunning) return;
    const segNow = vnCursor.segments[vnCursor.index];
    if (getUnfiredSegmentVfxCues(segNow, "after").length > 0) {
      pendingAdvanceAfterVfx = vnCursor.index + 1 < vnCursor.segments.length;
      fireSegmentVfxCues(segNow, "after");
      return;
    }
    if (vnCursor.index + 1 < vnCursor.segments.length) {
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

  // 仅显式标 timing="before" 的突发特效在入句前播放；常规真名解放默认 timing="after"（读完该句再点击爆发）
  fireSegmentVfxCues(seg, "before");

  if ((seg.type === "dialogue" || seg.type === "thought") && seg.speaker) {
    const label = resolveSpeakerDisplayName(seg.speaker);
    vnSpeakerEl.textContent = seg.type === "thought" ? `${label}（心声）` : label;
    vnSpeakerEl.className = "vn-speaker"
      + (isPlayerSpeaker(seg.speaker) ? " is-player" : "")
      + (seg.type === "thought" ? " is-thought" : "");
  } else {
    vnSpeakerEl.textContent = "";
    vnSpeakerEl.className = "vn-speaker";
  }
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
  if (prefs.mode !== "vn" || vnCursor.segments.length === 0 || isVfxRunning) return;
  if (vnCursor.isTyping) {
    clearInterval(vnCursor.typingTimer);
    vnCursor.isTyping = false;
    vnTextEl.textContent = vnCursor.fullText;
    vnCueEl.classList.add("ready");
    scheduleAutoAdvance();
    return;
  }
  // 经典 Galgame 节拍：读完绑定宝具的真名解放句 -> 玩家点击确认 -> 清场炸宝具 -> 播完自动跳到下一句战果描写
  const curSeg = vnCursor.segments[vnCursor.index];
  if (getUnfiredSegmentVfxCues(curSeg, "after").length > 0) {
    pendingAdvanceAfterVfx = vnCursor.index + 1 < vnCursor.segments.length;
    fireSegmentVfxCues(curSeg, "after");
    return;
  }
  if (vnCursor.index + 1 < vnCursor.segments.length) {
    vnCursor.index += 1;
    renderVnSegment(vnCursor.index, true);
    return;
  }
  openStageChoices();
}

vnOverlayEl.addEventListener("click", () => {
  if (!choiceState.isOpen) advanceVn();
});
window.addEventListener("keydown", e => {
  if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  const anyOverlayOpen = document.querySelector(".modal-backdrop:not([hidden]), .menu-backdrop:not([hidden]), .config-overlay:not([hidden]), .genesis-entry-overlay:not([hidden])");
  if (!anyOverlayOpen && !choiceState.isOpen && (e.code === "Space" || e.code === "Enter")) {
    e.preventDefault();
    if (prefs.mode === "vn") advanceVn();
    else if (prefs.mode === "novel") advanceNvl();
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
  if (data.phase) {
    stageState.phase = data.phase;
    if (GenesisEntry) {
      GenesisEntry.setAllowResume(stageState.phase === "ACTIVE");
    }
  }
  if (data.worldline) stageState.worldline = data.worldline;
  if (data.difficulty) {
    stageState.difficulty = String(data.difficulty).toUpperCase();
    document.body.dataset.difficulty = stageState.difficulty;
  }
  if (data.start_mode) stageState.startMode = data.start_mode;
  if ("master_id" in data) stageState.masterId = data.master_id || null;
  if (data.glo_day != null && Number.isFinite(Number(data.glo_day))) stageState.day = Math.trunc(Number(data.glo_day));
  if (data.glo_turn != null) stageState.turnNo = data.glo_turn;
  if (data.turn_no != null) stageState.turnNo = data.turn_no;
  if (data.glo_location) stageState.locationId = data.glo_location;
  if (data.glo_time) stageState.timeSlot = data.glo_time;
  if (data.divergence_band) stageState.divergenceBand = String(data.divergence_band).toUpperCase();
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
  const divLabel = DIVERGENCE_BAND_LABELS[stageState.divergenceBand] || "收束";
  const isDespairAlert = stageState.difficulty === "DESPAIR"
    && (stageState.divergenceBand === "SINGULARITY" || stageState.divergenceBand === "PRUNING_ALERT");

  const metaParts = [
    `剧本：${stageState.worldline || "fsn_fuyuki"}`,
    formatDayLabel(stageState.day),
    `第 ${stageState.turnNo} 幕`,
    stageState.location || stageState.locationId || "待首幕锚定",
    stageState.timeSlot || "未知时段",
    `令咒：${stageState.commandSeals}/3${stageState.sealArmed ? "（待命）" : ""}`
  ];
  statusMetaEl.innerHTML = "";
  const baseSpan = document.createElement("span");
  baseSpan.textContent = metaParts.join("  ｜  ") + "  ｜  ";
  const divSpan = document.createElement("span");
  divSpan.className = "divergence-tag" + (isDespairAlert ? " divergence-alert" : "");
  divSpan.textContent = `世界线：${divLabel}`;
  statusMetaEl.appendChild(baseSpan);
  statusMetaEl.appendChild(divSpan);

  const rawEntries = Object.entries(stageState.bodyStatus || {});
  const allowedIds = stageState.fogEnforced
    ? new Set(stageState.archiveEntities.map(e => e.char_id))
    : null;
  const entries = allowedIds
    ? rawEntries.filter(([charId]) => allowedIds.has(charId))
    : rawEntries;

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
      const shownName = entityMeta ? (entityMeta.display_name || entityMeta.true_name || charId) : charId;
      const displayName = entityMeta && entityMeta.class_name && !shownName.includes(entityMeta.class_name)
        ? `${shownName}（${entityMeta.class_name}）`
        : shownName;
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
    loreRevealedListEl.innerHTML = `<p class="muted-note">创世物化完成后，本局已接触角色资料将自动汇入此处。</p>`;
  } else {
    loreRevealedListEl.innerHTML = "";
    for (const ent of stageState.archiveEntities) {
      const card = document.createElement("div");
      card.className = "lore-entity-card";
      const nameEl = document.createElement("div");
      nameEl.className = "lore-entity-name";
      nameEl.textContent = ent.display_name || ent.true_name;
      const metaEl = document.createElement("div");
      metaEl.className = "lore-entity-meta";
      metaEl.textContent = [
        ent.class_name ? `职阶：${ent.class_name}` : (ent.is_servant ? "职阶：未明" : "身份：御主 / 人类"),
        `状态：${ent.vital}${ent.present ? "（当前在场）" : ""}`,
        ent.true_name_known === false ? "真名：未看破" : "",
        ent.alignment ? `阵营：${ent.alignment}` : "",
        ent.attribute ? `属性：${ent.attribute}` : "",
        ent.known_contract ? `契约：${ent.known_contract}` : ""
      ].filter(Boolean).join(" · ");
      card.appendChild(nameEl);
      card.appendChild(metaEl);

      if (Array.isArray(ent.known_abilities) && ent.known_abilities.length > 0) {
        const abEl = document.createElement("div");
        abEl.className = "lore-entity-note";
        abEl.textContent = `已目击能力：${ent.known_abilities.join("、")}`;
        card.appendChild(abEl);
      }
      if (ent.impression_note) {
        const impEl = document.createElement("div");
        impEl.className = "lore-entity-note";
        impEl.textContent = ent.impression_note;
        card.appendChild(impEl);
      }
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
        const typeLabel = typeof item === "string" ? "" : (item.type_label || "");
        const statusLabel = typeof item === "string" ? "" : (item.status_label || "");
        const desc = typeof item === "string" ? "" : (item.desc || item.description || "");
        const head = document.createElement("div");
        head.className = "item-card-head";
        const strong = document.createElement("strong");
        strong.textContent = name;
        head.appendChild(strong);
        if (typeLabel || statusLabel) {
          const badge = document.createElement("span");
          badge.className = "item-badge";
          badge.textContent = [typeLabel, statusLabel].filter(Boolean).join(" · ");
          head.appendChild(badge);
        }
        const descEl = document.createElement("span");
        descEl.textContent = desc || "随身持有物";
        card.appendChild(head);
        card.appendChild(descEl);
        itemsListEl.appendChild(card);
      }
    }
  }

  renderSessionRecords();
}

function renderSessionRecords() {
  if (!recordsCovenantsBoxEl || !recordsArcsBoxEl || !recordsRecentBoxEl) return;
  const recs = stageState.sessionRecords || { arcs: [], recent_entries: [], covenants: [] };
  const covenants = Array.isArray(recs.covenants) ? recs.covenants : [];
  const arcs = Array.isArray(recs.arcs) ? recs.arcs : [];
  const recent = Array.isArray(recs.recent_entries) ? recs.recent_entries : [];

  recordsCovenantsBoxEl.innerHTML = "";
  const covHead = document.createElement("div");
  covHead.className = "records-subhead";
  covHead.textContent = "誓约与未明线索";
  recordsCovenantsBoxEl.appendChild(covHead);
  if (covenants.length === 0) {
    const p = document.createElement("p");
    p.className = "muted-note";
    p.textContent = "目前尚无未结的誓约、同盟或线索记录。";
    recordsCovenantsBoxEl.appendChild(p);
  } else {
    for (const c of covenants) {
      const card = document.createElement("div");
      card.className = "record-card";
      const top = document.createElement("div");
      top.className = "record-card-head";
      const tag = document.createElement("span");
      tag.className = "record-tag";
      tag.textContent = c.category_label || "线索";
      const title = document.createElement("strong");
      title.textContent = c.title || "";
      top.appendChild(tag);
      top.appendChild(title);
      if (c.deadline) {
        const dl = document.createElement("span");
        dl.className = "record-meta";
        dl.textContent = c.deadline;
        top.appendChild(dl);
      }
      card.appendChild(top);
      if (c.detail) {
        const body = document.createElement("p");
        body.className = "record-body";
        body.textContent = c.detail;
        card.appendChild(body);
      }
      recordsCovenantsBoxEl.appendChild(card);
    }
  }

  recordsArcsBoxEl.innerHTML = "";
  if (arcs.length > 0) {
    const arcHead = document.createElement("div");
    arcHead.className = "records-subhead";
    arcHead.textContent = "阶段章回";
    recordsArcsBoxEl.appendChild(arcHead);
    for (const a of arcs) {
      const card = document.createElement("div");
      card.className = "record-card record-arc-card";
      const top = document.createElement("div");
      top.className = "record-card-head";
      const title = document.createElement("strong");
      title.textContent = a.title || "阶段纪要";
      const span = document.createElement("span");
      span.className = "record-meta";
      span.textContent = a.day_span || "";
      top.appendChild(title);
      top.appendChild(span);
      const body = document.createElement("p");
      body.className = "record-body";
      body.textContent = a.summary || "";
      card.appendChild(top);
      card.appendChild(body);
      recordsArcsBoxEl.appendChild(card);
    }
  }

  recordsRecentBoxEl.innerHTML = "";
  const recHead = document.createElement("div");
  recHead.className = "records-subhead";
  recHead.textContent = "近期行程纪要";
  recordsRecentBoxEl.appendChild(recHead);
  if (recent.length === 0) {
    const p = document.createElement("p");
    p.className = "muted-note";
    p.textContent = "尚未写下本局行程记事。";
    recordsRecentBoxEl.appendChild(p);
  } else {
    const list = document.createElement("ul");
    list.className = "records-timeline";
    for (const r of recent) {
      const li = document.createElement("li");
      const meta = document.createElement("span");
      meta.className = "record-meta";
      meta.textContent = `第 ${r.day || 1} 日 · ${r.time_slot || ""} · ${r.location || ""}`;
      const txt = document.createElement("span");
      txt.className = "record-line-text";
      txt.textContent = r.summary || "";
      li.appendChild(meta);
      li.appendChild(txt);
      list.appendChild(li);
    }
    recordsRecentBoxEl.appendChild(list);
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
  const wl = stageState.locationsData.worldline || stageState.worldline || "fsn_fuyuki";
  const isFuyuki = wl === "fsn_fuyuki" || wl === "fz_fuyuki";

  const posMap = {};
  const edges = [];

  if (isFuyuki) {
    const river = document.createElementNS(ns, "path");
    river.setAttribute("d", "M 320,0 C 310,110 385,205 340,340");
    river.setAttribute("fill", "none");
    river.setAttribute("stroke", "rgba(76, 201, 250, 0.14)");
    river.setAttribute("stroke-width", "36");
    fuyukiMapSvgEl.appendChild(river);

    Object.assign(posMap, FUYUKI_NODE_POS);
    edges.push(...FUYUKI_EDGES);
  } else if (nodes.length > 0) {
    // 非冬木世界观自动按星盘网格排布节点与连线
    const cols = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(nodes.length * 1.7))));
    const rows = Math.max(1, Math.ceil(nodes.length / cols));
    const padX = 68;
    const padY = 44;
    const usableW = 680 - padX * 2;
    const usableH = 340 - padY * 2 - 14;
    nodes.forEach((node, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const itemsInRow = (r === rows - 1) ? (nodes.length - r * cols) : cols;
      const stepX = itemsInRow > 1 ? usableW / (itemsInRow - 1) : 0;
      const stepY = rows > 1 ? usableH / (rows - 1) : 0;
      const stagger = (r % 2 === 1 && itemsInRow < cols) ? 18 : 0;
      const x = itemsInRow > 1 ? Math.round(padX + c * stepX + stagger) : 340;
      const y = rows > 1 ? Math.round(padY + r * stepY) : 165;
      posMap[node.id] = { x: Math.min(628, Math.max(52, x)), y };
      if (c > 0) edges.push([nodes[idx - 1].id, node.id]);
      if (r > 0 && idx - cols >= 0) edges.push([nodes[idx - cols].id, node.id]);
    });
  }

  for (const [a, b] of edges) {
    const pa = posMap[a], pb = posMap[b];
    if (!pa || !pb) continue;
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", pa.x); line.setAttribute("y1", pa.y);
    line.setAttribute("x2", pb.x); line.setAttribute("y2", pb.y);
    line.setAttribute("stroke", "rgba(176, 208, 244, 0.22)");
    line.setAttribute("stroke-width", "1.3");
    line.setAttribute("stroke-dasharray", "4 5");
    fuyukiMapSvgEl.appendChild(line);
  }

  for (const node of nodes) {
    const pos = posMap[node.id];
    if (!pos) continue;
    const isCurrent = node.id === curId;
    const g = document.createElementNS(ns, "g");
    if (isCurrent) {
      const halo = document.createElementNS(ns, "circle");
      halo.setAttribute("cx", pos.x); halo.setAttribute("cy", pos.y); halo.setAttribute("r", "19");
      halo.setAttribute("fill", "rgba(76, 201, 250, 0.2)");
      halo.setAttribute("stroke", "#4cc9fa"); halo.setAttribute("stroke-width", "1.3");
      g.appendChild(halo);
    }
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", pos.x); dot.setAttribute("cy", pos.y); dot.setAttribute("r", isCurrent ? "7.5" : "5");
    dot.setAttribute("fill", isCurrent ? "#d6e7fa" : "#15233a");
    dot.setAttribute("stroke", isCurrent ? "#ffffff" : "rgba(176, 208, 244, 0.55)");
    dot.setAttribute("stroke-width", "1.5");
    g.appendChild(dot);

    const text = document.createElementNS(ns, "text");
    text.setAttribute("x", pos.x); text.setAttribute("y", pos.y + (isCurrent ? 28 : 20));
    text.setAttribute("text-anchor", "middle");
    text.setAttribute("fill", isCurrent ? "#ffffff" : "#b8cce4");
    text.setAttribute("font-size", isCurrent ? "11.5" : "10.5");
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

function handleVfxEvent(payload) {
  if (!payload || prefs.mode !== "vn") return;
  vfxQueue.push(payload);
  if (!isVfxRunning) drainVfxQueue();
}

async function drainVfxQueue() {
  if (isVfxRunning) return;
  const next = vfxQueue.shift();
  if (!next) return;
  if (prefs.mode !== "vn") {
    vfxQueue.length = 0;
    return;
  }

  isVfxRunning = true;
  clearTimeout(vnCursor.autoTimer);
  const vfxId = next.vfx_id || next.event_id;
  const params = next.params || next;

  const finishCurrent = () => {
    activeVfxCleanup = null;
    endPerf();
    isVfxRunning = false;
    if (vfxQueue.length > 0 && prefs.mode === "vn") {
      drainVfxQueue();
    } else if (pendingAdvanceAfterVfx && prefs.mode === "vn") {
      pendingAdvanceAfterVfx = false;
      if (vnCursor.index + 1 < vnCursor.segments.length) {
        vnCursor.index += 1;
        renderVnSegment(vnCursor.index, true);
      }
    } else if (!vnCursor.isTyping) {
      scheduleAutoAdvance();
    }
  };

  if (vfxId === "command_seal") {
    const strokeIndex = params.strokeIndex ?? params.stroke_index ?? (4 - Math.max(1, stageState.commandSeals));
    beginPerf();
    try {
      playCommandSealVfx({ style: params.style || stageState.sealStyle, strokeIndex, chant: params.chant || "" });
      setTimeout(finishCurrent, 2400);
    } catch {
      finishCurrent();
    }
    return;
  }

  const entry = vfxRegistryMap.get(vfxId);
  if (!entry || !vfxLayerEl) {
    isVfxRunning = false;
    if (vfxQueue.length > 0) drainVfxQueue();
    return;
  }

  beginPerf();
  let completed = false;
  const safeFinish = () => {
    if (completed) return;
    completed = true;
    finishCurrent();
  };
  try {
    const mod = await import(`/asset/vfx/${entry.module.replace(/^\.\//, "")}`);
    if (typeof mod.play === "function") {
      activeVfxCleanup = mod.play(vfxLayerEl, {
        ...(entry.default_colors || {}),
        durationMs: entry.duration_ms,
        chant: typeof params.chant === "string" ? params.chant : "",
        ...params,
        onDone: safeFinish
      });
      // 兜底超时，防止异常模块永不触发 onDone 锁死队列
      setTimeout(safeFinish, Math.max(4000, Number(entry.duration_ms || 3000) + 2500));
    } else {
      safeFinish();
    }
  } catch {
    safeFinish();
  }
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
    clearOpeningWaitTimers();
    awaitingOpeningReveal = false;
    pendingOpeningVnRender = false;
    GenesisLoader.start({
      mode: d.mode || "summon",
      difficulty: d.difficulty || stageState.difficulty,
      worldline: d.worldline || "CHALDEA ENGINE // GENESIS",
      bgTextureUrl: d.bgTextureUrl || ""
    });
  });
  es.addEventListener("genesis_progress", e => {
    const d = parseEventData(e);
    GenesisLoader.setProgress(d.percent, d.phase, d.log);
  });
  es.addEventListener("genesis_awaiting_opening", e => {
    const d = parseEventData(e);
    awaitingOpeningReveal = true;
    pendingOpeningVnRender = false;
    if (GenesisEntry) {
      GenesisEntry.close();
      GenesisEntry.setAllowResume(true);
    }
    stageState.turns = [];
    stageState.activeCgId = null;
    rebuildNovelStream();
    if (vnSpeakerEl) vnSpeakerEl.textContent = "";
    if (vnTextEl) vnTextEl.textContent = "";
    syncMenuHistoryState();
    refreshLocations();
    refreshSessionArchive();
    clearOpeningWaitTimers();
    openingFallbackTimer = setTimeout(() => {
      if (awaitingOpeningReveal && GenesisLoader.isRunning()) {
        GenesisLoader.setWaitingHint({
          showSkip: true,
          showRetry: true
        });
      }
    }, 12000);
    if (d.phase) GenesisLoader.setProgress(62, d.phase);
  });
  es.addEventListener("director_error", e => {
    const d = parseEventData(e);
    if (GenesisLoader.isRunning()) {
      GenesisLoader.setWaitingHint({
        phase: "后台导演会话响应异常",
        log: String(d.error || "请点击重试或检查后台会话权限"),
        showSkip: true,
        showRetry: true
      });
    } else {
      setStagePendingState(false);
      showInterceptToast({ message: `后台导演会话异常：${d.error || "未知错误"}` });
    }
  });
  es.addEventListener("genesis_abort", () => {
    clearOpeningWaitTimers();
    awaitingOpeningReveal = false;
    pendingOpeningVnRender = false;
    GenesisLoader.abort();
  });
  es.addEventListener("genesis_complete", e => {
    const d = parseEventData(e);
    clearOpeningWaitTimers();
    const shouldRevealVn = pendingOpeningVnRender;
    awaitingOpeningReveal = false;
    pendingOpeningVnRender = false;
    const hasTurnCommitted = Number(d.turn_no || 0) >= 1 || stageState.turns.length > 0;
    if (GenesisEntry) {
      GenesisEntry.close();
      GenesisEntry.setAllowResume(true);
    }
    if (!hasTurnCommitted) {
      stageState.turns = [];
      stageState.activeCgId = null;
      rebuildNovelStream();
    }
    fetch("/api/state").then(r => r.ok ? r.json() : null).then(st => { if (st) applyStatePatch(st); }).catch(() => {});
    refreshLocations();
    refreshSessionArchive();
    GenesisLoader.finish({
      title: d.title,
      log: d.log,
      onRevealed: () => {
        if (shouldRevealVn && prefs.mode === "vn" && vnCursor.segments.length > 0) {
          renderVnSegment(0, true);
        }
      }
    });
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
  document.body.dataset.difficulty = stageState.difficulty || "STANDARD";
  const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
  if (GenesisEntry && !isDemo) {
    GenesisEntry.open({
      allowResume: stageState.phase === "ACTIVE",
      startStep: "boot",
      currentDifficulty: stageState.difficulty
    });
  }
  await Promise.all([refreshLocations(), refreshSessionArchive(), fetchCgArchive(), fetchAudioLibrary(), fetchVfxRegistry(), refreshLegacyArchives()]);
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
      if (data.difficulty) stageState.difficulty = String(data.difficulty).toUpperCase();
      if (data.glo_day != null && Number.isFinite(Number(data.glo_day))) stageState.day = Math.trunc(Number(data.glo_day));
      if (data.divergence_band) stageState.divergenceBand = String(data.divergence_band).toUpperCase();
      if (Array.isArray(data.entities)) stageState.archiveEntities = data.entities;
      if (Array.isArray(data.items)) stageState.inventoryItems = data.items;
      if (data.records && typeof data.records === "object") stageState.sessionRecords = data.records;
      stageState.fogEnforced = Boolean(data.fog_enforced);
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
  hideStageChoices();
  setStagePendingState(false);
  syncMenuHistoryState();
  rebuildNovelStream();
  const lastTurn = snap.turns[snap.turns.length - 1];
  if (lastTurn && Array.isArray(lastTurn.segments)) {
    choiceState.choices = Array.isArray(lastTurn.choices) ? lastTurn.choices : [];
    choiceState.turnNo = stageState.turnNo;
    vnCursor.segments = splitSegmentsForVn(lastTurn.segments);
    vnCursor.index = Math.min(Math.max(0, vnCursor.segments.length - 1), Math.max(0, Number(snap.vnIndex || 0)));
    renderVnSegment(vnCursor.index, false);
  }
  if (snap.mode) applyMode(snap.mode);
  return true;
}

const FIXED_SLOT_IDS = ["autosave", "slot_1", "slot_2", "slot_3", "slot_4", "slot_5", "slot_6", "slot_7", "slot_8"];

function readLocalReaderSlots() {
  try { return JSON.parse(localStorage.getItem(SLOTS_KEY) || "{}"); } catch { return {}; }
}

function writeLocalReaderSlot(slotId, snap) {
  const map = readLocalReaderSlots();
  if (snap) map[slotId] = snap;
  else delete map[slotId];
  try { localStorage.setItem(SLOTS_KEY, JSON.stringify(map)); } catch { /* ignore */ }
}

function formatSavedTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("zh-CN", { hour12: false });
  } catch { return String(iso); }
}

function setSlotsFeedback(msg) {
  if (slotsFeedbackEl) slotsFeedbackEl.textContent = msg;
}

async function renderBackendSlots(actionMode) {
  currentSlotsMode = actionMode === "load" ? "load" : "save";
  pendingDeleteSlotId = null;
  slotsModalTitleEl.textContent = currentSlotsMode === "save" ? "存档 · SAVE" : "读档 · LOAD";
  if (slotsSaveBarEl) slotsSaveBarEl.hidden = currentSlotsMode !== "save";
  document.querySelectorAll("#slots-mode-tabs [data-slots-mode]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.slotsMode === currentSlotsMode);
  });

  slotsListEl.innerHTML = `<p class="muted-note">正在读取本地多槽位档案……</p>`;
  let serverSlots = [];
  try {
    const res = await fetch("/api/saves");
    if (res.ok) {
      const d = await res.json();
      serverSlots = Array.isArray(d.slots) ? d.slots : [];
    }
  } catch {
    setSlotsFeedback("无法连接后端存档接口，请确认本地服务已运行。");
  }

  const byId = new Map(serverSlots.map(s => [s.slot_id, s]));
  const extraIds = serverSlots.map(s => s.slot_id).filter(id => !FIXED_SLOT_IDS.includes(id));
  const orderedIds = [...FIXED_SLOT_IDS, ...extraIds];
  const localSnaps = readLocalReaderSlots();

  slotsListEl.innerHTML = "";
  for (const slotId of orderedIds) {
    const meta = byId.get(slotId);
    const row = document.createElement("div");
    row.className = `slot-row${meta ? " has-data" : ""}`;

    const metaDiv = document.createElement("div");
    metaDiv.className = "slot-meta";

    const titleLine = document.createElement("div");
    titleLine.className = "slot-title-line";
    const idPill = document.createElement("span");
    idPill.className = "slot-id-pill";
    idPill.textContent = slotId === "autosave" ? "AUTO" : slotId.replace("slot_", "SLOT ");
    const titleStrong = document.createElement("strong");
    titleStrong.textContent = meta ? (meta.label || slotId) : (slotId === "autosave" ? "自动存档槽（空）" : "空存档槽");
    titleLine.appendChild(idPill);
    titleLine.appendChild(titleStrong);
    metaDiv.appendChild(titleLine);

    const sub = document.createElement("small");
    if (meta) {
      const parts = [
        meta.worldline_title || meta.worldline,
        `第 ${meta.glo_day || 1} 日 · 第 ${meta.glo_turn || 0} 幕`,
        meta.glo_location_name || meta.glo_location || "",
        meta.glo_time || "",
        meta.master_name ? `御主：${meta.master_name}` : "",
        formatSavedTime(meta.saved_at)
      ].filter(Boolean);
      sub.textContent = parts.join(" ｜ ");
    } else {
      sub.textContent = "尚未写入档案";
    }
    metaDiv.appendChild(sub);

    if (meta?.summary_hint) {
      const hintEl = document.createElement("div");
      hintEl.className = "slot-summary-hint";
      hintEl.textContent = `「${meta.summary_hint}」`;
      metaDiv.appendChild(hintEl);
    }

    const actions = document.createElement("div");
    actions.className = "slot-actions";

    const primaryBtn = document.createElement("button");
    primaryBtn.type = "button";
    primaryBtn.className = "btn-ghost";
    primaryBtn.textContent = currentSlotsMode === "save" ? (meta ? "覆盖写入" : "写入") : "读取";
    primaryBtn.disabled = currentSlotsMode === "load" && !meta;
    primaryBtn.addEventListener("click", async () => {
      primaryBtn.disabled = true;
      if (currentSlotsMode === "save") {
        const customLabel = (slotsLabelInputEl?.value || "").trim();
        try {
          const res = await fetch(`/api/saves/${encodeURIComponent(slotId)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ label: customLabel })
          });
          const data = await res.json();
          if (res.ok && data.ok) {
            writeLocalReaderSlot(slotId, makeReaderSnapshot());
            if (slotsLabelInputEl) slotsLabelInputEl.value = "";
            setSlotsFeedback(`已完整保存至 ${slotId}（${data.meta?.label || ""}）。`);
            await renderBackendSlots("save");
          } else {
            setSlotsFeedback(`存档失败：${data.detail?.error || data.error || "未知错误"}`);
            primaryBtn.disabled = false;
          }
        } catch {
          setSlotsFeedback("存档请求失败，请检查本地后端连接。");
          primaryBtn.disabled = false;
        }
      } else {
        try {
          const res = await fetch(`/api/saves/${encodeURIComponent(slotId)}/load`, { method: "POST" });
          const data = await res.json();
          if (res.ok && data.ok) {
            if (data.state) applyStatePatch(data.state);
            const localSnap = localSnaps[slotId];
            if (localSnap) {
              restoreReaderSnapshot(localSnap);
            } else {
              stageState.turns = [];
              rebuildNovelStream();
              syncMenuHistoryState();
            }
            await Promise.all([refreshLocations(), refreshSessionArchive()]);
            closeEl("modal-slots");
            closeEl("modal-menu");
            if (GenesisEntry && stageState.phase === "ACTIVE") GenesisEntry.close();
            showInterceptToast({ message: `已读取档案：${data.meta?.label || slotId}` });
            notifyParentAutoPrompt(
              "load_slot",
              `继续跑团：已读取存档「${data.meta?.label || slotId}」，请立即静默调用 resume_session() 并无缝衔接当前局面。`
            );
          } else {
            setSlotsFeedback(`读档失败：${data.detail?.error || data.error || "档案不存在"}`);
            primaryBtn.disabled = false;
          }
        } catch {
          setSlotsFeedback("读档请求失败，请检查本地后端连接。");
          primaryBtn.disabled = false;
        }
      }
    });
    actions.appendChild(primaryBtn);

    if (meta) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-danger-ghost";
      delBtn.textContent = "删除";
      delBtn.addEventListener("click", async () => {
        if (pendingDeleteSlotId !== slotId) {
          pendingDeleteSlotId = slotId;
          delBtn.textContent = "确认删除";
          return;
        }
        delBtn.disabled = true;
        try {
          const res = await fetch(`/api/saves/${encodeURIComponent(slotId)}`, { method: "DELETE" });
          if (res.ok) {
            writeLocalReaderSlot(slotId, null);
            setSlotsFeedback(`已删除槽位 ${slotId}。`);
            await renderBackendSlots(currentSlotsMode);
          }
        } catch {
          setSlotsFeedback("删除失败。");
        }
      });
      actions.appendChild(delBtn);
    }

    row.appendChild(metaDiv);
    row.appendChild(actions);
    slotsListEl.appendChild(row);
  }
}

function openSlotsModal(actionMode) {
  setSlotsFeedback("完整保存与恢复后端状态真值、局内记忆库、暗箱世界与阅读记录。");
  openEl("modal-slots");
  renderBackendSlots(actionMode);
}

async function refreshLegacyArchives() {
  if (!legacyArchiveListEl) return;
  try {
    const res = await fetch("/api/legacy/archives");
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.archives) ? data.archives : [];
    if (!list.length) {
      legacyArchiveListEl.innerHTML = `<div class="empty-fate-card"><p>尚无已结案的世界线记录。</p><p class="muted-note">归档后的历代档案将收录于此，并可用于创世「继承档案」开局。</p></div>`;
      return;
    }
    legacyArchiveListEl.innerHTML = "";
    for (const arc of list) {
      const card = document.createElement("div");
      card.className = "record-card record-arc-card";
      const head = document.createElement("div");
      head.className = "record-card-head";
      const title = document.createElement("strong");
      title.textContent = arc.ending_title || arc.master_name || arc.archive_id;
      const meta = document.createElement("span");
      meta.className = "record-meta";
      meta.textContent = `御主：${arc.master_name || "未名"} · ${arc.latest_timeline_year || ""}年 · 共 ${arc.total_turns || 0} 幕`;
      head.appendChild(title);
      head.appendChild(meta);
      card.appendChild(head);

      const body = document.createElement("p");
      body.className = "record-body";
      body.textContent = arc.final_summary || "";
      card.appendChild(body);

      const tags = document.createElement("div");
      tags.className = "ge-tag-row";
      tags.style.marginTop = "8px";
      for (const t of (arc.fgo_tags || [])) {
        const sp = document.createElement("span");
        sp.className = "record-tag";
        sp.textContent = t;
        tags.appendChild(sp);
      }
      if (arc.heroic_spirit_eligible) {
        const sp = document.createElement("span");
        sp.className = "ge-mini-tag is-gold";
        sp.textContent = "英灵化资格已开启";
        tags.appendChild(sp);
      }
      card.appendChild(tags);
      legacyArchiveListEl.appendChild(card);
    }
  } catch { /* ignore */ }
}

function openBacklog() {
  backlogListEl.innerHTML = "";
  const allSegs = stageState.turns.flatMap(t => t.segments || []);
  for (const seg of allSegs) {
    const div = document.createElement("div");
    div.className = "backlog-item";
    if ((seg.type === "dialogue" || seg.type === "thought") && seg.speaker) {
      const sp = document.createElement("div");
      const isPlayer = isPlayerSpeaker(seg.speaker);
      sp.className = "backlog-speaker" + (isPlayer ? " is-player" : "") + (seg.type === "thought" ? " is-thought" : "");
      const label = resolveSpeakerDisplayName(seg.speaker);
      sp.textContent = seg.type === "thought" ? `${label}（心声）` : label;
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
  closeEl("modal-menu");
  if (GenesisEntry) {
    GenesisEntry.open({
      allowResume: stageState.phase === "ACTIVE",
      startStep: "title",
      currentDifficulty: stageState.difficulty
    });
  }
});
const menuBtnResetEl = document.getElementById("menu-btn-reset");
if (menuBtnResetEl) {
  menuBtnResetEl.addEventListener("click", async () => {
    const ok = window.confirm("确定清空当前运行中的进度并回退到初始创世状态？\n手动存档槽位与历代档案会保留。");
    if (!ok) return;
    menuBtnResetEl.disabled = true;
    try {
      const res = await fetch("/api/genesis/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showInterceptToast({ message: "重置失败，请确认本地后端已启动。" });
        return;
      }
      closeEl("modal-menu");
      hideStageChoices();
      setStagePendingState(false);
      stageState.turns = [];
      stageState.archiveEntities = [];
      rebuildNovelStream();
      if (vnSpeakerEl) vnSpeakerEl.textContent = "";
      if (vnTextEl) vnTextEl.textContent = "";
      if (bgImgEl) bgImgEl.style.backgroundImage = "";
      if (cgImgEl) cgImgEl.style.backgroundImage = "";
      syncMenuHistoryState();
      if (data.state) applyStatePatch(data.state);
      if (GenesisEntry) {
        if (typeof GenesisEntry.resetDraft === "function") GenesisEntry.resetDraft();
        GenesisEntry.open({ allowResume: false, startStep: "title", currentDifficulty: "STANDARD" });
      }
    } catch {
      showInterceptToast({ message: "重置请求失败，请检查本地后端连接。" });
    } finally {
      menuBtnResetEl.disabled = false;
    }
  });
}

document.querySelectorAll("#slots-mode-tabs [data-slots-mode]").forEach(btn => {
  btn.addEventListener("click", () => renderBackendSlots(btn.dataset.slotsMode));
});

if (legacyArchiveSubmitEl) {
  legacyArchiveSubmitEl.addEventListener("click", async () => {
    const summary = (legacyFinalSummaryEl?.value || "").trim();
    if (!summary) {
      if (legacyArchiveFeedbackEl) legacyArchiveFeedbackEl.textContent = "请先填写战役历史大总结。";
      return;
    }
    const endingTitle = (legacyEndingTitleEl?.value || "").trim();
    const fgoTags = (legacyFgoTagsEl?.value || "").split(/[,，、]+/).map(s => s.trim()).filter(Boolean);
    legacyArchiveSubmitEl.disabled = true;
    try {
      const res = await fetch("/api/legacy/archive_current", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ending_title: endingTitle, fgo_tags: fgoTags, final_summary: summary })
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        if (legacyEndingTitleEl) legacyEndingTitleEl.value = "";
        if (legacyFgoTagsEl) legacyFgoTagsEl.value = "";
        if (legacyFinalSummaryEl) legacyFinalSummaryEl.value = "";
        if (legacyArchiveFeedbackEl) legacyArchiveFeedbackEl.textContent = "已结案归档并开启成为英灵的资格！";
        await refreshLegacyArchives();
      } else if (legacyArchiveFeedbackEl) {
        legacyArchiveFeedbackEl.textContent = `归档失败：${data.error || "未知错误"}`;
      }
    } catch {
      if (legacyArchiveFeedbackEl) legacyArchiveFeedbackEl.textContent = "归档请求失败。";
    } finally {
      legacyArchiveSubmitEl.disabled = false;
    }
  });
}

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
    if (pane === "chronicle") refreshLegacyArchives();
  });
});

// 右下角个人状态独立弹窗左侧切换
document.querySelectorAll("#personal-nav .fate-nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    const pane = btn.dataset.pane;
    document.querySelectorAll("#personal-nav .fate-nav-item").forEach(b => b.classList.toggle("active", b.dataset.pane === pane));
    ["status", "items", "records", "map"].forEach(p => {
      const el = document.getElementById(`personal-pane-${p}`);
      if (el) el.hidden = p !== pane;
    });
    if (pane === "map") refreshLocations();
    if (pane === "status" || pane === "items" || pane === "records") refreshSessionArchive();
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
    ],
    choices: [
      { id: "c1", text: "转过身来，不动声色地试探她的来意", tone: "caution" },
      { id: "c2", text: "暗中运转魔术回路，随时准备唤出从者", tone: "confront" },
      { id: "c3", text: "顺着她的话头，提议暂时交换各自的情报", tone: "advance" }
    ]
  });
}

GenesisEntry = createGenesisEntry({
  onOpenLoadModal: () => openSlotsModal("load"),
  onOpenSettingsModal: () => {
    syncConfigControls();
    openEl("modal-settings");
  },
  onExitStage: () => {
    if (stageState.phase === "ACTIVE") {
      GenesisEntry.close();
    } else {
      showInterceptToast({ message: "已退回静默待机封面；可随时关闭侧栏或点击「新建」开启世界线。" });
    }
  },
  onDifficultyChange: diff => {
    stageState.difficulty = diff;
    document.body.dataset.difficulty = diff;
  },
  onGenesisComplete: () => {
    refreshLocations();
    refreshSessionArchive();
    refreshLegacyArchives();
    notifyParentAutoPrompt(
      "genesis_complete",
      "开团：创世已完成，请立即静默调用 resume_session() 读取本局玩家完整背景、开场切入情境与时间/地点锚点，严格按玩家设定直接写出第 1 幕（附带 3 项 choices 选项）并调用 commit_turn 揭幕。"
    );
  }
});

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
  genesisEntry: GenesisEntry,
  openSlots: openSlotsModal,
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
