"""
盈月之仪 · 江户（fsr_edo）专属规则插件

核心与冬木大圣杯截然不同：
1. 三模式（STRICT 原著 / LOOSE 半沙盒 / SANDBOX 自由沙盒）与庆安锚点：
   - STRICT：禁创世抽卡占槽（浅草初夜 / 巴比伦贰屋访客）；
   - LOOSE：
     * fsr_semi_s1_pre_ritual（开战前 14 日）：仅锁 Caster（土御门先手），开放其余 6 席；
     * fsr_semi_s2_edo_assembly（开战前 3 日）：锁 Caster / Rider / Assassin / Archer，开放 Saber / Lancer / Berserker；
     * fsr_semi_s3_asakusa_eve（浅草前夜 Day 1）：前六席锁定，仅开 Saber 席（支持回溯占槽）。
   - SANDBOX：全时空与 Extra/FGO/重复职阶开关自由。
2. 盈月英灵座过滤（filter_candidates）：
   - 绝不排斥日本/东亚英灵：无触媒随机池给予东方/日本英灵 1.65x 地域知名度加成；
   - 无冬木 Assassin 哈桑铁律（全刺客开放）；
   - 排除七骑无主从者与中立裁定者 Ruler 吉尔伽美什之 hero_root，避免同场灵基撞车。
3. 多米诺席位结算（settle_genesis_roster）：
   - extra_non_slot_servants 包含 Ruler + 7 无主从者，绝不占用常规七席；
   - 登记 war_roster["rogue_servants"] 与 slot_locks["rogue_servants"]；
   - 宫本伊织的 Saber 席位设为 reserved_slot=True，玩家抢占 Saber 或顶替时触发失位保命钩子与动态目标。
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

if "scenario_sdk" not in sys.modules:
    _srv = Path(__file__).resolve().parents[4] / "engine" / "server"
    if _srv.is_dir() and str(_srv) not in sys.path:
        sys.path.insert(0, str(_srv))

import scenario_sdk as sdk


ROGUE_SERVANT_IDS: tuple[str, ...] = (
    "kiso_yoshinaka",
    "arjuna",
    "cu_chulainn",
    "tamamo_aria",
    "circe",
    "li_shuwen",
    "samson",
)
NON_SLOT_SERVANT_IDS: set[str] = {"gilgamesh", *ROGUE_SERVANT_IDS}
NON_SLOT_HERO_ROOTS: frozenset[str] = frozenset({
    "gilgamesh",
    "kiso_yoshinaka",
    "arjuna",
    "cu_chulainn",
    "tamamo_aria",
    "circe",
    "li_shuwen",
    "samson",
})


CANON_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "fsr_canon_asakusa_night",
        "short": "浅草初夜",
        "sub": "Day 1 深夜",
        "label": "庆安初夜 · 浅草灯影与令咒浮现（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "asakusa",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["caster", "rider", "assassin", "archer", "lancer", "berserker", "saber"],
        "note": "盈月之仪七骑正规从者与七骑无主从者已按原作归位；创世不执行抽卡，你以局外变数步入浅草夜街。",
    },
    {
        "id": "fsr_canon_babyloniya_day3",
        "short": "巴比伦贰屋",
        "sub": "Day 3 黄昏",
        "label": "商街群雄 · 巴比伦贰屋的裁定者（第 3 日黄昏）",
        "glo_day": 3,
        "day": 3,
        "time_slot": "黄昏",
        "glo_hour": 17,
        "hour": 17,
        "default_location": "babyloniya",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["caster", "rider", "assassin", "archer", "lancer", "berserker", "saber"],
        "note": "日本桥商街风起云涌，各阵营正四处探查虚实；从巴比伦贰屋的奇货柜台前切入庆安暗战。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "fsr_semi_s1_pre_ritual",
        "short": "开仪前两周",
        "sub": "仅锁 Caster",
        "label": "盈月筹备期 · 土御门大阵初成（开战前 14 日）",
        "glo_day": -14,
        "day": -14,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "locked_classes": ["Caster"],
        "open_classes": ["Saber", "Archer", "Lancer", "Rider", "Assassin", "Berserker"],
        "allow_summon": True,
        "pre_summoned_slots": ["caster"],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "主办者土御门泰广已先手锁下 Caster 主持大阵；其余六席全开，且盈月灵脉对东亚英灵给予加成、不设哈桑铁律。",
    },
    {
        "id": "fsr_semi_s2_edo_assembly",
        "short": "群雄入江户",
        "sub": "开剑/枪/狂",
        "label": "暗流初动 · 诸派进驻江户（开战前 3 日）",
        "glo_day": -3,
        "day": -3,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "locked_classes": ["Caster", "Rider", "Assassin", "Archer"],
        "open_classes": ["Saber", "Lancer", "Berserker"],
        "allow_summon": True,
        "pre_summoned_slots": ["caster", "rider", "assassin", "archer"],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "土御门、正雪、多罗蒂娅、郑成功已完成召唤；开放 Saber / Lancer / Berserker 三席，可携圣遗物截胡或独立召唤。",
    },
    {
        "id": "fsr_semi_s3_asakusa_eve",
        "short": "浅草前夜",
        "sub": "仅开 Saber",
        "label": "盈月将盈 · 浅草第七骑现界前夜（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 21,
        "hour": 21,
        "locked_classes": ["Caster", "Rider", "Assassin", "Archer", "Lancer", "Berserker"],
        "open_classes": ["Saber"],
        "allow_summon": True,
        "allow_retroactive_replace": True,
        "allow_retro_replace": True,
        "pre_summoned_slots": ["caster", "rider", "assassin", "archer", "lancer", "berserker"],
        "displaced_policy": "displace_only",
        "note": "前六骑已在江户各町归位，仅剩最后一席 Saber；亦可开启「回溯占槽」顶替已归位席位改写庆安局势。",
    },
]

_ANCHOR_BY_ID: dict[str, dict[str, Any]] = {
    ep["id"]: ep for ep in (*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS)
}


def _resolve_loose_anchor(anchor_id: str, glo_day: int) -> dict[str, Any]:
    if anchor_id in _ANCHOR_BY_ID and anchor_id.startswith("fsr_semi_"):
        return _ANCHOR_BY_ID[anchor_id]
    if glo_day <= -7:
        return SEMI_SANDBOX_ENTRY_POINTS[0]
    if glo_day <= -1:
        return SEMI_SANDBOX_ENTRY_POINTS[1]
    return SEMI_SANDBOX_ENTRY_POINTS[2]


def _resolve_canon_anchor(anchor_id: str, glo_day: int) -> dict[str, Any]:
    if anchor_id in _ANCHOR_BY_ID and anchor_id.startswith("fsr_canon_"):
        return _ANCHOR_BY_ID[anchor_id]
    return CANON_ENTRY_POINTS[1] if glo_day >= 3 else CANON_ENTRY_POINTS[0]


# ==================== 钩子 1：盈月之仪三模式召唤规则 ====================

def get_summon_rules(ctx: dict[str, Any]) -> dict[str, Any]:
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    anchor_id = str(ctx.get("time_anchor_id") or "").strip()
    glo_day = int(ctx.get("glo_day", 1))
    sw = dict(ctx.get("sandbox_switches") or {})

    if mode == "STRICT":
        ep = _resolve_canon_anchor(anchor_id, glo_day)
        return {
            "worldline_mode": "STRICT",
            "time_anchor_id": ep["id"],
            "allow_genesis_summon": False,
            "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
            "open_classes": [],
            "pre_summoned_slots": list(ep["pre_summoned_slots"]),
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "entry_points": CANON_ENTRY_POINTS,
            "notes": [
                "原著模式（STRICT）：盈月七骑与七无主从者均已按庆安设定归位，创世禁抽卡，可凭缘分或夺契与局内从者交互。"
            ],
        }

    if mode == "LOOSE":
        ep = _resolve_loose_anchor(anchor_id, glo_day)
        return {
            "worldline_mode": "LOOSE",
            "time_anchor_id": ep["id"],
            "allow_genesis_summon": True,
            "locked_classes": list(ep["locked_classes"]),
            "open_classes": list(ep["open_classes"]),
            "pre_summoned_slots": list(ep["pre_summoned_slots"]),
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "allow_retroactive_replace": bool(ep.get("allow_retroactive_replace", False)),
            "displaced_policy": str(ep.get("displaced_policy") or "allow_reassign_or_displace"),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "notes": [
                f"盈月半沙盒〔{ep['label']}〕：日本/东亚英灵享有地域加成，无 Assassin 哈桑铁律；已锁定 {ep['locked_classes']}，开放 {ep['open_classes']}。"
            ],
        }

    allow_extra = bool(sw.get("allow_extra_classes", False))
    allow_fgo = bool(sw.get("allow_fgo_pool", False))
    allow_dup = bool(sw.get("allow_duplicate_class", False))
    open_cls = list(sdk.CANONICAL_SEVEN_CLASSES) + (list(sdk.EXTRA_CLASSES) if allow_extra else [])
    return {
        "worldline_mode": "SANDBOX",
        "time_anchor_id": anchor_id or "custom_sandbox",
        "allow_genesis_summon": True,
        "locked_classes": [],
        "open_classes": open_cls,
        "pre_summoned_slots": [],
        "allow_extra_classes": allow_extra,
        "allow_fgo_pool": allow_fgo,
        "allow_duplicate_class": allow_dup,
        "displaced_policy": "allow_reassign_or_displace",
        "entry_points": [*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS],
        "notes": [
            "自由沙盒模式（SANDBOX）：全江户时空与职阶开放，日本/东亚英灵享地域加成且无哈桑铁律。"
        ],
    }


# ==================== 钩子 2：盈月之仪英灵座候选池法则 ====================

_EAST_ASIAN_MARKERS: tuple[str, ...] = (
    "日本", "和风", "江户", "战国", "平安", "幕末", "新选组", "源氏", "武士", "阴阳",
    "中华", "中国", "三国", "唐", "汉", "秦", "宋", "清", "军师", "朝鲜",
)


def _is_east_asian_cand(cand: dict[str, Any]) -> bool:
    blob = f"{cand.get('id','')} {cand.get('true_name','')} {' '.join(str(t) for t in (cand.get('traits') or []))}"
    if any(m in blob for m in _EAST_ASIAN_MARKERS):
        return True
    return sdk.is_eastern_servant(cand)


def filter_candidates(candidates: list[dict[str, Any]], ctx: dict[str, Any]) -> list[dict[str, Any]]:
    """
    庆安盈月之仪专属过滤（与冬木完全相反）：
    1. 绝不排斥日本/东亚英灵，无触媒随机池给予 1.65x 地域知名度加成；
    2. 无冬木 Assassin 哈桑铁律（全刺客开放）；
    3. 排除非占常规七席的 Ruler 吉尔伽美什与 7 骑无主从者（防同场灵基撞车，allow_duplicate_class 除外）。
    """
    if not candidates:
        return candidates

    pool: list[dict[str, Any]] = []
    for c in candidates:
        cid = str(c.get("id") or "").strip()
        hroot = str(c.get("hero_root") or cid).strip()
        # 不允许常规随机召唤重复抽出已现界的 7 无主从者与中立裁定者
        if cid in NON_SLOT_SERVANT_IDS or hroot in NON_SLOT_HERO_ROOTS:
            continue
        item = dict(c)
        if _is_east_asian_cand(item):
            item["_rule_weight_mult"] = float(item.get("_rule_weight_mult", 1.0)) * 1.65
        pool.append(item)

    return pool or [dict(c) for c in candidates]


# ==================== 御主召唤相性表（供从者模式与英灵化受召匹配） ====================

def get_master_summon_profiles(ctx: dict[str, Any]) -> list[dict[str, Any]]:
    return [
        {
            "master_id": "miyamoto_iori",
            "display_name": "宫本伊织",
            "canon_class": "Saber",
            "canon_servant_id": "yamato_takeru",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "asakusa",
            "alignment": "中立·善",
            "affinity_tags": ["日本·武士", "剑豪", "剑", "探索·求知", "正义·守护", "龙", "神性", "中立·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "无实体圣遗物，于浅草夜战凭剑意与心象共鸣召出从者。",
        },
        {
            "master_id": "zheng_chenggong",
            "display_name": "郑成功",
            "canon_class": "Archer",
            "canon_servant_id": "zhou_yu",
            "has_relic": True,
            "relic_name": "江东铁羽扇残羽",
            "summon_location": "shinagawa_port",
            "alignment": "秩序·善",
            "affinity_tags": ["中华·军师", "将军", "霸道·野望", "正义·守护", "王", "骑士", "秩序·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "依托品川港商船势力，持有江东军师遗物。",
        },
        {
            "master_id": "chiemon",
            "display_name": "地右卫门",
            "canon_class": "Lancer",
            "canon_servant_id": "jeanne_darc",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "zojo_ji",
            "alignment": "混沌·恶",
            "affinity_tags": ["复仇·怨念", "法兰西·圣女", "狂气·毁灭", "恶魔", "反英雄", "魔性", "疯狂·杀戮", "混沌·恶"],
            "no_relic_weight": 1.0,
            "eligible_note": "无圣遗物，凭岛原余烬与刻骨怨念扭曲回应。",
        },
        {
            "master_id": "yui_shousetsu",
            "display_name": "由井正雪",
            "canon_class": "Rider",
            "canon_servant_id": "ushi_gozen",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "kanda",
            "alignment": "秩序·善",
            "affinity_tags": ["日本·武士", "阴阳道·神道", "魔性", "猛兽", "霸道·野望", "正义·守护", "雷", "秩序·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "神田道场军学者，以荡平乱世之志感召英灵。",
        },
        {
            "master_id": "tsuchimikado_yasuhiro",
            "display_name": "土御门泰广",
            "canon_class": "Caster",
            "canon_servant_id": "hieda_no_are",
            "has_relic": True,
            "relic_name": "古事记秘卷",
            "summon_location": "kanei_ji",
            "alignment": "中立·恶",
            "affinity_tags": ["阴阳道·神道", "日本·武士", "魔术师", "霸道·野望", "探索·求知", "神性", "中立·恶"],
            "no_relic_weight": 1.0,
            "eligible_note": "盈月之仪主办者，执掌宽永寺大阵与古事记秘卷。",
        },
        {
            "master_id": "dorothea_coyett",
            "display_name": "多罗蒂娅·科耶特",
            "canon_class": "Assassin",
            "canon_servant_id": "koga_saburo",
            "has_relic": True,
            "relic_name": "甲贺地穴蛇鳞",
            "summon_location": "yokosuka",
            "alignment": "秩序·中庸",
            "affinity_tags": ["欧洲魔术·时钟塔", "蛇", "暗杀·隐秘", "魔术师", "探索·求知", "龙", "秩序·中庸"],
            "no_relic_weight": 1.0,
            "eligible_note": "渡来横须贺的时钟塔魔术师，持有甲贺地穴蛇鳞。",
        },
        {
            "master_id": "takao_dayu",
            "display_name": "高尾太夫",
            "canon_class": "Berserker",
            "canon_servant_id": "miyamoto_musashi",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "yoshiwara_miuraya",
            "alignment": "中立·善",
            "affinity_tags": ["日本·武士", "剑豪", "所爱之人", "慈悲·救赎", "骑士", "中立·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "吉原三浦屋太夫，无圣遗物而凭心意与吉原缘分召出从者。",
        },
    ]


# ==================== 钩子 3：盈月多米诺结算 + 无主从者登记 ====================

def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    allow_dup = bool(ctx.sandbox_switches.get("allow_duplicate_class", False))
    ep = _resolve_loose_anchor(ctx.time_anchor_id, ctx.glo_day) if ctx.worldline_mode == "LOOSE" else None
    pre_slots = set(ep.get("pre_summoned_slots") or []) if ep else (
        {"caster", "rider", "assassin", "archer", "lancer", "berserker", "saber"}
        if ctx.worldline_mode == "STRICT" or ctx.glo_day >= 1
        else set()
    )
    allow_reassign = (
        ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and (ep is None or ep.get("displaced_policy") != "displace_only")
        and bool(ctx.payload.get("reassign_displaced_masters", True))
    )

    canon_specs: list[dict[str, Any]] = [
        {
            "master_id": "tsuchimikado_yasuhiro",
            "canon_class": "Caster",
            "canon_servant_id": "hieda_no_are",
            "pre_summoned": "caster" in pre_slots,
            "scheduled_day": -15,
            "scheduled_hour": 22,
            "summon_location": "kanei_ji",
            "relic_name": "古事记秘卷",
            "relic_keywords": ["古事记", "稗田", "言灵", "阴阳"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "master_alignment": "中立·恶",
            "master_traits": ["阴阳", "日本", "军师", "魔术"],
            "intact_note": "主办者土御门泰广率先召出 Caster 稗田阿礼坐镇宽永寺大阵。",
            "displaced_reason": "Caster 席位已被占据，土御门泰广改以宗家符阵与阴阳大阵强行维持主办者权威。",
            "displaced_hooks": ["提前埋下的阴阳替身式神瞬间碎裂承担致命伤势"],
            "displaced_tier": "core",
            "displaced_weight": 0.85,
            "displaced_flags": ["caster_preempted", "yasuhiro_exposed"],
        },
        {
            "master_id": "yui_shousetsu",
            "canon_class": "Rider",
            "canon_servant_id": "ushi_gozen",
            "pre_summoned": "rider" in pre_slots,
            "scheduled_day": -7,
            "scheduled_hour": 22,
            "summon_location": "kanda",
            "relic_name": "牛王神牌残片",
            "relic_keywords": ["丑御前", "源赖光", "牛头天王", "雷"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "master_alignment": "秩序·善",
            "master_traits": ["日本", "武士", "军学者"],
            "intact_note": "由井正雪召出危险的 Rider 丑御前，勉强以理智与令咒约束其雷鬼冲动。",
            "displaced_reason": "Rider 席位被占，由井正雪仍凭神田道场志士与兵法筹略追寻荡平乱世之机。",
            "displaced_hooks": ["随身符阵与护体气机在最后一瞬偏折了杀招"],
            "displaced_tier": "major",
            "displaced_weight": 0.65,
            "displaced_flags": ["rider_preempted", "shousetsu_displaced"],
        },
        {
            "master_id": "dorothea_coyett",
            "canon_class": "Assassin",
            "canon_servant_id": "koga_saburo",
            "pre_summoned": "assassin" in pre_slots,
            "scheduled_day": -5,
            "scheduled_hour": 22,
            "summon_location": "yokosuka",
            "relic_name": "甲贺地穴蛇鳞",
            "relic_keywords": ["甲贺", "三郎", "忍术", "蛇"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "master_alignment": "秩序·中庸",
            "master_traits": ["欧洲", "魔术", "时钟塔"],
            "intact_note": "多罗蒂娅召出甲贺三郎守卫横须贺西洋魔术工房。",
            "displaced_reason": "Assassin 席位被占，多罗蒂娅仍凭横须贺炼金工房与舰炮结界屹立港湾。",
            "displaced_hooks": ["随身防御礼装瞬间张开水纹结界挡下致命一击"],
            "displaced_tier": "major",
            "displaced_weight": 0.65,
            "displaced_flags": ["assassin_preempted", "dorothea_displaced"],
        },
        {
            "master_id": "zheng_chenggong",
            "canon_class": "Archer",
            "canon_servant_id": "zhou_yu",
            "pre_summoned": "archer" in pre_slots,
            "scheduled_day": -4,
            "scheduled_hour": 22,
            "summon_location": "shinagawa_port",
            "relic_name": "江东铁羽扇残羽",
            "relic_keywords": ["周瑜", "赤壁", "孙吴", "羽扇", "江东"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "master_alignment": "秩序·善",
            "master_traits": ["中华", "军师", "将军"],
            "intact_note": "郑成功召出孙吴军师周瑜，依托品川港商船统筹大局。",
            "displaced_reason": "Archer 席位被占，郑成功仍凭借品川商船与忠勇部曲周旋江户。",
            "displaced_hooks": ["亲卫火铳齐射逼退袭击者掩护其撤回港湾"],
            "displaced_tier": "major",
            "displaced_weight": 0.65,
            "displaced_flags": ["archer_preempted", "zheng_displaced"],
        },
        {
            "master_id": "chiemon",
            "canon_class": "Lancer",
            "canon_servant_id": "jeanne_darc",
            "pre_summoned": "lancer" in pre_slots,
            "scheduled_day": -2,
            "scheduled_hour": 22,
            "summon_location": "zojo_ji",
            "relic_name": "岛原焦十字架",
            "relic_keywords": ["贞德", "圣女", "奥尔良", "旗帜", "黑焰", "岛原"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": False,
            "fallback_on_relic_miss": "displace",
            "master_alignment": "混沌·恶",
            "master_traits": ["复仇", "怨念"],
            "intact_note": "地右卫门以绝望怨念召出染黑的 Lancer 贞德。",
            "displaced_reason": "Lancer 席位被占，失去呼应的地右卫门仍怀刻骨恨意潜伏增上寺谋划报复。",
            "displaced_hooks": ["怀藏的余烬暗火爆发逼退近身追兵"],
            "displaced_tier": "major",
            "displaced_weight": 0.65,
            "displaced_flags": ["lancer_preempted", "chiemon_displaced"],
        },
        {
            "master_id": "takao_dayu",
            "canon_class": "Berserker",
            "canon_servant_id": "miyamoto_musashi",
            "pre_summoned": "berserker" in pre_slots,
            "scheduled_day": -1,
            "scheduled_hour": 22,
            "summon_location": "yoshiwara_miuraya",
            "relic_name": "漂流木刀断柄",
            "relic_keywords": ["武藏", "二天一流", "五轮", "剑豪"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": False,
            "fallback_on_relic_miss": "displace",
            "master_alignment": "中立·善",
            "master_traits": ["日本", "游廓", "吉原"],
            "intact_note": "高尾太夫契约了异界漂流女剑豪宫本武藏。",
            "displaced_reason": "Berserker 席位被占，高尾太夫依然凭吉原人脉与无主参孙守护三浦屋。",
            "displaced_hooks": ["三浦屋暗门与随侍护卫及时拦截使她重伤脱身"],
            "displaced_tier": "major",
            "displaced_weight": 0.55,
            "displaced_flags": ["berserker_preempted", "takao_displaced"],
        },
        {
            "master_id": "miyamoto_iori",
            "canon_class": "Saber",
            "canon_servant_id": "yamato_takeru",
            "pre_summoned": "saber" in pre_slots,
            "scheduled_day": 1,
            "scheduled_hour": 22,
            "summon_location": "asakusa",
            "reserved_slot": True,
            "relic_name": "浅草剑意共鸣",
            "relic_keywords": ["日本武尊", "天丛云", "草薙", "八岐"],
            "allow_reassign": False,
            "intact_note": "宫本伊织在浅草夜战中召出 Saber 日本武尊。",
            "displaced_reason": "Saber 席位已被占据，宫本伊织未能召唤日本武尊，仍作为二天一流剑客守护浅草与义妹香耶。",
            "displaced_hooks": ["二天一流本能危机直觉强行偏转重心仅留深创"],
            "displaced_tier": "core",
            "displaced_weight": 0.70,
            "displaced_flags": ["saber_preempted", "iori_displaced"],
        },
    ]

    bound_mid = str((ctx.player_servant_binding or {}).get("matched_master_id") or "").strip()
    eff_non_slot = set(NON_SLOT_SERVANT_IDS)
    if (
        ctx.start_mode in ("servant", "inherit_servant")
        and bound_mid
        and ctx.player_servant_id in eff_non_slot
    ):
        eff_non_slot.discard(ctx.player_servant_id)

    should_defer = (
        ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and any(not s.get("pre_summoned") for s in canon_specs)
    )
    sdk.run_domino_roster_settlement(
        ctx,
        canon_specs,
        allow_reassign=allow_reassign,
        allow_dup=allow_dup,
        extra_non_slot_servants=eff_non_slot,
        defer_future_summons=should_defer,
        seed=ctx.payload.get("roster_seed"),
    )

    # 登记七骑无主从者与中立裁定者 Ruler（不占常规七席）
    alive_s = set(ctx.state.get("alive_servants") or [])
    rogue_reg: dict[str, dict[str, Any]] = {}
    for rid in ROGUE_SERVANT_IDS:
        if rid in alive_s:
            prof = sdk.read_session_char_profile(ctx.session_id, rid) or {}
            rogue_reg[rid] = {
                "servant_id": rid,
                "class_name": str(prof.get("class_name") or ""),
                "status": "ROGUE_FREE",
                "revealed_to_player": False,
            }
    ctx.war_roster["rogue_servants"] = rogue_reg
    ctx.slot_locks["rogue_servants"] = list(rogue_reg.keys())
    if "gilgamesh" in alive_s:
        ctx.war_roster["ruler"] = {
            "servant_id": "gilgamesh",
            "location_id": "babyloniya",
            "status": "NEUTRAL_ARBITER",
            "revealed_to_player": False,
        }

    # 为幕后关键人物设置初始动态目标
    ctx.set_actor_goal(
        "tsuchimikado_yasuhiro",
        long_term_goal="暗中操控盈月之仪收束全城灵脉，夺取绝世秘法巩固土御门宗家霸业",
        dynamic_goal="以主办者姿态坐镇宽永寺监测各派争斗，暗中推进地脉收束阵法",
        goal_stage="observing",
        wake_flags=["yasuhiro_exposed", "waxing_moon_corrupted", "caster_preempted"],
        wake_weight=0.85,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "ogasawara_kaya",
        long_term_goal="盼着义兄平安无事，守住浅草安稳温暖的日常",
        dynamic_goal="照料浅草长屋日常起居，对体内沉睡的未知力量浑然不觉",
        goal_stage="observing",
        wake_flags=["kaya_endangered", "waxing_moon_corrupted"],
        wake_weight=0.35,
    )

    # 锁定七骑无主从者与裁定者为驻守型中立守护者（非夺取灵脉或主动挑衅绝不开战）
    is_sv_start = ctx.start_mode in ("servant", "inherit_servant")
    p_sv = str(ctx.player_servant_id or "")
    neutral_defaults = {
        "gilgamesh": (0.25, "坐镇巴比伦贰屋接待访客并冷眼旁观诸派争斗，非破规矩或挑衅绝不轻启战端"),
        "cu_chulainn": (0.20, "镇守鸟越神社灵脉静观局势，非夺取灵脉或主动挑衅绝不轻启战端"),
        "arjuna": (0.20, "驻守神田外围灵脉保持中立戒备，非夺取灵脉、虐杀平民或主动挑衅绝不开战"),
        "tamamo_aria": (0.15, "驻守吉原三浦屋一带静观过往行人，非夺取灵脉或主动挑衅绝不动手"),
        "circe": (0.15, "守在川崎大师灵脉据点钻研药草与术式，非侵扰据点或挑衅绝不开战"),
        "li_shuwen": (0.20, "驻足日本桥与神田一带静观各派武风，非夺取灵脉或主动切磋挑衅绝不出手"),
        "kiso_yoshinaka": (0.20, "驻守上野台地灵脉防备妖异，非夺取灵脉、伤害平民或主动挑衅绝不开战"),
        "samson": (0.15, "静默镇守吉原三浦屋守卫结界，非侵入据点或主动挑衅绝不发动攻击"),
    }
    for ncid, (n_weight, n_goal) in neutral_defaults.items():
        if ncid not in alive_s or (is_sv_start and ncid == p_sv):
            continue
        ctx.activity_weights[ncid] = n_weight
        ctx.set_actor_goal(ncid, dynamic_goal=n_goal, goal_stage="observing")


# ==================== 钩子 4：局内动态退场旗标 ====================

def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        death_flags = {
            "tsuchimikado_yasuhiro": ("yasuhiro_dead", "主办者土御门泰广已退场，宽永寺地下秘阵失去主控。"),
            "yui_shousetsu": ("yui_shousetsu_dead", "由井正雪倒下，失去制约的丑御前雷鬼气息剧烈动荡。"),
            "ushi_gozen": ("ushi_gozen_eliminated", "丑御前已消散，江户上空的雷暴灾厄危机解除。"),
            "chiemon": ("chiemon_dead", "地右卫门退场，增上寺的怨火渐熄。"),
            "dorothea_coyett": ("dorothea_dead", "多罗蒂娅退场，横须贺西洋工房结界开始松动。"),
            "zheng_chenggong": ("zheng_dead", "郑成功退场，品川商船旧部转入防卫观望。"),
            "takao_dayu": ("takao_dead", "高尾太夫退场，三浦屋与参孙陷入动摇。"),
            "ogasawara_kaya": ("kaya_endangered", "浅草的异变骤然激化，盈月灵脉剧烈震颤。"),
        }
        if dead_id in death_flags:
            fl, note = death_flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
