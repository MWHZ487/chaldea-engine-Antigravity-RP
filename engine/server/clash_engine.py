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
    load_world_shadow,
    save_state,
    save_world_shadow,
)
from memory_db import _connect as _mem_connect, has_memory_db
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
    "stealth": 1.00,
    "craft": 1.00,
    "dispel": 1.00,
    "resist": 1.00,
}

_SKILL_RANK_MULT = {
    "EX": 2.10,
    "A++": 1.90,
    "A+": 1.75,
    "A": 1.60,
    "A-": 1.50,
    "B+": 1.42,
    "B": 1.35,
    "B-": 1.28,
    "C+": 1.22,
    "C": 1.16,
    "D": 1.09,
    "E": 1.04,
}
_STAT_RANK_BONUS = {"EX": 0.12, "A": 0.09, "B": 0.06, "C": 0.03}
_STEALTH_SKILL_KW = ("气息遮断", "气配遮断", "隐匿", "潜伏", "presence concealment")
_PERCEPTION_SKILL_KW = ("千里眼", "直感", "心眼", "阵地作成", "魔力感知", "clairvoyance", "instinct")
_CRAFT_SKILL_KW = ("道具作成", "阵地作成", "炼金", "卢恩", "魔术", "锻造", "item construction", "territory creation")
_DISPEL_SKILL_KW = ("对魔力", "破魔", "千里眼", "阵地作成", "魔术", "卢恩", "magic resistance")
_RESIST_SKILL_KW = ("对魔力", "精神污染", "龙种", "神性", "毒", "治疗", "信仰", "勇气", "魔眼", "magic resistance")
_LOC_CONCEALMENT_MULT = {"high": 1.28, "medium": 1.00, "low": 0.75}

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
    psv = str(state.get("player_servant") or "").strip()
    if psv:
        side.add(psv)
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


def _extract_best_skill_mult(profile: dict[str, Any], keywords: tuple[str, ...]) -> float:
    best = 1.0
    for bucket in (profile.get("class_skills") or {}, profile.get("personal_skills") or {}):
        if not isinstance(bucket, dict):
            continue
        for k, v in bucket.items():
            kl = str(k or "").lower()
            if any(kw in kl for kw in keywords):
                raw = str(v or "").strip().upper()
                m = re.match(r"^\s*(EX|A\+\+|A\+|A-|A|B\+|B-|B|C\+|C|D|E)", raw)
                rk = m.group(1) if m else "C"
                best = max(best, float(_SKILL_RANK_MULT.get(rk, 1.07)))
    return best


def _extract_stat_bonus(profile: dict[str, Any], stat_key: str) -> float:
    stats = profile.get("stats") or {}
    raw = str(stats.get(stat_key) or "").strip().upper()
    m = re.match(r"^\s*(EX|[A-E])", raw)
    return float(_STAT_RANK_BONUS.get(m.group(1), 0.0)) if m else 0.0


