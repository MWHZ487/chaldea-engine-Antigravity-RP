/**
 * Chaldea Engine · V0.2 创世入口页控制器（genesis_entry.js）
 *
 * Fate / Type-Moon 视觉堆料版：
 * 0. 圣杯仪式开幕 + 难度三色立意圣肖像卡（STANDARD 苍蓝 / HARDCORE 猩红 / DESPAIR 血红）
 * 1. 开局方式三方框圣肖像卡（左->右悬停放大 + 召唤阵/魔术回路底景）
 * 2A. 御主灵基档案（时钟塔式表项 + 令咒仪式祭坛 5 选 1 + FGO 技能板 10 选 3）
 * 2B. 从者灵基构筑（动态职阶徽章 + 有限魔力预算条 + FSN 六维光条 + 宝具铭刻 + 10 选 3）
 * 2C. 继承档案（历代结案牌 + CoC 进度条 / 英灵化草案）
 * 3. 左侧 35mm 实景胶卷世界观选择（点击放大 + 全屏底图交叉淡入 + 右侧召唤阵与自由沙盒）
 */

import { COMMAND_SEAL_STYLES } from "./vfx/command_seal.js";

const STAT_KEYS = ["STR", "END", "AGI", "MANA", "LCK", "NP"];
const STAT_LABELS = { STR: "筋力", END: "耐久", AGI: "敏捷", MANA: "魔力", LCK: "幸运", NP: "宝具" };
const STAT_COSTS = { E: 1, D: 2, C: 3, B: 4, A: 5, "A+": 6 };
const STAT_PCT = { E: 18, D: 34, C: 52, B: 70, A: 86, "A+": 100 };
const STANDARD_CLASSES = ["Saber", "Archer", "Lancer", "Rider", "Caster", "Assassin", "Berserker"];
const EXTRA_CLASSES = ["Ruler", "Avenger", "Alter Ego", "Foreigner", "Pretender", "Moon Cancer"];

const ASSET_BASE = "/asset/background/genesis";
const DEFAULT_CHAMBER_BG = `${ASSET_BASE}/bg_opening_chamber.jpg`;
const KNOWN_WORLD_BACKDROPS = new Set([
  "fsn_fuyuki",
  "fz_fuyuki",
  "fsr_edo",
  "mahoyo_misaki",
  "knk_mifune",
  "tsukihime_misaki",
  "fgo_chaldea"
]);

