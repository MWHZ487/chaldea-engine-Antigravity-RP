/**
 * Chaldea Engine · V0.1.5 双模式纯净舞台主控
 * - 苍蓝渐变侧栏菜单（阅读历史 / 存档 / 读档 / 环境设置 / 返回标题）
 * - 深海夜蓝菱形发光滑块环境设置（音量：背景音乐/音效；文字与自动阅读：速度预设/字间隔/文字淡入/自动阅读间隔）
 * - 书本统一入口：STATUS（状态/地图/用语辞典） / EXTRA（CG回想/音乐室/历代记录）
 * - 裸浮放大无框无数字令咒 + 回合内阻塞确认弹窗
 */

import { createGenesisLoader } from "./vfx/genesis_loader.js?v=20261223v24";
import { createGenesisEntry } from "./genesis_entry.js?v=20261223v24";
import { createInterludeController } from "./interlude.js?v=20261223v19";
import { COMMAND_SEAL_STYLES, playCommandSealVfx } from "./vfx/command_seal.js?v=20261223v19";
import { createAudioPlayer } from "./audio_player.js?v=20261223v19";

const CLIENT_UI_VERSION = "20261223v19";
const STORAGE_KEY = "chaldea_stage_prefs_v3";
const SLOTS_KEY = "chaldea_reader_slots_v1";

const DEFAULT_PREFS = Object.freeze({
  mode: "vn",
  charDelayMs: 25,
  textFadeMs: 160,
  autoReadSec: 1.5,
  speedPreset: "default",
  sealStyle: "fujimaru",
  lockAspect16x9: false
});

const BODY_PART_LABELS = {
  head: "头部",
  chest: "胸 / 灵核",
  left_arm: "左臂",
  right_arm: "右臂",
  legs: "双腿",
  feet: "双足",
  attire: "衣装"
};

const BODY_PART_ORDER = ["head", "chest", "left_arm", "right_arm", "legs", "feet", "attire"];
const BODY_PART_EN = {
  head: "HEAD",
  chest: "THORAX",
  left_arm: "L-ARM",
  right_arm: "R-ARM",
  legs: "LEGS",
  feet: "FEET",
  attire: "ATTIRE"
};
const SOMATIC_LEVEL_LABELS = {
  intact: "完好",
  light: "轻损",
  heavy: "重创",
  critical: "危殆",
  unknown: "未知"
};
const STAT_LABELS = {
  STR: "筋力",
  END: "耐久",
  AGI: "敏捷",
  MANA: "魔力",
  LCK: "幸运",
  NP: "宝具"
};
const TIER_TITLES = {
  0: "ORDINARY · 普通人",
  1: "MAGUS · 正规魔术师",
  2: "APEX HUMAN · 人类天花板",
  3: "STANDARD SERVANT · 常规英灵",
  4: "TOP SERVANT · 一流大英灵",
  5: "EXEMPLAR · 破格英灵",
  6: "DIVINE / GRAND · 神灵分灵",
  7: "CHIEF GOD / BEAST · 主神级",
  8: "ULTIMATE ONE · 终极一"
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

const OPENING_PROMPT_STORAGE_KEY = "chaldea_last_opening_prompt_v1";
const AUTO_PROMPT_ACK_TIMEOUT_MS = 12000;
let awaitingOpeningReveal = false;
let openingFallbackTimer = null;
let pendingOpeningVnRender = false;
let lastOpeningPromptText = "";
let pendingAutoPrompt = null;

try {
  lastOpeningPromptText = String(sessionStorage.getItem(OPENING_PROMPT_STORAGE_KEY) || "");
} catch { /* ignore */ }

function setLastOpeningPromptText(text) {
  const clean = String(text || "").trim();
  if (!clean) return;
  lastOpeningPromptText = clean;
  try {
    sessionStorage.setItem(OPENING_PROMPT_STORAGE_KEY, clean);
  } catch { /* ignore */ }
}

function getFallbackOpeningPrompt() {
  if (lastOpeningPromptText) return lastOpeningPromptText;
  const wl = stageState.worldline ? `当前世界线「${stageState.worldline}」` : "当前世界线";
  return `继续跑团：${wl}已完成创世落盘但尚未生成第 1 幕序章。请静默加载 run-trpg 技能并调用 resume_session() 核对当前状态，然后立即调用 commit_turn 落盘并推回第 1 幕开场。`;
}

function clearPendingAutoPrompt() {
  if (pendingAutoPrompt && pendingAutoPrompt.timer) {
    clearTimeout(pendingAutoPrompt.timer);
  }
  pendingAutoPrompt = null;
}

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
    const promptText = getFallbackOpeningPrompt();
    GenesisLoader.setWaitingHint({
      phase: "正在重新向导演发送开场指令……",
      log: lastOpeningPromptText
        ? "[HOST] 重新触发开团指令，等待 AI 落盘第 1 幕..."
        : "[HOST] 本地未缓存原指令，已按当前世界线重建开团指令并重新投递...",
      showSkip: true,
      showRetry: false
    });
    notifyParentAutoPrompt("genesis_complete", promptText);
  }
});
const AudioPlayer = createAudioPlayer();
let GenesisEntry = null;
const InterludeUI = createInterludeController({
  onJumpNextWorldline: archiveId => {
    InterludeUI.close();
    if (GenesisEntry) {
      GenesisEntry.open({
        allowResume: false,
        startStep: "inherit",
        currentDifficulty: stageState.difficulty,
        preselectArchiveId: archiveId || null
      });
    }
  },
  onReturnTitle: () => {
    InterludeUI.close();
    if (GenesisEntry) {
      GenesisEntry.open({
        allowResume: false,
        startStep: "title",
        currentDifficulty: stageState.difficulty
      });
    }
  },
  onOpenLoadModal: () => {
    if (typeof openSlotsModal === "function") openSlotsModal("load");
  }
});
let interludeAuditTimer = null;
const CONCLUDE_AUDIT_PROMPT =
  "【幕间结团审计】玩家已确认结束当前世界线并进入幕间结算。" +
  "请立即静默调用 get_interlude_audit_pack() 读取本局阶段大总结、单幕摘要、客观统计及按剧本过滤的未解锁成就清单，" +
  "严格依据摘要勾选真正达成的成就 ID（每条附一句结合本局经历的评语 unlock_note），" +
  "并创作 1 枚本局专属灵基铭牌 custom_epitaph（title/desc），" +
  "最后调用 archive_campaign(ending_type, ending_title, final_summary, fgo_tags, matched_achievements, custom_epitaph, ending_badge, ending_subtitle) 完成结案并推入幕间结算界面（原创/特异收尾可用 SPECIAL_END 并自定义 ending_badge 与 ending_subtitle）。";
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
  supportsServants: true,
  difficulty: "STANDARD",
  startMode: "master",
  masterId: null,
  playerServant: null,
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
  visitedBgs: [],
  visitedLocations: [],
  galleryFilter: "all",
  codexCharId: null,
  scenarioTitle: "",
  scenarioSubtitle: "",
  statusCharId: null,
  worldbook: { visibility: "", entries: [] },
  worldbookSearch: "",
  worldbookAllOpen: false,
  inventoryItems: [],
  sessionRecords: { arcs: [], recent_entries: [], covenants: [] },
  fogEnforced: false,
  audioLibrary: { tags_enum: [], bgm: [] },
  activeMusicTag: "",
  musicSearch: "",
  worldlineMode: "LOOSE",
  endingState: { can_conclude: false, unlock_reasons: [], proposal: null, last_archive_id: null }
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
const portraitImgEl = document.getElementById("portrait-img");
const hudLogBtn = document.getElementById("hud-log-btn");
const hudAutoBtn = document.getElementById("hud-auto-btn");

// 本地立绘库（来自 /api/portraits，零硬编码即插即用）
const portraitState = {
  loaded: false,
  portraits: {},
  avatars: {},
  folders: {},
  aliases: {},
  meta: {},
  currentCharId: "",
  currentUrl: "",
  lastShownSourceIndex: -1,
};

const EXPRESSION_ALIASES = {
  "普通": "normal", "默认": "normal", "平静": "normal", "default": "normal", "neutral": "normal",
  "微笑": "smile", "笑": "smile", "开心": "happy", "大笑": "happy", "喜悦": "happy",
  "愤怒": "angry", "生气": "angry", "恼怒": "angry", "怒": "angry", "吼": "angry",
  "悲伤": "sad", "伤心": "sad", "哭": "sad", "哀伤": "sad", "低落": "sad",
  "惊讶": "surprised", "震惊": "surprised", "惊": "surprised", "意外": "surprised",
  "严肃": "serious", "冷峻": "serious", "认真": "serious", "冷漠": "serious",
  "战斗": "battle", "战意": "battle", "警惕": "battle", "攻击": "battle",
  "害羞": "blush", "脸红": "blush", "羞涩": "blush",
  "得意": "smug", "冷笑": "smug", "嘲讽": "smug", "坏笑": "smug",
  "疲惫": "tired", "虚弱": "tired", "受伤": "tired",
};

async function loadPortraitLibrary() {
  try {
    const res = await fetch("/api/portraits");
    if (!res.ok) return;
    const data = await res.json();
    portraitState.portraits = data.portraits || {};
    portraitState.avatars = data.avatars || {};
    portraitState.folders = data.folders || {};
    portraitState.aliases = data.aliases || {};
    portraitState.meta = data.meta || {};
    portraitState.loaded = true;
    if (prefs.mode === "vn" && vnCursor.segments.length > 0 && !stageState.activeCgId) {
      updatePortraitForSegment(vnCursor.segments[vnCursor.index], vnCursor.index);
    }
    if (Array.isArray(stageState.archiveEntities) && stageState.archiveEntities.length > 0) {
      renderStatusSheet();
    }
  } catch { /* ignore */ }
}

function resolveEntityAvatarUrl(ent) {
  if (!ent) return "";
  // 玩家自己的从者/角色及已揭露角色始终展示头像；未看破且无档案的敌方 NPC 保持剪影/职阶徽章
  const canReveal = Boolean(ent.is_player_servant || ent.is_self || ent.true_name_known !== false || ent.sheet);
  if (!canReveal) return "";
  const candidates = [ent.char_id, ent.true_name, ent.display_name];
  for (const raw of candidates) {
    const s = String(raw || "").trim();
    if (!s) continue;
    const low = s.toLowerCase();
    if (portraitState.avatars[s]) return portraitState.avatars[s];
    if (portraitState.avatars[low]) return portraitState.avatars[low];
    const ali = portraitState.aliases[s] || portraitState.aliases[low];
    if (ali && portraitState.avatars[ali]) return portraitState.avatars[ali];
    if (portraitState.portraits[s]?.normal) return portraitState.portraits[s].normal;
    if (portraitState.portraits[low]?.normal) return portraitState.portraits[low].normal;
    if (ali && portraitState.portraits[ali]?.normal) return portraitState.portraits[ali].normal;
  }
  return "";
}

function normalizeExpressionKey(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return "normal";
  if (EXPRESSION_ALIASES[s]) return EXPRESSION_ALIASES[s];
  for (const [k, v] of Object.entries(EXPRESSION_ALIASES)) {
    if (s.includes(k)) return v;
  }
  return s;
}

function extractPortraitHint(rawPortrait) {
  if (!rawPortrait) return "";
  if (typeof rawPortrait === "string") return rawPortrait.trim();
  if (typeof rawPortrait === "object") {
    return String(rawPortrait.entity || rawPortrait.char_id || rawPortrait.id || "").trim();
  }
  return "";
}

function resolvePortraitCharId(seg) {
  const portraitHint = extractPortraitHint(seg.portrait);
  const rawCandidates = [portraitHint, seg.char_id, seg.speaker_id, seg.speaker];
  const candidates = [];
  for (const item of rawCandidates) {
    const s = String(item || "").trim();
    if (!s) continue;
    if (s === "player_servant" && stageState.playerServant) {
      candidates.push(String(stageState.playerServant).trim());
    } else if ((s === "player_master" || s === "master") && stageState.masterId) {
      candidates.push(String(stageState.masterId).trim());
    }
    candidates.push(s);
  }
  for (const s of candidates) {
    // 尊重真名迷雾：未明身份且无显式 char_id/portrait 时不强行匹配真名
    if (portraitState.portraits[s]) return s;
    const low = s.toLowerCase();
    if (portraitState.portraits[low]) return low;
    if (portraitState.aliases[s] && portraitState.portraits[portraitState.aliases[s]]) {
      return portraitState.aliases[s];
    }
    if (portraitState.aliases[low] && portraitState.portraits[portraitState.aliases[low]]) {
      return portraitState.aliases[low];
    }
  }
  return "";
}

function hidePortrait() {
  if (!portraitImgEl) return;
  portraitImgEl.classList.remove("is-visible", "is-dimmed");
  portraitState.currentCharId = "";
  portraitState.currentUrl = "";
  portraitState.lastShownSourceIndex = -1;
}

function doesPortraitReappearInTurn(charId, fromIdx) {
  if (!charId || !Array.isArray(vnCursor.segments)) return false;
  for (let i = Math.max(0, Number(fromIdx || 0) + 1); i < vnCursor.segments.length; i += 1) {
    const s = vnCursor.segments[i];
    if (!s) continue;
    if (s.hide_portrait) return false;
    const nextHint = extractPortraitHint(s.portrait);
    const nextIsSpeaking = (s.type === "dialogue" || s.type === "thought") && Boolean(s.speaker || s.char_id || nextHint);
    if (!nextIsSpeaking && !nextHint) continue;
    if (isPlayerSpeaker(s.speaker) && (!nextHint || isPlayerSpeaker(nextHint))) continue;
    const nextCid = resolvePortraitCharId(s);
    if (nextCid === charId) return true;
    if (nextCid && nextCid !== charId) return false;
  }
  return false;
}

