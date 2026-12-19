"""
Chaldea Engine · 唯一状态真值与回合事务存储（V0.1）
- 原子读写 data/state.json（临时文件 + os.replace）
- 维护单回合 clash_id 账本（issued / consumed）
- 维护单回合令咒待命原子扣减（防重复扣减）
- 维护局内独立档案目录 data/sessions/current/
- 仅 scene 回合追加 data/run_log.jsonl（intercept 回合绝不写入）
"""

from __future__ import annotations

import json
import os
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CURRENT_FILE = os.path.abspath(__file__)
SERVER_DIR = os.path.dirname(CURRENT_FILE)
ENGINE_DIR = os.path.dirname(SERVER_DIR)
ROOT_DIR = os.path.dirname(ENGINE_DIR)
DATA_DIR = os.path.join(ROOT_DIR, "data")
ASSET_DIR = os.path.join(ROOT_DIR, "asset")
STATE_FILE = os.path.join(DATA_DIR, "state.json")
RUN_LOG_FILE = os.path.join(DATA_DIR, "run_log.jsonl")
SESSIONS_DIR = os.path.join(DATA_DIR, "sessions")
DEFAULT_SESSION_ID = "current"

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(SESSIONS_DIR, exist_ok=True)

TIME_SLOTS: tuple[str, ...] = ("清晨", "午后", "黄昏", "深夜")
BODY_PARTS: tuple[str, ...] = (
    "head", "chest", "left_arm", "right_arm", "legs", "feet", "attire"
)

# 回合内临时账本（内存中维护，亦可随状态持久化）
_issued_clashes: dict[str, dict[str, Any]] = {}
_consumed_clashes: set[str] = set()
_turn_seal_cache: dict[str, Any] | None = None


def get_session_dir(session_id: str = DEFAULT_SESSION_ID) -> Path:
    path = Path(SESSIONS_DIR) / session_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def default_body_status(with_command_seal_mark: bool = False) -> dict[str, str]:
    status = {part: "完好" for part in BODY_PARTS}
    if with_command_seal_mark:
        status["right_arm"] = "完好（三划令咒）"
    return status


def atomic_write_json(path: str | Path, data: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(
        dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp"
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=4)
            f.write("\n")
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise


def load_state(state_path: str | Path | None = None) -> dict[str, Any]:
    target = Path(state_path) if state_path else Path(STATE_FILE)
    if target.exists():
        return json.loads(target.read_text(encoding="utf-8"))
    return {
        "phase": "GENESIS",
        "worldline": "",
        "session_id": DEFAULT_SESSION_ID,
        "difficulty": "STANDARD",
        "glo_turn": 0,
        "glo_location": "",
        "glo_time": "深夜",
        "command_seals": 3,
        "seal_style": "fujimaru",
        "seal_armed": False,
        "seal_intent": None,
        "command_log": [],
        "alive_servants": [],
        "alive_masters": [],
        "dead_servants": [],
        "dead_masters": [],
        "present_entities": [],
        "active_facets": {},
        "bonds": {},
        "body_status": {},
    }


def save_state(state: dict[str, Any], state_path: str | Path | None = None) -> None:
    target = Path(state_path) if state_path else Path(STATE_FILE)
    atomic_write_json(target, state)


def advance_time_slot(current_slot: str, steps: int) -> str:
    if current_slot not in TIME_SLOTS:
        return TIME_SLOTS[0]
    idx = TIME_SLOTS.index(current_slot)
    return TIME_SLOTS[(idx + steps) % len(TIME_SLOTS)]


# ==================== 单回合 clash_id 账本 ====================

def issue_clash(report: dict[str, Any]) -> str:
    clash_id = f"cl_{uuid.uuid4().hex[:10]}"
    _issued_clashes[clash_id] = {
        "status": "issued",
        "report": report,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    return clash_id


def get_issued_clashes() -> dict[str, dict[str, Any]]:
    return {cid: meta for cid, meta in _issued_clashes.items() if meta["status"] == "issued"}


def get_known_clash_reports(clash_ids: list[str]) -> list[dict[str, Any]]:
    return [
        _issued_clashes[cid]["report"]
        for cid in clash_ids
        if cid in _issued_clashes and "report" in _issued_clashes[cid]
    ]


def is_consumed_clash(clash_id: str) -> bool:
    return clash_id in _consumed_clashes


def consume_clashes(clash_ids: list[str]) -> None:
    for cid in clash_ids:
        if cid in _issued_clashes:
            _issued_clashes[cid]["status"] = "consumed"
        _consumed_clashes.add(cid)


def reset_turn_ledgers() -> None:
    """仅供新回合重置或测试清理使用。"""
    global _turn_seal_cache
    _issued_clashes.clear()
    _consumed_clashes.clear()
    _turn_seal_cache = None


# ==================== 单回合原子令咒扣减 ====================

def consume_command_seal_if_armed(
    state: dict[str, Any],
    summary: str = "",
    chant: str = "",
    defer_log: bool = False,
) -> dict[str, Any] | None:
    """
    若本轮 seal_armed=True 且 command_seals > 0，执行原子扣减（单回合最多扣 1 划）。
    - 在 resolve_clash 阶段调用时传 defer_log=True，缓存扣减结果；
    - 在 commit_turn 阶段调用时补录 chant/summary 并返回最终用于 SSE 广播的载荷。
    - 若 seal_armed=False 且本回合未扣减过，严禁修改 command_seals，直接返回 None。
    """
    global _turn_seal_cache

    if _turn_seal_cache is not None:
        if not defer_log:
            result = dict(_turn_seal_cache)
            result["chant"] = chant or result.get("chant", "")
            result["summary"] = summary or result.get("summary", "")
            _append_command_log(state, result)
            _turn_seal_cache = None
            return result
        return dict(_turn_seal_cache)

    seals = int(state.get("command_seals", 0))
    if not state.get("seal_armed", False) or seals <= 0:
        return None

    stroke_index = 4 - seals  # 3->1, 2->2, 1->3
    intent = state.get("seal_intent")
    state["seal_armed"] = False
    state["seal_intent"] = None
    state["command_seals"] = max(0, seals - 1)

    record = {
        "turn_no": int(state.get("glo_turn", 0)) + 1,
        "stroke_index": stroke_index,
        "intent": intent,
        "chant": chant,
        "summary": summary,
        "style": state.get("seal_style", "fujimaru"),
    }

    if defer_log:
        _turn_seal_cache = record
    else:
        _append_command_log(state, record)

    return dict(record)


def has_pending_consumed_seal() -> bool:
    return _turn_seal_cache is not None


def _append_command_log(state: dict[str, Any], record: dict[str, Any]) -> None:
    log = state.setdefault("command_log", [])
    log.append({
        "turn_no": record["turn_no"],
        "stroke_index": record["stroke_index"],
        "intent": record["intent"],
        "chant": record.get("chant", ""),
        "summary": record.get("summary", ""),
    })


# ==================== 流水账（仅 scene 回合） ====================

def append_run_log(entry: dict[str, Any], log_path: str | Path | None = None) -> None:
    target = Path(log_path) if log_path else Path(RUN_LOG_FILE)
    target.parent.mkdir(parents=True, exist_ok=True)
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        **entry,
    }
    with open(target, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
