"""
魔眼搜集列车 · Rail Zeppelin（el_melloi_rail_zeppelin）专属规则插件

2003 年时钟塔与魔眼搜集列车悬疑推理篇，无正规七骑圣杯战争与御主令咒体系。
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
        "id": "rz_canon_boarding",
        "short": "雾夜登车",
        "sub": "Day 1 深夜",
        "label": "魔眼搜集列车 · 雾夜登车与群雄初聚（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "rail_zeppelin_platform",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "本世界无正规圣杯战争与令咒。黑铁黄铜蒸汽列车刚刚驶入伦敦近郊隐秘月台，埃尔梅罗二世、格蕾、奥尔加玛丽与众宾客即将登车。",
    },
    {
        "id": "rz_canon_locked_room",
        "short": "密室初案",
        "sub": "Day 2 清晨",
        "label": "魔眼搜集列车 · 密室凶案爆发清晨（第 2 日清晨）",
        "glo_day": 2,
        "day": 2,
        "time_slot": "清晨",
        "glo_hour": 7,
        "hour": 7,
        "default_location": "zeppelin_car2_cabins",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "列车驶入云雾深处后的第一个清晨，2 号贵宾包厢走廊传出惊变，推理与暗战就此揭幕。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "rz_semi_s1_london_eve",
        "short": "圣遗物失窃前",
        "sub": "前 2 日",
        "label": "伦敦时钟塔 · 圣遗物失窃前夕（前 2 日黄昏）",
        "glo_day": -2,
        "day": -2,
        "time_slot": "黄昏",
        "glo_hour": 17,
        "hour": 17,
        "default_location": "clock_tower_el_melloi_class",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "适合作为自由调查者提前拜访埃尔梅罗教室，甚至尝试拦截圣遗物失窃并改变登车格局。",
    },
    {
        "id": "rz_semi_s2_boarding",
        "short": "雾夜登车前",
        "sub": "Day 1 深夜",
        "label": "魔眼搜集列车 · 自由登车调查（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "rail_zeppelin_platform",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "案件尚未爆发，有机会提前结识特丽莎、奥尔加玛丽与狮子劫，甚至改写首起密室凶案。",
    },
    {
        "id": "rz_semi_s3_einnashe_stop",
        "short": "艾因纳什停靠",
        "sub": "Day 4 深夜",
        "label": "异常停靠 · 艾因纳什之森前夜（第 4 日深夜）",
        "glo_day": 4,
        "day": 4,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "default_location": "forest_of_einnashe_station",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "列车骤然停靠血雾森林废弃站台，敌我势力暗流即将正面决裂。",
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
        "notes": [
            "本世界为 2003 年魔眼搜集列车魔术推理篇，无正规七骑圣杯战争与令咒系统。",
            "列车上的不明假面强者属于幕后伪仪式特异存在，未揭露前严禁剧透真名与职阶。",
        ],
    }


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    ctx.state["command_seals"] = 0
    bs = ctx.state.get("body_status") or {}
    if ctx.player_master_id and isinstance(bs.get(ctx.player_master_id), dict):
        bs[ctx.player_master_id]["right_arm"] = "完好"
    ctx.war_roster["factions"] = {
        "el_melloi_party": ["lord_el_melloi_ii", "gray", "melvin_weins", "yvette_l_lehrman", "reines_el_melloi"],
        "astromancy_guests": ["olga_marie_young", "trisha_fellows"],
        "independents_and_law": ["kairi_shishigou", "hishiri_adashino", "karabo_frampton", "rail_zeppelin_manager"],
        "hidden_conspiracy": ["doctor_heartless", "hephaestion_faker"],
    }
    ctx.set_actor_goal(
        "doctor_heartless",
        long_term_goal="重现超越现代血统桎梏的神代魔术体系，向腐朽的时钟塔完成宏大反击",
        dynamic_goal="隐匿在隐藏车厢与拍卖宾客之中，借连环异变掩护伪仪式共鸣并观察二世入局",
        goal_stage="observing",
        wake_flags=["vault_breached", "forest_bleed_early", "faker_defeated"],
        wake_weight=0.82,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "hephaestion_faker",
        long_term_goal="作为无名之影贯彻与征服王相关的执念，拒绝被任何伪物轻易定义",
        dynamic_goal="潜伏在车顶与隐藏车厢外围，阻拦逼近伪仪式真相的调查者并试探二世的器量",
        goal_stage="observing",
        wake_flags=["faker_warned", "heartless_dead", "forest_bleed_early"],
        wake_weight=0.88,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "hishiri_adashino",
        long_term_goal="借法政科职权清扫时钟塔祸端并确保自己始终掌握棋局主动权",
        dynamic_goal="在各节车厢间保持微笑监听暗流，择机与埃尔梅罗二世或玩家进行情报交易",
        goal_stage="observing",
        wake_flags=["vault_breached", "adashino_contacted"],
        wake_weight=0.72,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "lord_el_melloi_ii",
        long_term_goal="重振埃尔梅罗派并追寻十年前冬木战友的背影，护住学生平安成长",
        dynamic_goal="追回被盗圣遗物，遵守列车禁武铁律逐节查证连环密室凶案与隐藏车厢线索",
        goal_stage="investigating",
        wake_flags=["trisha_dead", "trisha_saved", "vault_breached"],
        wake_weight=0.95,
        wake_on_high_divergence=True,
    )
    ctx.add_note("《魔眼搜集列车 · Rail Zeppelin》无正规圣杯与令咒体系，已初始化埃尔梅罗派 / 天体科 / 法政科与自由佣兵 / 幕后暗线阵营态。")


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        flags = {
            "trisha_fellows": ("trisha_dead", "特丽莎·费洛斯退场，奥尔加玛丽深受打击，列车经理下令限期破案。"),
            "doctor_heartless": ("heartless_dead", "哈特雷斯博士退场，隐藏车厢的伪仪式失去中枢操控而骤然停摆。"),
            "hephaestion_faker": ("faker_defeated", "假面从者 Faker 灵基消散，车顶呼啸的暗紫雷云随之平息。"),
            "karabo_frampton": ("karabo_dead", "卡拉博·弗兰普顿退场，过去视证言中断，局势迷雾加深。"),
        }
        if dead_id in flags:
            fl, note = flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