function shouldKeepCurrentPortraitDimmed(seg, segIdx) {
  if (!portraitState.currentUrl || !portraitState.currentCharId) return false;
  const idxNum = Number(segIdx || 0);
  const srcIdx = Number.isFinite(Number(seg && seg._sourceIndex)) ? Number(seg._sourceIndex) : idxNum;
  const sourceGap = portraitState.lastShownSourceIndex >= 0 ? (srcIdx - portraitState.lastShownSourceIndex) : 99;
  if (sourceGap < 0) return false;
  const reappears = doesPortraitReappearInTurn(portraitState.currentCharId, idxNum);
  if (seg && seg.type === "thought") {
    return reappears && sourceGap <= 2;
  }
  if (reappears) {
    return sourceGap <= 2;
  }
  return sourceGap <= 1;
}

function updatePortraitForSegment(seg, segIdx = vnCursor.index) {
  if (!portraitImgEl) return;
  if (!seg || seg.hide_portrait || stageState.activeCgId || prefs.mode !== "vn") {
    hidePortrait();
    return;
  }
  const portraitHint = extractPortraitHint(seg.portrait);
  const hasExplicitPortrait = Boolean(portraitHint);
  const isPlayerSeg = isPlayerSpeaker(seg.speaker);
  const isPlayerOnlyPortrait = isPlayerSeg && (!hasExplicitPortrait || isPlayerSpeaker(portraitHint));
  const isSpeaking = (seg.type === "dialogue" || seg.type === "thought") && Boolean(seg.speaker || seg.char_id || hasExplicitPortrait);
  if ((!isSpeaking && !hasExplicitPortrait) || isPlayerOnlyPortrait) {
    if (shouldKeepCurrentPortraitDimmed(seg, segIdx)) {
      portraitImgEl.classList.remove("is-visible");
      portraitImgEl.classList.add("is-dimmed");
    } else {
      hidePortrait();
    }
    return;
  }
  const cid = resolvePortraitCharId(seg);
  if (!cid) {
    if (isSpeaking && !isPlayerSeg) {
      hidePortrait();
      return;
    }
    if (shouldKeepCurrentPortraitDimmed(seg, segIdx)) {
      portraitImgEl.classList.remove("is-visible");
      portraitImgEl.classList.add("is-dimmed");
    } else {
      hidePortrait();
    }
    return;
  }
  const exprMap = portraitState.portraits[cid] || {};
  const exprKey = normalizeExpressionKey(seg.expression || seg.emotion || seg.mood);
  const url = exprMap[exprKey] || exprMap.normal || Object.values(exprMap)[0] || "";
  if (!url) {
    hidePortrait();
    return;
  }
  const shouldDim = seg.type === "thought";
  const srcIdx = Number.isFinite(Number(seg._sourceIndex)) ? Number(seg._sourceIndex) : Number(segIdx || 0);
  if (portraitState.currentUrl !== url) {
    portraitImgEl.src = url;
    portraitImgEl.alt = cid;
    portraitState.currentCharId = cid;
    portraitState.currentUrl = url;
  }
  portraitState.lastShownSourceIndex = srcIdx;
  portraitImgEl.classList.toggle("is-visible", !shouldDim);
  portraitImgEl.classList.toggle("is-dimmed", shouldDim);
}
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
const statusEntityTabsEl = document.getElementById("status-entity-tabs");
const statusSheetEl = document.getElementById("status-sheet");
const statusCommandLogEl = document.getElementById("status-command-log");
const statusCommandLogListEl = document.getElementById("status-command-log-list");
const mapCurrentBannerEl = document.getElementById("map-current-banner");
const fuyukiMapSvgEl = document.getElementById("fuyuki-map-svg");
const mapNodeListEl = document.getElementById("map-node-list");
const loreRevealedListEl = document.getElementById("lore-revealed-list");
const codexCharDetailEl = document.getElementById("codex-char-detail");
const loreEntityCountEl = document.getElementById("lore-entity-count");
const codexLocCountEl = document.getElementById("codex-loc-count");
const codexLocGridEl = document.getElementById("codex-loc-grid");
const worldbookListEl = document.getElementById("worldbook-list");
const worldbookCountEl = document.getElementById("worldbook-count");
const worldbookSearchEl = document.getElementById("worldbook-search");
const worldbookVisibilityBadgeEl = document.getElementById("worldbook-visibility-badge");
const worldbookToggleAllBtn = document.getElementById("worldbook-toggle-all");
const collectionTopbarMetaEl = document.getElementById("collection-topbar-meta");
const galleryFilterBarEl = document.getElementById("gallery-filter-bar");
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
const canonEventSlider = document.getElementById("canon-event-slider");
const canonEventNum = document.getElementById("canon-event-num");
const shadowActivitySlider = document.getElementById("shadow-activity-slider");
const shadowActivityNum = document.getElementById("shadow-activity-num");
const actCgToggleBtn = document.getElementById("act-cg-toggle");
const cfgDirectorModelSelect = document.getElementById("cfg-director-model");
const cfgRefreshModelsBtn = document.getElementById("cfg-refresh-models-btn");
const cfgDirectorModelStatus = document.getElementById("cfg-director-model-status");
const cfgResetDefaultsBtn = document.getElementById("cfg-reset-defaults-btn");

const DEFAULT_GAMEPLAY_CFG = Object.freeze({
  canon_event_scale: 100,
  shadow_activity_scale: 100,
  cg_enabled: true,
  director_model: ""
});

let gameplayCfg = { ...DEFAULT_GAMEPLAY_CFG };
let gameplaySaveTimer = null;
let cachedDirectorModels = [];

function normalizeGameplayCfg(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const canon = Number(src.canon_event_scale ?? DEFAULT_GAMEPLAY_CFG.canon_event_scale);
  const shadow = Number(src.shadow_activity_scale ?? DEFAULT_GAMEPLAY_CFG.shadow_activity_scale);
  return {
    canon_event_scale: Number.isFinite(canon) ? Math.max(0, Math.min(100, Math.round(canon))) : 100,
    shadow_activity_scale: Number.isFinite(shadow) ? Math.max(50, Math.min(200, Math.round(shadow))) : 100,
    cg_enabled: src.cg_enabled !== undefined ? Boolean(src.cg_enabled) : true,
    director_model: String(src.director_model || "").trim()
  };
}

function getModelDisplayLabel(modelId) {
  const clean = String(modelId || "").trim();
  if (!clean) return "agy 默认";
  const found = cachedDirectorModels.find(m => m.id === clean);
  return found ? (found.label || clean) : clean;
}

function updateDirectorModelStatus(labelText = "") {
  if (!cfgDirectorModelStatus) return;
  const eff = labelText || getModelDisplayLabel(gameplayCfg.director_model);
  cfgDirectorModelStatus.textContent = `当前生效：${eff}`;
}

async function fetchDirectorModels(forceRefresh = false) {
  if (!cfgDirectorModelSelect) return;
  try {
    if (cfgDirectorModelStatus && forceRefresh) {
      cfgDirectorModelStatus.textContent = "正在刷新可用模型列表……";
    }
    const res = await fetch(forceRefresh ? "/api/director/models?refresh=1" : "/api/director/models");
    if (!res.ok) throw new Error("http_err");
    const data = await res.json();
    const list = Array.isArray(data.models) ? data.models : [];
    cachedDirectorModels = list;
    const desired = String(gameplayCfg.director_model || data.configured_model || "").trim();

    cfgDirectorModelSelect.innerHTML = "";
    const defOpt = document.createElement("option");
    defOpt.value = "";
    defOpt.textContent = "跟随 agy 默认模型";
    cfgDirectorModelSelect.appendChild(defOpt);
    let hasDesired = desired === "";
    for (const m of list) {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = `${m.label || m.id} (${m.id})`;
      if (m.id === desired) hasDesired = true;
      cfgDirectorModelSelect.appendChild(opt);
    }
    if (!hasDesired && desired) {
      const customOpt = document.createElement("option");
      customOpt.value = desired;
      customOpt.textContent = `${desired}（已保存）`;
      cfgDirectorModelSelect.appendChild(customOpt);
    }
    cfgDirectorModelSelect.value = desired;
    updateDirectorModelStatus(data.active_model_label || getModelDisplayLabel(desired));
  } catch {
    if (cfgDirectorModelStatus) {
      cfgDirectorModelStatus.textContent = "模型列表读取失败（请确认本机 agy 可用）";
    }
  }
}

async function fetchGameplayConfig() {
  try {
    const res = await fetch("/api/config/gameplay");
    if (res.ok) {
      const data = await res.json();
      if (data && data.config) {
        gameplayCfg = normalizeGameplayCfg(data.config);
        syncConfigControls();
      }
    }
  } catch { /* ignore */ }
  fetchDirectorModels(false);
}

function scheduleSaveGameplayConfig() {
  clearTimeout(gameplaySaveTimer);
  gameplaySaveTimer = setTimeout(async () => {
    try {
      const res = await fetch("/api/config/gameplay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gameplayCfg)
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.config) gameplayCfg = normalizeGameplayCfg(data.config);
      }
    } catch { /* ignore */ }
  }, 150);
}

/* =====================================================================
   偏好设置与菱形滑块同步
   ===================================================================== */
function loadPrefs() {
  const defaults = { ...DEFAULT_PREFS };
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
  if (hudAutoBtn) {
    hudAutoBtn.setAttribute("aria-pressed", String(Boolean(vnCursor.autoPlay)));
    hudAutoBtn.classList.toggle("is-active", Boolean(vnCursor.autoPlay));
  }
  actMuteBtn.setAttribute("aria-pressed", String(audioState.muted));
  actMuteBtn.textContent = `静音：${audioState.muted ? "开" : "关"}`;
  actRatioBtn.setAttribute("aria-pressed", String(Boolean(prefs.lockAspect16x9)));
  actRatioBtn.textContent = `16:9 适配：${prefs.lockAspect16x9 ? "开" : "关"}`;
  document.body.classList.toggle("lock-aspect-16-9", Boolean(prefs.lockAspect16x9));

  if (canonEventSlider && canonEventNum) {
    canonEventSlider.value = String(gameplayCfg.canon_event_scale);
    canonEventNum.value = String(gameplayCfg.canon_event_scale);
    paintSliderFill(canonEventSlider);
  }
  if (shadowActivitySlider && shadowActivityNum) {
    shadowActivitySlider.value = String(gameplayCfg.shadow_activity_scale);
    shadowActivityNum.value = String(gameplayCfg.shadow_activity_scale);
    paintSliderFill(shadowActivitySlider);
  }
  document.querySelectorAll("#freedom-preset-group .cfg-preset-btn").forEach(btn => {
    const c = Number(btn.dataset.canon);
    const s = Number(btn.dataset.shadow);
    btn.classList.toggle("active", c === gameplayCfg.canon_event_scale && s === gameplayCfg.shadow_activity_scale);
  });
  if (actCgToggleBtn) {
    const on = Boolean(gameplayCfg.cg_enabled);
    actCgToggleBtn.setAttribute("aria-pressed", String(on));
    actCgToggleBtn.classList.toggle("active", on);
    actCgToggleBtn.textContent = on ? "实时 CG：开（宿主原生生图）" : "实时 CG：关（纯文字模型模式）";
  }
  if (cfgDirectorModelSelect) {
    cfgDirectorModelSelect.value = String(gameplayCfg.director_model || "");
    updateDirectorModelStatus();
  }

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
  document.querySelectorAll("#freedom-preset-group .cfg-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    gameplayCfg.canon_event_scale = Number(btn.dataset.canon ?? 100);
    gameplayCfg.shadow_activity_scale = Number(btn.dataset.shadow ?? 100);
    syncConfigControls();
    scheduleSaveGameplayConfig();
  });
});

if (actCgToggleBtn) {
  actCgToggleBtn.addEventListener("click", () => {
    gameplayCfg.cg_enabled = !gameplayCfg.cg_enabled;
    syncConfigControls();
    scheduleSaveGameplayConfig();
  });
}

if (cfgResetDefaultsBtn) {
  cfgResetDefaultsBtn.addEventListener("click", async () => {
    clearTimeout(gameplaySaveTimer);
    Object.assign(prefs, DEFAULT_PREFS);
    savePrefs();
    AudioPlayer.setBgmVolume(0.70);
    AudioPlayer.setSfxVolume(0.85);
    AudioPlayer.setMuted(false);
    vnCursor.autoPlay = false;
    clearTimeout(vnCursor.autoTimer);
    applyMode("vn");
    gameplayCfg = { ...DEFAULT_GAMEPLAY_CFG };
    try {
      const res = await fetch("/api/config/gameplay/reset", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data && data.config) gameplayCfg = normalizeGameplayCfg(data.config);
      }
    } catch { /* ignore */ }
    syncConfigControls();
    showInterceptToast({ message: "已恢复全部默认环境与自由度设置" });
  });
}

document.querySelectorAll("#mode-switch .cfg-preset-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.mode === valid);
  });
  savePrefs();

  if (valid === "novel") {
    clearTimeout(vnCursor.autoTimer);
    hidePortrait();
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
  hidePortrait();
  cgImgEl.style.backgroundImage = `url("${url}")`;
  cgImgEl.classList.add("loaded");
}

