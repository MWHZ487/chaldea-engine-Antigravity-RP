"""
Chaldea Engine · 多存档槽位快照与读档模块（V0.2）

完整打包与恢复单局全部真值文件：
- data/state.json
- data/run_log.jsonl（若存在）
- data/sessions/{session_id}/ 全目录：
  characters/、worldbook/、timeline_events.json、world_shadow.json、
  npc_chronicle/、memory.db（单文件 journal_mode=DELETE）、manifest.json

存储路径：data/saves/{slot_id}/
- meta.json      仅含前端 SAVE/LOAD 界面展示所需的脱敏叙事元数据
- state.json     完整状态真值快照
- run_log.jsonl  局内回合日志快照
- session/       完整局内物化目录副本
"""

from __future__ import annotations

import json
import os
import re
import shutil
import stat
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from lore_loader import load_locations
from memory_db import build_diegetic_archive_view
from state_store import (
    DATA_DIR,
    DEFAULT_SESSION_ID,
    RUN_LOG_FILE,
    atomic_write_json,
    get_session_dir,
    load_state,
    reset_turn_ledgers,
    save_state,
)
from summon_engine import BUILTIN_SCENARIO_META

SAVES_DIR = Path(DATA_DIR) / "saves"
SAVES_DIR.mkdir(parents=True, exist_ok=True)

_VALID_SLOT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")


def _safe_rmtree(path: Path) -> None:
    if not path.exists():
        return

    def _onexc(fn, p, _err):
        os.chmod(p, stat.S_IWRITE | stat.S_IREAD)
        fn(p)

    shutil.rmtree(path, onexc=_onexc)


def _validate_slot_id(slot_id: str) -> str | None:
    clean = str(slot_id or "").strip()
    if not _VALID_SLOT_ID_RE.match(clean) or clean.startswith("."):
        return None
    return clean


def _build_slot_meta(
    slot_id: str,
    label: str,
    state: dict[str, Any],
    session_dir: Path,
) -> dict[str, Any]:
    worldline = str(state.get("worldline") or "fsn_fuyuki")
    worldline_title = str((BUILTIN_SCENARIO_META.get(worldline) or {}).get("title") or worldline)
    loc_id = str(state.get("glo_location") or "")
    locs = load_locations(worldline)
    loc_name = str((locs.get(loc_id) or {}).get("name") or loc_id or "未知地点")

    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    slot_bindings = state.get("slot_bindings") or {}
    master_id = slot_bindings.get("player_master") or ((state.get("alive_masters") or [None])[0]) or ""
    master_name = ""
    if master_id:
        mpf = session_dir / "characters" / str(master_id) / "profile.json"
        if mpf.is_file():
            try:
                master_name = str(json.loads(mpf.read_text(encoding="utf-8")).get("true_name") or "")
            except Exception:
                master_name = ""

    # 从 memory.db 取最近一条叙事短语作为存档摘要提示（零技术编号）
    summary_hint = ""
    diegetic = build_diegetic_archive_view(sid)
    if diegetic:
        recents = (diegetic.get("records") or {}).get("recent_entries") or []
        if recents:
            summary_hint = str(recents[-1].get("overview") or "")[:40]

    return {
        "slot_id": slot_id,
        "label": str(label or "").strip() or f"{worldline_title} · 第{state.get('glo_day', 1)}日 第{state.get('glo_turn', 0)}幕",
        "saved_at": datetime.now(timezone.utc).isoformat(),
        "session_id": sid,
        "phase": str(state.get("phase") or "GENESIS"),
        "worldline": worldline,
        "worldline_title": worldline_title,
        "difficulty": str(state.get("difficulty") or "STANDARD"),
        "glo_day": int(state.get("glo_day", 1)),
        "glo_turn": int(state.get("glo_turn", 0)),
        "glo_location": loc_id,
        "glo_location_name": loc_name,
        "glo_time": str(state.get("glo_time") or ""),
        "divergence_band": str(state.get("divergence_band") or "CONVERGENCE"),
        "command_seals": int(state.get("command_seals", 3)),
        "master_name": master_name,
        "summary_hint": summary_hint,
        "has_memory_db": (session_dir / "memory.db").is_file(),
        "has_world_shadow": (session_dir / "world_shadow.json").is_file(),
    }


