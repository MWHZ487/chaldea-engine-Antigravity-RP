"""
月姬（原版）· 三咲町（tsukihime_misaki）专属规则插件

无圣杯战争 / 无从者召唤体系。
- STRICT / LOOSE / SANDBOX 均禁用创世抽卡与令咒，专注吸血鬼猎杀、退魔血脉与表里双线真相；
- settle_genesis_roster 初始化远野邸、埋葬机关与死徒阵营态势及幕后黑手休眠/唤醒目标；
- on_turn_event 维护关键人物退场与异变世界旗标（nero_chaos_dead / roa_dead / satsuki_turned 等）。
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
        "id": "tm_canon_return",
        "short": "玻璃之月归家",
        "sub": "Day 0 黄昏",
        "label": "玻璃之月 · 远野志贵归家之夜（序幕前夜）",
        "glo_day": 0,
        "day": 0,
        "time_slot": "黄昏",
        "glo_hour": 17,
        "hour": 17,
        "default_location": "tohno_mansion",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "本世界无圣杯战争与从者召唤。远野志贵刚返回远野邸，三咲暗巷的连环吸血案悄然逼近。",
    },
    {
        "id": "tm_canon_moon_pact",
        "short": "月下初遇",
        "sub": "Day 2 深夜",
        "label": "满月暗巷 · 猎人与真祖的契约（第 2 日深夜）",
        "glo_day": 2,
        "day": 2,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "default_location": "misaki_alley",
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "十七分割事件余波未平，三咲町正处于黑之兽尼禄即将登场的危局前夕。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "tm_semi_s1_week_prior",
        "short": "血案前一周",
        "sub": "潜伏调查期",
        "label": "暴风雨前 · 死徒潜入三咲前夕（前 7 日）",
        "glo_day": -7,
        "day": -7,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "连环吸血事件尚未全面爆发，远野邸与教会眼线均处于平静表象下，适合提前调查与结交关键角色。",
    },
    {
        "id": "tm_semi_s2_eve",
        "short": "归家当夜",
        "sub": "Day 0 深夜",
        "label": "玻璃之月 · 夜色异动初显（序幕前夜）",
        "glo_day": 0,
        "day": 0,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "满月高悬三咲，暗巷已传来零星血腥怪谈，各股超自然势力陆续落位。",
    },
    {
        "id": "tm_semi_s3_mid_war",
        "short": "猎杀白热期",
        "sub": "Day 5 深夜",
        "label": "苍色轨迹 · 三咲夜战升温（第 5 日深夜）",
        "glo_day": 5,
        "day": 5,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "allow_summon": False,
        "locked_classes": [],
        "open_classes": [],
        "note": "教会、真祖、死徒与远野家表里暗流全面交织，可直接切入夜战漩涡。",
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
        "notes": ["本世界无圣杯战争与英灵召唤，无令咒系统；核心为直死之魔眼、真祖、死徒与埋葬机关。"],
    }


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    ctx.state["command_seals"] = 0
    bs = ctx.state.get("body_status") or {}
    if ctx.player_master_id and isinstance(bs.get(ctx.player_master_id), dict):
        bs[ctx.player_master_id]["right_arm"] = "完好"
    ctx.war_roster["factions"] = {
        "tohno_estate": ["tohno_shiki", "tohno_akiha", "hisui", "kohaku"],
        "true_ancestor": ["arcueid"],
        "holy_church": ["ciel"],
        "dead_apostles": ["nero_chaos", "roa", "tohno_shiki_roa"],
    }
    ctx.set_actor_goal(
        "kohaku",
        long_term_goal="向远野家与当年施害者完成彻底而悄无声息的复仇，并护住妹妹翡翠",
        dynamic_goal="维持温婉明媚的女仆假面打理远野邸与药物，冷眼静待复仇时机",
        goal_stage="observing",
        wake_flags=["tohno_secret_exposed", "akiha_inverted", "hisui_endangered"],
        wake_weight=0.55,
        wake_on_high_divergence=True,
    )
    ctx.set_actor_goal(
        "roa",
        long_term_goal="以转生蛇骸追逐并夺回对爱尔奎特的永恒执念",
        dynamic_goal="潜伏暗处等待宿主与远野血脉失控裂隙，操纵三咲夜色吸血骚乱",
        goal_stage="observing",
        wake_flags=["nero_chaos_dead", "shiki_roa_awakened", "arcueid_weakened"],
        wake_weight=0.75,
        wake_on_high_divergence=True,
    )
    ctx.add_note("《月姬（原版）》无圣杯与令咒体系，已初始化远野邸 / 真祖 / 埋葬机关 / 死徒四方势力态。")


def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        flags = {
            "nero_chaos": ("nero_chaos_dead", "黑之兽尼禄·卡奥斯已消散，三咲暗巷的兽群异变平息。"),
            "roa": ("roa_dead", "蛇之转生者罗亚本局被彻底讨灭。"),
            "tohno_shiki_roa": ("shiki_roa_eliminated", "远野四季退场，远野家血统阴影剧烈震荡。"),
            "yumizuka_satsuki": ("satsuki_dead", "弓冢五月陨落，月下悲剧已然不可逆转。"),
            "arcueid": ("arcueid_weakened", "真祖公主遭受重创，三咲夜空的压迫感发生诡异扭曲。"),
        }
        if dead_id in flags:
            fl, note = flags[dead_id]
            ctx.add_flag(fl)
            ctx.add_note(note)