function archiveCgItem(item) {
  if (!item || !item.cg_id) return;
  const normalized = {
    cg_id: item.cg_id,
    turn_no: item.turn_no ?? null,
    url: item.url || (item.file ? `/asset/cg/${item.file}` : `/asset/cg/${item.cg_id}.png`),
    title: item.title || item.cg_id,
    worldline: String(item.worldline || item.scenario_id || "").trim(),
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
  const itemWl = String(payload.worldline || payload.scenario_id || "").trim();
  if (itemWl && stageState.worldline && itemWl !== stageState.worldline) return;
  const eventTurn = payload.turn_no != null ? Number(payload.turn_no) : null;
  if (eventTurn === null || eventTurn === 0 || eventTurn === Number(stageState.turnNo)) {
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
  const rawCgList = Array.isArray(stageState.cgArchive) ? stageState.cgArchive : [];
  const cgList = rawCgList.filter(item => !item.worldline || !stageState.worldline || item.worldline === stageState.worldline);
  const bgList = Array.isArray(stageState.visitedBgs) ? stageState.visitedBgs : [];
  const filter = stageState.galleryFilter || "all";
  if (archiveCountBadgeEl) archiveCountBadgeEl.textContent = String(cgList.length + bgList.length);
  if (galleryFilterBarEl) {
    galleryFilterBarEl.querySelectorAll("[data-gallery-filter]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.galleryFilter === filter);
    });
  }
  if (!cgArchiveGridEl) return;

  const combined = [];
  if (filter === "all" || filter === "cg") {
    for (const item of cgList) {
      combined.push({
        kind: "cg",
        url: item.url,
        title: item.title || item.cg_id || "未命名 CG",
        badge: item.turn_no != null ? `ACT ${item.turn_no}` : "CG",
        turn_no: item.turn_no,
        cg_id: item.cg_id,
      });
    }
  }
  if (filter === "all" || filter === "bg") {
    for (const bg of bgList) {
      combined.push({
        kind: "bg",
        url: bg.url,
        title: bg.location_name || bg.bg_id || "场景空镜",
        badge: [bg.time_slot || "空镜", bg.day != null ? `D${bg.day}` : ""].filter(Boolean).join(" · "),
        turn_no: null,
        cg_id: bg.bg_id || bg.url,
      });
    }
  }

  if (combined.length === 0) {
    const emptyMsg = filter === "cg"
      ? ["尚无已收录的剧情 CG", "首次登场、宝具解放、令咒爆发、重大战损与关键转折所生成的名场面 CG 会陈列于此。"]
      : filter === "bg"
        ? ["尚无已触发的场景空镜", "本局实际踏足与触发过的地点背景图，会自动按去重列表收录于此。"]
        : ["尚无已收录的画面", "剧情中触发的 CG 与实际踏足过的场景空镜，会以 16:9 画廊形式自动收录于此。"];
    cgArchiveGridEl.innerHTML = `<div class="collection-empty">
      <span class="collection-empty-mark" aria-hidden="true">◇</span>
      <strong>${emptyMsg[0]}</strong>
      <p>${emptyMsg[1]}</p>
    </div>`;
    return;
  }
  cgArchiveGridEl.innerHTML = "";
  for (const item of combined) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cg-card" + (item.kind === "bg" ? " is-bg-card" : "");
    card.addEventListener("click", () => openCgLightbox(item));
    const img = document.createElement("img");
    img.className = "cg-card-thumb";
    img.src = item.url;
    img.alt = item.title;
    img.loading = "lazy";
    const meta = document.createElement("div");
    meta.className = "cg-card-meta";
    meta.innerHTML = `<div class="cg-card-turn"></div><div class="cg-card-title"></div>`;
    meta.querySelector(".cg-card-turn").textContent = `${item.kind === "bg" ? "BG · " : ""}${item.badge}`;
    meta.querySelector(".cg-card-title").textContent = item.title;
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
    return s === "player_servant" || (stageState.playerServant && s === stageState.playerServant);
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

let _chaldeaWebBridgeEnabled = false;
window.addEventListener("message", (ev) => {
  if (ev.source !== window || !ev.data || typeof ev.data !== "object") return;
  if (ev.data.type === "CHALDEA_BRIDGE_READY") {
    _chaldeaWebBridgeEnabled = Boolean(ev.data.enabled);
  } else if (ev.data.type === "CHALDEA_BRIDGE_STATUS") {
    const auditEl = document.getElementById("interlude-audit-status");
    if (ev.data.status === "progress") {
      if (typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning()) {
        GenesisLoader.setProgress(48, ev.data.message || "正在通过后台 Gemini 网页端生成开场……", `[WEB_BRIDGE] ${ev.data.message || ""}`);
      } else {
        setStagePendingState(true, ev.data.message || "后台 Gemini 网页端推演中……");
      }
      if (auditEl && ev.data.eventName === "conclude_campaign") {
        auditEl.textContent = ev.data.message || "后台 Gemini 网页端正在执行终局成就审计……";
      }
    } else if (ev.data.status === "waiting_manual") {
      if (typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning()) {
        GenesisLoader.setWaitingHint({
          phase: "已填入 Gemini 输入框，请切过去点发送……",
          log: `[WEB_BRIDGE] ${ev.data.message || ""}`,
          showSkip: true,
          showRetry: true
        });
      }
      setStagePendingState(true, ev.data.message || "已填入后台 Gemini 输入框，请切过去点发送……");
      if (auditEl && ev.data.eventName === "conclude_campaign") {
        auditEl.textContent = ev.data.message || "审计包已填入 Gemini 输入框，请切过去点发送……";
      }
    } else if (ev.data.status === "done") {
      setStagePendingState(false);
      if (typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning() && stageState.turns.length === 0) {
        GenesisLoader.setWaitingHint({
          phase: "后台 Gemini 已就绪 · 点击下方重试立即生成第 1 幕",
          log: `[WEB_BRIDGE] ${ev.data.receipt || ""}`,
          showSkip: true,
          showRetry: true
        });
      }
      if (auditEl && ev.data.eventName === "conclude_campaign") {
        auditEl.textContent = ev.data.receipt || "终局归档完成。";
      }
    } else if (ev.data.status === "error") {
      setStagePendingState(false);
      choiceState.submittedTurnNo = -1;
      if (typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning()) {
        GenesisLoader.setWaitingHint({
          phase: "后台 Gemini 网页桥接中断 · 可点击下方重试",
          log: `[WEB_BRIDGE] ${ev.data.message || "桥接失败"}`,
          showSkip: true,
          showRetry: true
        });
      } else if (stageState.turns.length > 0) {
        openStageChoices();
      }
      showInterceptToast({ message: ev.data.message || "Gemini 网页桥接失败" });
      if (auditEl && ev.data.eventName === "conclude_campaign") {
        auditEl.textContent = ev.data.message || "终局审计失败，可在右上角胶囊点「抓最新回复重提交」。";
      }
    }
  }
});

async function dispatchBackendDirectorFallback(eventName, text, reasonPrefix = "") {
  if (_chaldeaWebBridgeEnabled && (eventName === "player_action" || eventName === "genesis_complete" || eventName === "conclude_campaign")) {
    window.postMessage({ type: "CHALDEA_BRIDGE_DISPATCH", eventName, text }, "*");
    if (eventName === "genesis_complete" && typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning()) {
      GenesisLoader.setProgress(25, "已转交后台 Gemini 网页端标签页 · 正在生成开场演出……", "[WEB_BRIDGE] 派发首幕至后台 Gemini");
    } else if (eventName === "conclude_campaign") {
      const stEl = document.getElementById("interlude-audit-status");
      if (stEl) {
        stEl.textContent = "已转交后台 Gemini 网页端执行终局摘要与成就审计……";
      }
    } else {
      setStagePendingState(true, "已转交后台 Gemini 网页端标签页 · 正在推演下一幕……");
    }
    return true;
  }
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
      const cidNote = data.conversation_id ? `（会话 ${String(data.conversation_id).slice(0, 8)}）` : "";
      const modelNote = data.model_label ? ` · ${data.model_label}` : "";
      const prefix = reasonPrefix ? `${reasonPrefix}；` : "";
      if (eventName === "genesis_complete" && GenesisLoader.isRunning()) {
        GenesisLoader.setProgress(
          20,
          `已转交无项目后台会话${cidNote}${modelNote} · 首次开团可能需要等待约 1–2 分钟，请耐心等候……`,
          `[BACKEND] ${prefix}已通过无项目后台 agy 会话自动开团${cidNote}${modelNote}`
        );
      } else if (eventName === "player_action") {
        setStagePendingState(true, `已转交无项目后台会话${cidNote}${modelNote} · 正在推演下一幕……`);
      } else if (eventName === "conclude_campaign") {
        const stEl = document.getElementById("interlude-audit-status");
        if (stEl) {
          stEl.textContent = `已转交无项目后台会话${cidNote}${modelNote}执行摘要与成就审计，完成后将自动揭晓幕间……`;
        }
      } else {
        showInterceptToast({ message: `${prefix}已在无项目后台会话${cidNote}${modelNote}接续当前局面。` });
      }
      return true;
    }
    if (data && data.message) {
      handleAutoPromptFailure(eventName, text, data.error || data.message);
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
        : `世界线已就绪 · 后台会话唤醒未成功（${reason}）`,
      log: isNoSurface
        ? "最左侧全局栏脱离当前项目工作区；在项目内右侧栏 + 打开即可无对话自动在后台建新会话"
        : `触发失败：${reason}（已复制指令到剪贴板，可重试）`,
      showSkip: true,
      showRetry: true
    });
  } else {
    setStagePendingState(false);
    if (text) { try { navigator.clipboard?.writeText(text); } catch { /* ignore */ } }
    showInterceptToast({
      message: isNoSurface
        ? "最左侧全局栏脱离项目工作区；请从项目内右侧栏（+ > Chaldea Stage）进入以启用无对话后台自动开新会话。"
        : `自动唤醒后台会话未成功（${reason}），已复制指令到剪贴板。`
    });
  }
}

