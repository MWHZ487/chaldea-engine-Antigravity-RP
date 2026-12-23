"""
Chaldea Engine · 型月整合叙事记忆压缩引擎（SQLite 单文件记忆库）

设计理念（融合星·数据库双层索引 + 飞行模式大总结 + CJK BM25 回溯，并原生贴合型月世界观）：
1. 单文件原子化：每局独立存放于 data/sessions/{session_id}/memory.db（journal_mode=DELETE），
   无 -wal/-shm 伴生文件，天然支持存档槽整包快照与精准回滚。
2. 零状态重叠：硬数值/体况/令咒/5维羁绊归 state.json；暗箱推演归 world_shadow.json；
   本库专管「叙事记忆层」（原文滑窗、AMXXXX 双层编年史、ARCxx 不可变大总结、迷雾观测档案、
   契约伏笔、礼装/圣遗物/工房据点、已显影暗箱检索镜像）。
3. 轻重分离 + 纯净 RP：每幕 commit_turn 仅静默写入原文与 ≤30 字概览 + 增量软表；
   每 4 幕触发批量客观纪要补录，每 15 条可见已填实纪要触发飞行模式阶段大总结（运行时隐藏投影，
   物理永不删除）；达换窗阈值时静默提示新开对话调用 resume_session 替代宿主 /compact。
4. 严守信息迷雾：entity_dossier 内置 true_name_known 锁（未看破真名严禁输出真名与阵营）；
   revealed_shadow_index 严禁索引未显影暗箱事实。
"""

from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from lore_loader import get_must_read_world_lore
from state_store import (
    DEFAULT_SESSION_ID,
    SLOT_DEFAULT_HOUR,
    format_day_label,
    format_hour,
    get_session_dir,
)

# ==================== 枚举常量与默认阈值 ====================

VALID_INTEL_LEVELS: frozenset[str] = frozenset({"LV1", "LV2", "LV3", "LV4"})
VALID_ROLE_TYPES: frozenset[str] = frozenset({
    "servant", "master", "human", "dead_apostle", "executor", "other",
})
VALID_PLOT_CATEGORIES: frozenset[str] = frozenset({
    "vow", "alliance", "geas", "foreshadow", "objective",
})
VALID_PLOT_STATUSES: frozenset[str] = frozenset({
    "active", "fulfilled", "broken", "expired",
})
VALID_ASSET_TYPES: frozenset[str] = frozenset({
    "mystic_code", "catalyst", "keepsake", "workshop", "leyline",
})
VALID_ASSET_STATUSES: frozenset[str] = frozenset({
    "intact", "damaged", "consumed", "lost", "destroyed",
})

PLOT_CATEGORY_LABELS: dict[str, str] = {
    "vow": "誓言约定",
    "alliance": "停战同盟",
    "geas": "魔术约束",
    "foreshadow": "未明线索",
    "objective": "阶段目标",
}

ASSET_TYPE_LABELS: dict[str, str] = {
    "mystic_code": "魔术礼装",
    "catalyst": "圣遗物",
    "keepsake": "纪念信物",
    "workshop": "魔术工房",
    "leyline": "灵脉据点",
}

ASSET_STATUS_LABELS: dict[str, str] = {
    "intact": "完好",
    "damaged": "受损",
    "consumed": "已消耗",
    "lost": "遗失",
    "destroyed": "已毁",
}

BACKFILL_BATCH_TRIGGER: int = 4
BIG_SUMMARY_TRIGGER: int = 15
ROLLOVER_TURN_TRIGGER: int = 14
ROLLOVER_CHAR_TRIGGER: int = 28000
DEFAULT_RECENT_TURNS: int = 5

