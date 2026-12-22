"""
第二次东京圣杯战争（fproto_1999）专属规则插件

通过 engine/server/scenario_sdk.py 动态挂载，支持：
- 三模式（STRICT 原著 / LOOSE 半沙盒 3 锚点 / SANDBOX 自由沙盒）；
- 御主模式 & 从者模式（get_master_summon_profiles + 圣遗物感知席位结算）；
- 不硬禁东方英灵，Assassin 哈桑铁律仅作用于无触媒召唤。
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


CANON_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'p99_canon_day1',
  'short': '1999重逢',
  'sub': '第二次战争',
  'label': '袭击与重逢之夜（Day 1 深夜）',
  'glo_day': 1,
  'day': 1,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'default_location': 'tokyo_1999_downtown',
  'locked_classes': [],
  'open_classes': [],
  'allow_summon': False,
  'note': '保留完整1999主线与黑化爱歌幕后威胁。'}]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'p99_semi_s1_prep',
  'short': '开战前夜',
  'sub': '全七席开放',
  'label': '第二次仪式开启前夜（Day -5）',
  'glo_day': -5,
  'day': -5,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'locked_classes': [],
  'open_classes': ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '全七席开放，自由介入被黑泥笼罩的东京。'},
 {'id': 'p99_semi_s2_mid',
  'short': '圣剑战前夜',
  'sub': '锁剑弓',
  'label': '东京湾决战前夜（Day 5）',
  'glo_day': 5,
  'day': 5,
  'time_slot': '黄昏',
  'glo_hour': 18,
  'hour': 18,
  'locked_classes': ['Saber', 'Archer'],
  'open_classes': ['Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '剑弓两大强骑已展开对峙。'},
 {'id': 'p99_semi_s3_end',
  'short': '黑化现世',
  'sub': '终局切入',
  'label': '大圣杯深渊震荡之夜（Day 11）',
  'glo_day': 11,
  'day': 11,
  'time_slot': '深夜',
  'glo_hour': 23,
  'hour': 23,
  'locked_classes': ['Saber', 'Lancer', 'Berserker'],
  'open_classes': ['Archer', 'Rider', 'Caster', 'Assassin'],
  'allow_summon': True,
  'note': '黑化爱歌即将现身，在终局前介入。'}]

MASTER_SUMMON_PROFILES: dict[str, dict[str, Any]] = {
    'sajyou_ayaka': {
        'name': '沙条绫香',
        'default_class': 'Saber',
        'default_servant': 'arthur_pendragon',
        'location': 'sajyou_home_1999',
        'has_relic': True,
        'tags': ['誓言', '骑士', '善良', '守护'],
        'note': '背负八年誓约的次女',
    },
    'reikan_misaya': {
        'name': '玲珑馆美沙夜',
        'default_class': 'Lancer',
        'default_servant': 'cu_chulainn_proto',
        'location': 'reikan_ruin',
        'has_relic': True,
        'tags': ['诅咒', '凯尔特', '枪兵'],
        'note': '智天使御主',
    },
    'sancraid_phahn': {
        'name': '桑格雷德·法恩',
        'default_class': 'Berserker',
        'default_servant': 'heracles_proto',
        'location': 'industrial_factory',
        'has_relic': True,
        'tags': ['秩序', '狂战', '监视', '代行'],
        'note': '第一阶御主兼监视者',
    },
}

EXTRA_NON_SLOT_IDS: list[str] = []


def get_summon_rules(ctx: dict[str, Any] | None = None) -> dict[str, Any]:
    ctx = ctx or {}
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    sandbox_sw = dict(ctx.get("sandbox_switches") or {})
    if mode == "STRICT":
        return {
            "scenario_id": "fproto_1999",
            "worldline_mode": mode,
            "allow_summon_in_genesis": False,
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "entry_points": CANON_ENTRY_POINTS,
            "default_entry_point": CANON_ENTRY_POINTS[0]["id"],
            "note": "第二次东京圣杯战争原著模式：保留完整原作席位，创世阶段不抽卡占槽。",
        }
    if mode == "SANDBOX":
        return {
            "scenario_id": "fproto_1999",
            "worldline_mode": mode,
            "allow_summon_in_genesis": True,
            "allow_extra_classes": bool(sandbox_sw.get("allow_extra_classes", True)),
            "allow_fgo_pool": bool(sandbox_sw.get("allow_fgo_pool", True)),
            "allow_duplicate_class": bool(sandbox_sw.get("allow_duplicate_class", False)),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
            "note": "第二次东京圣杯战争自由沙盒模式：开放 Extra / FGO 池与自定义开关。",
        }
    return {
        "scenario_id": "fproto_1999",
        "worldline_mode": "LOOSE",
        "allow_summon_in_genesis": True,
        "allow_extra_classes": False,
        "allow_fgo_pool": False,
        "allow_duplicate_class": False,
        "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
        "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
        "note": "第二次东京圣杯战争半沙盒模式：支持多时间锚点切入与席位替换。",
    }


def get_master_summon_profiles(ctx: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for mid, meta in MASTER_SUMMON_PROFILES.items():
        row = dict(meta)
        row["master_id"] = mid
        row.setdefault("display_name", row.get("name") or mid)
        row.setdefault("affinity_traits", list(row.get("tags") or []))
        row.setdefault("is_available", True)
        out.append(row)
    return out


def filter_candidates(candidates: list[dict[str, Any]], ctx: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    ctx = ctx or {}
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    if mode == "SANDBOX":
        return list(candidates)
    out = list(candidates)
    # 不硬禁日本/东亚英灵；仅在严格无触媒时对常规池做温和筛选
    if not False:
        allowed = set(sdk.CANONICAL_SEVEN_CLASSES)
        out = [c for c in out if sdk.normalize_class_name(c.get("class_name")) in allowed]
    return out


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> dict[str, Any]:
    if EXTRA_NON_SLOT_IDS:
        wr = ctx.state.setdefault("war_roster", {})
        wr["extra_non_slot_servants"] = list(EXTRA_NON_SLOT_IDS)
    return {"ok": True, "scenario_id": "fproto_1999"}


def on_turn_event(event_type: str, payload: dict[str, Any] | None = None, **kwargs: Any) -> dict[str, Any]:
    return {"ok": True, "scenario_id": "fproto_1999", "event_type": event_type}