def resolve_stealth_check(
    state: dict[str, Any],
    hider: str,
    observer: str,
    concept_tags: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """
    战斗向隐匿/潜行/反追踪对抗检定（零数值泄露）：
    - 直接动态读取现成档案的 气息遮断/千里眼/直感/心眼/AGI/LCK 与地点 concealment；
    - 敌方隐匿胜出时返回纯「未发现任何异常」，避免导演 AI 提前剧透暗处有人；
    - 玩家方隐匿胜出可清除对方在当前地点的旧暴露记录，失败则自动登记暴露。
    """
    sid = state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid) or {}
    _, diff_cfg = _get_difficulty_profile(state)
    player_side = _collect_player_side_entities(state)
    h_prof = _load_session_profile(hider, sid)
    o_prof = _load_session_profile(observer, sid)

    # 隐匿侧系数：气息遮断（或 Assassin 兜底）+ AGI + 地点隐蔽度 + 地形词条
    stealth_mult = _extract_best_skill_mult(h_prof, _STEALTH_SKILL_KW)
    if stealth_mult <= 1.0 and str(h_prof.get("class_name") or "").strip().lower() == "assassin":
        stealth_mult = 1.20
    agi_bonus = _extract_stat_bonus(h_prof, "AGI")

    cur_loc = str(state.get("glo_location") or "").strip()
    loc_conceal = str(((shadow.get("map_state") or {}).get(cur_loc) or {}).get("concealment") or "medium").lower()
    conceal_mult = float(_LOC_CONCEALMENT_MULT.get(loc_conceal, 1.0))

    c_tags = concept_tags or []
    t_tags = terrain_tags or []
    env_bonus = min(1.25, 1.0 + 0.05 * len(c_tags) + 0.06 * len(t_tags))

    # 侦破侧系数：千里眼/直感/心眼/阵地作成 + LCK/MANA
    detect_mult = _extract_best_skill_mult(o_prof, _PERCEPTION_SKILL_KW)
    obs_stat = max(_extract_stat_bonus(o_prof, "LCK"), _extract_stat_bonus(o_prof, "MANA") * 0.7)

    # 灵格微调（小权重，避免高阶战士无脑碾压低阶 Assassin 的隐匿）
    h_tier = int(h_prof.get("tier", 3))
    o_tier = int(o_prof.get("tier", 3))
    tier_edge = max(0.88, min(1.14, 1.0 + 0.03 * (h_tier - o_tier)))

    hide_score = stealth_mult * (1.0 + agi_bonus) * conceal_mult * env_bonus * tier_edge
    detect_score = detect_mult * (1.0 + obs_stat)

    p_mult = float(diff_cfg.get("player_side_mult", 1.0))
    if p_mult != 1.0:
        if hider in player_side and observer not in player_side:
            hide_score *= p_mult
        elif observer in player_side and hider not in player_side:
            detect_score *= p_mult

    roller = rng or random
    ratio = (hide_score * roller.uniform(0.90, 1.10)) / max(0.2, detect_score)

    hider_is_player = hider in player_side
    shadow_dirty = False
    if ratio >= 1.18:
        band = "UNDETECTED"
        if hider_is_player:
            summary = "隐匿成功，对方未察觉你的行踪，可安全脱离或抢占下一拍伏击先手。"
            k_entry = (shadow.get("known_player_locations") or {}).get(cur_loc)
            if isinstance(k_entry, dict) and observer in (k_entry.get("by_actors") or {}):
                k_entry["by_actors"].pop(observer, None)
                if not k_entry["by_actors"]:
                    k_entry["active"] = False
                shadow_dirty = True
        else:
            summary = "未发现任何异常。"
    elif ratio >= 0.95:
        band = "NEAR_MISS"
        if hider_is_player:
            summary = "险些露馅但暂未坐实，眼下保住了藏身位置，但若再轻举妄动极易被察觉。"
        else:
            summary = "周围暂未发现确凿异常，仅有一瞬极轻微的违和感随即消散。"
    elif ratio >= 0.78:
        band = "SPOTTED"
        if hider_is_player:
            summary = "行迹败露，对方察觉了你的藏身方位，伏击先手已失。"
        else:
            summary = "警觉捕捉到暗处的细微异样，潜伏者已露破绽，可提前防备或反制。"
    else:
        band = "EXPOSED"
        if hider_is_player:
            summary = "隐匿彻底失败，你的位置与动向已直接落入对方视野。"
        else:
            summary = "暗处潜伏者彻底暴露，位置与破绽尽收眼底。"

    # 玩家隐匿失败时，同步登记敌方对当前落脚点的暴露记录
    if hider_is_player and band in ("SPOTTED", "EXPOSED") and cur_loc and observer not in player_side:
        kmap = shadow.setdefault("known_player_locations", {})
        entry = kmap.setdefault(cur_loc, {"active": True, "by_actors": {}, "last_exposed_day": int(state.get("glo_day", 1))})
        entry["active"] = True
        entry["last_exposed_day"] = int(state.get("glo_day", 1))
        entry.setdefault("by_actors", {})[observer] = {
            "since_day": int(state.get("glo_day", 1)),
            "evidence": f"在 {cur_loc} 识破目标潜行与藏身方位",
            "source": "stealth_spotted",
        }
        shadow_dirty = True

    if shadow_dirty and shadow:
        save_world_shadow(shadow, sid)

    report = {
        "attacker": hider,
        "defender": observer,
        "tactic": "stealth",
        "band": band,
        "summary": summary,
        "seal_used": False,
        "seal_note": None,
        "death_verdict": False,
        "non_lethal": True,
    }
    clash_id = issue_clash(report)
    return {
        "clash_id": clash_id,
        "report": report,
        "available_vfx": {"attacker_exclusive": [], "defender_exclusive": [], "generic_combat": [], "generic_support": []},
    }


