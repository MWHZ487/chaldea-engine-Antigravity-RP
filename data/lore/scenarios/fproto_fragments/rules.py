"""
苍银的碎片 · 第一次东京圣杯战（fproto_fragments）专属规则插件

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


CANON_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'frag_canon_1991',
  'short': '1991初夜',
  'sub': '天使阶梯',
  'label': '第一次东京圣杯战争开幕（Day 1 深夜）',
  'glo_day': 1,
  'day': 1,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'default_location': 'tokyo_downtown',
  'locked_classes': [],
  'open_classes': [],
  'allow_summon': False,
  'note': '保留完整1991天使阶梯七骑阵营。'}]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'frag_semi_s1_prep',
  'short': '战争前夜',
  'sub': '全七席开放',
  'label': '天使阶梯启动前夜（Day -7）',
  'glo_day': -7,
  'day': -7,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'locked_classes': [],
  'open_classes': ['Saber', 'Archer', 'Lancer', 'Rider', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '七大天使位阶尚未完全锁定，可抢占任意职阶。'},
 {'id': 'frag_semi_s2_post_lancer',
  'short': '街头初战后',
  'sub': '仅锁剑枪',
  'label': '爱歌掌控局势初期（Day 4）',
  'glo_day': 4,
  'day': 4,
  'time_slot': '黄昏',
  'glo_hour': 18,
  'hour': 18,
  'locked_classes': ['Saber', 'Lancer'],
  'open_classes': ['Archer', 'Rider', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '爱歌与亚瑟已现界，争夺其余席位并抗衡炽天使。'},
 {'id': 'frag_semi_s3_bay',
  'short': '东京湾前夜',
  'sub': '终局决战',
  'label': '大神殿升起前夜（Day 10）',
  'glo_day': 10,
  'day': 10,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'locked_classes': ['Saber', 'Archer', 'Rider'],
  'open_classes': ['Lancer', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '三大强骑已集结东京湾，在终局风暴前切入。'}]

MASTER_SUMMON_PROFILES: dict[str, dict[str, Any]] = {'sajyou_manaka': {'name': '沙条爱歌',
                   'default_class': 'Saber',
                   'default_servant': 'arthur_pendragon',
                   'location': 'sajyou_mansion',
                   'has_relic': True,
                   'tags': ['根源', '王', '骑士', '秩序'],
                   'note': '第一阶炽天使御主'}}

EXTRA_NON_SLOT_IDS: list[str] = []


def get_summon_rules(ctx: dict[str, Any] | None = None) -> dict[str, Any]:
    ctx = ctx or {}
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    sandbox_sw = dict(ctx.get("sandbox_switches") or {})
    if mode == "STRICT":
        return {
            "scenario_id": "fproto_fragments",
            "worldline_mode": mode,
            "allow_summon_in_genesis": False,
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "entry_points": CANON_ENTRY_POINTS,
            "default_entry_point": CANON_ENTRY_POINTS[0]["id"],
            "note": "苍银的碎片 · 第一次东京圣杯战原著模式：保留完整原作席位，创世阶段不抽卡占槽。",
        }
    if mode == "SANDBOX":
        return {
            "scenario_id": "fproto_fragments",
            "worldline_mode": mode,
            "allow_summon_in_genesis": True,
            "allow_extra_classes": bool(sandbox_sw.get("allow_extra_classes", True)),
            "allow_fgo_pool": bool(sandbox_sw.get("allow_fgo_pool", True)),
            "allow_duplicate_class": bool(sandbox_sw.get("allow_duplicate_class", False)),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
            "note": "苍银的碎片 · 第一次东京圣杯战自由沙盒模式：开放 Extra / FGO 池与自定义开关。",
        }
    return {
        "scenario_id": "fproto_fragments",
        "worldline_mode": "LOOSE",
        "allow_summon_in_genesis": True,
        "allow_extra_classes": False,
        "allow_fgo_pool": False,
        "allow_duplicate_class": False,
        "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
        "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
        "note": "苍银的碎片 · 第一次东京圣杯战半沙盒模式：支持多时间锚点切入与席位替换。",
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
    return {"ok": True, "scenario_id": "fproto_fragments"}


def on_turn_event(event_type: str, payload: dict[str, Any] | None = None, **kwargs: Any) -> dict[str, Any]:
    return {"ok": True, "scenario_id": "fproto_fragments", "event_type": event_type}
