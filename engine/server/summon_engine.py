"""
Chaldea Engine · 创世初始化、随机召唤、天赋抽签与跨局继承引擎（V0.2）

覆盖已拍板的 V0.2 创世后端契约：
1. 初始天赋随机池（roll_initial_talents）：
   - 仅从 data/lore/characters/ 中 summonable=true 角色的 personal_skills 去重抽取并加权；
   - 严禁 EX 级技能出现在开局随机池（EX 仅能通过剧情事件或继承档案 CoC 历练加点解锁）；
   - 随机抽取 10 项供玩家「10 选 3」，签发 roll_id 防篡改校验。
2. 从者开局随机点数池（roll_servant_point_pool / validate_servant_build）：
   - 开局抽取有限六维配点预算（E=1..A=5, A+=6，禁 EX），校验自建从者表单合规。
3. 三级漏斗随机/圣遗物召唤（summon_servant）：
   - 严格沿用 lore_loader 侧面 TAG 规则（非 FGO 仅 history，FGO 为 history|fgo，空 [] 禁随机）；
   - 防职阶重复与 hero_root 同源撞车；支持圣遗物关键词加权 & 阵营/特质相性加权；
   - 单侧面自动直选，多侧面调用 list_facets 仅返回合规侧面前 2 行轻量菜单交 AI 拍板。
4. 自建角色局内物化（materialize_custom_character）：
   - 仅写入 data/sessions/{session_id}/characters/{char_id}/，绝不污染静态全局库。
5. 剧本胶卷目录（list_scenarios_catalog）与跨局结案继承档案（data/legacy_archives/）：
   - 结案归档历史大总结 + FGO 词条 + 开启成为英灵资格；
   - 继承为御主仅可选后续时间线 + CoC 7 版风格加点预算；继承为从者默认以最终御主英灵态召唤。
"""

from __future__ import annotations

import hashlib
import json
import random
import re
import uuid
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from lore_loader import (
    GLOBAL_CHARS_DIR,
    SCENARIOS_DIR,
    STANDARD_SEVEN_CLASSES,
    list_facets,
    list_scenario_cast,
    list_summon_candidates,
    load_locations,
    resolve_worldline_facets,
)
from memory_db import build_diegetic_archive_view
from state_store import (
    DATA_DIR,
    DEFAULT_SESSION_ID,
    SLOT_DEFAULT_HOUR,
    atomic_write_json,
    get_session_dir,
    load_state,
)

LEGACY_ARCHIVES_DIR = Path(DATA_DIR) / "legacy_archives"
LEGACY_ARCHIVES_DIR.mkdir(parents=True, exist_ok=True)
WORLDLINES_TIMELINE_FILE = Path(DATA_DIR) / "lore" / "worldlines_timeline.json"
GENESIS_TALENTS_FILE = Path(DATA_DIR) / "lore" / "genesis_talents.json"
GENESIS_DRAFTS_FILE = Path(DATA_DIR) / "saves" / "_genesis_drafts.json"

MAX_TALENT_REROLLS_PER_DRAFT = 1
MAX_BODY_REROLLS_PER_DRAFT = 1
MASTER_TALENT_DRAW_COUNT = 10
MASTER_TALENT_PICK_COUNT = 3
MASTER_TALENT_EX_TOTAL_RATE = 0.005  # EX 级御主天赋单槽位总概率 0.5%（10 抽至少出现 1 个 EX 约 4.9%）
MASTER_TALENT_RANK_WEIGHTS: dict[str, float] = {
    "C": 1.20,
    "D": 1.15,
    "E": 1.05,
    "B": 1.00,
    "F": 0.90,
    "A": 0.72,
    "A+": 0.48,
}
SERVANT_TALENT_DRAW_COUNT = 6
MAX_SERVANT_TALENTS = 3

TALENT_CATEGORY_LABELS: dict[str, str] = {
    "background": "背景",
    "mystic_code": "礼装",
    "bloodline": "血统",
    "combat": "战斗",
    "mystic_eye": "魔眼",
    "magecraft": "魔术",
}

TALENT_REGION_LABELS: dict[str, str] = {
    "japan": "日本",
    "china": "中华",
    "europe": "欧洲",
    "africa": "非洲",
}

SERVANT_TRAIT_CATALOG: list[dict[str, Any]] = [
    {
        "group_id": "origin_relic",
        "group_label": "神代与圣遗物渊源",
        "tags": [
            "阿瓦隆·圣剑",
            "不列颠·圆桌",
            "美索不达米亚·乌鲁克",
            "最古的蛇蜕",
            "凯尔特·赤枝",
            "马其顿·征服",
            "希腊神话",
            "法兰西·圣女",
            "日本·武士",
            "阴阳道·神道",
            "中华·军师",
            "中东·暗杀者",
            "欧洲魔术·时钟塔",
            "教会",
        ],
    },
    {
        "group_id": "spirit_traits",
        "group_label": "灵基特性",
        "tags": [
            "王",
            "骑士",
            "剑豪",
            "魔术师",
            "神性",
            "龙",
            "蛇",
            "反英雄",
            "魔性",
            "死灵",
            "恶魔",
            "猛兽",
            "机械",
            "人型",
            "所爱之人",
            "宝石魔术",
        ],
    },
    {
        "group_id": "obsession_resonance",
        "group_label": "执念与共鸣相性",
        "tags": [
            "正义·守护",
            "霸道·野望",
            "复仇·怨念",
            "疯狂·杀戮",
            "探索·求知",
            "慈悲·救赎",
            "暗杀·隐秘",
            "狂气·毁灭",
        ],
    },
]

MASTER_BACKGROUND_CATALOG: list[dict[str, str]] = [
    {"id": "ordinary", "name": "普通人", "lineage_default": "一般市民 / 局外人", "desc": "没有魔术师家系传承的普通人背景。"},
    {"id": "freelance", "name": "在野魔术师", "lineage_default": "独立魔术师", "desc": "不隶属于大型魔术组织的独立魔术师。"},
    {"id": "clock_tower", "name": "时钟塔", "lineage_default": "魔术协会 · 时钟塔", "desc": "隶属于时钟塔某学部或派系的魔术师。"},
    {"id": "church", "name": "圣堂教会", "lineage_default": "圣堂教会", "desc": "接受过圣堂教会相关体系训练的神职/代行者背景。"},
    {"id": "local_family", "name": "地方名门", "lineage_default": "地方旧家", "desc": "扎根于当地灵脉或古老传统的魔术家系。"},
    {"id": "mixed_heretic", "name": "异端 / 混血", "lineage_default": "异端传承 / 特殊血脉", "desc": "偏离主流魔术体系或带有特殊血脉渊源的出身。"},
    {"id": "custom", "name": "自定义", "lineage_default": "", "desc": "自行填写你的出身家系与所属。"},
]

MASTER_BODY_TIERS: list[dict[str, Any]] = [
    {
        "id": "ordinary",
        "name": "普通人体质",
        "weight": 25,
        "allowed_counts": ["未觉醒（0~2条）", "潜在微弱（3~5条）"],
        "allowed_qualities": ["凡人（E）", "微弱（E+）"],
        "default_count": "未觉醒（0~2条）",
        "default_quality": "凡人（E）",
        "tier_note": "几乎没有成型的魔术回路，魔力量与输出均处于常人边缘。",
    },
    {
        "id": "apprentice",
        "name": "见习魔术师体质",
        "weight": 30,
        "allowed_counts": ["较少（5~10条）", "偏少（10~15条）"],
        "allowed_qualities": ["普通（D）", "稳定（D+）"],
        "default_count": "较少（5~10条）",
        "default_quality": "普通（D）",
        "tier_note": "具备入门级魔术回路，足以维持基本契约与简单魔术。",
    },
    {
        "id": "standard_mage",
        "name": "正规魔术师体质",
        "weight": 28,
        "allowed_counts": ["常规（18~22条）", "充裕（23~28条）"],
        "allowed_qualities": ["中上（C）", "优良（C+）"],
        "default_count": "常规（18~22条）",
        "default_quality": "中上（C）",
        "tier_note": "现代正规魔术师水准，可稳定承担多数常规从者供魔。",
    },
    {
        "id": "noble_mage",
        "name": "名门 / 优异体质",
        "weight": 13,
        "allowed_counts": ["庞大（30~40条）", "上乘（40~50条）"],
        "allowed_qualities": ["上等（B）", "精良（B+）"],
        "default_count": "庞大（30~40条）",
        "default_quality": "上等（B）",
        "tier_note": "经世代积淀或罕见天赋孕育的高阶回路，魔力储备丰沛。",
    },
    {
        "id": "prodigy",
        "name": "特异 / 突变体质",
        "weight": 4,
        "allowed_counts": ["破格（50~70条）", "炉心级（70+条）"],
        "allowed_qualities": ["一流（A）", "稀世（A+）"],
        "default_count": "破格（50~70条）",
        "default_quality": "一流（A）",
        "tier_note": "极少数异质体质，拥有超越常规时代的魔术回路规模与质量。",
    },
]


def load_worldlines_timeline() -> dict[str, dict[str, Any]]:
    """
    读取宏观世界线先后顺序总表 data/lore/worldlines_timeline.json：
    返回 {scenario_id: {order, approx_year, era_label, branch, ...}}。
    仅管宏观先后顺序，不干预各剧本内部月份与事件细节。
    """
    if not WORLDLINES_TIMELINE_FILE.is_file():
        return {}
    try:
        raw = json.loads(WORLDLINES_TIMELINE_FILE.read_text(encoding="utf-8"))
        out: dict[str, dict[str, Any]] = {}
        for idx, item in enumerate(raw.get("worldlines") or []):
            if not isinstance(item, dict) or not item.get("scenario_id"):
                continue
            sid = str(item["scenario_id"]).strip()
            out[sid] = {
                "scenario_id": sid,
                "order": int(item.get("order") if item.get("order") is not None else (idx + 1) * 10),
                "approx_year": int(item["approx_year"]) if item.get("approx_year") is not None else None,
                "era_label": str(item.get("era_label") or "").strip(),
                "branch": str(item.get("branch") or "").strip(),
            }
        return out
    except Exception:
        return {}

_VALID_ID_RE = re.compile(r"^[a-z0-9_-]{2,64}$")
_RANK_TOKEN_RE = r"(EX[+-]*|[A-E][+-]*|—|-|无)"
_COLON_AFTER_NAME_RE = re.compile(rf"^([^：:]+)[：:]\s*{_RANK_TOKEN_RE}?(.*)$", re.I | re.S)
_RANK_BEFORE_COLON_RE = re.compile(rf"^(.+?)\s+{_RANK_TOKEN_RE}\s*[：:](.*)$", re.I | re.S)
_DICT_VAL_RANK_RE = re.compile(rf"^{_RANK_TOKEN_RE}(.*)$", re.I | re.S)

# ==================== 静态元数据（供前端创世 UI 直接读取） ====================

DIFFICULTY_CATALOG: list[dict[str, Any]] = [
    {
        "id": "STANDARD",
        "name": "普通",
        "en_name": "STANDARD",
        "theme_color": "blue",
        "accent_hex": "#3b82f6",
        "description": "标准圣杯战争体验：态势区间裁决 + 部位体况短语，侧重剧场演出与策略抉择。",
    },
    {
        "id": "HARDCORE",
        "name": "硬核",
        "en_name": "HARDCORE",
        "theme_color": "red",
        "accent_hex": "#ef4444",
        "description": "高危魔术博弈：严格魔力与伤势代价，失误将直接导向不可逆战损。",
    },
    {
        "id": "DESPAIR",
        "name": "绝望",
        "en_name": "DESPAIR",
        "theme_color": "blood_red",
        "accent_hex": "#991b1b",
        "description": "残酷现实线：表侧信息迷雾锁死、高剪定风险，每一步都在钢丝上求生。",
    },
]

SEAL_STYLE_CATALOG: list[dict[str, str]] = [
    {"id": "fujimaru", "name": "迦勒底式", "desc": "均衡简洁的现代三划盾翼纹样"},
    {"id": "emiya_shirou", "name": "卫宫士郎式", "desc": "锋锐剑刃意象的深红圣痕"},
    {"id": "emiya_kiritsugu", "name": "卫宫切嗣式", "desc": "十字交错的冷峻战术刻印"},
    {"id": "astral", "name": "星象魔术式", "desc": "时钟塔古典星轨几何令咒"},
    {"id": "trilance", "name": "三叉枪式", "desc": "锋芒外张的凯尔特/战阵纹章"},
]

START_MODE_CATALOG: list[dict[str, str]] = [
    {
        "id": "master",
        "title": "御主开局",
        "subtitle": "MASTER ORIGIN",
        "description": "自选御主背景、抽取身体/回路级别以限定魔力量与质量；从御主天赋池中 10 选 3（每档案限重抽 1 次），择定令咒开局。",
    },
    {
        "id": "servant",
        "title": "从者开局",
        "subtitle": "HEROIC SPIRIT",
        "description": "化身降临现世的英灵：抽取有限参数点数池、拟定职阶与宝具出处；可选 0~3 项天赋（限重抽 1 次），未选满部分交由 AI 依传说编写。",
    },
    {
        "id": "inherit",
        "title": "继承档案",
        "subtitle": "LEGACY ARCHIVE",
        "description": "读取历代结案存档：以御主身份踏入后续时间线（CoC 7 版风格历练加点），或死后以最终形态英灵受召现界。",
    },
]