def resolve_noncombat_risk_check(
    state: dict[str, Any],
    actor: str,
    target: str,
    mode: str,
    concept_tags: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """
    战斗/生存风险向轻量检定（craft 造物布阵 / dispel 破解结界幻术 / resist 抗性豁免与急救）：
    - 直接复用现成角色档案的 道具作成 / 阵地作成 / 对魔力 / END / LCK / MANA；
    - 绝不用于纯日常聊天或恋爱说服，纯定性返回，零数值泄露。
    """
    sid = state.get("session_id") or DEFAULT_SESSION_ID
    _, diff_cfg = _get_difficulty_profile(state)
    player_side = _collect_player_side_entities(state)
    a_prof = _load_session_profile(actor, sid)
    t_prof = _load_session_profile(target, sid) if (target and target != actor) else {}

    c_tags = [str(x).strip().lower() for x in (concept_tags or []) if str(x).strip()]
    t_tags = [str(x).strip().lower() for x in (terrain_tags or []) if str(x).strip()]
    a_tier = int(a_prof.get("tier", 3))
    t_tier = int(t_prof.get("tier", 3)) if t_prof else 3
    tier_edge = max(0.85, min(1.20, 1.0 + 0.04 * (a_tier - t_tier)))
    p_mult = float(diff_cfg.get("player_side_mult", 1.0))
    roller = rng or random

    if mode == "craft":
        skill_mult = _extract_best_skill_mult(a_prof, _CRAFT_SKILL_KW)
        if skill_mult <= 1.0 and str(a_prof.get("class_name") or "").strip().lower() == "caster":
            skill_mult = 1.20
        mana_bonus = _extract_stat_bonus(a_prof, "MANA")
        prep_bonus = min(1.25, 1.0 + 0.05 * len(c_tags) + 0.05 * len(t_tags))
        if any(k in c_tags for k in ("no_materials", "improvised", "rushed")):
            prep_bonus *= 0.78
        score = skill_mult * (1.0 + mana_bonus) * prep_bonus
        if actor in player_side:
            score *= p_mult
        target_dc = 1.35 * (1.0 + max(0, t_tier - 3) * 0.06)
        ratio = (score * roller.uniform(0.90, 1.10)) / max(0.3, target_dc)
        if ratio >= 1.35:
            band, summary = "MASTERWORK", "精品完工：造物或阵地成色超出预期，可作为后续对抗中的可靠强力筹码。"
        elif ratio >= 1.00:
            band, summary = "SUCCESS", "顺利完工：道具、符箓或警戒结界按预期稳定成型。"
        elif ratio >= 0.78:
            band, summary = "FLAWED", "勉强成型但留有瑕疵：效果打折或使用次数受限，耗费了额外时间与材料。"
        else:
            band, summary = "BACKFIRE", "术式失控反噬：制作失败且材料损毁，魔力紊乱造成轻度反噬或动静外泄（需如实写入体况或线索）。"

    elif mode == "dispel":
        skill_mult = _extract_best_skill_mult(a_prof, _DISPEL_SKILL_KW)
        a_stat = max(_extract_stat_bonus(a_prof, "MANA"), _extract_stat_bonus(a_prof, "LCK"))
        tag_bonus = min(1.25, 1.0 + 0.05 * len(c_tags) + 0.05 * len(t_tags))
        atk_score = skill_mult * (1.0 + a_stat) * tag_bonus * tier_edge
        if actor in player_side and target not in player_side:
            atk_score *= p_mult
        def_skill = _extract_best_skill_mult(t_prof, _CRAFT_SKILL_KW) if t_prof else 1.25
        def_stat = _extract_stat_bonus(t_prof, "MANA") if t_prof else 0.06
        def_score = def_skill * (1.0 + def_stat)
        if target in player_side and actor not in player_side:
            def_score *= p_mult
        ratio = (atk_score * roller.uniform(0.90, 1.10)) / max(0.3, def_score)
        if ratio >= 1.25:
            band, summary = "BREACHED", "彻底破解：悄无声息瓦解了敌方结界、陷阱或幻术，未惊动设阵者。"
        elif ratio >= 0.98:
            band, summary = "PARTIAL_DISPEL", "勉强撕开缺口：成功破开一角得以通行，但留下明显痕迹或触动了轻微警报。"
        elif ratio >= 0.78:
            band, summary = "BLOCKED", "破解受阻：对方术式结构严密，一时无法强拆，需另寻阵眼或换条路径。"
        else:
            band, summary = "TRIGGERED", "破解失手触发反制：引动了结界警报或反击术式，设阵方立刻察觉并造成魔力/物理反噬。"

    else:  # resist
        skill_mult = _extract_best_skill_mult(a_prof, _RESIST_SKILL_KW)
        # 耐久 END 与 幸运 LCK（逆转因果）均参与豁免
        a_stat = max(
            _extract_stat_bonus(a_prof, "END"),
            _extract_stat_bonus(a_prof, "LCK"),
            _extract_stat_bonus(a_prof, "MANA") * 0.7,
        )
        tag_bonus = min(1.20, 1.0 + 0.05 * len(c_tags) + 0.04 * len(t_tags))
        res_score = skill_mult * (1.0 + a_stat) * tag_bonus * tier_edge
        if actor in player_side:
            res_score *= p_mult
        threat_base = (
            max(1.15, _extract_best_skill_mult(t_prof, _CRAFT_SKILL_KW + _RESIST_SKILL_KW))
            * (1.0 + _extract_stat_bonus(t_prof, "MANA"))
            if t_prof else 1.30
        )
        ratio = (res_score * roller.uniform(0.90, 1.10)) / max(0.3, threat_base)
        if ratio >= 1.22:
            band, summary = "RESISTED", "完全豁免/稳住局面：凭对魔力、强韧体魄或绝佳幸运硬生生扛住侵蚀，或成功止血稳住伤势。"
        elif ratio >= 0.95:
            band, summary = "PARTIAL_RESIST", "勉强扛住：避开了最坏后果，但仍留下明显虚弱、麻痹或隐痛（需写入 somatic_update）。"
        elif ratio >= 0.75:
            band, summary = "AFFLICTED", "侵蚀生效/急救失利：毒素、诅咒、魔眼或伤势恶化明显拖累行动（必须写入 somatic_update）。"
        else:
            band, summary = "OVERWHELMED_EFFECT", "彻底失守：抗性被击穿或救治失败，陷入重度失能、剧毒或濒危状态（必须写入重伤，严禁无伤带过）。"

    report = {
        "attacker": actor,
        "defender": target,
        "tactic": mode,
        "band": band,
        "summary": summary,
        "seal_used": False,
        "seal_note": None,
        "death_verdict": False,
        "non_lethal": True,
    }
    clash_id = issue_clash(report)
    return {
        "clash_id": clash_id,
        "report": report,
        "available_vfx": {"attacker_exclusive": [], "defender_exclusive": [], "generic_combat": [], "generic_support": []},
    }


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


_TRUE_NAME_INTEL_TAGS = frozenset({"true_name_weakness", "np_counter"})
_INTEL_VERIFIED_LEVELS = frozenset({"VERIFIED", "DEEP", "COMPLETE"})
_EXPOSURE_WORLD_FLAGS = frozenset({"player_identity_exposed", "player_servant_exposed", "shiki_exposed"})


def _is_formal_combatant(prof: dict[str, Any], shadow: dict[str, Any] | None, cid: str) -> bool:
    if prof:
        if str(prof.get("role") or "").lower() in ("master", "servant") or bool(prof.get("class_name")):
            return True
    if isinstance(shadow, dict):
        actor = (shadow.get("actors") or {}).get(cid) or {}
        if isinstance(actor, dict):
            if str(actor.get("role") or "").lower() in ("master", "servant") or bool(actor.get("class_name")):
                return True
    return False


def _verify_exploited_intel(
    state: dict[str, Any],
    sid: str,
    actor_id: str,
    target_id: str,
    claimed_tags: list[str] | None,
    player_side: set[str],
    shadow: dict[str, Any] | None,
) -> tuple[float, list[str], list[str]]:
    """对称双钥匙情报核验：被动知晓无加成，必须同时满足『数据库核验已掌握』+『本回合主动利用』。"""
    clean_tags = [str(t).strip() for t in (claimed_tags or []) if str(t).strip()]
    if not clean_tags:
        return 1.0, [], []

    actor_is_player = actor_id in player_side
    tn_known = False
    intel_level = ""
    has_deep_or_shadow = False

    if has_memory_db(sid):
        try:
            with _mem_connect(sid) as conn:
                row = conn.execute(
                    "SELECT true_name_known, intel_level FROM entity_dossier WHERE char_id = ?",
                    (target_id,),
                ).fetchone()
                if row:
                    tn_known = bool(row["true_name_known"])
                    intel_level = str(row["intel_level"] or "").upper()
                sh_hit = conn.execute(
                    "SELECT 1 FROM revealed_shadow_index WHERE involved_entities LIKE ? OR summary LIKE ? LIMIT 1",
                    (f"%{target_id}%", f"%{target_id}%"),
                ).fetchone()
                if sh_hit:
                    has_deep_or_shadow = True
        except Exception:
            pass

    if isinstance(shadow, dict):
        if shadow.get("unlocked_deep_ids"):
            has_deep_or_shadow = True
        if not actor_is_player:
            aware = ((shadow.get("player_threat_intel") or {}).get("aware_actors") or {})
            coalition_mates: set[str] = {actor_id}
            for c in (shadow.get("coalitions") or []):
                if isinstance(c, dict) and c.get("active", True):
                    members = {str(m).strip() for m in (c.get("members") or []) if str(m).strip()}
                    if actor_id in members:
                        coalition_mates.update(members)
            if any(m in aware for m in coalition_mates):
                has_deep_or_shadow = True
            flags = set(shadow.get("world_flags") or [])
            if flags & _EXPOSURE_WORLD_FLAGS:
                has_deep_or_shadow = True
            chron_file = get_session_dir(sid) / "npc_chronicle" / f"{actor_id}.jsonl"
            if chron_file.is_file():
                try:
                    raw_chron = chron_file.read_text(encoding="utf-8", errors="ignore")
                    if target_id in raw_chron or "player" in raw_chron:
                        has_deep_or_shadow = True
                except Exception:
                    pass

    verified: list[str] = []
    rejected: list[str] = []
    for tag in clean_tags:
        low = tag.lower()
        if low in _TRUE_NAME_INTEL_TAGS:
            ok = tn_known or intel_level in ("DEEP", "COMPLETE")
        else:
            ok = tn_known or intel_level in _INTEL_VERIFIED_LEVELS or has_deep_or_shadow
        if ok:
            verified.append(tag)
        else:
            rejected.append(tag)

    if len(verified) >= 2:
        mult = 1.45
    elif len(verified) == 1:
        mult = 1.28
    else:
        mult = 1.0
    return mult, verified, rejected


def resolve_clash(
    state: dict[str, Any],
    attacker: str,
    defender: str,
    concept_tags: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    tactic: str = "assault",
    violates_servant_code: bool = False,
    exploited_intel: list[str] | None = None,
    defender_exploited_intel: list[str] | None = None,
    intel_rationale: str = "",
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """
    执行 V0.1 极简交锋裁决（纯定性态势区间输出，不泄露任何数值）。
    """
    sid = state.get("session_id") or DEFAULT_SESSION_ID
    low_tactic = str(tactic or "").strip().lower()
    if low_tactic == "stealth":
        return resolve_stealth_check(
            state=state,
            hider=attacker,
            observer=defender,
            concept_tags=concept_tags,
            terrain_tags=terrain_tags,
            rng=rng,
        )
    if low_tactic in ("craft", "dispel", "resist"):
        return resolve_noncombat_risk_check(
            state=state,
            actor=attacker,
            target=defender,
            mode=low_tactic,
            concept_tags=concept_tags,
            terrain_tags=terrain_tags,
            rng=rng,
        )
    shadow = load_world_shadow(sid) or {}
    diff_name, diff_cfg = _get_difficulty_profile(state)
    atk_prof = _load_session_profile(attacker, sid)
    def_prof = _load_session_profile(defender, sid)

    # 前 10 回合无在场正式敌方御主/从者硬拦：禁止凭空捏造杂兵开战
    player_side = _collect_player_side_entities(state)
    cur_turn = int(state.get("glo_turn", 0))
    present_list = [str(x).strip() for x in (state.get("present_entities") or []) if str(x).strip()]
    if cur_turn < 10 and present_list:
        non_player_cid = defender if attacker in player_side and defender not in player_side else (
            attacker if defender in player_side and attacker not in player_side else defender
        )
        non_player_prof = def_prof if non_player_cid == defender else atk_prof
        is_formal = _is_formal_combatant(non_player_prof, shadow, non_player_cid)
        if not is_formal or (non_player_cid not in present_list and not atk_prof and not def_prof):
            return {
                "ok": False,
                "error": "EARLY_GAME_NO_HOSTILE_UNIT",
                "message": "前 10 回合在场无敌方御主/从者，不得凭空捏造小兵进入战斗；请推进文戏或等待/主动遭遇敌方单位。",
            }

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
    p_mult = float(diff_cfg.get("player_side_mult", 1.0))
    if p_mult != 1.0:
        if attacker in player_side and defender not in player_side:
            atk_power *= p_mult
        elif defender in player_side and attacker not in player_side:
            def_power *= p_mult

    # 对称双钥匙情报高倍率补正（独立于 tag_bonus_cap，敌我双方同等生效）
    atk_intel_mult, atk_intel_ok, atk_intel_rej = _verify_exploited_intel(
        state, sid, attacker, defender, exploited_intel, player_side, shadow
    )
    def_intel_mult, def_intel_ok, def_intel_rej = _verify_exploited_intel(
        state, sid, defender, attacker, defender_exploited_intel, player_side, shadow
    )
    atk_power *= atk_intel_mult
    def_power *= def_intel_mult

    # 词条乘区（按难度封顶）
    c_tags = concept_tags or []
    t_tags = terrain_tags or []
    tag_cap = float(diff_cfg.get("tag_bonus_cap", 1.30))
    tag_bonus = min(tag_cap, 1.0 + 0.08 * len(c_tags) + 0.04 * len(t_tags))
    tac_mult = TACTIC_MULT.get(tactic, 1.0)
    ambush_ungrounded = False
    if tactic == "ambush" and attacker not in player_side and defender in player_side:
        cur_loc = str(state.get("glo_location") or "").strip()
        atk_meta = ((shadow.get("actors") or {}).get(attacker) or {}) if isinstance(shadow, dict) else {}
        own_turf = set(str(x).strip() for x in (atk_meta.get("patrol_zone") or []) if str(x).strip())
        if atk_meta.get("home_base"):
            own_turf.add(str(atk_meta["home_base"]).strip())
        kmap = (shadow.get("known_player_locations") or {}) if isinstance(shadow, dict) else {}
        k_entry = kmap.get(cur_loc) if isinstance(kmap, dict) else None
        mates: set[str] = {attacker, "__public__"}
        for c in (shadow.get("coalitions") or []) if isinstance(shadow, dict) else []:
            if isinstance(c, dict) and c.get("active", True):
                ms = {str(m).strip() for m in (c.get("members") or []) if str(m).strip()}
                if attacker in ms:
                    mates.update(ms)
        has_loc_intel = bool(
            isinstance(k_entry, dict)
            and k_entry.get("active", True)
            and any(m in (k_entry.get("by_actors") or {}) for m in mates)
        )
        has_public_hotspot = any(
            isinstance(f, dict)
            and f.get("status") == "active"
            and f.get("location_id") == cur_loc
            and (f.get("public_rumor") or f.get("np_released") or int(f.get("priority", 1)) >= 3)
            for f in ((shadow.get("facts_locked") or []) if isinstance(shadow, dict) else [])
        )
        if cur_loc and (cur_loc not in own_turf) and (not has_loc_intel) and (not has_public_hotspot):
            tac_mult = 1.0
            ambush_ungrounded = True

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

    intel_notes: list[str] = []
    if atk_intel_ok:
        intel_notes.append("攻方成功利用已证实的情报破局，形成显著相性压制")
    if def_intel_ok:
        intel_notes.append("守方亦借已证实的情报提前设防反制，化解关键攻势")
    if intel_notes:
        summary_text += f"（{'；'.join(intel_notes)}。）"
    if ambush_ungrounded:
        summary_text += "（攻方未掌握目标落脚点且非己方主场，未能形成有效伏击加成。）"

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
    if ambush_ungrounded:
        report["ambush_ungrounded"] = True
    if intel_notes:
        report["intel_effect"] = "；".join(intel_notes)
    all_intel_rej = atk_intel_rej + def_intel_rej
    if all_intel_rej:
        report["intel_rejected"] = all_intel_rej
    if intel_rationale and (atk_intel_ok or def_intel_ok):
        report["intel_rationale"] = str(intel_rationale).strip()[:120]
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
