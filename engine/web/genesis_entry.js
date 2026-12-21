/**
 * Chaldea Engine · V0.2.1 创世入口控制器（genesis_entry.js）
 *
 * 交互与排版精修版：
 * - 全系去直角方框：流线菱翼胶囊键 + 鼠标悬浮弹性伸缩（hover stretch + active spring）
 * - AI 思考档位式分段滑块条（Segmented Sliding Track Bar）：烈度、世界法则、时间轴刻度、魔术属性、起源、双轴阵营、回路与六维参数全采用物理滑块条
 * - 《第五人格》式双拍镜面碎裂转场：撞击中心浮现冰裂纹 -> 400ms 张力停顿 -> 突然从正中间向左右豁然崩裂（半透明折射玻璃碎片）
 * - 清爽左标右控单页工坊排版：彻底消除输入框与按钮糊成一团的拥挤感
 */

import { COMMAND_SEAL_STYLES } from "./vfx/command_seal.js";

const STAT_KEYS = ["STR", "END", "AGI", "MANA", "LCK", "NP"];
const STAT_LABELS = { STR: "筋力", END: "耐久", AGI: "敏捷", MANA: "魔力", LCK: "幸运", NP: "宝具" };
const STAT_RANKS = ["E", "D", "C", "B", "A", "A+"];
const STAT_COSTS = { E: 1, D: 2, C: 3, B: 4, A: 5, "A+": 6 };
const STANDARD_CLASSES = ["Saber", "Archer", "Lancer", "Rider", "Caster", "Assassin", "Berserker"];
const EXTRA_CLASSES = ["Ruler", "Avenger", "Alter Ego", "Foreigner", "Pretender", "Moon Cancer"];

const ALIGN_LAWS = ["秩序", "中立", "混沌"];
const ALIGN_MORALS = ["善", "中庸", "恶"];
const ELEMENT_SEGMENTS = ["地", "水", "火", "风", "空", "虚数", "自定义"];
const ORIGIN_SEGMENTS = ["剑", "切断", "结合", "虚无", "静止", "探求", "守护", "自定义"];

const MASTER_ARCHETYPES = [
  {
    id: "noble_scion",
    label: "名门末裔",
    sub: "时钟塔正统系谱",
    background_id: "clock_tower",
    lineage: "时钟塔系谱 · 延续数代的古老魔术家系",
    element: "火",
    origin: "探求",
    alignment: "秩序·中庸",
    mystic_codes: "家传蓄魔宝石, 礼装礼服",
    note: "背负家族存续与抵达根源的宿愿踏入此地，行事讲究魔术师的体面与等价交换。"
  },
  {
    id: "secret_investigator",
    label: "秘仪调查员",
    sub: "裁示局法政特派",
    background_id: "clock_tower",
    lineage: "时钟塔·法政与秘仪调查特派",
    element: "风",
    origin: "切断",
    alignment: "秩序·善",
    mystic_codes: "灵脉观测罗盘, 封印护符",
    note: "奉命核查当地异常灵脉震荡与违规仪式，擅长现场善后、结界解析与情报斡旋。"
  },
  {
    id: "church_hunter",
    label: "教会猎人",
    sub: "圣堂外围修会",
    background_id: "church",
    lineage: "圣堂教会外围代行修会",
    element: "空",
    origin: "守护",
    alignment: "中立·善",
    mystic_codes: "黑键三枚, 圣骸布残片",
    note: "自幼接受严苛的退魔与秘迹训练，对异端魔术与死徒气息极度敏锐。"
  },
  {
    id: "outsider_drifter",
    label: "夜色半吊子",
    sub: "野生回路持有者",
    background_id: "freelance",
    lineage: "野生魔术回路持有者 · 无门派归属",
    element: "地",
    origin: "结合",
    alignment: "混沌·善",
    mystic_codes: "长辈遗留的旧护身符",
    note: "只懂最粗浅的魔力运转，却在某个寻常夜晚被卷入非日常的杀局之中。"
  },
  {
    id: "blank_custom",
    label: "空白自建",
    sub: "自由铭刻来历",
    background_id: "freelance",
    lineage: "",
    element: "火",
    origin: "剑",
    alignment: "中立·中庸",
    mystic_codes: "",
    note: ""
  }
];

const FSN_MODE_ANCHORS = {
  STRICT: [
    {
      id: "canon_warehouse_summon",
      short: "仓库召唤夜",
      sub: "02.03 凌晨",
      label: "命运之夜 · 卫宫邸仓库召唤夜（2月3日凌晨）",
      day: 1,
      time_slot: "深夜",
      hour: 1,
      default_location: "emiya_residence",
      locked_classes: STANDARD_CLASSES,
      allow_summon: false,
      note: "原作七骑已全部现界归位；创世阶段不执行圣杯召唤，你作为局外变量切入冬木夜战。"
    },
    {
      id: "canon_rainy_caster",
      short: "雨夜濒死魔女",
      sub: "01.24 深夜",
      label: "雨夜圆藏山 · 濒死的背叛魔女（1月24日深夜）",
      day: -9,
      time_slot: "深夜",
      hour: 23,
      default_location: "ryuudou_temple",
      locked_classes: STANDARD_CLASSES,
      allow_summon: false,
      note: "美狄亚刚弑杀原御主脱逃、魔力枯竭倒在雨夜中；不可召唤新从者，但首幕可尝试抢先与其缔结紧急契约。"
    }
  ],
  LOOSE: [
    {
      id: "semi_s1_month_prior",
      short: "战前一个月",
      sub: "禁剑/狂",
      label: "战前一个月 · 筹备期（晚于伊莉雅召狂阶）",
      day: -28,
      time_slot: "深夜",
      hour: 22,
      locked_classes: ["Berserker", "Saber"],
      allow_summon: true,
      note: "赫拉克勒斯已在爱因兹贝伦城现界，Saber 席位受阿瓦隆宿命锁定；其余五骑空席均可抢先召唤。"
    },
    {
      id: "semi_s2_pre_bazett",
      short: "巴泽特抵冬木前",
      sub: "01.21 黄昏",
      label: "风暴前夕 · 巴泽特抵冬木前（1月21日）",
      day: -12,
      time_slot: "黄昏",
      hour: 18,
      locked_classes: ["Berserker", "Caster", "Saber"],
      allow_summon: true,
      note: "Berserker 与阿特拉姆麾下 Caster 已在场；可抢先截走 Lancer 改变巴泽特死局，或召出弓/骑/杀阶。"
    },
    {
      id: "semi_s3_caster_betrayal",
      short: "魔女弑主夜",
      sub: "01.24 深夜",
      label: "魔女弑主夜 · 阿特拉姆工房毁灭（1月24日）",
      day: -9,
      time_slot: "深夜",
      hour: 23,
      locked_classes: ["Berserker", "Lancer", "Caster", "Saber"],
      allow_summon: true,
      note: "狂、枪（已被绮礼夺令咒）、术三骑已出；可召唤 Rider / Archer / Assassin，或暂不召唤去雨夜截胡 Caster。"
    },
    {
      id: "semi_s4_saber_night",
      short: "第七骑召唤夜",
      sub: "02.02 深夜",
      label: "第七骑现界前夜 · 召唤之夜（2月2日深夜）",
      day: 1,
      time_slot: "深夜",
      hour: 0,
      locked_classes: ["Berserker", "Caster", "Lancer", "Assassin", "Rider", "Archer"],
      allow_summon: true,
      allow_retro_replace: true,
      note: "其余六骑已归位，仅剩最后一席 Saber 决出；亦可开启「回溯占槽」顶替已有席位并改写对应原御主命运。"
    }
  ]
};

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

/**
 * 通用「AI 思考档位式」分段滑块条组件（Segmented Sliding Pill Bar）
 * - 带真实平滑横移的物理滑块底托 .tm-seg-thumb
 * - 鼠标悬停微伸缩，点击零闪烁丝滑滑动
 */
function renderSegmentedBar({ items, activeValue, dataAttr, compact = false, extraClass = "" }) {
  const count = Math.max(1, items.length);
  let activeIdx = items.findIndex(it => String(it.value) === String(activeValue));
  if (activeIdx < 0) activeIdx = 0;

  return `
    <div class="tm-seg-bar${compact ? " is-compact" : ""}${extraClass ? ` ${extraClass}` : ""}"
         style="--seg-count:${count}; --seg-idx:${activeIdx};"
         role="radiogroup">
      <div class="tm-seg-thumb" aria-hidden="true"></div>
      ${items.map((it, idx) => {
        const isAct = idx === activeIdx;
        return `
          <button type="button"
            role="radio"
            aria-checked="${isAct}"
            class="tm-seg-item${isAct ? " active" : ""}"
            data-seg-idx="${idx}"
            ${dataAttr}="${esc(it.value)}"
            ${it.disabled ? "disabled" : ""}>
            <span class="tm-seg-label">${esc(it.label)}</span>
            ${it.sub ? `<small class="tm-seg-sub">${esc(it.sub)}</small>` : ""}
          </button>
        `;
      }).join("")}
    </div>
  `;
}

/* ==================== 型月蚀刻几何与纹章 SVG ==================== */

const ASTROLABE_CREST_SVG = `
  <svg viewBox="0 0 96 96" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">
    <circle cx="48" cy="48" r="42" stroke-dasharray="2 6" opacity="0.42" />
    <circle cx="48" cy="48" r="33" opacity="0.55" />
    <path d="M48 15 A33 33 0 0 0 48 81 A24 33 0 0 1 48 15 Z" fill="currentColor" opacity="0.18" stroke="none" />
    <polygon points="48,11 53,43 85,48 53,53 48,85 43,53 11,48 43,43" stroke-width="0.9" opacity="0.65" />
    <circle cx="48" cy="48" r="4.2" fill="currentColor" stroke="none" opacity="0.85" />
  </svg>
`;

const CARD_CORNERS_HTML = `
  <span class="ge-corner tl" aria-hidden="true"></span>
  <span class="ge-corner tr" aria-hidden="true"></span>
  <span class="ge-corner bl" aria-hidden="true"></span>
  <span class="ge-corner br" aria-hidden="true"></span>
`;

function renderLunarPhaseDiscSvg(phaseIdx, r = 13) {
  const d = r * 2 + 4;
  const cx = r + 2;
  const cy = r + 2;
  let litPath = "";
  if (phaseIdx === 4) {
    litPath = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" />`;
  } else if (phaseIdx === 2) {
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} Z" fill="currentColor" />`;
  } else if (phaseIdx === 6) {
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} Z" fill="currentColor" />`;
  } else if (phaseIdx === 1) {
    const rx = (r * 0.52).toFixed(2);
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 0 ${cx} ${cy - r} Z" fill="currentColor" />`;
  } else if (phaseIdx === 3) {
    const rx = (r * 0.52).toFixed(2);
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 1 ${cx} ${cy - r} Z" fill="currentColor" />`;
  } else if (phaseIdx === 5) {
    const rx = (r * 0.52).toFixed(2);
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 0 ${cx} ${cy - r} Z" fill="currentColor" />`;
  } else if (phaseIdx === 7) {
    const rx = (r * 0.52).toFixed(2);
    litPath = `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 1 ${cx} ${cy - r} Z" fill="currentColor" />`;
  }
  return `
    <svg viewBox="0 0 ${d} ${d}" width="${d}" height="${d}" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(8, 12, 20, 0.85)" stroke="currentColor" stroke-width="1.05" opacity="0.72" />
      ${litPath}
    </svg>
  `;
}