# 内置已知剧本时间线与胶卷卡片元数据（可被 scenarios/<id>/scenario_meta.json 覆盖）
BUILTIN_SCENARIO_META: dict[str, dict[str, Any]] = {
    "fz_fuyuki": {
        "title": "第四次圣杯战争 · 冬木",
        "subtitle": "Fate/Zero · 1994",
        "timeline_year": 1994,
        "branch": "fate",
        "supports_servants": True,
        "description": "1994 年冬木市。御三家与时钟塔名门齐聚，七组魔术师与英灵在未远川夜雾下展开冷酷的暗战与理想碰撞。",
        "default_location": "fuyuki_bridge",
        "default_time": "深夜",
        "bg_hint": "fuyuki_night_bridge",
    },
    "tsukihime_misaki": {
        "title": "月姬 · 三咲市 / 惣耶",
        "subtitle": "Tsukihime · 2000",
        "timeline_year": 2000,
        "branch": "tsukihime",
        "supports_servants": False,
        "description": "秋夜满月悬于三咲上空，古旧洋馆与霓虹街巷之下暗藏食血死徒、退魔血脉与直视万物死线的异能。此处无圣杯与英灵，唯有月下生死的残酷夜话。",
        "default_location": "misaki_station",
        "default_time": "深夜",
        "bg_hint": "misaki_full_moon",
    },
    "fsn_fuyuki": {
        "title": "第五次圣杯战争 · 冬木",
        "subtitle": "Fate/stay night · 2004",
        "timeline_year": 2004,
        "branch": "fate",
        "supports_servants": True,
        "description": "2004 年冬木市。距上次惨剧仅隔十年，大圣杯提前蓄满。七骑从者再临未远川两岸，少年与魔术师们的命运交错于冬夜。",
        "default_location": "emiya_residence",
        "default_time": "深夜",
        "bg_hint": "fuyuki_night_bridge",
    },
    "fgo_chaldea": {
        "title": "人理延续保障机构 · 迦勒底",
        "subtitle": "Fate/Grand Order · 2015",
        "timeline_year": 2015,
        "branch": "fgo",
        "supports_servants": True,
        "description": "2015 年南极雪山观测所。人理烧却迫近，跨时代、跨世界线的英灵与异闻存在均可经由灵子转移响应召唤。",
        "default_location": "chaldea_control_room",
        "default_time": "午后",
        "bg_hint": "chaldea_globe",
    },
}

STAT_KEYS: tuple[str, ...] = ("STR", "END", "AGI", "MANA", "LCK", "NP")
STAT_RANK_COST: dict[str, int] = {
    "E": 1,
    "D": 2,
    "C": 3,
    "B": 4,
    "A": 5,
    "A+": 6,
}

# CoC 7 版风格继承加点科目（仅继承为御主时开放）
COC_INHERIT_CATEGORIES: list[dict[str, Any]] = [
    {"id": "circuit_mastery", "name": "魔术回路与魔力统筹", "base": 30, "cap": 90, "desc": "魔力上限、连续施术抗过载与补魔效率"},
    {"id": "occult_lore", "name": "神秘学与真名鉴识", "base": 25, "cap": 90, "desc": "看破从者真名、结界解析与古代魔术识别"},
    {"id": "combat_tactics", "name": "近身防卫与魔术实战", "base": 20, "cap": 85, "desc": "礼装运用、危机闪避、枪械/暗器与反伏击"},
    {"id": "recon_social", "name": "情报侦察与交涉话术", "base": 25, "cap": 85, "desc": "搜集暗箱线索、盟约谈判、心理博弈与表侧伪装"},
    {"id": "workshop_craft", "name": "工房构筑与礼装调律", "base": 20, "cap": 85, "desc": "灵脉汲取、驱人/警报结界布置、宝石蓄魔与使魔"},
    {"id": "sanity_will", "name": "精神耐性与逆境意志", "base": 35, "cap": 95, "desc": "抵抗精神污染、恐惧压迫与绝境理智检定"},
]

# 有界内存票据（防客户端伪造 roll_id / pool_id；最多保留 120 条）
_MAX_TICKETS = 120
_MAX_DRAFTS = 60
_issued_talent_rolls: OrderedDict[str, dict[str, Any]] = OrderedDict()
_issued_body_rolls: OrderedDict[str, dict[str, Any]] = OrderedDict()
_issued_servant_pools: OrderedDict[str, dict[str, Any]] = OrderedDict()
_talent_pool_cache: list[dict[str, Any]] | None = None
_master_talent_pool_cache: dict[str, Any] | None = None
_master_talent_pool_mtime: float | None = None


def _load_genesis_drafts() -> dict[str, Any]:
    if not GENESIS_DRAFTS_FILE.is_file():
        return {"drafts": {}}
    try:
        raw = json.loads(GENESIS_DRAFTS_FILE.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("drafts"), dict):
            return raw
    except Exception:
        pass
    return {"drafts": {}}


def _save_genesis_drafts(store: dict[str, Any]) -> None:
    drafts = store.get("drafts") or {}
    if len(drafts) > _MAX_DRAFTS:
        ordered = sorted(drafts.items(), key=lambda kv: str((kv[1] or {}).get("updated_at") or ""))
        store["drafts"] = dict(ordered[-_MAX_DRAFTS:])
    GENESIS_DRAFTS_FILE.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(GENESIS_DRAFTS_FILE, store)


def _ensure_draft_entry(store: dict[str, Any], draft_id: str | None) -> tuple[str, dict[str, Any]]:
    raw_id = str(draft_id or "").strip()
    did = raw_id if re.match(r"^[a-zA-Z0-9_-]{4,64}$", raw_id) else f"gd_{uuid.uuid4().hex[:12]}"
    now_iso = datetime.now(timezone.utc).isoformat()
    drafts = store.setdefault("drafts", {})
    entry = drafts.get(did)
    if not isinstance(entry, dict):
        entry = {
            "draft_id": did,
            "created_at": now_iso,
            "updated_at": now_iso,
            "finalized": False,
            "talent_slots": {},
            "body_roll": None,
        }
        drafts[did] = entry
    else:
        entry["updated_at"] = now_iso
    return did, entry


def mark_genesis_draft_finalized(draft_id: str | None) -> None:
    did = str(draft_id or "").strip()
    if not did:
        return
    store = _load_genesis_drafts()
    entry = (store.get("drafts") or {}).get(did)
    if isinstance(entry, dict):
        entry["finalized"] = True
        entry["updated_at"] = datetime.now(timezone.utc).isoformat()
        _save_genesis_drafts(store)


def _master_talent_non_ex_weight(rank: str) -> float:
    rk = (rank or "").strip().upper()
    if rk in MASTER_TALENT_RANK_WEIGHTS:
        return MASTER_TALENT_RANK_WEIGHTS[rk]
    if rk.startswith("A+"):
        return MASTER_TALENT_RANK_WEIGHTS["A+"]
    if rk.startswith("A"):
        return MASTER_TALENT_RANK_WEIGHTS["A"]
    if rk.startswith("B"):
        return MASTER_TALENT_RANK_WEIGHTS["B"]
    if rk.startswith("C"):
        return MASTER_TALENT_RANK_WEIGHTS["C"]
    if rk.startswith("D"):
        return MASTER_TALENT_RANK_WEIGHTS["D"]
    if rk.startswith("E") and rk != "EX":
        return MASTER_TALENT_RANK_WEIGHTS["E"]
    if rk.startswith("F"):
        return MASTER_TALENT_RANK_WEIGHTS["F"]
    return 1.0


def _load_master_talent_pool(force_refresh: bool = False) -> dict[str, Any]:
    """读取玩家提供的规则书御主初始天赋池 data/lore/genesis_talents.json（原文不改动，按 rank 加权，EX 合计概率 0.5%）。"""
    global _master_talent_pool_cache, _master_talent_pool_mtime
    if not GENESIS_TALENTS_FILE.is_file():
        return {"items": [], "draw_rule": "", "mystic_eye_ranks": [], "version": "", "rank_scale": ""}
    cur_mtime = GENESIS_TALENTS_FILE.stat().st_mtime
    if _master_talent_pool_cache is not None and not force_refresh and _master_talent_pool_mtime == cur_mtime:
        return _master_talent_pool_cache
    raw = json.loads(GENESIS_TALENTS_FILE.read_text(encoding="utf-8"))
    items: list[dict[str, Any]] = []
    for entry in raw.get("talents") or []:
        if not isinstance(entry, dict) or not entry.get("id") or not entry.get("name"):
            continue
        cat = str(entry.get("category") or "").strip()
        rk = entry.get("rank")
        rk_str = str(rk).strip().upper() if rk is not None and str(rk).strip() else ""
        region = str(entry.get("region") or "").strip().lower()
        region_label = TALENT_REGION_LABELS.get(region, region) if region else ""
        cat_label = TALENT_CATEGORY_LABELS.get(cat, cat or "天赋")
        is_ex = rk_str == "EX" or rk_str.startswith("EX")
        items.append({
            "skill_id": str(entry["id"]).strip(),
            "name": str(entry["name"]).strip(),
            "category": cat,
            "category_label": cat_label,
            "origin": str(entry.get("origin") or "").strip(),
            "region": region,
            "region_label": region_label,
            "rank": rk_str,
            "weight": 0.0 if is_ex else _master_talent_non_ex_weight(rk_str),
            "description": str(entry.get("desc") or "").strip(),
            "source_char_id": "genesis_talents",
            "source_char_name": cat_label,
        })

    ex_items = [it for it in items if it["rank"] == "EX" or it["rank"].startswith("EX")]
    non_ex_total = sum(it["weight"] for it in items if it not in ex_items)
    if ex_items and non_ex_total > 0 and 0.0 < MASTER_TALENT_EX_TOTAL_RATE < 1.0:
        ex_total_weight = non_ex_total * (MASTER_TALENT_EX_TOTAL_RATE / (1.0 - MASTER_TALENT_EX_TOTAL_RATE))
        ex_each = ex_total_weight / len(ex_items)
        for it in ex_items:
            it["weight"] = ex_each
    elif ex_items:
        for it in ex_items:
            it["weight"] = 0.01

    _master_talent_pool_cache = {
        "items": items,
        "version": str(raw.get("version") or ""),
        "draw_rule": str(raw.get("draw_rule") or ""),
        "mystic_eye_ranks": list(raw.get("mystic_eye_ranks") or []),
        "rank_scale": str(raw.get("rank_scale") or ""),
        "source": str(raw.get("source") or ""),
    }
    _master_talent_pool_mtime = cur_mtime
    return _master_talent_pool_cache


def _find_talent_ticket(roll_id: str) -> dict[str, Any] | None:
    rid = str(roll_id or "").strip()
    if not rid:
        return None
    ticket = _issued_talent_rolls.get(rid)
    if ticket:
        return ticket
    store = _load_genesis_drafts()
    for d in (store.get("drafts") or {}).values():
        if not isinstance(d, dict):
            continue
        for slot in (d.get("talent_slots") or {}).values():
            if not isinstance(slot, dict):
                continue
            tickets = slot.get("tickets") or {}
            if rid in tickets:
                return tickets[rid]
    return None


def _find_body_ticket(body_roll_id: str) -> dict[str, Any] | None:
    brid = str(body_roll_id or "").strip()
    if not brid:
        return None
    ticket = _issued_body_rolls.get(brid)
    if ticket:
        return ticket
    store = _load_genesis_drafts()
    for d in (store.get("drafts") or {}).values():
        br = (d or {}).get("body_roll") if isinstance(d, dict) else None
        if isinstance(br, dict):
            tickets = br.get("tickets") or {}
            if brid in tickets:
                return tickets[brid]
    return None


def _store_ticket(store: OrderedDict[str, dict[str, Any]], key: str, value: dict[str, Any]) -> None:
    store[key] = value
    store.move_to_end(key)
    while len(store) > _MAX_TICKETS:
        store.popitem(last=False)


def _rank_weight(rank: str) -> float:
    rk = (rank or "").strip().upper()
    if rk.startswith("E") and rk != "EX":
        return 1.30
    if rk.startswith("D"):
        return 1.35
    if rk.startswith("C"):
        return 1.45
    if rk.startswith("B"):
        return 1.15
    if rk in ("A", "A-"):
        return 0.75
    if rk.startswith("A+"):
        return 0.40
    return 0.80


def _is_ex_rank(rank: str) -> bool:
    rk = (rank or "").strip().upper()
    return rk == "EX" or rk.startswith("EX+") or rk.startswith("EX-")


def _strip_pending_markers(text: str) -> str:
    """移除技能展示文本中的制作期注释（如 [待确认：...] / （待确认）），不修改磁盘源文件。"""
    cleaned = re.sub(r"\[待确认[^\]]*\]", "", str(text or ""))
    cleaned = re.sub(r"[（(]待确认[^）)]*[）)]", "", cleaned)
    return cleaned.strip(" ，,；;：:")


