"""
魔法使之夜 · 三咲町（mahoyo_misaki）专属规则插件

无圣杯战争 / 无从者召唤体系（1989 年秋三咲町 · 久远寺洋馆 · 歪芯灵脉 · 第五魔法）。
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
        "id": "mahoyo_canon_mansion_night",
        "short": "洋馆初遇夜",
        "sub": "Day 1 深夜",
        "label": "相遇之夜 · 误入坡道上的洋馆（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "kuonji_manor",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "本世界无圣杯战争与从者召唤。1989 年秋夜的三咲町，久远寺洋馆窗后正映出两道年轻魔女与误入者的身影。",
    },
    {
        "id": "mahoyo_canon_touko_return",
        "short": "伤痛赤色归来",
        "sub": "Day 9 黄昏",
        "label": "苍崎橙子的归来 · 坂道暗影（第 9 日黄昏）",
        "glo_day": 9,
        "day": 9,
        "time_slot": "黄昏",
        "glo_hour": 17,
        "hour": 17,
        "default_location": "misaki_slope_street",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "离家多时的长姐已踏回三咲町，金色巨狼与古老童话使魔的对决即将点燃旧游乐园。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "mahoyo_semi_s1_autumn_calm",
        "short": "入秋日常期",
        "sub": "前 5 日",
        "label": "1989 秋日 · 三咲风平浪静前夕（前 5 日）",
        "glo_day": -5,
        "day": -5,
        "time_slot": "黄昏",
        "glo_hour": 16,
        "hour": 16,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "山村少年初抵三咲，洋馆与合田教会各自维持宁静日常，适合自由探索城镇与结识两位魔女。",
    },
    {
        "id": "mahoyo_semi_s2_leyline_stir",
        "short": "灵脉初躁",
        "sub": "Day 5 午后",
        "label": "歪芯灵脉 · 教会茶会与远客警兆（第 5 日午后）",
        "glo_day": 5,
        "day": 5,
        "time_slot": "午后",
        "glo_hour": 15,
        "hour": 15,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "森林深处的三咲灵脉开始轻微震荡，未知的强大使魔气息正逼近小镇边缘。",
    },
    {
        "id": "mahoyo_semi_s3_park_eve",
        "short": "游乐园决战前",
        "sub": "Day 11 深夜",
        "label": "魔法使之夜前夕 · 旧游乐园封锁（第 11 日深夜）",
        "glo_day": 11,
        "day": 11,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "姐妹继承之战已一触即发，废弃游乐园上空的魔力密度攀升至危险顶点。",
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
        "notes": ["本世界无圣杯战争与英灵召唤，无令咒系统；核心为现代魔术子弹、童话使魔、黄金狼人与第五魔法。"],
    }


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    ctx.state["command_seals"] = 0
    bs = ctx.state.get("body_status") or {}
    if ctx.player_master_id and isinstance(bs.get(ctx.player_master_id), dict):
        bs[ctx.player_master_id]["right_arm"] = "完好"
    ctx.war_roster["factions"] = {
        "kuonji_manor": ["aozaki_aoko", "kuonji_alice", "shizuki_soujuurou"],
        "touko_return": ["aozaki_touko_1989", "lugh_beowulf"],
        "goda_church": ["fumizuka_eiri", "suuse_yuika", "suuse_ritsuka"],
        "misaki_daily": ["kumari_kojika", "tsukiji_tobimaru", "kinomi_housuke"],
    }
    ctx.set_actor_goal(
        "aozaki_touko_1989",
        long_term_goal="夺回三咲灵脉与苍崎家魔法继承权，向妹妹证明自身才是真正的苍崎长女",
        dynamic_goal="暗中调遣鲁格·贝奥武夫侦察三咲歪芯灵脉与久远寺洋馆，择机向青子宣战",
        goal_stage="observing",
        wake_flags=["leyline_tremor_active", "beowulf_exposed"],
        wake_weight=0.75,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "aozaki_tsuna",
        long_term_goal="静观苍崎姐妹继承之战结果，确保第五魔法不失传",
        dynamic_goal="隐居深山冷眼旁观三咲异动，绝不轻易亲自插手",
        goal_stage="observing",
        wake_flags=["fifth_magic_awakened"],
        wake_weight=0.45,
        wake_on_high_divergence=True,
    )
    ctx.add_note("《魔法使之夜 · 三咲町》无圣杯与令咒体系，已初始化久远寺洋馆 / 橙子与金狼 / 合田教会 / 三咲日常阵营态。")


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        flags = {
            "aozaki_touko_1989": ("touko_1989_defeated", "苍崎橙子的当前素体退场，三咲继承争端暂时进入诡异寂静。"),
            "lugh_beowulf": ("beowulf_defeated", "金色狼人撤退或败北，笼罩三咲森林的兽性压迫骤减。"),
            "kuonji_alice": ("alice_incapacitated", "有珠失能，久远寺洋馆的童话结界出现危险裂隙。"),
        }
        if dead_id in flags:
            fl, note = flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