_BM25_K1: float = 1.5
_BM25_B: float = 0.75
_TOKEN_SPLIT_RE = re.compile(r"[a-z0-9_]+|[\u3400-\u9fff]+", re.I)
_CJK_RUN_RE = re.compile(r"^[\u3400-\u9fff]+$")
_CODE_INDEX_RE = re.compile(r"^(?:AM|SH|ARC)\d{2,6}$", re.I)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS session_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS turn_transcripts (
    turn_no INTEGER PRIMARY KEY,
    glo_day INTEGER NOT NULL DEFAULT 1,
    time_slot TEXT NOT NULL DEFAULT '',
    location_id TEXT NOT NULL DEFAULT '',
    location_name TEXT NOT NULL DEFAULT '',
    segments_json TEXT NOT NULL DEFAULT '[]',
    plain_text TEXT NOT NULL DEFAULT '',
    char_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS big_summary (
    summary_id INTEGER PRIMARY KEY AUTOINCREMENT,
    arc_code TEXT NOT NULL UNIQUE,
    arc_title TEXT NOT NULL,
    from_code TEXT NOT NULL,
    to_code TEXT NOT NULL,
    from_turn INTEGER NOT NULL,
    to_turn INTEGER NOT NULL,
    from_day INTEGER NOT NULL,
    to_day INTEGER NOT NULL,
    summary_text TEXT NOT NULL,
    divergence_snapshot TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chronicle (
    row_id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_index TEXT NOT NULL UNIQUE,
    turn_no INTEGER NOT NULL UNIQUE,
    glo_day INTEGER NOT NULL DEFAULT 1,
    time_slot TEXT NOT NULL DEFAULT '',
    location_id TEXT NOT NULL DEFAULT '',
    location_name TEXT NOT NULL DEFAULT '',
    present_chars_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL,
    chronicle_text TEXT NOT NULL DEFAULT '',
    detail_status TEXT NOT NULL DEFAULT 'pending',
    hidden_by_summary_id INTEGER REFERENCES big_summary(summary_id),
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chronicle_visibility
    ON chronicle (hidden_by_summary_id, detail_status, turn_no);

CREATE TABLE IF NOT EXISTS entity_dossier (
    char_id TEXT PRIMARY KEY,
    facet_id TEXT NOT NULL DEFAULT '',
    role_type TEXT NOT NULL DEFAULT 'other',
    true_name TEXT NOT NULL DEFAULT '',
    known_alias TEXT NOT NULL DEFAULT '',
    true_name_known INTEGER NOT NULL DEFAULT 0,
    intel_level TEXT NOT NULL DEFAULT 'LV1',
    known_class TEXT NOT NULL DEFAULT '',
    known_contract TEXT NOT NULL DEFAULT '',
    known_abilities_json TEXT NOT NULL DEFAULT '[]',
    impression_note TEXT NOT NULL DEFAULT '',
    exposed_secrets_json TEXT NOT NULL DEFAULT '[]',
    last_seen_day INTEGER NOT NULL DEFAULT 1,
    last_seen_location TEXT NOT NULL DEFAULT '',
    status_note TEXT NOT NULL DEFAULT '',
    updated_turn INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS covenants_and_plots (
    plot_id TEXT PRIMARY KEY,
    category TEXT NOT NULL DEFAULT 'foreshadow',
    title TEXT NOT NULL,
    parties_json TEXT NOT NULL DEFAULT '[]',
    detail TEXT NOT NULL DEFAULT '',
    deadline_note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    origin_code TEXT NOT NULL DEFAULT '',
    resolved_code TEXT NOT NULL DEFAULT '',
    updated_turn INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mystic_assets (
    asset_id TEXT PRIMARY KEY,
    asset_type TEXT NOT NULL DEFAULT 'keepsake',
    name TEXT NOT NULL,
    owner_or_holder TEXT NOT NULL DEFAULT '',
    location_id TEXT NOT NULL DEFAULT '',
    significance_and_effect TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'intact',
    origin_code TEXT NOT NULL DEFAULT '',
    updated_turn INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS revealed_shadow_index (
    shadow_idx_id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_index TEXT NOT NULL UNIQUE,
    fact_id TEXT NOT NULL UNIQUE,
    location_id TEXT NOT NULL DEFAULT '',
    actors_json TEXT NOT NULL DEFAULT '[]',
    revealed_turn INTEGER NOT NULL DEFAULT 0,
    glo_day INTEGER NOT NULL DEFAULT 1,
    time_slot TEXT NOT NULL DEFAULT '',
    summary_text TEXT NOT NULL DEFAULT '',
    detail_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
"""


# ==================== 底层连接与元数据工具 ====================

def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_memory_db_path(session_id: str = DEFAULT_SESSION_ID) -> Path:
    return get_session_dir(session_id) / "memory.db"


def has_memory_db(session_id: str = DEFAULT_SESSION_ID) -> bool:
    return get_memory_db_path(session_id).is_file()


@contextmanager
def _connect(session_id: str = DEFAULT_SESSION_ID, *, ensure_schema: bool = True) -> Iterator[sqlite3.Connection]:
    db_path = get_memory_db_path(session_id)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=DELETE;")
        conn.execute("PRAGMA foreign_keys=ON;")
        if ensure_schema:
            conn.executescript(SCHEMA_SQL)
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _get_meta(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM session_meta WHERE key = ?", (key,)).fetchone()
    return str(row["value"]) if row else default


def _get_meta_int(conn: sqlite3.Connection, key: str, default: int = 0) -> int:
    raw = _get_meta(conn, key, "")
    try:
        return int(raw)
    except (TypeError, ValueError):
        return default


def _set_meta(conn: sqlite3.Connection, key: str, value: Any) -> None:
    conn.execute(
        "INSERT INTO session_meta (key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, str(value)),
    )


def _alloc_seq(conn: sqlite3.Connection, meta_key: str, prefix: str, width: int = 4) -> str:
    seq = max(1, _get_meta_int(conn, meta_key, 1))
    _set_meta(conn, meta_key, seq + 1)
    return f"{prefix}{seq:0{width}d}"


def _load_json_list(raw: Any) -> list[Any]:
    if isinstance(raw, list):
        return list(raw)
    try:
        parsed = json.loads(str(raw or "[]"))
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def _dedup_str_list(items: list[Any]) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for item in items:
        s = str(item or "").strip()
        if s and s not in seen:
            seen.add(s)
            out.append(s)
    return out


def _read_session_char_profile(char_id: str, session_id: str) -> dict[str, Any]:
    path = get_session_dir(session_id) / "characters" / char_id / "profile.json"
    if path.is_file():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def _segments_to_plain_text(segments: list[dict[str, Any]]) -> str:
    lines: list[str] = []
    for seg in segments or []:
        if not isinstance(seg, dict):
            continue
        stype = str(seg.get("type") or "narration")
        text = str(seg.get("text") or "").strip()
        if not text:
            continue
        speaker = str(seg.get("speaker") or "").strip()
        if stype == "dialogue" and speaker:
            lines.append(f"【{speaker}】「{text}」")
        elif stype == "thought" and speaker:
            lines.append(f"（{speaker}心声）{text}")
        else:
            lines.append(text)
    return "\n".join(lines)


def _infer_role_type(prof: dict[str, Any], char_id: str, master_id: str | None = None) -> str:
    if prof.get("class_name"):
        return "servant"
    if master_id and char_id == master_id:
        return "master"
    raw_role = str(prof.get("role_type") or "").strip().lower()
    if raw_role in VALID_ROLE_TYPES:
        return raw_role
    return "master" if prof.get("is_master") else "human"


def _default_fog_alias(prof: dict[str, Any], role_type: str) -> str:
    cls = str(prof.get("class_name") or "").strip()
    if cls:
        return f"身份未明的 {cls}"
    if role_type == "master":
        return "身份未明的御主"
    return "身份未明者"


# ==================== 1. 创世建库与迷雾初始档 ====================

def init_memory_db(
    state: dict[str, Any],
    session_id: str | None = None,
    *,
    reset: bool = True,
    master_id: str | None = None,
    known_true_name_ids: list[str] | None = None,
) -> dict[str, Any]:
    """
    创世锁单时初始化 data/sessions/{session_id}/memory.db：
    - reset=True 时清空重建本局记忆库。
    - 严守情报迷雾：仅为主角（master_id）、明确已知真名者（known_true_name_ids）及开场在场角色建初始行；
      未明确已知真名的非主角角色强制 true_name_known=0、以代号建档，未在场敌人绝不提前建行。
    """
    sid = session_id or str(state.get("session_id") or DEFAULT_SESSION_ID)
    db_path = get_memory_db_path(sid)
    if reset and db_path.exists():
        os.remove(db_path)

    start_mode = str(state.get("start_mode") or "master").strip().lower()
    is_servant_start = start_mode in ("servant", "inherit_servant")
    player_sv = str(state.get("player_servant") or "").strip() or None
    contract = dict((state.get("opening_context") or {}).get("servant_contract") or {})
    summon_route = str(contract.get("summon_route") or "").strip().lower()

    known_set = {str(x).strip() for x in (known_true_name_ids or []) if str(x).strip()}
    if is_servant_start:
        if player_sv:
            known_set.add(player_sv)
        if master_id and summon_route == "canon_master":
            known_set.add(str(master_id).strip())
    elif master_id:
        known_set.add(str(master_id).strip())

    present_list = [str(x).strip() for x in (state.get("present_entities") or []) if str(x).strip()]
    seed_ids = _dedup_str_list(([player_sv] if player_sv else []) + ([master_id] if master_id else []) + list(known_set) + present_list)
    active_facets = state.get("active_facets") or {}
    cur_day = int(state.get("glo_day", 1))
    cur_loc = str(state.get("glo_location") or "")

    seeded = 0
    with _connect(sid) as conn:
        _set_meta(conn, "schema_version", "1")
        _set_meta(conn, "session_id", sid)
        _set_meta(conn, "worldline", str(state.get("worldline") or ""))
        _set_meta(conn, "master_id", str(master_id or ""))
        _set_meta(conn, "player_servant", str(player_sv or ""))
        _set_meta(conn, "last_rollover_turn", int(state.get("glo_turn", 0)))
        _set_meta(conn, "turns_since_rollover", 0)
        _set_meta(conn, "chars_since_rollover", 0)
        if _get_meta(conn, "next_am_seq", "") == "":
            _set_meta(conn, "next_am_seq", 1)
        if _get_meta(conn, "next_arc_seq", "") == "":
            _set_meta(conn, "next_arc_seq", 1)
        if _get_meta(conn, "next_sh_seq", "") == "":
            _set_meta(conn, "next_sh_seq", 1)

        for cid in seed_ids:
            prof = _read_session_char_profile(cid, sid)
            role_type = _infer_role_type(prof, cid, master_id=master_id)
            true_name = str(prof.get("true_name") or cid).strip()
            cls = str(prof.get("class_name") or "").strip()
            is_known = 1 if cid in known_set else 0
            known_contract_str = ""
            if is_servant_start and player_sv and cid == player_sv:
                intel = "LV4"
            elif (not is_servant_start) and master_id and cid == master_id:
                intel = "LV4"
            elif is_servant_start and master_id and cid == master_id and summon_route != "canon_master":
                intel = "LV1"
                known_contract_str = "刚以召唤阵与你缔结契约的御主（尚未互通姓名）"
            elif is_known:
                intel = "LV2"
            else:
                intel = "LV1"
            if is_servant_start and master_id and cid == master_id and not is_known:
                alias = "契约御主"
            else:
                alias = true_name if is_known else _default_fog_alias(prof, role_type)

            conn.execute(
                """
                INSERT OR IGNORE INTO entity_dossier (
                    char_id, facet_id, role_type, true_name, known_alias,
                    true_name_known, intel_level, known_class, known_contract,
                    known_abilities_json, impression_note, exposed_secrets_json,
                    last_seen_day, last_seen_location, status_note, updated_turn
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '', '[]', ?, ?, ?, ?)
                """,
                (
                    cid,
                    str(active_facets.get(cid) or ""),
                    role_type,
                    true_name,
                    alias,
                    is_known,
                    intel,
                    cls,
                    known_contract_str,
                    cur_day,
                    cur_loc,
                    "开局在场" if cid in present_list else "已建档",
                    int(state.get("glo_turn", 0)),
                ),
            )
            seeded += 1

    return {
        "ok": True,
        "db_path": f"data/sessions/{sid}/memory.db",
        "seeded_dossiers": seeded,
    }


# ==================== 2. 增量软表写入辅助（dossier / plot / asset） ====================

def _apply_dossier_updates(
    conn: sqlite3.Connection,
    updates: list[dict[str, Any]],
    *,
    state: dict[str, Any],
    turn_no: int,
    session_id: str,
) -> int:
    count = 0
    active_facets = state.get("active_facets") or {}
    cur_day = int(state.get("glo_day", 1))
    cur_loc = str(state.get("glo_location") or "")
    master_id = _get_meta(conn, "master_id", "")

    for item in updates or []:
        if not isinstance(item, dict):
            continue
        cid = str(item.get("char_id") or "").strip()
        if not cid:
            continue
        existing = conn.execute(
            "SELECT * FROM entity_dossier WHERE char_id = ?", (cid,)
        ).fetchone()
        prof = _read_session_char_profile(cid, session_id)

        if existing is None:
            role_type = str(item.get("role_type") or "").strip().lower()
            if role_type not in VALID_ROLE_TYPES:
                role_type = _infer_role_type(prof, cid, master_id=master_id)
            true_name = str(item.get("true_name") or prof.get("true_name") or cid).strip()
            tnk = 1 if bool(item.get("true_name_known", False)) else 0
            known_alias = str(item.get("known_alias") or (true_name if tnk else _default_fog_alias(prof, role_type))).strip()
            intel = str(item.get("intel_level") or ("LV2" if tnk else "LV1")).upper()
            if intel not in VALID_INTEL_LEVELS:
                intel = "LV1"
            known_class = str(item.get("known_class") or prof.get("class_name") or "").strip()
            known_contract = str(item.get("known_contract") or "").strip()
            abilities = _dedup_str_list(
                list(item.get("known_abilities") or []) + list(item.get("known_abilities_add") or [])
            )
            secrets = _dedup_str_list(
                list(item.get("exposed_secrets") or []) + list(item.get("exposed_secrets_add") or [])
            )
            conn.execute(
                """
                INSERT INTO entity_dossier (
                    char_id, facet_id, role_type, true_name, known_alias,
                    true_name_known, intel_level, known_class, known_contract,
                    known_abilities_json, impression_note, exposed_secrets_json,
                    last_seen_day, last_seen_location, status_note, updated_turn
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cid,
                    str(item.get("facet_id") or active_facets.get(cid) or ""),
                    role_type,
                    true_name,
                    known_alias,
                    tnk,
                    intel,
                    known_class,
                    known_contract,
                    json.dumps(abilities, ensure_ascii=False),
                    str(item.get("impression_note") or "").strip(),
                    json.dumps(secrets, ensure_ascii=False),
                    int(item.get("last_seen_day") or cur_day),
                    str(item.get("last_seen_location") or cur_loc),
                    str(item.get("status_note") or "").strip(),
                    turn_no,
                ),
            )
        else:
            role_type = str(item.get("role_type") or existing["role_type"]).strip().lower()
            if role_type not in VALID_ROLE_TYPES:
                role_type = existing["role_type"]
            tnk = existing["true_name_known"]
            if "true_name_known" in item and item["true_name_known"] is not None:
                tnk = 1 if bool(item["true_name_known"]) else 0
            true_name = str(item.get("true_name") or existing["true_name"] or prof.get("true_name") or cid).strip()
            known_alias = str(item.get("known_alias") or existing["known_alias"]).strip()
            if tnk == 1 and not item.get("known_alias") and (not known_alias or known_alias.startswith("身份未明")):
                known_alias = true_name
            intel = str(item.get("intel_level") or existing["intel_level"]).upper()
            if intel not in VALID_INTEL_LEVELS:
                intel = existing["intel_level"]
            known_class = str(item["known_class"]).strip() if "known_class" in item and item["known_class"] is not None else existing["known_class"]
            known_contract = str(item["known_contract"]).strip() if "known_contract" in item and item["known_contract"] is not None else existing["known_contract"]

            if "known_abilities" in item and isinstance(item["known_abilities"], list):
                abilities = _dedup_str_list(item["known_abilities"])
            else:
                abilities = _dedup_str_list(
                    _load_json_list(existing["known_abilities_json"]) + list(item.get("known_abilities_add") or [])
                )
            if "exposed_secrets" in item and isinstance(item["exposed_secrets"], list):
                secrets = _dedup_str_list(item["exposed_secrets"])
            else:
                secrets = _dedup_str_list(
                    _load_json_list(existing["exposed_secrets_json"]) + list(item.get("exposed_secrets_add") or [])
                )

            impression = str(item["impression_note"]).strip() if "impression_note" in item and item["impression_note"] is not None else existing["impression_note"]
            status_note = str(item["status_note"]).strip() if "status_note" in item and item["status_note"] is not None else existing["status_note"]
            last_day = int(item.get("last_seen_day") or cur_day)
            last_loc = str(item.get("last_seen_location") or cur_loc or existing["last_seen_location"])
            facet_id = str(item.get("facet_id") or existing["facet_id"] or active_facets.get(cid) or "")

            conn.execute(
                """
                UPDATE entity_dossier SET
                    facet_id = ?, role_type = ?, true_name = ?, known_alias = ?,
                    true_name_known = ?, intel_level = ?, known_class = ?, known_contract = ?,
                    known_abilities_json = ?, impression_note = ?, exposed_secrets_json = ?,
                    last_seen_day = ?, last_seen_location = ?, status_note = ?, updated_turn = ?
                WHERE char_id = ?
                """,
                (
                    facet_id, role_type, true_name, known_alias,
                    tnk, intel, known_class, known_contract,
                    json.dumps(abilities, ensure_ascii=False),
                    impression,
                    json.dumps(secrets, ensure_ascii=False),
                    last_day, last_loc, status_note, turn_no, cid,
                ),
            )
        count += 1
    return count


def _apply_plot_updates(
    conn: sqlite3.Connection,
    updates: list[dict[str, Any]],
    *,
    turn_no: int,
    origin_code: str,
) -> int:
    count = 0
    for item in updates or []:
        if not isinstance(item, dict):
            continue
        plot_id = str(item.get("plot_id") or "").strip() or f"plt_{uuid.uuid4().hex[:8]}"
        existing = conn.execute(
            "SELECT * FROM covenants_and_plots WHERE plot_id = ?", (plot_id,)
        ).fetchone()

        if existing is None:
            title = str(item.get("title") or "").strip()
            if not title:
                continue
            cat = str(item.get("category") or "foreshadow").strip().lower()
            if cat not in VALID_PLOT_CATEGORIES:
                cat = "foreshadow"
            status = str(item.get("status") or "active").strip().lower()
            if status not in VALID_PLOT_STATUSES:
                status = "active"
            parties = _dedup_str_list(item.get("parties") or [])
            resolved = str(item.get("resolved_code") or (origin_code if status != "active" else ""))
            conn.execute(
                """
                INSERT INTO covenants_and_plots (
                    plot_id, category, title, parties_json, detail,
                    deadline_note, status, origin_code, resolved_code, updated_turn
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    plot_id,
                    cat,
                    title,
                    json.dumps(parties, ensure_ascii=False),
                    str(item.get("detail") or "").strip(),
                    str(item.get("deadline_note") or "").strip(),
                    status,
                    str(item.get("origin_code") or origin_code),
                    resolved,
                    turn_no,
                ),
            )
        else:
            cat = str(item.get("category") or existing["category"]).strip().lower()
            if cat not in VALID_PLOT_CATEGORIES:
                cat = existing["category"]
            status = str(item.get("status") or existing["status"]).strip().lower()
            if status not in VALID_PLOT_STATUSES:
                status = existing["status"]
            title = str(item.get("title") or existing["title"]).strip()
            parties = (
                _dedup_str_list(item["parties"])
                if "parties" in item and isinstance(item["parties"], list)
                else _load_json_list(existing["parties_json"])
            )
            detail = str(item["detail"]).strip() if "detail" in item and item["detail"] is not None else existing["detail"]
            deadline = str(item["deadline_note"]).strip() if "deadline_note" in item and item["deadline_note"] is not None else existing["deadline_note"]
            resolved = str(item.get("resolved_code") or existing["resolved_code"])
            if status != "active" and not resolved:
                resolved = origin_code
            conn.execute(
                """
                UPDATE covenants_and_plots SET
                    category = ?, title = ?, parties_json = ?, detail = ?,
                    deadline_note = ?, status = ?, resolved_code = ?, updated_turn = ?
                WHERE plot_id = ?
                """,
                (
                    cat, title, json.dumps(parties, ensure_ascii=False), detail,
                    deadline, status, resolved, turn_no, plot_id,
                ),
            )
        count += 1
    return count


def _apply_asset_updates(
    conn: sqlite3.Connection,
    updates: list[dict[str, Any]],
    *,
    turn_no: int,
    origin_code: str,
) -> int:
    count = 0
    for item in updates or []:
        if not isinstance(item, dict):
            continue
        asset_id = str(item.get("asset_id") or "").strip() or f"ast_{uuid.uuid4().hex[:8]}"
        existing = conn.execute(
            "SELECT * FROM mystic_assets WHERE asset_id = ?", (asset_id,)
        ).fetchone()

        if existing is None:
            name = str(item.get("name") or "").strip()
            if not name:
                continue
            atype = str(item.get("asset_type") or "keepsake").strip().lower()
            if atype not in VALID_ASSET_TYPES:
                atype = "keepsake"
            status = str(item.get("status") or "intact").strip().lower()
            if status not in VALID_ASSET_STATUSES:
                status = "intact"
            conn.execute(
                """
                INSERT INTO mystic_assets (
                    asset_id, asset_type, name, owner_or_holder, location_id,
                    significance_and_effect, status, origin_code, updated_turn
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    asset_id,
                    atype,
                    name,
                    str(item.get("owner_or_holder") or "").strip(),
                    str(item.get("location_id") or "").strip(),
                    str(item.get("significance_and_effect") or "").strip(),
                    status,
                    str(item.get("origin_code") or origin_code),
                    turn_no,
                ),
            )
        else:
            atype = str(item.get("asset_type") or existing["asset_type"]).strip().lower()
            if atype not in VALID_ASSET_TYPES:
                atype = existing["asset_type"]
            status = str(item.get("status") or existing["status"]).strip().lower()
            if status not in VALID_ASSET_STATUSES:
                status = existing["status"]
            name = str(item.get("name") or existing["name"]).strip()
            owner = str(item["owner_or_holder"]).strip() if "owner_or_holder" in item and item["owner_or_holder"] is not None else existing["owner_or_holder"]
            loc_id = str(item["location_id"]).strip() if "location_id" in item and item["location_id"] is not None else existing["location_id"]
            effect = str(item["significance_and_effect"]).strip() if "significance_and_effect" in item and item["significance_and_effect"] is not None else existing["significance_and_effect"]
            conn.execute(
                """
                UPDATE mystic_assets SET
                    asset_type = ?, name = ?, owner_or_holder = ?, location_id = ?,
                    significance_and_effect = ?, status = ?, updated_turn = ?
                WHERE asset_id = ?
                """,
                (atype, name, owner, loc_id, effect, status, turn_no, asset_id),
            )
        count += 1
    return count


# ==================== 3. 后台任务信号计算（静默，不推前台） ====================

def _compute_memory_tasks(conn: sqlite3.Connection) -> dict[str, Any]:
    """
    计算当前需要静默执行的后台归档任务：
    - pending_chronicle_backfill：待补写详细纪要满 4 条时打包对应原文；
    - pending_big_summary：可见且已填实纪要满 15 条时触发飞行模式阶段大总结；
    - suggest_rollover：距上次换窗已达 14 幕或累计正文 >= 28000 字时建议开新对话续团。
    """
    pending_rows = conn.execute(
        """
        SELECT c.code_index, c.turn_no, c.glo_day, c.time_slot, c.location_name,
               c.present_chars_json, c.summary, c.tags_json, t.plain_text
        FROM chronicle c
        LEFT JOIN turn_transcripts t ON t.turn_no = c.turn_no
        WHERE c.hidden_by_summary_id IS NULL AND c.detail_status = 'pending'
        ORDER BY c.turn_no ASC
        """
    ).fetchall()

    visible_filled_rows = conn.execute(
        """
        SELECT code_index, turn_no, glo_day, time_slot, location_name, summary, chronicle_text, tags_json
        FROM chronicle
        WHERE hidden_by_summary_id IS NULL AND detail_status = 'filled'
        ORDER BY turn_no ASC
        """
    ).fetchall()

    visible_all_rows = conn.execute(
        """
        SELECT code_index, turn_no, glo_day, time_slot, location_name, summary, chronicle_text, tags_json
        FROM chronicle
        WHERE hidden_by_summary_id IS NULL
        ORDER BY turn_no ASC
        """
    ).fetchall()

    turns_since = _get_meta_int(conn, "turns_since_rollover", 0)
    chars_since = _get_meta_int(conn, "chars_since_rollover", 0)
    suggest_rollover = (turns_since >= ROLLOVER_TURN_TRIGGER) or (chars_since >= ROLLOVER_CHAR_TRIGGER)

    tasks: dict[str, Any] = {
        "pending_backfill_count": len(pending_rows),
        "visible_filled_count": len(visible_filled_rows),
        "turns_since_rollover": turns_since,
        "chars_since_rollover": chars_since,
        "suggest_rollover": suggest_rollover,
    }

    if len(pending_rows) >= BACKFILL_BATCH_TRIGGER:
        tasks["pending_chronicle_backfill"] = [
            {
                "code_index": r["code_index"],
                "turn_no": r["turn_no"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location": r["location_name"],
                "present_chars": _load_json_list(r["present_chars_json"]),
                "summary": r["summary"],
                "tags": _load_json_list(r["tags_json"]),
                "raw_text": r["plain_text"] or "",
            }
            for r in pending_rows
        ]

    if len(visible_all_rows) >= BIG_SUMMARY_TRIGGER:
        last_arc = conn.execute(
            "SELECT arc_code, arc_title, to_code, summary_text FROM big_summary ORDER BY summary_id DESC LIMIT 1"
        ).fetchone()
        tasks["pending_big_summary"] = {
            "count": len(visible_all_rows),
            "from_code": visible_all_rows[0]["code_index"],
            "to_code": visible_all_rows[-1]["code_index"],
            "previous_arc": (
                {
                    "arc_code": last_arc["arc_code"],
                    "arc_title": last_arc["arc_title"],
                    "to_code": last_arc["to_code"],
                    "summary_text": last_arc["summary_text"],
                }
                if last_arc
                else None
            ),
            "entries": [
                {
                    "code_index": r["code_index"],
                    "turn_no": r["turn_no"],
                    "day": r["glo_day"],
                    "time_slot": r["time_slot"],
                    "location": r["location_name"],
                    "summary": r["summary"],
                    "chronicle_text": r["chronicle_text"] or r["summary"],
                    "tags": _load_json_list(r["tags_json"]),
                }
                for r in visible_all_rows
            ],
        }

    return tasks


# ==================== 4. 每幕轻写入与已显影暗箱同步 ====================

def record_turn_memory(
    state: dict[str, Any],
    *,
    turn_no: int,
    segments: list[dict[str, Any]],
    summary: str,
    memory_patch: dict[str, Any] | None = None,
    locations: dict[str, dict[str, Any]] | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    在 commit_turn（仅 scene 分支）落账后原子执行：
    1. 存入 turn_transcripts（无损原文滑窗）
    2. 写入一条 AMXXXX 编年史（summary 直接复用 commit_turn.summary；若 patch 给了 chronicle_text 则直标 filled，否则 pending）
    3. 按需应用 dossier_updates / plot_updates / asset_updates
    4. 更新换窗计数并返回静默 memory_tasks 信号
    """
    sid = session_id or str(state.get("session_id") or DEFAULT_SESSION_ID)
    patch = memory_patch if isinstance(memory_patch, dict) else {}
    cur_day = int(state.get("glo_day", 1))
    cur_slot = str(state.get("glo_time") or "")
    loc_id = str(state.get("glo_location") or "")
    loc_name = ((locations or {}).get(loc_id) or {}).get("name") or loc_id
    present = list(state.get("present_entities") or [])
    plain_text = _segments_to_plain_text(segments)
    char_count = len(plain_text)
    now = _utc_now()

    chronicle_summary = str(patch.get("summary") or summary or "").strip()
    chronicle_detail = str(patch.get("chronicle_text") or "").strip()
    detail_status = "filled" if chronicle_detail else "pending"
    tags = _dedup_str_list(patch.get("tags") or [])

    with _connect(sid) as conn:
        if _get_meta(conn, "schema_version", "") == "":
            _set_meta(conn, "schema_version", "1")
            _set_meta(conn, "session_id", sid)
            _set_meta(conn, "worldline", str(state.get("worldline") or ""))
            _set_meta(conn, "next_am_seq", 1)
            _set_meta(conn, "next_arc_seq", 1)
            _set_meta(conn, "next_sh_seq", 1)

        conn.execute(
            """
            INSERT INTO turn_transcripts (
                turn_no, glo_day, time_slot, location_id, location_name,
                segments_json, plain_text, char_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(turn_no) DO UPDATE SET
                glo_day = excluded.glo_day,
                time_slot = excluded.time_slot,
                location_id = excluded.location_id,
                location_name = excluded.location_name,
                segments_json = excluded.segments_json,
                plain_text = excluded.plain_text,
                char_count = excluded.char_count
            """,
            (
                turn_no,
                cur_day,
                cur_slot,
                loc_id,
                loc_name,
                json.dumps(segments, ensure_ascii=False),
                plain_text,
                char_count,
                now,
            ),
        )

        existing_ch = conn.execute(
            "SELECT code_index FROM chronicle WHERE turn_no = ?", (turn_no,)
        ).fetchone()
        if existing_ch:
            am_code = str(existing_ch["code_index"])
            conn.execute(
                """
                UPDATE chronicle SET
                    glo_day = ?, time_slot = ?, location_id = ?, location_name = ?,
                    present_chars_json = ?, summary = ?, chronicle_text = ?,
                    detail_status = ?, tags_json = ?, updated_at = ?
                WHERE turn_no = ?
                """,
                (
                    cur_day, cur_slot, loc_id, loc_name,
                    json.dumps(present, ensure_ascii=False),
                    chronicle_summary,
                    chronicle_detail,
                    detail_status,
                    json.dumps(tags, ensure_ascii=False),
                    now,
                    turn_no,
                ),
            )
        else:
            am_code = _alloc_seq(conn, "next_am_seq", "AM", 4)
            conn.execute(
                """
                INSERT INTO chronicle (
                    code_index, turn_no, glo_day, time_slot, location_id, location_name,
                    present_chars_json, summary, chronicle_text, detail_status,
                    hidden_by_summary_id, tags_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
                """,
                (
                    am_code, turn_no, cur_day, cur_slot, loc_id, loc_name,
                    json.dumps(present, ensure_ascii=False),
                    chronicle_summary,
                    chronicle_detail,
                    detail_status,
                    json.dumps(tags, ensure_ascii=False),
                    now,
                    now,
                ),
            )

        dossier_n = _apply_dossier_updates(
            conn, patch.get("dossier_updates") or [],
            state=state, turn_no=turn_no, session_id=sid,
        )
        plot_n = _apply_plot_updates(
            conn, patch.get("plot_updates") or [],
            turn_no=turn_no, origin_code=am_code,
        )
        asset_n = _apply_asset_updates(
            conn, patch.get("asset_updates") or [],
            turn_no=turn_no, origin_code=am_code,
        )

        # 对在场已建档角色刷新最近目击时间地点
        for eid in present:
            conn.execute(
                "UPDATE entity_dossier SET last_seen_day = ?, last_seen_location = ? WHERE char_id = ?",
                (cur_day, loc_id, eid),
            )

        turns_since = _get_meta_int(conn, "turns_since_rollover", 0) + 1
        chars_since = _get_meta_int(conn, "chars_since_rollover", 0) + char_count
        _set_meta(conn, "turns_since_rollover", turns_since)
        _set_meta(conn, "chars_since_rollover", chars_since)

        tasks = _compute_memory_tasks(conn)

    return {
        "ok": True,
        "code_index": am_code,
        "detail_status": detail_status,
        "updated": {"dossiers": dossier_n, "plots": plot_n, "assets": asset_n},
        "memory_tasks": tasks,
    }


def index_revealed_shadow_facts(
    fact_records: list[dict[str, Any]],
    *,
    revealed_turn: int,
    glo_day: int,
    time_slot: str,
    session_id: str = DEFAULT_SESSION_ID,
) -> list[str]:
    """
    仅在 reveal_fact 合法显影后，将对应暗箱线索镜像写入 revealed_shadow_index（SH0001..）。
    未显影暗箱绝对不会进入此表，杜绝 BM25 跨界剧透。
    """
    if not fact_records:
        return []
    indexed_codes: list[str] = []
    now = _utc_now()
    with _connect(session_id) as conn:
        for fact in fact_records:
            fid = str(fact.get("fact_id") or "").strip()
            if not fid:
                continue
            dup = conn.execute(
                "SELECT code_index FROM revealed_shadow_index WHERE fact_id = ?", (fid,)
            ).fetchone()
            if dup:
                indexed_codes.append(str(dup["code_index"]))
                continue
            sh_code = _alloc_seq(conn, "next_sh_seq", "SH", 4)
            clue = str(fact.get("clue") or "").strip()
            sigs = _dedup_str_list(fact.get("trait_signatures") or [])
            enc = str(fact.get("encounter_type") or "").strip()
            detail_parts = [clue]
            if sigs:
                detail_parts.append("痕迹特征：" + "、".join(sigs))
            if enc:
                detail_parts.append(f"性质：{enc}")
            conn.execute(
                """
                INSERT INTO revealed_shadow_index (
                    code_index, fact_id, location_id, actors_json,
                    revealed_turn, glo_day, time_slot, summary_text, detail_text, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    sh_code,
                    fid,
                    str(fact.get("location_id") or ""),
                    json.dumps(list(fact.get("entity_ids") or []), ensure_ascii=False),
                    int(revealed_turn),
                    int(glo_day),
                    str(time_slot or ""),
                    clue[:80],
                    "；".join(p for p in detail_parts if p),
                    now,
                ),
            )
            indexed_codes.append(sh_code)
    return indexed_codes


# ==================== 5. 批量纪要回填 & 飞行模式大总结 ====================

def commit_memory_digest(
    payload: dict[str, Any],
    state: dict[str, Any],
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    静默批量归档入口（供 /api/mcp/commit_memory_digest 调用）：
    - chronicle_updates: [{ code_index / turn_no, chronicle_text, summary?, tags? }]
    - big_summary: { arc_title, summary_text, from_code?, to_code?, divergence_snapshot?, force? }
      （满 BIG_SUMMARY_TRIGGER=15 条可见已填实纪要才允许落盘，除非 force=True 如终局结案；
        落盘后原子标记对应纪要 hidden_by_summary_id，物理永不删除）
    - dossier_updates / plot_updates / asset_updates: 可选同步修正软表
    """
    sid = session_id or str(state.get("session_id") or DEFAULT_SESSION_ID)
    cur_turn = int(state.get("glo_turn", 0))
    now = _utc_now()
    filled_codes: list[str] = []
    arc_created: dict[str, Any] | None = None
    errors: list[str] = []

    with _connect(sid) as conn:
        # 1. 批量补全客观详情纪要
        for item in payload.get("chronicle_updates") or []:
            if not isinstance(item, dict):
                continue
            text = str(item.get("chronicle_text") or "").strip()
            if not text:
                continue
            code = str(item.get("code_index") or "").strip().upper()
            tno = item.get("turn_no")
            row = None
            if code:
                row = conn.execute("SELECT * FROM chronicle WHERE code_index = ?", (code,)).fetchone()
            elif tno is not None:
                row = conn.execute("SELECT * FROM chronicle WHERE turn_no = ?", (int(tno),)).fetchone()
            if row is None:
                errors.append(f"CHRONICLE_NOT_FOUND:{code or tno}")
                continue
            new_sum = str(item.get("summary") or row["summary"]).strip()
            new_tags = (
                _dedup_str_list(item["tags"])
                if "tags" in item and isinstance(item["tags"], list)
                else _load_json_list(row["tags_json"])
            )
            conn.execute(
                """
                UPDATE chronicle SET
                    chronicle_text = ?, summary = ?, detail_status = 'filled',
                    tags_json = ?, updated_at = ?
                WHERE row_id = ?
                """,
                (
                    text,
                    new_sum,
                    json.dumps(new_tags, ensure_ascii=False),
                    now,
                    row["row_id"],
                ),
            )
            filled_codes.append(str(row["code_index"]))

        # 2. 飞行模式阶段大总结（不可变追加 + 运行时隐藏投影）
        bs = payload.get("big_summary")
        if isinstance(bs, dict) and str(bs.get("summary_text") or "").strip():
            force = bool(bs.get("force", False))
            vis_filled = conn.execute(
                """
                SELECT row_id, code_index, turn_no, glo_day
                FROM chronicle
                WHERE hidden_by_summary_id IS NULL
                ORDER BY turn_no ASC
                """
            ).fetchall()

            from_code = str(bs.get("from_code") or "").strip().upper()
            to_code = str(bs.get("to_code") or "").strip().upper()
            target_rows = list(vis_filled)
            if from_code or to_code:
                code_order = [r["code_index"] for r in vis_filled]
                start_i = code_order.index(from_code) if from_code in code_order else 0
                end_i = code_order.index(to_code) if to_code in code_order else (len(vis_filled) - 1)
                if start_i <= end_i:
                    target_rows = vis_filled[start_i : end_i + 1]

            if not force and len(target_rows) < BIG_SUMMARY_TRIGGER:
                errors.append(
                    f"BIG_SUMMARY_THRESHOLD_NOT_MET:need={BIG_SUMMARY_TRIGGER},have={len(target_rows)}"
                )
            elif not target_rows:
                errors.append("BIG_SUMMARY_NO_ELIGIBLE_CHRONICLES")
            else:
                arc_code = _alloc_seq(conn, "next_arc_seq", "ARC", 2)
                arc_title = str(bs.get("arc_title") or f"阶段纪要 {arc_code}").strip()
                div_snap = str(bs.get("divergence_snapshot") or state.get("divergence_band") or "CONVERGENCE").strip()
                cur = conn.execute(
                    """
                    INSERT INTO big_summary (
                        arc_code, arc_title, from_code, to_code,
                        from_turn, to_turn, from_day, to_day,
                        summary_text, divergence_snapshot, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        arc_code,
                        arc_title,
                        target_rows[0]["code_index"],
                        target_rows[-1]["code_index"],
                        int(target_rows[0]["turn_no"]),
                        int(target_rows[-1]["turn_no"]),
                        int(target_rows[0]["glo_day"]),
                        int(target_rows[-1]["glo_day"]),
                        str(bs["summary_text"]).strip(),
                        div_snap,
                        now,
                    ),
                )
                summary_id = int(cur.lastrowid)
                row_ids = [int(r["row_id"]) for r in target_rows]
                placeholders = ",".join("?" for _ in row_ids)
                conn.execute(
                    f"""
                    UPDATE chronicle
                    SET hidden_by_summary_id = ?,
                        chronicle_text = CASE WHEN chronicle_text = '' THEN summary ELSE chronicle_text END,
                        detail_status = 'filled',
                        updated_at = ?
                    WHERE row_id IN ({placeholders})
                    """,
                    [summary_id, now, *row_ids],
                )
                arc_created = {
                    "summary_id": summary_id,
                    "arc_code": arc_code,
                    "arc_title": arc_title,
                    "from_code": target_rows[0]["code_index"],
                    "to_code": target_rows[-1]["code_index"],
                    "hidden_chronicle_count": len(row_ids),
                }

        # 3. 可选独立软表增量补丁
        latest_row = conn.execute(
            "SELECT code_index FROM chronicle ORDER BY turn_no DESC LIMIT 1"
        ).fetchone()
        latest_code = str(latest_row["code_index"]) if latest_row else ""
        dossier_n = _apply_dossier_updates(
            conn, payload.get("dossier_updates") or [],
            state=state, turn_no=cur_turn, session_id=sid,
        )
        plot_n = _apply_plot_updates(
            conn, payload.get("plot_updates") or [],
            turn_no=cur_turn, origin_code=latest_code,
        )
        asset_n = _apply_asset_updates(
            conn, payload.get("asset_updates") or [],
            turn_no=cur_turn, origin_code=latest_code,
        )

        tasks = _compute_memory_tasks(conn)

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "filled_codes": filled_codes,
        "big_summary_created": arc_created,
        "updated": {"dossiers": dossier_n, "plots": plot_n, "assets": asset_n},
        "memory_tasks": tasks,
    }


# ==================== 6. CJK 1/2-gram BM25 精准回溯检索 ====================

def tokenize_cjk_bm25(text: str) -> list[str]:
    """移植自 shujuku-main 混合检索分词：英文/数字词 + CJK 单字与相邻双字切片。"""
    normalized = str(text or "").lower()
    tokens: list[str] = []
    for match in _TOKEN_SPLIT_RE.finditer(normalized):
        part = match.group(0)
        if not part:
            continue
        if _CJK_RUN_RE.match(part):
            for ch in part:
                tokens.append(ch)
            for i in range(len(part) - 1):
                tokens.append(part[i : i + 2])
        else:
            tokens.append(part)
    return tokens


def _bm25_rank(query: str, docs: list[dict[str, Any]]) -> list[tuple[float, dict[str, Any]]]:
    q_tokens = list(dict.fromkeys(tokenize_cjk_bm25(query)))
    if not q_tokens or not docs:
        return []

    doc_terms: list[tuple[dict[str, Any], dict[str, int], int]] = []
    df: dict[str, int] = {}
    total_len = 0

    for doc in docs:
        toks = tokenize_cjk_bm25(doc.get("_search_text", ""))
        tf: dict[str, int] = {}
        for t in toks:
            tf[t] = tf.get(t, 0) + 1
        for t in tf:
            df[t] = df.get(t, 0) + 1
        dlen = len(toks)
        total_len += dlen
        doc_terms.append((doc, tf, dlen))

    n_docs = len(doc_terms)
    avgdl = (total_len / n_docs) if n_docs > 0 else 1.0
    scored: list[tuple[float, dict[str, Any]]] = []

    for doc, tf, dlen in doc_terms:
        score = 0.0
        for qt in q_tokens:
            freq = tf.get(qt, 0)
            if freq <= 0:
                continue
            doc_freq = df.get(qt, 0)
            idf = math.log(1.0 + (n_docs - doc_freq + 0.5) / (doc_freq + 0.5))
            denom = freq + _BM25_K1 * (1.0 - _BM25_B + _BM25_B * (dlen / max(avgdl, 1.0)))
            score += idf * ((freq * (_BM25_K1 + 1.0)) / max(denom, 1e-9))
        # 对精确子串命中给一点微幅加成，优先把完整关键词匹配排到最前
        raw_q = query.strip().lower()
        if raw_q and raw_q in doc.get("_search_text", "").lower():
            score += 2.0
        if score > 0.0:
            scored.append((score, doc))

    scored.sort(key=lambda pair: (pair[0], pair[1].get("_sort_turn", 0)), reverse=True)
    return scored


def recall_memory(
    *,
    query: str = "",
    code_index: str = "",
    char_id: str = "",
    location_id: str = "",
    include_raw: bool = False,
    top_k: int = 5,
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    跨越飞行模式隐藏投影的精准记忆回溯（纯本地 CJK BM25 + 编码直查）：
    - 支持按 code_index（AM0007 / SH0001 / ARC01）直查；
    - 支持按 query 关键词、char_id、location_id 检索 chronicle（含隐藏行）、
      revealed_shadow_index（仅已显影暗箱）、covenants_and_plots、mystic_assets；
    - include_raw=True 时为命中的 chronicle 条目附带 turn_transcripts 原始台词与正文。
    """
    cap = max(1, min(20, int(top_k or 5)))
    clean_code = str(code_index or "").strip().upper()
    clean_query = str(query or "").strip()
    clean_char = str(char_id or "").strip()
    clean_loc = str(location_id or "").strip()

    if not clean_code and _CODE_INDEX_RE.match(clean_query):
        clean_code = clean_query.upper()
        clean_query = ""

    if not has_memory_db(session_id):
        return {"ok": True, "hits": [], "total_candidates": 0}

    with _connect(session_id) as conn:
        # 1. 精确编码直查
        if clean_code:
            hit = _lookup_by_code(conn, clean_code, include_raw=include_raw)
            return {
                "ok": True,
                "mode": "code_lookup",
                "hits": [hit] if hit else [],
                "total_candidates": 1 if hit else 0,
            }

        # 2. 收集候选语料（含已隐藏 chronicle，严禁包含未显影暗箱）
        candidates: list[dict[str, Any]] = []

        for r in conn.execute("SELECT * FROM chronicle ORDER BY turn_no ASC").fetchall():
            present = _load_json_list(r["present_chars_json"])
            tags = _load_json_list(r["tags_json"])
            if clean_char and clean_char not in present and clean_char not in (r["chronicle_text"] or "") and clean_char not in (r["summary"] or ""):
                continue
            if clean_loc and r["location_id"] != clean_loc:
                continue
            search_text = " ".join([
                r["code_index"],
                r["location_name"],
                r["location_id"],
                r["time_slot"],
                " ".join(present),
                " ".join(tags),
                r["summary"],
                r["chronicle_text"],
            ])
            candidates.append({
                "source": "chronicle",
                "code_index": r["code_index"],
                "turn_no": r["turn_no"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location_id": r["location_id"],
                "location": r["location_name"],
                "present_chars": present,
                "summary": r["summary"],
                "chronicle_text": r["chronicle_text"],
                "tags": tags,
                "archived_in_big_summary": r["hidden_by_summary_id"] is not None,
                "_sort_turn": int(r["turn_no"]),
                "_search_text": search_text,
            })

        for r in conn.execute("SELECT * FROM revealed_shadow_index ORDER BY revealed_turn ASC").fetchall():
            actors = _load_json_list(r["actors_json"])
            if clean_char and clean_char not in actors and clean_char not in (r["detail_text"] or ""):
                continue
            if clean_loc and r["location_id"] != clean_loc:
                continue
            search_text = " ".join([
                r["code_index"],
                r["location_id"],
                " ".join(actors),
                r["summary_text"],
                r["detail_text"],
            ])
            candidates.append({
                "source": "revealed_shadow",
                "code_index": r["code_index"],
                "fact_id": r["fact_id"],
                "revealed_turn": r["revealed_turn"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location_id": r["location_id"],
                "actors": actors,
                "summary": r["summary_text"],
                "detail": r["detail_text"],
                "_sort_turn": int(r["revealed_turn"]),
                "_search_text": search_text,
            })

        for r in conn.execute("SELECT * FROM covenants_and_plots ORDER BY updated_turn DESC").fetchall():
            parties = _load_json_list(r["parties_json"])
            if clean_char and clean_char not in parties and clean_char not in (r["detail"] or ""):
                continue
            if clean_loc:
                continue
            search_text = " ".join([
                r["plot_id"], r["category"], r["title"], " ".join(parties),
                r["detail"], r["deadline_note"], r["status"],
            ])
            candidates.append({
                "source": "covenant_plot",
                "plot_id": r["plot_id"],
                "category": r["category"],
                "title": r["title"],
                "parties": parties,
                "detail": r["detail"],
                "deadline_note": r["deadline_note"],
                "status": r["status"],
                "origin_code": r["origin_code"],
                "_sort_turn": int(r["updated_turn"]),
                "_search_text": search_text,
            })

        for r in conn.execute("SELECT * FROM mystic_assets ORDER BY updated_turn DESC").fetchall():
            if clean_char and r["owner_or_holder"] != clean_char and clean_char not in (r["significance_and_effect"] or ""):
                continue
            if clean_loc and r["location_id"] != clean_loc:
                continue
            search_text = " ".join([
                r["asset_id"], r["asset_type"], r["name"], r["owner_or_holder"],
                r["location_id"], r["significance_and_effect"], r["status"],
            ])
            candidates.append({
                "source": "mystic_asset",
                "asset_id": r["asset_id"],
                "asset_type": r["asset_type"],
                "name": r["name"],
                "owner_or_holder": r["owner_or_holder"],
                "location_id": r["location_id"],
                "significance_and_effect": r["significance_and_effect"],
                "status": r["status"],
                "origin_code": r["origin_code"],
                "_sort_turn": int(r["updated_turn"]),
                "_search_text": search_text,
            })

        if clean_query:
            ranked = _bm25_rank(clean_query, candidates)
            selected = []
            for sc, doc in ranked[:cap]:
                out = {k: v for k, v in doc.items() if not k.startswith("_")}
                out["score"] = round(sc, 4)
                selected.append(out)
        else:
            candidates.sort(key=lambda d: d.get("_sort_turn", 0), reverse=True)
            selected = [{k: v for k, v in doc.items() if not k.startswith("_")} for doc in candidates[:cap]]

        if include_raw:
            for hit in selected:
                if hit.get("source") == "chronicle" and hit.get("turn_no") is not None:
                    tr = conn.execute(
                        "SELECT plain_text FROM turn_transcripts WHERE turn_no = ?",
                        (int(hit["turn_no"]),),
                    ).fetchone()
                    if tr:
                        hit["raw_text"] = tr["plain_text"]

    return {
        "ok": True,
        "mode": "bm25" if clean_query else "filter",
        "hits": selected,
        "total_candidates": len(candidates),
    }


def _lookup_by_code(conn: sqlite3.Connection, code: str, *, include_raw: bool) -> dict[str, Any] | None:
    if code.startswith("AM"):
        r = conn.execute("SELECT * FROM chronicle WHERE code_index = ?", (code,)).fetchone()
        if not r:
            return None
        out: dict[str, Any] = {
            "source": "chronicle",
            "code_index": r["code_index"],
            "turn_no": r["turn_no"],
            "day": r["glo_day"],
            "time_slot": r["time_slot"],
            "location_id": r["location_id"],
            "location": r["location_name"],
            "present_chars": _load_json_list(r["present_chars_json"]),
            "summary": r["summary"],
            "chronicle_text": r["chronicle_text"],
            "tags": _load_json_list(r["tags_json"]),
            "archived_in_big_summary": r["hidden_by_summary_id"] is not None,
        }
        if include_raw:
            tr = conn.execute(
                "SELECT plain_text FROM turn_transcripts WHERE turn_no = ?",
                (int(r["turn_no"]),),
            ).fetchone()
            if tr:
                out["raw_text"] = tr["plain_text"]
        return out

    if code.startswith("SH"):
        r = conn.execute("SELECT * FROM revealed_shadow_index WHERE code_index = ?", (code,)).fetchone()
        if not r:
            return None
        return {
            "source": "revealed_shadow",
            "code_index": r["code_index"],
            "fact_id": r["fact_id"],
            "revealed_turn": r["revealed_turn"],
            "day": r["glo_day"],
            "time_slot": r["time_slot"],
            "location_id": r["location_id"],
            "actors": _load_json_list(r["actors_json"]),
            "summary": r["summary_text"],
            "detail": r["detail_text"],
        }

    if code.startswith("ARC"):
        r = conn.execute("SELECT * FROM big_summary WHERE arc_code = ?", (code,)).fetchone()
        if not r:
            return None
        return {
            "source": "big_summary",
            "arc_code": r["arc_code"],
            "arc_title": r["arc_title"],
            "from_code": r["from_code"],
            "to_code": r["to_code"],
            "from_day": r["from_day"],
            "to_day": r["to_day"],
            "summary_text": r["summary_text"],
            "divergence_snapshot": r["divergence_snapshot"],
        }

    return None


# ==================== 7. 换窗续团注入包（替代 /compact） ====================

def _serialize_dossier_safe(row: sqlite3.Row) -> dict[str, Any]:
    """严格执行真名迷雾锁：true_name_known == 0 时绝不输出 true_name。"""
    known = bool(row["true_name_known"])
    display = row["true_name"] if (known and row["true_name"]) else (row["known_alias"] or row["char_id"])
    item: dict[str, Any] = {
        "char_id": row["char_id"],
        "facet_id": row["facet_id"],
        "role_type": row["role_type"],
        "display_name": display,
        "true_name_known": known,
        "intel_level": row["intel_level"],
        "known_class": row["known_class"],
        "known_contract": row["known_contract"],
        "known_abilities": _load_json_list(row["known_abilities_json"]),
        "impression_note": row["impression_note"],
        "exposed_secrets": _load_json_list(row["exposed_secrets_json"]),
        "last_seen_day": row["last_seen_day"],
        "last_seen_location": row["last_seen_location"],
        "status_note": row["status_note"],
    }
    if known:
        item["true_name"] = row["true_name"]
    return item


def _load_player_characters(state: dict[str, Any], session_id: str) -> list[dict[str, Any]]:
    """读取本局玩家自建/主控角色（player_master / player_servant / master_id）供开场与续团直接感知身份。"""
    chars_dir = get_session_dir(session_id) / "characters"
    if not chars_dir.is_dir():
        return []
    candidate_ids: list[str] = []
    for raw_cid in [state.get("player_servant"), state.get("master_id"), "player_master", "player_servant"]:
        cid = str(raw_cid or "").strip()
        if cid and cid not in candidate_ids and (chars_dir / cid / "profile.json").is_file():
            candidate_ids.append(cid)
    # 若存在其他 is_custom=true 角色也一并带上
    for sub in sorted(chars_dir.iterdir()):
        pf = sub / "profile.json"
        if not sub.is_dir() or not pf.is_file() or sub.name in candidate_ids:
            continue
        try:
            prof = json.loads(pf.read_text(encoding="utf-8"))
        except Exception:
            continue
        if prof.get("is_custom"):
            candidate_ids.append(sub.name)

    out: list[dict[str, Any]] = []
    for cid in candidate_ids:
        pf = chars_dir / cid / "profile.json"
        try:
            prof = json.loads(pf.read_text(encoding="utf-8"))
        except Exception:
            continue
        lore_excerpt = ""
        lf = chars_dir / cid / "lore.md"
        if lf.is_file():
            try:
                lore_excerpt = lf.read_text(encoding="utf-8").strip()[:4500]
            except Exception:
                lore_excerpt = ""
        out.append({
            "char_id": cid,
            "role": "servant" if prof.get("class_name") else "master",
            "true_name": str(prof.get("true_name") or cid),
            "class_name": prof.get("class_name"),
            "alignment": prof.get("alignment"),
            "attribute": prof.get("attribute"),
            "stats": prof.get("stats") or {},
            "traits": list(prof.get("traits") or []),
            "personal_skills": prof.get("personal_skills") or {},
            "noble_phantasms": prof.get("noble_phantasms") or [],
            "base_body": prof.get("base_body") or {},
            "custom_background_detail": prof.get("custom_background_detail") or {},
            "master_meta": prof.get("master_meta"),
            "talent_completion": prof.get("talent_completion"),
            "lore_excerpt": lore_excerpt,
            "npc_visibility_boundary": (
                "【视角隔离铁律】本档案中的身世过往、师门秘辛、黑历史与内心盘算仅用于描写玩家角色自身视角与心声（thought）。"
                "刚召唤现界的从者与初遇 NPC 对玩家过往一律处于完全未知态——初见只能看见外貌衣着、魔力/回路体感与当下言行；"
                "从者知晓御主过去（或御主窥见从者生平），必须随羁绊提升经由「梦境同步（睡眠时零散梦境片段）」逐步浮现，或由本人亲口坦白，严禁初见直接读心点破！"
            ),
        })
    return out


def _load_inherited_legacy_memory(state: dict[str, Any]) -> dict[str, Any] | None:
    """若本局通过 inherited_from 继承了前代档案，打包为仅主角自身知晓的记忆包喂给导演 AI。"""
    inherited_from = str(state.get("inherited_from") or "").strip()
    if not inherited_from or not re.match(r"^[A-Za-z0-9_-]{1,80}$", inherited_from):
        return None
    from state_store import DATA_DIR

    fp = Path(DATA_DIR) / "legacy_archives" / f"{inherited_from}.json"
    if not fp.is_file():
        return None
    try:
        rec = json.loads(fp.read_text(encoding="utf-8"))
    except Exception:
        return None
    if not isinstance(rec, dict):
        return None
    return {
        "archive_id": inherited_from,
        "master_name": rec.get("master_name"),
        "completed_worldlines": list(rec.get("completed_worldlines") or []),
        "latest_worldline": rec.get("latest_worldline"),
        "ending_type": rec.get("ending_type"),
        "ending_title": rec.get("ending_title"),
        "final_summary": rec.get("final_summary"),
        "fgo_tags": list(rec.get("fgo_tags") or []),
        "custom_epitaph": rec.get("custom_epitaph"),
        "keepsake_assets": list(rec.get("keepsake_assets") or [])[:8],
        "fog_rule": "以上为玩家主角上一周目的亲身经历与遗留物品，仅主角自身知晓；本世界线初遇 NPC 与新召唤从者一律不知情，严禁开局读心说破。",
    }


def build_resume_packet(
    state: dict[str, Any],
    locations: dict[str, dict[str, Any]] | None = None,
    *,
    recent_turns: int = DEFAULT_RECENT_TURNS,
    session_id: str | None = None,
    reset_rollover: bool = True,
) -> dict[str, Any]:
    """
    新开对话「继续跑团」或误触 /compact 后的满血复原数据包：
    - 权威 state 快照（含 start_mode / master_id / opening_context）
    - 本局玩家主控角色完整档案（player_characters）及第 1 幕开场指令（opening_directive）
    - 不可变阶段大总结（big_summary）
    - 未归档纪要精简目录（仅 AMXXXX + 30字概览）
    - 迷雾脱敏型月观测档案（entity_dossier）
    - 活跃契约/伏笔 + 有效礼装/工房据点
    - 最近 K=5 幕原始完整正文（turn_transcripts，等价酒馆 minDepth=5 滑窗）
    """
    sid = session_id or str(state.get("session_id") or DEFAULT_SESSION_ID)
    loc_id = str(state.get("glo_location") or "")
    loc_name = ((locations or {}).get(loc_id) or {}).get("name") or loc_id
    k = max(1, min(12, int(recent_turns or DEFAULT_RECENT_TURNS)))
    turn_no = int(state.get("glo_turn", 0))
    cur_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    cur_hour = (
        int(state["glo_hour"])
        if state.get("glo_hour") is not None
        else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time") or "深夜"), 22)
    )
    opening_ctx = dict(state.get("opening_context") or {})
    player_chars = _load_player_characters(state, sid)
    opening_directive: dict[str, Any] | None = None
    if state.get("phase") == "ACTIVE" and turn_no == 0:
        loc_mode = str(opening_ctx.get("start_location_mode") or ("ai_decided" if not loc_id else "fixed"))
        time_anchor_id = str(opening_ctx.get("time_anchor_id") or "")
        time_anchor_label = str(opening_ctx.get("time_anchor_label") or "")
        player_hook = str(opening_ctx.get("player_opening_hook") or "").strip()
        if not player_hook:
            for pc in player_chars:
                hook_cand = str((pc.get("custom_background_detail") or {}).get("opening_hook") or "").strip()
                if hook_cand:
                    player_hook = hook_cand
                    break
        elapsed_notes = list(opening_ctx.get("elapsed_timeline_notes") or [])

        loc_clause = (
            "本局开局地点由导演自主择定（start_location_mode=ai_decided）：请结合 player_characters 的身份、背景与 player_opening_hook，"
            "从 available_locations 中挑选最契合的地点填入 commit_turn.scene.location_id；"
            if (loc_mode == "ai_decided" or not loc_id)
            else f"本局开局地点已锚定为 {loc_name}（{loc_id}），请严格围绕该地点落笔；"
        )
        time_clause = (
            "开局时间点由导演依角色背景自由切入（可在 commit_turn.scene 中传入最合适的 day/time_slot/hour）；"
            if time_anchor_id == "auto"
            else f"开局时间锚定为 {format_day_label(cur_day)} {state.get('glo_time', '')}（{format_hour(cur_hour)}）"
            + (f"〔{time_anchor_label}〕；" if time_anchor_label else "；")
        )
        hook_clause = (
            f"玩家填写了专属开场自述「{player_hook}」，第 1 幕必须以此作为核心切入情境展开；"
            if player_hook
            else ""
        )

        start_mode_val = str(state.get("start_mode") or "master").strip().lower()
        is_sv_start = start_mode_val in ("servant", "inherit_servant")
        sv_contract = dict(opening_ctx.get("servant_contract") or {})
        p_sv_id = str(state.get("player_servant") or "").strip()
        c_mid = str(sv_contract.get("matched_master_id") or state.get("master_id") or "").strip()

        if is_sv_start:
            contract_clause = (
                f"本局为从者第一视角（player_servant={p_sv_id}）。"
                + (
                    f"契约御主为 {c_mid}（受召途径：{sv_contract.get('summon_route', '')}；{sv_contract.get('match_reason', '')}），请先静默调用 get_lore('{c_mid}') 贴合其原著人格扮演该御主；"
                    "令咒握在 NPC 御主手中而非玩家手中；"
                    + (
                        "本局为新受召开局，在御主自报家门前请仅以外貌描写称呼对方，待对方报出姓名后再通过 memory_patch 解锁 true_name_known！"
                        if sv_contract.get("summon_route") != "canon_master"
                        else ""
                    )
                    if c_mid
                    else "本局为无主独立现界从者（无契约御主、无令咒约束）。"
                )
                + (
                    f"注意：原配从者 {sv_contract.get('replaced_servant_id')} 在本局已被你替代而从未现界，严禁在正文中提及或暗示其存在。"
                    if sv_contract.get("replaced_servant_id")
                    else ""
                )
            )
            opening_directive = {
                "needs_opening_scene": True,
                "start_mode": start_mode_val,
                "player_servant": p_sv_id,
                "contracted_master_id": c_mid or None,
                "servant_contract": sv_contract,
                "start_location_mode": loc_mode,
                "time_anchor_id": time_anchor_id,
                "time_anchor_label": time_anchor_label,
                "player_opening_hook": player_hook,
                "elapsed_timeline_notes": elapsed_notes,
                "instruction": (
                    "当前为第 1 幕开场前（turn_no=0），请**不要反问玩家你在哪或报出内部状态字段**；"
                    + contract_clause
                    + loc_clause
                    + time_clause
                    + hook_clause
                    + "直接以从者第一视角写出有画面感与召唤余韵的第 1 幕并提交 commit_turn（在场无敌方御主/从者时不凭空捏造外敌或伏击，聚焦当前空间、主从初见张力与合作试探），推到玩家需要开口或回应御主的那一刻停笔。"
                    + "【主从初见记忆隔离铁律】刚召唤现界时主从双方对彼此的身世过往、师门秘辛与内心盘算一律完全未知！初见只能描写外貌衣着、魔力/回路体感与当下言行；彼此过去只能随羁绊提升经由「梦境同步」或亲口坦白逐步浮现，严禁开局读心说破。"
                    + f"speaker 字段必须填写合法的在场 char_id（玩家自身填 '{p_sv_id}'"
                    + (f"，御主填 '{c_mid}'" if c_mid else "")
                    + "）；正文描写禁止露出英文 ID。"
                ),
            }
        else:
            opening_directive = {
                "needs_opening_scene": True,
                "start_mode": start_mode_val,
                "start_location_mode": loc_mode,
                "time_anchor_id": time_anchor_id,
                "time_anchor_label": time_anchor_label,
                "player_opening_hook": player_hook,
                "elapsed_timeline_notes": elapsed_notes,
                "instruction": (
                    "当前为第 1 幕开场前（turn_no=0），请**不要反问玩家你在哪或报出内部状态字段**；"
                    + loc_clause
                    + time_clause
                    + hook_clause
                    + "严禁在玩家并非顶替卫宫士郎时惯性套用卫宫邸土蔵召唤 Saber 的原作桥段！"
                    "【主从初见记忆隔离铁律】player_characters 中的身世过往、师门秘辛与 thought 心声仅限玩家自身视角使用；刚召唤现界的从者与初遇 NPC 对玩家过往一律完全未知！初见只能看见外貌衣着、魔力/回路体感与当下言行；彼此过去只能随羁绊提升经由「梦境同步」或本人亲口坦白逐步揭晓，严禁开局直接读心说破！"
                    "直接依据 player_characters 的外貌、性格、背景、技能与宝具，主动写出有画面感与生活质感的第 1 幕并提交 commit_turn（在场无敌方御主/从者时不凭空捏造小兵、眼线或伏击，把重心放在当前地点氛围、主从初见试探与玩家开场自述上），推到玩家需要开口或决策的一刻停笔。"
                    "若第 1 幕需要让未在场的存活 NPC 或从者登场发言，请在 commit_turn.events[] 附带 {\"type\": \"entity_enter\", \"entity_id\": \"...\"}。"
                    "speaker 字段必须填写合法的在场 char_id（如 player_servant / player_master / master），由前端自动翻译成显示名；正文描写禁止露出英文 ID，禁止照抄「战斗武装」「日常便服」「由首幕结合背景自然描写」等占位词。"
                ),
            }
        if (loc_mode == "ai_decided" or not loc_id) and locations:
            opening_directive["available_locations"] = [
                {
                    "id": lid,
                    "name": str((lv or {}).get("name") or lid),
                    "visual_hint": str((lv or {}).get("visual_hint") or ""),
                }
                for lid, lv in locations.items()
            ]

    try:
        from achievements import load_gameplay_config
        gameplay_cfg = load_gameplay_config()
    except Exception:
        gameplay_cfg = {"canon_event_scale": 100, "shadow_activity_scale": 100, "cg_enabled": True}

    state_snapshot = {
        "phase": state.get("phase", "GENESIS"),
        "worldline": state.get("worldline", ""),
        "difficulty": state.get("difficulty", "STANDARD"),
        "worldline_mode": state.get("worldline_mode", "LOOSE"),
        "worldbook_visibility": state.get("worldbook_visibility", "mage_common"),
        "unlocked_worldbook": dict(state.get("unlocked_worldbook") or {}),
        "gameplay_config": gameplay_cfg,
        "start_mode": state.get("start_mode", "master"),
        "master_id": state.get("master_id"),
        "player_servant": state.get("player_servant"),
        "day": cur_day,
        "day_label": format_day_label(cur_day),
        "hour": cur_hour,
        "clock_label": format_hour(cur_hour),
        "turn_no": turn_no,
        "location_id": loc_id,
        "location": loc_name,
        "time_slot": state.get("glo_time", ""),
        "opening_context": opening_ctx,
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "command_seals": int(state.get("command_seals", 3)),
        "seal_armed": bool(state.get("seal_armed", False)),
        "present_entities": list(state.get("present_entities") or []),
        "alive_servants": list(state.get("alive_servants") or []),
        "alive_masters": list(state.get("alive_masters") or []),
        "dead_servants": list(state.get("dead_servants") or []),
        "dead_masters": list(state.get("dead_masters") or []),
        "body_status": state.get("body_status") or {},
        "slot_locks": state.get("slot_locks") or {},
        "war_roster": state.get("war_roster") or {},
        "inherited_from": state.get("inherited_from"),
        "completed_worldlines": list(state.get("completed_worldlines") or []),
    }

    wb_pack = get_must_read_world_lore(state, session_id=sid)
    inherited_legacy_mem = _load_inherited_legacy_memory(state)

    memory_isolation_rule = (
        "【主从初见记忆隔离与梦境同步铁律】信息迷雾双向生效：刚召唤现界的从者与初遇 NPC 一律不知晓玩家档案中的身世过往、师门秘辛与 thought 心声。"
        "初见只描写可见的外貌、衣着、气度与魔力/回路体感；从者知晓御主过去（或御主窥见从者生平），必须随羁绊升级借由「梦境同步（睡眠时的零散梦境片段）」或本人主动坦白逐步揭晓。"
    )

    if not has_memory_db(sid):
        return {
            "ok": True,
            "has_memory_db": False,
            "state_snapshot": state_snapshot,
            "player_characters": player_chars,
            "opening_directive": opening_directive,
            "memory_isolation_rule": memory_isolation_rule,
            "worldbook_must_read": wb_pack["must_read"],
            "worldbook_catalog": wb_pack["catalog"],
            "worldbook_secret_index": wb_pack.get("director_secret_index") or [],
            "big_summaries": [],
            "visible_chronicle_index": [],
            "entity_dossiers": [],
            "active_covenants_and_plots": [],
            "active_mystic_assets": [],
            "recent_turns_raw": [],
            "memory_tasks": {},
            **({"inherited_legacy_memory": inherited_legacy_mem} if inherited_legacy_mem else {}),
        }

    with _connect(sid) as conn:
        arcs = [
            {
                "arc_code": r["arc_code"],
                "arc_title": r["arc_title"],
                "from_code": r["from_code"],
                "to_code": r["to_code"],
                "from_day": r["from_day"],
                "to_day": r["to_day"],
                "summary_text": r["summary_text"],
                "divergence_snapshot": r["divergence_snapshot"],
            }
            for r in conn.execute("SELECT * FROM big_summary ORDER BY summary_id ASC").fetchall()
        ]

        visible_index = [
            {
                "code_index": r["code_index"],
                "turn_no": r["turn_no"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location": r["location_name"],
                "summary": r["summary"],
                "tags": _load_json_list(r["tags_json"]),
            }
            for r in conn.execute(
                """
                SELECT code_index, turn_no, glo_day, time_slot, location_name, summary, tags_json
                FROM chronicle
                WHERE hidden_by_summary_id IS NULL
                ORDER BY turn_no ASC
                """
            ).fetchall()
        ]

        dossiers = [
            _serialize_dossier_safe(r)
            for r in conn.execute("SELECT * FROM entity_dossier ORDER BY updated_turn DESC, char_id ASC").fetchall()
        ]

        active_plots = [
            {
                "plot_id": r["plot_id"],
                "category": r["category"],
                "title": r["title"],
                "parties": _load_json_list(r["parties_json"]),
                "detail": r["detail"],
                "deadline_note": r["deadline_note"],
                "origin_code": r["origin_code"],
            }
            for r in conn.execute(
                "SELECT * FROM covenants_and_plots WHERE status = 'active' ORDER BY updated_turn DESC"
            ).fetchall()
        ]

        active_assets = [
            {
                "asset_id": r["asset_id"],
                "asset_type": r["asset_type"],
                "name": r["name"],
                "owner_or_holder": r["owner_or_holder"],
                "location_id": r["location_id"],
                "significance_and_effect": r["significance_and_effect"],
                "status": r["status"],
                "origin_code": r["origin_code"],
            }
            for r in conn.execute(
                "SELECT * FROM mystic_assets WHERE status IN ('intact', 'damaged') ORDER BY updated_turn DESC"
            ).fetchall()
        ]

        raw_rows = conn.execute(
            "SELECT turn_no, glo_day, time_slot, location_id, location_name, plain_text FROM turn_transcripts ORDER BY turn_no DESC LIMIT ?",
            (k,),
        ).fetchall()
        raw_rows.reverse()
        recent_raw = [
            {
                "turn_no": r["turn_no"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location_id": r["location_id"],
                "location": r["location_name"],
                "plain_text": r["plain_text"],
            }
            for r in raw_rows
        ]

        if reset_rollover:
            _set_meta(conn, "last_rollover_turn", int(state.get("glo_turn", 0)))
            _set_meta(conn, "turns_since_rollover", 0)
            _set_meta(conn, "chars_since_rollover", 0)

        tasks = _compute_memory_tasks(conn)

    relay_notes: dict[str, Any] = {}
    try:
        sh_path = get_session_dir(sid) / "world_shadow.json"
        if sh_path.is_file():
            sh_data = json.loads(sh_path.read_text(encoding="utf-8"))
            pj_count = len(sh_data.get("pending_shadow_jobs") or [])
            if pj_count > 0:
                relay_notes["pending_shadow_jobs_count"] = pj_count
                relay_notes["shadow_jobs_hint"] = f"当前有 {pj_count} 条待推演的幕后 NPC 工单，下一幕落笔前请先调用 get_scene_brief() 并通过 commit_shadow_act 落盘。"
    except Exception:
        pass
    es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    if str(state.get("phase") or "") == "INTERLUDE":
        relay_notes["interlude_notice"] = "当前局已进入幕间结算阶段（INTERLUDE）。"
    elif es.get("end_signals"):
        sig_desc = "、".join(str(s.get("code") or "") for s in es["end_signals"] if isinstance(s, dict))
        relay_notes["ending_signal_hint"] = f"【终局信号提醒】本局已触及终局条件（{sig_desc}），可收束后日谈并调用 propose_ending(...) 交由玩家决定是否结团。"

    return {
        "ok": True,
        "has_memory_db": True,
        "state_snapshot": state_snapshot,
        "player_characters": player_chars,
        "opening_directive": opening_directive,
        "memory_isolation_rule": memory_isolation_rule,
        "worldbook_must_read": wb_pack["must_read"],
        "worldbook_catalog": wb_pack["catalog"],
        "big_summaries": arcs,
        "visible_chronicle_index": visible_index,
        "entity_dossiers": dossiers,
        "active_covenants_and_plots": active_plots,
        "active_mystic_assets": active_assets,
        "recent_turns_raw": recent_raw,
        "memory_tasks": tasks,
        **({"inherited_legacy_memory": inherited_legacy_mem} if inherited_legacy_mem else {}),
        **relay_notes,
    }


# ==================== 8. 前端世界观只读视图（零技术编码、严格迷雾） ====================

def build_diegetic_archive_view(session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any] | None:
    """
    仅供网页端既有档案抽屉（STATUS / GLOSSARY / ITEMS / RECORDS）使用：
    - 彻底剥离 AMXXXX / ARCXX / SHXXXX / detail_status / hidden_by_summary_id 等内部工程词；
    - 严格遵守 true_name_known 真名迷雾锁。
    """
    if not has_memory_db(session_id):
        return None

    with _connect(session_id) as conn:
        dossiers_by_id: dict[str, dict[str, Any]] = {}
        for r in conn.execute("SELECT * FROM entity_dossier ORDER BY updated_turn DESC, char_id ASC").fetchall():
            safe = _serialize_dossier_safe(r)
            dossiers_by_id[safe["char_id"]] = safe

        arcs = [
            {
                "title": r["arc_title"],
                "day_span": f"第 {r['from_day']} 日" if r["from_day"] == r["to_day"] else f"第 {r['from_day']}–{r['to_day']} 日",
                "summary": r["summary_text"],
            }
            for r in conn.execute("SELECT * FROM big_summary ORDER BY summary_id ASC").fetchall()
        ]

        recent_entries = [
            {
                "turn_no": r["turn_no"],
                "day": r["glo_day"],
                "time_slot": r["time_slot"],
                "location": r["location_name"],
                "summary": r["summary"],
            }
            for r in conn.execute(
                """
                SELECT turn_no, glo_day, time_slot, location_name, summary
                FROM chronicle
                WHERE hidden_by_summary_id IS NULL
                ORDER BY turn_no DESC
                LIMIT 20
                """
            ).fetchall()
        ]

        covenants = [
            {
                "category_label": PLOT_CATEGORY_LABELS.get(r["category"], "线索"),
                "title": r["title"],
                "detail": r["detail"],
                "deadline": r["deadline_note"],
            }
            for r in conn.execute(
                "SELECT * FROM covenants_and_plots WHERE status = 'active' ORDER BY updated_turn DESC"
            ).fetchall()
        ]

        assets = [
            {
                "name": r["name"],
                "type_label": ASSET_TYPE_LABELS.get(r["asset_type"], "持有物"),
                "status_label": ASSET_STATUS_LABELS.get(r["status"], ""),
                "desc": r["significance_and_effect"],
                "owner": r["owner_or_holder"],
                "location_id": r["location_id"],
            }
            for r in conn.execute(
                "SELECT * FROM mystic_assets WHERE status IN ('intact', 'damaged') ORDER BY updated_turn DESC"
            ).fetchall()
        ]

    return {
        "dossiers_by_id": dossiers_by_id,
        "assets": assets,
        "records": {
            "arcs": arcs,
            "recent_entries": recent_entries,
            "covenants": covenants,
        },
    }


def save_last_scene_meta(
    scene_meta: dict[str, Any],
    session_id: str | None = None,
) -> None:
    """将最新一幕的轻量舞台元信息（背景、选项、钟表、天气）写入通用键值表 session_meta。"""
    sid = session_id or DEFAULT_SESSION_ID
    if not isinstance(scene_meta, dict):
        return
    slim = {
        "turn_no": int(scene_meta.get("turn_no") or 0),
        "bg": str(scene_meta.get("bg") or ""),
        "choices": list(scene_meta.get("choices") or []),
        "hour": scene_meta.get("hour"),
        "clock_label": str(scene_meta.get("clock_label") or ""),
        "weather": str(scene_meta.get("weather") or ""),
    }
    with _connect(sid) as conn:
        _set_meta(conn, "last_scene_meta", json.dumps(slim, ensure_ascii=False))


def get_stage_turn_history(
    session_id: str = DEFAULT_SESSION_ID,
    limit: int = 300,
) -> dict[str, Any]:
    """
    为浏览器前端只读恢复 LOG（阅读历史）与末幕舞台画面：
    - 仅读取已向玩家展示过的 turn_transcripts 原文与 session_meta.last_scene_meta，
      绝不暴露暗箱、隐藏数值或未揭示真相。
    """
    if not has_memory_db(session_id):
        return {"turns": [], "last_scene_meta": None}

    safe_limit = max(1, min(1000, int(limit or 300)))
    with _connect(session_id, ensure_schema=False) as conn:
        has_table = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='turn_transcripts'"
        ).fetchone()
        if not has_table:
            return {"turns": [], "last_scene_meta": None}

        rows = conn.execute(
            """
            SELECT turn_no, glo_day, time_slot, location_id, location_name, segments_json
            FROM (
                SELECT turn_no, glo_day, time_slot, location_id, location_name, segments_json
                FROM turn_transcripts
                ORDER BY turn_no DESC
                LIMIT ?
            )
            ORDER BY turn_no ASC
            """,
            (safe_limit,),
        ).fetchall()

        last_meta_raw = _get_meta(conn, "last_scene_meta", "")
        last_meta: dict[str, Any] | None = None
        if last_meta_raw:
            try:
                parsed = json.loads(last_meta_raw)
                if isinstance(parsed, dict):
                    last_meta = parsed
            except Exception:
                last_meta = None

    turns: list[dict[str, Any]] = []
    for r in rows:
        try:
            segs = json.loads(r["segments_json"] or "[]")
            if not isinstance(segs, list):
                segs = []
        except Exception:
            segs = []
        turns.append({
            "turn_no": int(r["turn_no"]),
            "day": int(r["glo_day"] or 1),
            "time_slot": str(r["time_slot"] or ""),
            "location_id": str(r["location_id"] or ""),
            "location": str(r["location_name"] or r["location_id"] or ""),
            "segments": segs,
            "choices": [],
        })

    if turns and last_meta and int(last_meta.get("turn_no") or -1) == int(turns[-1]["turn_no"]):
        last = turns[-1]
        if last_meta.get("bg"):
            last["bg"] = str(last_meta["bg"])
        if isinstance(last_meta.get("choices"), list):
            last["choices"] = list(last_meta["choices"])
        if last_meta.get("hour") is not None:
            last["hour"] = last_meta["hour"]
        if last_meta.get("clock_label"):
            last["clock_label"] = str(last_meta["clock_label"])
        if last_meta.get("weather"):
            last["weather"] = str(last_meta["weather"])

    return {"turns": turns, "last_scene_meta": last_meta}


def fetch_npc_prior_encounters(
    session_id: str,
    char_id: str,
    *,
    exclude_turn: int | None = None,
    max_turns: int = 4,
) -> dict[str, Any] | None:
    """
    只读检索当前局内某角色的历史交集（严守真名迷雾，绝不暴露未看破的 true_name）。
    选幕策略：命中数 > max_turns 时，保留最早 2 幕（防初遇被挤掉）+ 最近 2 幕。
    """
    cid = str(char_id or "").strip()
    if not cid or not has_memory_db(session_id):
        return None
    try:
        with _connect(session_id) as conn:
            d_row = conn.execute(
                """
                SELECT char_id, true_name_known, known_alias, known_class,
                       impression_note, status_note, last_seen_day, last_seen_location,
                       known_abilities_json
                FROM entity_dossier
                WHERE char_id = ?
                """,
                (cid,),
            ).fetchone()

            like_tok = f'%"{cid}"%'
            params: list[Any] = [like_tok, like_tok]
            excl_sql = ""
            if exclude_turn is not None:
                excl_sql = "AND t.turn_no != ?"
                params.append(int(exclude_turn))

            rows = conn.execute(
                f"""
                SELECT t.turn_no, t.glo_day, t.time_slot, t.location_name,
                       COALESCE(c.summary, '') AS summary, t.segments_json
                FROM turn_transcripts t
                LEFT JOIN chronicle c ON c.turn_no = t.turn_no
                WHERE (t.segments_json LIKE ? OR COALESCE(c.present_chars_json, '') LIKE ?)
                {excl_sql}
                ORDER BY t.turn_no ASC
                """,
                tuple(params),
            ).fetchall()
    except Exception:
        return None

    if d_row is None and not rows:
        return None

    lim = max(2, int(max_turns))
    if len(rows) > lim:
        head_n = 2
        tail_n = max(1, lim - head_n)
        picked_map: dict[int, sqlite3.Row] = {}
        for r in rows[:head_n]:
            picked_map[int(r["turn_no"])] = r
        for r in rows[-tail_n:]:
            picked_map[int(r["turn_no"])] = r
        picked_rows = [picked_map[k] for k in sorted(picked_map.keys())]
    else:
        picked_rows = list(rows)

    encounters: list[dict[str, Any]] = []
    for r in picked_rows:
        quote_parts: list[str] = []
        try:
            segs = json.loads(r["segments_json"] or "[]")
            if isinstance(segs, list):
                for s in segs:
                    if isinstance(s, dict) and str(s.get("speaker") or "").strip() == cid:
                        txt = str(s.get("text") or "").strip().replace("\n", " ")
                        if txt:
                            quote_parts.append(txt[:55])
                            if len(quote_parts) >= 2:
                                break
        except Exception:
            pass
        quote = " / ".join(quote_parts)
        if len(quote) > 75:
            quote = quote[:74] + "…"
        encounters.append({
            "turn": int(r["turn_no"]),
            "day": int(r["glo_day"] or 1),
            "time_slot": str(r["time_slot"] or ""),
            "location": str(r["location_name"] or ""),
            "summary": str(r["summary"] or "")[:80],
            "quote": quote,
        })

    abilities: list[str] = []
    if d_row is not None:
        try:
            parsed_ab = json.loads(d_row["known_abilities_json"] or "[]")
            if isinstance(parsed_ab, list):
                abilities = [str(x).strip() for x in parsed_ab if str(x).strip()][:8]
        except Exception:
            abilities = []

    out: dict[str, Any] = {
        "previously_met": True,
        "director_note": "【旧识重逢记忆】你与该角色此前已经打过照面！严禁当成初次见面重写，必须自然衔接过往交集与称呼。",
        "known_alias": str(d_row["known_alias"] or "") if d_row is not None else "",
        "true_name_known": bool(d_row["true_name_known"]) if d_row is not None else False,
        "last_seen_day": int(d_row["last_seen_day"]) if (d_row is not None and d_row["last_seen_day"] is not None) else None,
        "last_seen_location": str(d_row["last_seen_location"] or "") if d_row is not None else "",
        "impression_note": str(d_row["impression_note"] or "") if d_row is not None else "",
        "known_abilities": abilities,
        "prior_encounters": encounters,
    }
    return out


def fetch_rollover_chronicle_and_dossiers(
    session_id: str,
    *,
    max_chronicle: int = 120,
    exclude_char_ids: set[str] | None = None,
) -> dict[str, Any]:
    """
    跨对话/全量刷新的只读接力记忆包：
    - chronicle_digest: 未归并单行编年史（紧凑格式 T{n}(D{d}{slot}·{loc}) {summary}）
    - known_dossiers: 全量已遭遇人物簿（严守真名迷雾，不输出未看破 true_name）
    """
    out: dict[str, Any] = {"chronicle_digest": [], "known_dossiers": []}
    if not has_memory_db(session_id):
        return out
    excl = {str(x).strip() for x in (exclude_char_ids or set()) if str(x).strip()}
    try:
        with _connect(session_id) as conn:
            c_rows = conn.execute(
                """
                SELECT turn_no, glo_day, time_slot, location_name, summary
                FROM chronicle
                WHERE hidden_by_summary_id IS NULL
                ORDER BY turn_no ASC
                """
            ).fetchall()
            if len(c_rows) > max_chronicle:
                c_rows = c_rows[-int(max_chronicle):]
            out["chronicle_digest"] = [
                f"T{int(r['turn_no'])}(D{int(r['glo_day'] or 1)}{r['time_slot'] or ''}·{r['location_name'] or ''}) {str(r['summary'] or '').strip()}"
                for r in c_rows
            ]

            d_rows = conn.execute(
                """
                SELECT char_id, true_name_known, known_alias, known_class,
                       last_seen_day, last_seen_location, impression_note
                FROM entity_dossier
                ORDER BY COALESCE(last_seen_day, -9999) ASC, char_id ASC
                """
            ).fetchall()
            for r in d_rows:
                cid = str(r["char_id"] or "").strip()
                if not cid or cid in excl:
                    continue
                out["known_dossiers"].append({
                    "char_id": cid,
                    "known_alias": str(r["known_alias"] or ""),
                    "true_name_known": bool(r["true_name_known"]),
                    "known_class": str(r["known_class"] or ""),
                    "last_seen_day": int(r["last_seen_day"]) if r["last_seen_day"] is not None else None,
                    "last_seen_location": str(r["last_seen_location"] or ""),
                    "impression_note": str(r["impression_note"] or "")[:160],
                })
    except Exception:
        return out
    return out