def save_to_slot(
    slot_id: str,
    label: str = "",
    session_id: str | None = None,
) -> dict[str, Any]:
    """将当前整局状态原子保存至 data/saves/{slot_id}/。"""
    clean_slot = _validate_slot_id(slot_id)
    if not clean_slot:
        return {"ok": False, "error": f"INVALID_SLOT_ID:{slot_id}"}

    state = load_state()
    sid = str(session_id or state.get("session_id") or DEFAULT_SESSION_ID)
    src_session_dir = get_session_dir(sid)

    SAVES_DIR.mkdir(parents=True, exist_ok=True)
    staging_dir = SAVES_DIR / f".tmp_{clean_slot}_{uuid.uuid4().hex[:8]}"
    target_dir = SAVES_DIR / clean_slot

    try:
        staging_dir.mkdir(parents=True, exist_ok=True)
        atomic_write_json(staging_dir / "state.json", state)

        run_log_path = Path(RUN_LOG_FILE)
        if run_log_path.is_file():
            shutil.copy2(run_log_path, staging_dir / "run_log.jsonl")

        dst_session_dir = staging_dir / "session"
        if src_session_dir.is_dir():
            shutil.copytree(src_session_dir, dst_session_dir)
        else:
            dst_session_dir.mkdir(parents=True, exist_ok=True)

        meta = _build_slot_meta(clean_slot, label, state, src_session_dir)
        atomic_write_json(staging_dir / "meta.json", meta)

        # 替换目标槽位：先备份旧槽位再切换，防 Windows 上覆盖中断丢档
        backup_dir: Path | None = None
        if target_dir.exists():
            backup_dir = SAVES_DIR / f".bak_{clean_slot}_{uuid.uuid4().hex[:6]}"
            os.replace(target_dir, backup_dir)
        try:
            os.replace(staging_dir, target_dir)
        except Exception:
            if backup_dir and backup_dir.exists() and not target_dir.exists():
                os.replace(backup_dir, target_dir)
            raise
        finally:
            if backup_dir and backup_dir.exists():
                _safe_rmtree(backup_dir)

        return {"ok": True, "slot_id": clean_slot, "meta": meta}
    except Exception:
        if staging_dir.exists():
            _safe_rmtree(staging_dir)
        raise


def load_from_slot(slot_id: str) -> dict[str, Any]:
    """从 data/saves/{slot_id}/ 完整恢复整局档案并重置回合临时账本。"""
    clean_slot = _validate_slot_id(slot_id)
    if not clean_slot:
        return {"ok": False, "error": f"INVALID_SLOT_ID:{slot_id}"}

    slot_dir = SAVES_DIR / clean_slot
    state_snap = slot_dir / "state.json"
    meta_snap = slot_dir / "meta.json"
    session_snap = slot_dir / "session"
    if not slot_dir.is_dir() or not state_snap.is_file() or not session_snap.is_dir():
        return {"ok": False, "error": f"SAVE_SLOT_NOT_FOUND:{clean_slot}"}

    restored_state = json.loads(state_snap.read_text(encoding="utf-8"))
    meta = json.loads(meta_snap.read_text(encoding="utf-8")) if meta_snap.is_file() else {"slot_id": clean_slot}
    target_sid = str(restored_state.get("session_id") or DEFAULT_SESSION_ID)

    # 先拷贝到同目录临时目录，再原子替换目标 session 目录
    target_session_dir = get_session_dir(target_sid)
    parent_sessions = target_session_dir.parent
    tmp_restore = parent_sessions / f".restore_{target_sid}_{uuid.uuid4().hex[:8]}"
    bak_session: Path | None = None
    try:
        shutil.copytree(session_snap, tmp_restore)
        if target_session_dir.exists():
            bak_session = parent_sessions / f".bak_{target_sid}_{uuid.uuid4().hex[:6]}"
            os.replace(target_session_dir, bak_session)
        try:
            os.replace(tmp_restore, target_session_dir)
        except Exception:
            if bak_session and bak_session.exists() and not target_session_dir.exists():
                os.replace(bak_session, target_session_dir)
            raise
        finally:
            if bak_session and bak_session.exists():
                _safe_rmtree(bak_session)
    except Exception:
        if tmp_restore.exists():
            _safe_rmtree(tmp_restore)
        raise

    # 恢复 run_log.jsonl（若快照中无日志则清空旧日志，避免串入未来幕记录）
    snap_log = slot_dir / "run_log.jsonl"
    live_log = Path(RUN_LOG_FILE)
    if snap_log.is_file():
        shutil.copy2(snap_log, live_log)
    elif live_log.is_file():
        live_log.unlink()

    save_state(restored_state)
    reset_turn_ledgers()

    return {
        "ok": True,
        "slot_id": clean_slot,
        "meta": meta,
        "state": restored_state,
    }


def list_save_slots() -> list[dict[str, Any]]:
    """列出全部可用存档槽位元数据（按保存时间倒序）。"""
    if not SAVES_DIR.is_dir():
        return []
    slots: list[dict[str, Any]] = []
    for d in SAVES_DIR.iterdir():
        if not d.is_dir() or d.name.startswith("."):
            continue
        mf = d / "meta.json"
        if not mf.is_file():
            continue
        try:
            slots.append(json.loads(mf.read_text(encoding="utf-8")))
        except Exception:
            continue
    slots.sort(key=lambda x: str(x.get("saved_at") or ""), reverse=True)
    return slots


def delete_save_slot(slot_id: str) -> dict[str, Any]:
    """删除指定存档槽位。"""
    clean_slot = _validate_slot_id(slot_id)
    if not clean_slot:
        return {"ok": False, "error": f"INVALID_SLOT_ID:{slot_id}"}
    target_dir = SAVES_DIR / clean_slot
    if not target_dir.is_dir():
        return {"ok": False, "error": f"SAVE_SLOT_NOT_FOUND:{clean_slot}"}
    _safe_rmtree(target_dir)
    return {"ok": True, "slot_id": clean_slot, "deleted": True}