async function notifyParentAutoPrompt(eventName, text) {
  if (!text) return;
  if (eventName === "genesis_complete") setLastOpeningPromptText(text);
  clearPendingAutoPrompt();
  try {
    if (window.parent && window.parent !== window) {
      const ackToken = `${eventName}:${Date.now()}`;
      const timer = setTimeout(async () => {
        if (!pendingAutoPrompt || pendingAutoPrompt.token !== ackToken) return;
        const staleText = pendingAutoPrompt.text;
        const staleEvent = pendingAutoPrompt.event;
        pendingAutoPrompt = null;
        const backendOk = await dispatchBackendDirectorFallback(staleEvent, staleText, "宿主壳页 12s 无回执");
        if (!backendOk) handleAutoPromptFailure(staleEvent, staleText, "host_ack_timeout");
      }, AUTO_PROMPT_ACK_TIMEOUT_MS);
      pendingAutoPrompt = { token: ackToken, event: eventName, text, timer };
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
  const fallbackFromPending = pendingAutoPrompt && pendingAutoPrompt.event === (d.event || pendingAutoPrompt.event)
    ? pendingAutoPrompt.text
    : "";
  clearPendingAutoPrompt();
  if (d.ok) {
    const isBgNew = d.mode === "antigravity_bg_new";
    const cidNote = d.conversationId ? `（${String(d.conversationId).slice(0, 8)}）` : "";
    if (d.event === "genesis_complete" && GenesisLoader.isRunning()) {
      GenesisLoader.setProgress(
        22,
        isBgNew
          ? `已在项目后台新建跑团对话${cidNote} · 正在编织第 1 幕（可能需要等待约 1–2 分钟）……`
          : "已发送至当前绑定对话 · 等待编织第 1 幕序章（可能需要等待约 1–2 分钟）……",
        isBgNew ? `[HOST] 已在项目后台新建对话${cidNote}并原地绑定舞台` : "[HOST] 已自动向当前绑定对话发送开团指令"
      );
    } else if (d.event === "player_action") {
      setStagePendingState(
        true,
        isBgNew ? `已在后台新建对话${cidNote}接续抉择 · 等待下一幕……` : "已发送至当前绑定对话 · 等待导演编织下一幕……"
      );
    } else if (d.event === "conclude_campaign") {
      const stEl = document.getElementById("interlude-audit-status");
      if (stEl) {
        stEl.textContent = isBgNew
          ? `已在项目后台新建对话${cidNote}执行摘要与成就审计，完成后将自动揭晓幕间……`
          : "已向当前绑定对话发送结案审计指令，完成后将自动揭晓幕间……";
      }
    } else {
      showInterceptToast({
        message: isBgNew ? `已在后台新建对话${cidNote}并接续当前存档。` : "已自动向当前绑定对话发送开场/续团指令。"
      });
    }
    return;
  }
  // 若宿主 iframe 无法走 ui/message（如处在脱离项目工作区的最左侧全局栏），自动降级尝试后端常驻 agy 后台会话
  const fallbackText = d.text || fallbackFromPending || (d.event === "genesis_complete" ? getFallbackOpeningPrompt() : "");
  const backendOk = fallbackText
    ? await dispatchBackendDirectorFallback(d.event || "player_action", fallbackText, d.reason || "宿主拒绝投递")
    : false;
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
  awaitingNextTurn: false,
  lastCustomText: ""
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

function submitStagePlayerAction(rawText, fromCustom = false) {
  const text = String(rawText || "").trim();
  if (!text) return;
  choiceState.lastCustomText = fromCustom ? text : "";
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
    if (val) submitStagePlayerAction(val, true);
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
  const hasHistory = stageState.turns.length > 0;
  if (menuBtnLogEl) menuBtnLogEl.disabled = !hasHistory;
  if (hudLogBtn) hudLogBtn.disabled = !hasHistory;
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

  const incomingTurnNo = payload.turn_no != null ? Number(payload.turn_no) : null;
  const lastStored = stageState.turns[stageState.turns.length - 1];
  if (incomingTurnNo != null && lastStored && Number(lastStored.turn_no) === incomingTurnNo) {
    stageState.turns[stageState.turns.length - 1] = payload;
  } else {
    stageState.turns.push(payload);
  }
  syncMenuHistoryState();
  if (payload.turn_no != null && Number(payload.turn_no) !== Number(stageState.turnNo)) {
    clearActiveCg();
  }
  hidePortrait();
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
  updatePortraitForSegment(seg, idx);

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
  const isServantMode = stageState.startMode === "servant" || stageState.startMode === "inherit_servant";
  const isEmpty = stageState.commandSeals <= 0;
  const isArmed = !isServantMode && !isEmpty && stageState.sealArmed;
  const hideSeal = (stageState.supportsServants === false && isEmpty) || (isServantMode && !stageState.masterId && isEmpty);
  hudSealBtn.hidden = hideSeal;
  hudSealBtn.disabled = isServantMode || isEmpty || hideSeal;
  hudSealBtn.classList.toggle("is-empty", isEmpty);
  hudSealBtn.classList.toggle("is-armed", isArmed);
  hudSealBtn.title = isServantMode
    ? (stageState.masterId ? "御主剩余令咒（从者视角仅观览）" : "无主独立现界")
    : "点击行使令咒";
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
  if (data.worldline && data.worldline !== stageState.worldline) {
    stageState.worldline = data.worldline;
    renderCgArchive();
  }
  if (typeof data.supports_servants === "boolean") stageState.supportsServants = data.supports_servants;
  if (data.difficulty) {
    stageState.difficulty = String(data.difficulty).toUpperCase();
    document.body.dataset.difficulty = stageState.difficulty;
  }
  if (data.start_mode) stageState.startMode = data.start_mode;
  if ("master_id" in data) stageState.masterId = data.master_id || null;
  if ("player_servant" in data) stageState.playerServant = data.player_servant || null;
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
  if (data.worldline_mode) stageState.worldlineMode = String(data.worldline_mode).toUpperCase();
  if (data.ending_state && typeof data.ending_state === "object") {
    stageState.endingState = {
      can_conclude: Boolean(data.ending_state.can_conclude),
      unlock_reasons: Array.isArray(data.ending_state.unlock_reasons) ? data.ending_state.unlock_reasons : [],
      proposal: data.ending_state.proposal || null,
      last_archive_id: data.ending_state.last_archive_id || null
    };
  }
  syncEndingControls();
  if (data.phase === "INTERLUDE" && !InterludeUI.isOpen()) {
    fetchAndOpenInterlude();
  } else if (data.phase === "ACTIVE" && InterludeUI.isOpen()) {
    InterludeUI.close();
  }
  renderSealHud();
  renderSessionArchive();
}

function syncEndingControls() {
  const es = stageState.endingState || {};
  const canConclude = Boolean(es.can_conclude || stageState.worldlineMode === "SANDBOX" || stageState.worldlineMode === "FREE_SANDBOX");
  const menuConcludeBtn = document.getElementById("menu-btn-conclude");
  if (menuConcludeBtn) {
    menuConcludeBtn.hidden = !(stageState.phase === "ACTIVE" && canConclude);
  }
  const banner = document.getElementById("ending-proposal-banner");
  const proposal = es.proposal;
  if (banner) {
    const showBanner = Boolean(stageState.phase === "ACTIVE" && proposal && !proposal.dismissed_by_player);
    banner.hidden = !showBanner;
    if (showBanner) {
      const tEl = document.getElementById("ending-proposal-title");
      const pEl = document.getElementById("ending-proposal-preview");
      if (tEl) tEl.textContent = proposal.ending_title || "世界线即将收束";
      if (pEl) pEl.textContent = proposal.summary_preview || "导演认为当前篇章已抵达适合落幕的节点。是否立即结团并进入幕间结算？";
    }
  }
}

async function fetchAndOpenInterlude() {
  try {
    const res = await fetch("/api/interlude/current");
    if (!res.ok) return;
    const payload = await res.json();
    if (payload && payload.ok) {
      hideInterludeAuditing();
      if (GenesisEntry && GenesisEntry.isOpen()) GenesisEntry.close();
      InterludeUI.open(payload);
    }
  } catch { /* ignore */ }
}

function hideInterludeAuditing() {
  if (interludeAuditTimer) {
    clearTimeout(interludeAuditTimer);
    interludeAuditTimer = null;
  }
  const ov = document.getElementById("interlude-auditing-overlay");
  if (ov) ov.hidden = true;
}

function triggerCampaignConclusion() {
  closeEl("modal-menu");
  const banner = document.getElementById("ending-proposal-banner");
  if (banner) banner.hidden = true;
  const ov = document.getElementById("interlude-auditing-overlay");
  const stEl = document.getElementById("interlude-audit-status");
  const retryBtn = document.getElementById("interlude-audit-retry-btn");
  const offlineBtn = document.getElementById("interlude-audit-offline-btn");
  if (ov) ov.hidden = false;
  if (stEl) stEl.textContent = "正在唤起导演汇总阶段纪要并核对因果记录……";
  if (retryBtn) retryBtn.hidden = true;
  if (offlineBtn) offlineBtn.hidden = true;
  if (interludeAuditTimer) clearTimeout(interludeAuditTimer);
  interludeAuditTimer = setTimeout(() => {
    if (stEl) stEl.textContent = "若当前未连接在线导演或响应较慢，可重试或直接跳过 AI 审计进入基础幕间。";
    if (retryBtn) retryBtn.hidden = false;
    if (offlineBtn) offlineBtn.hidden = false;
  }, 8000);
  notifyParentAutoPrompt("conclude_campaign", CONCLUDE_AUDIT_PROMPT);
}

async function concludeOfflineFallback() {
  const stEl = document.getElementById("interlude-audit-status");
  const offlineBtn = document.getElementById("interlude-audit-offline-btn");
  if (offlineBtn) offlineBtn.disabled = true;
  if (stEl) stEl.textContent = "正在生成离线基础幕间档案……";
  try {
    const res = await fetch("/api/interlude/conclude_offline", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data && data.ok) {
      hideInterludeAuditing();
      if (GenesisEntry && GenesisEntry.isOpen()) GenesisEntry.close();
      stageState.phase = "INTERLUDE";
      InterludeUI.open(data);
    } else if (stEl) {
      stEl.textContent = "离线结案失败，请检查本地舞台服务是否运行。";
    }
  } catch {
    if (stEl) stEl.textContent = "离线结案请求失败，请检查本地舞台服务。";
  } finally {
    if (offlineBtn) offlineBtn.disabled = false;
  }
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
function escHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

/** 把 AI 填写的 7 部位中文短语归并成状态等级；body_status 的原始文本保持不动。 */
function classifySomatic(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return "unknown";
  if (text.includes("完好") || /^(正常|无伤|无损|无恙|完整|无异常|未受损)$/.test(text)) return "intact";
  if (/(黑肢|坏死|炭化|烧尽|焚毁|尽毁|全毁|已毁|毁坏|崩毁|粉碎|碎裂|断裂|断离|已断|斩断|切断|缺失|洞穿|贯穿|濒死|致命|致死|灵核崩|灵核碎|濒临)/.test(text)) return "critical";
  if (/(重伤|重创|严重|大出血|出血不止|喷涌|骨折|撕裂|缺损|残缺|无法|失灵|失去知觉|魔力漏|漏出|反噬|烧伤|灼伤|冻伤|麻痹|破碎|崩裂|血肉模糊|焦黑|深可见骨|大量)/.test(text)) return "heavy";
  if (/(轻伤|轻损|轻微|擦伤|划伤|挫伤|淤青|红肿|渗血|浸血|破损|开裂|焦痕|灼痛|疼痛|发麻|酸软|脏污|污损|破口|裂口|松动|磨损|焦边|褪色|皱|裂)/.test(text)) return "light";
  return "light";
}

const SOMATIC_SEVERITY = { intact: 0, unknown: 1, light: 2, heavy: 3, critical: 4 };

function gradeClassOf(rank) {
  const g = String(rank || "").trim().toUpperCase();
  if (g.startsWith("EX")) return "rank-ex";
  const m = g.match(/^([A-E])/);
  return m ? `rank-${m[1].toLowerCase()}` : "rank-none";
}

function splitRankedSkill(text) {
  const raw = String(text ?? "").trim();
  const bare = raw.match(/^(EX|[A-E])([+＋-]{0,3})$/);
  if (bare) return { rank: `${bare[1]}${(bare[2] || "").replace(/＋/g, "+")}`, desc: "" };
  const m = raw.match(/^(EX|[A-E])([+＋-]{0,3})\s*[（(]\s*([\s\S]*)$/);
  if (!m) return { rank: "", desc: raw };
  let desc = (m[3] || "").trim().replace(/[)）]\s*$/, "").trim();
  return { rank: `${m[1]}${(m[2] || "").replace(/＋/g, "+")}`, desc };
}

function isMeaningfulProfileText(value) {
  const text = String(value ?? "").trim();
  if (!text) return false;
  if (/^由首幕.*描写$/.test(text)) return false;
  return true;
}

function buildSkillRowHtml(name, value) {
  const parsed = splitRankedSkill(value);
  const rankHtml = parsed.rank
    ? `<span class="skill-rank ${gradeClassOf(parsed.rank)}">${escHtml(parsed.rank)}</span>`
    : `<span class="skill-rank skill-rank--none">—</span>`;
  return `<div class="skill-row">${rankHtml}<div class="skill-main"><div class="skill-name">${escHtml(name)}</div>${parsed.desc ? `<p class="skill-desc">${escHtml(parsed.desc)}</p>` : ""}</div></div>`;
}

const SOMATIC_ZONE_PATHS = {
  head: "M110 15 C122 15 130 24 131 36 C133 37 134 40 133 44 C132 48 130 50 128 50 C127 57 123 64 119 67 L119 81 C116 83 104 83 101 81 L101 67 C97 64 93 57 92 50 C90 50 88 48 87 44 C86 40 87 37 89 36 C90 24 98 15 110 15 Z",
  chest: "M99 83 C91 88 81 91 71 95 L68 129 C71 140 74 150 76 161 C79 170 79 179 75 190 C73 195 72 199 73 203 L106 214 L110 211 L114 214 L147 203 C148 199 147 195 145 190 C141 179 141 170 144 161 C146 150 149 140 152 129 L149 95 C139 91 129 88 121 83 C116 86 104 86 99 83 Z",
  right_arm: "M68 96 C57 100 50 111 49 124 C48 137 46 148 44 159 C41 173 36 189 33 204 C31 209 28 214 24 221 C22 224 25 227 28 224 L31 219 L28 238 C28 242 32 243 34 239 L37 224 L36 244 C36 248 40 248 41 244 L43 224 L44 241 C44 244 48 244 48 240 L48 221 C49 216 49 211 47 206 C49 192 54 176 58 162 C61 151 64 140 66 130 Z",
  left_arm: "M152 96 C163 100 170 111 171 124 C172 137 174 148 176 159 C179 173 184 189 187 204 C189 209 192 214 196 221 C198 224 195 227 192 224 L189 219 L192 238 C192 242 188 243 186 239 L183 224 L184 244 C184 248 180 248 179 244 L177 224 L176 241 C176 244 172 244 172 240 L172 221 C171 216 171 211 173 206 C171 192 166 176 162 162 C159 151 156 140 154 130 Z",
  legs: "M73 206 L105 217 C104 236 101 258 98 279 C97 288 99 300 98 313 C96 329 94 345 94 358 L81 358 C78 343 74 328 73 313 C72 300 76 289 75 278 C71 255 70 230 73 206 Z M147 206 L115 217 C116 236 119 258 122 279 C123 288 121 300 122 313 C124 329 126 345 126 358 L139 358 C142 343 146 328 147 313 C148 300 144 289 145 278 C149 255 150 230 147 206 Z",
  feet: "M81 361 L94 361 C95 367 95 372 91 376 C86 380 74 381 67 377 C64 375 66 370 72 368 C76 366 79 364 81 361 Z M139 361 L126 361 C125 367 125 372 129 376 C134 380 146 381 153 377 C156 375 154 370 148 368 C144 366 141 364 139 361 Z"
};
const SOMATIC_GUIDES_SVG = `<g class="somatic-guides" aria-hidden="true">
  <path d="M86 102 Q100 107 110 104 Q120 107 134 102" />
  <path d="M83 125 Q96 131 110 126 Q124 131 137 125" />
  <path d="M110 104 L110 185" />
  <path d="M88 151 Q110 154 132 151" />
  <path d="M86 171 Q110 174 134 171" />
  <path d="M84 191 L106 205 L114 205 L136 191" />
  <path d="M79 280 Q87 284 95 280" />
  <path d="M125 280 Q133 284 141 280" />
</g>`;
const SOMATIC_ZONE_ORDER = ["right_arm", "left_arm", "legs", "feet", "chest", "head"];

function buildSomaticSectionHtml(ent) {
  const parts = (ent && ent.body_status && typeof ent.body_status === "object")
    ? ent.body_status
    : ((stageState.bodyStatus && stageState.bodyStatus[ent.char_id]) || {});
  const stateTextOf = part => {
    const raw = parts && parts[part] != null ? String(parts[part]).trim() : "";
    return raw || "未记录";
  };
  const levelOf = part => classifySomatic(stateTextOf(part));
  const abnormal = BODY_PART_ORDER.filter(p => ["light", "heavy", "critical"].includes(levelOf(p)));
  const unknownCount = BODY_PART_ORDER.filter(p => levelOf(p) === "unknown").length;
  let summaryLevel = "intact";
  for (const p of BODY_PART_ORDER) {
    if (SOMATIC_SEVERITY[levelOf(p)] > SOMATIC_SEVERITY[summaryLevel]) summaryLevel = levelOf(p);
  }
  const summaryText = abnormal.length
    ? `检测到 ${abnormal.length} 处异常`
    : (unknownCount ? "部分部位尚未记录" : "全身完好");
  const summaryNote = "将指针移到人体部位上，查看该处状态。";

  const zoneHtml = SOMATIC_ZONE_ORDER.map(part => {
    const lvl = levelOf(part);
    const txt = stateTextOf(part);
    return `<path class="somatic-zone sev-${lvl}" d="${SOMATIC_ZONE_PATHS[part]}" data-somatic-part="${part}" data-state-text="${escHtml(txt)}" tabindex="0" role="img" aria-label="${escHtml(`${BODY_PART_LABELS[part]}：${txt}`)}"></path>`;
  }).join("");

  const attireLevel = levelOf("attire");
  const attireText = stateTextOf("attire");
  const legend = ["intact", "light", "heavy", "critical"].map(lvl =>
    `<span class="somatic-legend-item"><i class="somatic-swatch sev-${lvl}" aria-hidden="true"></i>${SOMATIC_LEVEL_LABELS[lvl]}</span>`
  ).join("");

  return `<section class="sheet-block sheet-block--somatic">
    <div class="sheet-block-head">
      <span class="sb-en">SOMATIC</span><span class="sb-zh">身体状态</span>
      <span class="sb-meta">${abnormal.length ? `${abnormal.length} ABNORMAL` : "ALL CLEAR"}</span>
    </div>
    <div class="somatic-stage" data-summary-level="${summaryLevel}" data-summary-text="${escHtml(summaryText)}" data-summary-note="${escHtml(summaryNote)}">
      <div class="somatic-figure">
        <span class="somatic-figure-tag">FRONT · 正面</span>
        <svg class="somatic-svg" viewBox="0 0 220 388" role="group" aria-label="人体部位状态图">
          <line class="somatic-axis" x1="110" y1="6" x2="110" y2="382" aria-hidden="true"></line>
          <g class="somatic-zones">${zoneHtml}</g>
          ${SOMATIC_GUIDES_SVG}
        </svg>
      </div>
      <div class="somatic-side">
        <div class="somatic-readout" data-somatic-readout data-level="${summaryLevel}">
          <div class="somatic-readout-kicker">SOMATIC SCAN</div>
          <div class="somatic-readout-part" data-readout-part>全身</div>
          <div class="somatic-readout-state"><i class="somatic-swatch sev-${summaryLevel}" aria-hidden="true"></i><span data-readout-state>${escHtml(summaryText)}</span></div>
          <p class="somatic-readout-note" data-readout-note>${escHtml(summaryNote)}</p>
        </div>
        <div class="somatic-legend" aria-label="状态颜色图例">${legend}</div>
        <div class="somatic-attire sev-${attireLevel}" data-somatic-part="attire" data-state-text="${escHtml(attireText)}" tabindex="0" role="img" aria-label="${escHtml(`衣装：${attireText}`)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4 4.2 6.1 2.4 10l2.8 1.9 1.1-1.9V20h11.4V10l1.1 1.9L22.4 10l-1.8-3.9L16.5 4c-.5 1.7-2.2 2.8-4 2.8S9 5.7 8.5 4Z"/></svg>
          <span class="somatic-attire-label"><em>ATTIRE</em>衣装</span>
          <span class="somatic-attire-dot" aria-hidden="true"></span>
        </div>
      </div>
    </div>
  </section>`;
}

function buildStatusSheetHtml(ent) {
  const sheet = ent.sheet || null;
  const isServant = Boolean(ent.is_servant);
  const roleLabel = isServant ? "SERVANT" : "MASTER";
  const classLabel = String(ent.class_name || (isServant ? "UNKNOWN" : "MASTER")).toUpperCase();
  const displayName = escHtml(ent.display_name || ent.true_name || ent.char_id || "未名");
  const vitalRaw = String(ent.vital || "未明");
  const vitalClass = vitalRaw === "存活" ? "is-alive" : (vitalRaw === "已退场" ? "is-dead" : "is-unknown");

  const chips = [];
  const nameUnknown = ent.true_name_known === false;
  if (sheet) {
    if (!nameUnknown) {
      if (sheet.alignment) chips.push(sheet.alignment);
      if (sheet.attribute) chips.push(`属性 · ${sheet.attribute}`);
    }
    if (sheet.gender && sheet.gender !== "未指定") chips.push(sheet.gender);
  } else if (ent.intel_level) {
    chips.push(`INTEL ${ent.intel_level}`);
  }
  if (nameUnknown) chips.push("真名未看破");
  if (ent.is_self) chips.push("玩家角色");
  const chipsHtml = chips.map(c => `<span class="sheet-chip">${escHtml(c)}</span>`).join("");

  const stats = (sheet && sheet.stats) || {};
  const paramRows = Object.keys(STAT_LABELS).map(key => {
    const grade = sheet ? String(stats[key] || "—") : "?";
    const gradeClass = sheet ? gradeClassOf(grade) : "rank-locked";
    return `<div class="param-row"><span class="param-key">${key}</span><span class="param-zh">${STAT_LABELS[key]}</span><span class="param-grade ${gradeClass}">${escHtml(grade)}</span></div>`;
  }).join("");
  const tierLabel = sheet && sheet.tier != null ? (TIER_TITLES[Number(sheet.tier)] || `TIER ${sheet.tier}`) : "";
  const paramsHtml = `<section class="sheet-block sheet-block--params">
    <div class="sheet-block-head"><span class="sb-en">PARAMETERS</span><span class="sb-zh">能力参数</span></div>
    <div class="param-grid">${paramRows}</div>
    ${tierLabel ? `<div class="param-tier"><span class="param-tier-cap">灵格</span><span>${escHtml(tierLabel)}</span></div>` : ""}
  </section>`;

  const renderSkillGroup = (title, en, dict) => {
    const rows = Object.entries(dict || {});
    if (!rows.length) return "";
    return `<div class="skill-group"><div class="skill-group-title">${escHtml(title)} <small>${en}</small></div><div class="skill-list">${rows.map(([n, v]) => buildSkillRowHtml(n, v)).join("")}</div></div>`;
  };
  const classSkills = renderSkillGroup("职阶技能", "CLASS SKILLS", sheet && sheet.class_skills);
  const personalSkills = renderSkillGroup("固有技能", "PERSONAL SKILLS", sheet && sheet.personal_skills);
  const skillsHtml = (classSkills || personalSkills)
    ? `<section class="sheet-block"><div class="sheet-block-head"><span class="sb-en">SKILLS</span><span class="sb-zh">技能</span></div>${classSkills}${personalSkills}</section>`
    : "";

  const nps = (sheet && Array.isArray(sheet.noble_phantasms)) ? sheet.noble_phantasms : [];
  const npHtml = nps.length ? `<section class="sheet-block">
    <div class="sheet-block-head"><span class="sb-en">NOBLE PHANTASM</span><span class="sb-zh">宝具</span><span class="sb-meta">${nps.length} ARMED</span></div>
    <div class="np-list">${nps.map(np => `<article class="np-card">
      <div class="np-rank"><span class="np-rank-cap">RANK</span><span class="np-rank-val">${escHtml(np.rank || "—")}</span></div>
      <div class="np-main">
        <div class="np-head"><h4 class="np-name">${escHtml(np.name || "未名宝具")}</h4>${np.ruby ? `<span class="np-ruby">${escHtml(np.ruby)}</span>` : ""}${np.kind ? `<span class="np-kind">${escHtml(np.kind)}</span>` : ""}</div>
        ${np.concept ? `<p class="np-concept">${escHtml(np.concept)}</p>` : ""}
      </div>
    </article>`).join("")}</div>
  </section>` : "";

  const baseBody = (sheet && sheet.base_body) || {};
  const background = (sheet && sheet.background) || {};
  const traits = (sheet && Array.isArray(sheet.traits)) ? sheet.traits.filter(Boolean) : [];
  const features = Array.isArray(baseBody.body_features) ? baseBody.body_features.filter(f => isMeaningfulProfileText(f)) : [];
  const bioRows = [];
  if (isMeaningfulProfileText(baseBody.physique)) bioRows.push(["体格", "PHYSIQUE", baseBody.physique]);
  if (isMeaningfulProfileText(baseBody.default_attire)) bioRows.push(["衣装", "ATTIRE", baseBody.default_attire]);
  if (isMeaningfulProfileText(background.appearance)) bioRows.push(["外貌", "APPEARANCE", background.appearance]);
  if (isMeaningfulProfileText(background.personality)) bioRows.push(["性格", "PERSONALITY", background.personality]);
  if (isMeaningfulProfileText(background.opening_hook)) bioRows.push(["登场契机", "OPENING", background.opening_hook]);
  if (isMeaningfulProfileText(sheet && sheet.scenario_note)) bioRows.push(["战局注记", "SCENARIO NOTE", sheet.scenario_note]);
  const bioHtml = (bioRows.length || features.length || traits.length) ? `<section class="sheet-block sheet-block--bio">
    <div class="sheet-block-head"><span class="sb-en">PROFILE</span><span class="sb-zh">人物</span></div>
    ${bioRows.length ? `<dl class="bio-list">${bioRows.map(([zh, en, txt]) => `<div class="bio-row"><dt><span>${escHtml(en)}</span>${escHtml(zh)}</dt><dd>${escHtml(txt)}</dd></div>`).join("")}</dl>` : ""}
    ${features.length ? `<div class="bio-features"><div class="bio-subhead">特征 · TRAITS OF BODY</div><ul>${features.map(f => `<li>${escHtml(f)}</li>`).join("")}</ul></div>` : ""}
    ${traits.length ? `<div class="trait-chips">${traits.map(t => `<span class="trait-chip">${escHtml(t)}</span>`).join("")}</div>` : ""}
  </section>` : "";

  const knownAbilities = Array.isArray(ent.known_abilities) ? ent.known_abilities : [];
  const fogHtml = !sheet ? `<section class="sheet-fog">
    <div class="sheet-fog-mark" aria-hidden="true">UNKNOWN</div>
    <div class="sheet-fog-copy">
      <h3>真名尚未看破</h3>
      <p>其灵基参数、技能与宝具仍被情报迷雾遮蔽。继续接触、目击能力，或看破真名后，档案会自动补全。</p>
      ${knownAbilities.length ? `<div class="sheet-fog-line"><span>已目击能力</span>${escHtml(knownAbilities.join("、"))}</div>` : ""}
      ${ent.impression_note ? `<div class="sheet-fog-line"><span>印象</span>${escHtml(ent.impression_note)}</div>` : ""}
      ${ent.status_note ? `<div class="sheet-fog-line"><span>近况</span>${escHtml(ent.status_note)}</div>` : ""}
      ${ent.known_contract ? `<div class="sheet-fog-line"><span>契约</span>${escHtml(ent.known_contract)}</div>` : ""}
    </div>
  </section>` : "";
  const nameFogHtml = (sheet && nameUnknown) ? `<section class="sheet-fog sheet-fog--compact">
    <div class="sheet-fog-mark" aria-hidden="true">UNKNOWN</div>
    <div class="sheet-fog-copy">
      <h3>真名尚未看破</h3>
      <p>从者的真名、阵营与属性仍被情报迷雾遮蔽；灵基面板只展示契约可见的参数、技能与宝具。</p>
    </div>
  </section>` : "";

  const avatarUrl = resolveEntityAvatarUrl(ent);
  const crestHtml = avatarUrl
    ? `<div class="sheet-crest has-avatar">
        <img class="sheet-crest-avatar" src="${escHtml(avatarUrl)}" alt="${displayName}" />
        <span class="sheet-crest-badge">${escHtml(classLabel)}</span>
      </div>`
    : `<div class="sheet-crest" aria-hidden="true">
        <span class="sheet-crest-cap">CLASS</span>
        <span class="sheet-crest-class">${escHtml(classLabel)}</span>
        <span class="sheet-crest-rule"></span>
      </div>`;

  return `<article class="servant-sheet${sheet ? "" : " is-fogged"}">
    <header class="sheet-hero">
      ${crestHtml}
      <div class="sheet-ident">
        <div class="sheet-kicker"><span>${roleLabel} STATUS</span><i></i><span>灵基档案</span></div>
        <h2 class="sheet-name">${displayName}</h2>
        <div class="sheet-chipline">${chipsHtml}</div>
      </div>
      <div class="sheet-vitals">
        <span class="sheet-vital ${vitalClass}"><i aria-hidden="true"></i>${escHtml(vitalRaw)}</span>
        ${ent.present ? `<span class="sheet-presence">当前在场</span>` : ""}
      </div>
    </header>
    ${fogHtml}${nameFogHtml}
    <div class="sheet-top">${paramsHtml}${buildSomaticSectionHtml(ent)}</div>
    ${skillsHtml}
    ${npHtml}
    ${bioHtml}
  </article>`;
}

function getSelectedStatusEntity() {
  const entities = Array.isArray(stageState.archiveEntities) ? stageState.archiveEntities : [];
  if (entities.length === 0) return null;
  return entities.find(e => e.char_id === stageState.statusCharId)
    || entities.find(e => e.is_self)
    || entities.find(e => e.present)
    || entities[0];
}

function renderStatusRibbon() {
  if (!statusMetaEl) return;
  const divLabel = DIVERGENCE_BAND_LABELS[stageState.divergenceBand] || "收束";
  const isDespairAlert = stageState.difficulty === "DESPAIR"
    && (stageState.divergenceBand === "SINGULARITY" || stageState.divergenceBand === "PRUNING_ALERT");
  const scenario = stageState.scenarioTitle || stageState.worldline || "未命名世界线";
  const place = stageState.location || stageState.locationId || "待首幕锚定";
  const tile = stageState.timeSlot || "未知时段";
  const isServantMode = stageState.startMode === "servant" || stageState.startMode === "inherit_servant";
  const sealChipText = isServantMode
    ? (stageState.masterId ? `御主令咒 ${escHtml(stageState.commandSeals)}/3` : "无主独立")
    : `令咒 ${escHtml(stageState.commandSeals)}/3${stageState.sealArmed ? " · 待命" : ""}`;
  statusMetaEl.innerHTML = `
    <div class="status-ribbon-main">
      <span class="status-ribbon-scenario">${escHtml(scenario)}</span>
      <span class="status-ribbon-rule" aria-hidden="true"></span>
      <span class="status-ribbon-item">${escHtml(formatDayLabel(stageState.day))}</span>
      <span class="status-ribbon-item">${escHtml(tile)}</span>
      <span class="status-ribbon-item">第 ${escHtml(stageState.turnNo)} 幕</span>
      <span class="status-ribbon-item status-ribbon-place">${escHtml(place)}</span>
    </div>
    <div class="status-ribbon-tags">
      <span class="status-ribbon-chip"><i class="status-seal-pip" aria-hidden="true"></i>${sealChipText}</span>
      <span class="status-ribbon-chip${isDespairAlert ? " is-alert" : ""}">世界线 · ${escHtml(divLabel)}</span>
      <span class="status-ribbon-chip">${escHtml(stageState.difficulty || "STANDARD")}</span>
    </div>`;
}

function getPlayerPartyEntities() {
  const entities = Array.isArray(stageState.archiveEntities) ? stageState.archiveEntities : [];
  const masters = entities.filter(e => Boolean(e.is_player_master));
  let master = masters[0] || null;
  if (!master) {
    master = entities.find(e => e.is_self && !e.is_servant) || null;
  }
  const servants = entities.filter(e => Boolean(e.is_player_servant) && (!master || e.char_id !== master.char_id));
  if (!master && servants.length === 0 && entities.length > 0) {
    // 兼容从者开局或旧存档无标记场景
    const fallbackSelf = entities.find(e => e.is_self);
    if (fallbackSelf) {
      if (fallbackSelf.is_servant) return { master: null, servants: [fallbackSelf] };
      return { master: fallbackSelf, servants: [] };
    }
  }
  return { master, servants };
}

function buildServantPlaceholderHtml() {
  return `<section class="servant-sheet status-servant-placeholder">
    <header class="sheet-hero">
      <div class="sheet-crest is-placeholder" aria-hidden="true">
        <span class="sheet-crest-cap">SERVANT</span>
        <span class="sheet-crest-class">?</span>
        <span class="sheet-crest-rule"></span>
      </div>
      <div class="sheet-ident">
        <div class="sheet-kicker"><span>SERVANT SLOT</span><i></i><span>契约虚席</span></div>
        <h2 class="sheet-name">? ? ?</h2>
        <div class="sheet-chipline"><span class="sheet-chip">尚未缔结契约</span></div>
      </div>
    </header>
    <div class="sheet-fog sheet-fog--compact">
      <div class="sheet-fog-mark" aria-hidden="true">EMPTY</div>
      <div class="sheet-fog-copy">
        <h3>尚未召唤或签约从者</h3>
      </div>
    </div>
  </section>`;
}

function renderStatusEntityTabs() {
  if (!statusEntityTabsEl) return;
  const { master, servants } = getPlayerPartyEntities();
  // 只有当玩家同时契约 >= 2 骑从者时，显示精简快捷定位条
  if (servants.length < 2) {
    statusEntityTabsEl.hidden = true;
    statusEntityTabsEl.innerHTML = "";
    return;
  }
  statusEntityTabsEl.hidden = false;
  statusEntityTabsEl.innerHTML = "";
  const items = [];
  if (master) items.push({ id: master.char_id, cls: "MASTER", name: master.display_name || master.char_id });
  for (const sv of servants) {
    const nm = sv.true_name_known === false ? `${sv.class_name || "SERVANT"} · ?` : (sv.display_name || sv.true_name || sv.char_id);
    items.push({ id: sv.char_id, cls: sv.class_name || "SERVANT", name: nm });
  }
  for (const it of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "status-entity-tab";
    btn.innerHTML = `<span class="sett-class">${escHtml(it.cls)}</span><span class="sett-name">${escHtml(it.name)}</span>`;
    btn.addEventListener("click", () => {
      const target = document.getElementById(`status-card-${it.id}`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    statusEntityTabsEl.appendChild(btn);
  }
}

function renderStatusSheet() {
  if (!statusSheetEl) return;
  const { master, servants } = getPlayerPartyEntities();
  const isServantMode = stageState.startMode === "servant" || stageState.startMode === "inherit_servant";
  if (!master && servants.length === 0) {
    statusSheetEl.innerHTML = `<div class="status-empty"><p>暂无档案</p></div>`;
    return;
  }
  const blocks = [];
  if (isServantMode) {
    servants.forEach((sv, idx) => {
      const tag = idx === 0 ? "SERVANT · SELF" : `SERVANT ${idx + 1}`;
      const label = sv.class_name ? `从者本人 · ${sv.class_name}` : "从者本人";
      blocks.push(`<article class="status-party-section" id="status-card-${escHtml(sv.char_id)}">
        <div class="status-party-divider"><span>${escHtml(tag)}</span><em>${escHtml(label)}</em></div>
        ${buildStatusSheetHtml(sv)}
      </article>`);
    });
    if (master) {
      blocks.push(`<article class="status-party-section" id="status-card-${escHtml(master.char_id)}">
        <div class="status-party-divider"><span>MASTER</span><em>契约御主</em></div>
        ${buildStatusSheetHtml(master)}
      </article>`);
    } else {
      blocks.push(`<article class="status-party-section is-placeholder">
        <div class="status-party-divider"><span>MASTER</span><em>无主独立现界</em></div>
        <div class="sheet-fog sheet-fog--compact">
          <div class="sheet-fog-mark" aria-hidden="true">ROGUE</div>
          <div class="sheet-fog-copy">
            <h3>当前无契约御主</h3>
            <p>你当前以无主从者之身独立滞留现世，不受令咒束缚，但需自行维系魔力补给。</p>
          </div>
        </div>
      </article>`);
    }
    statusSheetEl.innerHTML = blocks.join("");
    return;
  }
  if (master) {
    blocks.push(`<article class="status-party-section" id="status-card-${escHtml(master.char_id)}">
      <div class="status-party-divider"><span>MASTER</span><em>御主本人</em></div>
      ${buildStatusSheetHtml(master)}
    </article>`);
  }
  if (servants.length === 0) {
    blocks.push(`<article class="status-party-section is-placeholder">
      <div class="status-party-divider"><span>SERVANT</span><em>契约从者 · 虚席</em></div>
      ${buildServantPlaceholderHtml()}
    </article>`);
  } else {
    servants.forEach((sv, idx) => {
      const tag = servants.length > 1 ? `SERVANT ${idx + 1}` : "SERVANT";
      const label = sv.class_name ? `契约从者 · ${sv.class_name}` : "契约从者";
      blocks.push(`<article class="status-party-section" id="status-card-${escHtml(sv.char_id)}">
        <div class="status-party-divider"><span>${escHtml(tag)}</span><em>${escHtml(label)}</em></div>
        ${buildStatusSheetHtml(sv)}
      </article>`);
    });
  }
  statusSheetEl.innerHTML = blocks.join("");
}

function applySomaticReadout(stage, part, rawText) {
  if (!stage) return;
  const level = classifySomatic(rawText);
  stage.querySelectorAll(".is-somatic-active").forEach(n => n.classList.remove("is-somatic-active"));
  stage.querySelectorAll(`[data-somatic-part="${part}"]`).forEach(n => n.classList.add("is-somatic-active"));
  const readout = stage.querySelector("[data-somatic-readout]");
  if (!readout) return;
  readout.dataset.level = level;
  const dot = readout.querySelector(".somatic-readout-state .somatic-swatch");
  if (dot) dot.className = `somatic-swatch sev-${level}`;
  const partEl = readout.querySelector("[data-readout-part]");
  if (partEl) partEl.textContent = `${BODY_PART_LABELS[part] || part} · ${BODY_PART_EN[part] || part}`;
  const stateEl = readout.querySelector("[data-readout-state]");
  if (stateEl) stateEl.textContent = rawText || "未记录";
  const noteEl = readout.querySelector("[data-readout-note]");
  if (noteEl) noteEl.textContent = `状态判定：${SOMATIC_LEVEL_LABELS[level] || "未知"}`;
}

function resetSomaticReadout(stage) {
  if (!stage) return;
  stage.querySelectorAll(".is-somatic-active").forEach(n => n.classList.remove("is-somatic-active"));
  const readout = stage.querySelector("[data-somatic-readout]");
  if (!readout) return;
  const level = stage.dataset.summaryLevel || "intact";
  readout.dataset.level = level;
  const dot = readout.querySelector(".somatic-readout-state .somatic-swatch");
  if (dot) dot.className = `somatic-swatch sev-${level}`;
  const partEl = readout.querySelector("[data-readout-part]");
  if (partEl) partEl.textContent = "全身";
  const stateEl = readout.querySelector("[data-readout-state]");
  if (stateEl) stateEl.textContent = stage.dataset.summaryText || "";
  const noteEl = readout.querySelector("[data-readout-note]");
  if (noteEl) noteEl.textContent = stage.dataset.summaryNote || "";
}

function somaticZoneFromEvent(event) {
  const target = event.target && event.target.closest ? event.target.closest("[data-somatic-part]") : null;
  if (!target) return null;
  const stage = target.closest(".somatic-stage");
  return stage ? { stage, zone: target } : null;
}

document.addEventListener("pointerover", event => {
  const hit = somaticZoneFromEvent(event);
  if (!hit) return;
  applySomaticReadout(hit.stage, hit.zone.getAttribute("data-somatic-part"), hit.zone.getAttribute("data-state-text") || "");
});
document.addEventListener("focusin", event => {
  const hit = somaticZoneFromEvent(event);
  if (!hit) return;
  applySomaticReadout(hit.stage, hit.zone.getAttribute("data-somatic-part"), hit.zone.getAttribute("data-state-text") || "");
});
document.addEventListener("pointerout", event => {
  const hit = somaticZoneFromEvent(event);
  if (!hit) return;
  if (event.relatedTarget && hit.stage.contains(event.relatedTarget)) return;
  resetSomaticReadout(hit.stage);
});
document.addEventListener("focusout", event => {
  const hit = somaticZoneFromEvent(event);
  if (!hit) return;
  if (event.relatedTarget && hit.stage.contains(event.relatedTarget)) return;
  resetSomaticReadout(hit.stage);
});

function buildCodexCharDetailHtml(ent) {
  if (!ent) {
    return `<div class="collection-empty">
      <span class="collection-empty-mark" aria-hidden="true">◇</span>
      <strong>尚未收录人物志</strong>
      <p>推进剧情并遭遇新人物后，其简介与已解锁情报会在此归档。</p>
    </div>`;
  }
  const sheet = ent.sheet || null;
  const nameUnknown = ent.true_name_known === false;
  const isServant = Boolean(ent.is_servant);
  const roleLabel = isServant ? "SERVANT" : "CHARACTER";
  const cls = String(ent.class_name || (isServant ? "UNKNOWN" : "MASTER")).toUpperCase();
  const titleName = nameUnknown && isServant ? `${cls}（真名未解明）` : (ent.display_name || ent.true_name || ent.char_id || "未名");

  const metaTags = [];
  metaTags.push(isServant ? `职阶 · ${cls}` : "御主 / 人物");
  if (!nameUnknown && sheet) {
    if (sheet.alignment) metaTags.push(sheet.alignment);
    if (sheet.attribute) metaTags.push(`属性 · ${sheet.attribute}`);
  }
  if (sheet && sheet.gender && sheet.gender !== "未指定") metaTags.push(sheet.gender);
  if (nameUnknown) metaTags.push("真名未看破");
  if (ent.intel_level) metaTags.push(`INTEL ${ent.intel_level}`);

  const bioRows = [];
  if (sheet) {
    const baseBody = sheet.base_body || {};
    const bg = sheet.background || {};
    if (isMeaningfulProfileText(bg.appearance)) bioRows.push(["外貌", "APPEARANCE", bg.appearance]);
    if (isMeaningfulProfileText(bg.personality)) bioRows.push(["性格", "PERSONALITY", bg.personality]);
    if (isMeaningfulProfileText(baseBody.physique)) bioRows.push(["体格", "PHYSIQUE", baseBody.physique]);
    if (isMeaningfulProfileText(baseBody.default_attire)) bioRows.push(["衣装", "ATTIRE", baseBody.default_attire]);
    if (isMeaningfulProfileText(bg.opening_hook)) bioRows.push(["生平 / 登场", "BIOGRAPHY", bg.opening_hook]);
    if (isMeaningfulProfileText(sheet.scenario_note)) bioRows.push(["战局注记", "NOTE", sheet.scenario_note]);
  }
  if (ent.impression_note) bioRows.push(["当前印象", "IMPRESSION", ent.impression_note]);
  if (ent.known_contract) bioRows.push(["已知契约", "CONTRACT", ent.known_contract]);
  const abilities = Array.isArray(ent.known_abilities) ? ent.known_abilities.filter(Boolean) : [];
  if (abilities.length) bioRows.push(["目击能力", "OBSERVED", abilities.join("、")]);

  const traits = (sheet && Array.isArray(sheet.traits)) ? sheet.traits.filter(Boolean) : [];
  const nps = (!nameUnknown && sheet && Array.isArray(sheet.noble_phantasms)) ? sheet.noble_phantasms : [];

  return `<article class="codex-bio-article">
    <header class="codex-bio-head">
      <div class="sheet-kicker"><span>${roleLabel} ENTRY</span><i></i><span>人物志</span></div>
      <h2 class="codex-bio-name">${escHtml(titleName)}</h2>
      <div class="sheet-chipline">${metaTags.map(t => `<span class="sheet-chip">${escHtml(t)}</span>`).join("")}</div>
    </header>
    ${!sheet ? `<div class="sheet-fog sheet-fog--compact">
      <div class="sheet-fog-mark" aria-hidden="true">FOG</div>
      <div class="sheet-fog-copy">
        <h3>情报尚不完整</h3>
        <p>该人物的真名与详细背景尚未解明，下方仅列出目前已接触与目击到的片段情报。</p>
      </div>
    </div>` : ""}
    ${bioRows.length
      ? `<dl class="bio-list codex-bio-dl">${bioRows.map(([zh, en, txt]) => `<div class="bio-row"><dt><span>${escHtml(en)}</span>${escHtml(zh)}</dt><dd>${escHtml(txt)}</dd></div>`).join("")}</dl>`
      : `<p class="muted-note codex-bio-empty">暂无更多已解锁的人物生平记述。</p>`}
    ${nps.length ? `<div class="codex-bio-sub">
      <div class="bio-subhead">已解明宝具 · NOBLE PHANTASMS</div>
      <ul class="codex-np-simple">${nps.map(np => `<li><strong>${escHtml(np.name || "未名宝具")}</strong>${np.rank ? ` <em>${escHtml(np.rank)}</em>` : ""}${np.concept ? `<p>${escHtml(np.concept)}</p>` : ""}</li>`).join("")}</ul>
    </div>` : ""}
    ${traits.length ? `<div class="trait-chips">${traits.map(t => `<span class="trait-chip">${escHtml(t)}</span>`).join("")}</div>` : ""}
  </article>`;
}

function renderLoreEntities() {
  if (!loreRevealedListEl) return;
  const rawEntities = Array.isArray(stageState.archiveEntities) ? stageState.archiveEntities : [];
  // 人物图鉴仿 F/SR：不混入玩家主角自己的实时状态面板
  const entities = rawEntities.filter(ent => !ent.is_player_master);
  if (loreEntityCountEl) loreEntityCountEl.textContent = String(entities.length);
  if (entities.length === 0) {
    loreRevealedListEl.innerHTML = `<div class="empty-fate-card"><p>尚无已收录人物。</p><p class="muted-note">推进剧情并遭遇新人物后，其生平与情报将归档于此。</p></div>`;
    if (codexCharDetailEl) codexCharDetailEl.innerHTML = buildCodexCharDetailHtml(null);
    return;
  }
  const activeEnt = entities.find(e => e.char_id === stageState.codexCharId) || entities[0];
  stageState.codexCharId = activeEnt.char_id;

  loreRevealedListEl.innerHTML = "";
  for (const ent of entities) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "codex-index-item" + (ent.char_id === activeEnt.char_id ? " active" : "");
    const cls = ent.class_name || (ent.is_servant ? "SERVANT" : "PERSON");
    const nameLabel = ent.true_name_known === false && ent.is_servant
      ? `${cls} · ?`
      : (ent.display_name || ent.true_name || ent.char_id);
    btn.innerHTML = `<span class="codex-idx-class">${escHtml(cls)}</span>
      <span class="codex-idx-name">${escHtml(nameLabel)}</span>
      ${ent.true_name_known === false ? '<span class="codex-idx-fog" title="真名未解明">?</span>' : ""}`;
    btn.addEventListener("click", () => {
      if (stageState.codexCharId === ent.char_id) return;
      stageState.codexCharId = ent.char_id;
      renderLoreEntities();
    });
    loreRevealedListEl.appendChild(btn);
  }
  if (codexCharDetailEl) codexCharDetailEl.innerHTML = buildCodexCharDetailHtml(activeEnt);
}

function renderCodexLocations() {
  if (!codexLocGridEl) return;
  const locs = Array.isArray(stageState.visitedLocations) ? stageState.visitedLocations : [];
  if (codexLocCountEl) codexLocCountEl.textContent = String(locs.length);
  if (locs.length === 0) {
    codexLocGridEl.innerHTML = `<div class="collection-empty">
      <span class="collection-empty-mark" aria-hidden="true">◇</span>
      <strong>尚无已到访地点</strong>
      <p>随着时间推进与探索移动，本局踏足过的街区、宅邸与灵脉节点会在此展开。</p>
    </div>`;
    return;
  }
  codexLocGridEl.innerHTML = "";
  for (const loc of locs) {
    const card = document.createElement("article");
    card.className = "codex-loc-card";
    if (loc.bg_url) {
      const thumbBtn = document.createElement("button");
      thumbBtn.type = "button";
      thumbBtn.className = "codex-loc-thumb-btn";
      const img = document.createElement("img");
      img.src = loc.bg_url;
      img.alt = loc.name || loc.id;
      img.loading = "lazy";
      thumbBtn.appendChild(img);
      thumbBtn.addEventListener("click", () => openCgLightbox({ url: loc.bg_url, title: loc.name || loc.id, cg_id: loc.id, turn_no: null }));
      card.appendChild(thumbBtn);
    } else {
      const ph = document.createElement("div");
      ph.className = "codex-loc-thumb-placeholder";
      ph.innerHTML = `<span>◇</span><small>暂无空镜</small>`;
      card.appendChild(ph);
    }
    const body = document.createElement("div");
    body.className = "codex-loc-body";
    const tags = Array.isArray(loc.tags) ? loc.tags.slice(0, 4) : [];
    body.innerHTML = `<div class="codex-loc-head">
        <h3>${escHtml(loc.name || loc.id)}</h3>
        ${loc.region ? `<span class="codex-loc-region">${escHtml(loc.region)}</span>` : ""}
      </div>
      ${loc.desc ? `<p class="codex-loc-desc">${escHtml(loc.desc)}</p>` : `<p class="codex-loc-desc is-muted">已踏足此地，更多风物记录将在探索中补充。</p>`}
      ${tags.length ? `<div class="trait-chips">${tags.map(t => `<span class="trait-chip">${escHtml(t)}</span>`).join("")}</div>` : ""}`;
    card.appendChild(body);
    codexLocGridEl.appendChild(card);
  }
}

function renderMarkdownLite(md) {
  const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let para = [];
  let list = null;
  const inline = s => escHtml(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
  const flushPara = () => {
    if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; }
  };
  const flushList = () => {
    if (list) { out.push(`<ul>${list.map(i => `<li>${inline(i)}</li>`).join("")}</ul>`); list = null; }
  };
  for (const line of lines) {
    const s = line.trim();
    if (!s) { flushPara(); flushList(); continue; }
    const hm = s.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      flushPara(); flushList();
      const lvl = Math.min(4, hm[1].length + 1);
      out.push(`<h${lvl} class="wb-h">${inline(hm[2])}</h${lvl}>`);
      continue;
    }
    const lm = s.match(/^[-*]\s+(.+)$/);
    if (lm) { flushPara(); if (!list) list = []; list.push(lm[1]); continue; }
    flushList();
    para.push(s);
  }
  flushPara(); flushList();
  return out.join("");
}

function renderWorldbook() {
  if (!worldbookListEl) return;
  const wb = stageState.worldbook || { entries: [] };
  const allEntries = Array.isArray(wb.entries) ? wb.entries : [];
  const q = String(stageState.worldbookSearch || "").trim().toLowerCase();
  const entries = q
    ? allEntries.filter(en =>
        String(en.title || "").toLowerCase().includes(q)
        || String(en.content || "").toLowerCase().includes(q)
        || (Array.isArray(en.tags) && en.tags.some(t => String(t).toLowerCase().includes(q)))
      )
    : allEntries;
  if (worldbookCountEl) worldbookCountEl.textContent = String(entries.length);
  if (worldbookVisibilityBadgeEl) worldbookVisibilityBadgeEl.textContent = String(wb.visibility || "public").toUpperCase();
  if (worldbookToggleAllBtn) {
    worldbookToggleAllBtn.hidden = entries.length === 0;
    worldbookToggleAllBtn.textContent = stageState.worldbookAllOpen ? "全部收起" : "全部展开";
  }
  if (entries.length === 0) {
    worldbookListEl.innerHTML = `<div class="empty-fate-card"><p>${q ? "没有匹配该关键词的词条。" : "当前情报权限内还没有已开放的世界书词条。"}</p><p class="muted-note">${q ? "换个关键词试试看。" : "提高「世界书可见性」或推进剧情后，新的词条会在此解禁。"}</p></div>`;
    return;
  }
  worldbookListEl.innerHTML = "";
  entries.forEach((en, index) => {
    const det = document.createElement("details");
    det.className = "worldbook-entry";
    det.dataset.entryId = String(en.id || "");
    det.open = Boolean(stageState.worldbookAllOpen) || Boolean(q) || index === 0;
    const summary = document.createElement("summary");
    summary.className = "worldbook-summary";
    const tags = Array.isArray(en.tags) ? en.tags : [];
    const stageBadge = en.unlock_stage === "hint"
      ? `<span class="wb-stage-badge is-hint">征兆 · 未明</span>`
      : en.unlock_stage === "revealed"
        ? `<span class="wb-stage-badge is-revealed">真相 · 已解</span>`
        : "";
    summary.innerHTML = `<span class="wb-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="wb-title">${escHtml(en.title || en.id || "未名词条")}</span>
      ${stageBadge}
      <span class="wb-tags">${tags.slice(0, 4).map(t => `<em>${escHtml(t)}</em>`).join("")}</span>
      <span class="wb-open-hint" aria-hidden="true">＋</span>`;
    const body = document.createElement("div");
    body.className = "worldbook-body";
    body.innerHTML = renderMarkdownLite(en.content || "");
    det.appendChild(summary);
    det.appendChild(body);
    worldbookListEl.appendChild(det);
  });
}

function updateCollectionTopbarMeta() {
  if (!collectionTopbarMetaEl) return;
  const parts = [];
  if (stageState.scenarioTitle) parts.push(stageState.scenarioTitle);
  parts.push(`CG ${stageState.cgArchive.length}`);
  parts.push(`BG ${Array.isArray(stageState.visitedBgs) ? stageState.visitedBgs.length : 0}`);
  parts.push(`WORDS ${Array.isArray(stageState.worldbook?.entries) ? stageState.worldbook.entries.length : 0}`);
  collectionTopbarMetaEl.textContent = parts.join("  ·  ");
}

async function refreshWorldbook() {
  try {
    const res = await fetch("/api/worldbook");
    if (!res.ok) return;
    const data = await res.json();
    stageState.worldbook = {
      visibility: data.visibility || "",
      entries: Array.isArray(data.entries) ? data.entries : []
    };
    renderWorldbook();
    updateCollectionTopbarMeta();
  } catch { /* ignore */ }
}

function renderSessionArchive() {
  renderStatusRibbon();
  renderStatusEntityTabs();
  renderStatusSheet();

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

  renderCgArchive();
  renderLoreEntities();
  renderCodexLocations();
  renderWorldbook();
  updateCollectionTopbarMeta();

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
      AudioPlayer.crossfadeBgm({ bgm_id: track.bgm_id, url: track.url, volume: track.volume, loop: track.loop, fade_ms: 800, pool: null });
      renderMusicRoom();
    });
    musicTrackListEl.appendChild(row);
  }
}

/* =====================================================================
   信息迷雾与 VFX（严格仅 VN 模式触发）
   ===================================================================== */
function showInterceptToast(payload) {
  const msg = payload?.message || `信息迷雾拦截：${payload?.actor || "角色"} 当前无从得知该情报`;
  clearTimeout(toastTimer);
  interceptToastEl.textContent = msg;
  interceptToastEl.classList.add("visible");
  toastTimer = setTimeout(() => interceptToastEl.classList.remove("visible"), 4800);
}

function beginPerf() { perfCount += 1; document.body.classList.add("is-performing"); }
function endPerf() { perfCount = Math.max(0, perfCount - 1); if (perfCount === 0) document.body.classList.remove("is-performing"); }

const vfxOwnerMap = new Map();
async function fetchVfxRegistry() {
  try {
    const res = await fetch("/asset/vfx/registry.json");
    if (res.ok) {
      const list = await res.json();
      if (Array.isArray(list)) {
        vfxRegistryMap.clear();
        vfxOwnerMap.clear();
        list.forEach(item => {
          if (item?.vfx_id && item?.module) {
            vfxRegistryMap.set(item.vfx_id, item);
            if (Array.isArray(item.owners)) {
              item.owners.forEach(o => {
                if (o && !vfxOwnerMap.has(String(o))) vfxOwnerMap.set(String(o), item);
              });
            }
          }
        });
      }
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

  const ownerHint = params.owner_id || params.char_id || next.owner_id || "";
  const entry = vfxRegistryMap.get(vfxId) || (ownerHint ? vfxOwnerMap.get(String(ownerHint)) : null) || vfxRegistryMap.get("beam");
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
        title: entry.title || "",
        ruby: entry.ruby || "",
        chant: typeof params.chant === "string" && params.chant.trim()
          ? params.chant.trim()
          : (entry.default_chant || entry.title || ""),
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

let activeEventSource = null;

function disconnectSSE() {
  if (activeEventSource) {
    try { activeEventSource.close(); } catch { /* ignore */ }
    activeEventSource = null;
  }
}

function connectSSE() {
  if (typeof EventSource === "undefined") return;
  disconnectSSE();
  const es = new EventSource("/events");
  activeEventSource = es;
  es.addEventListener("connected", e => {
    const d = parseEventData(e);
    const serverVer = String(d?.ui_version || "").trim();
    if (serverVer && serverVer !== CLIENT_UI_VERSION) {
      const guardKey = "chaldea_ui_reloaded_v";
      try {
        if (sessionStorage.getItem(guardKey) !== serverVer) {
          sessionStorage.setItem(guardKey, serverVer);
          window.location.reload();
        }
      } catch {
        window.location.reload();
      }
    }
  });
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
    hidePortrait();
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
    }, 120000);
    if (d.phase) GenesisLoader.setProgress(16, d.phase);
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
      hidePortrait();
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
  es.addEventListener("intercept", e => {
    const d = parseEventData(e);
    setStagePendingState(false);
    choiceState.submittedTurnNo = -1;
    showInterceptToast(d);
    if (stageState.turns.length > 0 && !(typeof GenesisLoader !== "undefined" && GenesisLoader.isRunning())) {
      openStageChoices();
      if (stageChoiceInputEl) {
        if (choiceState.lastCustomText && !stageChoiceInputEl.value) {
          stageChoiceInputEl.value = choiceState.lastCustomText;
        }
        stageChoiceInputEl.focus();
      }
    }
  });
  es.addEventListener("cg_ready", e => handleCgReadyEvent(parseEventData(e)));
  es.addEventListener("worldbook_update", e => {
    const d = parseEventData(e);
    refreshWorldbook();
    const list = Array.isArray(d?.unlocked) ? d.unlocked : [];
    if (list.length > 0) {
      const hasReveal = list.some(x => x && x.to_stage === "revealed");
      const titles = list.map(x => x?.title || x?.topic_id).filter(Boolean).join("、");
      showInterceptToast({
        message: hasReveal
          ? `「用语辞典已揭晓真相：${titles}」`
          : `「用语辞典已收录异常征兆：${titles}」`
      });
    }
  });
  es.addEventListener("audio", e => {
    const d = parseEventData(e);
    if (d?.action === "crossfade_bgm") AudioPlayer.crossfadeBgm(d);
    else if (d?.action === "update_bgm_pool") AudioPlayer.updatePool(d.pool);
    else if (d?.action === "play_sfx") AudioPlayer.playSfx(d);
  });
  es.addEventListener("seal_confirm_prompt", e => showSealConfirmPrompt(parseEventData(e)));
  es.addEventListener("seal_confirm_resolved", e => {
    const d = parseEventData(e);
    if (d.request_id && d.request_id === sealConfirmState.requestId) hideSealConfirmCard();
  });
  es.addEventListener("ending_proposal", e => {
    const d = parseEventData(e);
    if (d && typeof d === "object") {
      stageState.endingState = {
        ...(stageState.endingState || {}),
        can_conclude: true,
        proposal: d
      };
      syncEndingControls();
    }
  });
  es.addEventListener("campaign_ended", e => {
    const d = parseEventData(e);
    hideInterludeAuditing();
    const banner = document.getElementById("ending-proposal-banner");
    if (banner) banner.hidden = true;
    stageState.phase = "INTERLUDE";
    syncEndingControls();
    if (GenesisEntry && GenesisEntry.isOpen()) GenesisEntry.close();
    if (d && d.archive) InterludeUI.open(d);
  });
}

async function fetchInitialData() {
  loadPortraitLibrary();
  try {
    const res = await fetch("/api/state");
    if (res.ok) applyStatePatch(await res.json());
  } catch { /* ignore */ }
  document.body.dataset.difficulty = stageState.difficulty || "STANDARD";
  const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
  if (stageState.phase === "INTERLUDE" && !isDemo) {
    await fetchAndOpenInterlude();
  } else if (GenesisEntry && !isDemo) {
    GenesisEntry.open({
      allowResume: stageState.phase === "ACTIVE",
      startStep: "boot",
      currentDifficulty: stageState.difficulty
    });
  }
  const tasks = [refreshLocations(), refreshSessionArchive(), fetchCgArchive(), fetchAudioLibrary(), fetchVfxRegistry(), refreshLegacyArchives(), fetchGameplayConfig()];
  if (!isDemo && (stageState.phase === "ACTIVE" || stageState.phase === "INTERLUDE")) {
    tasks.push(hydrateStageHistory());
  }
  await Promise.all(tasks);
}

async function hydrateStageHistory({ force = false } = {}) {
  try {
    const res = await fetch("/api/stage/history");
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || !data.ok || !Array.isArray(data.turns) || data.turns.length === 0) return false;
    const curLast = stageState.turns[stageState.turns.length - 1];
    const nextLast = data.turns[data.turns.length - 1];
    if (!force && stageState.turns.length >= data.turns.length && curLast && Number(curLast.turn_no) === Number(nextLast.turn_no)) {
      return false;
    }
    stageState.turns = data.turns;
    stageState.turnNo = Number(nextLast.turn_no ?? stageState.turnNo ?? 0);
    if (nextLast.location) stageState.location = nextLast.location;
    if (nextLast.location_id) stageState.locationId = nextLast.location_id;
    if (nextLast.time_slot) stageState.timeSlot = nextLast.time_slot;
    if (nextLast.bg && !stageState.activeCgId) setBackground(nextLast.bg);
    hideStageChoices();
    setStagePendingState(false);
    hidePortrait();
    choiceState.choices = Array.isArray(nextLast.choices) ? nextLast.choices : [];
    choiceState.turnNo = stageState.turnNo;
    syncMenuHistoryState();
    rebuildNovelStream();
    if (Array.isArray(nextLast.segments) && nextLast.segments.length > 0) {
      vnCursor.segments = splitSegmentsForVn(nextLast.segments);
      vnCursor.index = Math.max(0, vnCursor.segments.length - 1);
      vnCursor.pendingVfxCues = [];
      if (prefs.mode === "vn") {
        renderVnSegment(vnCursor.index, false);
      }
    }
    return true;
  } catch {
    return false;
  }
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
      if (typeof data.scenario_title === "string") stageState.scenarioTitle = data.scenario_title;
      if (typeof data.scenario_subtitle === "string") stageState.scenarioSubtitle = data.scenario_subtitle;
      if (Array.isArray(data.entities)) stageState.archiveEntities = data.entities;
      if (Array.isArray(data.visited_bgs)) stageState.visitedBgs = data.visited_bgs;
      if (Array.isArray(data.visited_locations)) stageState.visitedLocations = data.visited_locations;
      if (Array.isArray(data.items)) stageState.inventoryItems = data.items;
      if (data.records && typeof data.records === "object") stageState.sessionRecords = data.records;
      stageState.fogEnforced = Boolean(data.fog_enforced);
      renderSessionArchive();
      refreshWorldbook();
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
  hidePortrait();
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
              hidePortrait();
              rebuildNovelStream();
              syncMenuHistoryState();
              await hydrateStageHistory({ force: true });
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
  backlogListEl.scrollTop = backlogListEl.scrollHeight;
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
  fetchDirectorModels(false);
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
const menuBtnConcludeEl = document.getElementById("menu-btn-conclude");
if (menuBtnConcludeEl) {
  menuBtnConcludeEl.addEventListener("click", () => {
    const ok = window.confirm("确定结束当前世界线并进入幕间结算？\n系统将交由导演汇总本局摘要并核对成就，随后生成跨周目继承档案。");
    if (!ok) return;
    triggerCampaignConclusion();
  });
}
const endingAcceptBtnEl = document.getElementById("ending-accept-btn");
if (endingAcceptBtnEl) endingAcceptBtnEl.addEventListener("click", () => triggerCampaignConclusion());
const endingContinueBtnEl = document.getElementById("ending-continue-btn");
if (endingContinueBtnEl) {
  endingContinueBtnEl.addEventListener("click", async () => {
    const banner = document.getElementById("ending-proposal-banner");
    if (banner) banner.hidden = true;
    if (stageState.endingState?.proposal) {
      stageState.endingState.proposal = { ...stageState.endingState.proposal, dismissed_by_player: true };
    }
    try { await fetch("/api/interlude/dismiss_proposal", { method: "POST" }); } catch { /* ignore */ }
    showInterceptToast({ message: "已选择继续扮演；随时可在左上角菜单中点击「结束本世界 · 进入幕间」。" });
  });
}
const auditRetryBtnEl = document.getElementById("interlude-audit-retry-btn");
if (auditRetryBtnEl) auditRetryBtnEl.addEventListener("click", () => triggerCampaignConclusion());
const auditOfflineBtnEl = document.getElementById("interlude-audit-offline-btn");
if (auditOfflineBtnEl) auditOfflineBtnEl.addEventListener("click", () => concludeOfflineFallback());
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
      hidePortrait();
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
  // 尚无 CG 时默认落到内容更充实的人物与辞典页；有 CG 时仍按原样从 GALLERY 开始。
  const activePane = document.querySelector("#collection-nav .fate-nav-item.active")?.dataset.pane;
  if (activePane === "gallery" && stageState.cgArchive.length === 0) {
    document.querySelector('#collection-nav [data-pane="lore"]')?.click();
  }
});

// 右下角 -> 个人状态/物品/地图 & 快捷 SAVE / LOAD
document.getElementById("hud-personal-btn").addEventListener("click", () => {
  refreshLocations();
  refreshSessionArchive();
  openEl("modal-personal");
});
function toggleAutoPlay() {
  vnCursor.autoPlay = !vnCursor.autoPlay;
  syncConfigControls();
  if (vnCursor.autoPlay && !vnCursor.isTyping) scheduleAutoAdvance();
  else clearTimeout(vnCursor.autoTimer);
}
if (hudLogBtn) hudLogBtn.addEventListener("click", () => { if (!hudLogBtn.disabled) openBacklog(); });
if (hudAutoBtn) hudAutoBtn.addEventListener("click", toggleAutoPlay);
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
const applyCanonEvent = (canonEventSlider && canonEventNum)
  ? bindNumericPair(canonEventSlider, canonEventNum, 0, 100, false, v => {
      gameplayCfg.canon_event_scale = v;
      syncConfigControls();
      scheduleSaveGameplayConfig();
    })
  : () => {};
const applyShadowActivity = (shadowActivitySlider && shadowActivityNum)
  ? bindNumericPair(shadowActivitySlider, shadowActivityNum, 50, 200, false, v => {
      gameplayCfg.shadow_activity_scale = v;
      syncConfigControls();
      scheduleSaveGameplayConfig();
    })
  : () => {};

const stepMap = {
  bgm: () => [Number(bgmSlider.value), applyBgm],
  sfx: () => [Number(sfxSlider.value), applySfx],
  charDelay: () => [Number(charDelaySlider.value), applyCharDelay],
  textFade: () => [Number(textFadeSlider.value), applyTextFade],
  autoRead: () => [Number(autoReadSlider.value), applyAutoRead],
  canonEvent: () => [Number(canonEventSlider?.value ?? 100), applyCanonEvent],
  shadowActivity: () => [Number(shadowActivitySlider?.value ?? 100), applyShadowActivity]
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

document.querySelectorAll("#freedom-preset-group .cfg-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    gameplayCfg.canon_event_scale = Number(btn.dataset.canon ?? 100);
    gameplayCfg.shadow_activity_scale = Number(btn.dataset.shadow ?? 100);
    syncConfigControls();
    scheduleSaveGameplayConfig();
  });
});