function getWorldBackdropUrl(scenarioId) {
  if (scenarioId && KNOWN_WORLD_BACKDROPS.has(scenarioId)) {
    return `${ASSET_BASE}/world_${scenarioId}.jpg`;
  }
  if (scenarioId && String(scenarioId).startsWith("tsukihime")) {
    return `${ASSET_BASE}/world_tsukihime_misaki.jpg`;
  }
  return DEFAULT_CHAMBER_BG;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanPreview(str) {
  return String(str ?? "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*•]\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* ==================== Fate 仪式纹章 SVG 库 ==================== */

const HOLY_GRAIL_CREST_SVG = `
  <svg viewBox="0 0 80 80" width="54" height="54" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true">
    <circle cx="40" cy="40" r="34" stroke-dasharray="10 4 2 4" opacity="0.58" />
    <circle cx="40" cy="40" r="27" stroke-width="0.9" opacity="0.4" />
    <polygon points="40,10 66,55 14,55" stroke-width="0.95" opacity="0.45" />
    <polygon points="40,70 14,25 66,25" stroke-width="0.95" opacity="0.45" />
    <path d="M27 24 H53 C53 38 47 45 40 47 C33 45 27 38 27 24 Z" fill="rgba(var(--theme-accent-rgb), 0.16)" stroke-width="1.6" />
    <line x1="40" y1="47" x2="40" y2="59" stroke-width="1.8" />
    <path d="M30 61 Q40 57 50 61" stroke-width="1.8" />
    <circle cx="40" cy="18" r="2.2" fill="currentColor" stroke="none" />
  </svg>
`;

const CARD_CORNERS_HTML = `
  <span class="ge-corner tl" aria-hidden="true"></span>
  <span class="ge-corner tr" aria-hidden="true"></span>
  <span class="ge-corner bl" aria-hidden="true"></span>
  <span class="ge-corner br" aria-hidden="true"></span>
`;

function renderClassCrestSvg(className, size = 44) {
  const key = String(className || "Saber").toLowerCase();
  let inner = "";
  if (key === "saber") {
    inner = `
      <path d="M32 6 L36 39 L47 42 L36 46 L35 58 L29 58 L28 46 L17 42 L28 39 Z" fill="currentColor" opacity="0.9" />
      <line x1="32" y1="12" x2="32" y2="39" stroke="#050b16" stroke-width="1.8" />
      <circle cx="32" cy="42" r="2.4" fill="#050b16" />
    `;
  } else if (key === "archer") {
    inner = `
      <path d="M21 10 C42 15 44 49 21 54" stroke="currentColor" stroke-width="2.4" fill="none" />
      <line x1="21" y1="10" x2="21" y2="54" stroke="currentColor" stroke-width="1.1" opacity="0.65" />
      <line x1="12" y1="32" x2="52" y2="32" stroke="currentColor" stroke-width="2.2" />
      <polygon points="55,32 45,26 47,32 45,38" fill="currentColor" />
      <polygon points="10,32 18,28 16,32 18,36" fill="currentColor" opacity="0.8" />
    `;
  } else if (key === "lancer") {
    inner = `
      <line x1="12" y1="52" x2="46" y2="18" stroke="currentColor" stroke-width="2.2" />
      <polygon points="55,9 49,25 44,20 39,15" fill="currentColor" />
      <path d="M35 20 L44 29" stroke="currentColor" stroke-width="2.2" />
      <circle cx="13" cy="51" r="2.5" fill="currentColor" />
    `;
  } else if (key === "rider") {
    inner = `
      <circle cx="32" cy="34" r="16" stroke="currentColor" stroke-width="2" fill="none" />
      <circle cx="32" cy="34" r="5" fill="currentColor" />
      <path d="M32 18 V50 M16 34 H48 M21 23 L43 45 M43 23 L21 45" stroke="currentColor" stroke-width="1.4" opacity="0.82" />
      <path d="M12 18 C20 12 27 14 32 18 C37 14 44 12 52 18" stroke="currentColor" stroke-width="2" fill="none" />
    `;
  } else if (key === "caster") {
    inner = `
      <line x1="32" y1="24" x2="32" y2="57" stroke="currentColor" stroke-width="2.2" />
      <circle cx="32" cy="18" r="10" stroke="currentColor" stroke-width="1.8" fill="none" />
      <polygon points="32,10 38,22 26,22" fill="currentColor" opacity="0.85" />
      <circle cx="32" cy="18" r="3" fill="#050b16" />
      <path d="M22 28 Q32 23 42 28" stroke="currentColor" stroke-width="1.6" fill="none" />
    `;
  } else if (key === "assassin") {
    inner = `
      <path d="M17 18 C17 11 47 11 47 18 L44 42 L32 54 L20 42 Z" stroke="currentColor" stroke-width="2" fill="rgba(var(--theme-accent-rgb), 0.14)" />
      <polygon points="22,28 29,31 24,34" fill="currentColor" />
      <polygon points="42,28 35,31 40,34" fill="currentColor" />
      <path d="M27 42 L32 46 L37 42" stroke="currentColor" stroke-width="1.8" fill="none" />
    `;
  } else if (key === "berserker") {
    inner = `
      <path d="M14 14 C16 26 20 30 22 32 L18 52 L32 45 L46 52 L42 32 C44 30 48 26 50 14 C44 21 38 22 32 20 C26 22 20 21 14 14 Z" stroke="currentColor" stroke-width="2" fill="rgba(var(--theme-accent-rgb), 0.18)" />
      <polygon points="24,33 30,36 25,38" fill="currentColor" />
      <polygon points="40,33 34,36 39,38" fill="currentColor" />
    `;
  } else {
    inner = `
      <polygon points="32,7 39,24 57,32 39,40 32,57 25,40 7,32 25,24" stroke="currentColor" stroke-width="1.8" fill="rgba(var(--theme-accent-rgb), 0.16)" />
      <circle cx="32" cy="32" r="5" fill="currentColor" />
    `;
  }
  return `
    <svg viewBox="0 0 64 64" width="${size}" height="${size}" class="ge-class-crest-svg" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="6 4" opacity="0.45" />
      ${inner}
    </svg>
  `;
}

function renderMiniSealSvg(styleId, size = 60) {
  const def = COMMAND_SEAL_STYLES[styleId] || COMMAND_SEAL_STYLES.fujimaru;
  if (!def || !def.strokes) return "";
  const strokeList = Array.isArray(def.strokes) ? def.strokes : Object.values(def.strokes);
  const paths = strokeList
    .map(item => (typeof item === "string" ? item : item?.d || ""))
    .filter(Boolean)
    .map(d => `<path d="${d}" fill="currentColor" stroke="rgba(255,228,236,0.72)" stroke-width="5" stroke-linejoin="round" />`)
    .join("");
  return `<svg viewBox="0 0 500 500" width="${size}" height="${size}" aria-hidden="true">${paths}</svg>`;
}

export function createGenesisEntry({
  onOpenLoadModal,
  onDifficultyChange,
  onGenesisComplete,
  onResumeStage
} = {}) {
  const rootEl = document.getElementById("genesis-entry-overlay");
  if (!rootEl) {
    return { open() {}, close() {}, isOpen: () => false, setAllowResume() {} };
  }

  const contentEl = document.getElementById("ge-stage-body");
  const stepNavEl = document.getElementById("ge-step-crumb");
  const backBtnEl = document.getElementById("ge-back-btn");
  const resumeBtnEl = document.getElementById("ge-resume-btn");
  const loadBtnEl = document.getElementById("ge-load-btn");
  const bgLayerEl = document.getElementById("ge-world-backdrop");
  const photoBgEl = document.getElementById("ge-photo-bg");
  const photoBgPrevEl = document.getElementById("ge-photo-bg-prev");
  const errorBarEl = document.getElementById("ge-error-bar");

  let activeBgUrl = "";

  let bgSwapRaf = 0;

  function setBackdropImage(url) {
    const target = url || DEFAULT_CHAMBER_BG;
    if (!photoBgEl || target === activeBgUrl) return;
    if (photoBgPrevEl && activeBgUrl) {
      photoBgPrevEl.style.backgroundImage = `url("${activeBgUrl}")`;
      photoBgPrevEl.classList.add("visible");
    }
    activeBgUrl = target;
    photoBgEl.classList.remove("visible");
    photoBgEl.style.backgroundImage = `url("${target}")`;
    if (bgSwapRaf) cancelAnimationFrame(bgSwapRaf);
    bgSwapRaf = requestAnimationFrame(() => {
      bgSwapRaf = requestAnimationFrame(() => {
        photoBgEl.classList.add("visible");
      });
    });
  }

  const DRAFT_STORAGE_KEY = "chaldea_genesis_draft_id";
  const TALENT_CAT_SHORT = {
    background: "背",
    mystic_code: "装",
    bloodline: "血",
    combat: "战",
    mystic_eye: "眼",
    magecraft: "术"
  };

  function loadOrCreateDraftId() {
    try {
      const saved = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved && /^[a-zA-Z0-9_-]{4,64}$/.test(saved)) return saved;
      const fresh = `gd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(DRAFT_STORAGE_KEY, fresh);
      return fresh;
    } catch {
      return `gd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
  }

  function resetDraftId() {
    const fresh = `gd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    state.draftId = fresh;
    state.bodyRoll = null;
    state.selectedTimeAnchorId = "auto";
    state.selectedStartLocation = "auto";
    state.customStartDay = 1;
    state.customStartTime = "深夜";
    state.talentRolls = {
      master: { roll_id: null, options: [], min_pick: 2, max_pick: 2, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] },
      servant: { roll_id: null, options: [], min_pick: 0, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] }
    };
    try { sessionStorage.setItem(DRAFT_STORAGE_KEY, fresh); } catch { /* ignore */ }
  }

  const state = {
    isOpen: false,
    allowResume: false,
    step: "opening", // opening | mode | master | servant | inherit | world
    options: null,
    difficulty: "STANDARD",
    startMode: "master", // master | servant | inherit_master | inherit_servant
    sealStyle: "fujimaru",
    draftId: loadOrCreateDraftId(),

    // 御主身体/回路级别抽签（决定可选的魔术回路量/质，限重抽 1 次）
    bodyRoll: null,

    // 按角色独立保存天赋抽签票据（每档案每槽位限重抽 1 次）
    talentRolls: {
      master: { roll_id: null, options: [], min_pick: 2, max_pick: 2, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] },
      servant: { roll_id: null, options: [], min_pick: 0, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] }
    },

    // 御主表
    masterForm: {
      true_name: "",
      background_id: "freelance",
      lineage: "独立魔术师",
      element: "火",
      origin: "未明",
      circuit_count: "",
      circuit_quality: "",
      alignment: "中立·善",
      mystic_codes: "",
      appearance: "",
      personality: "",
      background: "",
      opening_hook: ""
    },

    // 从者表
    servantPool: null,
    servantForm: {
      true_name: "",
      class_name: "Saber",
      allow_extra: false,
      alignment: "秩序·善",
      attribute: "人",
      stats: { STR: "C", END: "C", AGI: "C", MANA: "C", LCK: "C", NP: "C" },
      np_name: "",
      np_ruby: "",
      np_rank: "B",
      np_kind: "对人宝具",
      np_concept: "",
      appearance: "",
      personality: "",
      historical_origin: "",
      opening_hook: ""
    },

    // 继承档案
    selectedArchiveId: null,
    inheritSubMode: "master", // master | servant
    inheritEligibility: null,
    cocAllocations: {},
    inheritOpeningHook: "",

    // 世界观胶卷 + 时间节点 / 地点 / 自由沙盒配置
    selectedScenarioId: "fsn_fuyuki",
    selectedTimeAnchorId: "auto",
    customStartDay: 1,
    customStartTime: "深夜",
    selectedStartLocation: "auto",
    worldlineMode: "LOOSE", // LOOSE | STRICT | SANDBOX
    seatMode: "irregular", // irregular | replace | canon
    replaceTargetId: "",
    summonClass: "",
    summonCatalyst: "",
    summonResult: null,
    selectedSummonFacet: "",
    starting: false
  };

  function setError(msg) {
    if (!errorBarEl) return;
    if (!msg) {
      errorBarEl.hidden = true;
      errorBarEl.textContent = "";
    } else {
      errorBarEl.textContent = msg;
      errorBarEl.hidden = false;
    }
  }

  function applyDifficultyTheme(diff, commit = true) {
    const clean = ["STANDARD", "HARDCORE", "DESPAIR"].includes(String(diff || "").toUpperCase())
      ? String(diff).toUpperCase()
      : "STANDARD";
    if (commit) state.difficulty = clean;
    document.body.dataset.difficulty = clean;
    rootEl.dataset.difficulty = clean;
    if (commit && typeof onDifficultyChange === "function") onDifficultyChange(clean);
  }

  async function ensureOptionsLoaded(force = false) {
    if (state.options && !force) return state.options;
    try {
      const res = await fetch("/api/genesis/options");
      if (res.ok) {
        state.options = await res.json();
        const readySc = (state.options.scenarios || []).find(s => s.ready) || (state.options.scenarios || [])[0];
        if (readySc && !state.selectedScenarioId) state.selectedScenarioId = readySc.scenario_id;
      }
    } catch { /* fallback below */ }
    if (!state.options) {
      state.options = {
        difficulties: [
          { id: "STANDARD", name: "普通", en_name: "STANDARD", theme_color: "blue" },
          { id: "HARDCORE", name: "硬核", en_name: "HARDCORE", theme_color: "red" },
          { id: "DESPAIR", name: "绝望", en_name: "DESPAIR", theme_color: "blood_red" }
        ],
        start_modes: [],
        seal_styles: Object.keys(COMMAND_SEAL_STYLES).map(id => ({ id, name: COMMAND_SEAL_STYLES[id].label })),
        scenarios: [],
        legacy_archives: []
      };
    }
    return state.options;
  }

  function activeTalentRole() {
    return state.step === "servant" || state.startMode === "servant" ? "servant" : "master";
  }

  function getTalentSlot(role = activeTalentRole()) {
    return role === "servant" ? state.talentRolls.servant : state.talentRolls.master;
  }

  async function rollTalents(role = activeTalentRole(), isReroll = false) {
    const cleanRole = role === "servant" ? "servant" : "master";
    const slot = getTalentSlot(cleanRole);
    setError("");
    const res = await fetch("/api/genesis/roll_talents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: cleanRole,
        draft_id: state.draftId,
        is_reroll: Boolean(isReroll)
      })
    });
    if (!res.ok) {
      setError("天赋抽签失败，请确认本地后端已启动。");
      return false;
    }
    const data = await res.json();
    if (!data.ok) {
      if (data.error === "TALENT_REROLL_EXHAUSTED") {
        slot.rerolls_remaining = 0;
        setError(data.message || "本档案的天赋重抽次数已用尽（最多重抽 1 次）。");
      } else {
        setError(data.message || `天赋抽签失败：${data.error || "未知错误"}`);
      }
      return false;
    }
    if (data.draft_id) {
      state.draftId = data.draft_id;
      try { sessionStorage.setItem(DRAFT_STORAGE_KEY, data.draft_id); } catch { /* ignore */ }
    }
    slot.roll_id = data.roll_id;
    slot.options = data.options || [];
    slot.min_pick = Number(data.min_pick_count ?? (cleanRole === "servant" ? 0 : 2));
    slot.max_pick = Number(data.max_pick_count ?? data.pick_count ?? (cleanRole === "servant" ? 3 : 2));
    slot.rerolls_remaining = Number(data.rerolls_remaining ?? 0);
    slot.max_rerolls = Number(data.max_rerolls ?? 1);
    if (!data.already_rolled || !slot.selectedIds.length) {
      slot.selectedIds = [];
    }
    return true;
  }

  async function rollMasterBody(isReroll = false) {
    setError("");
    const res = await fetch("/api/genesis/roll_master_body", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draft_id: state.draftId,
        is_reroll: Boolean(isReroll)
      })
    });
    if (!res.ok) {
      setError("身体级别抽签失败，请确认本地后端已启动。");
      return false;
    }
    const data = await res.json();
    if (!data.ok) {
      if (data.error === "BODY_REROLL_EXHAUSTED" && state.bodyRoll) {
        state.bodyRoll.rerolls_remaining = 0;
      }
      setError(data.message || `身体级别抽签失败：${data.error || "未知错误"}`);
      return false;
    }
    if (data.draft_id) {
      state.draftId = data.draft_id;
      try { sessionStorage.setItem(DRAFT_STORAGE_KEY, data.draft_id); } catch { /* ignore */ }
    }
    state.bodyRoll = data;
    if (!(data.allowed_counts || []).includes(state.masterForm.circuit_count)) {
      state.masterForm.circuit_count = data.default_count || (data.allowed_counts || [])[0] || "";
    }
    if (!(data.allowed_qualities || []).includes(state.masterForm.circuit_quality)) {
      state.masterForm.circuit_quality = data.default_quality || (data.allowed_qualities || [])[0] || "";
    }
    return true;
  }

  async function rollServantPoints() {
    setError("");
    const res = await fetch("/api/genesis/roll_servant_points", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    if (!res.ok) {
      setError("点数池抽签失败。");
      return;
    }
    const data = await res.json();
    if (data.ok) {
      state.servantPool = data;
      state.servantForm.stats = { STR: "C", END: "C", AGI: "C", MANA: "C", LCK: "D", NP: "C" };
    }
  }

  function computeServantSpent() {
    return STAT_KEYS.reduce((sum, k) => sum + (STAT_COSTS[state.servantForm.stats[k]] || 0), 0);
  }

  function updateHeader() {
    const labels = {
      opening: "I // DIFFICULTY",
      mode: "II // ORIGIN",
      master: "III // MASTER DOSSIER",
      servant: "III // SAINT GRAPH",
      inherit: "III // LEGACY ARCHIVE",
      world: "IV // WORLDLINE"
    };
    rootEl.dataset.step = state.step;
    if (stepNavEl) stepNavEl.textContent = labels[state.step] || "GENESIS";
    if (backBtnEl) backBtnEl.hidden = state.step === "opening";
    if (resumeBtnEl) resumeBtnEl.hidden = !state.allowResume;
  }

  function goBack() {
    setError("");
    if (state.step === "mode") {
      state.step = "opening";
    } else if (state.step === "master" || state.step === "servant" || state.step === "inherit") {
      state.step = "mode";
    } else if (state.step === "world") {
      if (state.startMode === "servant") state.step = "servant";
      else if (state.startMode === "inherit_master" || state.startMode === "inherit_servant") state.step = "inherit";
      else state.step = "master";
    }
    render();
  }

  /* ==================== Step 0: 圣杯开幕 & 难度三色圣肖像卡 ==================== */

  function renderOpening() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const diffs = state.options?.difficulties || [];
    const meta = {
      STANDARD: { roman: "I", latin: "CAERULEUS", art: `${ASSET_BASE}/diff_standard.jpg` },
      HARDCORE: { roman: "II", latin: "RUBER", art: `${ASSET_BASE}/diff_hardcore.jpg` },
      DESPAIR: { roman: "III", latin: "SANGUIS", art: `${ASSET_BASE}/diff_despair.jpg` }
    };

    contentEl.innerHTML = `
      <div class="ge-opening">
        <div class="ge-emblem-wrap">
          <div class="ge-grail-crest">${HOLY_GRAIL_CREST_SVG}</div>
          <div class="ge-kicker">FATE // CHALDEA SYSTEM</div>
          <h1 class="ge-main-title">CHALDEA ENGINE</h1>
          <div class="ge-title-rule" aria-hidden="true"><span></span><i></i><span></span></div>
        </div>

        <div class="ge-diff-grid" role="list">
          ${diffs.map(d => {
            const m = meta[d.id] || meta.STANDARD;
            return `
              <button type="button"
                class="ge-fate-card ge-diff-card diff-${esc(d.id.toLowerCase())}${state.difficulty === d.id ? " is-selected" : ""}"
                data-diff="${esc(d.id)}">
                <div class="ge-card-art" style="background-image: url('${m.art}')"></div>
                <div class="ge-card-vignette"></div>
                <div class="ge-card-inner-frame"></div>
                ${CARD_CORNERS_HTML}
                <div class="ge-card-top">
                  <span class="ge-card-roman">${m.roman}</span>
                  <span class="ge-card-latin">${m.latin}</span>
                </div>
                <div class="ge-card-bottom">
                  <span class="ge-card-divider" aria-hidden="true"></span>
                  <strong class="ge-diff-name">${esc(d.name)}</strong>
                  <span class="ge-card-en">${esc(d.en_name || d.id)}</span>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;

    contentEl.querySelectorAll(".ge-diff-card").forEach(btn => {
      const diff = btn.dataset.diff;
      btn.addEventListener("mouseenter", () => applyDifficultyTheme(diff, false));
      btn.addEventListener("mouseleave", () => applyDifficultyTheme(state.difficulty, false));
      btn.addEventListener("click", () => {
        applyDifficultyTheme(diff, true);
        state.step = "mode";
        render();
      });
    });
  }

  /* ==================== Step 1: 左→右三方框 Fate 圣肖像卡 ==================== */

  function renderModeSelector() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const archiveCount = (state.options?.legacy_archives || []).length;
    const cards = [
      {
        id: "master",
        roman: "I",
        en: "MASTER",
        title: "御主",
        art: `${ASSET_BASE}/mode_master.jpg`,
        sigil: renderMiniSealSvg("fujimaru", 36)
      },
      {
        id: "servant",
        roman: "II",
        en: "SERVANT",
        title: "从者",
        art: `${ASSET_BASE}/mode_servant.jpg`,
        sigil: renderClassCrestSvg("Saber", 38)
      },
      {
        id: "inherit",
        roman: "III",
        en: "LEGACY",
        title: "继承",
        art: `${ASSET_BASE}/mode_inherit.jpg`,
        sigil: HOLY_GRAIL_CREST_SVG,
        badge: `ARCHIVE · ${archiveCount}`
      }
    ];

    contentEl.innerHTML = `
      <div class="ge-mode-stage">
        <div class="ge-section-head">
          <span class="ge-section-kicker">SPIRIT ORIGIN</span>
          <h2>开局抉择</h2>
          <div class="ge-title-rule" aria-hidden="true"><span></span><i></i><span></span></div>
        </div>

        <div class="ge-mode-row">
          ${cards.map(c => `
            <button type="button" class="ge-fate-card ge-mode-box mode-${c.id}" data-start-mode="${c.id}">
              <div class="ge-card-art" style="background-image: url('${c.art}')"></div>
              <div class="ge-card-vignette"></div>
              <div class="ge-card-inner-frame"></div>
              ${CARD_CORNERS_HTML}
              <div class="ge-card-top">
                <span class="ge-card-roman">${c.roman}</span>
                <span class="ge-mode-crest">${c.sigil}</span>
              </div>
              <div class="ge-card-bottom">
                ${c.badge ? `<span class="ge-mode-pill">${c.badge}</span>` : ""}
                <span class="ge-card-divider" aria-hidden="true"></span>
                <strong class="ge-mode-title">${c.title}</strong>
                <span class="ge-card-en">${c.en}</span>
              </div>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    contentEl.querySelectorAll(".ge-mode-box").forEach(btn => {
      btn.addEventListener("click", async () => {
        const m = btn.dataset.startMode;
        setError("");
        if (m === "master") {
          state.startMode = "master";
          if (!state.bodyRoll) await rollMasterBody(false);
          if (!state.talentRolls.master.options.length) await rollTalents("master", false);
          state.step = "master";
        } else if (m === "servant") {
          state.startMode = "servant";
          if (!state.servantPool) await rollServantPoints();
          if (!state.talentRolls.servant.options.length) await rollTalents("servant", false);
          state.step = "servant";
        } else {
          await ensureOptionsLoaded(true);
          state.startMode = "inherit_master";
          state.step = "inherit";
        }
        render();
      });
    });
  }

  /* ==================== 公共：天赋抽签板（御主 6 选 2 / 英灵 0~3 项可选，限重抽 1 次） ==================== */

  function updateBuilderStatusBar() {
    const statusEl = contentEl.querySelector(".ge-action-bar .ge-action-status");
    if (!statusEl) return;
    if (state.step === "master") {
      const slot = getTalentSlot("master");
      const code = (COMMAND_SEAL_STYLES[state.sealStyle]?.codeName || state.sealStyle).toUpperCase();
      statusEl.textContent = `SKILLS ${slot.selectedIds.length}/${slot.max_pick} · SEAL ${code}`;
    } else if (state.step === "servant") {
      const slot = getTalentSlot("servant");
      const budget = state.servantPool?.total_points || 21;
      const spent = computeServantSpent();
      const aiFill = Math.max(0, slot.max_pick - slot.selectedIds.length);
      statusEl.textContent = `PARAMS ${spent}/${budget} · SKILLS ${slot.selectedIds.length}/${slot.max_pick}${aiFill > 0 ? `（AI 补写 ${aiFill} 项）` : ""}`;
    }
  }

  function renderTalentCardsHtml(role = activeTalentRole()) {
    const slot = getTalentSlot(role);
    const picked = new Set(slot.selectedIds);
    return slot.options.map(opt => {
      const isOn = picked.has(opt.skill_id);
      const badgeText = opt.rank || TALENT_CAT_SHORT[opt.category] || "◆";
      const srcText = opt.category_label || opt.source_char_name || "";
      return `
        <button type="button" class="ge-talent-card${isOn ? " selected" : ""}" data-skill-id="${esc(opt.skill_id)}" aria-pressed="${isOn ? "true" : "false"}">
          <div class="ge-skill-rank-diamond"><span>${esc(badgeText)}</span></div>
          <div class="ge-talent-body">
            <div class="ge-talent-top">
              <strong class="ge-talent-name">${esc(opt.name)}</strong>
              <span class="ge-talent-src">◆ ${esc(srcText)}</span>
            </div>
            <p class="ge-talent-desc">${esc(opt.description || "")}</p>
          </div>
        </button>
      `;
    }).join("");
  }

  function renderTalentPickerHtml(role = activeTalentRole()) {
    const slot = getTalentSlot(role);
    const pickedCount = slot.selectedIds.length;
    const isServant = role === "servant";
    const rerollLeft = Number(slot.rerolls_remaining ?? 0);
    const isComplete = isServant ? true : pickedCount === slot.max_pick;
    const aiFill = isServant ? Math.max(0, slot.max_pick - pickedCount) : 0;
    const subNote = isServant
      ? `0 ~ ${slot.max_pick} 项可选，未选满的 ${aiFill} 项将在开局后由 AI 依英灵传说补写`
      : `规则书 60 项天赋池 · 随机抽取 ${slot.options.length || 6} 项，必选 ${slot.max_pick} 项`;
    return `
      <div class="ge-panel ge-talent-panel" data-talent-role="${role}">
        ${CARD_CORNERS_HTML}
        <div class="ge-panel-head">
          <div class="ge-panel-title-wrap">
            <span class="ge-panel-kicker">${isServant ? "SERVANT SKILLS // OPTIONAL" : "PERSONAL TALENTS // RULEBOOK"}</span>
            <h3>固有天赋</h3>
            <span class="ge-talent-rule-note" id="ge-talent-rule-note">${esc(subNote)}</span>
          </div>
          <div class="ge-panel-tools">
            <span class="ge-counter-chip${isComplete ? " is-complete" : ""}">${pickedCount} / ${slot.max_pick}</span>
            ${isServant ? `<span class="ge-counter-chip is-soft" id="ge-ai-fill-chip">${aiFill > 0 ? `AI 补写 ${aiFill}` : "已自选满"}</span>` : ""}
            <button type="button" id="ge-reroll-talents" class="ge-nav-btn"${rerollLeft <= 0 ? " disabled" : ""}>${rerollLeft > 0 ? `重抽（剩 ${rerollLeft} 次）` : "重抽已用尽"}</button>
          </div>
        </div>
        <div class="ge-talent-grid">
          ${renderTalentCardsHtml(role)}
        </div>
      </div>
    `;
  }

  function syncTalentSelectionInPlace(role = activeTalentRole()) {
    const slot = getTalentSlot(role);
    const isServant = role === "servant";
    const picked = new Set(slot.selectedIds);
    contentEl.querySelectorAll(".ge-talent-card").forEach(btn => {
      const isOn = picked.has(btn.dataset.skillId);
      btn.classList.toggle("selected", isOn);
      btn.setAttribute("aria-pressed", isOn ? "true" : "false");
    });
    const chipEl = contentEl.querySelector(".ge-talent-panel .ge-counter-chip");
    if (chipEl) {
      chipEl.textContent = `${picked.size} / ${slot.max_pick}`;
      chipEl.classList.toggle("is-complete", isServant ? true : picked.size === slot.max_pick);
    }
    const aiFill = isServant ? Math.max(0, slot.max_pick - picked.size) : 0;
    const aiChip = document.getElementById("ge-ai-fill-chip");
    if (aiChip) {
      aiChip.textContent = aiFill > 0 ? `AI 补写 ${aiFill}` : "已自选满";
    }
    const noteEl = document.getElementById("ge-talent-rule-note");
    if (noteEl && isServant) {
      noteEl.textContent = `0 ~ ${slot.max_pick} 项可选，未选满的 ${aiFill} 项将在开局后由 AI 依英灵传说补写`;
    }
    const rerollBtn = document.getElementById("ge-reroll-talents");
    if (rerollBtn) {
      const left = Number(slot.rerolls_remaining ?? 0);
      rerollBtn.disabled = left <= 0;
      rerollBtn.textContent = left > 0 ? `重抽（剩 ${left} 次）` : "重抽已用尽";
    }
    updateBuilderStatusBar();
  }

  function bindTalentCardClicks(role = activeTalentRole()) {
    const slot = getTalentSlot(role);
    contentEl.querySelectorAll(".ge-talent-card").forEach(btn => {
      btn.addEventListener("click", () => {
        const sid = btn.dataset.skillId;
        const idx = slot.selectedIds.indexOf(sid);
        if (idx >= 0) {
          slot.selectedIds.splice(idx, 1);
          setError("");
        } else {
          if (slot.selectedIds.length >= slot.max_pick) {
            setError(`固有天赋上限为 ${slot.max_pick} 项。`);
            return;
          }
          setError("");
          slot.selectedIds.push(sid);
        }
        syncTalentSelectionInPlace(role);
      });
    });
  }

  function bindTalentPickerEvents(role = activeTalentRole()) {
    const rerollBtn = document.getElementById("ge-reroll-talents");
    if (rerollBtn) {
      rerollBtn.addEventListener("click", async () => {
        const slot = getTalentSlot(role);
        if (Number(slot.rerolls_remaining ?? 0) <= 0) return;
        rerollBtn.disabled = true;
        const ok = await rollTalents(role, true);
        if (ok) {
          const gridEl = contentEl.querySelector(".ge-talent-grid");
          if (gridEl) {
            gridEl.innerHTML = renderTalentCardsHtml(role);
            bindTalentCardClicks(role);
          }
        }
        syncTalentSelectionInPlace(role);
      });
    }
    bindTalentCardClicks(role);
  }

  /* ==================== Step 2A: 御主灵基档案 ==================== */

  function renderMasterBuilder() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const f = state.masterForm;
    const seals = state.options?.seal_styles || [];
    const backgrounds = state.options?.master_backgrounds || [];
    const br = state.bodyRoll;
    const countOpts = br?.allowed_counts || [];
    const qualOpts = br?.allowed_qualities || [];
    const bodyRerollLeft = Number(br?.rerolls_remaining ?? 0);
    const masterSlot = getTalentSlot("master");

    contentEl.innerHTML = `
      <div class="ge-builder-wrap">
        <div class="ge-panel">
          ${CARD_CORNERS_HTML}
          <div class="ge-panel-head">
            <div class="ge-panel-title-wrap">
              <span class="ge-panel-kicker">MASTER REGISTRATION</span>
              <h3>御主灵基</h3>
            </div>
            <div class="ge-header-seal-preview">${renderMiniSealSvg(state.sealStyle, 44)}</div>
          </div>

          <div class="ge-body-tier-bar" id="ge-body-tier-bar">
            <div class="ge-body-tier-meta">
              <span class="ge-sub-label" style="margin-bottom:2px">BODY &amp; CIRCUIT TIER // 抽定身体级别</span>
              <strong id="ge-body-tier-label">${esc(br?.tier_label || "未抽取")}</strong>
              <small id="ge-body-tier-note">${esc(br?.tier_note || "根据抽到的身体级别决定可选的魔术回路数量与质量。")}</small>
            </div>
            <button type="button" id="ge-reroll-body" class="ge-nav-btn"${bodyRerollLeft <= 0 ? " disabled" : ""}>${bodyRerollLeft > 0 ? `重抽体质（剩 ${bodyRerollLeft} 次）` : "重抽已用尽"}</button>
          </div>

          <div class="ge-form-grid">
            <label class="ge-field">
              <span>真名 *</span>
              <input id="ge-m-name" class="field-input" type="text" maxlength="32" value="${esc(f.true_name)}" placeholder="藤丸立香 / 远坂凛" />
            </label>
            <label class="ge-field">
              <span>御主背景</span>
              <select id="ge-m-bg-select" class="field-input">
                ${backgrounds.map(b => `<option value="${esc(b.id)}"${f.background_id === b.id ? " selected" : ""}>${esc(b.name)}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field">
              <span>家系 / 所属细节</span>
              <input id="ge-m-lineage" class="field-input" type="text" maxlength="40" value="${esc(f.lineage)}" placeholder="时钟塔 / 圣堂教会 / 地方名门" />
            </label>
            <label class="ge-field">
              <span>魔术属性</span>
              <input id="ge-m-element" class="field-input" type="text" maxlength="24" value="${esc(f.element)}" placeholder="火 / 水 / 风 / 地 / 空 / 虚数" />
            </label>
            <label class="ge-field">
              <span>起源</span>
              <input id="ge-m-origin" class="field-input" type="text" maxlength="24" value="${esc(f.origin)}" placeholder="剑 / 静止 / 虚无" />
            </label>
            <label class="ge-field">
              <span>性格阵营</span>
              <select id="ge-m-align" class="field-input">
                ${["秩序·善", "秩序·中庸", "秩序·恶", "中立·善", "中立·中庸", "中立·恶", "混沌·善", "混沌·中庸", "混沌·恶"]
                  .map(a => `<option value="${a}"${f.alignment === a ? " selected" : ""}>${a}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field">
              <span>回路数量（由身体级别限定）</span>
              <select id="ge-m-ccount" class="field-input">
                ${countOpts.map(c => `<option value="${esc(c)}"${f.circuit_count === c ? " selected" : ""}>${esc(c)}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field">
              <span>回路质量（由身体级别限定）</span>
              <select id="ge-m-cqual" class="field-input">
                ${qualOpts.map(q => `<option value="${esc(q)}"${f.circuit_quality === q ? " selected" : ""}>${esc(q)}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field ge-field-full">
              <span>礼装 / 圣遗物</span>
              <input id="ge-m-codes" class="field-input" type="text" maxlength="100" value="${esc(f.mystic_codes)}" placeholder="蓄魔宝石, 护符" />
            </label>
          </div>

          <div class="ge-lore-section">
            <span class="ge-sub-label">DOSSIER // 外貌、性格与背景自述（均选填，AI 将据此展开首幕）</span>
            <div class="ge-form-grid">
              <label class="ge-field">
                <span class="ge-field-label-row"><span>外貌与衣着特征</span><em class="ge-char-count" id="ge-m-app-cnt">${(f.appearance || "").length} / 400</em></span>
                <textarea id="ge-m-app" class="field-input ge-textarea" rows="2" maxlength="400" placeholder="发色瞳色、身高气质、常穿外套或显眼配饰（留空由首幕按背景自然描绘）…">${esc(f.appearance)}</textarea>
              </label>
              <label class="ge-field">
                <span class="ge-field-label-row"><span>性格底色与行事风格</span><em class="ge-char-count" id="ge-m-pers-cnt">${(f.personality || "").length} / 400</em></span>
                <textarea id="ge-m-pers" class="field-input ge-textarea" rows="2" maxlength="400" placeholder="冷静克制 / 护短嘴硬 / 实用主义、口癖或行为习惯…">${esc(f.personality)}</textarea>
              </label>
            </div>
            <label class="ge-field ge-field-full">
              <span class="ge-field-label-row"><span>详细生平、渊源与圣杯愿望</span><em class="ge-char-count" id="ge-m-bg-cnt">${(f.background || "").length} / 2000</em></span>
              <textarea id="ge-m-bg" class="field-input ge-textarea ge-textarea-tall" rows="4" maxlength="2000" placeholder="可自由书写你的成长经历、家族秘辛、为何来到这座城市，以及对圣杯或这场异变的真实执念…">${esc(f.background)}</textarea>
            </label>
            <label class="ge-field ge-field-full">
              <span class="ge-field-label-row"><span>开场自述 / 切入情境（选填 · 打破固定起点）</span><em class="ge-char-count" id="ge-m-hook-cnt">${(f.opening_hook || "").length} / 800</em></span>
              <textarea id="ge-m-hook" class="field-input ge-textarea" rows="3" maxlength="800" placeholder="例如：刚乘晚班电车抵达冬木新都酒店办入住，深夜听见窗外灵脉震颤；或在港口旧仓库独自检查祖传圣遗物时手背骤然发烫…">${esc(f.opening_hook)}</textarea>
            </label>
          </div>

          <div class="ge-seal-picker-block">
            <span class="ge-sub-label">COMMAND SEAL // 令咒刻印</span>
            <div class="ge-seal-grid">
              ${seals.map(s => {
                const def = COMMAND_SEAL_STYLES[s.id];
                const isSel = state.sealStyle === s.id;
                return `
                  <button type="button" class="ge-seal-option${isSel ? " selected" : ""}" data-seal-style="${esc(s.id)}">
                    <div class="ge-seal-pedestal">
                      <div class="ge-seal-ring" aria-hidden="true"></div>
                      <div class="ge-seal-thumb">${renderMiniSealSvg(s.id, 58)}</div>
                    </div>
                    <strong>${esc(s.name)}</strong>
                    <small>${esc(def?.codeName || s.id.toUpperCase())}</small>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        ${renderTalentPickerHtml("master")}

        <div class="ge-action-bar">
          <span class="ge-action-status">SKILLS ${masterSlot.selectedIds.length}/${masterSlot.max_pick} · SEAL ${esc((COMMAND_SEAL_STYLES[state.sealStyle]?.codeName || state.sealStyle).toUpperCase())}</span>
          <button type="button" id="ge-master-next" class="ge-btn-primary">WORLDLINE · 世界观 →</button>
        </div>
      </div>
    `;

    const bindInput = (id, key, cntId = null, maxLen = 0) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", () => {
          state.masterForm[key] = el.value;
          if (cntId) {
            const cntEl = document.getElementById(cntId);
            if (cntEl) cntEl.textContent = `${el.value.length} / ${maxLen}`;
          }
        });
      }
    };
    bindInput("ge-m-name", "true_name");
    bindInput("ge-m-lineage", "lineage");
    bindInput("ge-m-element", "element");
    bindInput("ge-m-origin", "origin");
    bindInput("ge-m-align", "alignment");
    bindInput("ge-m-codes", "mystic_codes");
    bindInput("ge-m-app", "appearance", "ge-m-app-cnt", 400);
    bindInput("ge-m-pers", "personality", "ge-m-pers-cnt", 400);
    bindInput("ge-m-bg", "background", "ge-m-bg-cnt", 2000);
    bindInput("ge-m-hook", "opening_hook", "ge-m-hook-cnt", 800);

    const bgSel = document.getElementById("ge-m-bg-select");
    if (bgSel) {
      bgSel.addEventListener("change", () => {
        state.masterForm.background_id = bgSel.value;
        const found = backgrounds.find(b => b.id === bgSel.value);
        if (found && found.lineage_default) {
          state.masterForm.lineage = found.lineage_default;
          const linEl = document.getElementById("ge-m-lineage");
          if (linEl) linEl.value = found.lineage_default;
        }
      });
    }

    const cCountSel = document.getElementById("ge-m-ccount");
    const cQualSel = document.getElementById("ge-m-cqual");
    if (cCountSel) cCountSel.addEventListener("change", () => { state.masterForm.circuit_count = cCountSel.value; });
    if (cQualSel) cQualSel.addEventListener("change", () => { state.masterForm.circuit_quality = cQualSel.value; });

    const rerollBodyBtn = document.getElementById("ge-reroll-body");
    if (rerollBodyBtn) {
      rerollBodyBtn.addEventListener("click", async () => {
        if (Number(state.bodyRoll?.rerolls_remaining ?? 0) <= 0) return;
        rerollBodyBtn.disabled = true;
        const ok = await rollMasterBody(true);
        const cur = state.bodyRoll;
        if (ok && cur) {
          const lbl = document.getElementById("ge-body-tier-label");
          const note = document.getElementById("ge-body-tier-note");
          if (lbl) lbl.textContent = cur.tier_label || "";
          if (note) note.textContent = cur.tier_note || "";
          if (cCountSel) {
            cCountSel.innerHTML = (cur.allowed_counts || []).map(c => `<option value="${esc(c)}"${f.circuit_count === c ? " selected" : ""}>${esc(c)}</option>`).join("");
          }
          if (cQualSel) {
            cQualSel.innerHTML = (cur.allowed_qualities || []).map(q => `<option value="${esc(q)}"${f.circuit_quality === q ? " selected" : ""}>${esc(q)}</option>`).join("");
          }
        }
        const left = Number(state.bodyRoll?.rerolls_remaining ?? 0);
        rerollBodyBtn.disabled = left <= 0;
        rerollBodyBtn.textContent = left > 0 ? `重抽体质（剩 ${left} 次）` : "重抽已用尽";
      });
    }

    contentEl.querySelectorAll(".ge-seal-option").forEach(btn => {
      btn.addEventListener("click", () => {
        state.sealStyle = btn.dataset.sealStyle;
        contentEl.querySelectorAll(".ge-seal-option").forEach(other => {
          other.classList.toggle("selected", other.dataset.sealStyle === state.sealStyle);
        });
        const previewEl = contentEl.querySelector(".ge-header-seal-preview");
        if (previewEl) previewEl.innerHTML = renderMiniSealSvg(state.sealStyle, 44);
        updateBuilderStatusBar();
      });
    });

    bindTalentPickerEvents("master");

    document.getElementById("ge-master-next").addEventListener("click", async () => {
      if (!state.masterForm.true_name.trim()) {
        setError("请填写御主真名。");
        return;
      }
      const slot = getTalentSlot("master");
      if (slot.selectedIds.length !== slot.max_pick) {
        setError(`请选满 ${slot.max_pick} 项固有天赋。`);
        return;
      }
      setError("");
      const vRes = await fetch("/api/genesis/validate_build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "master",
          draft_id: state.draftId,
          background_id: state.masterForm.background_id,
          body_roll_id: state.bodyRoll?.body_roll_id || null,
          circuit_count: state.masterForm.circuit_count,
          circuit_quality: state.masterForm.circuit_quality,
          roll_id: slot.roll_id,
          selected_skill_ids: slot.selectedIds
        })
      });
      const vData = await vRes.json();
      if (!vData.ok) {
        setError(`御主灵基校验未通过：${(vData.errors || []).join("；")}`);
        return;
      }
      state.step = "world";
      render();
    });
  }

  /* ==================== Step 2B: 从者圣肖像构筑 ==================== */

  function renderServantBuilder() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const sf = state.servantForm;
    const budget = state.servantPool?.total_points || 21;
    const spent = computeServantSpent();
    const remain = budget - spent;
    const budgetPct = Math.min(100, Math.max(0, Math.round((spent / Math.max(1, budget)) * 100)));
    const classList = sf.allow_extra ? [...STANDARD_CLASSES, ...EXTRA_CLASSES] : STANDARD_CLASSES;

    contentEl.innerHTML = `
      <div class="ge-builder-wrap">
        <div class="ge-panel">
          ${CARD_CORNERS_HTML}
          <div class="ge-panel-head">
            <div class="ge-servant-head-left">
              <div id="ge-servant-crest-slot" class="ge-crest-medallion">${renderClassCrestSvg(sf.class_name, 48)}</div>
              <div class="ge-panel-title-wrap">
                <span id="ge-servant-class-tag" class="ge-panel-kicker">CLASS // ${esc(sf.class_name.toUpperCase())}</span>
                <h3>英灵灵基</h3>
              </div>
            </div>
            <div class="ge-panel-tools">
              <div class="ge-budget-pill${remain < 0 ? " is-over" : ""}">
                <span class="ge-budget-tier">${esc(state.servantPool?.tier_label || "英灵资质")}</span>
                <strong>${spent} / ${budget} PT</strong>
                <div class="ge-budget-track"><div class="ge-budget-fill" style="width:${budgetPct}%"></div></div>
              </div>
              <button type="button" id="ge-reroll-points" class="ge-nav-btn">重抽灵基</button>
            </div>
          </div>

          <div class="ge-form-grid">
            <label class="ge-field">
              <span>真名 / 代号 *</span>
              <input id="ge-s-name" class="field-input" type="text" maxlength="36" value="${esc(sf.true_name)}" placeholder="英灵真名" />
            </label>
            <label class="ge-field">
              <span>职阶</span>
              <select id="ge-s-class" class="field-input">
                ${classList.map(c => `<option value="${c}"${sf.class_name === c ? " selected" : ""}>${c}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field">
              <span>阵营</span>
              <select id="ge-s-align" class="field-input">
                ${["秩序·善", "秩序·中庸", "秩序·恶", "中立·善", "中立·中庸", "中立·恶", "混沌·善", "混沌·中庸", "混沌·恶"]
                  .map(a => `<option value="${a}"${sf.alignment === a ? " selected" : ""}>${a}</option>`).join("")}
              </select>
            </label>
            <label class="ge-field">
              <span>隐藏属性</span>
              <select id="ge-s-attr" class="field-input">
                ${["天", "地", "人", "星", "兽"].map(a => `<option value="${a}"${sf.attribute === a ? " selected" : ""}>${a}</option>`).join("")}
              </select>
            </label>
          </div>

          <div class="ge-stats-allocator">
            <span class="ge-sub-label">PARAMETERS // 六维参数</span>
            <div class="ge-stats-grid">
              ${STAT_KEYS.map(k => {
                const rk = sf.stats[k] || "C";
                const pct = STAT_PCT[rk] || 50;
                return `
                  <label class="ge-stat-box">
                    <div class="ge-stat-head">
                      <span>${k} · ${STAT_LABELS[k]}</span>
                      <strong>${rk}</strong>
                    </div>
                    <div class="ge-stat-bar"><div class="ge-stat-fill" style="width:${pct}%"></div></div>
                    <select class="field-input ge-stat-select" data-stat-key="${k}">
                      ${Object.entries(STAT_COSTS).map(([r, cost]) => `<option value="${r}"${rk === r ? " selected" : ""}>${r} (${cost})</option>`).join("")}
                    </select>
                  </label>
                `;
              }).join("")}
            </div>
          </div>

          <div class="ge-np-section">
            <span class="ge-sub-label">NOBLE PHANTASM // 宝具铭刻</span>
            <div class="ge-form-grid">
              <label class="ge-field">
                <span>宝具真名 *</span>
                <input id="ge-s-np-name" class="field-input" type="text" maxlength="40" value="${esc(sf.np_name)}" placeholder="誓约胜利之剑" />
              </label>
              <label class="ge-field">
                <span>等级</span>
                <select id="ge-s-np-rank" class="field-input">
                  ${["E", "D", "C", "B", "A", "A+"].map(r => `<option value="${r}"${sf.np_rank === r ? " selected" : ""}>${r}</option>`).join("")}
                </select>
              </label>
              <label class="ge-field">
                <span>种别</span>
                <input id="ge-s-np-kind" class="field-input" type="text" maxlength="20" value="${esc(sf.np_kind)}" placeholder="对人宝具 / 对军宝具 / 结界宝具" />
              </label>
              <label class="ge-field">
                <span>外文真名 / RUBY</span>
                <input id="ge-s-np-ruby" class="field-input" type="text" maxlength="48" value="${esc(sf.np_ruby)}" placeholder="EXCALIBUR" />
              </label>
            </div>
            <label class="ge-field ge-field-full">
              <span class="ge-field-label-row"><span>宝具效果与代价</span><em class="ge-char-count" id="ge-s-np-cnt">${(sf.np_concept || "").length} / 800</em></span>
              <textarea id="ge-s-np-concept" class="field-input ge-textarea" rows="3" maxlength="800" placeholder="宝具的解放概念、发动条件与魔力/因果代价…">${esc(sf.np_concept)}</textarea>
            </label>
          </div>

          <div class="ge-lore-section">
            <span class="ge-sub-label">SAINT GRAPH LORE // 外貌、性格、生平与现界契机（均选填）</span>
            <div class="ge-form-grid">
              <label class="ge-field">
                <span class="ge-field-label-row"><span>外貌与现界装束</span><em class="ge-char-count" id="ge-s-app-cnt">${(sf.appearance || "").length} / 400</em></span>
                <textarea id="ge-s-app" class="field-input ge-textarea" rows="2" maxlength="400" placeholder="身姿特征、甲胄/礼服/便服细节、武器质感（留空由首幕结合传说描绘）…">${esc(sf.appearance)}</textarea>
              </label>
              <label class="ge-field">
                <span class="ge-field-label-row"><span>性格底色、口吻与执念</span><em class="ge-char-count" id="ge-s-pers-cnt">${(sf.personality || "").length} / 400</em></span>
                <textarea id="ge-s-pers" class="field-input ge-textarea" rows="2" maxlength="400" placeholder="自称与说话口吻、对御主与圣杯的态度、生前未竟的执念或弱点…">${esc(sf.personality)}</textarea>
              </label>
            </div>
            <label class="ge-field ge-field-full">
              <span class="ge-field-label-row"><span>生平传说与历史出处</span><em class="ge-char-count" id="ge-s-origin-cnt">${(sf.historical_origin || "").length} / 2000</em></span>
              <textarea id="ge-s-origin" class="field-input ge-textarea ge-textarea-tall" rows="4" maxlength="2000" placeholder="所属时代、神话或史实原型、生平功业与终局、因何被铭刻于英灵座…">${esc(sf.historical_origin)}</textarea>
            </label>
            <label class="ge-field ge-field-full">
              <span class="ge-field-label-row"><span>现界契机 / 期望御主与开场情境（选填 · 打破固定起点）</span><em class="ge-char-count" id="ge-s-hook-cnt">${(sf.opening_hook || "").length} / 800</em></span>
              <textarea id="ge-s-hook" class="field-input ge-textarea" rows="3" maxlength="800" placeholder="例如：在港口废弃仓库被一名濒死的野路子魔术师以残缺咒文唤出；或独自响应灵脉暴动提前现界于圆藏山麓…">${esc(sf.opening_hook)}</textarea>
            </label>
          </div>
        </div>

        ${renderTalentPickerHtml("servant")}

        <div class="ge-action-bar">
          <span class="ge-action-status">PARAMS ${spent}/${budget} · SKILLS ${getTalentSlot("servant").selectedIds.length}/${getTalentSlot("servant").max_pick}${getTalentSlot("servant").max_pick - getTalentSlot("servant").selectedIds.length > 0 ? `（AI 补写 ${getTalentSlot("servant").max_pick - getTalentSlot("servant").selectedIds.length} 项）` : ""}</span>
          <button type="button" id="ge-servant-next" class="ge-btn-primary">WORLDLINE · 世界观 →</button>
        </div>
      </div>
    `;

    document.getElementById("ge-reroll-points").addEventListener("click", async () => {
      await rollServantPoints();
      render();
    });

    const bind = (id, key, cntId = null, maxLen = 0) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", () => {
          state.servantForm[key] = el.value;
          if (cntId) {
            const cntEl = document.getElementById(cntId);
            if (cntEl) cntEl.textContent = `${el.value.length} / ${maxLen}`;
          }
        });
      }
    };
    bind("ge-s-name", "true_name");
    bind("ge-s-align", "alignment");
    bind("ge-s-attr", "attribute");
    bind("ge-s-np-name", "np_name");
    bind("ge-s-np-rank", "np_rank");
    bind("ge-s-np-kind", "np_kind");
    bind("ge-s-np-ruby", "np_ruby");
    bind("ge-s-np-concept", "np_concept", "ge-s-np-cnt", 800);
    bind("ge-s-app", "appearance", "ge-s-app-cnt", 400);
    bind("ge-s-pers", "personality", "ge-s-pers-cnt", 400);
    bind("ge-s-origin", "historical_origin", "ge-s-origin-cnt", 2000);
    bind("ge-s-hook", "opening_hook", "ge-s-hook-cnt", 800);

    const classEl = document.getElementById("ge-s-class");
    if (classEl) {
      classEl.addEventListener("change", () => {
        state.servantForm.class_name = classEl.value;
        const crestSlot = document.getElementById("ge-servant-crest-slot");
        const classTag = document.getElementById("ge-servant-class-tag");
        if (crestSlot) crestSlot.innerHTML = renderClassCrestSvg(classEl.value, 48);
        if (classTag) classTag.textContent = `CLASS // ${classEl.value.toUpperCase()}`;
      });
    }

    contentEl.querySelectorAll(".ge-stat-select").forEach(sel => {
      sel.addEventListener("change", () => {
        const key = sel.dataset.statKey;
        const rk = sel.value;
        state.servantForm.stats[key] = rk;
        const boxEl = sel.closest(".ge-stat-box");
        if (boxEl) {
          const valEl = boxEl.querySelector(".ge-stat-head strong");
          const fillEl = boxEl.querySelector(".ge-stat-fill");
          if (valEl) valEl.textContent = rk;
          if (fillEl) fillEl.style.width = `${STAT_PCT[rk] || 50}%`;
        }
        const curBudget = state.servantPool?.total_points || 21;
        const curSpent = computeServantSpent();
        const curRemain = curBudget - curSpent;
        const curPct = Math.min(100, Math.max(0, Math.round((curSpent / Math.max(1, curBudget)) * 100)));
        const pillEl = contentEl.querySelector(".ge-budget-pill");
        if (pillEl) {
          pillEl.classList.toggle("is-over", curRemain < 0);
          const strongEl = pillEl.querySelector("strong");
          const fillEl = pillEl.querySelector(".ge-budget-fill");
          if (strongEl) strongEl.textContent = `${curSpent} / ${curBudget} PT`;
          if (fillEl) fillEl.style.width = `${curPct}%`;
        }
        updateBuilderStatusBar();
      });
    });

    bindTalentPickerEvents("servant");

    document.getElementById("ge-servant-next").addEventListener("click", async () => {
      if (!sf.true_name.trim() || !sf.np_name.trim()) {
        setError("请填写英灵真名与主宝具真名。");
        return;
      }
      const slot = getTalentSlot("servant");
      setError("");
      const vRes = await fetch("/api/genesis/validate_build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "servant",
          draft_id: state.draftId,
          pool_id: state.servantPool?.pool_id || null,
          class_name: sf.class_name,
          stats: sf.stats,
          noble_phantasms: [{ name: sf.np_name, ruby: sf.np_ruby, rank: sf.np_rank, kind: sf.np_kind, concept: sf.np_concept }],
          roll_id: slot.roll_id,
          selected_skill_ids: slot.selectedIds,
          max_skills: slot.max_pick,
          allow_extra_classes: sf.allow_extra
        })
      });
      const vData = await vRes.json();
      if (!vData.ok) {
        setError(`灵基校验未通过：${(vData.errors || []).join("；")}`);
        return;
      }
      state.step = "world";
      render();
    });
  }

  /* ==================== Step 2C: 历代继承档案 ==================== */

  async function loadInheritEligibility(archiveId, mode) {
    state.selectedArchiveId = archiveId;
    state.inheritSubMode = mode;
    state.startMode = mode === "servant" ? "inherit_servant" : "inherit_master";
    const res = await fetch(`/api/legacy/archives/${encodeURIComponent(archiveId)}/scenarios?mode=${encodeURIComponent(mode)}`);
    if (res.ok) {
      state.inheritEligibility = await res.json();
      state.cocAllocations = {};
      if (mode === "master") {
        (state.inheritEligibility.coc_categories || []).forEach(c => {
          state.cocAllocations[c.id] = 0;
        });
      }
      const firstSc = (state.inheritEligibility.eligible_scenarios || [])[0];
      if (firstSc) state.selectedScenarioId = firstSc.scenario_id;
    }
  }

  function renderInheritBuilder() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const archives = state.options?.legacy_archives || [];

    if (!archives.length) {
      contentEl.innerHTML = `
        <div class="ge-builder-wrap">
          <div class="ge-panel ge-empty-panel">
            ${CARD_CORNERS_HTML}
            <div class="ge-grail-crest">${HOLY_GRAIL_CREST_SVG}</div>
            <span class="ge-panel-kicker">CHRONICLE VAULT</span>
            <h3>NO ARCHIVES</h3>
            <div style="margin-top: 22px; display: flex; gap: 12px; justify-content: center;">
              <button type="button" id="ge-goto-master" class="ge-btn-primary">MASTER · 御主开局</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById("ge-goto-master").addEventListener("click", async () => {
        state.startMode = "master";
        if (!state.bodyRoll) await rollMasterBody(false);
        if (!state.talentRolls.master.options.length) await rollTalents("master", false);
        state.step = "master";
        render();
      });
      return;
    }

    const activeArc = archives.find(a => a.archive_id === state.selectedArchiveId) || archives[0];
    const elig = state.inheritEligibility;
    const cocBudget = elig?.coc_point_budget || 0;
    const cocSpent = Object.values(state.cocAllocations).reduce((a, b) => a + Number(b || 0), 0);
    const cocRemain = cocBudget - cocSpent;

    contentEl.innerHTML = `
      <div class="ge-builder-wrap">
        <div class="ge-panel">
          ${CARD_CORNERS_HTML}
          <div class="ge-panel-head">
            <div class="ge-panel-title-wrap">
              <span class="ge-panel-kicker">LEGACY CHRONICLE</span>
              <h3>历代档案</h3>
            </div>
            <div class="ge-inherit-switch">
              <button type="button" class="cfg-preset-btn${state.inheritSubMode === "master" ? " active" : ""}" data-inh-mode="master">MASTER · 御主续行</button>
              <button type="button" class="cfg-preset-btn${state.inheritSubMode === "servant" ? " active" : ""}" data-inh-mode="servant">SERVANT · 英灵受召</button>
            </div>
          </div>

          <div class="ge-archive-list">
            ${archives.map(a => `
              <button type="button" class="ge-archive-card${activeArc.archive_id === a.archive_id ? " selected" : ""}" data-arc-id="${esc(a.archive_id)}">
                <div class="ge-archive-head">
                  <strong>${esc(a.ending_title || a.master_name)}</strong>
                  <span class="ge-rank-badge">${esc(a.master_name)} · AD ${esc(a.latest_timeline_year)}</span>
                </div>
                <p class="ge-archive-sum">${esc(a.final_summary || "")}</p>
                <div class="ge-tag-row">
                  ${(a.fgo_tags || []).map(t => `<span class="ge-mini-tag">${esc(t)}</span>`).join("")}
                  ${a.heroic_spirit_eligible ? `<span class="ge-mini-tag is-accent">HEROIC SPIRIT</span>` : ""}
                </div>
              </button>
            `).join("")}
          </div>
        </div>

        ${elig && state.inheritSubMode === "master" ? `
          <div class="ge-panel">
            ${CARD_CORNERS_HTML}
            <div class="ge-panel-head">
              <div class="ge-panel-title-wrap">
                <span class="ge-panel-kicker">EXPERIENCE ALLOCATION</span>
                <h3>历练加点</h3>
              </div>
              <span class="ge-counter-chip">${cocRemain} / ${cocBudget} PT</span>
            </div>
            <div class="ge-coc-grid">
              ${(elig.coc_categories || []).map(cat => {
                const add = Number(state.cocAllocations[cat.id] || 0);
                const val = cat.base + add;
                return `
                  <div class="ge-coc-row">
                    <div class="ge-coc-info">
                      <strong>${esc(cat.name)}</strong>
                      <div class="ge-stat-bar"><div class="ge-stat-fill" style="width:${Math.min(100, val)}%"></div></div>
                    </div>
                    <div class="ge-coc-ctrl">
                      <button type="button" class="cfg-step-btn" data-coc-id="${esc(cat.id)}" data-coc-delta="-5">−</button>
                      <span class="ge-coc-val">${val}%</span>
                      <button type="button" class="cfg-step-btn" data-coc-id="${esc(cat.id)}" data-coc-delta="5">+</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        ` : ""}

        ${elig && state.inheritSubMode === "servant" && elig.servant_draft ? `
          <div class="ge-panel">
            ${CARD_CORNERS_HTML}
            <div class="ge-panel-head">
              <div class="ge-servant-head-left">
                <div class="ge-crest-medallion">${renderClassCrestSvg(elig.servant_draft.class_name, 44)}</div>
                <div class="ge-panel-title-wrap">
                  <span class="ge-panel-kicker">THRONE OF HEROES</span>
                  <h3>${esc(elig.servant_draft.true_name)}</h3>
                </div>
              </div>
              <span class="ge-rank-badge">${esc(elig.servant_draft.class_name)}</span>
            </div>
            <p class="ge-archive-sum">${esc(elig.servant_draft.historical_origin || "")}</p>
          </div>
        ` : ""}

        <div class="ge-panel">
          ${CARD_CORNERS_HTML}
          <label class="ge-field ge-field-full">
            <span class="ge-field-label-row"><span>本世界线切入情境（选填）</span><em class="ge-char-count" id="ge-inh-hook-cnt">${(state.inheritOpeningHook || "").length} / 600</em></span>
            <textarea id="ge-inh-hook" class="field-input ge-textarea" rows="2" maxlength="600" placeholder="说明这位历战者/英灵如何抵达或被召入新的世界线…">${esc(state.inheritOpeningHook)}</textarea>
          </label>
        </div>

        <div class="ge-action-bar">
          <span class="ge-action-status">WORLDLINES ${(elig?.eligible_scenarios || []).length}</span>
          <button type="button" id="ge-inherit-next" class="ge-btn-primary"${!(elig?.eligible_scenarios || []).length ? " disabled" : ""}>WORLDLINE · 世界观 →</button>
        </div>
      </div>
    `;

    if (!state.inheritEligibility || state.selectedArchiveId !== activeArc.archive_id) {
      loadInheritEligibility(activeArc.archive_id, state.inheritSubMode).then(() => render());
      return;
    }

    contentEl.querySelectorAll(".ge-archive-card").forEach(btn => {
      btn.addEventListener("click", async () => {
        await loadInheritEligibility(btn.dataset.arcId, state.inheritSubMode);
        render();
      });
    });

    contentEl.querySelectorAll("[data-inh-mode]").forEach(btn => {
      btn.addEventListener("click", async () => {
        await loadInheritEligibility(activeArc.archive_id, btn.dataset.inhMode);
        render();
      });
    });

    contentEl.querySelectorAll("[data-coc-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        const cid = btn.dataset.cocId;
        const delta = Number(btn.dataset.cocDelta);
        const cat = (elig.coc_categories || []).find(c => c.id === cid);
        if (!cat) return;
        const curSpent = Object.values(state.cocAllocations).reduce((a, b) => a + Number(b || 0), 0);
        const curRemain = cocBudget - curSpent;
        const curAdd = Number(state.cocAllocations[cid] || 0);
        const nextAdd = curAdd + delta;
        if (nextAdd < 0) return;
        if (cat.base + nextAdd > cat.cap) return;
        if (delta > 0 && curRemain < delta) return;
        state.cocAllocations[cid] = nextAdd;
        const nextVal = cat.base + nextAdd;
        const nextRemain = curRemain - delta;
        const rowEl = btn.closest(".ge-coc-row");
        if (rowEl) {
          const valEl = rowEl.querySelector(".ge-coc-val");
          const fillEl = rowEl.querySelector(".ge-stat-fill");
          if (valEl) valEl.textContent = `${nextVal}%`;
          if (fillEl) fillEl.style.width = `${Math.min(100, nextVal)}%`;
        }
        const chipEl = contentEl.querySelector(".ge-coc-grid")?.closest(".ge-panel")?.querySelector(".ge-counter-chip");
        if (chipEl) chipEl.textContent = `${nextRemain} / ${cocBudget} PT`;
      });
    });

    const inhHookEl = document.getElementById("ge-inh-hook");
    if (inhHookEl) {
      inhHookEl.addEventListener("input", () => {
        state.inheritOpeningHook = inhHookEl.value;
        const cntEl = document.getElementById("ge-inh-hook-cnt");
        if (cntEl) cntEl.textContent = `${inhHookEl.value.length} / 600`;
      });
    }

    const nextBtn = document.getElementById("ge-inherit-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        state.step = "world";
        render();
      });
    }
  }

  /* ==================== Step 3: 3D 垂直滚轮封面流（Drum Cover Flow）+ 虚化遮罩 ==================== */

  let drumWheelLockUntil = 0;
  let drumKeyHandler = null;

  function signedCircularOffset(idx, activeIdx, total) {
    if (total <= 1) return 0;
    let diff = idx - activeIdx;
    const half = total / 2;
    while (diff > half) diff -= total;
    while (diff <= -half) diff += total;
    return diff;
  }

  function applyDrumCardTransforms(cards, activeIdx) {
    const total = cards.length;
    cards.forEach((card, idx) => {
      const diff = signedCircularOffset(idx, activeIdx, total);
      card.classList.remove("active", "is-prev", "is-next");

      if (diff === 0) {
        card.classList.add("active");
        card.style.transform = "translate3d(0px, 0px, 0px) rotateX(0deg) scale(1)";
        card.style.opacity = "1";
        card.style.zIndex = "30";
        card.style.pointerEvents = "auto";
      } else if (diff === -1) {
        card.classList.add("is-prev");
        card.style.transform = "translate3d(0px, -196px, -84px) rotateX(44deg) scale(0.92)";
        card.style.opacity = "0.80";
        card.style.zIndex = "20";
        card.style.pointerEvents = "auto";
      } else if (diff === 1) {
        card.classList.add("is-next");
        card.style.transform = "translate3d(0px, 196px, -84px) rotateX(-44deg) scale(0.92)";
        card.style.opacity = "0.80";
        card.style.zIndex = "20";
        card.style.pointerEvents = "auto";
      } else if (diff < -1) {
        card.style.transform = "translate3d(0px, -280px, -240px) rotateX(78deg) scale(0.74)";
        card.style.opacity = "0";
        card.style.zIndex = "10";
        card.style.pointerEvents = "none";
      } else {
        card.style.transform = "translate3d(0px, 280px, -240px) rotateX(-78deg) scale(0.74)";
        card.style.opacity = "0";
        card.style.zIndex = "10";
        card.style.pointerEvents = "none";
      }
    });
  }

  function renderWorldFilmstrip() {
    const allScenarios = state.options?.scenarios || [];
    if (drumKeyHandler) {
      window.removeEventListener("keydown", drumKeyHandler);
      drumKeyHandler = null;
    }

    const allowedSet = (state.startMode === "inherit_master" || state.startMode === "inherit_servant")
      ? new Set((state.inheritEligibility?.eligible_scenarios || []).map(s => s.scenario_id))
      : null;

    let activeIdx = allScenarios.findIndex(s => s.scenario_id === state.selectedScenarioId);
    if (activeIdx < 0) {
      activeIdx = Math.max(0, allScenarios.findIndex(s => !allowedSet || allowedSet.has(s.scenario_id)));
    }
    let selected = allScenarios[activeIdx];
    if (selected) state.selectedScenarioId = selected.scenario_id;

    bgLayerEl.dataset.world = selected?.scenario_id || "";
    setBackdropImage(getWorldBackdropUrl(selected?.scenario_id));

    const total = allScenarios.length;
    const isSelectedAllowed = selected ? (!allowedSet || allowedSet.has(selected.scenario_id)) : false;
    const fmtNum = (n) => String(n).padStart(2, "0");

    function canShowSummonFor(sc) {
      return Boolean(sc?.supports_servants && state.startMode !== "servant" && state.startMode !== "inherit_servant");
    }

    function renderTimeAnchorOptionsHtml(sc) {
      const anchors = Array.isArray(sc?.time_anchors) && sc.time_anchors.length
        ? sc.time_anchors
        : [{ id: "auto", label: "交由 AI 依背景切入" }, { id: "custom", label: "自定义天数与时段…" }];
      const curId = anchors.some(a => a.id === state.selectedTimeAnchorId) ? state.selectedTimeAnchorId : "auto";
      state.selectedTimeAnchorId = curId;
      return anchors.map(a => `<option value="${esc(a.id)}"${curId === a.id ? " selected" : ""}>${esc(a.label)}</option>`).join("");
    }

    function renderLocationOptionsHtml(sc) {
      const locs = Array.isArray(sc?.locations) ? sc.locations : [];
      const curLoc = state.selectedStartLocation === "auto" || locs.some(l => l.id === state.selectedStartLocation)
        ? state.selectedStartLocation
        : "auto";
      state.selectedStartLocation = curLoc;
      return [
        `<option value="auto"${curLoc === "auto" ? " selected" : ""}>交由 AI 依背景决定（推荐）</option>`,
        ...locs.map(l => `<option value="${esc(l.id)}"${curLoc === l.id ? " selected" : ""}>${esc(l.name)}</option>`)
      ].join("");
    }

    function renderSummonSlotHtml(sc) {
      const showSummon = canShowSummonFor(sc);
      if (!showSummon) {
        return `<div class="ge-summon-spacer" aria-hidden="true"></div>`;
      }
      if (state.seatMode === "canon") {
        return `
          <div class="ge-summon-empty">
            <span class="ge-summon-empty-diamond" aria-hidden="true"></span>
            <strong>CANON ROSTER</strong>
            <span>沿用原作参战从者阵容，无需额外召唤</span>
          </div>
        `;
      }
      const curRoster = sc?.replaceable_roster || [];
      return `
        ${state.seatMode === "replace" && curRoster.length ? `
          <label class="ge-field ge-replace-field">
            <span>顶替目标</span>
            <select id="ge-replace-target" class="field-input">
              <option value="">-- 选择席位 --</option>
              ${curRoster.map(r => `<option value="${esc(r.char_id)}"${state.replaceTargetId === r.char_id ? " selected" : ""}>[${r.kind === "servant" ? r.slot.toUpperCase() : "MASTER"}] ${esc(r.name)}</option>`).join("")}
            </select>
          </label>
        ` : ""}

        <div class="ge-summon-box">
          <div class="ge-summon-circle-bg" aria-hidden="true">
            <img src="${ASSET_BASE}/fate_summon_circle.jpg" alt="" />
          </div>
          <div class="ge-summon-inner">
            <div class="ge-summon-head">
              <span class="ge-sub-label" style="margin-bottom:0">SUMMONING RITUAL // 英灵召唤</span>
              <div class="ge-summon-head-actions">
                ${state.summonResult?.ok ? `<button type="button" id="ge-clear-summon" class="ge-summon-clear">暂不召唤</button>` : ""}
                <button type="button" id="ge-do-summon" class="ge-summon-trigger">${state.summonResult?.ok ? "❖ 重新召唤" : "❖ 召唤英灵"}</button>
              </div>
            </div>
            <div class="ge-form-grid">
              <label class="ge-field">
                <span>职阶</span>
                <select id="ge-summon-class" class="field-input">
                  <option value="">随机七职阶</option>
                  ${STANDARD_CLASSES.map(c => `<option value="${c}"${state.summonClass === c ? " selected" : ""}>${c}</option>`).join("")}
                </select>
              </label>
              <label class="ge-field">
                <span>圣遗物</span>
                <input id="ge-summon-catalyst" class="field-input" type="text" maxlength="60" value="${esc(state.summonCatalyst)}" placeholder="圆桌 / 凯尔特 / 圣剑" />
              </label>
            </div>
            <p class="ge-summon-defer-note">可不在此召唤，进入局内后再选择召唤</p>

            ${state.summonResult?.ok ? `
              <div class="ge-summon-result">
                <div class="ge-summon-res-crest">${renderClassCrestSvg(state.summonResult.servant.class_name, 42)}</div>
                <div class="ge-summon-res-body">
                  <div class="ge-summon-res-head">
                    <strong>${esc(state.summonResult.servant.true_name)}</strong>
                    <span class="ge-rank-badge">${esc(state.summonResult.servant.class_name)}</span>
                  </div>
                  <div class="ge-tag-row">
                    ${(state.summonResult.match_reasons || []).map(r => `<span class="ge-mini-tag">${esc(r)}</span>`).join("")}
                    ${!(state.summonResult.facet_options?.length > 1) ? `<span class="ge-mini-tag is-accent">${esc(state.summonResult.active_facet || "default")}</span>` : ""}
                  </div>
                  ${state.summonResult.facet_options?.length > 1 ? `
                    <div class="ge-facet-list">
                      ${state.summonResult.facet_options.map(fo => `
                        <label class="ge-facet-item${state.selectedSummonFacet === fo.facet_id ? " selected" : ""}">
                          <input type="radio" name="ge-facet-pick" value="${esc(fo.facet_id)}"${state.selectedSummonFacet === fo.facet_id ? " checked" : ""} />
                          <div>
                            <strong>${esc(fo.facet_id)}</strong>
                            <small>${esc(cleanPreview(fo.preview))}</small>
                          </div>
                        </label>
                      `).join("")}
                    </div>
                  ` : ""}
                </div>
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }

    const showSummonControls = canShowSummonFor(selected);

    contentEl.innerHTML = `
      <div class="ge-drum-layout">
        <!-- 左侧：虚化世界之上的固定尺寸遮罩信息区（切换任何世界线零高度跳动） -->
        <section class="ge-drum-info">
          ${selected ? `
            <div class="ge-drum-info-top">
              <span class="ge-drum-eyebrow">WORLDLINE // ARCHIVE</span>
              <span class="ge-era-stamp" id="ge-drum-era">AD ${esc(selected.timeline_year)}</span>
            </div>

            <div class="ge-drum-heading-block" id="ge-drum-heading">
              <div class="ge-drum-title-row">
                <h2 class="ge-drum-title" id="ge-drum-title">${esc(selected.title)}</h2>
                <span class="ge-drum-sub" id="ge-drum-sub">${esc(selected.subtitle)}</span>
              </div>
              <p class="ge-drum-desc" id="ge-drum-desc">${esc(selected.description || "")}</p>
            </div>

            <div class="ge-drum-specs" id="ge-drum-specs">
              <div class="ge-drum-spec-row"><span>坐标节点</span><strong>${selected.locations_count}</strong></div>
              <div class="ge-drum-spec-row"><span>世界书条目</span><strong>${selected.worldbook_count}</strong></div>
              <div class="ge-drum-spec-row"><span>人物档案</span><strong>${selected.cast_count}</strong></div>
              <div class="ge-drum-spec-row"><span>世界线状态</span><strong class="${isSelectedAllowed ? (selected.ready ? "is-ready" : "") : "is-locked"}">${!isSelectedAllowed ? "时间线锁定" : (selected.ready ? "READY" : "WIP")}</strong></div>
            </div>

            <div class="ge-drum-stepper">
              <button type="button" id="ge-drum-prev" class="ge-drum-arrow" aria-label="上一个世界观">↑</button>
              <button type="button" id="ge-drum-next" class="ge-drum-arrow" aria-label="下一个世界观">↓</button>
              <span class="ge-drum-counter" id="ge-drum-counter">${fmtNum(activeIdx + 1)} / ${fmtNum(total)}</span>
            </div>

            <div class="ge-drum-config">
              <div class="ge-sandbox-top-grid">
                <div class="ge-sandbox-row">
                  <span class="ge-sub-label">WORLDLINE // 世界线</span>
                  <div class="ge-chip-group">
                    ${[
                      { id: "LOOSE", label: "宽松沙盒" },
                      { id: "STRICT", label: "原著惯性" },
                      { id: "SANDBOX", label: "纯自由" }
                    ].map(m => `<button type="button" class="cfg-preset-btn${state.worldlineMode === m.id ? " active" : ""}" data-wl-mode="${m.id}">${m.label}</button>`).join("")}
                  </div>
                </div>

                <div class="ge-sandbox-row${showSummonControls ? "" : " is-hidden-slot"}" id="ge-seat-section"${showSummonControls ? "" : ' aria-hidden="true"'}>
                  <span class="ge-sub-label">SEAT // 参战席位</span>
                  <div class="ge-chip-group">
                    <button type="button" class="cfg-preset-btn${state.seatMode === "irregular" ? " active" : ""}" data-seat-mode="irregular"${showSummonControls ? "" : " disabled"}>破格入局</button>
                    <button type="button" class="cfg-preset-btn${state.seatMode === "replace" ? " active" : ""}" data-seat-mode="replace"${showSummonControls ? "" : " disabled"}>顶替席位</button>
                    <button type="button" class="cfg-preset-btn${state.seatMode === "canon" ? " active" : ""}" data-seat-mode="canon"${showSummonControls ? "" : " disabled"}>原作阵容</button>
                  </div>
                </div>
              </div>

              <div class="ge-entry-anchor-grid">
                <label class="ge-field ge-anchor-field">
                  <span class="ge-sub-label">TIME NODE // 时间节点</span>
                  <select id="ge-time-anchor" class="field-input">
                    ${renderTimeAnchorOptionsHtml(selected)}
                  </select>
                </label>
                <label class="ge-field ge-anchor-field">
                  <span class="ge-sub-label">LOCATION // 开局地点</span>
                  <select id="ge-start-location" class="field-input">
                    ${renderLocationOptionsHtml(selected)}
                  </select>
                </label>
              </div>

              <div class="ge-custom-time-row" id="ge-custom-time-row"${state.selectedTimeAnchorId === "custom" ? "" : " hidden"}>
                <label class="ge-custom-time-item">
                  <span>起始天数（0=前夜，负数=战前）</span>
                  <input id="ge-custom-day" class="field-input" type="number" min="-30" max="99" value="${esc(state.customStartDay)}" />
                </label>
                <label class="ge-custom-time-item">
                  <span>时段</span>
                  <select id="ge-custom-slot" class="field-input">
                    ${["清晨", "午后", "黄昏", "深夜"].map(s => `<option value="${s}"${state.customStartTime === s ? " selected" : ""}>${s}</option>`).join("")}
                  </select>
                </label>
              </div>

              <div class="ge-drum-summon-slot" id="ge-drum-summon-slot">
                ${renderSummonSlotHtml(selected)}
              </div>
            </div>

            <div class="ge-drum-actions">
              <span class="ge-action-status" id="ge-drum-status">AD ${esc(selected.timeline_year)} · ${esc(state.difficulty)}</span>
              <button type="button" id="ge-launch-world" class="ge-btn-primary"${(state.starting || !isSelectedAllowed) ? " disabled" : ""}>
                ${state.starting ? "INITIALIZING..." : (!isSelectedAllowed ? "时间线已锁定" : "❖ 展开圣杯世界线")}
              </button>
            </div>
          ` : `<p class="ge-action-status">NO SCENARIOS</p>`}
        </section>

        <!-- 中间：极简数字索引轨 01..08 -->
        <nav class="ge-drum-rail" aria-label="世界线索引">
          ${allScenarios.map((sc, idx) => {
            const isAllowed = !allowedSet || allowedSet.has(sc.scenario_id);
            const isSelected = idx === activeIdx;
            return `<button type="button" class="ge-drum-tick${isSelected ? " active" : ""}${!isAllowed ? " locked" : ""}" data-drum-idx="${idx}" aria-label="${esc(sc.title)}">${fmtNum(idx + 1)}</button>`;
          }).join("")}
        </nav>

        <!-- 右侧：3D 垂直滚筒封面流 -->
        <div class="ge-drum-stage-wrap" id="ge-drum-wheel-zone">
          <div class="ge-drum-stage" role="listbox" aria-label="选择世界观">
            ${allScenarios.map((sc, idx) => {
              const isAllowed = !allowedSet || allowedSet.has(sc.scenario_id);
              const thumbUrl = getWorldBackdropUrl(sc.scenario_id);
              return `
                <button type="button"
                  role="option"
                  aria-selected="${idx === activeIdx}"
                  class="ge-drum-card${!isAllowed ? " locked" : ""}"
                  data-drum-idx="${idx}"
                  data-scenario-id="${esc(sc.scenario_id)}">
                  <div class="ge-drum-card-img" style="background-image: url('${thumbUrl}')"></div>
                  <div class="ge-drum-card-shade"></div>
                  ${!isAllowed ? `<span class="ge-drum-lock-pill">LOCKED</span>` : ""}
                  <div class="ge-drum-card-cap">
                    <strong>${esc(sc.title)}</strong>
                    <span>AD ${esc(sc.timeline_year)}</span>
                  </div>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;

    const cards = Array.from(contentEl.querySelectorAll(".ge-drum-card"));
    const ticks = Array.from(contentEl.querySelectorAll(".ge-drum-tick"));
    applyDrumCardTransforms(cards, activeIdx);

    function bindSummonSlotEvents() {
      const repSel = document.getElementById("ge-replace-target");
      if (repSel) {
        repSel.addEventListener("change", () => {
          state.replaceTargetId = repSel.value;
          const curSc = allScenarios[activeIdx];
          const found = (curSc?.replaceable_roster || []).find(r => r.char_id === repSel.value);
          if (found && found.kind === "servant" && found.slot) {
            const cap = found.slot.charAt(0).toUpperCase() + found.slot.slice(1).toLowerCase();
            if (STANDARD_CLASSES.includes(cap)) {
              state.summonClass = cap;
              const clsNow = document.getElementById("ge-summon-class");
              if (clsNow) clsNow.value = cap;
            }
          }
        });
      }

      const sClsEl = document.getElementById("ge-summon-class");
      if (sClsEl) sClsEl.addEventListener("change", () => { state.summonClass = sClsEl.value; });
      const sCatEl = document.getElementById("ge-summon-catalyst");
      if (sCatEl) sCatEl.addEventListener("input", () => { state.summonCatalyst = sCatEl.value; });

      const clearSummonBtn = document.getElementById("ge-clear-summon");
      if (clearSummonBtn) {
        clearSummonBtn.addEventListener("click", () => {
          state.summonResult = null;
          state.selectedSummonFacet = "";
          setError("");
          syncSummonSlotUI(allScenarios[activeIdx] || selected);
        });
      }

      const doSummonBtn = document.getElementById("ge-do-summon");
      if (doSummonBtn) {
        doSummonBtn.addEventListener("click", async () => {
          const curSc = allScenarios[activeIdx] || selected;
          setError("");
          doSummonBtn.disabled = true;
          try {
            const excludeIds = new Set(curSc?.default_servant_ids || []);
            const excludeRoots = new Set(curSc?.default_servant_hero_roots || []);
            if (state.replaceTargetId) {
              excludeIds.add(state.replaceTargetId);
              const repInfo = (curSc?.replaceable_roster || []).find(r => r.char_id === state.replaceTargetId);
              if (repInfo?.hero_root) excludeRoots.add(repInfo.hero_root);
            }
            const res = await fetch("/api/genesis/summon", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                scenario_id: curSc.scenario_id,
                class_name: state.summonClass || null,
                catalyst: state.summonCatalyst.trim(),
                master_alignment: state.masterForm.alignment || "",
                exclude_char_ids: Array.from(excludeIds),
                exclude_hero_roots: Array.from(excludeRoots),
                allow_extra_classes: false
              })
            });
            const data = await res.json();
            if (!data.ok) {
              setError(`召唤失败：${data.error || "无满足条件的候补从者"}`);
            } else {
              state.summonResult = data;
              state.selectedSummonFacet = data.active_facet || data.facet_options?.[0]?.facet_id || "";
            }
          } catch {
            setError("召唤请求失败，请检查本地后端服务。");
          } finally {
            syncSummonSlotUI(curSc);
          }
        });
      }

      contentEl.querySelectorAll("input[name='ge-facet-pick']").forEach(radio => {
        radio.addEventListener("change", () => {
          state.selectedSummonFacet = radio.value;
          contentEl.querySelectorAll(".ge-facet-item").forEach(lbl => {
            const inp = lbl.querySelector("input[name='ge-facet-pick']");
            lbl.classList.toggle("selected", Boolean(inp && inp.checked));
          });
        });
      });
    }

    function syncSummonSlotUI(sc) {
      const showSummon = canShowSummonFor(sc);
      const seatSec = document.getElementById("ge-seat-section");
      if (seatSec) {
        seatSec.classList.toggle("is-hidden-slot", !showSummon);
        if (showSummon) seatSec.removeAttribute("aria-hidden");
        else seatSec.setAttribute("aria-hidden", "true");
        seatSec.querySelectorAll("[data-seat-mode]").forEach(btn => {
          btn.disabled = !showSummon;
          btn.classList.toggle("active", btn.dataset.seatMode === state.seatMode);
        });
      }
      const slotEl = document.getElementById("ge-drum-summon-slot");
      if (slotEl) {
        slotEl.innerHTML = renderSummonSlotHtml(sc);
        slotEl.scrollTop = 0;
        bindSummonSlotEvents();
      }
    }

    function switchWorldTo(targetIdx) {
      if (!total) return;
      const wrapped = ((targetIdx % total) + total) % total;
      if (wrapped === activeIdx) return;

      const nextSc = allScenarios[wrapped];
      const nextAllowed = !allowedSet || allowedSet.has(nextSc.scenario_id);

      activeIdx = wrapped;
      state.selectedScenarioId = nextSc.scenario_id;
      state.selectedTimeAnchorId = "auto";
      state.selectedStartLocation = "auto";
      state.replaceTargetId = "";
      state.summonResult = null;
      state.selectedSummonFacet = "";

      // 全程原地旋转 3D 滚筒 + 同步切换虚化背景 + 固定槽位内容替换，绝不撕毁 DOM
      applyDrumCardTransforms(cards, activeIdx);
      cards.forEach((c, i) => c.setAttribute("aria-selected", i === activeIdx ? "true" : "false"));
      ticks.forEach((t, i) => t.classList.toggle("active", i === activeIdx));

      bgLayerEl.dataset.world = nextSc.scenario_id;
      setBackdropImage(getWorldBackdropUrl(nextSc.scenario_id));

      const titleEl = document.getElementById("ge-drum-title");
      const subEl = document.getElementById("ge-drum-sub");
      const descEl = document.getElementById("ge-drum-desc");
      if (titleEl) titleEl.textContent = nextSc.title || "";
      if (subEl) subEl.textContent = nextSc.subtitle || "";
      if (descEl) descEl.textContent = nextSc.description || "";

      const eraEl = document.getElementById("ge-drum-era");
      const counterEl = document.getElementById("ge-drum-counter");
      const statusEl = document.getElementById("ge-drum-status");
      const specsEl = document.getElementById("ge-drum-specs");
      const launchEl = document.getElementById("ge-launch-world");

      if (eraEl) eraEl.textContent = `AD ${nextSc.timeline_year}`;
      if (counterEl) counterEl.textContent = `${fmtNum(activeIdx + 1)} / ${fmtNum(total)}`;
      if (statusEl) statusEl.textContent = `AD ${nextSc.timeline_year} · ${state.difficulty}`;
      if (specsEl) {
        specsEl.innerHTML = `
          <div class="ge-drum-spec-row"><span>坐标节点</span><strong>${nextSc.locations_count}</strong></div>
          <div class="ge-drum-spec-row"><span>世界书条目</span><strong>${nextSc.worldbook_count}</strong></div>
          <div class="ge-drum-spec-row"><span>人物档案</span><strong>${nextSc.cast_count}</strong></div>
          <div class="ge-drum-spec-row"><span>世界线状态</span><strong class="${nextAllowed ? (nextSc.ready ? "is-ready" : "") : "is-locked"}">${!nextAllowed ? "时间线锁定" : (nextSc.ready ? "READY" : "WIP")}</strong></div>
        `;
      }
      if (launchEl) {
        launchEl.disabled = state.starting || !nextAllowed;
        launchEl.textContent = state.starting ? "INITIALIZING..." : (!nextAllowed ? "时间线已锁定" : "❖ 展开圣杯世界线");
      }

      const taSel = document.getElementById("ge-time-anchor");
      if (taSel) taSel.innerHTML = renderTimeAnchorOptionsHtml(nextSc);
      const locSel = document.getElementById("ge-start-location");
      if (locSel) locSel.innerHTML = renderLocationOptionsHtml(nextSc);
      const customRow = document.getElementById("ge-custom-time-row");
      if (customRow) customRow.hidden = state.selectedTimeAnchorId !== "custom";

      syncSummonSlotUI(nextSc);
    }

    const timeAnchorSel = document.getElementById("ge-time-anchor");
    const startLocSel = document.getElementById("ge-start-location");
    const customTimeRow = document.getElementById("ge-custom-time-row");
    const customDayEl = document.getElementById("ge-custom-day");
    const customSlotEl = document.getElementById("ge-custom-slot");
    if (timeAnchorSel) {
      timeAnchorSel.addEventListener("change", () => {
        state.selectedTimeAnchorId = timeAnchorSel.value || "auto";
        if (customTimeRow) customTimeRow.hidden = state.selectedTimeAnchorId !== "custom";
      });
    }
    if (startLocSel) {
      startLocSel.addEventListener("change", () => {
        state.selectedStartLocation = startLocSel.value || "auto";
      });
    }
    if (customDayEl) {
      customDayEl.addEventListener("input", () => {
        const parsed = parseInt(customDayEl.value, 10);
        if (!Number.isNaN(parsed)) state.customStartDay = Math.max(-30, Math.min(99, parsed));
      });
    }
    if (customSlotEl) {
      customSlotEl.addEventListener("change", () => {
        state.customStartTime = customSlotEl.value || "深夜";
      });
    }

    bindSummonSlotEvents();

    cards.forEach(card => {
      card.addEventListener("click", () => {
        const idx = Number(card.dataset.drumIdx);
        if (!Number.isNaN(idx)) switchWorldTo(idx);
      });
    });

    ticks.forEach(tick => {
      tick.addEventListener("click", () => {
        const idx = Number(tick.dataset.drumIdx);
        if (!Number.isNaN(idx)) switchWorldTo(idx);
      });
    });

    const prevBtn = document.getElementById("ge-drum-prev");
    const nextBtn = document.getElementById("ge-drum-next");
    if (prevBtn) prevBtn.addEventListener("click", () => switchWorldTo(activeIdx - 1));
    if (nextBtn) nextBtn.addEventListener("click", () => switchWorldTo(activeIdx + 1));

    // 整个世界观选择界面均支持滚轮平滑切世界（避开下拉框/可滚动列表）
    const drumLayoutEl = contentEl.querySelector(".ge-drum-layout");
    if (drumLayoutEl) {
      let wheelDeltaAccum = 0;
      drumLayoutEl.addEventListener("wheel", (e) => {
        if (e.target && e.target.closest && e.target.closest("select, input, textarea, .ge-facet-list")) return;
        const slotScroll = e.target && e.target.closest && e.target.closest(".ge-drum-summon-slot");
        if (slotScroll && slotScroll.scrollHeight > slotScroll.clientHeight + 4) return;
        if (Math.abs(e.deltaY) < 4) return;
        e.preventDefault();
        const now = Date.now();
        if (now < drumWheelLockUntil) return;
        wheelDeltaAccum += e.deltaY;
        if (Math.abs(wheelDeltaAccum) < 24) return;
        const dir = wheelDeltaAccum > 0 ? 1 : -1;
        wheelDeltaAccum = 0;
        drumWheelLockUntil = now + 150;
        switchWorldTo(activeIdx + dir);
      }, { passive: false });
    }

    // 指针拖拽旋转滚筒
    const wheelZone = document.getElementById("ge-drum-wheel-zone");
    if (wheelZone) {
      let dragStartY = null;
      wheelZone.addEventListener("pointerdown", (e) => { dragStartY = e.clientY; });
      wheelZone.addEventListener("pointerup", (e) => {
        if (dragStartY === null) return;
        const dy = e.clientY - dragStartY;
        dragStartY = null;
        if (Math.abs(dy) >= 42) switchWorldTo(activeIdx + (dy < 0 ? 1 : -1));
      });
      wheelZone.addEventListener("pointercancel", () => { dragStartY = null; });
    }

    // 键盘 ↑ / ↓ 快速旋转滚筒（仅在 world 步骤且非输入框内生效）
    drumKeyHandler = (e) => {
      if (state.step !== "world" || !state.isOpen) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowUp") { e.preventDefault(); switchWorldTo(activeIdx - 1); }
      else if (e.key === "ArrowDown") { e.preventDefault(); switchWorldTo(activeIdx + 1); }
    };
    window.addEventListener("keydown", drumKeyHandler);

    contentEl.querySelectorAll("[data-wl-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.worldlineMode = btn.dataset.wlMode;
        contentEl.querySelectorAll("[data-wl-mode]").forEach(other => {
          other.classList.toggle("active", other.dataset.wlMode === state.worldlineMode);
        });
      });
    });

    contentEl.querySelectorAll("[data-seat-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        state.seatMode = btn.dataset.seatMode;
        if (state.seatMode === "canon") state.summonResult = null;
        syncSummonSlotUI(allScenarios[activeIdx] || selected);
      });
    });

    const launchBtn = document.getElementById("ge-launch-world");
    if (launchBtn) {
      launchBtn.addEventListener("click", () => launchGenesis(allScenarios[activeIdx] || selected));
    }
  }

  /* ==================== 提交物化启动 ==================== */

  async function launchGenesis(selected) {
    if (!selected || state.starting) return;
    setError("");
    state.starting = true;
    render();

    try {
      const baseCastIds = [...(selected.default_cast_ids || [])];
      const seenSlots = new Set();
      const rawRoster = selected.replaceable_roster || [];
      for (const r of rawRoster) {
        if (r.kind !== "servant" || r.source === "missing") continue;
        if (r.slot && seenSlots.has(r.slot)) continue;
        if (r.slot) seenSlots.add(r.slot);
        if (!baseCastIds.includes(r.char_id)) baseCastIds.push(r.char_id);
      }

      const replacedSlots = {};
      const extraSummons = [];
      const selectedFacets = {};
      const customCharacters = [];
      const initialAssets = [];
      let masterId = null;

      let activeOpeningHook = "";
      if (state.startMode === "master") {
        const mf = state.masterForm;
        const mSlot = getTalentSlot("master");
        const codes = mf.mystic_codes.split(/[,，、]+/).map(s => s.trim()).filter(Boolean);
        masterId = "player_master";
        activeOpeningHook = mf.opening_hook.trim();
        customCharacters.push({
          role: "master",
          char_id: masterId,
          true_name: mf.true_name.trim() || "玩家御主",
          background_id: mf.background_id,
          body_roll_id: state.bodyRoll?.body_roll_id || null,
          body_tier_id: state.bodyRoll?.tier_id || "",
          body_tier_label: state.bodyRoll?.tier_label || "",
          lineage: mf.lineage.trim(),
          element: mf.element.trim(),
          origin: mf.origin.trim(),
          circuit_count: mf.circuit_count.trim(),
          circuit_quality: mf.circuit_quality.trim(),
          alignment: mf.alignment,
          mystic_codes: codes,
          appearance: mf.appearance.trim(),
          personality: mf.personality.trim(),
          background: mf.background.trim(),
          opening_hook: activeOpeningHook,
          roll_id: mSlot.roll_id,
          selected_skill_ids: [...mSlot.selectedIds]
        });
        codes.forEach(c => {
          initialAssets.push({
            asset_type: "mystic_code",
            name: c,
            owner_or_holder: masterId,
            significance_and_effect: "开局随身携带的魔术礼装或道具"
          });
        });
      } else if (state.startMode === "servant") {
        const sf = state.servantForm;
        const sSlot = getTalentSlot("servant");
        activeOpeningHook = sf.opening_hook.trim();
        customCharacters.push({
          role: "servant",
          char_id: "player_servant",
          true_name: sf.true_name.trim() || "玩家英灵",
          class_name: sf.class_name,
          alignment: sf.alignment,
          attribute: sf.attribute,
          pool_id: state.servantPool?.pool_id || null,
          stats: { ...sf.stats },
          noble_phantasms: [{
            name: sf.np_name.trim(),
            ruby: sf.np_ruby.trim(),
            rank: sf.np_rank,
            kind: sf.np_kind.trim(),
            concept: sf.np_concept.trim()
          }],
          appearance: sf.appearance.trim(),
          personality: sf.personality.trim(),
          historical_origin: sf.historical_origin.trim(),
          opening_hook: activeOpeningHook,
          roll_id: sSlot.roll_id,
          selected_skill_ids: [...sSlot.selectedIds],
          max_skills: sSlot.max_pick
        });
      } else if (state.startMode === "inherit_master") {
        const arc = (state.options?.legacy_archives || []).find(a => a.archive_id === state.selectedArchiveId);
        masterId = arc?.master_id || "player_master";
        activeOpeningHook = state.inheritOpeningHook.trim();
        customCharacters.push({
          role: "master",
          char_id: masterId,
          true_name: arc?.master_name || "继承御主",
          alignment: arc?.alignment || "中立·善",
          lineage: arc?.master_meta?.lineage || "历战魔术师",
          element: arc?.master_meta?.element || "未明",
          origin: arc?.master_meta?.origin || "未明",
          coc_allocations: { ...state.cocAllocations },
          selected_talents: (arc?.inherited_talents || []).slice(0, 3).map(t => ({ name: t.name, rank: "B", description: t.detail })),
          background: `继承自档案「${arc?.ending_title || ""}」：${arc?.final_summary || ""}`,
          opening_hook: activeOpeningHook
        });
      } else if (state.startMode === "inherit_servant" && state.inheritEligibility?.servant_draft) {
        activeOpeningHook = state.inheritOpeningHook.trim();
        customCharacters.push({
          ...state.inheritEligibility.servant_draft,
          opening_hook: activeOpeningHook
        });
      }

      if (state.seatMode === "replace" && state.replaceTargetId) {
        const summonedCid = state.summonResult?.ok ? state.summonResult.servant.char_id : "";
        replacedSlots[state.replaceTargetId] = summonedCid;
        if (summonedCid && state.selectedSummonFacet) selectedFacets[summonedCid] = state.selectedSummonFacet;
      } else if (state.seatMode === "irregular" && state.summonResult?.ok) {
        const summonedCid = state.summonResult.servant.char_id;
        if (!baseCastIds.includes(summonedCid)) extraSummons.push(summonedCid);
        if (state.selectedSummonFacet) selectedFacets[summonedCid] = state.selectedSummonFacet;
      }

      // 解析时间节点与开局地点（支持 AI 自主决定与自定义 Day <= 0）
      const anchors = Array.isArray(selected.time_anchors) ? selected.time_anchors : [];
      const pickedAnchor = anchors.find(a => a.id === state.selectedTimeAnchorId) || null;
      let startDay = 1;
      let startTime = selected.default_time || "深夜";
      let startHour = null;
      let timeAnchorId = state.selectedTimeAnchorId || "auto";
      let timeAnchorLabel = "交由 AI 依背景切入";
      if (timeAnchorId === "custom") {
        startDay = Number.isFinite(Number(state.customStartDay)) ? Math.max(-30, Math.min(99, Math.trunc(Number(state.customStartDay)))) : 1;
        startTime = state.customStartTime || "深夜";
        const dayLbl = startDay === 0 ? "序幕前夜" : (startDay < 0 ? `开战前 ${Math.abs(startDay)} 日` : `第 ${startDay} 日`);
        timeAnchorLabel = `自定义 · ${dayLbl} ${startTime}`;
      } else if (pickedAnchor && pickedAnchor.mode === "fixed") {
        startDay = pickedAnchor.day != null ? Number(pickedAnchor.day) : 1;
        startTime = pickedAnchor.time_slot || startTime;
        startHour = pickedAnchor.hour != null ? Number(pickedAnchor.hour) : null;
        timeAnchorLabel = pickedAnchor.label || timeAnchorId;
      }

      const isAutoLocation = !state.selectedStartLocation || state.selectedStartLocation === "auto";
      const payload = {
        draft_id: state.draftId,
        worldline: selected.scenario_id,
        difficulty: state.difficulty,
        worldline_mode: state.worldlineMode,
        start_mode: state.startMode,
        inherited_from: (state.startMode === "inherit_master" || state.startMode === "inherit_servant") ? state.selectedArchiveId : null,
        base_cast_ids: baseCastIds,
        replaced_slots: replacedSlots,
        extra_summons: extraSummons,
        custom_characters: customCharacters,
        selected_facets: selectedFacets,
        initial_assets: initialAssets,
        allow_global_fallback: true,
        master_id: masterId,
        seal_style: state.sealStyle,
        start_location: isAutoLocation ? "" : state.selectedStartLocation,
        start_location_mode: isAutoLocation ? "ai_decided" : "fixed",
        start_day: startDay,
        start_time: startTime,
        ...(startHour != null ? { start_hour: startHour } : {}),
        time_anchor_id: timeAnchorId,
        time_anchor_label: timeAnchorLabel,
        opening_hook: activeOpeningHook,
        wait_for_ai_opening: true
      };

      const res = await fetch("/api/genesis/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(`创世启动失败：${(data.errors || [data.detail || "未知错误"]).join("；")}`);
        state.starting = false;
        render();
        return;
      }

      state.starting = false;
      resetDraftId();
      close();
      if (typeof onGenesisComplete === "function") onGenesisComplete(data);
    } catch {
      setError("无法连接本地后端完成创世启动。");
      state.starting = false;
      render();
    }
  }

  let lastRenderedStep = null;
  function render() {
    updateHeader();
    if (contentEl && state.step !== lastRenderedStep) {
      contentEl.scrollTop = 0;
      lastRenderedStep = state.step;
    }
    if (state.step === "opening") renderOpening();
    else if (state.step === "mode") renderModeSelector();
    else if (state.step === "master") renderMasterBuilder();
    else if (state.step === "servant") renderServantBuilder();
    else if (state.step === "inherit") renderInheritBuilder();
    else if (state.step === "world") renderWorldFilmstrip();
  }

  async function open({ allowResume = false, startStep = "opening", currentDifficulty = null } = {}) {
    state.allowResume = Boolean(allowResume);
    state.step = startStep;
    state.isOpen = true;
    setError("");
    if (currentDifficulty) applyDifficultyTheme(currentDifficulty, true);
    else applyDifficultyTheme(state.difficulty, false);
    rootEl.hidden = false;
    setBackdropImage(DEFAULT_CHAMBER_BG);
    await ensureOptionsLoaded(true);
    render();
  }

  function close() {
    state.isOpen = false;
    rootEl.hidden = true;
    setError("");
  }

  if (backBtnEl) backBtnEl.addEventListener("click", goBack);
  if (loadBtnEl) loadBtnEl.addEventListener("click", () => {
    if (typeof onOpenLoadModal === "function") onOpenLoadModal();
  });
  if (resumeBtnEl) resumeBtnEl.addEventListener("click", () => {
    close();
    if (typeof onResumeStage === "function") onResumeStage();
  });

  return {
    open,
    close,
    isOpen: () => state.isOpen,
    setAllowResume(v) {
      state.allowResume = Boolean(v);
      if (resumeBtnEl) resumeBtnEl.hidden = !state.allowResume;
    },
    resetDraft: resetDraftId,
    applyDifficultyTheme
  };
}
