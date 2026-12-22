"""
空之境界 · 观布子市（knk_mifune）专属规则插件

无圣杯战争 / 无从者召唤体系（1998 年观布子市 · 伽蓝之洞 · 矛盾螺旋 · 退魔与起源觉醒）。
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


CANON_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "knk_canon_rain_night",
        "short": "雨夜杀人考察",
        "sub": "Day 1 深夜",
        "label": "杀人考察（前）· 观布子雨夜邂逅（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "mifune_downtown",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "本世界无圣杯战争与从者召唤。1998 年的细雨笼罩观布子市，两仪家的少女与连环猎奇传闻交织在霓虹暗巷。",
    },
    {
        "id": "knk_canon_garan",
        "short": "伽蓝之洞",
        "sub": "Day 2 午后",
        "label": "伽蓝之洞 · 苏醒与人形师事务所（第 2 日午后）",
        "glo_day": 2,
        "day": 2,
        "time_slot": "午后",
        "glo_hour": 14,
        "hour": 14,
        "default_location": "garan_no_dou",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "两仪式自两年昏睡中醒来，苍崎橙子的『伽蓝之洞』静待下一位误入异常案件的委托人。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "knk_semi_s1_pre_incidents",
        "short": "案件爆发前",
        "sub": "前 5 日",
        "label": "静谧观布子 · 异常事件连发前夕（前 5 日）",
        "glo_day": -5,
        "day": -5,
        "time_slot": "黄昏",
        "glo_hour": 17,
        "hour": 17,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "巫条大厦、小川公寓与礼园的异变尚未浮出水面，适合以自由调查者身份提前拜访伽蓝之洞或暗查线索。",
    },
    {
        "id": "knk_semi_s2_fujou_mist",
        "short": "夜雾坠落期",
        "sub": "Day 5 深夜",
        "label": "痛觉与俯瞰 · 观布子都市怪谈升温（第 5 日深夜）",
        "glo_day": 5,
        "day": 5,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "跨江大桥与废弃大厦相继传出异常死伤报告，警方秋巳大辅与魔术师苍崎橙子均已开始留意动向。",
    },
    {
        "id": "knk_semi_s3_spiral_eve",
        "short": "螺旋公寓前夜",
        "sub": "Day 11 黄昏",
        "label": "矛盾螺旋 · 小川公寓封锁前夕（第 11 日黄昏）",
        "glo_day": 11,
        "day": 11,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "小川公寓的螺旋建筑正悄然吞没居民的时间与认知，幕后布局者荒耶宗莲即将收网。",
    },
]


def get_summon_rules(ctx: dict[str, Any]) -> dict[str, Any]:
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    anchor_id = str(ctx.get("time_anchor_id") or "").strip()
    if mode == "STRICT":
        eps = CANON_ENTRY_POINTS
    elif mode == "LOOSE":
        eps = SEMI_SANDBOX_ENTRY_POINTS
    else:
        eps = [*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS]
    return {
        "supports_servants": False,
        "worldline_mode": mode,
        "time_anchor_id": anchor_id or eps[0]["id"],
        "allow_genesis_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "allow_extra_classes": False,
        "allow_fgo_pool": False,
        "allow_duplicate_class": False,
        "entry_points": eps,
        "notes": ["本世界无圣杯战争与英灵召唤，无令咒系统；核心为直死之魔眼、退魔武技、起源觉醒与现代魔道工房。"],
    }


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    ctx.state["command_seals"] = 0
    bs = ctx.state.get("body_status") or {}
    if ctx.player_master_id and isinstance(bs.get(ctx.player_master_id), dict):
        bs[ctx.player_master_id]["right_arm"] = "完好"
    ctx.war_roster["factions"] = {
        "garan_no_dou": ["aozaki_touko", "ryougi_shiki", "kokutou_mikiya", "kokutou_azaka"],
        "spiral_conspiracy": ["araya_souren", "kirie_fujou", "shirazumi_lio"],
        "civilians_and_witnesses": ["akimi_daisuke", "seo_shizune", "kamekura_mitsuru", "enjou_tomoe", "mother_of_mifune"],
    }
    ctx.set_actor_goal(
        "araya_souren",
        long_term_goal="借小川公寓螺旋结界与两仪式抵达根源，铭刻人类所有死亡之记录",
        dynamic_goal="潜伏小川公寓暗中观测并筛选『接触的三人』与两仪式的异质波动，静待收网时机",
        goal_stage="observing",
        wake_flags=["fujino_incident_done", "fujou_mist_done", "spiral_seal_cracked"],
        wake_weight=0.78,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "shirazumi_lio",
        long_term_goal="将两仪式拖入『吞食与杀戮』的同类深渊，证明自己并非孤身怪物",
        dynamic_goal="隐匿观布子街头暗中窥探两仪式与黑桐干也的日常，压抑体内被唤醒的兽性起源",
        goal_stage="observing",
        wake_flags=["araya_dead", "shiki_exposed"],
        wake_weight=0.65,
        wake_on_high_divergence=True,
    )
    ctx.add_note("《空之境界 · 观布子市》无圣杯与令咒体系，已初始化伽蓝之洞 / 螺旋结界 / 警方与目击者阵营态。")


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        flags = {
            "araya_souren": ("araya_dead", "荒耶宗莲本局退场，小川公寓的螺旋结界失去中枢而开始崩解。"),
            "kirie_fujou": ("fujou_mist_done", "巫条雾绘退场，巫条大厦屋顶的浮游幽影随之散去。"),
            "shirazumi_lio": ("shirazumi_lio_dead", "白纯里绪退场，观布子雨夜的猎食阴影彻底平息。"),
            "kurogiri_satsuki": ("kurogiri_dead", "玄雾皋月退场，礼园女学院的失忆妖精事件告一段落。"),
        }
        if dead_id in flags:
            fl, note = flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