if (actCgToggleBtn) {
  actCgToggleBtn.addEventListener("click", () => {
    gameplayCfg.cg_enabled = !gameplayCfg.cg_enabled;
    syncConfigControls();
    scheduleSaveGameplayConfig();
  });
}

if (cfgDirectorModelSelect) {
  cfgDirectorModelSelect.addEventListener("change", () => {
    gameplayCfg.director_model = String(cfgDirectorModelSelect.value || "").trim();
    updateDirectorModelStatus();
    scheduleSaveGameplayConfig();
    showInterceptToast({ message: `后台导演模型已切换为：${getModelDisplayLabel(gameplayCfg.director_model)}（下回合生效）` });
  });
}

if (cfgRefreshModelsBtn) {
  cfgRefreshModelsBtn.addEventListener("click", () => fetchDirectorModels(true));
}

if (cfgResetDefaultsBtn) {
  cfgResetDefaultsBtn.addEventListener("click", async () => {
    clearTimeout(gameplaySaveTimer);
    Object.assign(prefs, DEFAULT_PREFS);
    savePrefs();
    AudioPlayer.setBgmVolume(0.70);
    AudioPlayer.setSfxVolume(0.85);
    AudioPlayer.setMuted(false);
    vnCursor.autoPlay = false;
    clearTimeout(vnCursor.autoTimer);
    applyMode("vn");
    gameplayCfg = { ...DEFAULT_GAMEPLAY_CFG };
    try {
      const res = await fetch("/api/config/gameplay/reset", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data && data.config) gameplayCfg = normalizeGameplayCfg(data.config);
      }
    } catch { /* ignore */ }
    syncConfigControls();
    showInterceptToast({ message: "已恢复全部默认环境与自由度设置" });
  });
}

