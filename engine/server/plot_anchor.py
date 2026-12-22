"""
Chaldea Engine · 剧情锚点保护（主角光环 / 因果庇护）

方案 A（可破盾）：
- 剧本 scenario_meta.json 用 plot_anchors 标出重要角色档位（core / major）与保命钩子 hooks。
- 按 worldline_mode 发放「因果庇护」层数：STRICT core=2 major=1；LOOSE core=1 major=0；SANDBOX 全 0。
- resolve_clash 遇到致命区间且目标仍有庇护：消耗 1 层，death_verdict 强制 False，并下发 survival_intervention
  （保命钩子 + 重伤要求 + 目标进入戒备）。
- 庇护耗尽（或本就没有）后，压倒性致命交锋才会 death_verdict=True，由 apply_death 同步状态。
- 全部数值留在 Python，不回传层数。
"""

from __future__ import annotations

import random
from typing import Any

from lore_loader import load_scenario_meta

SHIELD_LAYERS: dict[str, dict[str, int]] = {
    "STRICT": {"core": 2, "major": 1},
    "LOOSE": {"core": 1, "major": 0},
    "SANDBOX": {},
}

LETHAL_TACTICS = frozenset({"ambush", "assault", "np_release"})
SHIELD_BANDS = frozenset({"OVERWHELMING", "DOMINANCE"})
DEATH_BANDS = frozenset({"OVERWHELMING"})

GENERIC_HOOKS = [
    "致命一击被意外因素偏开：随身礼装、咒具或魔术回路的自发反应硬生生挡下要害，目标重伤倒地但未死",
    "第三方插手：附近的从者、御主或旁观者在最后一刻闯入，打断了杀招",
    "目标凭本能与运气错开了致命部位，留下严重但可救的伤势",
]


def _anchors(state: dict[str, Any]) -> dict[str, Any]:
    scenario_id = str(state.get("worldline") or state.get("scenario_id") or "")
    base: dict[str, Any] = {}
    if scenario_id:
        try:
            meta = load_scenario_meta(scenario_id) or {}
            raw = meta.get("plot_anchors") or {}
            if isinstance(raw, dict):
                base = {k: dict(v) for k, v in raw.items() if isinstance(v, dict)}
        except Exception:
            base = {}
    overrides = state.get("plot_anchors_override")
    if isinstance(overrides, dict):
        for cid, ov in overrides.items():
            if isinstance(ov, dict):
                merged = dict(base.get(cid) or {})
                merged.update(ov)
                base[str(cid)] = merged
    return base


def _normalize_mode(raw: Any) -> str:
    m = str(raw or "LOOSE").strip().upper()
    if m in ("STRICT", "CANON"):
        return "STRICT"
    if m in ("SANDBOX", "FREE_SANDBOX"):
        return "SANDBOX"
    return "LOOSE"


def _ensure_shields(state: dict[str, Any]) -> dict[str, int]:
    shields = state.get("plot_shields")
    if isinstance(shields, dict):
        return shields
    mode = _normalize_mode(state.get("worldline_mode"))
    diff = str(state.get("difficulty") or "STANDARD").strip().upper()
    table = dict(SHIELD_LAYERS.get(mode, SHIELD_LAYERS["LOOSE"]))
    # 绝望模式下因果庇护整体削薄 1 层（LOOSE/SANDBOX 全清零，STRICT 仅 core 留 1 层）
    if diff == "DESPAIR":
        table = {k: max(0, int(v) - 1) for k, v in table.items()}
    shields = {}
    for cid, cfg in _anchors(state).items():
        tier = str((cfg or {}).get("tier") or "").lower()
        layers = int(table.get(tier, 0))
        if layers > 0:
            shields[cid] = layers
    state["plot_shields"] = shields
    return shields


def try_survival_intervention(
    state: dict[str, Any],
    defender: str,
    band: str,
    tactic: str,
    rng: random.Random | None = None,
) -> dict[str, Any] | None:
    """若本次交锋为致命区间且目标有庇护：消耗 1 层并返回干预指令；否则返回 None。"""
    if band not in SHIELD_BANDS or str(tactic or "").lower() not in LETHAL_TACTICS:
        return None
    shields = _ensure_shields(state)
    left = int(shields.get(defender, 0))
    if left <= 0:
        return None
    shields[defender] = left - 1
    cfg = _anchors(state).get(defender) or {}
    hooks = [str(h) for h in (cfg.get("hooks") or []) if str(h).strip()] or GENERIC_HOOKS
    roller = rng or random
    alert = state.setdefault("plot_alert", {})
    alert[defender] = True
    return {
        "target": defender,
        "hook": roller.choice(hooks),
        "wound_requirement": "目标必须重伤（写清伤处与代价，部位走 somatic_update），不得毫发无损，也不得写成被杀死",
        "aftermath": "目标与其阵营此后进入戒备：同类偷袭不再轻易得手，需要情报与布置",
    }


def is_lethal_verdict(
    state: dict[str, Any],
    defender: str,
    band: str,
    tactic: str,
    rng: random.Random | None = None,
) -> bool:
    """
    按难度分档的致命裁决黑盒（须在目标因果庇护耗尽后才可判死）：
    - STANDARD：仅 OVERWHELMING + 致命战术（ambush/assault/np_release）判死；
    - HARDCORE：OVERWHELMING 必死；DOMINANCE 配合 ambush/np_release 有 45% 概率直接判死；
    - DESPAIR：OVERWHELMING 或 DOMINANCE 配合任意致命战术直接判死。
    """
    tac = str(tactic or "").lower()
    if tac not in LETHAL_TACTICS:
        return False
    if int(_ensure_shields(state).get(defender, 0)) > 0:
        return False
    diff = str(state.get("difficulty") or "STANDARD").strip().upper()
    if band in DEATH_BANDS:
        return True
    if band == "DOMINANCE":
        if diff == "DESPAIR":
            return True
        if diff == "HARDCORE" and tac in ("ambush", "np_release"):
            roller = rng or random
            return roller.random() < 0.45
    return False


def apply_death(state: dict[str, Any], char_id: str) -> dict[str, Any]:
    """把角色移入死亡名单并返回其档位信息（偏离度/世界标记由调用方用 world_sim 处理）。"""
    tier = str((_anchors(state).get(char_id) or {}).get("tier") or "normal").lower()
    for alive_key, dead_key in (("alive_masters", "dead_masters"), ("alive_servants", "dead_servants")):
        alive = list(state.get(alive_key) or [])
        if char_id in alive:
            alive.remove(char_id)
            state[alive_key] = alive
            dead = list(state.get(dead_key) or [])
            if char_id not in dead:
                dead.append(char_id)
            state[dead_key] = dead
    present = list(state.get("present_entities") or [])
    if char_id in present:
        present.remove(char_id)
        state["present_entities"] = present
    return {"char_id": char_id, "tier": tier, "divergence_delta": {"core": 15, "major": 10}.get(tier, 4)}
