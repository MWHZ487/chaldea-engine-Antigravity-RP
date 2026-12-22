"""
圣杯大战 · 图利法斯（fapo_trifas）专属规则插件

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


CANON_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'fapo_canon_start',
  'short': '大战开幕',
  'sub': '红黑十四骑',
  'label': '圣杯大战开幕夜（Day 1 深夜）',
  'glo_day': 1,
  'day': 1,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'default_location': 'trifas_town',
  'locked_classes': [],
  'open_classes': [],
  'allow_summon': False,
  'note': '完整红黑七对七阵营与 Ruler 贞德现界。'}]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [{'id': 'fapo_semi_s1_prep',
  'short': '开战前夜',
  'sub': '自由插位',
  'label': '千界树仪式启动前夜（Day -5）',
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
                   'Ruler'],
  'allow_summon': True,
  'note': '自由切入红/黑阵营或独立第三方席位。'},
 {'id': 'fapo_semi_s2_sieg',
  'short': '齐格出逃后',
  'sub': '城堡动荡',
  'label': '齐格获得龙心后（Day 3）',
  'glo_day': 3,
  'day': 3,
  'time_slot': '黄昏',
  'glo_hour': 18,
  'hour': 18,
  'locked_classes': ['Rider', 'Ruler'],
  'open_classes': ['Saber', 'Archer', 'Lancer', 'Caster', 'Assassin', 'Berserker'],
  'allow_summon': True,
  'note': '黑方 Saber 席位刚空出，战局急转直下。'},
 {'id': 'fapo_semi_s3_gardens',
  'short': '空中庭园升空',
  'sub': '终局总攻',
  'label': '空中庭园决战前夕（Day 9）',
  'glo_day': 9,
  'day': 9,
  'time_slot': '深夜',
  'glo_hour': 22,
  'hour': 22,
  'locked_classes': ['Ruler', 'Lancer', 'Assassin'],
  'open_classes': ['Saber', 'Archer', 'Rider', 'Caster', 'Berserker'],
  'allow_summon': True,
  'note': '联军集结准备强攻浮空要塞。'}]

MASTER_SUMMON_PROFILES: dict[str, dict[str, Any]] = {
    'shishigou_kairi': {
        'name': '狮子劫界离',
        'default_class': 'Saber',
        'default_servant': 'mordred',
        'location': 'trifas_town',
        'has_relic': True,
        'tags': ['叛逆', '骑士', '圆桌', '佣兵'],
        'note': '红方独行佣兵魔术师',
    },
    'darnic': {
        'name': '达尼克',
        'default_class': 'Lancer',
        'default_servant': 'vlad_iii',
        'location': 'yggdmillennia_castle',
        'has_relic': True,
        'tags': ['千界树', '罗马尼亚', '王', '吸血'],
        'note': '黑方首领，率领千界树脱离时钟塔',
    },
    'fiore': {
        'name': '菲奥蕾',
        'default_class': 'Archer',
        'default_servant': 'chiron',
        'location': 'yggdmillennia_castle',
        'has_relic': True,
        'tags': ['贤者', '希腊', '秩序', '善良'],
        'note': '黑方精神领袖',
    },
    'caules': {
        'name': '考列斯',
        'default_class': 'Berserker',
        'default_servant': 'frankenstein',
        'location': 'yggdmillennia_castle',
        'has_relic': True,
        'tags': ['人造人', '善良', '雷电', '守护'],
        'note': '菲奥蕾之弟',
    },
    'amakusa_shirou': {
        'name': '天草四郎时贞',
        'default_class': 'Assassin',
        'default_servant': 'semiramis',
        'location': 'trifas_church',
        'has_relic': True,
        'tags': ['教会', '救济', '第三魔法', '毒'],
        'note': '以监督官之身暗中主导红方与空中庭园',
    },
}

EXTRA_NON_SLOT_IDS: list[str] = ['jeanne_darc', 'amakusa_shirou']


def get_summon_rules(ctx: dict[str, Any] | None = None) -> dict[str, Any]:
    ctx = ctx or {}
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    sandbox_sw = dict(ctx.get("sandbox_switches") or {})
    if mode == "STRICT":
        return {
            "scenario_id": "fapo_trifas",
            "worldline_mode": mode,
            "allow_summon_in_genesis": False,
            "allow_extra_classes": True,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "entry_points": CANON_ENTRY_POINTS,
            "default_entry_point": CANON_ENTRY_POINTS[0]["id"],
            "note": "圣杯大战 · 图利法斯原著模式：保留完整原作席位，创世阶段不抽卡占槽。",
        }
    if mode == "SANDBOX":
        return {
            "scenario_id": "fapo_trifas",
            "worldline_mode": mode,
            "allow_summon_in_genesis": True,
            "allow_extra_classes": bool(sandbox_sw.get("allow_extra_classes", True)),
            "allow_fgo_pool": bool(sandbox_sw.get("allow_fgo_pool", True)),
            "allow_duplicate_class": bool(sandbox_sw.get("allow_duplicate_class", False)),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
            "note": "圣杯大战 · 图利法斯自由沙盒模式：开放 Extra / FGO 池与自定义开关。",
        }
    return {
        "scenario_id": "fapo_trifas",
        "worldline_mode": "LOOSE",
        "allow_summon_in_genesis": True,
        "allow_extra_classes": True,
        "allow_fgo_pool": False,
        "allow_duplicate_class": False,
        "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
        "default_entry_point": SEMI_SANDBOX_ENTRY_POINTS[0]["id"],
        "note": "圣杯大战 · 图利法斯半沙盒模式：支持多时间锚点切入与席位替换。",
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
    if not True:
        allowed = set(sdk.CANONICAL_SEVEN_CLASSES)
        out = [c for c in out if sdk.normalize_class_name(c.get("class_name")) in allowed]
    return out


def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> dict[str, Any]:
    if EXTRA_NON_SLOT_IDS:
        wr = ctx.state.setdefault("war_roster", {})
        wr["extra_non_slot_servants"] = list(EXTRA_NON_SLOT_IDS)
    return {"ok": True, "scenario_id": "fapo_trifas"}


def on_turn_event(event_type: str, payload: dict[str, Any] | None = None, **kwargs: Any) -> dict[str, Any]:
    return {"ok": True, "scenario_id": "fapo_trifas", "event_type": event_type}