document.querySelectorAll("#mode-switch .cfg-preset-btn").forEach(btn => {
  btn.addEventListener("click", () => applyMode(btn.dataset.mode));
});
actAutoBtn.addEventListener("click", toggleAutoPlay);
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
    ["gallery", "characters", "locations", "glossary", "music", "chronicle"].forEach(p => {
      const el = document.getElementById(`collection-pane-${p}`);
      if (el) el.hidden = p !== pane;
    });
    const detailEl = document.querySelector("#modal-book .fate-detail");
    if (detailEl) detailEl.scrollTop = 0;
    if (pane === "music") renderMusicRoom();
    if (pane === "gallery" || pane === "characters" || pane === "locations" || pane === "glossary") {
      refreshSessionArchive();
    }
    if (pane === "chronicle") refreshLegacyArchives();
  });
});

if (galleryFilterBarEl) {
  galleryFilterBarEl.addEventListener("click", event => {
    const btn = event.target && event.target.closest ? event.target.closest("[data-gallery-filter]") : null;
    if (!btn) return;
    stageState.galleryFilter = btn.dataset.galleryFilter || "all";
    renderCgArchive();
  });
}

if (worldbookSearchEl) {
  worldbookSearchEl.addEventListener("input", () => {
    stageState.worldbookSearch = worldbookSearchEl.value;
    renderWorldbook();
  });
}

