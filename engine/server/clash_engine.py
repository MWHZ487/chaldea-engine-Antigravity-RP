"""
Chaldea Engine · 态势区间交锋结算器（三档难度黑盒 · 零数值泄露）
- 基于双方灵格 tier + 概念/地形/战术词条 + 部位伤势减益 + 难度修正 + 轻度波动计算相对优势比 R
- 支持 STANDARD / HARDCORE / DESPAIR 三档硬差异：
  * STANDARD：标准态势裁决，仅 OVERWHELMING 致命，既有伤势不叠硬减益；
  * HARDCORE：核心部位伤势直接扣减战斗系数（双方皆生效），违背底线背叛惩罚加重，DOMINANCE+突袭/宝具可致死；
  * DESPAIR：重伤高额减益、玩家侧逆风压迫、高阶对魔力强抗令咒、DOMINANCE 致命战术直接致死。
- 接入令咒待命修正（boost / command / save）并参考从者 profile.json「对魔力」判定抵抗度
- 剥离全部内部数值，仅返回定性态势区间 band 与签发 clash_id
"""

from __future__ import annotations

import json
import random
import re
from pathlib import Path
from typing import Any

from state_store import (
    ASSET_DIR,
    DEFAULT_SESSION_ID,
    consume_command_seal_if_armed,
    get_session_dir,
    issue_clash,
    save_state,
)
from plot_anchor import is_lethal_verdict, try_survival_intervention

VFX_REGISTRY_PATH = Path(ASSET_DIR) / "vfx" / "registry.json"


def resolve_available_vfx(attacker: str, defender: str, tactic: str = "assault") -> dict[str, list[str]]:
    """
    按 asset/vfx/registry.json 为攻守双方匹配可用特效：
    - 仅当 tactic == "np_release"（真名解放/大招回合）时开放专属宝具 ID；
    - 普通交锋仅返回通用战斗/辅助模板，防止专属大招被当平砍滥用。
    """
    is_np = str(tactic or "").strip().lower() == "np_release"
    atk_ex: list[str] = []
    def_ex: list[str] = []
    gen_combat: list[str] = []
    gen_support: list[str] = []
    if VFX_REGISTRY_PATH.is_file():
        try:
            items = json.loads(VFX_REGISTRY_PATH.read_text(encoding="utf-8"))
        except Exception:
            items = []
        for item in items:
            if not isinstance(item, dict) or not item.get("vfx_id"):
                continue
            vid = str(item["vfx_id"])
            owners = {str(o).strip() for o in (item.get("owners") or []) if str(o).strip()}
            if owners:
                if is_np:
                    if attacker in owners:
                        atk_ex.append(vid)
                    if defender in owners:
                        def_ex.append(vid)
            elif item.get("generic") or not owners:
                if item.get("kind") == "support":
                    gen_support.append(vid)
                else:
                    gen_combat.append(vid)
    return {
        "attacker_exclusive": atk_ex,
        "defender_exclusive": def_ex,
        "generic_combat": gen_combat,
        "generic_support": gen_support,
    }


# 8 阶灵格基础值（对齐 SPEC.md，仅供黑盒内部比值使用，绝不回传）
TIER_BASE_POWER = {
    0: 15.0, 1: 40.0, 2: 75.0, 3: 110.0, 4: 160.0,
    5: 230.0, 6: 340.0, 7: 520.0, 8: 900.0,
}

# 常见概念/战术/地形修正上限（防止词条膨胀）
TACTIC_MULT = {
    "assault": 1.08,
    "counter": 1.05,
    "defend": 0.96,
    "evade": 0.94,
    "ambush": 1.15,
    "np_release": 1.28,
}

MAGIC_RESIST_RANK_PENALTY = {
    "EX": 0.25,
    "A": 0.18,
    "B": 0.12,
    "C": 0.06,
    "D": 0.02,
    "E": 0.0,
}

# 三档难度黑盒参数表（内部数值，绝不回传给导演或玩家）
DIFFICULTY_COMBAT_PROFILES: dict[str, dict[str, Any]] = {
    "STANDARD": {
        "wound_penalty_per_part": 0.0,
        "wound_penalty_cap": 0.0,
        "player_side_mult": 1.0,
        "tag_bonus_cap": 1.30,
        "seal_betrayal_delta": 15,
        "seal_mr_penalty_scale": 1.0,
        "jitter_range": (0.92, 1.08),
    },
    "HARDCORE": {
        "wound_penalty_per_part": 0.10,
        "wound_penalty_cap": 0.32,
        "player_side_mult": 0.95,
        "tag_bonus_cap": 1.28,
        "seal_betrayal_delta": 25,
        "seal_mr_penalty_scale": 1.25,
        "jitter_range": (0.88, 1.12),
    },
    "DESPAIR": {
        "wound_penalty_per_part": 0.14,
        "wound_penalty_cap": 0.45,
        "player_side_mult": 0.88,
        "tag_bonus_cap": 1.22,
        "seal_betrayal_delta": 35,
        "seal_mr_penalty_scale": 1.50,
        "jitter_range": (0.85, 1.15),
    },
}

