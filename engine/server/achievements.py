"""
Chaldea Engine · 零硬编码 AI 摘要成就审计引擎与幕间图鉴存储（achievements.py）

设计原则：
- 正篇游玩（phase != INTERLUDE）全程静默，本模块仅在幕间审计与幕间结算 UI 中调用；
- 纯声明式成就注册表：data/achievements_registry.json（按 worldline 过滤，仅喂未解锁条目给 AI）；
- 跨周目永久进度：data/profiles/global_achievements.json（已加入 .gitignore）；
- 严禁伪造 ID 入库：Python 严格校验 AI 勾选的每个 id 必须存在于注册表中且未解锁。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from memory_db import build_diegetic_archive_view, has_memory_db, _connect
from state_store import DATA_DIR, DEFAULT_SESSION_ID, RUN_LOG_FILE, atomic_write_json, load_state, load_world_shadow

REGISTRY_PATH = Path(DATA_DIR) / "achievements_registry.json"
PROFILES_DIR = Path(DATA_DIR) / "profiles"
GLOBAL_ACHIEVEMENTS_PATH = PROFILES_DIR / "global_achievements.json"
PLAY_HISTORY_PATH = PROFILES_DIR / "play_history.json"
USER_CONFIG_PATH = PROFILES_DIR / "user_config.json"

DEFAULT_GAMEPLAY_CONFIG: dict[str, Any] = {
    "canon_event_scale": 100,
    "shadow_activity_scale": 100,
    "cg_enabled": True,
    "director_model": "",
}


def _normalize_gameplay_config(raw: dict[str, Any] | None) -> dict[str, Any]:
    src = raw if isinstance(raw, dict) else {}
    try:
        canon_val = int(round(float(src.get("canon_event_scale", DEFAULT_GAMEPLAY_CONFIG["canon_event_scale"]))))
    except Exception:
        canon_val = int(DEFAULT_GAMEPLAY_CONFIG["canon_event_scale"])
    try:
        shadow_val = int(round(float(src.get("shadow_activity_scale", DEFAULT_GAMEPLAY_CONFIG["shadow_activity_scale"]))))
    except Exception:
        shadow_val = int(DEFAULT_GAMEPLAY_CONFIG["shadow_activity_scale"])
    cg_raw = src.get("cg_enabled", DEFAULT_GAMEPLAY_CONFIG["cg_enabled"])
    cg_val = bool(cg_raw) if not isinstance(cg_raw, str) else cg_raw.strip().lower() not in ("0", "false", "no", "off", "")
    model_val = str(src.get("director_model") or "").strip()[:80]
    return {
        "canon_event_scale": max(0, min(100, canon_val)),
        "shadow_activity_scale": max(50, min(200, shadow_val)),
        "cg_enabled": cg_val,
        "director_model": model_val,
    }


def load_gameplay_config(path: Path | None = None) -> dict[str, Any]:
    target = path or USER_CONFIG_PATH
    if not target.is_file():
        return dict(DEFAULT_GAMEPLAY_CONFIG)
    try:
        loaded = json.loads(target.read_text(encoding="utf-8"))
        if not isinstance(loaded, dict):
            return dict(DEFAULT_GAMEPLAY_CONFIG)
        return _normalize_gameplay_config(loaded)
    except Exception:
        return dict(DEFAULT_GAMEPLAY_CONFIG)


def save_gameplay_config(patch: dict[str, Any], path: Path | None = None) -> dict[str, Any]:
    cur = load_gameplay_config(path)
    if isinstance(patch, dict):
        for k in ("canon_event_scale", "shadow_activity_scale", "cg_enabled", "director_model"):
            if k in patch and patch[k] is not None:
                cur[k] = patch[k]
    merged = _normalize_gameplay_config(cur)
    target = path or USER_CONFIG_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(target, merged)
    return merged


def reset_gameplay_config(path: Path | None = None) -> dict[str, Any]:
    fresh = dict(DEFAULT_GAMEPLAY_CONFIG)
    target = path or USER_CONFIG_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(target, fresh)
    return fresh

VALID_ENDING_TYPES = (
    "TRUE_END",
    "GOOD_END",
    "NORMAL_END",
    "SPECIAL_END",
    "BAD_END",
    "PRUNED_END",
    "RETIRED_END",
)


def normalize_ending_type(raw: str | None) -> str:
    up = str(raw or "").strip().upper()
    if up in VALID_ENDING_TYPES:
        return up
    return "NORMAL_END"


def load_achievements_registry(registry_path: Path | None = None) -> list[dict[str, Any]]:
    target = registry_path or REGISTRY_PATH
    if not target.is_file():
        return []
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
        items = data.get("achievements") if isinstance(data, dict) else data
        if not isinstance(items, list):
            return []
        return [x for x in items if isinstance(x, dict) and str(x.get("id") or "").strip()]
    except Exception:
        return []


def load_play_history(path: Path | None = None) -> dict[str, Any]:
    target = path or PLAY_HISTORY_PATH
    default_data: dict[str, Any] = {
        "version": 1,
        "worldlines": {},
        "recorded_runs": [],
    }
    if not target.is_file():
        return default_data
    try:
        loaded = json.loads(target.read_text(encoding="utf-8"))
        if not isinstance(loaded, dict):
            return default_data
        loaded.setdefault("version", 1)
        if not isinstance(loaded.get("worldlines"), dict):
            loaded["worldlines"] = {}
        if not isinstance(loaded.get("recorded_runs"), list):
            loaded["recorded_runs"] = []
        return loaded
    except Exception:
        return default_data


def record_worldline_observed(
    worldline: str,
    run_token: str,
    path: Path | None = None,
) -> int:
    """按 (worldline, run_token) 幂等记录一次已游玩 ≥ 3 幕的世界线观测次数（即使中途未进幕间也能识别多周目）。"""
    wl = str(worldline or "").strip()
    tok = str(run_token or "").strip()
    if not wl or not tok:
        return 0
    key = f"{wl}::{tok}"
    data = load_play_history(path)
    wl_map: dict[str, Any] = data.setdefault("worldlines", {})
    runs: list[str] = list(data.get("recorded_runs") or [])
    if key in runs:
        return int(wl_map.get(wl, 0))
    new_count = int(wl_map.get(wl, 0)) + 1
    wl_map[wl] = new_count
    runs.append(key)
    data["recorded_runs"] = runs[-200:]
    target = path or PLAY_HISTORY_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(target, data)
    return new_count


def get_worldline_play_count(worldline: str, path: Path | None = None) -> int:
    wl = str(worldline or "").strip()
    if not wl:
        return 0
    data = load_play_history(path)
    return int((data.get("worldlines") or {}).get(wl, 0))


def load_global_achievements(path: Path | None = None) -> dict[str, Any]:
    target = path or GLOBAL_ACHIEVEMENTS_PATH
    default_data: dict[str, Any] = {
        "version": 1,
        "unlocked": {},
        "custom_epitaphs": [],
    }
    if not target.is_file():
        return default_data
    try:
        loaded = json.loads(target.read_text(encoding="utf-8"))
        if not isinstance(loaded, dict):
            return default_data
        loaded.setdefault("version", 1)
        if not isinstance(loaded.get("unlocked"), dict):
            loaded["unlocked"] = {}
        if not isinstance(loaded.get("custom_epitaphs"), list):
            loaded["custom_epitaphs"] = []
        return loaded
    except Exception:
        return default_data


def save_global_achievements(data: dict[str, Any], path: Path | None = None) -> None:
    target = path or GLOBAL_ACHIEVEMENTS_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(target, data)


def filter_candidates_for_audit(
    worldline: str,
    unlocked_ids: set[str],
    registry: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """仅返回当前剧本适用且尚未解锁的成就精简列表（省 token 且每次翻牌都是纯 NEW）。"""
    items = registry if registry is not None else load_achievements_registry()
    wl = str(worldline or "").strip()
    out: list[dict[str, Any]] = []
    for item in items:
        aid = str(item.get("id") or "").strip()
        if not aid or aid in unlocked_ids:
            continue
        wls = [str(x).strip() for x in (item.get("worldlines") or ["*"])]
        if "*" not in wls and wl not in wls:
            continue
        out.append({
            "id": aid,
            "title": str(item.get("title") or aid),
            "category": str(item.get("category") or "serious"),
            "audit_criteria": str(item.get("audit_criteria") or item.get("condition_hint") or ""),
        })
    return out


def _summarize_run_log(log_path: str | Path | None = None) -> dict[str, Any]:
    target = Path(log_path) if log_path else Path(RUN_LOG_FILE)
    stats = {
        "logged_turns": 0,
        "total_clashes": 0,
        "np_releases": 0,
        "deaths": 0,
        "seal_uses": 0,
        "coverup_count": 0,
    }
    if not target.is_file():
        return stats
    try:
        for raw in target.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except Exception:
                continue
            stats["logged_turns"] += 1
            c_ids = row.get("clash_ids") or []
            if isinstance(c_ids, list):
                stats["total_clashes"] += len(c_ids)
            if row.get("seal_consumed") or row.get("command_seal_used") or row.get("seal_used"):
                stats["seal_uses"] += 1
            for ev in row.get("events") or []:
                if not isinstance(ev, dict):
                    continue
                et = str(ev.get("type") or "")
                if et == "vfx_cue":
                    vid = str(ev.get("vfx_id") or "")
                    if vid == "command_seal":
                        stats["seal_uses"] += 1
                    elif vid not in ("", "beam", "barrage", "domain", "slash"):
                        stats["np_releases"] += 1
            if row.get("deaths"):
                stats["deaths"] += len(row["deaths"]) if isinstance(row["deaths"], list) else 1
    except Exception:
        pass
    return stats


def _fetch_all_unmerged_chronicles(session_id: str) -> list[dict[str, Any]]:
    if not has_memory_db(session_id):
        return []
    try:
        with _connect(session_id) as conn:
            rows = conn.execute(
                """
                SELECT turn_no, glo_day, time_slot, location_name, summary
                FROM chronicle
                WHERE hidden_by_summary_id IS NULL
                ORDER BY turn_no ASC
                """
            ).fetchall()
            return [
                {
                    "turn_no": int(r["turn_no"]),
                    "day": int(r["glo_day"]),
                    "time_slot": str(r["time_slot"] or ""),
                    "location": str(r["location_name"] or ""),
                    "summary": str(r["summary"] or ""),
                }
                for r in rows
            ]
    except Exception:
        return []


def build_interlude_audit_pack(
    session_id: str = DEFAULT_SESSION_ID,
    state: dict[str, Any] | None = None,
    *,
    registry_path: Path | None = None,
    global_path: Path | None = None,
) -> dict[str, Any]:
    """
    打包幕间结案成就审计包给导演 AI：
    - 阶段大总结（arcs）+ 全部未归并单幕摘要 + run_log 紧凑统计；
    - 按当前 worldline 过滤后的未解锁预设成就清单。
    """
    st = state if state is not None else load_state()
    sid = session_id or str(st.get("session_id") or DEFAULT_SESSION_ID)
    worldline = str(st.get("worldline") or "fsn_fuyuki")
    shadow = load_world_shadow(sid) or {}

    diegetic = build_diegetic_archive_view(sid) or {}
    arcs = list((diegetic.get("records") or {}).get("arcs") or [])
    unmerged_turns = _fetch_all_unmerged_chronicles(sid)
    if not unmerged_turns:
        rec = list((diegetic.get("records") or {}).get("recent_entries") or [])
        unmerged_turns = list(reversed(rec))

    run_log_stats = _summarize_run_log()
    cmd_log = list(st.get("command_log") or [])
    seals_remaining = int(st.get("command_seals", 3))
    seals_used = max(len(cmd_log), max(0, 3 - seals_remaining), int(run_log_stats.get("seal_uses", 0)))
    gas_leak_count = int(shadow.get("gas_leak_count", 0))
    run_log_stats["coverup_count"] = gas_leak_count

    es = st.get("ending_state") if isinstance(st.get("ending_state"), dict) else {}
    coalitions = [
        {
            "members": list(c.get("members") or []),
            "target": c.get("target") or "player_faction",
            "note": str(c.get("note") or ""),
            "active": bool(c.get("active", True)),
        }
        for c in (shadow.get("coalitions") or [])
    ]

    completed_wls: list[str] = []
    for _w in list(st.get("completed_worldlines") or []) + [worldline]:
        _clean = str(_w or "").strip()
        if _clean and _clean not in completed_wls:
            completed_wls.append(_clean)

    playable_worldlines: set[str] = set()
    _sc_root = Path(DATA_DIR) / "lore" / "scenarios"
    if _sc_root.is_dir():
        for _mp in _sc_root.glob("*/scenario_meta.json"):
            try:
                _meta = json.loads(_mp.read_text(encoding="utf-8"))
                _sid = str(_meta.get("scenario_id") or _mp.parent.name).strip()
                _status = str(_meta.get("status") or "ready").strip().lower()
                if _sid and _sid not in ("custom_sandbox", "fgo_chaldea") and _status != "placeholder":
                    playable_worldlines.add(_sid)
            except Exception:
                continue
    all_worldlines_completed = bool(playable_worldlines) and playable_worldlines.issubset(set(completed_wls))

    campaign_stats = {
        "worldline": worldline,
        "completed_worldlines": completed_wls,
        "completed_worldlines_count": len(completed_wls),
        "playable_worldlines_total": len(playable_worldlines),
        "all_worldlines_completed": all_worldlines_completed,
        "difficulty": str(st.get("difficulty") or "STANDARD"),
        "worldline_mode": str(st.get("worldline_mode") or "LOOSE"),
        "start_mode": str(st.get("start_mode") or "master"),
        "inherited_from": st.get("inherited_from"),
        "total_days": int(st.get("glo_day", 1)),
        "total_turns": int(st.get("glo_turn", 0)),
        "divergence_band": str(st.get("divergence_band") or "CONVERGENCE"),
        "divergence_index": int(shadow.get("divergence_index", 0)),
        "gas_leak_count": gas_leak_count,
        "command_seals_remaining": seals_remaining,
        "command_seals_used": seals_used,
        "alive_masters": list(st.get("alive_masters") or []),
        "dead_masters": list(st.get("dead_masters") or []),
        "departed_masters": list(st.get("departed_masters") or []),
        "alive_servants": list(st.get("alive_servants") or []),
        "dead_servants": list(st.get("dead_servants") or []),
        "locked_routes": dict(shadow.get("locked_routes") or {}),
        "coalitions_count": len(coalitions),
        "coalitions": coalitions,
        "player_threat_level": str((shadow.get("player_threat_intel") or {}).get("level") or "normal"),
        "end_signals": list(es.get("end_signals") or []),
        "run_log_stats": run_log_stats,
    }

    registry = load_achievements_registry(registry_path)
    global_ach = load_global_achievements(global_path)
    unlocked_ids = set((global_ach.get("unlocked") or {}).keys())
    candidates = filter_candidates_for_audit(worldline, unlocked_ids, registry=registry)

    return {
        "ok": True,
        "worldline": worldline,
        "campaign_stats": campaign_stats,
        "arc_summaries": arcs,
        "recent_turn_summaries": unmerged_turns,
        "candidate_achievements": candidates,
        "already_unlocked_count": len(unlocked_ids),
        "total_registry_count": len(registry),
        "audit_instructions": (
            "【幕间成就审计规程】"
            "1) 仅从 candidate_achievements 提供的 id 中严格勾选本局摘要与统计确实达成的成就（宁缺毋滥，严禁编造列表外 id）；"
            "2) 每条命中成就填 {\"id\": \"...\", \"unlock_note\": \"结合本局具体情节的一句评语/吐槽（≤60字）\"}；"
            "3) 额外创作 1 枚本局专属灵基铭牌 custom_epitaph: {\"title\": \"≤16字称号\", \"desc\": \"≤60字简评\"}；"
            "4) 结合终局类型（TRUE_END/GOOD_END/NORMAL_END/SPECIAL_END/BAD_END/PRUNED_END/RETIRED_END）与全篇摘要，"
            "原创/脑洞/特殊收尾可使用 SPECIAL_END 并自定义 ending_badge（如 ELOPEMENT END）与 ending_subtitle（如 特异结局 · 逃离圣杯的二人世界）；"
            "随后立即调用 archive_campaign(ending_type, ending_title, final_summary, fgo_tags, matched_achievements, custom_epitaph, ending_badge, ending_subtitle) 完成结案并推入幕间。"
        ),
    }


def commit_unlocked_achievements(
    matched_items: list[dict[str, Any]] | None,
    custom_epitaph: dict[str, Any] | None = None,
    *,
    archive_id: str,
    worldline: str,
    ending_title: str,
    registry_path: Path | None = None,
    global_path: Path | None = None,
) -> dict[str, Any]:
    """
    严格校验 AI 勾选的成就 ID 并合并写入 data/profiles/global_achievements.json：
    - 不在注册表内的 ID 丢弃并记入 ignored_ids；
    - 已解锁过的 ID 不重复计入 newly_unlocked。
    """
    registry = load_achievements_registry(registry_path)
    reg_map = {str(x["id"]): x for x in registry}
    global_ach = load_global_achievements(global_path)
    unlocked_map: dict[str, Any] = global_ach.setdefault("unlocked", {})
    epitaphs: list[dict[str, Any]] = global_ach.setdefault("custom_epitaphs", [])

    now_iso = datetime.now(timezone.utc).isoformat()
    newly_unlocked: list[dict[str, Any]] = []
    ignored_ids: list[str] = []
    seen_in_batch: set[str] = set()

    for raw in matched_items or []:
        if isinstance(raw, str):
            aid = raw.strip()
            note = ""
        elif isinstance(raw, dict):
            aid = str(raw.get("id") or raw.get("achievement_id") or "").strip()
            note = str(raw.get("unlock_note") or raw.get("note") or raw.get("comment") or "").strip()[:120]
        else:
            continue
        if not aid or aid in seen_in_batch:
            continue
        seen_in_batch.add(aid)

        meta = reg_map.get(aid)
        if not meta:
            ignored_ids.append(aid)
            continue
        if aid in unlocked_map:
            continue

        stored_entry = {
            "id": aid,
            "unlocked_at": now_iso,
            "archive_id": archive_id,
            "worldline": worldline,
            "ending_title": ending_title,
            "unlock_note": note,
        }
        unlocked_map[aid] = stored_entry
        newly_unlocked.append({
            "id": aid,
            "title": str(meta.get("title") or aid),
            "category": str(meta.get("category") or "serious"),
            "rarity": str(meta.get("rarity") or "bronze"),
            "hidden": bool(meta.get("hidden", False)),
            "condition_hint": str(meta.get("condition_hint") or ""),
            "unlocked": True,
            "is_new": True,
            "unlocked_at": now_iso,
            "archive_id": archive_id,
            "worldline": worldline,
            "ending_title": ending_title,
            "unlock_note": note,
        })

    clean_epitaph: dict[str, Any] | None = None
    if isinstance(custom_epitaph, dict):
        ep_title = str(custom_epitaph.get("title") or "").strip()[:32]
        ep_desc = str(custom_epitaph.get("desc") or custom_epitaph.get("description") or "").strip()[:120]
        if ep_title:
            clean_epitaph = {
                "archive_id": archive_id,
                "worldline": worldline,
                "ending_title": ending_title,
                "title": ep_title,
                "desc": ep_desc,
                "created_at": now_iso,
            }
            epitaphs.insert(0, clean_epitaph)
            global_ach["custom_epitaphs"] = epitaphs[:60]

    save_global_achievements(global_ach, global_path)
    return {
        "newly_unlocked": newly_unlocked,
        "ignored_ids": ignored_ids,
        "custom_epitaph": clean_epitaph,
        "unlocked_count": len(unlocked_map),
        "total_count": len(registry),
    }


def build_interlude_codex_view(
    *,
    registry_path: Path | None = None,
    global_path: Path | None = None,
) -> dict[str, Any]:
    """仅供幕间界面（phase == INTERLUDE）调用的全成就图鉴视图；隐藏未解锁项遮罩为「？？？」。"""
    registry = load_achievements_registry(registry_path)
    global_ach = load_global_achievements(global_path)
    unlocked_map: dict[str, Any] = global_ach.get("unlocked") or {}

    items: list[dict[str, Any]] = []
    for meta in registry:
        aid = str(meta["id"])
        is_hidden = bool(meta.get("hidden", False))
        u_row = unlocked_map.get(aid)
        if u_row:
            items.append({
                "id": aid,
                "unlocked": True,
                "hidden": is_hidden,
                "category": str(meta.get("category") or "serious"),
                "rarity": str(meta.get("rarity") or "bronze"),
                "worldlines": list(meta.get("worldlines") or ["*"]),
                "title": str(meta.get("title") or aid),
                "condition_hint": str(meta.get("condition_hint") or ""),
                "unlocked_at": u_row.get("unlocked_at"),
                "worldline": u_row.get("worldline"),
                "ending_title": u_row.get("ending_title"),
                "unlock_note": u_row.get("unlock_note") or "",
            })
        elif is_hidden:
            items.append({
                "id": aid,
                "unlocked": False,
                "hidden": True,
                "category": str(meta.get("category") or "serious"),
                "rarity": str(meta.get("rarity") or "bronze"),
                "worldlines": list(meta.get("worldlines") or ["*"]),
                "title": "？？？",
                "condition_hint": "隐藏因果 · 达成特定条件后于幕间揭晓",
            })
        else:
            items.append({
                "id": aid,
                "unlocked": False,
                "hidden": False,
                "category": str(meta.get("category") or "serious"),
                "rarity": str(meta.get("rarity") or "bronze"),
                "worldlines": list(meta.get("worldlines") or ["*"]),
                "title": str(meta.get("title") or aid),
                "condition_hint": str(meta.get("condition_hint") or ""),
            })

    return {
        "unlocked_count": len([x for x in items if x["unlocked"]]),
        "total_count": len(items),
        "items": items,
        "custom_epitaphs": list(global_ach.get("custom_epitaphs") or [])[:20],
    }
