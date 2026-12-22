"""
月姬 R · 总耶市（tsukihime_remake）专属规则插件

无圣杯战争 / 无从者召唤体系（2014 大都市总耶市 + 死徒第十九祖弗洛夫 + 圣堂教会双代行者与马里奥）。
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
        "id": "tmr_canon_return",
        "short": "苍蓝满月归家",
        "sub": "Day 1 深夜",
        "label": "玻璃之月 · 总耶市远野邸归家（第 1 日深夜）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "tohno_mansion_souya",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "本世界无圣杯战争与从者召唤。2014 年大都市总耶市灯火通明，冰冷的死徒气息已悄然潜伏地下。",
    },
    {
        "id": "tmr_canon_vlov_hunt",
        "short": "冻土猎夜",
        "sub": "Day 5 深夜",
        "label": "绝海冻土 · 百货地下讨伐战前夕（第 5 日深夜）",
        "glo_day": 5,
        "day": 5,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "default_location": "underground_mall",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "异常寒霜正在总耶市地下商业空间蔓延，真祖、代行者与外来观察者即将正面交锋。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "tmr_semi_s1_pre_arrival",
        "short": "死徒潜入前",
        "sub": "前 7 日",
        "label": "霓虹暗流 · 教会与死徒抵总耶前夕（前 7 日）",
        "glo_day": -7,
        "day": -7,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "总耶市表侧依然繁华喧嚣，连环吸血与异常寒潮尚未爆发，适合提前建立情报网与结交阵营。",
    },
    {
        "id": "tmr_semi_s2_first_night",
        "short": "总耶初夜",
        "sub": "Day 1 黄昏",
        "label": "蓝月高悬 · 总耶北口异样初显（第 1 日黄昏）",
        "glo_day": 1,
        "day": 1,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "都市黄昏下的校园与远野洋馆尚存平静，北口暗巷已出现令人不安的寒雾传闻。",
    },
    {
        "id": "tmr_semi_s3_after_vlov",
        "short": "冰火余波",
        "sub": "Day 6 午后",
        "label": "朱色残渣 · 教会全面介入期（第 6 日午后）",
        "glo_day": 6,
        "day": 6,
        "time_slot": "午后",
        "glo_hour": 14,
        "hour": 14,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "百货地下异变余波未平，代行者诺艾尔、希耶尔与代理司祭马里奥的暗线正式铺开。",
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
        "notes": ["本世界无圣杯战争与英灵召唤，无令咒系统；核心为直死之魔眼、原理血戒死徒与埋葬机关第七圣典。"],
    }


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    ctx.state["command_seals"] = 0
    bs = ctx.state.get("body_status") or {}
    if ctx.player_master_id and isinstance(bs.get(ctx.player_master_id), dict):
        bs[ctx.player_master_id]["right_arm"] = "完好"
    ctx.war_roster["factions"] = {
        "tohno_estate": ["tohno_shiki", "tohno_akiha", "hisui", "kohaku"],
        "true_ancestor": ["arcueid"],
        "holy_church_souya": ["ciel", "noel", "mario_gallo_bestino"],
        "dead_apostles": ["vlov_arkhangel", "tohno_shiki_roa"],
    }
    ctx.set_actor_goal(
        "mario_gallo_bestino",
        long_term_goal="维持圣堂教会总耶管区的神秘隐匿与肃清秩序，妥善收尾罗亚事件",
        dynamic_goal="以毒舌代理司祭身份在总耶教会统筹善后与情报网，冷眼衡量希耶尔与诺艾尔的偏执",
        goal_stage="observing",
        wake_flags=["vlov_dead", "noel_turned_or_dead", "souya_coverup_crisis"],
        wake_weight=0.70,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "noel",
        long_term_goal="摆脱昔日法国事件梦魇并向真祖与自己讨回扭曲的公道",
        dynamic_goal="伪装成温柔女教师接近校园与教会，压抑内心越演越烈的嫉妒与崩坏冲动",
        goal_stage="observing",
        wake_flags=["vlov_dead", "arcueid_weakened"],
        wake_weight=0.75,
        wake_on_high_divergence=True,
    )
    ctx.add_note("《月姬 R · 总耶市》无圣杯与令咒体系，已初始化远野邸 / 真祖 / 教会总耶支部 / 死徒阵营态。")


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        flags = {
            "vlov_arkhangel": ("vlov_dead", "第十九祖弗洛夫退场，总耶地下百货的异常冻土开始融化。"),
            "noel": ("noel_turned_or_dead", "诺艾尔退场，圣堂教会总耶小队失去关键代行者。"),
            "tohno_shiki_roa": ("shiki_roa_eliminated", "远野四季退场，总耶市罗亚转生线骤然断裂。"),
            "arcueid": ("arcueid_weakened", "真祖公主受创严重，总耶夜空的压抑光辉剧烈摇晃。"),
            "yumizuka_satsuki": ("satsuki_dead", "弓冢五月陨落，总耶暗夜留下一道无声悲痕。"),
        }
        if dead_id in flags:
            fl, note = flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
