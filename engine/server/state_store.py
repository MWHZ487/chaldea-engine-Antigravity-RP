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
import re
import shutil
import stat
import tempfile
import time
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
HOURS_PER_SHADOW_TICK: int = 4
SLOT_DEFAULT_HOUR: dict[str, int] = {
    "清晨": 6,
    "午后": 13,
    "黄昏": 17,
    "深夜": 22,
}
TIME_SLOT_ALIASES: dict[str, str] = {
    "黎明": "清晨", "破晓": "清晨", "拂晓": "清晨", "早晨": "清晨", "早上": "清晨",
    "晨间": "清晨", "清早": "清晨", "晨": "清晨", "早": "清晨",
    "上午": "午后", "正午": "午后", "中午": "午后", "晌午": "午后", "白昼": "午后",
    "白天": "午后", "日间": "午后", "午间": "午后", "下午": "午后", "午": "午后",
    "傍晚": "黄昏", "日暮": "黄昏", "薄暮": "黄昏", "日落": "黄昏", "夕阳": "黄昏",
    "暮色": "黄昏", "晚霞": "黄昏",
    "入夜": "深夜", "夜晚": "深夜", "夜间": "深夜", "晚上": "深夜", "夜里": "深夜",
    "子夜": "深夜", "午夜": "深夜", "半夜": "深夜", "凌晨": "深夜", "夜": "深夜",
}
BODY_PARTS: tuple[str, ...] = (
    "head", "chest", "left_arm", "right_arm", "legs", "feet", "attire"
)

_VALID_ENTITY_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")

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
        for attempt in range(5):
            try:
                os.replace(tmp_name, target)
                break
            except PermissionError:
                if attempt == 4:
                    raise
                time.sleep(0.015 * (attempt + 1))
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise


def load_state(state_path: str | Path | None = None) -> dict[str, Any]:
    defaults: dict[str, Any] = {
        "phase": "GENESIS",
        "worldline": "",
        "session_id": DEFAULT_SESSION_ID,
        "difficulty": "STANDARD",
        "worldline_mode": "LOOSE",
        "start_mode": "master",
        "master_id": None,
        "player_servant": None,
        "inherited_from": None,
        "completed_worldlines": [],
        "glo_day": 1,
        "glo_turn": 0,
        "glo_location": "",
        "glo_time": "深夜",
        "glo_hour": 22,
        "weather": "",
        "divergence_band": "CONVERGENCE",
        "worldbook_visibility": "mage_common",
        "slot_bindings": {},
        "revealed_facts": [],
        "command_seals": 3,
        "seal_style": "fujimaru",
        "seal_armed": False,
        "seal_intent": None,
        "command_log": [],
        "alive_servants": [],
        "alive_masters": [],
        "dead_servants": [],
        "dead_masters": [],
        "departed_masters": [],
        "present_entities": [],
        "active_facets": {},
        "bonds": {},
        "body_status": {},
        "opening_context": {},
        "war_roster": {},
        "slot_locks": {},
        "plot_anchors_override": {},
        "sandbox_switches": {},
        "unlocked_worldbook": {},
        "ending_state": {
            "can_conclude": False,
            "unlock_reasons": [],
            "end_signals": [],
            "proposal": None,
            "last_archive_id": None,
        },
    }
    target = Path(state_path) if state_path else Path(STATE_FILE)
    if target.exists():
        loaded = json.loads(target.read_text(encoding="utf-8"))
        has_hour = "glo_hour" in loaded and loaded.get("glo_hour") is not None
        for k, v in defaults.items():
            loaded.setdefault(k, v)
        if not has_hour:
            loaded["glo_hour"] = SLOT_DEFAULT_HOUR.get(str(loaded.get("glo_time") or "深夜"), 22)
        return loaded
    return defaults


def reset_runtime_state(session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any]:
    """
    将当前运行态彻底重置回初始创世状态（phase=GENESIS）：
    - 重写 data/state.json 为初始默认值；
    - 清理 data/run_log.jsonl 与 data/sessions/{session_id}/；
    - 清空内存中的交锋账本与令咒缓存；
    - 保留 data/saves/ 手动存档槽位与 data/legacy_archives/ 历代档案。
    """
    global _turn_seal_cache
    _issued_clashes.clear()
    _consumed_clashes.clear()
    _turn_seal_cache = None

    state_path = Path(STATE_FILE)
    if state_path.exists():
        state_path.unlink()
    run_log_path = Path(RUN_LOG_FILE)
    if run_log_path.exists():
        run_log_path.unlink()

    session_dir = get_session_dir(session_id)
    if session_dir.exists():
        def _onexc(fn, p, _err):
            os.chmod(p, stat.S_IWRITE | stat.S_IREAD)
            fn(p)
        shutil.rmtree(session_dir, onexc=_onexc)

    fresh = load_state()
    fresh["session_id"] = session_id
    save_state(fresh)
    return fresh


def save_state(state: dict[str, Any], state_path: str | Path | None = None) -> None:
    target = Path(state_path) if state_path else Path(STATE_FILE)
    atomic_write_json(target, state)


def advance_time_slot(current_slot: str, steps: int) -> str:
    if current_slot not in TIME_SLOTS:
        return TIME_SLOTS[0]
    idx = TIME_SLOTS.index(current_slot)
    return TIME_SLOTS[(idx + steps) % len(TIME_SLOTS)]


def format_day_label(day: int | None) -> str:
    """将天数格式化为人类可读标签（兼容 Day 0 前夜与战前负天数）。"""
    d = int(day) if day is not None else 1
    if d == 0:
        return "序幕前夜"
    if d < 0:
        return f"开战前 {abs(d)} 日"
    return f"第 {d} 日"