_COMBAT_BODY_PARTS: tuple[str, ...] = ("head", "chest", "left_arm", "right_arm", "legs")
_SEVERE_WOUND_KEYWORDS: tuple[str, ...] = (
    "重伤", "贯穿", "断裂", "粉碎", "残废", "昏迷", "濒死", "大出血", "废", "失明", "折断", "斩断", "烧焦", "溃烂",
)


def _get_difficulty_profile(state: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    diff = str(state.get("difficulty") or "STANDARD").strip().upper()
    if diff not in DIFFICULTY_COMBAT_PROFILES:
        diff = "STANDARD"
    return diff, DIFFICULTY_COMBAT_PROFILES[diff]


def _collect_player_side_entities(state: dict[str, Any]) -> set[str]:
    side: set[str] = {"player_master", "player_servant", "master"}
    mid = str(state.get("master_id") or "").strip()
    if mid:
        side.add(mid)
    wr = state.get("war_roster") or {}
    for slot_info in (wr.get("slots") or {}).values():
        if not isinstance(slot_info, dict):
            continue
        if slot_info.get("origin") == "player" or (mid and slot_info.get("master_id") == mid):
            sv = str(slot_info.get("servant_id") or "").strip()
            if sv:
                side.add(sv)
    if mid and isinstance((wr.get("masters") or {}).get(mid), dict):
        sv2 = str(wr["masters"][mid].get("servant_id") or "").strip()
        if sv2:
            side.add(sv2)
    return side


def _compute_somatic_combat_mult(
    state: dict[str, Any],
    char_id: str,
    diff_cfg: dict[str, Any],
) -> tuple[float, int]:
    """根据 body_status 里的核心战损短语计算战力衰减系数（攻守双方公平适用，仅硬核/绝望生效）。"""
    per_part = float(diff_cfg.get("wound_penalty_per_part", 0.0))
    cap = float(diff_cfg.get("wound_penalty_cap", 0.0))
    if per_part <= 0.0 or cap <= 0.0:
        return 1.0, 0
    body = (state.get("body_status") or {}).get(char_id) or {}
    if not isinstance(body, dict):
        return 1.0, 0
    penalty = 0.0
    wounded_parts = 0
    for part in _COMBAT_BODY_PARTS:
        phrase = str(body.get(part) or "完好").strip()
        if not phrase or phrase.startswith("完好"):
            continue
        wounded_parts += 1
        is_severe = any(kw in phrase for kw in _SEVERE_WOUND_KEYWORDS)
        penalty += per_part * (1.6 if is_severe else 1.0)
    penalty = min(cap, penalty)
    return max(0.45, 1.0 - penalty), wounded_parts


def _load_session_profile(char_id: str, session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any]:
    path = get_session_dir(session_id) / "characters" / char_id / "profile.json"
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def _extract_magic_resist_rank(profile: dict[str, Any]) -> str | None:
    cs = profile.get("class_skills") or {}
    raw = str(cs.get("对魔力") or cs.get("magic_resistance") or "")
    m = re.match(r"^\s*(EX|[A-E])", raw.upper())
    return m.group(1) if m else None


def _ratio_to_band(r: float) -> str:
    if r > 2.00:
        return "OVERWHELMING"
    if r >= 1.46:
        return "DOMINANCE"
    if r >= 1.15:
        return "ADVANTAGE"
    if r >= 0.88:
        return "PARITY"
    if r >= 0.69:
        return "DISADVANTAGE"
    if r >= 0.50:
        return "CRISIS"
    return "CRUSHED"


BAND_DESC = {
    "OVERWHELMING": "攻方呈现压倒性灵格代差，守方正面硬接几乎难以维系。",
    "DOMINANCE": "攻方明显压制战场节奏，守方若无底牌或撤离手段将遭重创。",
    "ADVANTAGE": "攻方略占上风，迫使守方转入格挡或后撤周旋。",
    "PARITY": "双方势均力敌，拉锯与破绽博弈决定这一拍的走向。",
    "DISADVANTAGE": "攻方略处下风，强行逼近容易暴露破绽。",
    "CRISIS": "攻方陷入明显危机，必须借地形脱身或动用底牌扭转。",
    "CRUSHED": "攻方遭遇压倒性反制，正面交锋已彻底溃败。",
}


def resolve_clash(
    state: dict[str, Any],
    attacker: str,
    defender: str,
    concept_tags: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    tactic: str = "assault",
    violates_servant_code: bool = False,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """
    执行 V0.1 极简交锋裁决（纯定性态势区间输出，不泄露任何数值）。
    """
    sid = state.get("session_id") or DEFAULT_SESSION_ID
    diff_name, diff_cfg = _get_difficulty_profile(state)
    atk_prof = _load_session_profile(attacker, sid)
    def_prof = _load_session_profile(defender, sid)

    atk_tier = int(atk_prof.get("tier", 3))
    def_tier = int(def_prof.get("tier", 3))
    atk_power = TIER_BASE_POWER.get(atk_tier, 110.0)
    def_power = TIER_BASE_POWER.get(def_tier, 110.0)

    # 核心部位既有伤势硬减益（硬核/绝望下攻守双方均受既有伤势拖累，让事前埋伏与伤势处理真正有战略价值）
    atk_wound_mult, atk_wounds = _compute_somatic_combat_mult(state, attacker, diff_cfg)
    def_wound_mult, def_wounds = _compute_somatic_combat_mult(state, defender, diff_cfg)
    atk_power *= atk_wound_mult
    def_power *= def_wound_mult

    # 玩家侧难度压迫修正（普通 1.0 / 硬核 0.95 / 绝望 0.88）
    player_side = _collect_player_side_entities(state)
    p_mult = float(diff_cfg.get("player_side_mult", 1.0))
    if p_mult != 1.0:
        if attacker in player_side and defender not in player_side:
            atk_power *= p_mult
        elif defender in player_side and attacker not in player_side:
            def_power *= p_mult

    # 词条乘区（按难度封顶）
    c_tags = concept_tags or []
    t_tags = terrain_tags or []
    tag_cap = float(diff_cfg.get("tag_bonus_cap", 1.30))
    tag_bonus = min(tag_cap, 1.0 + 0.08 * len(c_tags) + 0.04 * len(t_tags))
    tac_mult = TACTIC_MULT.get(tactic, 1.0)

    # 令咒待命原子扣减与抵抗度判定
    seal_event = consume_command_seal_if_armed(state, defer_log=True)
    seal_note = None
    if seal_event is not None:
        intent = seal_event.get("intent") or "boost"
        mr_rank = _extract_magic_resist_rank(atk_prof)
        mr_scale = float(diff_cfg.get("seal_mr_penalty_scale", 1.0))
        mr_pen = min(0.55, (MAGIC_RESIST_RANK_PENALTY.get(mr_rank, 0.0) if mr_rank else 0.0) * mr_scale)

        if intent == "save":
            seal_mult = 1.35 * (1.0 - mr_pen * 0.5)
            seal_note = "令咒强行介入保命，以灼痛代价稳住关键退路。"
        elif intent == "command":
            seal_mult = 1.25 * (1.0 - mr_pen * 0.5)
            seal_note = "绝对令咒下达，从者在压制与抗拒之间被迫执行指令。"
        else:
            seal_mult = 1.40 * (1.0 - mr_pen * 0.4)
            seal_note = "令咒强行注入魔力爆发强化，短时间内拉高输出。"

        if mr_rank in ("A", "EX"):
            seal_note += "（目标具备高阶对魔力，命令生效前伴随短暂僵持。）"

        # 违背从者底线时微调 betrayal_risk（按难度加重，内部数值不回传）
        if violates_servant_code:
            bonds = state.setdefault("bonds", {}).setdefault(attacker, {})
            b_inc = int(diff_cfg.get("seal_betrayal_delta", 15))
            bonds["betrayal_risk"] = min(100, int(bonds.get("betrayal_risk", 10)) + b_inc)
            seal_note += "（此举触及从者底线，契约裂痕明显加深。）"
    else:
        seal_mult = 1.0

    roller = rng or random
    j_lo, j_hi = diff_cfg.get("jitter_range", (0.92, 1.08))
    jitter = roller.uniform(float(j_lo), float(j_hi))
    ratio = (atk_power * tag_bonus * tac_mult * seal_mult * jitter) / max(1.0, def_power)
    band = _ratio_to_band(ratio)

    summary_text = BAND_DESC[band]
    wound_notes: list[str] = []
    if atk_wounds > 0:
        wound_notes.append("攻方受既有伤势拖累，发力与步法明显受阻")
    if def_wounds > 0:
        wound_notes.append("守方带伤应战，防御与闪避留出破绽")
    if wound_notes:
        summary_text += f"（{'；'.join(wound_notes)}。）"

    report = {
        "attacker": attacker,
        "defender": defender,
        "tactic": tactic,
        "band": band,
        "summary": summary_text,
        "seal_used": seal_event is not None,
        "seal_note": seal_note,
        "death_verdict": False,
    }
    # 主角光环（方案 A）：致命区间先过因果庇护，庇护耗尽后按难度判定致死
    intervention = try_survival_intervention(state, defender, band, tactic, rng=roller)
    if intervention:
        report["survival_intervention"] = intervention
        report["summary"] += "（目标被险象环生的变数救下，必须按 survival_intervention 写成重伤脱险，不得写死。）"
        save_state(state)
    elif is_lethal_verdict(state, defender, band, tactic, rng=roller):
        report["death_verdict"] = True
        report["killed_entity"] = defender
        report["summary"] += "（致命一击命中，目标当场死亡，不可逆转。）"
    clash_id = issue_clash(report)
    return {
        "clash_id": clash_id,
        "report": report,
        "available_vfx": resolve_available_vfx(attacker, defender, tactic=tactic),
    }


_OFFSCREEN_WOUND_PARTS = ("left_arm", "right_arm", "chest", "legs", "attire")


def simulate_offscreen_clash(
    attacker: str,
    defender: str,
    session_id: str = DEFAULT_SESSION_ID,
    terrain_tags: list[str] | None = None,
    concealment: str = "medium",
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """
    纯 Python 幕后精简灵格碰撞裁决（供 world_sim 暗箱推演使用）：
    - 严禁调用 issue_clash()、严禁消耗玩家令咒、严禁输出数值或固定中文修辞句。
    - 仅输出客观结构化物理要素原子，交给 AI 推演角色行为与后果时作为硬约束。
    """
    atk_prof = _load_session_profile(attacker, session_id)
    def_prof = _load_session_profile(defender, session_id)

    atk_tier = int(atk_prof.get("tier", 3))
    def_tier = int(def_prof.get("tier", 3))
    atk_power = TIER_BASE_POWER.get(atk_tier, 110.0)
    def_power = TIER_BASE_POWER.get(def_tier, 110.0)

    t_tags = terrain_tags or []
    roller = rng or random
    jitter = roller.uniform(0.88, 1.12)
    ratio = (atk_power * (1.0 + 0.03 * len(t_tags)) * jitter) / max(1.0, def_power)
    band = _ratio_to_band(ratio)

    if band in ("OVERWHELMING", "DOMINANCE", "ADVANTAGE"):
        winner, loser = attacker, defender
    elif band in ("DISADVANTAGE", "CRISIS", "CRUSHED"):
        winner, loser = defender, attacker
    else:
        winner, loser = (attacker, defender) if roller.random() < 0.5 else (defender, attacker)

    # 4 类非对称碰撞形态（避免所有后台遭遇千篇一律硬砍）
    roll_kind = roller.random()
    if band in ("OVERWHELMING", "CRUSHED"):
        np_released = roll_kind < 0.45
        encounter_type = "coverup_incident" if (np_released and concealment == "low") else "fierce_clash"
        severity = "severe"
        loser_wound_part = roller.choice(_OFFSCREEN_WOUND_PARTS[:4])
    elif band in ("DOMINANCE", "CRISIS"):
        np_released = roll_kind < 0.25
        encounter_type = "coverup_incident" if (np_released and concealment == "low") else "fierce_clash"
        severity = "moderate"
        loser_wound_part = roller.choice(_OFFSCREEN_WOUND_PARTS)
    elif band == "PARITY" and roll_kind < 0.30:
        np_released = False
        encounter_type = "truce_parley"
        severity = "none"
        loser_wound_part = None
    else:
        np_released = False
        encounter_type = "skirmish_withdraw"
        severity = "light" if roll_kind < 0.65 else "none"
        loser_wound_part = roller.choice(_OFFSCREEN_WOUND_PARTS) if severity != "none" else None

    major_upset = (
        (winner == attacker and atk_tier + 1 < def_tier)
        or (winner == defender and def_tier + 1 < atk_tier)
        or np_released
    )

    signatures = []
    for prof in (atk_prof, def_prof):
        cls = prof.get("class_name")
        if cls:
            signatures.append(f"class:{str(cls).lower()}")
        else:
            signatures.append("magecraft")

    return {
        "attacker": attacker,
        "defender": defender,
        "band": band,
        "winner": winner,
        "loser": loser,
        "encounter_type": encounter_type,
        "loser_wound_part": loser_wound_part,
        "severity": severity,
        "np_released": np_released,
        "major_upset": major_upset,
        "trait_signatures": sorted(set(signatures)),
        "terrain_tags": list(t_tags),
    }