def _parse_single_skill_entry(raw_name: str, raw_val: str) -> tuple[str, str, str] | None:
    """将 dict 或 list 条目解析为 (clean_name, main_rank, description)。跳过乱码与空项。"""
    name = _strip_pending_markers(str(raw_name or "").strip())
    val = _strip_pending_markers(str(raw_val or "").strip())
    if not name and not val:
        return None
    if "???" in name or "???" in val:
        return None

    # Dict 形式：raw_name 已是技能名，raw_val 以等级开头
    if name and val:
        m = _DICT_VAL_RANK_RE.match(val)
        if m:
            rk = m.group(1).strip().upper()
            desc = m.group(2).lstrip("，,。；;：: （(").rstrip("）)").strip()
            return name, rk, desc
        return name, "", val

    # List 字符串形式：先匹配「技能名 等级：说明」，再匹配「技能名：等级，说明」
    s = name or val
    m2 = _RANK_BEFORE_COLON_RE.match(s)
    if m2:
        clean_name = m2.group(1).strip()
        rk = m2.group(2).strip().upper()
        desc = m2.group(3).lstrip("，,。；; ").strip()
        if clean_name and "???" not in clean_name:
            return clean_name, rk, desc

    m1 = _COLON_AFTER_NAME_RE.match(s)
    if m1:
        clean_name = m1.group(1).strip()
        rk = (m1.group(2) or "").strip().upper()
        desc = m1.group(3).lstrip("，,。；; ").strip()
        if clean_name and "???" not in clean_name:
            return clean_name, rk, desc

    return None


def _build_talent_pool(force_refresh: bool = False) -> list[dict[str, Any]]:
    """
    从 data/lore/characters/ 聚合全量开局合法天赋池：
    - 仅 summonable: true 角色的 personal_skills；
    - 严禁 EX 级技能进入随机池；
    - 跳过 ??? 乱码项；按技能名去重并计算权重。
    """
    global _talent_pool_cache
    if _talent_pool_cache is not None and not force_refresh:
        return _talent_pool_cache

    dedup: dict[str, dict[str, Any]] = {}
    if GLOBAL_CHARS_DIR.is_dir():
        for p in sorted(GLOBAL_CHARS_DIR.iterdir()):
            pf = p / "profile.json"
            if not p.is_dir() or not pf.is_file():
                continue
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
            except Exception:
                continue
            if not prof.get("summonable", False):
                continue

            cid = str(prof.get("id") or p.name)
            cname = str(prof.get("true_name") or cid)
            ps = prof.get("personal_skills")
            pairs: list[tuple[str, str]] = []
            if isinstance(ps, dict):
                pairs = [(str(k), str(v)) for k, v in ps.items()]
            elif isinstance(ps, list):
                for item in ps:
                    if isinstance(item, dict):
                        nm = str(item.get("name") or "").strip()
                        rk = str(item.get("rank") or "").strip()
                        ds = str(item.get("desc") or item.get("description") or "").strip()
                        pairs.append((nm, f"{rk}，{ds}" if rk else ds))
                    else:
                        pairs.append(("", str(item or "")))

            for raw_n, raw_v in pairs:
                parsed = _parse_single_skill_entry(raw_n, raw_v)
                if not parsed:
                    continue
                sk_name, sk_rank, sk_desc = parsed
                # 硬红线：严禁 EX 级技能进入开局随机池
                if _is_ex_rank(sk_rank):
                    continue
                if re.search(r"(?:^|\s|（|\()EX(?:$|\s|）|\)|[+-])", sk_name, re.I):
                    continue

                norm_key = re.sub(r"[\s·・()（）「」『』]+", "", sk_name).lower()
                if not norm_key:
                    continue
                skill_id = "sk_" + hashlib.sha1(norm_key.encode("utf-8")).hexdigest()[:10]
                short_desc = sk_desc[:140] + ("…" if len(sk_desc) > 140 else "")

                # 去重：优先保留描述更完整且非空等级的版本
                existing = dedup.get(norm_key)
                if existing is None or (len(short_desc) > len(existing["description"]) and sk_rank):
                    dedup[norm_key] = {
                        "skill_id": skill_id,
                        "name": sk_name,
                        "rank": sk_rank or "C",
                        "weight": _rank_weight(sk_rank or "C"),
                        "description": short_desc,
                        "source_char_id": cid,
                        "source_char_name": cname,
                    }

    _talent_pool_cache = list(dedup.values())
    return _talent_pool_cache


def _weighted_sample_without_replacement(
    items: list[dict[str, Any]],
    k: int,
    weight_fn,
    rng: random.Random,
) -> list[dict[str, Any]]:
    pool = list(items)
    chosen: list[dict[str, Any]] = []
    target = min(k, len(pool))
    for _ in range(target):
        weights = [max(0.001, float(weight_fn(it))) for it in pool]
        total = sum(weights)
        r = rng.uniform(0.0, total)
        acc = 0.0
        pick_idx = len(pool) - 1
        for idx, w in enumerate(weights):
            acc += w
            if acc >= r:
                pick_idx = idx
                break
        chosen.append(pool.pop(pick_idx))
    return chosen