def advance_day_and_slot(current_day: int, current_slot: str, steps: int) -> tuple[int, str]:
    """推进时段并在跨过「深夜 -> 清晨」时同步自增天数（支持 Day <= 0 战前阶段）。"""
    day = int(current_day) if current_day is not None else 1
    idx = TIME_SLOTS.index(current_slot) if current_slot in TIME_SLOTS else 0
    total = idx + max(0, int(steps or 0))
    day_delta, new_idx = divmod(total, len(TIME_SLOTS))
    return day + day_delta, TIME_SLOTS[new_idx]


def hour_to_time_slot(hour: int) -> str:
    """将 0–23 小时映射至兼容旧前端/旧存档的 4 档粗时段。"""
    h = int(hour) % 24
    if 5 <= h <= 8:
        return "清晨"
    if 9 <= h <= 15:
        return "午后"
    if 16 <= h <= 18:
        return "黄昏"
    return "深夜"


def normalize_time_slot(raw_slot: Any, hour: Any = None) -> str | None:
    """将时段值归一到 4 档标准 TIME_SLOTS；支持常见中文近义词与 hour 精确推算，无法识别时返回 None。"""
    s = str(raw_slot or "").strip()
    if s in TIME_SLOTS:
        return s
    has_valid_hour = isinstance(hour, int) and not isinstance(hour, bool) and 0 <= hour <= 23
    if (not s or s in TIME_SLOT_ALIASES) and has_valid_hour:
        return hour_to_time_slot(hour)
    if s in TIME_SLOT_ALIASES:
        return TIME_SLOT_ALIASES[s]
    return None


def format_hour(hour: int) -> str:
    return f"{int(hour) % 24:02d}:00"


def advance_day_and_hour(current_day: int, current_hour: int, hours: int) -> tuple[int, int, str]:
    """按整点小时推进时间（不限上限，支持 Day <= 0），返回 (new_day, new_hour, mapped_time_slot)。"""
    day = int(current_day) if current_day is not None else 1
    h = int(current_hour) % 24
    delta_h = max(0, int(hours or 0))
    day_delta, new_hour = divmod(h + delta_h, 24)
    return day + day_delta, new_hour, hour_to_time_slot(new_hour)


def hour_to_absolute_index(day: int, hour: int) -> int:
    """将 (glo_day, glo_hour) 转为单调小时序号（支持 Day <= 0 战前阶段），用于事件窗口范围判定。"""
    d = int(day) if day is not None else 1
    h = int(hour) % 24
    return (d - 1) * 24 + h


def event_window_to_abs_hour(day: int, time_slot: str | None = None, hour: int | None = None) -> int:
    """将事件 window（兼容旧 time_slot 与新 hour）换算为绝对小时序号。"""
    if hour is not None:
        return hour_to_absolute_index(day, int(hour))
    return hour_to_absolute_index(day, SLOT_DEFAULT_HOUR.get(str(time_slot or "深夜"), 22))


def slot_to_absolute_index(day: int, slot: str) -> int:
    """将 (glo_day, glo_time) 转为单调时段序号（支持 Day <= 0），用于零开销计算 age_slots。"""
    d = int(day) if day is not None else 1
    idx = TIME_SLOTS.index(slot) if slot in TIME_SLOTS else 0
    return (d - 1) * len(TIME_SLOTS) + idx


# ==================== 局内暗箱（world_shadow.json）与 NPC 独立纪年（npc_chronicle/） ====================

def get_world_shadow_path(session_id: str = DEFAULT_SESSION_ID) -> Path:
    return get_session_dir(session_id) / "world_shadow.json"


def load_world_shadow(session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any] | None:
    path = get_world_shadow_path(session_id)
    if not path.is_file():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def save_world_shadow(shadow: dict[str, Any], session_id: str = DEFAULT_SESSION_ID) -> None:
    atomic_write_json(get_world_shadow_path(session_id), shadow)


def get_npc_chronicle_dir(session_id: str = DEFAULT_SESSION_ID) -> Path:
    path = get_session_dir(session_id) / "npc_chronicle"
    path.mkdir(parents=True, exist_ok=True)
    return path


def append_npc_chronicle(
    char_id: str,
    entry: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> Path:
    """将 AI 推演的幕后行动按角色独立追加写入 data/sessions/{session_id}/npc_chronicle/{char_id}.jsonl。"""
    clean_id = str(char_id or "").strip()
    if not _VALID_ENTITY_ID_RE.match(clean_id):
        raise ValueError(f"非法角色 ID（禁止路径穿越）：{clean_id!r}")
    target = get_npc_chronicle_dir(session_id) / f"{clean_id}.jsonl"
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        **entry,
    }
    with open(target, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return target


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

def apply_withdrawal(state: dict[str, Any], entity_id: str) -> bool:
    """将存活御主标记为离开战场/弃权/失能（写入 departed_masters，不动 dead_masters）。"""
    eid = str(entity_id or "").strip()
    if not eid:
        return False
    changed = False
    for key in ("alive_masters", "present_entities"):
        arr = list(state.get(key) or [])
        if eid in arr:
            arr.remove(eid)
            state[key] = arr
            changed = True
    dep = list(state.get("departed_masters") or [])
    if eid not in dep:
        dep.append(eid)
        state["departed_masters"] = dep
        changed = True
    return changed


def append_run_log(entry: dict[str, Any], log_path: str | Path | None = None) -> None:
    target = Path(log_path) if log_path else Path(RUN_LOG_FILE)
    target.parent.mkdir(parents=True, exist_ok=True)
    record = {
        "ts": datetime.now(timezone.utc).isoformat(),
        **entry,
    }
    with open(target, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