function renderTarotArcanaSvg(kind) {
  if (kind === "master") {
    return `
      <svg viewBox="0 0 200 260" class="ge-tarot-etch" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="100" cy="130" r="72" stroke-width="0.9" opacity="0.45" />
        <circle cx="100" cy="130" r="62" stroke-width="0.7" stroke-dasharray="3 5" opacity="0.4" />
        <polygon points="100,48 158,168 42,168" stroke-width="1.1" opacity="0.7" />
        <polygon points="100,212 42,92 158,92" stroke-width="0.9" opacity="0.45" />
        <circle cx="100" cy="130" r="24" stroke-width="1.2" opacity="0.85" />
        <path d="M100 22 V52 M100 208 V238 M28 130 H52 M148 130 H172" stroke-width="0.9" opacity="0.5" />
        <path d="M100 108 L107 125 L124 130 L107 135 L100 152 L93 135 L76 130 L93 125 Z" fill="currentColor" opacity="0.82" stroke="none" />
      </svg>
    `;
  }
  if (kind === "servant") {
    return `
      <svg viewBox="0 0 200 260" class="ge-tarot-etch" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="100" cy="118" r="66" stroke-width="0.9" opacity="0.42" />
        <path d="M100 26 L108 154 L134 162 L108 170 L105 224 L95 224 L92 170 L66 162 L92 154 Z" stroke-width="1.25" fill="currentColor" fill-opacity="0.1" />
        <line x1="100" y1="38" x2="100" y2="162" stroke-width="1.1" opacity="0.85" />
        <path d="M60 154 Q100 140 140 154" stroke-width="1.2" opacity="0.78" />
        <polygon points="100,66 136,118 100,170 64,118" stroke-width="0.85" opacity="0.45" />
        <circle cx="100" cy="162" r="4" fill="currentColor" stroke="none" />
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 200 260" class="ge-tarot-etch" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="100" cy="130" r="68" stroke-width="0.85" stroke-dasharray="6 4" opacity="0.42" />
      <path d="M68 64 H132 L108 124 L132 196 H68 L92 124 Z" stroke-width="1.15" fill="currentColor" fill-opacity="0.08" />
      <line x1="58" y1="64" x2="142" y2="64" stroke-width="1.4" />
      <line x1="58" y1="196" x2="142" y2="196" stroke-width="1.4" />
      <circle cx="100" cy="130" r="9" stroke-width="1.1" />
      <path d="M84 184 H116 L100 162 Z" fill="currentColor" opacity="0.55" stroke="none" />
    </svg>
  `;
}

function renderClassCrestSvg(className, size = 34) {
  const key = String(className || "Saber").toLowerCase();
  let inner = "";
  if (key === "saber") {
    inner = `<path d="M32 7 L36 39 L46 42 L36 46 L35 57 L29 57 L28 46 L18 42 L28 39 Z" fill="currentColor" opacity="0.88" />`;
  } else if (key === "archer") {
    inner = `<path d="M21 11 C41 16 43 48 21 53" stroke="currentColor" stroke-width="2.2" fill="none" /><line x1="12" y1="32" x2="51" y2="32" stroke="currentColor" stroke-width="2" /><polygon points="54,32 45,27 47,32 45,37" fill="currentColor" />`;
  } else if (key === "lancer") {
    inner = `<line x1="13" y1="51" x2="46" y2="18" stroke="currentColor" stroke-width="2.2" /><polygon points="54,10 48,25 43,20 39,16" fill="currentColor" />`;
  } else if (key === "rider") {
    inner = `<circle cx="32" cy="34" r="15" stroke="currentColor" stroke-width="1.9" fill="none" /><circle cx="32" cy="34" r="4.2" fill="currentColor" /><path d="M32 19 V49 M17 34 H47 M22 24 L42 44 M42 24 L22 44" stroke="currentColor" stroke-width="1.25" opacity="0.8" />`;
  } else if (key === "caster") {
    inner = `<line x1="32" y1="25" x2="32" y2="56" stroke="currentColor" stroke-width="2" /><circle cx="32" cy="18" r="9.5" stroke="currentColor" stroke-width="1.7" fill="none" /><polygon points="32,10 38,22 26,22" fill="currentColor" opacity="0.85" />`;
  } else if (key === "assassin") {
    inner = `<path d="M18 19 C18 12 46 12 46 19 L43 42 L32 53 L21 42 Z" stroke="currentColor" stroke-width="1.8" fill="none" /><polygon points="23,29 29,31 24,34" fill="currentColor" /><polygon points="41,29 35,31 40,34" fill="currentColor" />`;
  } else if (key === "berserker") {
    inner = `<path d="M15 15 C17 26 20 30 22 32 L19 51 L32 45 L45 51 L42 32 C44 30 47 26 49 15 C43 21 38 22 32 20 C26 22 21 21 15 15 Z" stroke="currentColor" stroke-width="1.8" fill="none" />`;
  } else {
    inner = `<polygon points="32,8 38,25 56,32 38,39 32,56 26,39 8,32 26,25" stroke="currentColor" stroke-width="1.7" fill="none" /><circle cx="32" cy="32" r="4.5" fill="currentColor" />`;
  }
  return `
    <svg viewBox="0 0 64 64" width="${size}" height="${size}" class="ge-class-crest-svg" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="0.8" opacity="0.38" />
      ${inner}
    </svg>
  `;
}

function renderMiniSealSvg(styleId, size = 46) {
  const def = COMMAND_SEAL_STYLES[styleId] || COMMAND_SEAL_STYLES.fujimaru;
  if (!def || !def.strokes) return "";
  const strokeList = Array.isArray(def.strokes) ? def.strokes : Object.values(def.strokes);
  const paths = strokeList
    .map(item => (typeof item === "string" ? item : item?.d || ""))
    .filter(Boolean)
    .map(d => `<path d="${d}" fill="currentColor" stroke="rgba(255,228,236,0.55)" stroke-width="4" stroke-linejoin="round" />`)
    .join("");
  return `<svg viewBox="0 0 500 500" width="${size}" height="${size}" aria-hidden="true">${paths}</svg>`;
}

/* ==================== 《第五人格》式中心冰裂纹 SVG + 左右对称爆裂碎片 ==================== */
const CENTER_CRACK_SVG = `
  <svg class="ge-idv-crack-svg" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
    <!-- 中央主断层（从正中心上下撕裂的明亮主裂隙） -->
    <g stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path class="crack-main" d="M 800,450 L 792,368 L 809,274 L 786,162 L 804,58 L 796,0" stroke-width="2.8" />
      <path class="crack-main" d="M 800,450 L 811,536 L 790,634 L 814,748 L 798,900" stroke-width="2.8" />
      <!-- 向左右突然辐射的树枝状钢化玻璃裂纹 -->
      <path class="crack-branch" d="M 800,450 L 694,412 L 568,434 L 410,378 L 220,398 L 0,340" stroke-width="2.1" />
      <path class="crack-branch" d="M 800,450 L 916,418 L 1054,442 L 1228,386 L 1420,404 L 1600,356" stroke-width="2.1" />
      <path class="crack-branch" d="M 800,450 L 712,516 L 594,588 L 432,684 L 210,790 L 0,880" stroke-width="1.9" />
      <path class="crack-branch" d="M 800,450 L 892,522 L 1018,596 L 1196,692 L 1410,782 L 1600,874" stroke-width="1.9" />
      <path class="crack-branch" d="M 792,368 L 680,282 L 512,188 L 290,74 L 110,0" stroke-width="1.6" />
      <path class="crack-branch" d="M 809,274 L 938,216 L 1112,126 L 1340,38 L 1480,0" stroke-width="1.6" />
      <!-- 中心撞击蛛网环 -->
      <polygon class="crack-web" points="800,396 854,422 846,482 800,506 752,478 756,418" stroke-width="1.25" opacity="0.82" />
      <polygon class="crack-web" points="800,332 916,386 892,522 811,566 712,516 694,412" stroke-width="1.05" opacity="0.6" />
      <path class="crack-fine" d="M 694,412 L 642,340 M 568,434 L 518,510 M 916,418 L 968,342 M 1054,442 L 1104,524 M 712,516 L 686,618 M 892,522 L 924,624" stroke-width="1.1" opacity="0.65" />
    </g>
  </svg>
`;

/* 围绕正中心 (50%,50%) 向左右两侧对称剖分的 18 片半透明折射玻璃碎片（dir: -1 向左裂开, +1 向右裂开） */
const IDV_GLASS_SHARDS = [
  // 中央核心左半紧邻断层（最先从中间豁开）
  { poly: "36% 24%, 50% 0%, 49.5% 28%, 50% 50%, 38% 46%", dx: -260, dy: -90, rz: -24, rx: 28, delay: 0 },
  { poly: "38% 46%, 50% 50%, 49.4% 72%, 50% 100%, 35% 76%", dx: -280, dy: 130, rz: -28, rx: -24, delay: 0 },
  // 中央核心右半紧邻断层（最先从中间豁开）
  { poly: "50% 0%, 64% 24%, 62% 46%, 50% 50%, 50.6% 28%", dx: 260, dy: -90, rz: 24, rx: 28, delay: 0 },
  { poly: "50% 50%, 62% 46%, 65% 76%, 50% 100%, 50.5% 72%", dx: 280, dy: 130, rz: 28, rx: -24, delay: 0 },
  // 左中圈
  { poly: "18% 0%, 50% 0%, 36% 24%, 20% 28%", dx: -320, dy: -160, rz: -19, rx: 22, delay: 22 },
  { poly: "20% 28%, 36% 24%, 38% 46%, 22% 52%", dx: -370, dy: -20, rz: -32, rx: 18, delay: 18 },
  { poly: "22% 52%, 38% 46%, 35% 76%, 19% 74%", dx: -360, dy: 140, rz: -22, rx: -26, delay: 22 },
  { poly: "19% 74%, 35% 76%, 50% 100%, 16% 100%", dx: -310, dy: 230, rz: -16, rx: -20, delay: 30 },
  // 右中圈
  { poly: "50% 0%, 82% 0%, 80% 28%, 64% 24%", dx: 320, dy: -160, rz: 19, rx: 22, delay: 22 },
  { poly: "64% 24%, 80% 28%, 78% 52%, 62% 46%", dx: 370, dy: -20, rz: 32, rx: 18, delay: 18 },
  { poly: "62% 46%, 78% 52%, 81% 74%, 65% 76%", dx: 360, dy: 140, rz: 22, rx: -26, delay: 22 },
  { poly: "65% 76%, 81% 74%, 84% 100%, 50% 100%", dx: 310, dy: 230, rz: 16, rx: -20, delay: 30 },
  // 左外缘
  { poly: "0% 0%, 18% 0%, 20% 28%, 0% 34%", dx: -420, dy: -130, rz: -15, rx: 14, delay: 42 },
  { poly: "0% 34%, 20% 28%, 22% 52%, 19% 74%, 0% 68%", dx: -450, dy: 40, rz: -25, rx: -15, delay: 38 },
  { poly: "0% 68%, 19% 74%, 16% 100%, 0% 100%", dx: -410, dy: 210, rz: -18, rx: -22, delay: 46 },
  // 右外缘
  { poly: "82% 0%, 100% 0%, 100% 34%, 80% 28%", dx: 420, dy: -130, rz: 15, rx: 14, delay: 42 },
  { poly: "80% 28%, 100% 34%, 100% 68%, 81% 74%, 78% 52%", dx: 450, dy: 40, rz: 25, rx: -15, delay: 38 },
  { poly: "81% 74%, 100% 68%, 100% 100%, 84% 100%", dx: 410, dy: 210, rz: 18, rx: -22, delay: 46 }
];

/* 放大后的塔罗牌本体 8 片严丝合缝剖分（沿正中锯齿裂隙 50% 左右对称拼合，零缝隙覆盖整张牌面） */
const IDV_CARD_SHARDS = [
  { poly: "0% 0%, 50% 0%, 48% 26%, 0% 22%", dx: -210, dy: -135, rz: -24, rx: 22, side: -1, delay: 0 },
  { poly: "0% 22%, 48% 26%, 52% 50%, 0% 53%", dx: -255, dy: -28, rz: -31, rx: 16, side: -1, delay: 8 },
  { poly: "0% 53%, 52% 50%, 47% 74%, 0% 78%", dx: -245, dy: 86, rz: -22, rx: -24, side: -1, delay: 12 },
  { poly: "0% 78%, 47% 74%, 50% 100%, 0% 100%", dx: -195, dy: 185, rz: -17, rx: -20, side: -1, delay: 20 },
  { poly: "50% 0%, 100% 0%, 100% 24%, 48% 26%", dx: 210, dy: -135, rz: 24, rx: 22, side: 1, delay: 0 },
  { poly: "48% 26%, 100% 24%, 100% 48%, 52% 50%", dx: 255, dy: -28, rz: 31, rx: 16, side: 1, delay: 8 },
  { poly: "52% 50%, 100% 48%, 100% 77%, 47% 74%", dx: 245, dy: 86, rz: 22, rx: -24, side: 1, delay: 12 },
  { poly: "47% 74%, 100% 77%, 100% 100%, 50% 100%", dx: 195, dy: 185, rz: 17, rx: -20, side: 1, delay: 20 }
];

const CARD_CRACK_SVG = `
  <svg class="ge-idv-card-crack" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
    <g stroke="#ffffff" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 150,0 L 144,104 L 156,200 L 141,296 L 150,400" stroke-width="2.6" />
      <path d="M 144,104 L 0,88 M 156,200 L 0,212 M 141,296 L 0,312" stroke-width="1.7" />
      <path d="M 144,104 L 300,96 M 156,200 L 300,192 M 141,296 L 300,308" stroke-width="1.7" />
      <polygon points="150,164 176,184 172,218 150,234 126,214 130,182" stroke-width="1.2" opacity="0.85" />
    </g>
  </svg>
`;

export function createGenesisEntry({
  onOpenLoadModal,
  onOpenSettingsModal,
  onExitStage,
  onDifficultyChange,
  onGenesisComplete,
  onResumeStage
} = {}) {
  const rootEl = document.getElementById("genesis-entry-overlay");
  if (!rootEl) {
    return { open() {}, close() {}, isOpen: () => false, setAllowResume() {} };
  }

  const contentEl = document.getElementById("ge-stage-body");
  const topbarEl = document.getElementById("ge-topbar");
  const stepNavEl = document.getElementById("ge-step-crumb");
  const backBtnEl = document.getElementById("ge-back-btn");
  const resumeBtnEl = document.getElementById("ge-resume-btn");
  const loadBtnEl = document.getElementById("ge-load-btn");
  const bgLayerEl = document.getElementById("ge-world-backdrop");
  const photoBgEl = document.getElementById("ge-photo-bg");
  const photoBgPrevEl = document.getElementById("ge-photo-bg-prev");
  const errorBarEl = document.getElementById("ge-error-bar");
  const fxOverlayEl = document.getElementById("ge-fx-overlay");

  let activeBgUrl = "";
  let bgSwapRaf = 0;
  let bootDoneOnce = false;
  let isTransitioning = false;
  let portalKeyHandler = null;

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
    background: "出",
    mystic_code: "装",
    bloodline: "血",
    combat: "武",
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

  const state = {
    isOpen: false,
    allowResume: false,
    step: "boot",
    options: null,
    difficulty: "STANDARD",
    startMode: "master",
    sealStyle: "fujimaru",
    draftId: loadOrCreateDraftId(),

    masterFolio: 0,
    activeArchetypeId: "noble_scion",
    customElemMode: false,
    customOriginMode: false,
    showMasterFineDetails: false,
    servantFolio: 0,

    bodyRoll: null,
    talentRolls: {
      master: { roll_id: null, options: [], min_pick: 3, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] },
      servant: { roll_id: null, options: [], min_pick: 0, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] }
    },

    masterForm: {
      true_name: "",
      background_id: "clock_tower",
      lineage: "时钟塔系谱 · 延续数代的古老魔术家系",
      element: "火",
      origin: "探求",
      circuit_count: "",
      circuit_quality: "",
      alignment: "中立·善",
      mystic_codes: "家传蓄魔宝石",
      unified_note: "",
      appearance: "",
      personality: "",
      background: "",
      opening_hook: ""
    },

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

    selectedArchiveId: null,
    inheritSubMode: "master",
    inheritEligibility: null,
    cocAllocations: {},
    inheritOpeningHook: "",

    selectedScenarioId: "fsn_fuyuki",
    worldlineMode: "LOOSE",
    selectedTimeAnchorId: "semi_s1_month_prior",
    customStartDay: 1,
    customStartTime: "深夜",
    selectedStartLocation: "auto",
    seatMode: "irregular",
    replaceTargetId: "",
    retroReplaceEnabled: false,
    sandboxAllowExtra: false,
    sandboxAllowFgo: false,
    sandboxAllowDupClass: false,
    summonClass: "",
    summonCatalyst: "",
    summonResult: null,
    selectedSummonFacet: "",
    starting: false
  };

  function parseAlignmentParts(alStr) {
    const parts = String(alStr || "中立·善").split("·");
    const law = ALIGN_LAWS.includes(parts[0]) ? parts[0] : "中立";
    const moral = ALIGN_MORALS.includes(parts[1]) ? parts[1] : "善";
    return { law, moral };
  }

  function resetDraftId() {
    const fresh = `gd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    state.draftId = fresh;
    state.bodyRoll = null;
    state.masterFolio = 0;
    state.servantFolio = 0;
    state.summonResult = null;
    state.selectedSummonFacet = "";
    state.talentRolls = {
      master: { roll_id: null, options: [], min_pick: 3, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] },
      servant: { roll_id: null, options: [], min_pick: 0, max_pick: 3, rerolls_remaining: 1, max_rerolls: 1, selectedIds: [] }
    };
    try { sessionStorage.setItem(DRAFT_STORAGE_KEY, fresh); } catch { /* ignore */ }
  }

  function getSelectedScenario() {
    const list = state.options?.scenarios || [];
    return list.find(s => s.scenario_id === state.selectedScenarioId) || list[0] || null;
  }

  function getEffectiveAnchors(sc, wlMode = state.worldlineMode) {
    if (!sc) return [{ id: "auto", short: "自然切入", label: "依人物背景自然切入", allow_summon: false, locked_classes: [] }];
    if (sc.mode_anchors && Array.isArray(sc.mode_anchors[wlMode]) && sc.mode_anchors[wlMode].length) {
      return sc.mode_anchors[wlMode];
    }
    if (sc.scenario_id === "fsn_fuyuki" && sc.supports_servants) {
      if (wlMode === "STRICT") return FSN_MODE_ANCHORS.STRICT;
      if (wlMode === "LOOSE") return FSN_MODE_ANCHORS.LOOSE;
    }
    const raw = Array.isArray(sc.time_anchors) && sc.time_anchors.length
      ? sc.time_anchors
      : [{ id: "auto", label: "交由导演依背景切入" }];
    const mapped = raw.map(a => ({
      ...a,
      short: a.short || String(a.label || a.id).split(/[·（(]/)[0].trim().slice(0, 10),
      allow_summon: Boolean(sc.supports_servants && wlMode !== "STRICT"),
      locked_classes: wlMode === "STRICT" ? STANDARD_CLASSES : []
    }));
    if (wlMode === "SANDBOX" && !mapped.some(a => a.id === "custom")) {
      mapped.push({ id: "custom", short: "自定义时刻", label: "自定义切入天数与时段…", allow_summon: Boolean(sc.supports_servants), locked_classes: [] });
    }
    return mapped;
  }

  function syncModeAndAnchorDefaults(sc = getSelectedScenario()) {
    const anchors = getEffectiveAnchors(sc, state.worldlineMode);
    if (!anchors.some(a => a.id === state.selectedTimeAnchorId)) {
      state.selectedTimeAnchorId = anchors[0]?.id || "auto";
    }
    const curAnchor = anchors.find(a => a.id === state.selectedTimeAnchorId) || anchors[0];
    if (!sc?.supports_servants || state.worldlineMode === "STRICT" || curAnchor?.allow_summon === false) {
      state.seatMode = "canon";
      state.summonResult = null;
      state.selectedSummonFacet = "";
      if (curAnchor?.default_location) state.selectedStartLocation = curAnchor.default_location;
    } else if (state.seatMode === "canon") {
      state.seatMode = "irregular";
    }
    const locked = getLockedClassesForCurrentState(sc);
    if (state.summonClass && locked.has(state.summonClass)) state.summonClass = "";
  }

  function getLockedClassesForCurrentState(sc = getSelectedScenario()) {
    if (!sc || !sc.supports_servants) return new Set(STANDARD_CLASSES);
    if (state.worldlineMode === "STRICT") return new Set(STANDARD_CLASSES);
    if (state.worldlineMode === "SANDBOX") return new Set();
    const anchors = getEffectiveAnchors(sc, state.worldlineMode);
    const cur = anchors.find(a => a.id === state.selectedTimeAnchorId) || anchors[0];
    if (cur?.allow_retro_replace && state.retroReplaceEnabled) return new Set();
    return new Set(cur?.locked_classes || []);
  }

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
          { id: "STANDARD", name: "普通", en_name: "STANDARD" },
          { id: "HARDCORE", name: "硬核", en_name: "HARDCORE" },
          { id: "DESPAIR", name: "绝望", en_name: "DESPAIR" }
        ],
        start_modes: [],
        seal_styles: Object.keys(COMMAND_SEAL_STYLES).map(id => ({ id, name: COMMAND_SEAL_STYLES[id].label })),
        scenarios: [],
        legacy_archives: []
      };
    }
    syncModeAndAnchorDefaults();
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
    try {
      const res = await fetch("/api/genesis/roll_talents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: cleanRole, draft_id: state.draftId, is_reroll: Boolean(isReroll) })
      });
      if (!res.ok) {
        setError("天赋抽签失败，请确认本地后端已启动。");
        return false;
      }
      const data = await res.json();
      if (!data.ok) {
        if (data.error === "TALENT_REROLL_EXHAUSTED") slot.rerolls_remaining = 0;
        setError(data.message || `天赋抽签失败：${data.error || "未知错误"}`);
        return false;
      }
      if (data.draft_id) {
        state.draftId = data.draft_id;
        try { sessionStorage.setItem(DRAFT_STORAGE_KEY, data.draft_id); } catch { /* ignore */ }
      }
      slot.roll_id = data.roll_id;
      slot.options = data.options || [];
      slot.min_pick = Number(data.min_pick_count ?? (cleanRole === "servant" ? 0 : 3));
      slot.max_pick = Number(data.max_pick_count ?? data.pick_count ?? 3);
      slot.rerolls_remaining = Number(data.rerolls_remaining ?? 0);
      slot.max_rerolls = Number(data.max_rerolls ?? 1);
      if (!data.already_rolled || !slot.selectedIds.length) slot.selectedIds = [];
      return true;
    } catch {
      setError("无法连接本地后端进行天赋抽签。");
      return false;
    }
  }

  async function rollMasterBody(isReroll = false) {
    setError("");
    try {
      const res = await fetch("/api/genesis/roll_master_body", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft_id: state.draftId, is_reroll: Boolean(isReroll) })
      });
      if (!res.ok) {
        setError("身体级别抽签失败，请确认本地后端已启动。");
        return false;
      }
      const data = await res.json();
      if (!data.ok) {
        if (data.error === "BODY_REROLL_EXHAUSTED" && state.bodyRoll) state.bodyRoll.rerolls_remaining = 0;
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
    } catch {
      setError("无法连接本地后端进行体质抽签。");
      return false;
    }
  }

  async function rollServantPoints() {
    setError("");
    try {
      const res = await fetch("/api/genesis/roll_servant_points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        state.servantPool = data;
        state.servantForm.stats = { STR: "C", END: "C", AGI: "C", MANA: "C", LCK: "D", NP: "C" };
      }
    } catch { /* ignore */ }
  }

  function computeServantSpent() {
    return STAT_KEYS.reduce((sum, k) => sum + (STAT_COSTS[state.servantForm.stats[k]] || 0), 0);
  }

  function cleanupPortalKeyHandler() {
    if (portalKeyHandler) {
      window.removeEventListener("keydown", portalKeyHandler);
      portalKeyHandler = null;
    }
  }

  function updateHeader() {
    const sc = getSelectedScenario();
    const scTitle = sc ? sc.title : "WORLDLINE";
    const labels = {
      boot: "INITIALIZING",
      title: "CHALDEA ENGINE",
      world: "01 // WORLDLINE · 选择世界观",
      tarot: `02 // ${scTitle} · 命运与法则`,
      master: `03 // ${scTitle} · 灵基仪式档案`,
      servant: `03 // ${scTitle} · 英灵灵基铭刻`,
      inherit: `03 // ${scTitle} · 历代记录继承`
    };
    rootEl.dataset.step = state.step;
    const hideChrome = state.step === "boot" || state.step === "title";
    if (topbarEl) topbarEl.hidden = hideChrome;
    if (stepNavEl) stepNavEl.textContent = labels[state.step] || "CHALDEA";
    if (backBtnEl) backBtnEl.hidden = hideChrome;
    if (resumeBtnEl) resumeBtnEl.hidden = !state.allowResume || hideChrome;
  }

  function goBack() {
    if (isTransitioning) return;
    setError("");
    cleanupPortalKeyHandler();
    if (state.step === "world") state.step = "title";
    else if (state.step === "tarot") state.step = "world";
    else if (state.step === "master" || state.step === "servant" || state.step === "inherit") state.step = "tarot";
    render();
  }

  /* ==================== 转场 1：世界画框纵深穿界 ==================== */

  function triggerWorldPortalDive(cardEl, scenario, onDone) {
    if (isTransitioning) return;
    isTransitioning = true;
    rootEl.classList.add("is-portal-diving");
    if (cardEl) cardEl.classList.add("is-diving-target");
    if (fxOverlayEl) {
      const bgUrl = getWorldBackdropUrl(scenario?.scenario_id);
      fxOverlayEl.innerHTML = `
        <div class="ge-portal-warp">
          <div class="ge-portal-warp-img" style="background-image:url('${bgUrl}')"></div>
          <div class="ge-portal-warp-ring"></div>
        </div>
      `;
      fxOverlayEl.classList.add("active");
    }
    setTimeout(() => {
      setBackdropImage(getWorldBackdropUrl(scenario?.scenario_id));
      rootEl.classList.remove("is-portal-diving");
      onDone();
      setTimeout(() => {
        if (fxOverlayEl) {
          fxOverlayEl.classList.remove("active");
          fxOverlayEl.innerHTML = "";
        }
        isTransitioning = false;
      }, 280);
    }, 620);
  }

  /* ==================== 转场 2：《第五人格》四拍转场（卡片居中放大 -> 停顿冰裂 -> 从正中崩裂 -> 虚化失焦对焦至下一 PART） ==================== */

  function triggerTarotShatter(cardEl, preparePromiseFactory, onDone) {
    if (isTransitioning) return;
    isTransitioning = true;

    const prepPromise = Promise.resolve().then(preparePromiseFactory);
    const rect = cardEl ? cardEl.getBoundingClientRect() : { left: window.innerWidth / 2 - 145, top: window.innerHeight / 2 - 200, width: 290, height: 400 };
    const dx0 = Math.round(rect.left + rect.width / 2 - window.innerWidth / 2);
    const dy0 = Math.round(rect.top + rect.height / 2 - window.innerHeight / 2);
    const cardW = Math.round(rect.width || 290);
    const cardH = Math.round(rect.height || 396);
    const frameHtml = cardEl?.querySelector(".ge-tarot-frame-outer")?.outerHTML || cardEl?.innerHTML || "";

    if (cardEl) cardEl.style.visibility = "hidden";
    if (contentEl) contentEl.classList.add("is-tarot-receding");

    if (fxOverlayEl) {
      const cardPiecesHtml = IDV_CARD_SHARDS.map(p => `
        <div class="ge-idv-card-piece" style="
          clip-path: polygon(${p.poly});
          --ctx: ${p.dx}px;
          --cty: ${p.dy}px;
          --crz: ${p.rz}deg;
          --crx: ${p.rx}deg;
          --cside: ${p.side};
          --cdelay: ${p.delay}ms;
        ">${frameHtml}</div>
      `).join("");

      const glassShardsHtml = IDV_GLASS_SHARDS.map(s => `
        <div class="ge-idv-shard" style="
          clip-path: polygon(${s.poly});
          --tx: ${s.dx}px;
          --ty: ${s.dy}px;
          --rz: ${s.rz}deg;
          --rx: ${s.rx}deg;
          --delay: ${s.delay}ms;
        "></div>
      `).join("");

      fxOverlayEl.innerHTML = `
        <div class="ge-idv-glass-stage is-zooming">
          <div class="ge-idv-backdrop-dim"></div>
          <div class="ge-idv-blur-veil"></div>
          <div class="ge-idv-shards-wrap">${glassShardsHtml}</div>
          <div class="ge-idv-hero-card" style="width:${cardW}px; height:${cardH}px; --dx0:${dx0}px; --dy0:${dy0}px;">
            ${cardPiecesHtml}
            ${CARD_CRACK_SVG}
          </div>
          <div class="ge-idv-impact-flash"></div>
          <div class="ge-idv-center-seam"></div>
          ${CENTER_CRACK_SVG}
        </div>
      `;
      fxOverlayEl.classList.add("active");
    }

    const stg = fxOverlayEl?.querySelector(".ge-idv-glass-stage");
    // 第 1 拍（0~420ms）：点击的塔罗牌平滑滑向正中并放大
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (stg) stg.classList.add("is-zoomed");
      });
    });

    // 第 2 拍（420~830ms）：放大到位瞬间撞击出冰裂纹，进入约 410ms《第五人格》式屏息停顿
    setTimeout(() => {
      if (stg) stg.classList.add("is-cracked");

      // 第 3 拍（830~1350ms）：停顿结束，放大的卡片与钢化镜面突然从正中向左右炸裂，同时底层升起深景深虚化雾幕
      setTimeout(() => {
        if (stg) {
          stg.classList.remove("is-cracked");
          stg.classList.add("is-bursting");
        }

        // 第 4 拍（1350~1870ms）：碎裂结束接虚化过渡，切换下一 PART 并从虚化失焦平滑对焦显影
        setTimeout(async () => {
          await prepPromise;
          if (contentEl) {
            contentEl.classList.remove("is-tarot-receding");
            contentEl.classList.add("is-part-blur-init");
          }
          onDone();
          if (stg) stg.classList.add("is-blur-clearing");

          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (contentEl) {
                contentEl.classList.add("is-part-blur-enter");
                contentEl.classList.remove("is-part-blur-init");
              }
            });
          });

          setTimeout(() => {
            if (contentEl) contentEl.classList.remove("is-part-blur-enter");
            if (fxOverlayEl) {
              fxOverlayEl.classList.remove("active");
              fxOverlayEl.innerHTML = "";
            }
            isTransitioning = false;
          }, 520);
        }, 520);
      }, 410);
    }, 420);
  }

  /* ==================== Step 0: 月相周期折扇展开加载幕 ==================== */

  function preloadImage(url) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  async function renderBootLoader() {
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);
    const angles = [-64, -48, -32, -16, 0, 16, 32, 48, 64];
    const phaseNames = ["朔", "蛾眉", "上弦", "盈凸", "望", "亏凸", "下弦", "残", "晦"];

    contentEl.innerHTML = `
      <div class="ge-boot-screen">
        <div class="ge-moon-fan" aria-label="月相周期展开加载中">
          <svg class="ge-fan-arcs" viewBox="0 0 560 320" fill="none" aria-hidden="true">
            <path d="M 66 258 A 226 226 0 0 1 494 258" stroke="rgba(197, 179, 138, 0.34)" stroke-width="1" />
            <path d="M 114 258 A 174 174 0 0 1 446 258" stroke="rgba(232, 237, 245, 0.16)" stroke-width="0.85" stroke-dasharray="3 6" />
            <circle cx="280" cy="264" r="5" fill="rgba(197, 179, 138, 0.8)" />
            <circle cx="280" cy="264" r="14" stroke="rgba(197, 179, 138, 0.38)" stroke-width="0.9" />
          </svg>
          <div class="ge-fan-blades">
            ${angles.map((deg, idx) => `
              <div class="ge-fan-blade${idx === 4 ? " is-full-moon" : ""}" style="--target-deg:${deg}deg; --blade-idx:${idx};">
                <div class="ge-fan-moon">${renderLunarPhaseDiscSvg(idx, idx === 4 ? 17 : 12)}</div>
                <span class="ge-fan-phase-lbl">${phaseNames[idx]}</span>
                <span class="ge-fan-rib"></span>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="ge-boot-caption">
          <span class="ge-boot-kicker">LUNAR CYCLE // SYNCHRONIZING LEYLINES</span>
          <p id="ge-boot-status" class="ge-boot-status">正在展开灵子观测折扇与世界线目录……</p>
        </div>
      </div>
    `;

    const minDelay = new Promise(r => setTimeout(r, 1450));
    const loadTask = (async () => {
      const opts = await ensureOptionsLoaded(true);
      const firstSc = (opts?.scenarios || [])[0];
      await Promise.all([
        preloadImage(DEFAULT_CHAMBER_BG),
        firstSc ? preloadImage(getWorldBackdropUrl(firstSc.scenario_id)) : Promise.resolve()
      ]);
    })();

    await Promise.all([minDelay, loadTask]);
    bootDoneOnce = true;
    if (state.isOpen && state.step === "boot") {
      state.step = "title";
      render();
    }
  }

  /* ==================== Step 1: 极简主标题界面 ==================== */

  function renderTitleScreen() {
    cleanupPortalKeyHandler();
    bgLayerEl.dataset.world = "";
    setBackdropImage(DEFAULT_CHAMBER_BG);

    contentEl.innerHTML = `
      <div class="ge-title-screen">
        <div class="ge-title-brand">
          <div class="ge-title-astrolabe">${ASTROLABE_CREST_SVG}</div>
          <span class="ge-title-eyebrow">TYPE-MOON NARRATIVE SANDBOX</span>
          <h1 class="ge-title-heading">CHALDEA ENGINE</h1>
          <div class="ge-hairline-rule" aria-hidden="true"><span></span><i></i><span></span></div>
        </div>

        <nav class="ge-title-menu" aria-label="主标题菜单">
          ${state.allowResume ? `
            <button type="button" id="ge-title-resume" class="ge-title-item is-resume">
              <span class="ge-title-zh">继续</span>
              <span class="ge-title-en">RESUME CHRONICLE</span>
            </button>
          ` : ""}
          <button type="button" id="ge-title-new" class="ge-title-item">
            <span class="ge-title-zh">新建</span>
            <span class="ge-title-en">NEW CHRONICLE</span>
          </button>
          <button type="button" id="ge-title-load" class="ge-title-item">
            <span class="ge-title-zh">载入</span>
            <span class="ge-title-en">LOAD RECORD</span>
          </button>
          <button type="button" id="ge-title-settings" class="ge-title-item">
            <span class="ge-title-zh">设置</span>
            <span class="ge-title-en">CONFIGURATION</span>
          </button>
          <button type="button" id="ge-title-exit" class="ge-title-item is-muted">
            <span class="ge-title-zh">退出</span>
            <span class="ge-title-en">EXIT PLUGIN</span>
          </button>
        </nav>

        <footer class="ge-title-standby-note" id="ge-title-standby-note" hidden>
          插件已退出，后台服务已停止；如窗口未自动关闭，请直接关闭此页面。
        </footer>
      </div>
    `;

    const resumeEl = document.getElementById("ge-title-resume");
    if (resumeEl) {
      resumeEl.addEventListener("click", () => {
        close();
        if (typeof onResumeStage === "function") onResumeStage();
      });
    }
    document.getElementById("ge-title-new").addEventListener("click", () => { state.step = "world"; render(); });
    document.getElementById("ge-title-load").addEventListener("click", () => { if (typeof onOpenLoadModal === "function") onOpenLoadModal(); });
    document.getElementById("ge-title-settings").addEventListener("click", () => { if (typeof onOpenSettingsModal === "function") onOpenSettingsModal(); });
    const exitEl = document.getElementById("ge-title-exit");
    exitEl.addEventListener("click", async () => {
      exitEl.disabled = true;
      const noteEl = document.getElementById("ge-title-standby-note");
      if (noteEl) {
        noteEl.textContent = "正在退出插件并停止后台服务…";
        noteEl.hidden = false;
      }
      if (typeof onExitStage === "function") onExitStage();
      let shutdownOk = false;
      let errStatus = 0;
      try {
        const res = await fetch("/api/system/shutdown", { method: "POST" });
        if (res.ok) {
          shutdownOk = true;
        } else {
          errStatus = res.status;
        }
      } catch {
        // 服务在响应前退出导致连接断开，视为退出成功
        shutdownOk = true;
      }
      if (!shutdownOk) {
        exitEl.disabled = false;
        if (noteEl) {
          noteEl.textContent = errStatus === 405 || errStatus === 404
            ? `退出接口未生效（HTTP ${errStatus}），请先重启后台服务加载最新代码。`
            : `退出失败（HTTP ${errStatus}），请稍后重试或手动关闭后台进程。`;
        }
        return;
      }
      if (noteEl) {
        noteEl.textContent = "插件已退出，后台服务已停止；如浏览器未自动关闭此页，请直接关闭标签页。";
      }
      try { window.close(); } catch { /* ignore */ }
    });
  }

  /* ==================== Step 2: 无左栏 · 3D 纵深世界画廊 ==================== */

  function signedCircularOffset(idx, activeIdx, total) {
    if (total <= 1) return 0;
    let diff = idx - activeIdx;
    const half = total / 2;
    while (diff > half) diff -= total;
    while (diff <= -half) diff += total;
    return diff;
  }

  function applyPortalDepthTransforms(cards, activeIdx) {
    const total = cards.length;
    cards.forEach((card, idx) => {
      const diff = signedCircularOffset(idx, activeIdx, total);
      card.classList.remove("is-center", "is-near", "is-far");
      if (diff === 0) {
        card.classList.add("is-center");
        card.style.transform = "translate3d(0px, 0px, 0px) rotateY(0deg) scale(1)";
        card.style.opacity = "1";
        card.style.zIndex = "40";
        card.style.pointerEvents = "auto";
      } else if (Math.abs(diff) === 1) {
        card.classList.add("is-near");
        const dir = diff > 0 ? 1 : -1;
        card.style.transform = `translate3d(${dir * 340}px, ${dir * -16}px, -290px) rotateY(${dir * -16}deg) scale(0.84)`;
        card.style.opacity = "0.52";
        card.style.zIndex = "25";
        card.style.pointerEvents = "auto";
      } else if (Math.abs(diff) === 2) {
        card.classList.add("is-far");
        const dir = diff > 0 ? 1 : -1;
        card.style.transform = `translate3d(${dir * 570}px, ${dir * -32}px, -580px) rotateY(${dir * -24}deg) scale(0.68)`;
        card.style.opacity = "0.2";
        card.style.zIndex = "15";
        card.style.pointerEvents = "auto";
      } else {
        card.style.transform = "translate3d(0px, 0px, -900px) scale(0.5)";
        card.style.opacity = "0";
        card.style.zIndex = "5";
        card.style.pointerEvents = "none";
      }
    });
  }

  function renderWorldPortalGallery() {
    cleanupPortalKeyHandler();
    const allScenarios = state.options?.scenarios || [];
    if (!allScenarios.length) {
      contentEl.innerHTML = `<div class="ge-empty-center">未检测到可用世界线档案</div>`;
      return;
    }

    let activeIdx = allScenarios.findIndex(s => s.scenario_id === state.selectedScenarioId);
    if (activeIdx < 0) activeIdx = 0;
    state.selectedScenarioId = allScenarios[activeIdx].scenario_id;
    bgLayerEl.dataset.world = allScenarios[activeIdx].scenario_id;
    setBackdropImage(getWorldBackdropUrl(allScenarios[activeIdx].scenario_id));

    contentEl.innerHTML = `
      <div class="ge-portal-gallery" id="ge-portal-gallery">
        <div class="ge-portal-corridor" role="listbox" aria-label="选择世界观">
          ${allScenarios.map((sc, idx) => {
            const url = getWorldBackdropUrl(sc.scenario_id);
            return `
              <article
                role="option"
                tabindex="0"
                aria-selected="${idx === activeIdx}"
                class="ge-portal-frame"
                data-portal-idx="${idx}"
                data-scenario-id="${esc(sc.scenario_id)}">
                <div class="ge-portal-img" style="background-image:url('${url}')"></div>
                <div class="ge-portal-scrim"></div>
                ${CARD_CORNERS_HTML}
                <div class="ge-portal-top">
                  <span class="ge-portal-era">A.D. ${esc(sc.timeline_year)}</span>
                  <span class="ge-portal-branch">${sc.supports_servants ? "HOLY GRAIL RITUAL" : "MYSTERY CHRONICLE"}</span>
                </div>
                <div class="ge-portal-bottom">
                  <span class="ge-portal-sub">${esc(sc.subtitle || "")}</span>
                  <h2 class="ge-portal-title">${esc(sc.title)}</h2>
                  <div class="ge-portal-enter-cue">
                    <span>点击穿入此界</span>
                    <i aria-hidden="true">→</i>
                  </div>
                </div>
              </article>
            `;
          }).join("")}
        </div>

        <footer class="ge-portal-dock">
          <button type="button" id="ge-portal-prev" class="ge-nav-btn" aria-label="上一个世界">◁ 上一界</button>
          <div class="ge-portal-ticks-wrap">
            ${renderSegmentedBar({
              items: allScenarios.map((sc, idx) => ({
                value: String(idx),
                label: `${String(idx + 1).padStart(2, "0")} · ${sc.timeline_year}`
              })),
              activeValue: String(activeIdx),
              dataAttr: "data-tick-idx",
              compact: true
            })}
          </div>
          <button type="button" id="ge-portal-next" class="ge-nav-btn" aria-label="下一个世界">下一界 ▷</button>
        </footer>
      </div>
    `;

    const cards = Array.from(contentEl.querySelectorAll(".ge-portal-frame"));
    const tickBarEl = contentEl.querySelector(".ge-portal-ticks-wrap .tm-seg-bar");
    const tickBtns = Array.from(contentEl.querySelectorAll("[data-tick-idx]"));
    applyPortalDepthTransforms(cards, activeIdx);

    function switchTo(nextRaw) {
      if (isTransitioning) return;
      const total = allScenarios.length;
      const next = ((nextRaw % total) + total) % total;
      if (next === activeIdx) return;
      activeIdx = next;
      const sc = allScenarios[activeIdx];
      state.selectedScenarioId = sc.scenario_id;
      syncModeAndAnchorDefaults(sc);
      applyPortalDepthTransforms(cards, activeIdx);
      cards.forEach((c, i) => c.setAttribute("aria-selected", i === activeIdx ? "true" : "false"));
      if (tickBarEl) tickBarEl.style.setProperty("--seg-idx", String(activeIdx));
      tickBtns.forEach((t, i) => t.classList.toggle("active", i === activeIdx));
      bgLayerEl.dataset.world = sc.scenario_id;
      setBackdropImage(getWorldBackdropUrl(sc.scenario_id));
    }

    function enterActiveWorld() {
      const sc = allScenarios[activeIdx];
      const activeCard = cards[activeIdx];
      syncModeAndAnchorDefaults(sc);
      cleanupPortalKeyHandler();
      triggerWorldPortalDive(activeCard, sc, () => {
        state.step = "tarot";
        render();
      });
    }

    cards.forEach(card => {
      card.addEventListener("click", () => {
        const idx = Number(card.dataset.portalIdx);
        if (idx === activeIdx) enterActiveWorld();
        else switchTo(idx);
      });
    });
    tickBtns.forEach(t => t.addEventListener("click", () => switchTo(Number(t.dataset.tickIdx))));
    document.getElementById("ge-portal-prev").addEventListener("click", () => switchTo(activeIdx - 1));
    document.getElementById("ge-portal-next").addEventListener("click", () => switchTo(activeIdx + 1));

    let wheelLockUntil = 0;
    const galleryEl = document.getElementById("ge-portal-gallery");
    if (galleryEl) {
      galleryEl.addEventListener("wheel", e => {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(delta) < 12) return;
        e.preventDefault();
        const now = Date.now();
        if (now < wheelLockUntil) return;
        wheelLockUntil = now + 190;
        switchTo(activeIdx + (delta > 0 ? 1 : -1));
      }, { passive: false });

      let dragX = null;
      galleryEl.addEventListener("pointerdown", e => { dragX = e.clientX; });
      galleryEl.addEventListener("pointerup", e => {
        if (dragX === null) return;
        const dx = e.clientX - dragX;
        dragX = null;
        if (Math.abs(dx) > 48) switchTo(activeIdx + (dx < 0 ? 1 : -1));
      });
    }

    portalKeyHandler = e => {
      if (state.step !== "world" || !state.isOpen || isTransitioning) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); switchTo(activeIdx - 1); }
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); switchTo(activeIdx + 1); }
      else if (e.key === "Enter") { e.preventDefault(); enterActiveWorld(); }
    };
    window.addEventListener("keydown", portalKeyHandler);
  }

  /* ==================== Step 3: AI 档位条世界法则 + 黑金塔罗抉择（第五人格镜面碎裂） ==================== */

  function renderTarotSelection() {
    cleanupPortalKeyHandler();
    const sc = getSelectedScenario();
    if (sc) {
      bgLayerEl.dataset.world = sc.scenario_id;
      setBackdropImage(getWorldBackdropUrl(sc.scenario_id));
    }
    syncModeAndAnchorDefaults(sc);

    const diffs = state.options?.difficulties || [
      { id: "STANDARD", name: "普通" },
      { id: "HARDCORE", name: "硬核" },
      { id: "DESPAIR", name: "绝望" }
    ];
    const anchors = getEffectiveAnchors(sc, state.worldlineMode);
    const curAnchor = anchors.find(a => a.id === state.selectedTimeAnchorId) || anchors[0];
    const archiveCount = (state.options?.legacy_archives || []).length;
    const supportsServants = Boolean(sc?.supports_servants);

    const tarotCards = [
      {
        id: "master",
        numeral: "I",
        arcana: supportsServants ? "THE MAGUS" : "THE PROTAGONIST",
        title: supportsServants ? "御主" : "当事人",
        caption: supportsServants
          ? (state.worldlineMode === "STRICT" ? "以人类魔术师之身卷入既定七骑战局" : "构筑魔术回路与执念，执掌令咒参战")
          : "以魔术师、退魔混血或局外人之身踏入怪异夜色",
        enabled: true
      },
      {
        id: "servant",
        numeral: "II",
        arcana: "THE HEROIC SPIRIT",
        title: "从者",
        caption: supportsServants ? "自英灵座响应呼唤，铭刻六维参数与宝具真名" : "此世界线不存在圣杯英灵召唤仪式",
        enabled: supportsServants
      },
      {
        id: "inherit",
        numeral: "III",
        arcana: "THE CHRONICLE",
        title: "继承",
        caption: archiveCount > 0 ? `自 ${archiveCount} 份已结案记录延续因果` : "尚无已归档的历代世界线记录",
        enabled: true,
        badge: `ARCHIVE · ${archiveCount}`
      }
    ];

    contentEl.innerHTML = `
      <div class="ge-tarot-screen">
        <section class="ge-law-console" aria-label="世界法则滑轨">
          <div class="ge-law-top-split">
            <div class="ge-law-cell">
              <span class="ge-law-label">INTENSITY // 烈度轨</span>
              ${renderSegmentedBar({
                items: diffs.map(d => ({ value: d.id, label: d.name })),
                activeValue: state.difficulty,
                dataAttr: "data-diff"
              })}
            </div>
            <div class="ge-law-cell">
              <span class="ge-law-label">CAUSALITY // 世界线约束</span>
              ${renderSegmentedBar({
                items: [
                  { value: "STRICT", label: "原著模式" },
                  { value: "LOOSE", label: "半沙盒" },
                  { value: "SANDBOX", label: "自由沙盒" }
                ],
                activeValue: state.worldlineMode,
                dataAttr: "data-wl-mode"
              })}
            </div>
          </div>

          <div class="ge-law-timeline-row">
            <span class="ge-law-label">TEMPORAL ANCHOR // 切入时间轴</span>
            ${renderSegmentedBar({
              items: anchors.map(a => ({
                value: a.id,
                label: a.short || a.label,
                sub: a.sub || ""
              })),
              activeValue: state.selectedTimeAnchorId,
              dataAttr: "data-anchor-id"
            })}
            ${curAnchor?.note ? `<p class="ge-law-note">◆ ${esc(curAnchor.note)}</p>` : ""}
          </div>
        </section>

        <div class="ge-tarot-row" role="list">
          ${tarotCards.map(c => `
            <button type="button"
              class="ge-tarot-card${!c.enabled ? " is-disabled" : ""}"
              data-tarot-mode="${c.id}"
              ${!c.enabled ? "disabled" : ""}>
              <div class="ge-tarot-frame-outer">
                <div class="ge-tarot-frame-inner">
                  <div class="ge-tarot-head">
                    <span class="ge-tarot-num">${c.numeral}</span>
                    <span class="ge-tarot-moon">${renderLunarPhaseDiscSvg(c.id === "master" ? 2 : (c.id === "servant" ? 4 : 6), 8)}</span>
                  </div>
                  <div class="ge-tarot-art">
                    ${renderTarotArcanaSvg(c.id)}
                  </div>
                  <div class="ge-tarot-foot">
                    ${c.badge ? `<span class="ge-tarot-badge">${esc(c.badge)}</span>` : ""}
                    <span class="ge-tarot-arcana">${c.arcana}</span>
                    <strong class="ge-tarot-title">${c.title}</strong>
                    <p class="ge-tarot-cap">${esc(c.caption)}</p>
                  </div>
                </div>
              </div>
            </button>
          `).join("")}
        </div>
      </div>
    `;

    contentEl.querySelectorAll("[data-diff]").forEach(btn => {
      btn.addEventListener("click", () => {
        applyDifficultyTheme(btn.dataset.diff, true);
        const bar = btn.closest(".tm-seg-bar");
        if (bar) {
          bar.style.setProperty("--seg-idx", btn.dataset.segIdx);
          bar.querySelectorAll(".tm-seg-item").forEach(b => b.classList.toggle("active", b === btn));
        }
      });
    });

    contentEl.querySelectorAll("[data-wl-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.worldlineMode = btn.dataset.wlMode;
        syncModeAndAnchorDefaults(sc);
        render();
      });
    });

    contentEl.querySelectorAll("[data-anchor-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.selectedTimeAnchorId = btn.dataset.anchorId;
        syncModeAndAnchorDefaults(sc);
        render();
      });
    });

    contentEl.querySelectorAll(".ge-tarot-card:not([disabled])").forEach(cardEl => {
      cardEl.addEventListener("click", () => {
        const m = cardEl.dataset.tarotMode;
        setError("");
        triggerTarotShatter(
          cardEl,
          async () => {
            if (m === "master") {
              state.startMode = "master";
              state.masterFolio = 0;
              await Promise.all([
                !state.bodyRoll ? rollMasterBody(false) : Promise.resolve(),
                !state.talentRolls.master.options.length ? rollTalents("master", false) : Promise.resolve()
              ]);
            } else if (m === "servant") {
              state.startMode = "servant";
              state.servantFolio = 0;
              await Promise.all([
                !state.servantPool ? rollServantPoints() : Promise.resolve(),
                !state.talentRolls.servant.options.length ? rollTalents("servant", false) : Promise.resolve()
              ]);
            } else {
              await ensureOptionsLoaded(true);
              state.startMode = "inherit_master";
            }
          },
          () => {
            state.step = m;
            render();
          }
        );
      });
    });
  }

  /* ==================== 公共：天赋牌抽选区 ==================== */

  function renderTalentPickerHtml(role = activeTalentRole()) {
    const slot = getTalentSlot(role);
    const picked = new Set(slot.selectedIds);
    const isServant = role === "servant";
    const rerollLeft = Number(slot.rerolls_remaining ?? 0);
    const aiFill = isServant ? Math.max(0, slot.max_pick - picked.size) : 0;

    return `
      <div class="tm-sheet-section" data-talent-role="${role}">
        <div class="tm-sec-header">
          <div>
            <span class="ge-law-label">${isServant ? "PERSONAL SKILLS // 固有技能（可留空交由导演补全）" : "INNATE TALENTS // 固有天赋牌组"}</span>
            <p class="ge-muted-hint">${isServant ? `已选 ${picked.size} / ${slot.max_pick}（其余 ${aiFill} 项将结合传说自动补全）` : `请从牌组中点选 ${slot.max_pick} 项刻印（已选 ${picked.size} / ${slot.max_pick}）`}</p>
          </div>
          <button type="button" id="ge-reroll-talents" class="ge-nav-btn"${rerollLeft <= 0 ? " disabled" : ""}>
            ${rerollLeft > 0 ? `◇ 重新洗牌 (${rerollLeft})` : "牌组已锁定"}
          </button>
        </div>
        <div class="ge-talent-grid">
          ${slot.options.map(opt => {
            const isOn = picked.has(opt.skill_id);
            const rankTxt = opt.rank || TALENT_CAT_SHORT[opt.category] || "◆";
            const catTxt = opt.category_label || opt.source_char_name || TALENT_CAT_SHORT[opt.category] || "";
            return `
              <button type="button" class="ge-talent-card${isOn ? " selected" : ""}" data-skill-id="${esc(opt.skill_id)}" aria-pressed="${isOn}">
                <div class="ge-skill-rank-diamond"><span>${esc(rankTxt)}</span></div>
                <div class="ge-talent-body">
                  <div class="ge-talent-top">
                    <strong class="ge-talent-name">${esc(opt.name)}</strong>
                    ${catTxt ? `<span class="ge-talent-src">${esc(catTxt)}</span>` : ""}
                  </div>
                  <p class="ge-talent-desc">${esc(opt.description || "")}</p>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function bindTalentEvents(role = activeTalentRole()) {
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
            setError(`最多刻印 ${slot.max_pick} 项固有天赋。`);
            return;
          }
          setError("");
          slot.selectedIds.push(sid);
        }
        render();
      });
    });
    const rerollBtn = document.getElementById("ge-reroll-talents");
    if (rerollBtn) {
      rerollBtn.addEventListener("click", async () => {
        if (Number(slot.rerolls_remaining ?? 0) <= 0) return;
        rerollBtn.disabled = true;
        await rollTalents(role, true);
        render();
      });
    }
  }

  /* ==================== Step 4A: 清爽单页工坊式三折页建档 ==================== */

  function renderMasterSummonAltarHtml(sc) {
    if (!sc?.supports_servants) {
      return `
        <div class="tm-sheet-section ge-altar-muted">
          <span class="ge-law-label">MYSTERY RULE // 世界基盘</span>
          <p class="ge-altar-prose">《${esc(sc?.title || "")}》不存在圣杯从者召唤系统，你将以自身魔术、礼装与天赋直面夜色中的怪异。</p>
        </div>
      `;
    }

    const anchors = getEffectiveAnchors(sc, state.worldlineMode);
    const curAnchor = anchors.find(a => a.id === state.selectedTimeAnchorId) || anchors[0];

    if (state.worldlineMode === "STRICT" || curAnchor?.allow_summon === false) {
      return `
        <div class="tm-sheet-section ge-altar-muted">
          <span class="ge-law-label">CANON LOCK // 原著因果锁</span>
          <p class="ge-altar-prose">${esc(curAnchor?.note || "原著模式下圣杯七骑已按宿命锁定，创世阶段不开放从者召唤。")}</p>
        </div>
      `;
    }

    const lockedSet = getLockedClassesForCurrentState(sc);
    const isSandbox = state.worldlineMode === "SANDBOX";
    const classPool = (isSandbox && state.sandboxAllowExtra)
      ? [...STANDARD_CLASSES, ...EXTRA_CLASSES]
      : STANDARD_CLASSES;
    const canRetro = Boolean(curAnchor?.allow_retro_replace);

    return `
      <div class="tm-sheet-section">
        <div class="tm-sec-header">
          <div>
            <span class="ge-law-label">SUMMONING ALTAR // 圣杯召唤祭坛（可留空进入局内再召）</span>
            <p class="ge-muted-hint">${isSandbox ? "自由沙盒：可任选职阶或开启下方规则拨杆。" : "半沙盒：带锁职阶在此时间节点已现界或受宿命保护。"}</p>
          </div>
          <div class="ge-altar-actions">
            ${state.summonResult?.ok ? `<button type="button" id="ge-clear-summon" class="ge-nav-btn">解除预召</button>` : ""}
            <button type="button" id="ge-do-summon" class="ge-btn-gold">${state.summonResult?.ok ? "❖ 重新呼唤" : "❖ 奏响召唤咒文"}</button>
          </div>
        </div>

        ${canRetro ? `
          <div class="tm-form-row">
            <div class="tm-row-label"><strong>回溯占槽</strong><span>RETRO SLOT</span></div>
            <div class="tm-row-ctrl">
              ${renderSegmentedBar({
                items: [
                  { value: "off", label: "仅召空缺第七席 Saber" },
                  { value: "on", label: "允许顶替已归位六骑" }
                ],
                activeValue: state.retroReplaceEnabled ? "on" : "off",
                dataAttr: "data-retro-mode",
                compact: true
              })}
            </div>
          </div>
        ` : ""}

        ${isSandbox ? `
          <div class="tm-form-row">
            <div class="tm-row-label"><strong>破格规则</strong><span>OVERRIDES</span></div>
            <div class="tm-row-ctrl tm-toggle-pills">
              <button type="button" class="tm-elastic-chip${state.sandboxAllowExtra ? " active" : ""}" data-sb-toggle="extra"><span>Extra 特殊职阶</span></button>
              <button type="button" class="tm-elastic-chip${state.sandboxAllowFgo ? " active" : ""}" data-sb-toggle="fgo"><span>FGO 灵基池</span></button>
              <button type="button" class="tm-elastic-chip${state.sandboxAllowDupClass ? " active" : ""}" data-sb-toggle="dup"><span>允许同职阶重复</span></button>
            </div>
          </div>
        ` : ""}

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>呼唤职阶</strong><span>CLASS SIGIL</span></div>
          <div class="tm-row-ctrl">
            <div class="tm-class-strip">
              <button type="button" class="tm-class-item${state.summonClass === "" ? " active" : ""}" data-pick-class="">
                <span class="ge-sigil-ring">❖</span>
                <small>相性随机</small>
              </button>
              ${classPool.map(cls => {
                const isLocked = lockedSet.has(cls);
                const isOn = state.summonClass === cls;
                return `
                  <button type="button"
                    class="tm-class-item${isOn ? " active" : ""}${isLocked ? " is-locked" : ""}"
                    data-pick-class="${cls}"
                    ${isLocked ? "disabled title=\"该时间节点此席位已锁定\"" : ""}>
                    ${renderClassCrestSvg(cls, 26)}
                    <small>${cls}${isLocked ? " · 锁" : ""}</small>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>概念触媒</strong><span>CATALYST</span></div>
          <div class="tm-row-ctrl">
            <input id="ge-summon-catalyst" class="tm-clean-input" type="text" maxlength="60" value="${esc(state.summonCatalyst)}" placeholder="选填圣遗物线索（如：圆桌残片、赤枝枪尖、金羊毛；留空依御主相性感召）……" />
          </div>
        </div>

        ${state.summonResult?.ok ? `
          <div class="ge-summon-reveal">
            <div class="ge-summon-res-crest">${renderClassCrestSvg(state.summonResult.servant.class_name, 42)}</div>
            <div class="ge-summon-res-body">
              <div class="ge-summon-res-head">
                <strong>${esc(state.summonResult.servant.true_name)}</strong>
                <span class="ge-rank-badge">${esc(state.summonResult.servant.class_name)}</span>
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
    `;
  }

  function renderMasterBuilder() {
    const sc = getSelectedScenario();
    if (sc) setBackdropImage(getWorldBackdropUrl(sc.scenario_id));
    const f = state.masterForm;
    const br = state.bodyRoll;
    const seals = state.options?.seal_styles || [];
    const masterSlot = getTalentSlot("master");
    const folio = state.masterFolio;
    const supportsServants = Boolean(sc?.supports_servants);
    const locs = Array.isArray(sc?.locations) ? sc.locations : [];

    const isPresetElem = ELEMENT_SEGMENTS.slice(0, -1).includes(f.element) && !state.customElemMode;
    const activeElemSeg = isPresetElem ? f.element : "自定义";

    const isPresetOrigin = ORIGIN_SEGMENTS.slice(0, -1).includes(f.origin) && !state.customOriginMode;
    const activeOriginSeg = isPresetOrigin ? f.origin : "自定义";

    const { law: curLaw, moral: curMoral } = parseAlignmentParts(f.alignment);

    let folioBodyHtml = "";
    if (folio === 0) {
      folioBodyHtml = `
        <!-- 顶部悬浮伸缩原型手风琴条 -->
        <div class="tm-archetype-strip" role="list" aria-label="经典出身原型">
          ${MASTER_ARCHETYPES.map(a => `
            <button type="button" class="tm-archetype-card${state.activeArchetypeId === a.id ? " active" : ""}" data-archetype="${a.id}">
              <strong>${esc(a.label)}</strong>
              <span>${esc(a.sub)}</span>
            </button>
          `).join("")}
        </div>

        <!-- 清爽对齐的左标右控属性表单 -->
        <div class="tm-sheet-section">
          <div class="tm-form-row">
            <div class="tm-row-label"><strong>真名与门派</strong><span>IDENTITY *</span></div>
            <div class="tm-row-ctrl tm-dual-inputs">
              <input id="ge-m-name" class="tm-clean-input is-name" type="text" maxlength="32" value="${esc(f.true_name)}" placeholder="铭刻角色真名（必填）……" />
              <input id="ge-m-lineage" class="tm-clean-input" type="text" maxlength="48" value="${esc(f.lineage)}" placeholder="所属家系或组织（例：时钟塔天体科）" />
            </div>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>魔术属性</strong><span>ELEMENT</span></div>
            <div class="tm-row-ctrl">
              ${renderSegmentedBar({
                items: ELEMENT_SEGMENTS.map(e => ({ value: e, label: e })),
                activeValue: activeElemSeg,
                dataAttr: "data-pick-elem",
                compact: true
              })}
              ${activeElemSeg === "自定义" ? `
                <input id="ge-m-element" class="tm-clean-input tm-sub-input" type="text" maxlength="24" value="${esc(ELEMENT_SEGMENTS.slice(0, -1).includes(f.element) ? "" : f.element)}" placeholder="输入自定义架空属性（如：剑 / 水银 / 星）……" />
              ` : ""}
            </div>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>根源之起源</strong><span>ORIGIN</span></div>
            <div class="tm-row-ctrl">
              ${renderSegmentedBar({
                items: ORIGIN_SEGMENTS.map(o => ({ value: o, label: o })),
                activeValue: activeOriginSeg,
                dataAttr: "data-pick-origin",
                compact: true
              })}
              ${activeOriginSeg === "自定义" ? `
                <input id="ge-m-origin" class="tm-clean-input tm-sub-input" type="text" maxlength="24" value="${esc(ORIGIN_SEGMENTS.slice(0, -1).includes(f.origin) ? "" : f.origin)}" placeholder="输入自定义起源……" />
              ` : ""}
            </div>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>性格阵营</strong><span>${esc(f.alignment)}</span></div>
            <div class="tm-row-ctrl tm-dual-seg">
              ${renderSegmentedBar({
                items: ALIGN_LAWS.map(l => ({ value: l, label: l })),
                activeValue: curLaw,
                dataAttr: "data-align-law",
                compact: true
              })}
              ${renderSegmentedBar({
                items: ALIGN_MORALS.map(m => ({ value: m, label: m })),
                activeValue: curMoral,
                dataAttr: "data-align-moral",
                compact: true
              })}
            </div>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>随身礼装</strong><span>MYSTIC CODES</span></div>
            <div class="tm-row-ctrl">
              <input id="ge-m-codes" class="tm-clean-input" type="text" maxlength="100" value="${esc(f.mystic_codes)}" placeholder="逗号分隔随身礼装或信物（选填，例：蓄魔宝石, 银怀表）" />
            </div>
          </div>
        </div>
      `;
    } else if (folio === 1) {
      const bodyRerollLeft = Number(br?.rerolls_remaining ?? 0);
      const counts = br?.allowed_counts || [f.circuit_count || "普通"];
      const quals = br?.allowed_qualities || [f.circuit_quality || "普通"];

      folioBodyHtml = `
        <div class="tm-sheet-section">
          <div class="tm-sec-header">
            <div>
              <span class="ge-law-label">MAGIC CIRCUITS // 先天魔术回路测定</span>
              <strong class="ge-circuit-title">${esc(br?.tier_label || "回路测定完毕")}</strong>
              <p class="ge-muted-hint">${esc(br?.tier_note || "")}</p>
            </div>
            <button type="button" id="ge-reroll-body" class="ge-nav-btn"${bodyRerollLeft <= 0 ? " disabled" : ""}>
              ${bodyRerollLeft > 0 ? `◇ 重测资质 (${bodyRerollLeft})` : "资质已锁定"}
            </button>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>回路数量</strong><span>QUANTITY</span></div>
            <div class="tm-row-ctrl">
              ${renderSegmentedBar({
                items: counts.map(c => ({ value: c, label: c })),
                activeValue: f.circuit_count,
                dataAttr: "data-c-count",
                compact: true
              })}
            </div>
          </div>

          <div class="tm-form-row">
            <div class="tm-row-label"><strong>回路质量</strong><span>QUALITY</span></div>
            <div class="tm-row-ctrl">
              ${renderSegmentedBar({
                items: quals.map(q => ({ value: q, label: q })),
                activeValue: f.circuit_quality,
                dataAttr: "data-c-qual",
                compact: true
              })}
            </div>
          </div>

          ${supportsServants ? `
            <div class="tm-form-row">
              <div class="tm-row-label"><strong>令咒圣痕</strong><span>COMMAND SEAL</span></div>
              <div class="tm-row-ctrl">
                <div class="tm-seal-strip">
                  ${seals.map(s => `
                    <button type="button" class="tm-seal-item${state.sealStyle === s.id ? " selected" : ""}" data-seal-style="${esc(s.id)}">
                      <div class="ge-seal-thumb">${renderMiniSealSvg(s.id, 40)}</div>
                      <small>${esc(s.name)}</small>
                    </button>
                  `).join("")}
                </div>
              </div>
            </div>
          ` : ""}
        </div>

        ${renderTalentPickerHtml("master")}
      `;
    } else {
      folioBodyHtml = `
        <div class="tm-sheet-section">
          <div class="tm-sec-header">
            <div>
              <span class="ge-law-label">CHRONICLE LETTER // 执念与入局信笺（选填）</span>
              <p class="ge-muted-hint">用一段话自由写下你的过往、圣杯执念或推门入局的那一幕；留空则由导演依出身自动开演。</p>
            </div>
          </div>

          ${state.worldlineMode === "SANDBOX" ? `
            <div class="tm-form-row">
              <div class="tm-row-label"><strong>初始落点</strong><span>START NODE</span></div>
              <div class="tm-row-ctrl">
                <select id="ge-start-location" class="tm-clean-select">
                  <option value="auto"${state.selectedStartLocation === "auto" ? " selected" : ""}>交由导演依背景择定（推荐）</option>
                  ${locs.map(l => `<option value="${esc(l.id)}"${state.selectedStartLocation === l.id ? " selected" : ""}>${esc(l.name)}</option>`).join("")}
                </select>
              </div>
            </div>
          ` : ""}

          ${state.selectedTimeAnchorId === "custom" ? `
            <div class="tm-form-row">
              <div class="tm-row-label"><strong>自定义时刻</strong><span>DAY &amp; SLOT</span></div>
              <div class="tm-row-ctrl tm-dual-seg">
                <input id="ge-custom-day" class="tm-clean-input" type="number" min="-30" max="99" value="${esc(state.customStartDay)}" placeholder="起始天数（负数=战前）" />
                ${renderSegmentedBar({
                  items: ["清晨", "午后", "黄昏", "深夜"].map(s => ({ value: s, label: s })),
                  activeValue: state.customStartTime,
                  dataAttr: "data-custom-slot",
                  compact: true
                })}
              </div>
            </div>
          ` : ""}

          <textarea id="ge-m-unified-note" class="ge-letter-textarea" rows="4" maxlength="2000" placeholder="例：乘末班列车抵达冬木新都，大衣口袋里揣着祖父留下的残破剑鞘残片。雨刚停，手背忽然传来灼烧般的刺痛……">${esc(f.unified_note)}</textarea>

          <button type="button" id="ge-toggle-fine" class="ge-text-link">
            ${state.showMasterFineDetails ? "▾ 收起外貌衣着与性格细项" : "▸ 单独补充外貌衣着与口癖细节（选填）"}
          </button>

          ${state.showMasterFineDetails ? `
            <div class="tm-dual-inputs" style="margin-top:8px">
              <input id="ge-m-app" class="tm-clean-input" type="text" maxlength="300" value="${esc(f.appearance)}" placeholder="外貌与常服特征（如黑风衣、银框眼镜）…" />
              <input id="ge-m-pers" class="tm-clean-input" type="text" maxlength="300" value="${esc(f.personality)}" placeholder="性格底色与口癖（如冷静克制、嘴硬心软）…" />
            </div>
          ` : ""}
        </div>

        ${renderMasterSummonAltarHtml(sc)}
      `;
    }

    contentEl.innerHTML = `
      <div class="ge-dossier-shell">
        <!-- 顶部 AI 思考档位式三折页滑块导航 -->
        <div class="ge-dossier-top-nav">
          ${renderSegmentedBar({
            items: [
              { value: "0", label: "01 · 灵基铭名" },
              { value: "1", label: `02 · 回路与天赋 (${masterSlot.selectedIds.length}/${masterSlot.max_pick})` },
              { value: "2", label: supportsServants ? "03 · 手记与召唤" : "03 · 执念手记" }
            ],
            activeValue: String(folio),
            dataAttr: "data-folio"
          })}
        </div>

        <div class="ge-folio-stage">
          ${folioBodyHtml}
        </div>

        <footer class="ge-dossier-footer">
          <div class="ge-action-status">
            ${esc(f.true_name || "未铭名")} · ${esc(f.alignment)} · 天赋 ${masterSlot.selectedIds.length}/${masterSlot.max_pick}
          </div>
          <div class="ge-dossier-btns">
            ${folio > 0 ? `<button type="button" id="ge-folio-prev" class="ge-nav-btn">◁ 上一折</button>` : ""}
            ${folio < 2
              ? `<button type="button" id="ge-folio-next" class="ge-btn-primary">下一折 ▷</button>`
              : `<button type="button" id="ge-master-launch" class="ge-btn-primary"${state.starting ? " disabled" : ""}>${state.starting ? "刻印建立中…" : "❖ 契约成立 · 步入此界"}</button>`}
          </div>
        </footer>
      </div>
    `;

    contentEl.querySelectorAll("[data-folio]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.masterFolio = Number(btn.dataset.folio);
        render();
      });
    });
    const prevBtn = document.getElementById("ge-folio-prev");
    if (prevBtn) prevBtn.addEventListener("click", () => { state.masterFolio -= 1; render(); });
    const nextBtn = document.getElementById("ge-folio-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (folio === 0 && !f.true_name.trim()) {
          setError("请先填写角色真名。");
          return;
        }
        setError("");
        state.masterFolio += 1;
        render();
      });
    }

    contentEl.querySelectorAll("[data-archetype]").forEach(btn => {
      btn.addEventListener("click", () => {
        const arc = MASTER_ARCHETYPES.find(a => a.id === btn.dataset.archetype);
        if (!arc) return;
        state.activeArchetypeId = arc.id;
        state.customElemMode = false;
        state.customOriginMode = false;
        f.background_id = arc.background_id;
        f.lineage = arc.lineage;
        f.element = arc.element;
        f.origin = arc.origin;
        f.alignment = arc.alignment;
        f.mystic_codes = arc.mystic_codes;
        if (arc.note) f.unified_note = arc.note;
        render();
      });
    });

    const bindText = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => { f[key] = el.value; });
    };
    bindText("ge-m-name", "true_name");
    bindText("ge-m-lineage", "lineage");
    bindText("ge-m-element", "element");
    bindText("ge-m-origin", "origin");
    bindText("ge-m-codes", "mystic_codes");
    bindText("ge-m-unified-note", "unified_note");
    bindText("ge-m-app", "appearance");
    bindText("ge-m-pers", "personality");

    contentEl.querySelectorAll("[data-pick-elem]").forEach(btn => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.pickElem;
        if (val === "自定义") {
          state.customElemMode = true;
        } else {
          state.customElemMode = false;
          f.element = val;
        }
        render();
      });
    });

    contentEl.querySelectorAll("[data-pick-origin]").forEach(btn => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.pickOrigin;
        if (val === "自定义") {
          state.customOriginMode = true;
        } else {
          state.customOriginMode = false;
          f.origin = val;
        }
        render();
      });
    });

    contentEl.querySelectorAll("[data-align-law]").forEach(btn => {
      btn.addEventListener("click", () => {
        const { moral } = parseAlignmentParts(f.alignment);
        f.alignment = `${btn.dataset.alignLaw}·${moral}`;
        render();
      });
    });
    contentEl.querySelectorAll("[data-align-moral]").forEach(btn => {
      btn.addEventListener("click", () => {
        const { law } = parseAlignmentParts(f.alignment);
        f.alignment = `${law}·${btn.dataset.alignMoral}`;
        render();
      });
    });

    contentEl.querySelectorAll("[data-c-count]").forEach(btn => {
      btn.addEventListener("click", () => { f.circuit_count = btn.dataset.cCount; render(); });
    });
    contentEl.querySelectorAll("[data-c-qual]").forEach(btn => {
      btn.addEventListener("click", () => { f.circuit_quality = btn.dataset.cQual; render(); });
    });
    const rerollBodyBtn = document.getElementById("ge-reroll-body");
    if (rerollBodyBtn) {
      rerollBodyBtn.addEventListener("click", async () => {
        rerollBodyBtn.disabled = true;
        await rollMasterBody(true);
        render();
      });
    }
    contentEl.querySelectorAll("[data-seal-style]").forEach(btn => {
      btn.addEventListener("click", () => { state.sealStyle = btn.dataset.sealStyle; render(); });
    });
    if (folio === 1) bindTalentEvents("master");

    const toggleFineBtn = document.getElementById("ge-toggle-fine");
    if (toggleFineBtn) {
      toggleFineBtn.addEventListener("click", () => {
        state.showMasterFineDetails = !state.showMasterFineDetails;
        render();
      });
    }
    const locSel = document.getElementById("ge-start-location");
    if (locSel) locSel.addEventListener("change", () => { state.selectedStartLocation = locSel.value || "auto"; });
    const cDayEl = document.getElementById("ge-custom-day");
    if (cDayEl) cDayEl.addEventListener("input", () => {
      const v = parseInt(cDayEl.value, 10);
      if (!Number.isNaN(v)) state.customStartDay = Math.max(-30, Math.min(99, v));
    });
    contentEl.querySelectorAll("[data-custom-slot]").forEach(btn => {
      btn.addEventListener("click", () => { state.customStartTime = btn.dataset.customSlot; render(); });
    });

    contentEl.querySelectorAll("[data-retro-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.retroReplaceEnabled = btn.dataset.retroMode === "on";
        render();
      });
    });
    contentEl.querySelectorAll("[data-sb-toggle]").forEach(btn => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.sbToggle;
        if (k === "extra") state.sandboxAllowExtra = !state.sandboxAllowExtra;
        else if (k === "fgo") state.sandboxAllowFgo = !state.sandboxAllowFgo;
        else if (k === "dup") state.sandboxAllowDupClass = !state.sandboxAllowDupClass;
        render();
      });
    });
    contentEl.querySelectorAll("[data-pick-class]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.summonClass = btn.dataset.pickClass || "";
        render();
      });
    });
    const catInput = document.getElementById("ge-summon-catalyst");
    if (catInput) catInput.addEventListener("input", () => { state.summonCatalyst = catInput.value; });

    const clearSumBtn = document.getElementById("ge-clear-summon");
    if (clearSumBtn) {
      clearSumBtn.addEventListener("click", () => {
        state.summonResult = null;
        state.selectedSummonFacet = "";
        render();
      });
    }
    const doSumBtn = document.getElementById("ge-do-summon");
    if (doSumBtn) {
      doSumBtn.addEventListener("click", async () => {
        if (!sc) return;
        setError("");
        doSumBtn.disabled = true;
        try {
          const lockedSet = getLockedClassesForCurrentState(sc);
          const excludeIds = new Set(sc.default_servant_ids || []);
          const excludeRoots = new Set(sc.default_servant_hero_roots || []);
          const excludeClasses = state.sandboxAllowDupClass ? [] : Array.from(lockedSet);

          const res = await fetch("/api/genesis/summon", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              scenario_id: sc.scenario_id,
              class_name: state.summonClass || null,
              catalyst: state.summonCatalyst.trim(),
              master_alignment: f.alignment || "",
              exclude_char_ids: Array.from(excludeIds),
              exclude_hero_roots: Array.from(excludeRoots),
              exclude_classes: excludeClasses,
              allow_fgo: state.worldlineMode === "SANDBOX" ? state.sandboxAllowFgo : false,
              allow_extra_classes: state.worldlineMode === "SANDBOX" ? state.sandboxAllowExtra : false
            })
          });
          const data = await res.json();
          if (!data.ok) {
            setError(`召唤未响应：${data.message || data.error || "无符合当前席位约束的英灵"}`);
          } else {
            state.summonResult = data;
            state.selectedSummonFacet = data.active_facet || data.facet_options?.[0]?.facet_id || "";
            const sumCls = String(data.servant?.class_name || "").toLowerCase();
            const hitRoster = (sc.replaceable_roster || []).find(r => r.kind === "servant" && r.slot === sumCls);
            if (hitRoster && !(state.worldlineMode === "SANDBOX" && state.sandboxAllowDupClass)) {
              state.seatMode = "replace";
              state.replaceTargetId = hitRoster.char_id;
            } else {
              state.seatMode = "irregular";
              state.replaceTargetId = "";
            }
          }
        } catch {
          setError("召唤请求失败，请确认本地后端服务在线。");
        } finally {
          render();
        }
      });
    }
    contentEl.querySelectorAll("input[name='ge-facet-pick']").forEach(radio => {
      radio.addEventListener("change", () => {
        state.selectedSummonFacet = radio.value;
        render();
      });
    });

    const launchBtn = document.getElementById("ge-master-launch");
    if (launchBtn) {
      launchBtn.addEventListener("click", async () => {
        if (!f.true_name.trim()) {
          setError("请先在第一折铭刻角色真名。");
          state.masterFolio = 0;
          render();
          return;
        }
        if (masterSlot.selectedIds.length !== masterSlot.max_pick) {
          setError(`请在第二折选满 ${masterSlot.max_pick} 项固有天赋。`);
          state.masterFolio = 1;
          render();
          return;
        }
        setError("");
        const vRes = await fetch("/api/genesis/validate_build", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: "master",
            draft_id: state.draftId,
            background_id: f.background_id,
            body_roll_id: state.bodyRoll?.body_roll_id || null,
            circuit_count: f.circuit_count,
            circuit_quality: f.circuit_quality,
            roll_id: masterSlot.roll_id,
            selected_skill_ids: masterSlot.selectedIds
          })
        });
        const vData = await vRes.json();
        if (!vData.ok) {
          setError(`灵基校验未通过：${(vData.errors || []).join("；")}`);
          return;
        }
        await launchGenesis(sc);
      });
    }
  }

  /* ==================== Step 4B: 英灵双折页滑轨构筑 ==================== */

  function renderServantBuilder() {
    const sc = getSelectedScenario();
    if (sc) setBackdropImage(getWorldBackdropUrl(sc.scenario_id));
    const sf = state.servantForm;
    const budget = state.servantPool?.total_points || 21;
    const spent = computeServantSpent();
    const remain = budget - spent;
    const classList = state.worldlineMode === "SANDBOX" ? [...STANDARD_CLASSES, ...EXTRA_CLASSES] : STANDARD_CLASSES;
    const folio = state.servantFolio;
    const sSlot = getTalentSlot("servant");
    const { law: curLaw, moral: curMoral } = parseAlignmentParts(sf.alignment);

    const folioHtml = folio === 0 ? `
      <div class="tm-sheet-section">
        <div class="tm-form-row">
          <div class="tm-row-label"><strong>英灵真名</strong><span>TRUE NAME *</span></div>
          <div class="tm-row-ctrl">
            <input id="ge-s-name" class="tm-clean-input is-name" type="text" maxlength="36" value="${esc(sf.true_name)}" placeholder="铭刻英灵真名……" />
          </div>
        </div>

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>现界职阶</strong><span>CLASS VESSEL</span></div>
          <div class="tm-row-ctrl">
            <div class="tm-class-strip">
              ${classList.map(c => `
                <button type="button" class="tm-class-item${sf.class_name === c ? " active" : ""}" data-s-class="${c}">
                  ${renderClassCrestSvg(c, 25)}
                  <small>${c}</small>
                </button>
              `).join("")}
            </div>
          </div>
        </div>

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>隐藏属性</strong><span>ATTRIBUTE</span></div>
          <div class="tm-row-ctrl">
            ${renderSegmentedBar({
              items: ["天", "地", "人", "星", "兽"].map(a => ({ value: a, label: a })),
              activeValue: sf.attribute,
              dataAttr: "data-s-attr",
              compact: true
            })}
          </div>
        </div>

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>性格阵营</strong><span>${esc(sf.alignment)}</span></div>
          <div class="tm-row-ctrl tm-dual-seg">
            ${renderSegmentedBar({
              items: ALIGN_LAWS.map(l => ({ value: l, label: l })),
              activeValue: curLaw,
              dataAttr: "data-s-law",
              compact: true
            })}
            ${renderSegmentedBar({
              items: ALIGN_MORALS.map(m => ({ value: m, label: m })),
              activeValue: curMoral,
              dataAttr: "data-s-moral",
              compact: true
            })}
          </div>
        </div>
      </div>

      <div class="tm-sheet-section">
        <div class="tm-sec-header">
          <div>
            <span class="ge-law-label">PARAMETERS // 六维灵基参数滑轨</span>
            <p class="ge-muted-hint">魔力预算已消耗 ${spent} / ${budget} PT${remain < 0 ? `（超出 ${Math.abs(remain)} PT）` : ""}</p>
          </div>
          <button type="button" id="ge-reroll-points" class="ge-nav-btn">◇ 重抽预算</button>
        </div>

        ${STAT_KEYS.map(k => {
          const rk = sf.stats[k] || "C";
          return `
            <div class="tm-form-row tm-stat-row">
              <div class="tm-row-label"><strong>${STAT_LABELS[k]} · ${rk}</strong><span>${k} (${STAT_COSTS[rk]} PT)</span></div>
              <div class="tm-row-ctrl">
                ${renderSegmentedBar({
                  items: STAT_RANKS.map(r => ({ value: `${k}:${r}`, label: r })),
                  activeValue: `${k}:${rk}`,
                  dataAttr: "data-stat-pair",
                  compact: true
                })}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    ` : `
      <div class="tm-sheet-section">
        <div class="tm-form-row">
          <div class="tm-row-label"><strong>宝具真名</strong><span>NOBLE PHANTASM *</span></div>
          <div class="tm-row-ctrl tm-dual-inputs">
            <input id="ge-s-np-name" class="tm-clean-input is-name" type="text" maxlength="40" value="${esc(sf.np_name)}" placeholder="宝具真名（例：誓约胜利之剑）" />
            <input id="ge-s-np-ruby" class="tm-clean-input" type="text" maxlength="48" value="${esc(sf.np_ruby)}" placeholder="外文真名读音（例：EXCALIBUR）" />
          </div>
        </div>

        <div class="tm-form-row">
          <div class="tm-row-label"><strong>宝具位阶</strong><span>RANK &amp; KIND</span></div>
          <div class="tm-row-ctrl tm-dual-seg">
            ${renderSegmentedBar({
              items: STAT_RANKS.map(r => ({ value: r, label: r })),
              activeValue: sf.np_rank,
              dataAttr: "data-np-r",
              compact: true
            })}
            <input id="ge-s-np-kind" class="tm-clean-input" type="text" maxlength="20" value="${esc(sf.np_kind)}" placeholder="对人宝具 / 对城宝具 / 结界宝具" />
          </div>
        </div>

        <textarea id="ge-s-np-concept" class="ge-letter-textarea" rows="2" maxlength="800" placeholder="简述宝具解放时的概念效果与魔力代价……">${esc(sf.np_concept)}</textarea>
      </div>

      ${renderTalentPickerHtml("servant")}

      <div class="tm-sheet-section">
        <span class="ge-law-label">LEGEND &amp; MANIFESTATION // 传说出处与现界情境（选填）</span>
        <textarea id="ge-s-origin" class="ge-letter-textarea" rows="3" maxlength="2000" placeholder="简述英灵生平传说、气度装束，以及在何种呼唤下现界……">${esc(sf.historical_origin)}</textarea>
      </div>
    `;

    contentEl.innerHTML = `
      <div class="ge-dossier-shell">
        <div class="ge-dossier-top-nav">
          ${renderSegmentedBar({
            items: [
              { value: "0", label: `01 · 灵基与六维 (${spent}/${budget} PT)` },
              { value: "1", label: "02 · 宝具与传说" }
            ],
            activeValue: String(folio),
            dataAttr: "data-s-folio"
          })}
        </div>
        <div class="ge-folio-stage">${folioHtml}</div>
        <footer class="ge-dossier-footer">
          <div class="ge-action-status${remain < 0 ? " is-over" : ""}">${esc(sf.true_name || "无名英灵")} · ${esc(sf.class_name)} · 参数 ${spent}/${budget} PT</div>
          <div class="ge-dossier-btns">
            ${folio > 0 ? `<button type="button" id="ge-s-prev" class="ge-nav-btn">◁ 上一折</button>` : ""}
            ${folio === 0
              ? `<button type="button" id="ge-s-next" class="ge-btn-primary">下一折 ▷</button>`
              : `<button type="button" id="ge-s-launch" class="ge-btn-primary"${state.starting ? " disabled" : ""}>${state.starting ? "灵基现界中…" : "❖ 响应召唤 · 现界启动"}</button>`}
          </div>
        </footer>
      </div>
    `;

    contentEl.querySelectorAll("[data-s-folio]").forEach(b => b.addEventListener("click", () => { state.servantFolio = Number(b.dataset.sFolio); render(); }));
    const prevEl = document.getElementById("ge-s-prev");
    if (prevEl) prevEl.addEventListener("click", () => { state.servantFolio = 0; render(); });
    const nextEl = document.getElementById("ge-s-next");
    if (nextEl) nextEl.addEventListener("click", () => {
      if (!sf.true_name.trim()) { setError("请先填写英灵真名。"); return; }
      setError("");
      state.servantFolio = 1;
      render();
    });

    const bindS = (id, key) => { const el = document.getElementById(id); if (el) el.addEventListener("input", () => { sf[key] = el.value; }); };
    bindS("ge-s-name", "true_name");
    bindS("ge-s-np-name", "np_name");
    bindS("ge-s-np-ruby", "np_ruby");
    bindS("ge-s-np-kind", "np_kind");
    bindS("ge-s-np-concept", "np_concept");
    bindS("ge-s-origin", "historical_origin");

    contentEl.querySelectorAll("[data-s-class]").forEach(b => b.addEventListener("click", () => { sf.class_name = b.dataset.sClass; sf.allow_extra = EXTRA_CLASSES.includes(sf.class_name); render(); }));
    contentEl.querySelectorAll("[data-s-attr]").forEach(b => b.addEventListener("click", () => { sf.attribute = b.dataset.sAttr; render(); }));
    contentEl.querySelectorAll("[data-s-law]").forEach(b => b.addEventListener("click", () => {
      const { moral } = parseAlignmentParts(sf.alignment);
      sf.alignment = `${b.dataset.sLaw}·${moral}`;
      render();
    }));
    contentEl.querySelectorAll("[data-s-moral]").forEach(b => b.addEventListener("click", () => {
      const { law } = parseAlignmentParts(sf.alignment);
      sf.alignment = `${law}·${b.dataset.sMoral}`;
      render();
    }));
    contentEl.querySelectorAll("[data-stat-pair]").forEach(b => b.addEventListener("click", () => {
      const [k, r] = String(b.dataset.statPair || "").split(":");
      if (k && r) { sf.stats[k] = r; render(); }
    }));
    contentEl.querySelectorAll("[data-np-r]").forEach(b => b.addEventListener("click", () => { sf.np_rank = b.dataset.npR; render(); }));

    const rerollPts = document.getElementById("ge-reroll-points");
    if (rerollPts) rerollPts.addEventListener("click", async () => { await rollServantPoints(); render(); });
    if (folio === 1) bindTalentEvents("servant");

    const launchBtn = document.getElementById("ge-s-launch");
    if (launchBtn) {
      launchBtn.addEventListener("click", async () => {
        if (!sf.true_name.trim() || !sf.np_name.trim()) {
          setError("请补全英灵真名与宝具真名。");
          return;
        }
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
            roll_id: sSlot.roll_id,
            selected_skill_ids: sSlot.selectedIds,
            max_skills: sSlot.max_pick,
            allow_extra_classes: sf.allow_extra || state.worldlineMode === "SANDBOX"
          })
        });
        const vData = await vRes.json();
        if (!vData.ok) {
          setError(`灵基校验未通过：${(vData.errors || []).join("；")}`);
          return;
        }
        await launchGenesis(sc);
      });
    }
  }

  /* ==================== Step 4C: 历代档案继承 ==================== */

  async function loadInheritEligibility(archiveId, mode) {
    state.selectedArchiveId = archiveId;
    state.inheritSubMode = mode;
    state.startMode = mode === "servant" ? "inherit_servant" : "inherit_master";
    try {
      const res = await fetch(`/api/legacy/archives/${encodeURIComponent(archiveId)}/scenarios?mode=${encodeURIComponent(mode)}`);
      if (res.ok) {
        state.inheritEligibility = await res.json();
        state.cocAllocations = {};
        if (mode === "master") {
          (state.inheritEligibility.coc_categories || []).forEach(c => { state.cocAllocations[c.id] = 0; });
        }
      }
    } catch { /* ignore */ }
  }

  function renderInheritBuilder() {
    const sc = getSelectedScenario();
    if (sc) setBackdropImage(getWorldBackdropUrl(sc.scenario_id));
    const archives = state.options?.legacy_archives || [];

    if (!archives.length) {
      contentEl.innerHTML = `
        <div class="ge-dossier-shell">
          <div class="tm-sheet-section ge-empty-center">
            ${ASTROLABE_CREST_SVG}
            <h3>尚无已结案的历代记录</h3>
            <p class="ge-muted-hint">完成任一局跑团并在图书馆「历代记录」归档后，即可在此跨局延续因果。</p>
            <button type="button" id="ge-inh-fallback" class="ge-btn-primary" style="margin-top:18px">改以全新身份入局 ▷</button>
          </div>
        </div>
      `;
      document.getElementById("ge-inh-fallback").addEventListener("click", async () => {
        state.startMode = "master";
        if (!state.bodyRoll) await rollMasterBody(false);
        if (!state.talentRolls.master.options.length) await rollTalents("master", false);
        state.step = "master";
        render();
      });
      return;
    }

    const activeArc = archives.find(a => a.archive_id === state.selectedArchiveId) || archives[0];
    if (!state.inheritEligibility || state.selectedArchiveId !== activeArc.archive_id) {
      loadInheritEligibility(activeArc.archive_id, state.inheritSubMode).then(() => render());
      return;
    }

    const elig = state.inheritEligibility;
    const cocBudget = elig?.coc_point_budget || 0;
    const cocSpent = Object.values(state.cocAllocations).reduce((a, b) => a + Number(b || 0), 0);
    const cocRemain = cocBudget - cocSpent;

    contentEl.innerHTML = `
      <div class="ge-dossier-shell">
        <div class="ge-folio-stage">
          <div class="tm-sheet-section">
            <div class="tm-sec-header">
              <span class="ge-law-label">LEGACY ARCHIVES // 选择继承档案</span>
              ${sc?.supports_servants ? renderSegmentedBar({
                items: [
                  { value: "master", label: "历战者续行" },
                  { value: "servant", label: "英灵化受召" }
                ],
                activeValue: state.inheritSubMode,
                dataAttr: "data-inh-mode",
                compact: true
              }) : ""}
            </div>
            <div class="ge-archive-list">
              ${archives.map(a => `
                <button type="button" class="ge-archive-card${activeArc.archive_id === a.archive_id ? " selected" : ""}" data-arc-id="${esc(a.archive_id)}">
                  <div class="ge-archive-head">
                    <strong>${esc(a.ending_title || a.master_name)}</strong>
                    <span class="ge-rank-badge">${esc(a.master_name)} · AD ${esc(a.latest_timeline_year)}</span>
                  </div>
                  <p class="ge-archive-sum">${esc(a.final_summary || "")}</p>
                </button>
              `).join("")}
            </div>
          </div>

          ${elig && state.inheritSubMode === "master" && (elig.coc_categories || []).length ? `
            <div class="tm-sheet-section">
              <div class="tm-sec-header">
                <span class="ge-law-label">EXPERIENCE // 历练点数分配</span>
                <span class="ge-rank-badge">剩余 ${cocRemain} / ${cocBudget}</span>
              </div>
              ${(elig.coc_categories || []).map(cat => {
                const val = cat.base + Number(state.cocAllocations[cat.id] || 0);
                return `
                  <div class="tm-form-row">
                    <div class="tm-row-label"><strong>${esc(cat.name)}</strong><span>${val}%</span></div>
                    <div class="tm-row-ctrl tm-toggle-pills">
                      <button type="button" class="ge-nav-btn" data-coc-id="${esc(cat.id)}" data-coc-d="-5">− 5%</button>
                      <button type="button" class="ge-nav-btn" data-coc-id="${esc(cat.id)}" data-coc-d="5">+ 5%</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : ""}

          <div class="tm-sheet-section">
            <span class="ge-law-label">ENTRY NOTE // 本世界切入情境（选填）</span>
            <textarea id="ge-inh-hook" class="ge-letter-textarea" rows="2" maxlength="600" placeholder="描述这位历战者如何踏入《${esc(sc?.title || "")}》……">${esc(state.inheritOpeningHook)}</textarea>
          </div>
        </div>

        <footer class="ge-dossier-footer">
          <span class="ge-action-status">继承自 · ${esc(activeArc.master_name)}</span>
          <button type="button" id="ge-inh-launch" class="ge-btn-primary"${state.starting ? " disabled" : ""}>❖ 延续因果 · 步入此界</button>
        </footer>
      </div>
    `;

    contentEl.querySelectorAll("[data-arc-id]").forEach(b => b.addEventListener("click", async () => { await loadInheritEligibility(b.dataset.arcId, state.inheritSubMode); render(); }));
    contentEl.querySelectorAll("[data-inh-mode]").forEach(b => b.addEventListener("click", async () => { await loadInheritEligibility(activeArc.archive_id, b.dataset.inhMode); render(); }));
    contentEl.querySelectorAll("[data-coc-id]").forEach(b => b.addEventListener("click", () => {
      const cid = b.dataset.cocId;
      const d = Number(b.dataset.cocD);
      const cat = (elig.coc_categories || []).find(c => c.id === cid);
      if (!cat) return;
      const curAdd = Number(state.cocAllocations[cid] || 0);
      const nextAdd = curAdd + d;
      if (nextAdd < 0 || cat.base + nextAdd > cat.cap || (d > 0 && cocRemain < d)) return;
      state.cocAllocations[cid] = nextAdd;
      render();
    }));
    const hookEl = document.getElementById("ge-inh-hook");
    if (hookEl) hookEl.addEventListener("input", () => { state.inheritOpeningHook = hookEl.value; });
    document.getElementById("ge-inh-launch").addEventListener("click", () => launchGenesis(sc));
  }

  /* ==================== 提交物化启动 ==================== */

  async function launchGenesis(selected = getSelectedScenario()) {
    if (!selected || state.starting) return;
    setError("");
    state.starting = true;
    render();

    try {
      const baseCastIds = [...(selected.default_cast_ids || [])];
      const seenSlots = new Set();
      for (const r of (selected.replaceable_roster || [])) {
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
        const noteText = (mf.unified_note || "").trim();
        activeOpeningHook = (mf.opening_hook || noteText).trim();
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
          background: (mf.background || noteText).trim(),
          opening_hook: activeOpeningHook,
          roll_id: mSlot.roll_id,
          selected_skill_ids: [...mSlot.selectedIds]
        });
        codes.forEach(c => {
          initialAssets.push({
            asset_type: "mystic_code",
            name: c,
            owner_or_holder: masterId,
            significance_and_effect: "开局随身携带的魔术礼装或遗物"
          });
        });
      } else if (state.startMode === "servant") {
        const sf = state.servantForm;
        const sSlot = getTalentSlot("servant");
        activeOpeningHook = (sf.opening_hook || sf.historical_origin).trim();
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

      if (state.seatMode === "replace" && state.replaceTargetId && state.summonResult?.ok) {
        const summonedCid = state.summonResult.servant.char_id;
        replacedSlots[state.replaceTargetId] = summonedCid;
        if (state.selectedSummonFacet) selectedFacets[summonedCid] = state.selectedSummonFacet;
      } else if (state.seatMode !== "canon" && state.summonResult?.ok) {
        const summonedCid = state.summonResult.servant.char_id;
        if (!baseCastIds.includes(summonedCid)) extraSummons.push(summonedCid);
        if (state.selectedSummonFacet) selectedFacets[summonedCid] = state.selectedSummonFacet;
      }

      const anchors = getEffectiveAnchors(selected, state.worldlineMode);
      const pickedAnchor = anchors.find(a => a.id === state.selectedTimeAnchorId) || null;
      let startDay = 1;
      let startTime = selected.default_time || "深夜";
      let startHour = null;
      const timeAnchorId = state.selectedTimeAnchorId || "auto";
      let timeAnchorLabel = pickedAnchor?.label || "交由导演依背景切入";

      if (timeAnchorId === "custom") {
        startDay = Number.isFinite(Number(state.customStartDay)) ? Math.max(-30, Math.min(99, Math.trunc(Number(state.customStartDay)))) : 1;
        startTime = state.customStartTime || "深夜";
        const dayLbl = startDay === 0 ? "序幕前夜" : (startDay < 0 ? `开战前 ${Math.abs(startDay)} 日` : `第 ${startDay} 日`);
        timeAnchorLabel = `自定义 · ${dayLbl} ${startTime}`;
      } else if (pickedAnchor && (pickedAnchor.day != null || pickedAnchor.mode === "fixed")) {
        startDay = pickedAnchor.day != null ? Number(pickedAnchor.day) : 1;
        startTime = pickedAnchor.time_slot || startTime;
        startHour = pickedAnchor.hour != null ? Number(pickedAnchor.hour) : null;
      }

      let locChoice = state.selectedStartLocation;
      if (pickedAnchor?.default_location && state.worldlineMode === "STRICT") {
        locChoice = pickedAnchor.default_location;
      }
      const isAutoLocation = !locChoice || locChoice === "auto";

      const isSandbox = state.worldlineMode === "SANDBOX";
      const hasGenesisServant = Boolean(state.summonResult?.ok || state.startMode === "servant" || state.startMode === "inherit_servant");
      const initCommandSeals = (!selected.supports_servants || (state.worldlineMode === "STRICT" && !hasGenesisServant)) ? 0 : 3;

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
        command_seals: initCommandSeals,
        seal_style: state.sealStyle,
        start_location: isAutoLocation ? "" : locChoice,
        start_location_mode: isAutoLocation ? "ai_decided" : "fixed",
        start_day: startDay,
        start_time: startTime,
        ...(startHour != null ? { start_hour: startHour } : {}),
        time_anchor_id: timeAnchorId,
        time_anchor_label: timeAnchorLabel,
        opening_hook: activeOpeningHook,
        ...(isSandbox ? {
          sandbox_switches: {
            allow_extra_classes: Boolean(state.sandboxAllowExtra),
            allow_fgo_pool: Boolean(state.sandboxAllowFgo),
            allow_duplicate_class: Boolean(state.sandboxAllowDupClass)
          },
          allow_extra_classes: Boolean(state.sandboxAllowExtra),
          ...(state.sandboxAllowFgo ? { allow_fgo: true } : {}),
          allow_duplicate_class: Boolean(state.sandboxAllowDupClass)
        } : {}),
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
    if (state.step === "boot") renderBootLoader();
    else if (state.step === "title") renderTitleScreen();
    else if (state.step === "world") renderWorldPortalGallery();
    else if (state.step === "tarot") renderTarotSelection();
    else if (state.step === "master") renderMasterBuilder();
    else if (state.step === "servant") renderServantBuilder();
    else if (state.step === "inherit") renderInheritBuilder();
  }

  async function open({ allowResume = false, startStep = "boot", currentDifficulty = null } = {}) {
    state.allowResume = Boolean(allowResume);
    let resolvedStep = startStep === "opening" ? (bootDoneOnce ? "title" : "boot") : startStep;
    if (resolvedStep === "boot" && bootDoneOnce) resolvedStep = "title";
    state.step = resolvedStep;
    state.isOpen = true;
    setError("");
    if (currentDifficulty) applyDifficultyTheme(currentDifficulty, true);
    else applyDifficultyTheme(state.difficulty, false);
    rootEl.hidden = false;

    if (state.step === "boot") {
      render();
    } else {
      await ensureOptionsLoaded(false);
      render();
    }
  }

  function close() {
    cleanupPortalKeyHandler();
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
      if (resumeBtnEl) resumeBtnEl.hidden = !state.allowResume || state.step === "boot" || state.step === "title";
      if (state.isOpen && state.step === "title") render();
    },
    resetDraft: resetDraftId,
    applyDifficultyTheme
  };
}