def roll_initial_talents(
    count: int | None = None,
    pick_count: int | None = None,
    seed: int | None = None,
    role: str = "master",
    draft_id: str | None = None,
    is_reroll: bool = False,
) -> dict[str, Any]:
    """
    初始天赋随机抽签（按档案 draft_id 持久化限重抽 1 次）：
    - role="master": 使用规则书天赋池 data/lore/genesis_talents.json，默认 10 选 3（必选 3 项）。
    - role="servant": 使用 summonable=true 非 EX 英灵固有技能池，默认展示 6 项、可选 0~3 项（缺项交由 AI 依传说编写）。
    - 每个档案每槽位最多 1 次初始抽取 + 1 次重抽（draws_used <= 2）。
    """
    clean_role = "servant" if str(role or "master").strip().lower() == "servant" else "master"
    slot_key = "servant_talent" if clean_role == "servant" else "master_talent"

    store = _load_genesis_drafts()
    did, draft_entry = _ensure_draft_entry(store, draft_id)
    if draft_entry.get("finalized"):
        return {"ok": False, "error": "DRAFT_ALREADY_FINALIZED", "message": "该创世档案已开局锁单，请开始新档案。"}

    slots = draft_entry.setdefault("talent_slots", {})
    slot = slots.get(slot_key)
    if not isinstance(slot, dict):
        slot = {"draws_used": 0, "active_roll_id": None, "tickets": {}}
        slots[slot_key] = slot

    draws_used = int(slot.get("draws_used") or 0)
    active_rid = slot.get("active_roll_id")
    active_ticket = (slot.get("tickets") or {}).get(active_rid) if active_rid else None

    # 非重抽时若已有当前票据且规格与现行规则一致，直接返回原抽签结果（防切页/刷新刷免费重抽）；
    # 若规则升级（例如旧票据 6 选 2 -> 新规则 10 选 3），静默重发且不扣除重抽次数。
    expected_draw = int(count or (MASTER_TALENT_DRAW_COUNT if clean_role == "master" else SERVANT_TALENT_DRAW_COUNT))
    expected_pick = int(pick_count or (MASTER_TALENT_PICK_COUNT if clean_role == "master" else MAX_SERVANT_TALENTS))
    if not is_reroll and active_ticket and not active_ticket.get("superseded"):
        ticket_matches_rule = (
            len(active_ticket.get("options") or []) == expected_draw
            and int(active_ticket.get("pick_count") or 0) == expected_pick
        )
        if ticket_matches_rule:
            rerolls_left = max(0, (1 + MAX_TALENT_REROLLS_PER_DRAFT) - draws_used)
            return {
                "ok": True,
                "draft_id": did,
                "role": clean_role,
                "already_rolled": True,
                "roll_id": active_ticket["roll_id"],
                "pool_source": active_ticket.get("pool_source", ""),
                "pool_size": active_ticket.get("pool_size", 0),
                "min_pick_count": int(active_ticket.get("min_pick_count", active_ticket["pick_count"])),
                "max_pick_count": int(active_ticket.get("max_pick_count", active_ticket["pick_count"])),
                "pick_count": int(active_ticket["pick_count"]),
                "rerolls_used": max(0, draws_used - 1),
                "rerolls_remaining": rerolls_left,
                "max_rerolls": MAX_TALENT_REROLLS_PER_DRAFT,
                "options": list(active_ticket.get("options") or []),
            }
        # 规则变更导致旧草稿规格不符：回退 draws_used 以免消耗玩家重抽次数
        draws_used = max(0, draws_used - 1)

    # 硬锁：每个档案每个角色槽位最多重抽 1 次
    if draws_used >= 1 + MAX_TALENT_REROLLS_PER_DRAFT:
        return {
            "ok": False,
            "error": "TALENT_REROLL_EXHAUSTED",
            "message": "本档案的天赋重抽次数已用尽（最多重抽 1 次）。",
            "draft_id": did,
            "rerolls_used": max(0, draws_used - 1),
            "rerolls_remaining": 0,
            "max_rerolls": MAX_TALENT_REROLLS_PER_DRAFT,
        }

    if clean_role == "master":
        mt_data = _load_master_talent_pool()
        pool = mt_data["items"]
        pool_source = "genesis_talents"
        default_count = MASTER_TALENT_DRAW_COUNT
        default_max_pick = MASTER_TALENT_PICK_COUNT
        min_pick = MASTER_TALENT_PICK_COUNT
    else:
        pool = _build_talent_pool()
        pool_source = "servant_skills"
        default_count = SERVANT_TALENT_DRAW_COUNT
        default_max_pick = MAX_SERVANT_TALENTS
        min_pick = 0

    if not pool:
        return {"ok": False, "error": "TALENT_POOL_EMPTY"}

    n = max(min(6, len(pool)), min(20, int(count or default_count)))
    max_pick = max(1, min(n, int(pick_count or default_max_pick)))
    if clean_role == "master":
        min_pick = min(min_pick, max_pick)

    rng = random.Random(seed) if seed is not None else random.SystemRandom()
    sampled = _weighted_sample_without_replacement(pool, n, lambda it: it.get("weight", 1.0), rng)

    roll_id = f"tr_{uuid.uuid4().hex[:10]}"
    options = [
        {
            "skill_id": it["skill_id"],
            "name": it["name"],
            "category": it.get("category", ""),
            "category_label": it.get("category_label", ""),
            "origin": it.get("origin", ""),
            "region": it.get("region", ""),
            "region_label": it.get("region_label", ""),
            "rank": it.get("rank", ""),
            "description": it["description"],
            "source_char_id": it["source_char_id"],
            "source_char_name": it["source_char_name"],
        }
        for it in sampled
    ]

    # 作废上一张同槽位旧票据，防止重抽后提交旧结果
    if active_rid:
        old_mem = _issued_talent_rolls.get(active_rid)
        if old_mem:
            old_mem["superseded"] = True
        old_disk = (slot.get("tickets") or {}).get(active_rid)
        if isinstance(old_disk, dict):
            old_disk["superseded"] = True

    ticket = {
        "roll_id": roll_id,
        "draft_id": did,
        "role": clean_role,
        "pool_source": pool_source,
        "pool_size": len(pool),
        "pick_count": max_pick,
        "min_pick_count": min_pick,
        "max_pick_count": max_pick,
        "superseded": False,
        "options": options,
        "options_by_id": {o["skill_id"]: o for o in options},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    draws_used += 1
    slot["draws_used"] = draws_used
    slot["active_roll_id"] = roll_id
    slot.setdefault("tickets", {})[roll_id] = ticket
    _store_ticket(_issued_talent_rolls, roll_id, ticket)
    _save_genesis_drafts(store)

    rerolls_left = max(0, (1 + MAX_TALENT_REROLLS_PER_DRAFT) - draws_used)
    return {
        "ok": True,
        "draft_id": did,
        "role": clean_role,
        "roll_id": roll_id,
        "pool_source": pool_source,
        "pool_size": len(pool),
        "min_pick_count": min_pick,
        "max_pick_count": max_pick,
        "pick_count": max_pick,
        "rerolls_used": max(0, draws_used - 1),
        "rerolls_remaining": rerolls_left,
        "max_rerolls": MAX_TALENT_REROLLS_PER_DRAFT,
        "options": options,
    }


def validate_talent_selection(
    roll_id: str,
    selected_skill_ids: list[str],
    min_picks: int | None = None,
    max_picks: int | None = None,
) -> dict[str, Any]:
    """校验玩家提交的天赋是否确为指定 roll_id 抽出的合法非 EX 项（支持御主定额与从者 0~上限）。"""
    ticket = _find_talent_ticket(roll_id)
    if not ticket:
        return {"ok": False, "error": f"TALENT_ROLL_NOT_FOUND:{roll_id}"}
    if ticket.get("superseded"):
        return {"ok": False, "error": "TALENT_ROLL_SUPERSEDED", "message": "该次抽签已被重抽结果替代，请使用最新结果。"}

    t_min = int(min_picks if min_picks is not None else ticket.get("min_pick_count", ticket["pick_count"]))
    t_max = int(max_picks if max_picks is not None else ticket.get("max_pick_count", ticket["pick_count"]))
    opts = ticket.get("options_by_id") or {o["skill_id"]: o for o in (ticket.get("options") or [])}
    dedup_ids: list[str] = []
    for sid in selected_skill_ids or []:
        s = str(sid or "").strip()
        if s and s not in dedup_ids:
            dedup_ids.append(s)

    if len(dedup_ids) < t_min or len(dedup_ids) > t_max:
        return {
            "ok": False,
            "error": "TALENT_PICK_COUNT_MISMATCH",
            "min_expected": t_min,
            "max_expected": t_max,
            "got": len(dedup_ids),
        }
    invalid = [sid for sid in dedup_ids if sid not in opts]
    if invalid:
        return {"ok": False, "error": "TALENT_NOT_IN_ROLL", "invalid_ids": invalid}

    chosen = [opts[sid] for sid in dedup_ids]
    for c in chosen:
        if _is_ex_rank(c.get("rank", "")):
            return {"ok": False, "error": "EX_TALENT_FORBIDDEN_AT_GENESIS"}

    ai_fill_needed = max(0, t_max - len(chosen)) if ticket.get("role") == "servant" else 0
    return {
        "ok": True,
        "roll_id": roll_id,
        "role": ticket.get("role", "master"),
        "max_skills": t_max,
        "ai_fill_needed": ai_fill_needed,
        "selected_talents": chosen,
    }


def roll_master_body_tier(
    draft_id: str | None = None,
    seed: int | None = None,
    is_reroll: bool = False,
) -> dict[str, Any]:
    """抽取御主身体/回路级别，决定可选的魔术回路数量与质量挡位（每档案限重抽 1 次）。"""
    store = _load_genesis_drafts()
    did, draft_entry = _ensure_draft_entry(store, draft_id)
    if draft_entry.get("finalized"):
        return {"ok": False, "error": "DRAFT_ALREADY_FINALIZED", "message": "该创世档案已开局锁单。"}

    br = draft_entry.get("body_roll")
    if not isinstance(br, dict):
        br = {"draws_used": 0, "active_roll_id": None, "tickets": {}}
        draft_entry["body_roll"] = br

    draws_used = int(br.get("draws_used") or 0)
    active_brid = br.get("active_roll_id")
    active_ticket = (br.get("tickets") or {}).get(active_brid) if active_brid else None

    if not is_reroll and active_ticket and not active_ticket.get("superseded"):
        rerolls_left = max(0, (1 + MAX_BODY_REROLLS_PER_DRAFT) - draws_used)
        return {
            "ok": True,
            "draft_id": did,
            "already_rolled": True,
            "rerolls_remaining": rerolls_left,
            "max_rerolls": MAX_BODY_REROLLS_PER_DRAFT,
            **active_ticket,
        }

    if draws_used >= 1 + MAX_BODY_REROLLS_PER_DRAFT:
        return {
            "ok": False,
            "error": "BODY_REROLL_EXHAUSTED",
            "message": "本档案的身体级别重抽次数已用尽（最多重抽 1 次）。",
            "draft_id": did,
            "rerolls_remaining": 0,
            "max_rerolls": MAX_BODY_REROLLS_PER_DRAFT,
        }

    rng = random.Random(seed) if seed is not None else random.SystemRandom()
    picked = _weighted_sample_without_replacement(MASTER_BODY_TIERS, 1, lambda it: it["weight"], rng)[0]

    if active_brid:
        old_mem = _issued_body_rolls.get(active_brid)
        if old_mem:
            old_mem["superseded"] = True
        old_disk = (br.get("tickets") or {}).get(active_brid)
        if isinstance(old_disk, dict):
            old_disk["superseded"] = True

    brid = f"br_{uuid.uuid4().hex[:10]}"
    ticket = {
        "body_roll_id": brid,
        "draft_id": did,
        "tier_id": picked["id"],
        "tier_label": picked["name"],
        "tier_note": picked["tier_note"],
        "allowed_counts": list(picked["allowed_counts"]),
        "allowed_qualities": list(picked["allowed_qualities"]),
        "default_count": picked["default_count"],
        "default_quality": picked["default_quality"],
        "superseded": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    draws_used += 1
    br["draws_used"] = draws_used
    br["active_roll_id"] = brid
    br.setdefault("tickets", {})[brid] = ticket
    _store_ticket(_issued_body_rolls, brid, ticket)
    _save_genesis_drafts(store)

    rerolls_left = max(0, (1 + MAX_BODY_REROLLS_PER_DRAFT) - draws_used)
    return {
        "ok": True,
        "draft_id": did,
        "rerolls_remaining": rerolls_left,
        "max_rerolls": MAX_BODY_REROLLS_PER_DRAFT,
        **ticket,
    }


def validate_master_build(payload: dict[str, Any]) -> dict[str, Any]:
    """校验御主出身、身体级别对应的固定魔术回路质/量选项，以及 10 选 3 天赋。"""
    errors: list[str] = []
    selected_talents: list[dict[str, Any]] = []
    body_tier_info: dict[str, Any] | None = None

    bg_id = str(payload.get("background_id") or "").strip()
    valid_bg_ids = {b["id"] for b in MASTER_BACKGROUND_CATALOG}
    if bg_id and bg_id not in valid_bg_ids:
        errors.append(f"INVALID_MASTER_BACKGROUND:{bg_id}")

    body_roll_id = str(payload.get("body_roll_id") or "").strip()
    if body_roll_id:
        bt = _find_body_ticket(body_roll_id)
        if not bt:
            errors.append(f"BODY_ROLL_NOT_FOUND:{body_roll_id}")
        elif bt.get("superseded"):
            errors.append("BODY_ROLL_SUPERSEDED")
        else:
            body_tier_info = bt
            c_cnt = str(payload.get("circuit_count") or "").strip()
            c_qual = str(payload.get("circuit_quality") or "").strip()
            if c_cnt and c_cnt not in (bt.get("allowed_counts") or []):
                errors.append(f"CIRCUIT_COUNT_NOT_ALLOWED_FOR_TIER:{c_cnt}")
            if c_qual and c_qual not in (bt.get("allowed_qualities") or []):
                errors.append(f"CIRCUIT_QUALITY_NOT_ALLOWED_FOR_TIER:{c_qual}")

    if payload.get("roll_id"):
        tcheck = validate_talent_selection(
            str(payload.get("roll_id")),
            list(payload.get("selected_skill_ids") or []),
            min_picks=MASTER_TALENT_PICK_COUNT,
            max_picks=MASTER_TALENT_PICK_COUNT,
        )
        if not tcheck["ok"]:
            errors.append(str(tcheck["error"]))
        else:
            selected_talents = tcheck["selected_talents"]

    return {
        "ok": len(errors) == 0,
        "role": "master",
        "errors": errors,
        "body_tier": body_tier_info,
        "selected_talents": selected_talents,
    }


# ==================== 从者开局随机点数池与建卡校验 ====================

def roll_servant_point_pool(seed: int | None = None) -> dict[str, Any]:
    """
    从者开局随机抽一次点数池（用于六维 STR/END/AGI/MANA/LCK/NP 分配，禁 EX）：
    - 区间 17–25 点（钟形分布，中位数 21 点，约相当于平均 B-/C+ 级正规从者）；
    - E=1, D=2, C=3, B=4, A=5, A+=6（开局禁 EX）。
    """
    rng = random.Random(seed) if seed is not None else random.SystemRandom()
    # 3d4 + 14 -> 范围 17..26，中心 21.5，贴近型月正规从者配点均值
    dice = [rng.randint(1, 4) for _ in range(3)]
    total_points = min(25, max(17, 14 + sum(dice)))

    if total_points >= 24:
        tier_label = "一流英灵资质"
    elif total_points >= 20:
        tier_label = "正规英灵资质"
    else:
        tier_label = "特化 / 近代英灵资质"

    pool_id = f"sp_{uuid.uuid4().hex[:10]}"
    record = {
        "pool_id": pool_id,
        "total_points": total_points,
        "tier_label": tier_label,
        "stat_keys": list(STAT_KEYS),
        "rank_costs": dict(STAT_RANK_COST),
        "forbidden_ranks": ["EX", "EX+", "EX-"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _store_ticket(_issued_servant_pools, pool_id, record)
    return {"ok": True, **record}


def validate_servant_build(
    payload: dict[str, Any],
    allow_extra_classes: bool = False,
) -> dict[str, Any]:
    """校验从者开局配点、职阶、宝具与天赋选择是否全部合法。"""
    errors: list[str] = []

    cls = str(payload.get("class_name") or "").strip()
    if not cls:
        errors.append("CLASS_NAME_REQUIRED")
    elif not allow_extra_classes and cls.lower() not in STANDARD_SEVEN_CLASSES:
        errors.append(f"EXTRA_CLASS_NOT_ALLOWED:{cls}")

    stats = payload.get("stats") or {}
    if not isinstance(stats, dict):
        errors.append("STATS_MUST_BE_OBJECT")
        spent = 0
    else:
        spent = 0
        for key in STAT_KEYS:
            rk = str(stats.get(key) or "").strip().upper()
            if _is_ex_rank(rk):
                errors.append(f"EX_STAT_FORBIDDEN_AT_GENESIS:{key}")
            elif rk not in STAT_RANK_COST:
                errors.append(f"INVALID_STAT_RANK:{key}:{rk}")
            else:
                spent += STAT_RANK_COST[rk]

    pool_id = str(payload.get("pool_id") or "").strip()
    budget = None
    if pool_id:
        pool_ticket = _issued_servant_pools.get(pool_id)
        if not pool_ticket:
            errors.append(f"SERVANT_POOL_NOT_FOUND:{pool_id}")
        else:
            budget = int(pool_ticket["total_points"])
            if spent > budget:
                errors.append(f"SERVANT_POINTS_EXCEEDED:{spent}>{budget}")
    else:
        # 未绑定 pool_id 时给保守上限 22 防越界
        budget = 22
        if spent > budget:
            errors.append(f"SERVANT_POINTS_EXCEEDED:{spent}>{budget}")

    # 宝具校验（至少 1 件，禁 EX）
    nps = payload.get("noble_phantasms") or []
    if not isinstance(nps, list) or not nps:
        errors.append("NOBLE_PHANTASM_REQUIRED")
    else:
        for idx, np in enumerate(nps):
            if not isinstance(np, dict) or not str(np.get("name") or "").strip():
                errors.append(f"NOBLE_PHANTASM_NAME_REQUIRED:{idx}")
                continue
            np_rk = str(np.get("rank") or "B").strip().upper()
            if _is_ex_rank(np_rk):
                errors.append(f"EX_NP_FORBIDDEN_AT_GENESIS:{idx}")

    # 天赋校验（从者允许 0 ~ max_skills 项可选，未选满交由 AI 结合传说编写）
    max_skills = max(1, min(6, int(payload.get("max_skills") or MAX_SERVANT_TALENTS)))
    selected_talents: list[dict[str, Any]] = []
    ai_fill_needed = max_skills
    if payload.get("roll_id"):
        tcheck = validate_talent_selection(
            str(payload.get("roll_id")),
            list(payload.get("selected_skill_ids") or []),
            min_picks=0,
            max_picks=max_skills,
        )
        if not tcheck["ok"]:
            errors.append(str(tcheck["error"]))
        else:
            selected_talents = tcheck["selected_talents"]
            ai_fill_needed = max(0, max_skills - len(selected_talents))

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "spent_points": spent,
        "budget_points": budget,
        "remaining_points": (budget - spent) if budget is not None else 0,
        "max_skills": max_skills,
        "ai_fill_needed": ai_fill_needed,
        "selected_talents": selected_talents,
    }


# ==================== 三级漏斗随机 / 圣遗物 / 相性召唤 ====================

def _extract_keywords(text: str) -> list[str]:
    if not text:
        return []
    raw_tokens = re.findall(r"[a-zA-Z0-9_]{2,}|[\u3400-\u9fff]{2,}", text.lower())
    out: list[str] = []
    seen: set[str] = set()
    for tok in raw_tokens:
        if tok not in seen:
            seen.add(tok)
            out.append(tok)
    return out


def _score_candidate_affinity(
    char_id: str,
    catalyst: str = "",
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    scenario_id: str | None = None,
    source: str = "global",
) -> tuple[float, list[str]]:
    """计算单个候补从者的圣遗物/相性加权分与可读命中原因（绝不暴露底牌剧透）。"""
    if not catalyst and not master_alignment and not master_traits:
        return 1.0, []

    char_dir = GLOBAL_CHARS_DIR / char_id
    if scenario_id and str(source).startswith("scenario:"):
        sc_dir = SCENARIOS_DIR / str(scenario_id).strip() / "characters" / char_id
        if (sc_dir / "profile.json").is_file():
            char_dir = sc_dir
    pf = char_dir / "profile.json"
    if not pf.is_file():
        return 1.0, []
    try:
        prof = json.loads(pf.read_text(encoding="utf-8"))
    except Exception:
        return 1.0, []

    cat_tokens = _extract_keywords(catalyst)
    lore_text = ""
    if cat_tokens or master_traits:
        lf = char_dir / "lore.md"
        if lf.is_file():
            try:
                lore_text = lf.read_text(encoding="utf-8").lower()
            except Exception:
                lore_text = ""

    true_name = str(prof.get("true_name") or "").lower()
    hero_root = str(prof.get("hero_root") or "").lower()
    alignment = str(prof.get("alignment") or "")
    traits = [str(t).strip().lower() for t in (prof.get("traits") or []) if str(t).strip()]
    np_blob = " ".join(
        f"{np.get('name', '')} {np.get('ruby', '')} {np.get('concept', '')}"
        for np in (prof.get("noble_phantasms") or [])
        if isinstance(np, dict)
    ).lower()

    weight = 1.0
    reasons: list[str] = []

    # 1. 圣遗物关键词匹配（高优先级强加权）
    cat_tokens = _extract_keywords(catalyst)
    if cat_tokens:
        cat_hits = 0
        for tok in cat_tokens:
            if tok in true_name or tok in hero_root or tok in char_id.lower():
                weight += 18.0
                cat_hits += 1
            elif tok in np_blob:
                weight += 12.0
                cat_hits += 1
            elif any(tok in tr or tr in tok for tr in traits):
                weight += 7.0
                cat_hits += 1
            elif tok in lore_text:
                weight += 4.5
                cat_hits += 1
        if cat_hits > 0:
            reasons.append(f"圣遗物共鸣（命中 {cat_hits} 项线索）")

    # 2. 御主阵营相性（秩序/中立/混沌 × 善/中庸/恶）
    if master_alignment and alignment:
        m_align = str(master_alignment).strip()
        if m_align == alignment:
            weight += 4.0
            reasons.append(f"阵营完全契合（{alignment}）")
        else:
            m_parts = [x for x in re.split(r"[·・/\s]+", m_align) if x]
            c_parts = [x for x in re.split(r"[·・/\s]+", alignment) if x]
            shared = set(m_parts) & set(c_parts)
            if shared:
                weight += 1.8 * len(shared)
                reasons.append(f"阵营相性共鸣（{'·'.join(sorted(shared))}）")

    # 3. 御主特质/理念 TAG 命中
    trait_hits: list[str] = []
    for raw_t in master_traits or []:
        t = str(raw_t or "").strip().lower()
        if not t:
            continue
        if any(t in tr or tr in t for tr in traits) or (len(t) >= 2 and t in lore_text):
            weight += 3.0
            trait_hits.append(str(raw_t).strip())
    if trait_hits:
        reasons.append(f"相性特质共鸣（{'、'.join(trait_hits[:3])}）")

    return weight, reasons


def summon_servant(
    scenario_id: str = "fsn_fuyuki",
    class_name: str | None = None,
    catalyst: str = "",
    catalyst_char_id: str | None = None,
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    exclude_char_ids: list[str] | set[str] | None = None,
    exclude_hero_roots: list[str] | set[str] | None = None,
    exclude_classes: list[str] | set[str] | None = None,
    allow_fgo: bool | None = None,
    allow_extra_classes: bool = False,
    allow_unsummonable: bool = False,
    include_non_default: bool = False,
    require_catalyst_hit: bool = False,
    extra_filter_context: dict[str, Any] | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """
    执行随机召唤 / 圣遗物召唤 / 顶替槽位召唤：
    - 自动遵守非 FGO 仅抽 history、FGO 可抽 history|fgo、空 [] 永不随机抽出；
    - 两把防误选硬锁：
      1) catalyst_char_id 精确点名时默认拒绝 summonable=false（泳装/活动谐星/特殊变体），
         仅在玩家明确要求特殊形态并传 allow_unsummonable=True 时放行；
      2) 默认仅暴露 default=true 的常规侧面（include_non_default=False），严禁误选 default=false 特殊侧面；
    - 避免重复职阶与重复 hero_root；
    - 抽中后若该从者存在 >= 2 个合规默认侧面，仅返回轻量前 2 行菜单交 AI 拍板。
    """
    ex_ids = {str(x).strip() for x in (exclude_char_ids or []) if str(x).strip()}
    ex_roots = {str(x).strip() for x in (exclude_hero_roots or []) if str(x).strip()}
    ex_classes = {str(x).strip().lower() for x in (exclude_classes or []) if str(x).strip()}
    use_fgo = bool(allow_fgo) if allow_fgo is not None else bool(
        scenario_id and str(scenario_id).strip().lower().startswith("fgo")
    )

    # 分支 1：精确指定圣遗物对应英灵（如玩家开局自带阿瓦隆指定召唤某英灵）
    if catalyst_char_id:
        cid = str(catalyst_char_id).strip()
        sc_pf = (SCENARIOS_DIR / str(scenario_id).strip() / "characters" / cid / "profile.json") if scenario_id else None
        gl_pf = GLOBAL_CHARS_DIR / cid / "profile.json"
        if sc_pf and sc_pf.is_file():
            pf = sc_pf
            exact_source = f"scenario:{scenario_id}"
        elif gl_pf.is_file():
            pf = gl_pf
            exact_source = "global"
        else:
            return {"ok": False, "error": f"CATALYST_CHAR_NOT_FOUND:{cid}"}
        prof = json.loads(pf.read_text(encoding="utf-8"))
        # 防误选硬锁 1：未显式允许时拦截 summonable=false（防止点名某英灵时拉出泳装/活动谐星/特殊变体；同剧本本土从者例外）
        if exact_source == "global" and not prof.get("summonable", False) and not allow_unsummonable:
            return {
                "ok": False,
                "error": f"CHAR_NOT_SUMMONABLE:{cid}",
                "message": "该角色标记为 summonable=false（泳装/活动变体或不可常规召唤态）；若玩家确需召唤此特殊变体，请显式设置 allow_unsummonable=true。",
            }
        hroot = str(prof.get("hero_root") or cid)
        p_cls = str(prof.get("class_name") or "").strip()
        if cid in ex_ids:
            return {"ok": False, "error": f"CHAR_ALREADY_IN_WAR:{cid}"}
        if hroot in ex_roots:
            return {"ok": False, "error": f"HERO_ROOT_COLLISION:{cid}:{hroot}"}
        if class_name and p_cls.lower() != class_name.strip().lower():
            return {"ok": False, "error": f"CLASS_MISMATCH:{cid}:{p_cls}!={class_name}"}
        if p_cls.lower() in ex_classes:
            return {"ok": False, "error": f"CLASS_SLOT_OCCUPIED:{p_cls}"}

        facets_dict = prof.get("facets") or {}
        allowed_facets, preferred_facets = resolve_worldline_facets(
            prof,
            scenario_id=scenario_id,
            allow_fgo=use_fgo,
            strict_summon_pool=(exact_source == "global"),
        )
        matching_facets = allowed_facets if include_non_default else preferred_facets
        # 仅当显式放行特殊角色（allow_unsummonable）且无世界线匹配 tag 时回退到 default=true 侧面
        if not matching_facets:
            if allow_unsummonable:
                default_fallback = [
                    str(fid) for fid, fi in facets_dict.items()
                    if isinstance(fi, dict) and bool(fi.get("default", False))
                ]
                matching_facets = default_fallback or list(facets_dict.keys()) or list(prof.get("default_facets") or [])
            else:
                return {
                    "ok": False,
                    "error": f"NO_WORLDLINE_COMPATIBLE_FACET:{cid}:{scenario_id}",
                }

        chosen = {
            "id": cid,
            "catalog_no": prof.get("catalog_no"),
            "hero_root": hroot,
            "true_name": prof.get("true_name", cid),
            "class_name": p_cls,
            "tier": prof.get("tier", 3),
            "status": prof.get("status", "ready"),
            "source": exact_source,
            "matching_facets": matching_facets,
            "auto_facet": matching_facets[0] if len(matching_facets) == 1 else None,
            "needs_facet_pick": len(matching_facets) >= 2,
        }
        summon_mode = "catalyst_exact"
        reasons = [f"专属圣遗物精确响应（{catalyst or cid}）"]
        pool_count = 1
    else:
        # 分支 2：标准过滤漏斗 + 圣遗物/相性加权随机抽取
        candidates = list_summon_candidates(
            class_name=class_name,
            exclude_char_ids=ex_ids,
            exclude_hero_roots=ex_roots,
            require_ready=True,
            scenario_id=scenario_id,
            allow_fgo=use_fgo,
            allow_extra_classes=allow_extra_classes,
        )
        if ex_classes:
            candidates = [
                c for c in candidates
                if str(c.get("class_name") or "").strip().lower() not in ex_classes
            ]
        # 分世界规则插件钩子：允许当前剧本的 rules.py 施加世界专属过滤（如冬木正规召唤 Assassin 仅限哈桑系）
        from scenario_sdk import invoke_filter_candidates
        candidates = invoke_filter_candidates(
            candidates,
            scenario_id=scenario_id,
            class_name=class_name,
            catalyst=catalyst,
            allow_fgo=use_fgo,
            allow_extra_classes=allow_extra_classes,
            extra_context=extra_filter_context,
        )
        if not candidates:
            return {
                "ok": False,
                "error": "NO_SUMMON_CANDIDATES",
                "scenario_id": scenario_id,
                "class_name": class_name,
            }

        scored: list[tuple[dict[str, Any], float, list[str]]] = []
        has_catalyst_hit = False
        for c in candidates:
            w, rs = _score_candidate_affinity(
                char_id=c["id"],
                catalyst=catalyst,
                master_alignment=master_alignment,
                master_traits=master_traits,
                scenario_id=scenario_id,
                source=str(c.get("source") or "global"),
            )
            rule_mult = float(c.get("_rule_weight_mult", 1.0))
            if rule_mult != 1.0:
                w = max(0.01, w * rule_mult)
            if catalyst and any("圣遗物" in r for r in rs):
                has_catalyst_hit = True
            scored.append((c, w, rs))

        # 若明确给了圣遗物且命中了至少 1 名候补，则优先从命中圣遗物的子池加权抽选（避免拿剑鞘却召出毫不相干的人）
        if has_catalyst_hit:
            active_pool = [item for item in scored if any("圣遗物" in r for r in item[2])]
            summon_mode = "catalyst_weighted"
        elif require_catalyst_hit and catalyst:
            return {
                "ok": False,
                "error": "CATALYST_NO_MATCH",
                "scenario_id": scenario_id,
                "class_name": class_name,
                "catalyst": catalyst,
            }
        else:
            active_pool = scored
            summon_mode = "affinity_weighted" if (master_alignment or master_traits) else "random_pool"

        rng = random.Random(seed) if seed is not None else random.SystemRandom()
        weights = [item[1] for item in active_pool]
        total_w = sum(weights)
        r = rng.uniform(0.0, total_w)
        acc = 0.0
        picked_tuple = active_pool[-1]
        for item in active_pool:
            acc += item[1]
            if acc >= r:
                picked_tuple = item
                break

        chosen, _, reasons = picked_tuple
        pool_count = len(active_pool)

    # 侧面菜单提取（仅暴露合规默认侧面，严禁把 FGO 或 default=false 侧面混给常规召唤）
    cid = chosen["id"]
    matching_set = set(chosen["matching_facets"])
    raw_menu = list_facets(
        [cid],
        scenario_id=scenario_id,
        prefer_session=False,
        allow_fgo=use_fgo,
        include_non_default=include_non_default,
        global_only=(str(chosen.get("source") or "global") == "global"),
    ).get(cid, {})
    filtered_options = [
        opt for opt in (raw_menu.get("options") or [])
        if opt.get("facet_id") in matching_set
    ]
    if not filtered_options and raw_menu.get("options"):
        filtered_options = list(raw_menu["options"])

    auto_selected = len(filtered_options) == 1
    auto_facet = filtered_options[0]["facet_id"] if auto_selected else None

    return {
        "ok": True,
        "summon_mode": summon_mode,
        "scenario_id": scenario_id,
        "pool_count": pool_count,
        "match_reasons": reasons or ["无圣遗物·常规英灵座随机响应"],
        "servant": {
            "char_id": cid,
            "catalog_no": chosen.get("catalog_no"),
            "true_name": chosen["true_name"],
            "class_name": chosen["class_name"],
            "hero_root": chosen["hero_root"],
            "tier": chosen["tier"],
        },
        "auto_selected": auto_selected,
        "active_facet": auto_facet,
        "needs_facet_pick": not auto_selected,
        "facet_options": filtered_options,
    }


# ==================== 自建御主 / 自建从者局内物化 ====================

def _sanitize_custom_id(raw_id: str, prefix: str = "custom") -> str:
    clean = re.sub(r"[^a-z0-9_-]+", "_", str(raw_id or "").strip().lower()).strip("_")
    if not clean or len(clean) < 2:
        clean = f"{prefix}_{uuid.uuid4().hex[:6]}"
    if not _VALID_ID_RE.match(clean):
        clean = clean[:60]
    return clean


def materialize_custom_character(
    spec: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    将创世阶段玩家自建的御主 / 自建从者 / 继承英灵态物化到局内目录：
      data/sessions/{session_id}/characters/{char_id}/
    绝不修改或污染静态全局库 data/lore/characters/。
    """
    role = str(spec.get("role") or ("servant" if spec.get("class_name") else "master")).strip().lower()
    is_servant = role == "servant"
    prefix = "custom_servant" if is_servant else "player_master"
    char_id = _sanitize_custom_id(str(spec.get("char_id") or spec.get("id") or ""), prefix=prefix)

    true_name = str(spec.get("true_name") or spec.get("name") or ("无名英灵" if is_servant else "无名御主")).strip()
    class_name = str(spec.get("class_name") or "").strip() if is_servant else None
    gender = str(spec.get("gender") or "未指定").strip()
    alignment = str(spec.get("alignment") or "中立·中庸").strip()
    attribute = str(spec.get("attribute") or "人").strip()
    traits = [str(t).strip() for t in (spec.get("traits") or ["人型"]) if str(t).strip()]

    # 解析已选天赋（支持 roll_id + selected_skill_ids；从者允许 0 项并记录 AI 补写数量）
    talents: list[dict[str, Any]] = []
    max_servant_skills = max(1, min(6, int(spec.get("max_skills") or MAX_SERVANT_TALENTS))) if is_servant else MASTER_TALENT_PICK_COUNT
    if spec.get("roll_id"):
        tcheck = validate_talent_selection(
            str(spec["roll_id"]),
            list(spec.get("selected_skill_ids") or []),
            min_picks=0 if is_servant else MASTER_TALENT_PICK_COUNT,
            max_picks=max_servant_skills if is_servant else MASTER_TALENT_PICK_COUNT,
        )
        if not tcheck["ok"]:
            return {"ok": False, "error": tcheck["error"], "details": tcheck}
        talents = tcheck["selected_talents"]
    elif isinstance(spec.get("selected_talents"), list):
        for item in spec["selected_talents"]:
            if isinstance(item, dict) and item.get("name"):
                talents.append({
                    "name": str(item["name"]).strip(),
                    "rank": str(item.get("rank") or "").strip(),
                    "description": str(item.get("description") or "").strip(),
                })
            elif isinstance(item, str) and item.strip():
                talents.append({"name": item.strip(), "rank": "", "description": ""})

    personal_skills: dict[str, str] = {}
    for t in talents:
        rk_str = str(t.get("rank") or "").strip()
        desc_str = str(t.get("description") or "").strip()
        if rk_str and desc_str:
            personal_skills[t["name"]] = f"{rk_str}（{desc_str}）"
        elif rk_str:
            personal_skills[t["name"]] = rk_str
        else:
            personal_skills[t["name"]] = desc_str

    talent_completion: dict[str, Any] | None = None
    if is_servant:
        ai_fill_needed = max(0, max_servant_skills - len(talents))
        talent_completion = {
            "max_skills": max_servant_skills,
            "player_picked_count": len(talents),
            "ai_fill_needed": ai_fill_needed,
            "status": "pending_ai_completion" if ai_fill_needed > 0 else "complete",
        }

    # 魔术师专属参数或从者六维 + 玩家自由背景字段
    body_tier_id = str(spec.get("body_tier_id") or "").strip()
    body_tier_label = str(spec.get("body_tier_label") or "").strip()
    background_id = str(spec.get("background_id") or "").strip()
    appearance_text = str(spec.get("appearance") or "").strip()[:500]
    personality_text = str(spec.get("personality") or spec.get("persona") or "").strip()[:500]
    opening_hook_text = str(spec.get("opening_hook") or "").strip()[:1000]
    if is_servant:
        stats = {k: str((spec.get("stats") or {}).get(k) or "C").strip().upper() for k in STAT_KEYS}
        noble_phantasms = []
        for raw_np in (spec.get("noble_phantasms") or []):
            if isinstance(raw_np, dict):
                np_copy = dict(raw_np)
                if np_copy.get("concept") is not None:
                    np_copy["concept"] = str(np_copy["concept"]).strip()[:1000]
                noble_phantasms.append(np_copy)
        tier = int(spec.get("tier") or 3)
        class_skills = dict(spec.get("class_skills") or {})
        origin_text = str(spec.get("historical_origin") or spec.get("background") or "由玩家于创世阶段拟定之英灵灵基。").strip()[:2500]
        master_meta = None
    else:
        if spec.get("body_roll_id"):
            mcheck = validate_master_build(spec)
            if not mcheck["ok"]:
                return {"ok": False, "error": mcheck["errors"][0], "details": mcheck}
            bt = mcheck.get("body_tier") or {}
            body_tier_id = str(bt.get("tier_id") or body_tier_id)
            body_tier_label = str(bt.get("tier_label") or body_tier_label)
        stats = dict(spec.get("stats") or {
            "STR": "E", "END": "E", "AGI": "E", "MANA": "D", "LCK": "C", "NP": "E"
        })
        noble_phantasms = []
        tier = int(spec.get("tier") or 1)
        class_skills = {}
        origin_text = str(spec.get("background") or "踏入圣杯战争的御主。").strip()[:2500]
        master_meta = {
            "background_id": background_id or "custom",
            "body_tier_id": body_tier_id or "",
            "body_tier_label": body_tier_label or "",
            "origin": str(spec.get("origin") or "未明").strip(),
            "element": str(spec.get("element") or "未明").strip(),
            "circuit_count": str(spec.get("circuit_count") or "常规").strip(),
            "circuit_quality": str(spec.get("circuit_quality") or "常规").strip(),
            "lineage": str(spec.get("lineage") or "独立魔术师").strip(),
            "mystic_codes": list(spec.get("mystic_codes") or []),
            "coc_allocations": dict(spec.get("coc_allocations") or {}),
        }

    base_body: dict[str, Any] = {
        "physique": str(spec.get("physique") or "由首幕结合背景自然描写").strip(),
        "default_attire": str(spec.get("default_attire") or (appearance_text[:90] if appearance_text else "由首幕结合背景自然描写")).strip(),
        "body_features": list(spec.get("body_features") or []),
    }
    if appearance_text:
        base_body["appearance_detail"] = appearance_text

    custom_bg_detail: dict[str, str] = {
        "appearance": appearance_text,
        "personality": personality_text,
        "opening_hook": opening_hook_text,
    }

    profile: dict[str, Any] = {
        "id": char_id,
        "hero_root": str(spec.get("hero_root") or char_id),
        "true_name": true_name,
        "class_name": class_name,
        "gender": gender,
        "alignment": alignment,
        "attribute": attribute,
        "tier": tier,
        "stats": stats,
        "traits": traits,
        "class_skills": class_skills,
        "personal_skills": personal_skills,
        "noble_phantasms": noble_phantasms,
        "base_body": base_body,
        "custom_background_detail": custom_bg_detail,
        "bond_profile": {
            "init": {
                "trust": 20, "respect": 20, "affection": 15,
                "understanding": 15, "awe": 0, "betrayal_risk": 5,
            }
        },
        "summonable": False,
        "status": "ready",
        "is_custom": True,
        "default_facets": ["default"],
        "facets": {
            "default": {
                "file": "default.md",
                "tags": ["custom"],
                "default": True,
            }
        },
    }
    if master_meta is not None:
        profile["master_meta"] = master_meta
    if talent_completion is not None:
        profile["talent_completion"] = talent_completion

    # 组装 lore.md
    lore_lines = [
        f"# {true_name}",
        "",
        f"- **身份**：{'自建从者（' + str(class_name) + '）' if is_servant else '玩家御主'}",
        f"- **阵营 / 属性**：{alignment} / {attribute}",
    ]
    if is_servant and traits:
        lore_lines.append(f"- **特性与召唤相性词条**：{'、'.join(traits)}")
    if master_meta:
        lore_lines.extend([
            f"- **出身 / 家系**：{master_meta['lineage']}",
            f"- **身体 / 回路级别**：{master_meta.get('body_tier_label') or '未指定'}",
            f"- **魔术属性 / 起源**：{master_meta['element']} / {master_meta['origin']}",
            f"- **魔术回路**：数量 {master_meta['circuit_count']}｜质量 {master_meta['circuit_quality']}",
        ])
        if master_meta["mystic_codes"]:
            lore_lines.append(f"- **持有礼装**：{'、'.join(str(x) for x in master_meta['mystic_codes'])}")
    if appearance_text:
        lore_lines.extend(["", "## 外貌与衣着特征", appearance_text])
    if personality_text:
        lore_lines.extend(["", "## 性格底色与行事风格", personality_text])
    lore_lines.extend(["", "## 背景与出处", origin_text])
    if opening_hook_text:
        lore_lines.extend(["", "## 开场切入情境（玩家自述）", opening_hook_text])
    if personal_skills:
        lore_lines.extend(["", "## 固有天赋与技能"])
        for sk_n, sk_v in personal_skills.items():
            lore_lines.append(f"- **{sk_n}**：{sk_v}")
    if talent_completion and talent_completion["ai_fill_needed"] > 0:
        lore_lines.extend([
            "",
            "## 待补完固有技能（AI 编写）",
            f"- 本英灵固有技能上限为 **{talent_completion['max_skills']}** 项，玩家在创世阶段已选 **{talent_completion['player_picked_count']}** 项。",
            f"- 请导演 AI 根据本英灵真名、历史出处与宝具故事，补写其余 **{talent_completion['ai_fill_needed']}** 项契合传说的固有技能（开局禁 EX 级，仅写入局内档案）。",
        ])
    if noble_phantasms:
        lore_lines.extend(["", "## 宝具"])
        for np in noble_phantasms:
            if isinstance(np, dict):
                lore_lines.append(
                    f"- **{np.get('name', '未命名宝具')}**（{np.get('rank', 'B')} / {np.get('kind', '对人宝具')}）：{np.get('concept', '')}"
                )

    persona_hint = personality_text or origin_text[:180]
    facet_lines = [
        f"# {true_name} · 默认现界侧面",
        "",
        "## 人格底色与记忆范围",
        f"- {persona_hint}",
        f"- 阵营：{alignment}；初始状态已锚定于本局时间线。",
    ]
    if opening_hook_text:
        facet_lines.extend(["", "## 开场切入钩子", f"- {opening_hook_text}"])

    dst_dir = get_session_dir(session_id) / "characters" / char_id
    (dst_dir / "facets").mkdir(parents=True, exist_ok=True)
    atomic_write_json(dst_dir / "profile.json", profile)
    (dst_dir / "lore.md").write_text("\n".join(lore_lines).strip() + "\n", encoding="utf-8")
    (dst_dir / "facets" / "default.md").write_text("\n".join(facet_lines).strip() + "\n", encoding="utf-8")

    return {
        "ok": True,
        "char_id": char_id,
        "role": "servant" if is_servant else "master",
        "class_name": class_name,
        "true_name": true_name,
        "facet_id": "default",
        "talent_completion": talent_completion,
        "path": str(dst_dir),
    }


# ==================== 剧本时间节点目录与胶卷清单 ====================

def build_scenario_time_anchors(scenario_id: str, meta: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """
    为指定剧本生成开局可选「时间节点」清单（绝不凭空编造型月设定）：
    1. 首项始终为 auto（交由 AI 依玩家背景切入）；
    2. 若 scenario_meta.json 显式定义了 time_anchors，优先采用；
    3. 否则直接从 data/lore/scenarios/{scenario_id}/worldbook/timeline_events.json 动态聚合里程碑；
    4. 末项始终为 custom（自由指定天数与时段）。
    """
    m = meta or {}
    default_time = str(m.get("default_time") or "深夜")
    default_hour = SLOT_DEFAULT_HOUR.get(default_time, 22)

    anchors: list[dict[str, Any]] = [
        {
            "id": "auto",
            "label": "交由 AI 依背景切入",
            "mode": "ai_decided",
            "day": None,
            "time_slot": "",
            "hour": None,
            "summary": "依据你填写的角色出身、开场自述与世界线氛围，由导演自动择定最贴合的时间切点。",
            "recommended_location": "",
        }
    ]

    explicit = m.get("time_anchors")
    if isinstance(explicit, list) and explicit:
        for idx, item in enumerate(explicit):
            if not isinstance(item, dict) or not item.get("label"):
                continue
            slot = str(item.get("time_slot") or default_time)
            hr = int(item["hour"]) if item.get("hour") is not None else SLOT_DEFAULT_HOUR.get(slot, default_hour)
            anchors.append({
                "id": str(item.get("id") or f"anchor_{idx}"),
                "label": str(item["label"]).strip(),
                "mode": "fixed",
                "day": int(item["day"]) if item.get("day") is not None else 1,
                "time_slot": slot,
                "hour": hr % 24,
                "summary": str(item.get("summary") or "").strip(),
                "recommended_location": str(item.get("recommended_location") or "").strip(),
            })
    else:
        tl_file = SCENARIOS_DIR / scenario_id / "worldbook" / "timeline_events.json"
        events: list[dict[str, Any]] = []
        if tl_file.is_file():
            try:
                raw_tl = json.loads(tl_file.read_text(encoding="utf-8"))
                events = [e for e in (raw_tl.get("events") or []) if isinstance(e, dict)]
            except Exception:
                events = []

        # 1. 战前 / 序幕前夜（Day 0）
        day0_ev = next((e for e in events if (e.get("window") or {}).get("day") == 0), None)
        if day0_ev:
            d0_slot = str((day0_ev.get("window") or {}).get("time_slot") or default_time)
            d0_title = str(day0_ev.get("title") or "序幕前夜").strip()
            anchors.append({
                "id": "pre_opening",
                "label": f"序幕前夜 · {d0_title}",
                "mode": "fixed",
                "day": 0,
                "time_slot": d0_slot,
                "hour": SLOT_DEFAULT_HOUR.get(d0_slot, 17),
                "summary": str(day0_ev.get("brief") or "").strip(),
                "recommended_location": str(day0_ev.get("location_id") or "").strip(),
            })
        else:
            anchors.append({
                "id": "pre_opening",
                "label": "序幕前夜 · 变局之前（前夜）",
                "mode": "fixed",
                "day": 0,
                "time_slot": "深夜",
                "hour": 21,
                "summary": "正篇事件爆发前夜，各阵营尚在暗中准备，适合以独立视角提前入场。",
                "recommended_location": "",
            })

        # 2. 按天数从 timeline_events.json 提炼代表性里程碑（优先无路线锁定的共通事件）
        by_day_shared: dict[int, dict[str, Any]] = {}
        by_day_all: dict[int, dict[str, Any]] = {}
        for ev in events:
            win = ev.get("window") or {}
            if win.get("day") is None:
                continue
            d = int(win["day"])
            if d < 1:
                continue
            if d not in by_day_all:
                by_day_all[d] = ev
            if not ev.get("route_id") and d not in by_day_shared:
                by_day_shared[d] = ev

        picked_days: list[int] = sorted(by_day_shared.keys())
        source_map = by_day_shared
        if len(picked_days) < 3 and len(by_day_all) > len(picked_days):
            picked_days = sorted(by_day_all.keys())
            source_map = by_day_all

        if len(picked_days) > 5:
            # 保留首日并均匀采样至最多 5 个时间节点
            idxs = sorted({0, round((len(picked_days) - 1) * 0.25), round((len(picked_days) - 1) * 0.5), round((len(picked_days) - 1) * 0.75), len(picked_days) - 1})
            picked_days = [picked_days[i] for i in idxs]

        for d in picked_days:
            ev = source_map[d]
            win = ev.get("window") or {}
            slot = str(win.get("time_slot") or default_time)
            hr = int(win["hour"]) if win.get("hour") is not None else SLOT_DEFAULT_HOUR.get(slot, default_hour)
            title = str(ev.get("title") or f"第 {d} 日").strip()
            if len(title) > 16:
                title = title[:16] + "…"
            anchors.append({
                "id": f"day_{d}_{slot}",
                "label": f"第 {d} 日 {slot} · {title}",
                "mode": "fixed",
                "day": d,
                "time_slot": slot,
                "hour": hr % 24,
                "summary": str(ev.get("brief") or "").strip(),
                "recommended_location": str(ev.get("location_id") or "").strip(),
            })

    anchors.append({
        "id": "custom",
        "label": "自定义天数与时段…",
        "mode": "custom",
        "day": 1,
        "time_slot": default_time,
        "hour": default_hour,
        "summary": "自由输入开局天数（0 为前夜，负数如 -2 为开战前 2 日）与时段。",
        "recommended_location": "",
    })
    return anchors


def list_scenarios_catalog() -> list[dict[str, Any]]:
    """
    汇总全部可用剧本胶卷目录（合并宏观时间顺序总表 worldlines_timeline.json、内置元数据与磁盘 scenarios/* 实时扫描）。
    按 timeline_order -> timeline_year -> scenario_id 升序排列，供前端胶卷选择与御主继承时间线先后校验复用。
    """
    timeline_reg = load_worldlines_timeline()
    scenario_ids: set[str] = set(BUILTIN_SCENARIO_META.keys()) | set(timeline_reg.keys())
    if SCENARIOS_DIR.is_dir():
        for d in SCENARIOS_DIR.iterdir():
            if d.is_dir() and not d.name.startswith("."):
                scenario_ids.add(d.name)

    catalog: list[dict[str, Any]] = []
    for sid in sorted(scenario_ids):
        tl_entry = timeline_reg.get(sid) or {}
        meta = dict(BUILTIN_SCENARIO_META.get(sid) or {
            "title": sid,
            "subtitle": sid,
            "timeline_year": tl_entry.get("approx_year") or 2004,
            "branch": tl_entry.get("branch") or ("fgo" if sid.lower().startswith("fgo") else "fate"),
            "supports_servants": True,
            "description": "自定义型月世界线剧本。",
            "default_location": "",
            "default_time": "深夜",
            "bg_hint": "",
        })
        sc_dir = SCENARIOS_DIR / sid
        meta_file = sc_dir / "scenario_meta.json"
        if meta_file.is_file():
            try:
                meta.update(json.loads(meta_file.read_text(encoding="utf-8")))
            except Exception:
                pass

        approx_year = int(tl_entry.get("approx_year") if tl_entry.get("approx_year") is not None else meta.get("timeline_year", 2004))
        timeline_order = int(tl_entry.get("order") if tl_entry.get("order") is not None else approx_year)
        era_label = str(tl_entry.get("era_label") or f"AD {approx_year}")

        cast_ids = list_scenario_cast(sid)
        locs = load_locations(sid)
        wb_idx = sc_dir / "worldbook" / "index.json"
        wb_count = 0
        if wb_idx.is_file():
            try:
                wb_count = len(json.loads(wb_idx.read_text(encoding="utf-8")).get("entries") or [])
            except Exception:
                wb_count = 0
        has_timeline = (sc_dir / "worldbook" / "timeline_events.json").is_file()
        on_disk = sc_dir.is_dir()

        default_loc = str(meta.get("default_location") or "")
        if not default_loc and locs:
            default_loc = next(iter(locs.keys()))

        # 汇总可替换席位清单（优先本世界自包含 characters/ 内的本土御主与本土从者，兼容旧 global_servants）
        raw_dc = meta.get("default_cast") or {}
        declared_servants = list(raw_dc.get("servants") or raw_dc.get("global_servants") or [])
        declared_sv_map: dict[str, dict[str, Any]] = {
            str(sv["char_id"]): sv
            for sv in declared_servants
            if isinstance(sv, dict) and sv.get("char_id")
        }

        replaceable_roster: list[dict[str, Any]] = []
        default_servant_ids: list[str] = []
        default_servant_hero_roots: list[str] = []
        missing_servants: list[str] = []
        seen_roster_cids: set[str] = set()
        seen_sv_cids: set[str] = set()
        seen_sv_roots: set[str] = set()

        # 1. 先处理本地人类/御主角色（非从者）
        local_non_servants: list[str] = []
        local_servants_discovered: list[str] = []
        for lcid in (raw_dc.get("local_characters") or cast_ids):
            scid = str(lcid)
            if scid in declared_sv_map:
                continue
            lpf = sc_dir / "characters" / scid / "profile.json"
            if not lpf.is_file():
                continue
            try:
                lp = json.loads(lpf.read_text(encoding="utf-8"))
            except Exception:
                lp = {}
            is_local_sv = bool(lp.get("class_name")) or str(lp.get("role") or "").lower() == "servant"
            if is_local_sv:
                local_servants_discovered.append(scid)
                continue
            local_non_servants.append(scid)
            lname = str(lp.get("true_name") or scid)
            lrole = str(lp.get("role") or "master").lower()
            if lrole == "master" and scid not in seen_roster_cids:
                seen_roster_cids.add(scid)
                replaceable_roster.append({
                    "char_id": scid,
                    "name": lname,
                    "kind": "master",
                    "slot": "master",
                    "source": f"scenario:{sid}",
                })

        # 同时扫描目录中未列在 local_characters 里的新增本土角色（含完整建档在本世界中的从者）
        for disk_cid in cast_ids:
            if disk_cid in local_non_servants or disk_cid in local_servants_discovered or disk_cid in declared_sv_map:
                continue
            dpf = sc_dir / "characters" / disk_cid / "profile.json"
            try:
                dp = json.loads(dpf.read_text(encoding="utf-8"))
            except Exception:
                dp = {}
            if bool(dp.get("class_name")) or str(dp.get("role") or "").lower() == "servant":
                local_servants_discovered.append(disk_cid)
            else:
                local_non_servants.append(disk_cid)
                if str(dp.get("role") or "master").lower() == "master" and disk_cid not in seen_roster_cids:
                    seen_roster_cids.add(disk_cid)
                    replaceable_roster.append({
                        "char_id": disk_cid,
                        "name": str(dp.get("true_name") or disk_cid),
                        "kind": "master",
                        "slot": "master",
                        "source": f"scenario:{sid}",
                    })

        # 2. 处理原生从者席位（按 scenario_meta 声明顺序优先，再补目录中自动发现的本土从者）
        ordered_sv_entries: list[dict[str, Any]] = list(declared_servants)
        for dcid in local_servants_discovered:
            if dcid not in declared_sv_map:
                ordered_sv_entries.append({"char_id": dcid})

        for sv in ordered_sv_entries:
            if not isinstance(sv, dict) or not sv.get("char_id"):
                continue
            scid = str(sv["char_id"])
            if scid in seen_sv_cids:
                continue
            seen_sv_cids.add(scid)

            local_pf = sc_dir / "characters" / scid / "profile.json"
            global_pf = GLOBAL_CHARS_DIR / scid / "profile.json"
            declared_src = str(sv.get("source") or "").strip().lower()
            prof: dict[str, Any] = {}
            sv_source = "missing"
            if local_pf.is_file():
                sv_source = f"scenario:{sid}"
                try:
                    prof = json.loads(local_pf.read_text(encoding="utf-8"))
                except Exception:
                    prof = {}
            elif declared_src != "pending_local" and global_pf.is_file():
                sv_source = "global"
                try:
                    prof = json.loads(global_pf.read_text(encoding="utf-8"))
                except Exception:
                    prof = {}
            else:
                missing_servants.append(scid)

            sname = str(prof.get("true_name") or scid)
            hroot = str(prof.get("hero_root") or scid)
            raw_slot = str(sv.get("slot") or prof.get("slot") or prof.get("class_name") or "").lower()
            ssl = raw_slot
            sv_cls_norm = str(prof.get("class_name") or raw_slot.replace("rogue_", "") or "").strip()
            if sv_cls_norm:
                sv_cls_norm = sv_cls_norm[0].upper() + sv_cls_norm[1:]
            mid_raw = sv.get("master_id", prof.get("master_id"))
            master_disp = ""
            if mid_raw:
                mpf = sc_dir / "characters" / str(mid_raw) / "profile.json"
                if mpf.is_file():
                    try:
                        master_disp = str(json.loads(mpf.read_text(encoding="utf-8")).get("true_name") or mid_raw)
                    except Exception:
                        master_disp = str(mid_raw)
                else:
                    master_disp = str(mid_raw)
            allowed_fids, pref_fids = resolve_worldline_facets(
                prof,
                scenario_id=sid,
                allow_fgo=str(sid).lower().startswith("fgo"),
                strict_summon_pool=False,
            ) if prof else ([], [])
            sv_facet_opts = [
                {
                    "facet_id": fid,
                    "is_default": fid in pref_fids,
                }
                for fid in allowed_fids
            ]
            declared_fid = str(sv.get("facet_id") or "").strip()
            default_fid = (
                declared_fid
                if (declared_fid and declared_fid in allowed_fids)
                else (pref_fids[0] if pref_fids else (allowed_fids[0] if allowed_fids else ""))
            )
            is_non_slot = raw_slot.startswith("rogue_") or raw_slot in ("ruler", "archer_extra")
            default_servant_ids.append(scid)
            if hroot not in seen_sv_roots:
                seen_sv_roots.add(hroot)
                default_servant_hero_roots.append(hroot)

            replaceable_roster.append({
                "char_id": scid,
                "hero_root": hroot,
                "name": sname,
                "kind": "servant",
                "slot": ssl,
                "class_name": sv_cls_norm,
                "alignment": str(prof.get("alignment") or ""),
                "attribute": str(prof.get("attribute") or ""),
                "traits": [str(t).strip() for t in (prof.get("traits") or []) if str(t).strip()],
                "master_id": mid_raw,
                "master_name": master_disp,
                "is_non_slot": is_non_slot,
                "default_facet_id": default_fid,
                "facet_options": sv_facet_opts,
                "source": sv_source,
            })

        # 默认非从者基底名单（从者由前端/编排层按互斥槽位装入，避免把两个互斥 Assassin 同时塞入 default_cast_ids）
        default_cast_base_ids = local_non_servants if local_non_servants else cast_ids

        location_items = [
            {
                "id": lid,
                "name": str((lv or {}).get("name") or lid),
                "concealment": str((lv or {}).get("concealment") or ""),
                "visual_hint": str((lv or {}).get("visual_hint") or ""),
            }
            for lid, lv in locs.items()
        ]
        time_anchors = build_scenario_time_anchors(sid, meta)
        from scenario_sdk import has_scenario_rules, load_scenario_rules
        has_plugin = has_scenario_rules(sid)
        mode_anchors: dict[str, list[dict[str, Any]]] | None = None
        if has_plugin:
            rmod = load_scenario_rules(sid)
            if rmod is not None:
                canon_eps = getattr(rmod, "CANON_ENTRY_POINTS", None)
                loose_eps = getattr(rmod, "SEMI_SANDBOX_ENTRY_POINTS", None)
                if isinstance(canon_eps, list) or isinstance(loose_eps, list):
                    mode_anchors = {}
                    if isinstance(canon_eps, list):
                        mode_anchors["STRICT"] = [dict(x) for x in canon_eps if isinstance(x, dict)]
                    if isinstance(loose_eps, list):
                        mode_anchors["LOOSE"] = [dict(x) for x in loose_eps if isinstance(x, dict)]

        catalog.append({
            "scenario_id": sid,
            "title": meta["title"],
            "subtitle": meta["subtitle"],
            "timeline_year": approx_year,
            "timeline_order": timeline_order,
            "era_label": era_label,
            "branch": meta["branch"],
            "supports_servants": bool(meta.get("supports_servants", True)),
            "description": meta["description"],
            "default_location": default_loc,
            "default_time": meta.get("default_time", "深夜"),
            "bg_hint": meta.get("bg_hint", ""),
            "on_disk": on_disk,
            "ready": on_disk and (len(cast_ids) > 0 or wb_count > 0 or len(locs) > 0),
            "has_rules_plugin": has_plugin,
            "mode_anchors": mode_anchors,
            "default_cast_ids": default_cast_base_ids,
            "default_servant_ids": default_servant_ids,
            "default_servant_hero_roots": default_servant_hero_roots,
            "missing_servants": missing_servants,
            "replaceable_roster": replaceable_roster,
            "cast_count": len(cast_ids),
            "locations_count": len(locs),
            "locations": location_items,
            "time_anchors": time_anchors,
            "worldbook_count": wb_count,
            "has_timeline": has_timeline,
        })

    catalog.sort(key=lambda item: (item["timeline_order"], item["timeline_year"], item["scenario_id"]))
    return catalog


# ==================== 跨局结案继承档案（data/legacy_archives/） ====================

def archive_completed_campaign(
    final_summary: str,
    fgo_tags: list[str] | None = None,
    ending_title: str = "",
    master_id: str | None = None,
    master_name: str | None = None,
    session_id: str | None = None,
    state: dict[str, Any] | None = None,
    extra_fgo_profile: dict[str, Any] | None = None,
    ending_type: str = "NORMAL_END",
    unlocked_achievements: list[dict[str, Any]] | None = None,
    custom_epitaph: dict[str, Any] | None = None,
    campaign_stats: dict[str, Any] | None = None,
    archive_id_override: str | None = None,
    ending_badge: str = "",
    ending_subtitle: str = "",
) -> dict[str, Any]:
    """
    结案归档当前战役，生成永久跨局继承档案（data/legacy_archives/{archive_id}.json）：
    - 汇总本次战役历史大总结（含 memory.db 已凝练的 ARC 阶段总结）、FGO 相关词条与最终状态；
    - 自动开启 heroic_spirit_eligible=True（成为英灵的资格）并结算 CoC 7 版风格继承加点预算。
    """
    st = state if state is not None else load_state()
    sid = session_id or str(st.get("session_id") or DEFAULT_SESSION_ID)
    worldline = str(st.get("worldline") or "fsn_fuyuki")

    # 解析御主身份与天赋
    slot_bindings = st.get("slot_bindings") or {}
    resolved_master_id = (
        master_id
        or slot_bindings.get("player_master")
        or ((st.get("alive_masters") or [None])[0])
        or "player_master"
    )
    m_prof_path = get_session_dir(sid) / "characters" / str(resolved_master_id) / "profile.json"
    m_prof: dict[str, Any] = {}
    if m_prof_path.is_file():
        try:
            m_prof = json.loads(m_prof_path.read_text(encoding="utf-8"))
        except Exception:
            m_prof = {}

    resolved_master_name = (
        str(master_name or "").strip()
        or str(m_prof.get("true_name") or "").strip()
        or str(resolved_master_id)
    )

    # 汇总 memory.db 已有阶段大总结
    diegetic = build_diegetic_archive_view(sid) or {}
    arcs = list((diegetic.get("records") or {}).get("arcs") or [])
    assets = list(diegetic.get("assets") or [])

    # 汇总本次与前代已参与世界线（优先以 worldlines_timeline.json 的宏观 order 锚定先后顺序）
    sc_map = {s["scenario_id"]: s for s in list_scenarios_catalog()}
    cur_sc = sc_map.get(worldline) or {}
    cur_year = int(cur_sc.get("timeline_year", 2004))
    cur_order = int(cur_sc.get("timeline_order", cur_year))
    prev_worlds = list(st.get("completed_worldlines") or [])
    if worldline not in prev_worlds:
        prev_worlds.append(worldline)
    latest_year = max([cur_year] + [
        int((sc_map.get(w) or {}).get("timeline_year", 2004)) for w in prev_worlds
    ])
    latest_order = max([cur_order] + [
        int((sc_map.get(w) or {}).get("timeline_order", (sc_map.get(w) or {}).get("timeline_year", 2004)))
        for w in prev_worlds
    ])
    latest_era_label = str(cur_sc.get("era_label") or f"AD {latest_year}")

    turns = int(st.get("glo_turn", 0))
    coc_points = min(100, 30 + min(40, turns // 2) + len(arcs) * 8)

    # 提取既有技能作为继承基底
    ps = m_prof.get("personal_skills") or {}
    inherited_talents: list[dict[str, str]] = []
    if isinstance(ps, dict):
        for k, v in ps.items():
            inherited_talents.append({"name": str(k), "detail": str(v)})
    elif isinstance(ps, list):
        for item in ps:
            inherited_talents.append({"name": str(item)[:24], "detail": str(item)})

    valid_endings = ("TRUE_END", "GOOD_END", "NORMAL_END", "SPECIAL_END", "BAD_END", "PRUNED_END", "RETIRED_END")
    norm_ending_type = str(ending_type or "NORMAL_END").strip().upper()
    if norm_ending_type not in valid_endings:
        norm_ending_type = "NORMAL_END"
    is_bad_ending = norm_ending_type in ("BAD_END", "PRUNED_END")

    archive_id = (
        str(archive_id_override).strip()
        if archive_id_override and _VALID_ID_RE.match(str(archive_id_override).strip())
        else f"leg_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    )
    clean_tags = [str(t).strip() for t in (fgo_tags or []) if str(t).strip()]
    if not clean_tags:
        clean_tags = ["人型", "御主", worldline]

    record: dict[str, Any] = {
        "archive_id": archive_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "ending_type": norm_ending_type,
        "ending_badge": str(ending_badge or "").strip()[:32],
        "ending_subtitle": str(ending_subtitle or "").strip()[:48],
        "is_bad_ending": is_bad_ending,
        "ending_title": str(ending_title or f"{worldline} · 终局归档").strip(),
        "master_id": str(resolved_master_id),
        "master_name": resolved_master_name,
        "alignment": str(m_prof.get("alignment") or "中立·中庸"),
        "attribute": str(m_prof.get("attribute") or "人"),
        "difficulty": str(st.get("difficulty") or "STANDARD"),
        "completed_worldlines": prev_worlds,
        "latest_worldline": worldline,
        "latest_timeline_year": latest_year,
        "latest_timeline_order": latest_order,
        "latest_era_label": latest_era_label,
        "total_days": int(st.get("glo_day", 1)),
        "total_turns": turns,
        "divergence_band": str(st.get("divergence_band") or "CONVERGENCE"),
        "final_summary": str(final_summary or "").strip(),
        "arc_summaries": arcs,
        "fgo_tags": clean_tags,
        "fgo_profile": dict(extra_fgo_profile or {}),
        "heroic_spirit_eligible": not is_bad_ending,
        "coc_skill_points": coc_points,
        "inherited_talents": inherited_talents,
        "unlocked_achievements": list(unlocked_achievements or []),
        "custom_epitaph": dict(custom_epitaph) if isinstance(custom_epitaph, dict) else None,
        "campaign_stats": dict(campaign_stats or {}),
        "keepsake_assets": [
            {
                "name": a.get("name"),
                "kind": a.get("type_label") or a.get("kind") or "持有物",
                "description": a.get("desc") or a.get("description") or "",
            }
            for a in assets[:8]
            if isinstance(a, dict) and a.get("name")
        ],
        "master_meta": m_prof.get("master_meta") or {},
        "stats": m_prof.get("stats") or {},
        "seal_style": str(st.get("seal_style") or "fujimaru"),
    }

    LEGACY_ARCHIVES_DIR.mkdir(parents=True, exist_ok=True)
    atomic_write_json(LEGACY_ARCHIVES_DIR / f"{archive_id}.json", record)
    return {"ok": True, "archive_id": archive_id, "archive": record}


def list_legacy_archives() -> list[dict[str, Any]]:
    """列出所有已结案的跨局继承档案（按创建时间倒序）。"""
    if not LEGACY_ARCHIVES_DIR.is_dir():
        return []
    items: list[dict[str, Any]] = []
    for f in LEGACY_ARCHIVES_DIR.glob("*.json"):
        try:
            items.append(json.loads(f.read_text(encoding="utf-8")))
        except Exception:
            continue
    items.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
    return items


def load_legacy_archive(archive_id: str) -> dict[str, Any] | None:
    clean = str(archive_id or "").strip()
    if not _VALID_ID_RE.match(clean):
        return None
    fp = LEGACY_ARCHIVES_DIR / f"{clean}.json"
    if not fp.is_file():
        return None
    return json.loads(fp.read_text(encoding="utf-8"))


def get_eligible_scenarios_for_legacy(
    archive_id: str,
    inherit_mode: str = "master",
) -> dict[str, Any]:
    """
    根据继承模式（master / servant）计算该结案档案允许进入的剧本列表与开局预设：
    - master：严格仅开放时间线在 latest_timeline_year 之后的新世界观 + CoC 7 版风格加点预算；
    - servant：默认死亡后以最终御主形态英灵化，可进入任意支持英灵召唤的世界观，并返回英灵态建卡草案。
    """
    archive = load_legacy_archive(archive_id)
    if archive is None:
        return {"ok": False, "error": f"LEGACY_ARCHIVE_NOT_FOUND:{archive_id}"}

    mode = str(inherit_mode or "master").strip().lower()
    if mode not in ("master", "servant"):
        return {"ok": False, "error": f"INVALID_INHERIT_MODE:{mode}"}

    catalog = list_scenarios_catalog()
    sc_map = {s["scenario_id"]: s for s in catalog}
    latest_year = int(archive.get("latest_timeline_year") or 2004)
    done_worlds = set(archive.get("completed_worldlines") or [])

    # 优先从宏观顺序总表解析已参与世界线的最高 order（向后兼容不含 latest_timeline_order 的旧归档）
    done_orders = [
        int(sc_map[w]["timeline_order"])
        for w in done_worlds
        if w in sc_map and sc_map[w].get("timeline_order") is not None
    ]
    if archive.get("latest_timeline_order") is not None:
        latest_order = max([int(archive["latest_timeline_order"])] + done_orders)
    elif done_orders:
        latest_order = max(done_orders)
    else:
        latest_order = latest_year

    if mode == "master":
        eligible = [
            sc for sc in catalog
            if sc["timeline_order"] > latest_order and sc["scenario_id"] not in done_worlds
        ]
        return {
            "ok": True,
            "archive_id": archive_id,
            "inherit_mode": "master",
            "latest_timeline_year": latest_year,
            "latest_timeline_order": latest_order,
            "latest_era_label": str(archive.get("latest_era_label") or f"AD {latest_year}"),
            "completed_worldlines": sorted(done_worlds),
            "eligible_scenarios": eligible,
            "coc_point_budget": int(archive.get("coc_skill_points") or 40),
            "coc_categories": COC_INHERIT_CATEGORIES,
            "can_unlock_ex_skill": int(archive.get("coc_skill_points") or 0) >= 50,
        }

    # inherit_mode == "servant"
    if not archive.get("heroic_spirit_eligible", True):
        return {"ok": False, "error": "HEROIC_SPIRIT_NOT_ELIGIBLE"}

    eligible = [sc for sc in catalog if sc.get("supports_servants", True)]
    servant_draft = {
        "role": "servant",
        "char_id": _sanitize_custom_id(f"heroic_{archive.get('master_id', 'master')}", prefix="heroic"),
        "true_name": f"{archive.get('master_name', '无名御主')}（英灵态）",
        "class_name": "Caster",
        "alignment": archive.get("alignment", "中立·中庸"),
        "attribute": "人",
        "traits": list(archive.get("fgo_tags") or ["人型"]),
        "historical_origin": (
            f"生前曾历经 {'、'.join(archive.get('completed_worldlines') or [])} 之战，于终局后铭刻于英灵座的最终御主形态。"
            + (f"\n结案纪要：{archive.get('final_summary', '')}" if archive.get("final_summary") else "")
        ),
        "selected_talents": [
            {"name": t.get("name", ""), "rank": "B", "description": t.get("detail", "")}
            for t in (archive.get("inherited_talents") or [])[:3]
            if isinstance(t, dict) and t.get("name")
        ],
    }
    return {
        "ok": True,
        "archive_id": archive_id,
        "inherit_mode": "servant",
        "eligible_scenarios": eligible,
        "servant_draft": servant_draft,
    }


def get_genesis_options_bundle() -> dict[str, Any]:
    """汇总前端创世入口页所需的全部静态/动态配置（难度、开局模式、令咒款式、御主背景/体质、天赋规则、剧本胶卷、历代继承档案）。"""
    mt_data = _load_master_talent_pool()
    return {
        "ok": True,
        "difficulties": DIFFICULTY_CATALOG,
        "start_modes": START_MODE_CATALOG,
        "seal_styles": SEAL_STYLE_CATALOG,
        "master_backgrounds": MASTER_BACKGROUND_CATALOG,
        "master_body_tiers": MASTER_BODY_TIERS,
        "servant_trait_catalog": SERVANT_TRAIT_CATALOG,
        "genesis_rules": {
            "master_talent_draw": MASTER_TALENT_DRAW_COUNT,
            "master_talent_pick": MASTER_TALENT_PICK_COUNT,
            "master_talent_pool_size": len(mt_data.get("items") or []),
            "master_talent_version": mt_data.get("version") or "",
            "max_talent_rerolls": MAX_TALENT_REROLLS_PER_DRAFT,
            "max_body_rerolls": MAX_BODY_REROLLS_PER_DRAFT,
            "servant_talent_draw": SERVANT_TALENT_DRAW_COUNT,
            "servant_max_skills": MAX_SERVANT_TALENTS,
            "mystic_eye_ranks": mt_data.get("mystic_eye_ranks") or [],
            "rank_scale": mt_data.get("rank_scale") or "",
            "draw_rule": mt_data.get("draw_rule") or "",
        },
        "scenarios": list_scenarios_catalog(),
        "legacy_archives": list_legacy_archives(),
    }
