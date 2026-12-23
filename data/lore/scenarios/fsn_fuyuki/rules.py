"""
第五次圣杯战争 · 冬木（fsn_fuyuki）专属规则插件

通过 engine/server/scenario_sdk.py 动态挂载，无需修改引擎核心主干即可实现冬木五战独有的圣杯机制：
1. 三模式（STRICT 原著 / LOOSE 半沙盒 / SANDBOX 自由沙盒）与战前时间锚点职阶锁：
   - S1 战前一个月（Day <= -18）：锁定 Berserker（伊莉雅已召）与 Saber（士郎体内阿瓦隆锁定），开放其余 5 职阶；
   - S2 巴泽特抵冬木前（-18 < Day <= -10）：锁定 Berserker、Caster（阿特拉姆已召美狄亚）与 Saber，开放 Lancer / Rider / Archer / Assassin；
   - S3 魔女叛逃雨夜（-10 < Day <= -3）：锁定 Berserker、Lancer、Caster、Saber，开放 Rider / Archer / Assassin，且濒死美狄亚处于无主可契约窗口；
   - S4 命运之夜前夕（Day >= -2）：前六骑已现界，开放第七席 Saber（或支持显式 replaced_slots 追溯顶替）。
2. 冬木真 Assassin 触媒铁律：
   - 伪 Assassin 佐佐木小次郎属柳洞寺山门架设的违规亡灵，绝不进入常规圣杯随机抽选池；
   - 非 FGO 自由池下，冬木大圣杯召唤 Assassin 时，「Assassin」职阶名本身即指向山中老人（哈桑·萨巴赫系）。
3. 名额抢占与蝴蝶效应一次性固化（war_roster + plot_anchors_override）：
   - 抢占 Saber -> 卫宫士郎转入 DISPLACED（0 令咒，剥离从者跨距救场钩子，仅留阿瓦隆残响自愈）；
   - 抢占 Lancer（S1/S2，1月23日前）-> 言峰绮礼失去偷袭夺令咒契机，巴泽特（bazett）以协会封印指定执行者身份存活参战；
   - 抢占 Caster -> 阿特拉姆出局、美狄亚与伪 Assassin 小次郎均未现界，葛木宗一郎维持普通教师（activity_weight=0.0），真 Assassin 席位直接开放；
   - 抢占 Rider -> 间桐樱转入 DISPLACED，间桐慎二无伪臣之书与鲜血神殿；
   - 抢占 Archer -> 早期锚点（S1/S2）且仍有空席时，远坂凛暗箱改召剩余空席从者（REASSIGNED，真名迷雾）；晚期锚点转入 DISPLACED（仅留宝石魔术自卫）。
4. 局内动态事件钩子（on_turn_event）：
   - 伪 Assassin 佐佐木小次郎（sasaki_kojirou）阵亡退场且真 Assassin 尚未现界时，自动解锁圣杯真 Assassin 空席并写入世界旗标。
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


# ==================== 冬木五战时间锚点定义 ====================

CANON_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "canon_warehouse_summon",
        "short": "仓库召唤夜",
        "sub": "02.03 凌晨",
        "label": "命运之夜 · 卫宫邸仓库召唤夜（2月3日凌晨）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 1,
        "hour": 1,
        "default_location": "emiya_residence",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["berserker", "caster", "lancer", "assassin", "rider", "archer", "saber"],
        "special_contract_targets": [],
        "note": "原作七骑已全部现界归位；创世阶段不执行圣杯召唤，你作为局外变量切入冬木夜战。",
    },
    {
        "id": "canon_rainy_caster",
        "short": "雨夜濒死魔女",
        "sub": "01.24 深夜",
        "label": "雨夜圆藏山 · 濒死的背叛魔女（1月24日深夜）",
        "glo_day": -9,
        "day": -9,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "default_location": "ryuudou_temple",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["berserker", "lancer", "caster"],
        "special_contract_targets": ["medea"],
        "note": "美狄亚刚弑杀原御主脱逃、魔力枯竭倒在雨夜中；不可召唤新从者，但首幕可尝试抢先与其缔结紧急契约。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "semi_s1_month_prior",
        "short": "战前一个月",
        "sub": "禁剑/狂",
        "label": "战前一个月 · 筹备期（晚于伊莉雅召狂阶）",
        "glo_day": -28,
        "day": -28,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "locked_classes": ["Berserker", "Saber"],
        "open_classes": ["Archer", "Lancer", "Rider", "Caster", "Assassin"],
        "allow_summon": True,
        "pre_summoned_slots": ["berserker"],
        "special_contract_targets": [],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "赫拉克勒斯已在爱因兹贝伦城现界，Saber 席位受阿瓦隆宿命锁定；其余五骑空席均可抢先召唤。",
    },
    {
        "id": "semi_s2_pre_bazett",
        "short": "巴泽特抵冬木前",
        "sub": "01.21 黄昏",
        "label": "风暴前夕 · 巴泽特抵冬木前（1月21日）",
        "glo_day": -12,
        "day": -12,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "locked_classes": ["Berserker", "Caster", "Saber"],
        "open_classes": ["Lancer", "Rider", "Archer", "Assassin"],
        "allow_summon": True,
        "pre_summoned_slots": ["berserker", "caster"],
        "special_contract_targets": [],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "Berserker 与阿特拉姆麾下 Caster 已在场；可抢先截走 Lancer 改变巴泽特死局，或召出弓/骑/杀阶。",
    },
    {
        "id": "semi_s3_caster_betrayal",
        "short": "魔女弑主夜",
        "sub": "01.24 深夜",
        "label": "魔女弑主夜 · 阿特拉姆工房毁灭（1月24日）",
        "glo_day": -9,
        "day": -9,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "locked_classes": ["Berserker", "Lancer", "Caster", "Saber"],
        "open_classes": ["Rider", "Archer", "Assassin"],
        "allow_summon": True,
        "pre_summoned_slots": ["berserker", "lancer", "caster"],
        "special_contract_targets": ["medea"],
        "displaced_policy": "displace_only",
        "note": "狂、枪（已被绮礼夺令咒）、术三骑已出；可召唤 Rider / Archer / Assassin，或暂不召唤去雨夜截胡 Caster。",
    },
    {
        "id": "semi_s4_saber_night",
        "short": "第七骑召唤夜",
        "sub": "02.02 深夜",
        "label": "第七骑现界前夜 · 召唤之夜（2月2日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 0,
        "hour": 0,
        "locked_classes": ["Berserker", "Caster", "Lancer", "Assassin", "Rider", "Archer"],
        "open_classes": ["Saber"],
        "allow_summon": True,
        "pre_summoned_slots": ["berserker", "caster", "lancer", "assassin", "rider", "archer"],
        "special_contract_targets": [],
        "allow_retroactive_replace": True,
        "allow_retro_replace": True,
        "displaced_policy": "displace_only",
        "note": "其余六骑已归位，仅剩最后一席 Saber 决出；亦可开启「回溯占槽」顶替已有席位并改写对应原御主命运。",
    },
]

_ANCHOR_BY_ID: dict[str, dict[str, Any]] = {
    ep["id"]: ep for ep in (*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS)
}


def _resolve_loose_anchor(time_anchor_id: str, glo_day: int) -> dict[str, Any]:
    if time_anchor_id in _ANCHOR_BY_ID:
        return _ANCHOR_BY_ID[time_anchor_id]
    if glo_day <= -18:
        return _ANCHOR_BY_ID["semi_s1_month_prior"]
    if glo_day <= -10:
        return _ANCHOR_BY_ID["semi_s2_pre_bazett"]
    if glo_day <= -3:
        return _ANCHOR_BY_ID["semi_s3_caster_betrayal"]
    return _ANCHOR_BY_ID["semi_s4_saber_night"]


# ==================== 钩子 1：召唤与槽位策略查询 ====================

def get_summon_rules(ctx: dict[str, Any]) -> dict[str, Any]:
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    anchor_id = str(ctx.get("time_anchor_id") or "").strip()
    glo_day = int(ctx.get("glo_day", 1))
    sw = dict(ctx.get("sandbox_switches") or {})

    if mode == "STRICT":
        ep = _ANCHOR_BY_ID.get(anchor_id)
        if ep is None:
            ep = _ANCHOR_BY_ID["canon_rainy_caster"] if glo_day <= -5 else _ANCHOR_BY_ID["canon_warehouse_summon"]
        return {
            "worldline_mode": "STRICT",
            "time_anchor_id": ep["id"],
            "allow_genesis_summon": False,
            "locked_classes": list(ep["locked_classes"]),
            "open_classes": list(ep["open_classes"]),
            "pre_summoned_slots": list(ep["pre_summoned_slots"]),
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "special_contract_targets": list(ep["special_contract_targets"]),
            "displaced_policy": "none",
            "entry_points": CANON_ENTRY_POINTS,
            "hidden_director_hooks": [
                "kill_false_assassin_unlocks_true_assassin_slot",
                "contract_masterless_servant_on_break",
                "non_grail_self_mana_tether",
            ],
            "notes": [
                "原著模式（STRICT）：创世阶段禁止直接抽卡占槽；玩家须在固定时间切入点以无从者之身入局，通过雨夜契约无主魔女、讨伐伪 Assassin 解放真暗杀者空席或断契夺权获取从者。"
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
            "special_contract_targets": list(ep.get("special_contract_targets") or []),
            "allow_retroactive_replace": bool(ep.get("allow_retroactive_replace", False)),
            "displaced_policy": str(ep.get("displaced_policy") or "displace_only"),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "notes": [
                f"半沙盒锚点〔{ep['label']}〕：已锁定职阶 {ep['locked_classes']}，可合法抢占召唤职阶 {ep['open_classes']}。"
            ],
        }

    # SANDBOX（自由沙盒）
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
        "special_contract_targets": ["medea"] if glo_day == -9 else [],
        "displaced_policy": "allow_reassign_or_displace",
        "entry_points": [*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS],
        "notes": [
            "自由沙盒模式（SANDBOX）：自定义时空切入，创世锁单时一次性固化全战场主从编制真值（war_roster）。"
        ],
    }


# ==================== 钩子 2：冬木大圣杯英灵座候选池法则 ====================

def filter_candidates(candidates: list[dict[str, Any]], ctx: dict[str, Any]) -> list[dict[str, Any]]:
    """
    复用冬木大圣杯通用过滤法则（scenario_sdk.filter_fuyuki_candidates）：
    1. 常规随机池剔除柳洞寺违规亡灵佐佐木小次郎；
    2. 不硬禁日本/东亚英灵（有圣遗物 100% 放行，无触媒非 FGO 随机池中仅作 0.35x 软降权）；
    3. Assassin 哈桑铁律仅作用于无触媒召唤（catalyst 为空）；玩家提供明确刺客圣遗物时直接放行全刺客池。
    """
    return sdk.filter_fuyuki_candidates(candidates, ctx, eastern_no_catalyst_weight=0.35)


# ==================== 御主召唤相性表（供从者模式与英灵化受召匹配） ====================

def get_master_summon_profiles(ctx: dict[str, Any]) -> list[dict[str, Any]]:
    anchor_id = str(ctx.get("time_anchor_id") or "").strip()
    glo_day = int(ctx.get("glo_day", 1))
    is_pre_bazett_ambush = anchor_id in ("semi_s1_month_prior", "semi_s2_pre_bazett") or glo_day <= -10

    lancer_master = (
        {
            "master_id": "bazett",
            "display_name": "巴泽特·弗拉加·麦克雷米兹",
            "canon_class": "Lancer",
            "canon_servant_id": "cu_chulainn",
            "has_relic": True,
            "relic_name": "凯尔特卢恩耳环",
            "summon_location": "shinto_central",
            "alignment": "秩序·中庸",
            "affinity_tags": ["凯尔特·赤枝", "凯尔特", "爱尔兰", "卢恩", "魔枪", "欧洲魔术·时钟塔", "骑士", "暗杀·隐秘", "战士"],
            "no_relic_weight": 1.0,
            "eligible_note": "1月23日前尚存活于冬木，持有凯尔特卢恩耳环。",
        }
        if is_pre_bazett_ambush
        else {
            "master_id": "kirei",
            "display_name": "言峰绮礼",
            "canon_class": "Lancer",
            "canon_servant_id": "cu_chulainn",
            "has_relic": True,
            "relic_name": "凯尔特卢恩耳环（夺自巴泽特）",
            "summon_location": "kotomine_church",
            "alignment": "秩序·恶",
            "affinity_tags": ["凯尔特·赤枝", "教会", "圣堂", "恶魔", "混沌", "复仇·怨念", "暗杀·隐秘", "秩序·恶", "反英雄"],
            "no_relic_weight": 1.0,
            "eligible_note": "圣堂教会监督者，手握夺自巴泽特的卢恩耳环与令咒。",
        }
    )

    return [
        {
            "master_id": "shirou",
            "display_name": "卫宫士郎",
            "canon_class": "Saber",
            "canon_servant_id": "artoria_pendragon",
            "has_relic": True,
            "relic_name": "阿瓦隆",
            "summon_location": "emiya_residence",
            "alignment": "中立·善",
            "affinity_tags": ["阿瓦隆·圣剑", "不列颠·圆桌", "亚瑟王", "剑鞘", "剑", "骑士", "王", "正义·守护", "慈悲·救赎", "投影"],
            "no_relic_weight": 1.0,
            "eligible_note": "体内沉睡着剑鞘阿瓦隆，与不列颠骑士王与守护信念强烈共鸣。",
        },
        {
            "master_id": "rin",
            "display_name": "远坂凛",
            "canon_class": "Archer",
            "canon_servant_id": "emiya",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "tohsaka_residence",
            "alignment": "秩序·善",
            "affinity_tags": ["宝石魔术", "远坂", "吊坠", "魔术名门", "欧洲魔术·时钟塔", "正义·守护", "探索·求知", "弓", "剑", "守护者", "反英雄", "秩序·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "原著未在阵上准备圣遗物，凭自身魔术相性与羁绊因果召出英灵。",
        },
        lancer_master,
        {
            "master_id": "sakura",
            "display_name": "间桐樱",
            "canon_class": "Rider",
            "canon_servant_id": "medusa",
            "has_relic": True,
            "relic_name": "戈耳工神殿古镜",
            "summon_location": "matou_residence",
            "alignment": "中立·善",
            "extra_alignment": "混沌·恶",
            "affinity_tags": ["希腊神话", "戈耳工", "蛇", "魔眼", "反英雄", "魔性", "复仇·怨念", "诅咒", "慈悲·救赎", "猛兽", "影"],
            "no_relic_weight": 1.0,
            "eligible_note": "持有戈耳工古镜，内心阴影亦与反英雄及魔性英灵深度共鸣。",
        },
        {
            "master_id": "illya",
            "display_name": "伊莉雅斯菲尔",
            "canon_class": "Berserker",
            "canon_servant_id": "heracles",
            "has_relic": True,
            "relic_name": "神殿巨石",
            "summon_location": "einzbern_forest",
            "alignment": "中立·恶",
            "affinity_tags": ["希腊神话", "赫拉克勒斯", "神性", "狂气·毁灭", "复仇·怨念", "巨人", "超巨大", "猛兽", "欧洲魔术·时钟塔", "炼金"],
            "no_relic_weight": 1.0,
            "eligible_note": "爱因兹贝伦小圣杯容器，以神殿巨石强行召出高阶狂战灵基。",
        },
        {
            "master_id": "kuzuki",
            "display_name": "葛木宗一郎／科尔喀斯阵营",
            "canon_class": "Caster",
            "canon_servant_id": "medea",
            "has_relic": True,
            "relic_name": "金羊毛/科尔喀斯触媒",
            "summon_location": "ryuudou_temple",
            "alignment": "秩序·中庸",
            "affinity_tags": ["希腊神话", "金羊毛", "魔术师", "魔女", "龙", "暗杀·隐秘", "探索·求知", "复仇·怨念"],
            "no_relic_weight": 1.0,
            "eligible_note": "驻守圆藏山柳洞寺灵脉的术阶阵营。",
        },
        {
            "master_id": "zouken",
            "display_name": "间桐脏砚",
            "canon_class": "Assassin",
            "canon_servant_id": "hassan_of_the_cursed_arm",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "matou_residence",
            "alignment": "混沌·恶",
            "affinity_tags": ["中东·暗杀者", "暗杀·隐秘", "死灵", "恶魔", "魔性", "反英雄", "疯狂·杀戮", "混沌", "蛇"],
            "no_relic_weight": 0.45,
            "no_relic_boost_tags": ["暗杀·隐秘", "死灵", "恶魔", "魔性", "反英雄", "恶", "Assassin"],
            "no_relic_boost_weight": 1.15,
            "eligible_note": "无实体圣遗物，借 Assassin 词源与魔虫污浊相性回应阴暗英灵。",
        },
    ]


# ==================== 钩子 3：创世主从编制与三路径多米诺结算 ====================

def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    session_chars = set((ctx.manifest.get("characters") or {}).keys())
    alive_servants = set(ctx.state.get("alive_servants") or [])
    alive_masters = set(ctx.state.get("alive_masters") or [])
    bound_mid = str((ctx.player_servant_binding or {}).get("matched_master_id") or "").strip()
    is_servant_start = ctx.start_mode in ("servant", "inherit_servant")

    player_classes: set[str] = set()
    for ps_id in ctx.player_servants:
        pmeta = (ctx.manifest.get("characters") or {}).get(ps_id) or {}
        pcls = sdk.normalize_class_name(pmeta.get("class_name"))
        if pcls:
            player_classes.add(pcls)

    allow_dup = bool(ctx.sandbox_switches.get("allow_duplicate_class", False))
    ep = (
        _resolve_loose_anchor(ctx.time_anchor_id, ctx.glo_day)
        if ctx.worldline_mode == "LOOSE"
        else (_ANCHOR_BY_ID.get(ctx.time_anchor_id) if ctx.worldline_mode == "STRICT" else None)
    )
    pre_slots = set(ep.get("pre_summoned_slots") or []) if ep else (
        {"berserker", "caster", "lancer", "assassin", "rider", "archer", "saber"}
        if ctx.worldline_mode == "STRICT" or ctx.glo_day >= 1
        else {"berserker"}
    )
    is_pre_bazett_ambush = (
        ctx.time_anchor_id in ("semi_s1_month_prior", "semi_s2_pre_bazett")
        or ctx.glo_day <= -10
    )
    allow_reassign = (
        (is_pre_bazett_ambush or ctx.time_anchor_id == "semi_s3_caster_betrayal" or ctx.glo_day <= -6)
        and ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and bool(ctx.payload.get("reassign_displaced_masters", True))
    )
    is_pre_ryuudou_wraith = (
        ctx.time_anchor_id in ("semi_s1_month_prior", "semi_s2_pre_bazett", "semi_s3_caster_betrayal", "canon_rainy_caster")
        or ctx.glo_day <= -8
    )

    # 0) 柳洞寺伪 Assassin 与咒腕哈桑的战前时序与互斥清理：
    #    - 1月25日（Day -8）之前，美狄亚尚未入驻柳洞寺架设违规山门仪式，伪 Assassin 小次郎与咒腕哈桑均未现界，
    #      此时大圣杯第七席 Assassin 容器天然空缺（玩家 + 6 位正规原御主刚好 7 席，绝不无故挤掉卫宫士郎）；
    #    - 1月26日及开战后（Day > -8），小次郎驻守山门，移除尚未破膛现界的咒腕哈桑。
    if is_pre_ryuudou_wraith and not bool(ctx.payload.get("keep_dual_assassins", False)):
        for pre_as in ("sasaki_kojirou", "hassan_of_the_cursed_arm"):
            if pre_as in alive_servants and pre_as not in ctx.player_servants:
                sdk.remove_character_from_active_war(
                    pre_as,
                    state=ctx.state,
                    manifest=ctx.manifest,
                    session_id=ctx.session_id,
                    purge_session_files=False,
                )
                alive_servants.discard(pre_as)
        if "Assassin" not in player_classes:
            ctx.add_flag("assassin_slot_open")
            ctx.add_flag("true_assassin_slot_open")
        if "zouken" in alive_masters and bound_mid != "zouken":
            ctx.war_roster.setdefault("masters", {})["zouken"] = {
                "status": "DORMANT_OBSERVER",
                "has_servant": False,
                "servant_id": None,
                "class_name": None,
                "command_seals": 0,
                "revealed_to_player": False,
                "note": "战前筹备期，间桐脏砚蛰伏暗中观察各家召唤动向；一旦真 Assassin 空席暴露或战局高偏离将自动苏醒。",
            }
            ctx.set_actor_goal(
                "zouken",
                long_term_goal="借间桐樱的伪圣杯容器与圣杯战争夺取第三魔法，延续不老不死之命",
                dynamic_goal="蛰伏间桐邸观察各阵营消耗，紧盯第七席真 Assassin 空缺伺机借壳补唤",
                goal_stage="observing",
                wake_flags=["true_assassin_slot_open", "rider_preempted", "sakura_displaced"],
                wake_weight=0.40,
                wake_on_high_divergence=True,
            )
    elif (
        "sasaki_kojirou" in alive_servants
        and "hassan_of_the_cursed_arm" in alive_servants
        and "hassan_of_the_cursed_arm" not in ctx.player_servants
        and not bool(ctx.payload.get("keep_dual_assassins", False))
    ):
        sdk.remove_character_from_active_war(
            "hassan_of_the_cursed_arm",
            state=ctx.state,
            manifest=ctx.manifest,
            session_id=ctx.session_id,
            purge_session_files=False,
        )
        alive_servants.discard("hassan_of_the_cursed_arm")
        if "zouken" in alive_masters and bound_mid != "zouken":
            ctx.war_roster.setdefault("masters", {})["zouken"] = {
                "status": "DORMANT_OBSERVER",
                "has_servant": False,
                "servant_id": None,
                "class_name": None,
                "command_seals": 0,
                "revealed_to_player": False,
                "note": "柳洞寺山门仍由伪 Assassin 佐佐木小次郎占守，间桐脏砚蛰伏观望，等待真 Assassin 空席暴露。",
            }
            ctx.set_actor_goal(
                "zouken",
                long_term_goal="借间桐樱的伪圣杯容器与圣杯战争夺取第三魔法，延续不老不死之命",
                dynamic_goal="暗中监控柳洞寺山门伪 Assassin 与间桐樱体内黑影，静待真 Assassin 空席暴露",
                goal_stage="observing",
                wake_flags=["true_assassin_slot_open", "false_assassin_dead", "rider_preempted"],
                wake_weight=0.40,
                wake_on_high_divergence=True,
            )

    # 若玩家直接抢占 Assassin 席位，同步清理柳洞寺伪 Assassin 与咒腕
    if (not allow_dup and "Assassin" in player_classes) or "sasaki_kojirou" in ctx.replaced_slots or "hassan_of_the_cursed_arm" in ctx.replaced_slots:
        for drop_as in ("sasaki_kojirou", "hassan_of_the_cursed_arm"):
            if drop_as not in ctx.player_servants:
                sdk.remove_character_from_active_war(
                    drop_as,
                    state=ctx.state,
                    manifest=ctx.manifest,
                    session_id=ctx.session_id,
                )
        ctx.add_flag("assassin_preempted")
        ctx.remove_flag("assassin_slot_open")
        ctx.remove_flag("true_assassin_slot_open")

    # 1) 定义 FSN 6 位正规原御主的召唤时序、圣遗物与多米诺规则（士郎 Saber 设宿命预留 reserved_slot=True）
    def _on_kirei_lancer_displaced(c: sdk.GenesisSettlementContext, relic_stolen: bool, squeezed: bool) -> None:
        if is_pre_bazett_ambush and ("bazett" in session_chars or len(session_chars) >= 6) and c.player_master_id != "bazett":
            sdk.activate_surviving_master(
                c,
                "bazett",
                status="SURVIVED_ENFORCER",
                command_seals=0,
                reason="Lancer 席位在 1月23日前已被他人抢占，巴泽特未召出从者亦无令咒可夺，因此逃过言峰绮礼暗算，以魔术协会封印指定执行者身份存活留驻冬木。",
                hooks=[
                    "传家宝具「斩击战神之剑（Fragarach）」与卢恩强化礼装在杀招临体瞬间自发迎击，硬生生逼退偷袭",
                    "封印指定执行者百战磨砺的体术本能在毫厘之间错开心脏要害",
                ],
                tier="major",
                activity_weight=0.85,
                set_flags=["lancer_preempted", "bazett_alive", "bazett_enforcer_active"],
            )
            c.set_actor_goal(
                "bazett",
                long_term_goal="履行魔术协会封印指定执行者职责，正面查明并清算冬木异常参战者",
                dynamic_goal="以封印指定执行者身份持逆光剑追查抢占 Lancer 席位的异常魔术师，寻机介入战局",
                goal_stage="executing",
            )
        if "kirei" in session_chars and c.player_master_id != "kirei":
            has_gil = "gilgamesh" in (c.state.get("alive_servants") or [])
            c.war_roster.setdefault("masters", {})["kirei"] = {
                "status": "OVERSEER_ONLY",
                "has_servant": has_gil,
                "servant_id": "gilgamesh" if has_gil else None,
                "class_name": "Archer" if has_gil else None,
                "command_seals": 0,
                "revealed_to_player": False,
                "reason": "未取得 Lancer 库·丘林的控制权，仍手握圣堂教会、地下室魔力精炼、备用令咒与受肉吉尔伽美什暗中催化战局。",
            }
            c.activity_weights["kirei"] = 0.68
            c.set_actor_goal(
                "kirei",
                long_term_goal="借大圣杯降诞「此世全部之恶」以寻得自身扭曲本性的答案",
                dynamic_goal="维持教会地下室魔力精炼，借受肉吉尔伽美什试探并招揽破局者，伺机以备用令咒夺契",
                goal_stage="pivoting",
            )

    def _on_illya_displaced(c: sdk.GenesisSettlementContext, relic_stolen: bool, squeezed: bool) -> None:
        c.set_actor_goal(
            "illya",
            long_term_goal="以爱因兹贝伦小圣杯容器之身完成家族夙愿，并清算对卫宫家的执念",
            dynamic_goal="坐镇爱因兹贝伦森林古堡加固炼金结界与人偶防线，防备黑泥与教会夺取小圣杯",
            goal_stage="pivoting",
        )

    def _on_sakura_reassigned(c: sdk.GenesisSettlementContext, res: dict[str, Any], relic_stolen: bool) -> None:
        new_cls = str(res.get("class_name") or "未知职阶")
        new_sv = str(res.get("servant_id") or "")
        if "shinji" in session_chars and c.player_master_id != "shinji":
            c.war_roster.setdefault("masters", {})["shinji"] = {
                "status": "PROXY_MASTER",
                "has_servant": True,
                "servant_id": new_sv or None,
                "class_name": new_cls,
                "command_seals": 0,
                "revealed_to_player": False,
                "reason": f"间桐樱以自身阴暗相性改召出反英雄从者（{new_cls}），并依然通过伪臣之书暂交间桐慎二操作。",
            }
            c.set_actor_goal(
                "shinji",
                long_term_goal="借圣杯战争一举雪耻，证明没有魔术回路的自己也能把远坂凛与所有魔术师踩在脚下",
                dynamic_goal="仗着伪臣之书驱使樱召出的反英雄从者在冬木暗中扩充魔力，伺机找远坂凛与士郎耀武扬威",
                goal_stage="executing",
            )
        c.set_actor_goal(
            "sakura",
            long_term_goal="在扭曲的间桐家牢笼中守住卫宫邸那片仅存的温柔日常",
            dynamic_goal="将自己召出的反英雄从者以伪臣之书暂交慎二操作并退居表侧日常，拼命压抑体内刻印虫带来的嫉妒与黑影冲动",
            goal_stage="observing",
        )

    def _on_sakura_displaced(c: sdk.GenesisSettlementContext, relic_stolen: bool, squeezed: bool) -> None:
        if "shinji" in session_chars and c.player_master_id != "shinji":
            c.activity_weights["shinji"] = 0.05
        c.set_actor_goal(
            "sakura",
            long_term_goal="在扭曲的间桐家牢笼中守住仅存的温柔日常与珍视之人",
            dynamic_goal="强行压制体内日益躁动的刻印虫与圣杯黑影，避免在深夜失控波及冬木",
            goal_stage="observing",
        )

    canon_specs: list[dict[str, Any]] = [
        {
            "master_id": "illya",
            "canon_class": "Berserker",
            "canon_servant_id": "heracles",
            "pre_summoned": True,
            "scheduled_day": -60,
            "scheduled_hour": 22,
            "summon_location": "einzbern_forest",
            "relic_name": "神殿巨石（赫拉克勒斯触媒）",
            "relic_keywords": ["赫拉克勒斯", "十二试炼", "神殿巨石", "斧剑"],
            "allow_reassign": False,
            "intact_note": "爱因兹贝伦早在开战前两个月已完成 Berserker 赫拉克勒斯召唤。",
            "displaced_reason": "Berserker 席位已被异常占据，爱因兹贝伦未能以狂阶召唤赫拉克勒斯，退守森林古堡伺机回收圣杯容器。",
            "displaced_hooks": ["全身高密度魔术回路化作针线魔术与爱因兹贝伦护卫人偶联手拦下杀招"],
            "displaced_tier": "core",
            "displaced_weight": 0.55,
            "displaced_flags": ["berserker_preempted", "illya_displaced"],
            "on_displaced": _on_illya_displaced,
        },
        {
            "master_id": "kuzuki",
            "canon_class": "Caster",
            "canon_servant_id": "medea",
            "pre_summoned": "caster" in pre_slots,
            "scheduled_day": -21,
            "scheduled_hour": 22,
            "summon_location": "ryuudou_temple",
            "relic_name": "金羊毛/科尔喀斯触媒",
            "relic_keywords": ["金羊毛", "阿尔戈", "科尔喀斯", "美狄亚"],
            "allow_reassign": False,
            "intact_note": "美狄亚据守柳洞寺灵脉（战前雨夜切入时处于叛逃濒死无主窗口）。",
            "displaced_reason": "Caster 席位已被占据，美狄亚未现界，葛木宗一郎未发生雨夜邂逅，维持穗群原学园普通教师的表侧日常。",
            "displaced_hooks": ["暗杀拳术「蛇」的诡异折线发力在近身遇袭瞬间本能卸开致命一击"],
            "displaced_tier": "major",
            "displaced_weight": 0.0,
            "displaced_flags": ["caster_preempted", "kuzuki_civilian", "assassin_slot_open", "true_assassin_slot_open"],
            "clear_flags": ["caster_at_ryuudou"],
            "extra_drop_servants": ["sasaki_kojirou"],
        },
        {
            "master_id": "kirei",
            "canon_class": "Lancer",
            "canon_servant_id": "cu_chulainn",
            "pre_summoned": "lancer" in pre_slots,
            "scheduled_day": -10,
            "scheduled_hour": 22,
            "summon_location": "kotomine_church",
            "relic_name": "巴泽特凯尔特卢恩耳环",
            "relic_keywords": ["赤枝", "穿刺死棘", "卢恩耳环", "库丘林", "库·丘林", "凯尔特耳环"],
            "allow_reassign": False,
            "intact_note": "言峰绮礼掌握 Lancer 库·丘林令咒作为教会侧斥候。",
            "displaced_reason": "Lancer 席位已被占据，言峰绮礼未能夺取库·丘林控制权。",
            "displaced_tier": "core",
            "displaced_flags": ["lancer_preempted"],
            "on_displaced": _on_kirei_lancer_displaced,
        },
        {
            "master_id": "medea",
            "canon_class": "Assassin",
            "canon_servant_id": "sasaki_kojirou",
            "servant_summoner": True,
            "allow_missing_master_in_session": True,
            "pre_summoned": "assassin" in pre_slots,
            "scheduled_day": -7,
            "scheduled_hour": 22,
            "summon_location": "ryuudou_temple",
            "relic_name": "柳洞寺山门",
            "relic_keywords": ["小次郎", "燕返", "物干竿"],
            "allow_reassign": False,
            "intact_note": "美狄亚占据柳洞寺后以山门为媒介违规召唤伪 Assassin 佐佐木小次郎。",
            "displaced_reason": "Assassin 席位已被占据，柳洞寺山门未召唤出伪 Assassin 佐佐木小次郎。",
            "displaced_flags": ["assassin_slot_open", "true_assassin_slot_open"],
        },
        {
            "master_id": "sakura",
            "canon_class": "Rider",
            "canon_servant_id": "medusa",
            "pre_summoned": "rider" in pre_slots,
            "scheduled_day": -5,
            "scheduled_hour": 22,
            "summon_location": "matou_residence",
            "relic_name": "戈耳工神殿古镜",
            "relic_keywords": ["戈耳工", "美杜莎", "古神殿镜", "间桐古镜"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "anti_hero_only": True,
            "extra_filter_context": {"anti_hero_only": True},
            "fallback_on_relic_miss": "affinity_fallback",
            "stolen_fallback": "affinity_fallback",
            "master_alignment": "混沌·恶",
            "master_traits": ["反英雄", "魔性", "诅咒", "受迫害"],
            "intact_note": "间桐樱为 Rider 真御主，原著初期经伪臣之书交由慎二代行。",
            "keep_relic_reassign_reason": "Rider 席位已被先行占据，间桐樱凭自身阴暗相性从剩余非预留空席强制召出了一骑反英雄从者（仍以伪臣之书暂交慎二操作，真名迷雾未揭晓）。",
            "stolen_reassign_reason": "原定圣遗物受扰，间桐樱以自身阴暗相性从剩余非预留空席强制召出了一骑反英雄从者（仍以伪臣之书暂交慎二操作，真名迷雾未揭晓）。",
            "reassigned_flags": ["rider_preempted", "sakura_reassigned_anti_hero"],
            "on_reassigned": _on_sakura_reassigned,
            "displaced_reason": "Rider 席位已被占据且七席已无可用空席，间桐樱未能召出反英雄从者，慎二亦未获得伪臣之书；樱体内的脏砚刻印与黑影隐患仍在暗中潜伏。",
            "displaced_hooks": ["体内的间桐刻印虫与圣杯黑影受致命刺激本能反噬，逼退近身袭击者"],
            "displaced_tier": "core",
            "displaced_weight": 0.22,
            "displaced_flags": ["rider_preempted", "sakura_displaced", "shinji_no_false_attendant_book"],
            "on_displaced": _on_sakura_displaced,
        },
        {
            "master_id": "rin",
            "canon_class": "Archer",
            "canon_servant_id": "emiya",
            "pre_summoned": "archer" in pre_slots,
            "scheduled_day": -1,
            "scheduled_hour": 2,
            "summon_location": "tohsaka_residence",
            "relic_name": "远坂宝石吊坠",
            "relic_keywords": ["宝石吊坠", "远坂吊坠", "红宝石吊坠", "红A", "emiya"],
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "fallback_on_relic_miss": "affinity_fallback",
            "stolen_fallback": "affinity_fallback",
            "master_alignment": "秩序·善",
            "master_traits": ["魔术名门", "宝石魔术", "优等生"],
            "intact_note": "远坂凛与红衣弓兵 EMIYA 维持原著契约。",
            "keep_relic_reassign_reason": "Archer 席位已被先行占据，远坂凛凭借远坂家仪式阵与宝石触媒改从剩余非预留空席召唤出新从者（战争迷雾未揭晓）。",
            "stolen_reassign_reason": "远坂宝石吊坠因果受扰，远坂凛改以远坂家魔术相性从剩余空席召唤出新从者（战争迷雾未揭晓）。",
            "reassigned_flags": ["archer_preempted", "rin_reassigned_servant"],
            "displaced_reason": "Archer 席位已被占据且无可用补召时机，远坂凛未能召出英灵，凭蓄满魔力的宝石礼装以冬木管理者传人身份独立周旋。",
            "displaced_hooks": [
                "随身携带的高纯度宝石礼装连续炸裂展开防御魔术，强行震退致死一击并借烟雾脱身",
                "远坂宅邸与灵脉节点的预先警报术式提前半拍触发，使她险之又险地避开要害",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.60,
            "displaced_flags": ["archer_preempted", "rin_displaced"],
        },
        {
            "master_id": "shirou",
            "canon_class": "Saber",
            "canon_servant_id": "artoria_pendragon",
            "pre_summoned": "saber" in pre_slots,
            "scheduled_day": 1,
            "scheduled_hour": 1,
            "summon_location": "emiya_residence",
            "reserved_slot": True,
            "relic_name": "阿瓦隆（遗世独立的理想乡）",
            "relic_keywords": ["阿瓦隆", "avalon", "剑鞘", "理想乡", "誓约胜利之剑", "石中剑"],
            "allow_reassign": False,
            "intact_note": "卫宫士郎与阿尔托莉雅维持原著剑阶主从因果（阿瓦隆宿命预留生效）。",
            "stolen_displaced_reason": "阿瓦隆圣遗物因果被提前截胡，卫宫士郎未能响应阿尔托莉雅的召唤，维持半吊子魔术学徒日常。",
            "displaced_reason": "Saber 席位已被先行占据，卫宫士郎未能在土藏召唤阿尔托莉雅，维持半吊子魔术学徒日常，体内仍沉睡着阿瓦隆。",
            "displaced_hooks": [
                "体内沉睡的阿瓦隆残响在致命重创瞬间微弱激发，勉强维系住心脉未绝，但他本人不明所以",
                "附近的远坂凛或巡夜者察觉魔力激荡闯入现场，强行打断了致死追击",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.25,
            "displaced_flags": ["saber_preempted", "shirou_displaced"],
            "stolen_flags": ["avalon_stolen"],
        },
    ]

    should_defer = (
        ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and any(not s.get("pre_summoned") for s in canon_specs)
    )
    domino_res = sdk.run_domino_roster_settlement(
        ctx,
        canon_specs,
        allow_reassign=allow_reassign,
        allow_dup=allow_dup,
        extra_non_slot_servants={"gilgamesh"},
        defer_future_summons=should_defer,
        seed=ctx.payload.get("roster_seed"),
    )

    # 1月23日后若 Lancer 维持原著（绮礼掌权），巴泽特已遇袭退场，不参与常规大地图巡逻
    if (
        (domino_res.get("outcomes") or {}).get("kirei", {}).get("status") == "INTACT"
        and not is_pre_bazett_ambush
        and "bazett" in session_chars
        and ctx.player_master_id != "bazett"
        and bound_mid != "bazett"
    ):
        sdk.remove_character_from_active_war(
            "bazett",
            state=ctx.state,
            manifest=ctx.manifest,
            session_id=ctx.session_id,
        )
    elif is_servant_start and bound_mid == "bazett" and ctx.player_servant_id == "cu_chulainn" and "kirei" in session_chars:
        has_gil = "gilgamesh" in (ctx.state.get("alive_servants") or [])
        ctx.war_roster.setdefault("masters", {})["kirei"] = {
            "status": "OVERSEER_ONLY",
            "has_servant": has_gil,
            "servant_id": "gilgamesh" if has_gil else None,
            "class_name": "Archer" if has_gil else None,
            "command_seals": 0,
            "revealed_to_player": False,
            "reason": "巴泽特仍执掌 Lancer 库·丘林契约，言峰绮礼维持圣堂教会监督者身份暗中布局。",
        }

    # 2) 雨夜魔女切入点（2004-01-24 / Day -9）：将叛逃濒死的美狄亚登记为局内可紧急签约的无主从者
    if (
        (ctx.time_anchor_id in ("canon_rainy_caster", "semi_s3_caster_betrayal") or ctx.glo_day == -9)
        and "medea" in (ctx.state.get("alive_servants") or [])
        and "medea" not in ctx.player_servants
        and not (is_servant_start and ctx.player_servant_id == "medea" and bound_mid)
    ):
        sdk.register_masterless_servant(
            ctx.state,
            "medea",
            class_name="Caster",
            former_master_id="atrum_galliastra",
            location_id="ryuudou_temple",
            reason="刚摧毁原御主阿特拉姆的魔术工房逃出，灵基濒临消散倒在雨夜柳洞寺参道附近，尚未被葛木宗一郎拾获，玩家可上前救援并缔结契约。",
            contractable=True,
        )
        if "medea" not in ctx.slot_locks.setdefault("special_contract_targets", []):
            ctx.slot_locks["special_contract_targets"].append("medea")
        ctx.add_flag("medea_rainy_night_masterless")


# ==================== 钩子 4：正式跑团期间的动态圣杯席位事件 ====================

def resolve_pending_summon_spec(
    entry: dict[str, Any],
    state: dict[str, Any],
    shadow: dict[str, Any],
    session_id: str,
) -> dict[str, Any] | None:
    """
    美狄亚（Caster）未能据守柳洞寺（未现界、已退场、或被玩家截胡签约）时，
    取消伪 Assassin 佐佐木小次郎的违规山门召唤，并开放真 Assassin 席位。
    """
    if str(entry.get("master_id") or "") == "medea" and str(entry.get("canon_servant_id") or "") == "sasaki_kojirou":
        flags = set(shadow.get("world_flags") or [])
        medea_alive = "medea" in (state.get("alive_servants") or [])
        player_sv = str(state.get("player_servant") or "").strip()
        p_master = str(state.get("master_id") or "").strip()
        caster_slot = ((state.get("war_roster") or {}).get("slots") or {}).get("caster") or {}
        medea_taken_by_player = (player_sv == "medea") or (
            caster_slot.get("servant_id") == "medea" and str(caster_slot.get("master_id") or "") == p_master
        )
        blocked_flags = {"caster_preempted", "kuzuki_civilian", "medea_contracted_midgame"}
        if (not medea_alive) or medea_taken_by_player or (flags & blocked_flags):
            return {
                "cancel": True,
                "cancel_reason": "caster_not_at_ryuudou",
                "set_flags": ["assassin_slot_open", "true_assassin_slot_open"],
            }
        allow_dup = bool(
            (state.get("slot_locks") or {}).get("allow_duplicate_class")
            or (state.get("sandbox_switches") or {}).get("allow_duplicate_class", False)
        )
        open_classes = sdk._refresh_slot_locks_from_alive(state, session_id)
        remaining_human_need = sum(
            1
            for q in ((state.get("war_roster") or {}).get("pending_summons") or [])
            if not q.get("servant_summoner")
            and q.get("status") in ("SCHEDULED", "WAITLISTED")
            and not (bool(q.get("relic_stolen")) and not bool(q.get("allow_reassign_when_stolen")))
        )
        if not allow_dup and len(open_classes) <= remaining_human_need:
            return {
                "cancel": True,
                "cancel_reason": "no_spare_slot_for_false_assassin",
                "set_flags": ["assassin_slot_open", "true_assassin_slot_open"],
            }
    return None


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    slot_locks = ctx.state.setdefault("slot_locks", {})
    war_roster = ctx.state.setdefault("war_roster", {})
    alive_servants = set(ctx.state.get("alive_servants") or [])

    if event_type == "pending_summon_resolved":
        mid = str(event_data.get("char_id") or "").strip()
        outcome = str(event_data.get("outcome") or "").upper()
        if mid == "kirei" and outcome == "INTACT":
            if "bazett" in (ctx.state.get("alive_masters") or []) and str(ctx.state.get("master_id") or "") != "bazett":
                sdk.remove_character_from_active_war(
                    "bazett",
                    state=ctx.state,
                    manifest={},
                    session_id=ctx.session_id,
                )
                ctx.add_note("言峰绮礼于 1 月 23 日夜暗算巴泽特并夺取 Lancer 库·丘林令咒。")
        elif mid == "sakura" and outcome == "REASSIGNED":
            if "shinji" in (ctx.state.get("alive_masters") or []):
                war_roster.setdefault("masters", {})["shinji"] = {
                    "status": "PROXY_MASTER",
                    "has_servant": True,
                    "servant_id": event_data.get("servant_id") or None,
                    "class_name": event_data.get("class_name") or None,
                    "command_seals": 0,
                    "revealed_to_player": False,
                    "reason": f"间桐樱以自身阴暗相性改召出反英雄从者（{event_data.get('class_name') or '未知职阶'}），并依然通过伪臣之书暂交间桐慎二操作。",
                }

    elif event_type == "pending_summon_displaced":
        mid = str(event_data.get("char_id") or "").strip()
        masters_map = war_roster.setdefault("masters", {})
        if mid == "kirei":
            ctx.add_flag("lancer_preempted")
            if "bazett" in (ctx.state.get("alive_masters") or []) and str(ctx.state.get("master_id") or "") != "bazett":
                ctx.add_flag("bazett_alive")
                ctx.add_flag("bazett_enforcer_active")
                masters_map["bazett"] = {
                    "status": "SURVIVED_ENFORCER",
                    "has_servant": False,
                    "servant_id": None,
                    "class_name": None,
                    "command_seals": 0,
                    "revealed_to_player": False,
                    "reason": "Lancer 席位在 1月23日前已被他人抢占，巴泽特未召出从者亦无令咒可夺，因此逃过言峰绮礼暗算，以魔术协会封印指定执行者身份存活留驻冬木。",
                }
                ctx.state.setdefault("plot_anchors_override", {})["bazett"] = {
                    "tier": "major",
                    "hooks": [
                        "传家宝具「斩击战神之剑（Fragarach）」与卢恩强化礼装在杀招临体瞬间自发迎击，硬生生逼退偷袭",
                        "封印指定执行者百战磨砺的体术本能在毫厘之间错开心脏要害",
                    ],
                }
            has_gil = "gilgamesh" in alive_servants
            masters_map["kirei"] = {
                "status": "OVERSEER_ONLY",
                "has_servant": has_gil,
                "servant_id": "gilgamesh" if has_gil else None,
                "class_name": "Archer" if has_gil else None,
                "command_seals": 0,
                "revealed_to_player": False,
                "reason": "未取得 Lancer 库·丘林的控制权，仍手握圣堂教会、地下室魔力精炼、备用令咒与受肉吉尔伽美什暗中催化战局。",
            }
            ctx.add_note("Lancer 席位已被占据，言峰绮礼未夺契，巴泽特以封印指定执行者身份存活留驻冬木。")
        elif mid == "sakura":
            shadow = sdk.load_world_shadow(ctx.session_id)
            if isinstance(shadow, dict) and "shinji" in (shadow.get("actors") or {}):
                shadow["actors"]["shinji"]["activity_weight"] = 0.05
                sdk.save_world_shadow(shadow, ctx.session_id)
        elif mid == "kuzuki":
            ctx.add_flag("kuzuki_civilian")
            ctx.add_flag("assassin_slot_open")
            ctx.add_flag("true_assassin_slot_open")
            for q in (war_roster.get("pending_summons") or []):
                if q.get("master_id") == "medea" and q.get("canon_servant_id") == "sasaki_kojirou" and q.get("status") not in ("COMPLETED", "CANCELLED"):
                    q["status"] = "CANCELLED"
                    q["cancel_reason"] = "caster_displaced"

    elif event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        # 隐藏规则 1：伪 Assassin 佐佐木小次郎退场时，若场上尚无真 Assassin，则解锁冬木圣杯唯一的真 Assassin 空席！
        if dead_id == "sasaki_kojirou":
            has_other_assassin = False
            for scid in alive_servants:
                if scid == "sasaki_kojirou":
                    continue
                prof = sdk.read_session_char_profile(ctx.session_id, scid) or {}
                if sdk.normalize_class_name(prof.get("class_name")) == "Assassin":
                    has_other_assassin = True
                    break
            if not has_other_assassin:
                open_cls = [sdk.normalize_class_name(c) for c in (slot_locks.get("open_classes") or []) if c]
                if "Assassin" not in open_cls:
                    open_cls.append("Assassin")
                slot_locks["open_classes"] = open_cls
                locked_cls = [sdk.normalize_class_name(c) for c in (slot_locks.get("locked_classes") or []) if c]
                slot_locks["locked_classes"] = [c for c in locked_cls if c != "Assassin"]
                war_roster.setdefault("slots", {})["assassin"] = {
                    "class_name": "Assassin",
                    "servant_id": None,
                    "master_id": None,
                    "origin": "unlocked_by_false_assassin_death",
                    "revealed_to_player": True,
                }
                ctx.add_flag("false_assassin_dead")
                ctx.add_flag("assassin_slot_open")
                ctx.add_flag("true_assassin_slot_open")
                ctx.add_note("伪 Assassin 佐佐木小次郎已消散：柳洞寺违规山门束缚解除，冬木大圣杯真正的 Assassin 席位（哈桑·萨巴赫系）现已开放抢召！")

    elif event_type == "midgame_contract":
        sv_id = str(event_data.get("servant_id") or "").strip()
        if sv_id == "medea":
            ctx.remove_flag("medea_rainy_night_masterless")
            ctx.add_flag("medea_contracted_midgame")
            # 若玩家截胡签约了雨夜美狄亚，葛木宗一郎维持普通教师身份
            masters_map = war_roster.setdefault("masters", {})
            if event_data.get("master_id") != "kuzuki" and "kuzuki" in masters_map:
                masters_map["kuzuki"] = {
                    "status": "DISPLACED",
                    "has_servant": False,
                    "servant_id": None,
                    "class_name": None,
                    "command_seals": 0,
                    "revealed_to_player": True,
                    "displaced_reason": "雨夜濒死的美狄亚已被他人先行救下并缔结契约，葛木宗一郎未卷入圣杯战争。",
                }
                ctx.add_flag("kuzuki_civilian")