if (worldbookToggleAllBtn) {
  worldbookToggleAllBtn.addEventListener("click", () => {
    stageState.worldbookAllOpen = !stageState.worldbookAllOpen;
    worldbookToggleAllBtn.textContent = stageState.worldbookAllOpen ? "全部收起" : "全部展开";
    if (worldbookListEl) {
      worldbookListEl.querySelectorAll("details.worldbook-entry").forEach(det => {
        det.open = stageState.worldbookAllOpen;
      });
    }
  });
}

// 右下角个人状态独立弹窗左侧切换
document.querySelectorAll("#personal-nav .fate-nav-item").forEach(btn => {
  btn.addEventListener("click", () => {
    const pane = btn.dataset.pane;
    document.querySelectorAll("#personal-nav .fate-nav-item").forEach(b => b.classList.toggle("active", b.dataset.pane === pane));
    ["status", "items", "records", "map"].forEach(p => {
      const el = document.getElementById(`personal-pane-${p}`);
      if (el) el.hidden = p !== pane;
    });
    const detailEl = document.querySelector("#modal-personal .fate-detail");
    if (detailEl) detailEl.scrollTop = 0;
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
    fetchDirectorModels(false);
    openEl("modal-settings");
  },
  onExitStage: () => {
    // 关闭音频播放与 SSE 长连接，防止停服后持续重连报错
    disconnectSSE();
    try { if (typeof audioPlayer?.stop === "function") audioPlayer.stop(); } catch { /* ignore */ }
  },
  onDifficultyChange: diff => {
    stageState.difficulty = diff;
    document.body.dataset.difficulty = diff;
  },
  onGenesisComplete: data => {
    refreshLocations();
    refreshSessionArchive();
    refreshLegacyArchives();
    const sm = String(data?.start_mode || data?.state_summary?.start_mode || stageState.startMode || "master");
    const isSvStart = sm === "servant" || sm === "inherit_servant";
    notifyParentAutoPrompt(
      "genesis_complete",
      isSvStart
        ? "开团：创世已完成（从者模式），请立即静默调用 resume_session() 读取玩家从者灵基与契约御主信息，严格以从者第一视角写出第 1 幕现界演出（附带 3 项 choices 选项）并调用 commit_turn 揭幕。"
        : "开团：创世已完成，请立即静默调用 resume_session() 读取本局玩家完整背景、开场切入情境与时间/地点锚点，严格按玩家设定直接写出第 1 幕（附带 3 项 choices 选项）并调用 commit_turn 揭幕。"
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
  playNp: (idOrOwner, chant = "") => {
    const byId = vfxRegistryMap.get(idOrOwner);
    const byOwner = vfxOwnerMap.get(idOrOwner);
    const hit = byId || byOwner;
    handleVfxEvent({
      vfx_id: hit ? hit.vfx_id : idOrOwner,
      owner_id: byOwner ? idOrOwner : "",
      chant: chant || (hit?.title || ""),
    });
  },
  listNps: () => Array.from(vfxRegistryMap.values()).map(x => ({ vfx_id: x.vfx_id, title: x.title || x.vfx_id, owners: x.owners || [] })),
  pushScene: handleSceneEvent,
  pushCgReady: handleCgReadyEvent,
  updateState: applyStatePatch,
  showIntercept: showInterceptToast,
  renderSheet: buildStatusSheetHtml
};
