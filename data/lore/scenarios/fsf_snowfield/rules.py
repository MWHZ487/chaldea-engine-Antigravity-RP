"""
雪原双重圣杯战争（fsf_snowfield）专属规则插件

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


CANON_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'fsf_canon_day1',
  'short': '第一夜',
  'sub': '2009 黄昏',
  'label': '双重战争开幕 · 雪原市第一夜',
  'glo_day': 1,
  'day': 1,
  'time_slot': '黄昏',
  'glo_hour': 18,
  'hour': 18,
  'default_location': 'snowfield_central',
  'locked_classes': [],
  'open_classes': [],
  'allow_summon': False,
  'note': '保留完整伪/真双重战争阵营，以局外变量切入雪原市。'}]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'fsf_semi_s1_prep',
  'short': '伪战争前夜',
  'sub': '全席开放',
  'label': '伪圣杯系统启动前夜（Day -5）',
  'glo_day': -5,
  'day': -5,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'locked_classes': [],
  'open_classes': ['Saber',
                   'Archer',
                   'Lancer',
                   'Rider',
                   'Caster',
                   'Assassin',
                   'Berserker',
                   'Avenger'],
  'allow_summon': True,
  'note': '双重圣杯战争允许额外职阶扭曲，全席位开放。'},
 {'id': 'fsf_semi_s2_canyon',
  'short': '溪谷打招呼后',
  'sub': '保留双王',
  'label': '英雄王与恩奇都重逢之后（Day 2）',
  'glo_day': 2,
  'day': 2,
  'time_slot': '午后',
  'glo_hour': 14,
  'hour': 14,
  'locked_classes': ['Archer', 'Lancer'],
  'open_classes': ['Saber', 'Rider', 'Caster', 'Assassin', 'Berserker', 'Avenger'],
  'allow_summon': True,
  'note': '吉尔伽美什与恩奇都已现界，争夺其余伪/真席位。'},
 {'id': 'fsf_semi_s3_fog',
  'short': '白雾封城',
  'sub': '中局切入',
  'label': '苍白骑士封锁雪原市之夜（Day 5）',
  'glo_day': 5,
  'day': 5,
  'time_slot': '深夜',
  'glo_hour': 23,
  'hour': 23,
  'locked_classes': ['Saber', 'Archer', 'Lancer', 'Rider'],
  'open_classes': ['Caster', 'Assassin', 'Berserker', 'Avenger'],
  'allow_summon': True,
  'note': '雪原市已与外界失联，在封闭战局中突入暗流。'}]

MASTER_SUMMON_PROFILES: dict[str, dict[str, Any]] = {
    'ayaka_sajyou_fsf': {'name': '绫香·沙条', 'default_class': 'Saber', 'default_servant': 'richard_i', 'location': 'snowfield_central', 'has_relic': True, 'tags': ['善良', '骑士', '亚瑟', '秩序'], 'note': '因果不明的五枚令咒契约'},
    'tine_chelc': {'name': '缇妮·契尔克', 'default_class': 'Archer', 'default_servant': 'gilgamesh', 'location': 'crystal_tower', 'has_relic': True, 'tags': ['王', '古神', '乌鲁克', '天'], 'note': '契尔克一族年轻族长'},
    'silver_wolf': {'name': '银狼', 'default_class': 'Lancer', 'default_servant': 'enkidu', 'location': 'desert_outskirts', 'has_relic': False, 'tags': ['野兽', '荒漠', '忠诚', '大地'], 'note': '逃出实验室的合成狼'},
    'tsubaki_kuruoka': {'name': '缲丘椿', 'default_class': 'Rider', 'default_servant': 'pale_rider', 'location': 'central_hospital', 'has_relic': False, 'tags': ['孤独', '梦境', '少女', '守护'], 'note': '梦境精神体无意识召唤'},
    'orlando_reeve': {'name': '奥兰德·利夫', 'default_class': 'Caster', 'default_servant': 'dumas', 'location': 'snowfield_police', 'has_relic': True, 'tags': ['警官', '秩序', '工匠', '作家'], 'note': '雪原市警察局长'},
    'jester_karture': {'name': '捷斯塔·卡托雷', 'default_class': 'Assassin', 'default_servant': 'zealot', 'location': 'snowfield_central', 'has_relic': False, 'tags': ['死徒', '混沌', '暗杀', '信仰'], 'note': '潜入雪原的多心脏死徒'},
    'flat_escardos': {'name': '费拉特·厄斯克德司', 'default_class': 'Berserker', 'default_servant': 'jack_the_ripper_berserker', 'location': 'snowfield_central', 'has_relic': False, 'tags': ['天才', '狂化', '混沌', '好奇'], 'note': '无意间引发的魔力召唤'},
    'sigma': {'name': '西格玛', 'default_class': 'Watcher', 'default_servant': 'watcher', 'location': 'swamp_cabin', 'has_relic': False, 'tags': ['佣兵', '试炼', '中立', '冷酷'], 'note': '被 Watcher 试炼选中的佣兵'},
    'bazdilot_cordelion': {'name': '巴兹迪洛特·科德利昂', 'default_class': 'Avenger', 'default_servant': 'alcides', 'location': 'snowfield_canyon', 'has_relic': True, 'tags': ['黑手党', '复仇', '恶', '冷酷'], 'note': '以黑泥强行污染赫拉克勒斯的枭雄'},
    'doris_lusendra': {'name': '多里斯·卢森德拉', 'default_class': 'Rider', 'default_servant': 'hippolyta', 'location': 'desert_outskirts', 'has_relic': True, 'tags': ['骑士', '荣耀', '希腊', '守护'], 'note': '真Rider希波吕忒御主'},
    'faldeus_dioland': {'name': '法尔迪乌斯·迪奥兰德', 'default_class': 'Assassin', 'default_servant': 'true_assassin_fsf', 'location': 'snowfield_police', 'has_relic': True, 'tags': ['情报', '暗杀', '国家', '理性'], 'note': '双重圣杯战争幕后操控者'},
    'haruri_borzak': {'name': '哈露莉·波尔扎克', 'default_class': 'Berserker', 'default_servant': 'humbaba', 'location': 'ishtar_temple', 'has_relic': True, 'tags': ['复仇', '野性', '狂化', '森林'], 'note': '真Berserker芬巴巴御主'},
}

EXTRA_NON_SLOT_IDS: list[str] = ['watcher', 'alcides', 'hippolyta', 'francesca_prelati', 'true_assassin_fsf', 'humbaba']


def get_summon_rules(ctx: dict[str, Any] | None = None) -> dict[str, Any]:
    ctx = ctx or {}
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    sandbox_sw = dict(ctx.get("sandbox_switches") or {})
    if mode == "STRICT":
        return {
            "scenario_id": "fsf_snowfield",
            "worldline_mode": mode,
            "allow_summon_in_genesis": False,
            "allow_extra_classes": True,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "entry_points": CANON_ENTRY_POINTS,
            "default_entry_point": CANON_ENTRY_POINTS[0]["id"],
            "note": "雪原双重圣杯战争原著模式：保留完整原作席位，创世阶段不抽卡占槽。",
        }
    if mode == "SANDBOX":
        return {
            "scenario_id": "fsf_snowfield",
            "worldline_mode": mode,
            "allow_summon_in_genesis": True,
            "allow_extra_classes": bool(sandbox_sw.get("allow_extra_classes", True)),
            "allow_fgo_pool": bool(sandbox_sw.get("allow_fgo_pool", True)),
            "allow_duplicate_class": bool(sandbox_sw.get("allow_duplicate_class", False)),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
            "note": "雪原双重圣杯战争自由沙盒模式：开放 Extra / FGO 池与自定义开关。",
        }
    return {
        "scenario_id": "fsf_snowfield",
        "worldline_mode": "LOOSE",
        "allow_summon_in_genesis": True,
        "allow_extra_classes": True,
        "allow_fgo_pool": False,
        "allow_duplicate_class": False,
        "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
        "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
        "note": "雪原双重圣杯战争半沙盒模式：支持多时间锚点切入与席位替换。",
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
    # 双重圣杯战争允许 Extra 职阶，不硬禁日本/东亚英灵；无触媒 Assassin 规则由引擎统一处理
    return out


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> dict[str, Any]:
    if EXTRA_NON_SLOT_IDS:
        wr = ctx.state.setdefault("war_roster", {})
        wr["extra_non_slot_servants"] = list(EXTRA_NON_SLOT_IDS)
    return {"ok": True, "scenario_id": "fsf_snowfield"}


def on_turn_event(event_type: str, payload: dict[str, Any] | None = None, **kwargs: Any) -> dict[str, Any]:
    return {"ok": True, "scenario_id": "fsf_snowfield", "event_type": event_type}
