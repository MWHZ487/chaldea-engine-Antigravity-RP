"""
Chaldea Engine · 本地 HTTP / SSE 舞台服务与 V0.1 核心编排函数
- 托管 engine/web/ (/) 与 asset/ (/asset)
- 暴露 /events SSE、/api/state、/api/hud、/api/seal/arm
- 提供纯 Python 编排函数（run_finalize_genesis / run_commit_turn）及对应调试 API，
  方便用户在 MCP_tool.py 中直接封装调用，也可在无 MCP 时独立跑通全链路。
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse
import uvicorn

from audio_selecor import load_audio_registry, match_bgm
from bg_selector import list_backgrounds, match_bg
from cg_worker import (
    build_external_cg_job,
    enqueue_cg_task,
    publish_cg_asset,
    resolve_cg_mode,
)
from clash_engine import resolve_clash
from director_bridge import director_manager, list_available_models
from lint_engine import validate_commit_turn
from lore_loader import (
    _resolve_worldbook_entries,
    describe_bond_stage,
    describe_romance_stage,
    evaluate_auto_worldbook_unlocks,
    get_lore,
    get_world_lore,
    list_facets,
    list_world_lore,
    load_locations,
    load_scenario_meta,
    materialize_session_cast,
    materialize_session_worldbook,
    promote_worldbook_stage,
)
from memory_db import (
    build_diegetic_archive_view,
    build_resume_packet,
    commit_memory_digest,
    get_stage_turn_history,
    index_revealed_shadow_facts,
    init_memory_db,
    recall_memory,
    record_turn_memory,
    save_last_scene_meta,
)
from tm_lore_kb import search_tm_lore
from web_bridge import (
    apply_bridge_memory_digest,
    apply_bridge_shadow_acts,
    build_web_bridge_prompt,
    execute_bridge_tools,
    extract_json_payload,
    reset_web_bridge_context,
    sanitize_web_bridge_commit,
    save_last_bridge_reply,
)
from state_store import (
    ASSET_DIR,
    DEFAULT_SESSION_ID,
    ENGINE_DIR,
    SLOT_DEFAULT_HOUR,
    TIME_SLOTS,
    advance_day_and_hour,
    advance_day_and_slot,
    advance_time_slot,
    append_run_log,
    apply_withdrawal,
    atomic_write_json,
    consume_clashes,
    consume_command_seal_if_armed,
    default_body_status,
    format_day_label,
    format_hour,
    get_issued_clashes,
    get_known_clash_reports,
    get_session_dir,
    has_pending_consumed_seal,
    hour_to_absolute_index,
    hour_to_time_slot,
    is_consumed_clash,
    load_state,
    normalize_time_slot,
    load_world_shadow,
    reset_runtime_state,
    save_state,
    save_world_shadow,
)
from save_store import (
    delete_save_slot,
    list_save_slots,
    load_from_slot,
    save_to_slot,
)
from summon_engine import (
    archive_completed_campaign,
    get_eligible_scenarios_for_legacy,
    get_genesis_options_bundle,
    list_legacy_archives,
    load_legacy_archive,
    mark_genesis_draft_finalized,
    materialize_custom_character,
    roll_initial_talents,
    roll_master_body_tier,
    roll_servant_point_pool,
    summon_servant,
    validate_master_build,
    validate_servant_build,
    validate_talent_selection,
)
from plot_anchor import apply_death
from scenario_sdk import (
    execute_midgame_summon_or_contract,
    invoke_get_summon_rules,
    invoke_on_turn_event,
    invoke_settle_genesis_roster,
    normalize_worldline_mode,
    preview_servant_master_matches,
    resolve_servant_mode_master,
)
from achievements import (
    DEFAULT_GAMEPLAY_CONFIG,
    build_interlude_audit_pack,
    build_interlude_codex_view,
    commit_unlocked_achievements,
    load_gameplay_config,
    normalize_ending_type,
    reset_gameplay_config,
    save_gameplay_config,
)
from world_sim import (
    _bump_divergence,
    ack_delivered_dream_cues,
    build_scene_brief,
    commit_shadow_act,
    compute_scene_pacing,
    evaluate_campaign_end_signals,
    get_allowed_fact_ids,
    init_world_shadow,
    inspect_scene_facts,
    load_session_timeline,
    mark_facts_revealed,
    record_player_location_exposure,
    record_player_threat_exposure,
    tick_world_shadow,
    update_world_flags,
)

WEB_DIR = os.path.join(ENGINE_DIR, "web")
INDEX_FILE = os.path.join(WEB_DIR, "index.html")
VFX_REGISTRY_FILE = Path(ASSET_DIR) / "vfx" / "registry.json"


def _get_ui_asset_version() -> str:
    """读取 index.html 中 style.css 的 ?v= 版本戳，用于 SSE 重连自动刷新旧侧边栏页面。"""
    try:
        html_text = Path(INDEX_FILE).read_text(encoding="utf-8", errors="ignore")
        m = re.search(r'style\.css\?v=([A-Za-z0-9._-]+)', html_text)
        if m:
            return m.group(1)
    except Exception:
        pass
    return ""

app = FastAPI()


@app.middleware("http")
async def disable_static_ui_cache(request, call_next):
    """禁止浏览器与插件内嵌 iframe 缓存 HTML/JS/CSS 与 API；图片/音频等 /asset/ 资源保留缓存。"""
    response = await call_next(request)
    path = request.url.path
    is_vfx_code = path.startswith("/asset/vfx/") and path.endswith((".html", ".js", ".json", ".css"))
    if (not path.startswith("/asset/") and path != "/events") or is_vfx_code:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response

# SSE 订阅队列池（每个打开的舞台标签页占一个队列）
event_queues: list[asyncio.Queue] = []

# 令咒漏点弹窗 · 回合内阻塞确认挂起表（方案 1：request_id -> { future, intent, reason, created_at }）
_pending_seal_confirms: dict[str, dict[str, Any]] = {}
_VALID_SEAL_INTENTS = {"command", "boost", "save"}

# 创世两段式读条：等待导演 AI 落盘第 1 幕的进程内状态
_awaiting_opening_turn: bool = False
_opening_progress_pct: int = 0


async def _bump_opening_progress(pct: int, phase: str, log: str) -> None:
    global _opening_progress_pct
    if not _awaiting_opening_turn:
        return
    next_pct = max(_opening_progress_pct, min(95, int(pct)))
    _opening_progress_pct = next_pct
    await broadcast_event("genesis_progress", {
        "percent": next_pct,
        "phase": phase,
        "log": log,
    })


async def broadcast_event(event_name: str, data: dict[str, Any]) -> None:
    payload = {"event": event_name, "data": json.dumps(data, ensure_ascii=False)}
    for q in list(event_queues):
        await q.put(payload)


def load_vfx_registry() -> dict[str, dict[str, Any]]:
    if not VFX_REGISTRY_FILE.is_file():
        return {}
    items = json.loads(VFX_REGISTRY_FILE.read_text(encoding="utf-8"))
    return {item["vfx_id"]: item for item in items if isinstance(item, dict) and "vfx_id" in item}


def _public_state_for_stage(state: dict[str, Any], session_id: str | None = None) -> dict[str, Any]:
    """
    面向浏览器前端（GET /api/state 与 SSE event: state）的严格脱敏视图：
    - 绝不向浏览器暴露 bonds 数值、未遭遇敌人的 alive/dead 名单或 active_facets；
    - 当 memory.db 已建立 entity_dossier 迷雾档时，body_status 仅保留已建档/已遭遇角色。
    """
    sid = session_id or str(state.get("session_id") or DEFAULT_SESSION_ID)
    raw_body = state.get("body_status") or {}
    diegetic = build_diegetic_archive_view(sid)
    dossiers_by_id = (diegetic or {}).get("dossiers_by_id") or {}
    if diegetic is not None and dossiers_by_id:
        filtered_body = {cid: parts for cid, parts in raw_body.items() if cid in dossiers_by_id}
    else:
        filtered_body = dict(raw_body)

    cur_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    cur_hour = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time") or "深夜"), 22)

    raw_es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    public_ending_state = {
        "can_conclude": bool(raw_es.get("can_conclude", str(state.get("worldline_mode") or "").upper() in ("SANDBOX", "FREE_SANDBOX"))),
        "unlock_reasons": list(raw_es.get("unlock_reasons") or []),
        "proposal": raw_es.get("proposal"),
        "last_archive_id": raw_es.get("last_archive_id"),
    }

    return {
        "phase": state.get("phase", "GENESIS"),
        "worldline": state.get("worldline", "fsn_fuyuki"),
        "supports_servants": bool((load_scenario_meta(str(state.get("worldline") or "")) or {}).get("supports_servants", True)),
        "difficulty": state.get("difficulty", "STANDARD"),
        "start_mode": state.get("start_mode", "master"),
        "worldline_mode": state.get("worldline_mode", "LOOSE"),
        "master_id": state.get("master_id"),
        "player_servant": state.get("player_servant"),
        "glo_day": cur_day,
        "day_label": format_day_label(cur_day),
        "glo_turn": state.get("glo_turn", 0),
        "glo_location": state.get("glo_location", ""),
        "glo_time": state.get("glo_time", ""),
        "glo_hour": cur_hour,
        "clock_label": format_hour(cur_hour),
        "weather": str(state.get("weather") or ""),
        "opening_context": dict(state.get("opening_context") or {}),
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "command_seals": state.get("command_seals", 3),
        "seal_style": state.get("seal_style", "fujimaru"),
        "seal_armed": bool(state.get("seal_armed", False)),
        "seal_intent": state.get("seal_intent"),
        "command_log": list(state.get("command_log") or []),
        "body_status": filtered_body,
        "ending_state": public_ending_state,
    }


# ==================== 核心事务编排（供 REST / 未来 MCP_tool.py 复用） ====================

async def run_finalize_genesis(payload: dict[str, Any]) -> dict[str, Any]:
    """
    V0.1 普通模式（STANDARD）创世锁单：
    1. 推送 genesis_start
    2. 冲突替换 & 将本局实际角色复制物化至 data/sessions/{session_id}/characters/
    3. 校验所有选定 facet_id 对应文件真实存在
    4. 从局内副本 profile.json 读取 bond_profile.init，初始化 7 部位 body_status
    5. 落盘 state.json（phase=ACTIVE, glo_turn=0），解锁 commit_turn，推送 genesis_complete
    """
    global _awaiting_opening_turn, _opening_progress_pct
    scenario_id = str(payload.get("worldline") or payload.get("scenario_id") or "fsn_fuyuki")
    session_id = str(payload.get("session_id") or DEFAULT_SESSION_ID)
    base_cast_ids = list(payload.get("base_cast_ids") or [])
    replaced_slots = dict(payload.get("replaced_slots") or {})
    extra_summons = list(payload.get("extra_summons") or [])
    custom_characters = list(payload.get("custom_characters") or [])
    selected_facets = dict(payload.get("selected_facets") or {})
    allow_global_fallback = bool(payload.get("allow_global_fallback", False))
    start_mode = str(payload.get("start_mode") or "master").strip().lower()
    if start_mode not in ("master", "servant", "inherit_master", "inherit_servant"):
        start_mode = "master"
    is_servant_start = start_mode in ("servant", "inherit_servant")
    req_player_servant_id = str(payload.get("player_servant_id") or "").strip()
    if is_servant_start and req_player_servant_id:
        if req_player_servant_id not in base_cast_ids:
            base_cast_ids.append(req_player_servant_id)
        if scenario_id == "fsn_fuyuki" and not bool(payload.get("allow_duplicate_class", False)):
            if req_player_servant_id == "hassan_of_the_cursed_arm":
                base_cast_ids = [x for x in base_cast_ids if x != "sasaki_kojirou"]
            elif req_player_servant_id == "sasaki_kojirou":
                base_cast_ids = [x for x in base_cast_ids if x != "hassan_of_the_cursed_arm"]
    inherited_from = str(payload.get("inherited_from") or "").strip() or None
    completed_worldlines: list[str] = []

    # 继承档案合法性与时间线校验（继承为御主只能进后续时间线）
    if inherited_from:
        leg = load_legacy_archive(inherited_from)
        if leg is None:
            return {"ok": False, "errors": [f"LEGACY_ARCHIVE_NOT_FOUND:{inherited_from}"]}
        completed_worldlines = list(leg.get("completed_worldlines") or [])
        if start_mode == "inherit_master" and not payload.get("bypass_timeline_check", False):
            elig = get_eligible_scenarios_for_legacy(inherited_from, inherit_mode="master")
            elig_ids = {s["scenario_id"] for s in (elig.get("eligible_scenarios") or [])}
            if scenario_id not in elig_ids:
                return {
                    "ok": False,
                    "errors": [f"INHERIT_TIMELINE_NOT_ELIGIBLE:{scenario_id}"],
                    "eligible_scenarios": sorted(elig_ids),
                }

    req_difficulty = str(payload.get("difficulty") or "STANDARD").upper()
    await broadcast_event("genesis_start", {
        "mode": "despair" if req_difficulty == "DESPAIR" else start_mode,
        "difficulty": req_difficulty,
        "worldline": scenario_id,
    })
    await broadcast_event("genesis_progress", {
        "percent": 5,
        "phase": "正在物化本局独立角色档案……",
        "log": f"[GENESIS] scenario={scenario_id} mode={start_mode} replacing={list(replaced_slots.keys())}",
    })

    manifest = materialize_session_cast(
        scenario_id=scenario_id,
        base_cast_ids=base_cast_ids,
        replaced_slots=replaced_slots,
        extra_summons=extra_summons,
        session_id=session_id,
        reset_existing=True,
        allow_global_fallback=allow_global_fallback,
        selected_facets=selected_facets,
    )
    if manifest["errors"]:
        return {"ok": False, "errors": manifest["errors"], "manifest": manifest}

    # 物化玩家自建御主 / 自建从者 / 继承英灵态（严格仅写入局内 session 目录）
    resolved_master_id = payload.get("master_id")
    used_hero_roots = {
        str(m.get("hero_root") or cid)
        for cid, m in (manifest.get("characters") or {}).items()
        if m.get("class_name")
    }
    custom_errors: list[str] = []
    ai_completion_hints: list[dict[str, Any]] = []
    for spec in custom_characters:
        if not isinstance(spec, dict):
            continue
        spec_role = str(spec.get("role") or ("servant" if spec.get("class_name") else "master")).lower()
        if spec_role == "servant":
            if spec.get("pool_id") or spec.get("enforce_servant_budget"):
                v_res = validate_servant_build(
                    spec,
                    allow_extra_classes=bool(payload.get("allow_extra_classes", False)),
                )
                if not v_res["ok"]:
                    custom_errors.extend(v_res["errors"])
                    continue
        c_res = materialize_custom_character(spec, session_id=session_id)
        if not c_res.get("ok"):
            custom_errors.append(str(c_res.get("error") or "CUSTOM_CHAR_FAILED"))
            continue
        if c_res.get("talent_completion") and int(c_res["talent_completion"].get("ai_fill_needed") or 0) > 0:
            ai_completion_hints.append({
                "char_id": c_res["char_id"],
                "true_name": c_res["true_name"],
                "class_name": c_res.get("class_name"),
                **c_res["talent_completion"],
                "instruction": "请导演 AI 结合该英灵真名、历史出处与宝具故事补写其余固有技能（开局禁 EX 级），仅写入局内档案。",
            })
        cid = c_res["char_id"]
        c_cls = c_res.get("class_name")
        c_hroot = str(spec.get("hero_root") or cid)
        if c_cls:
            if c_hroot in used_hero_roots:
                custom_errors.append(f"HERO_ROOT_COLLISION:{cid}:{c_hroot}")
                continue
            used_hero_roots.add(c_hroot)
        elif not resolved_master_id:
            resolved_master_id = cid
        manifest["characters"][cid] = {
            "source": "custom",
            "class_name": c_cls,
            "hero_root": c_hroot,
            "override_applied": False,
        }
    if custom_errors:
        return {"ok": False, "errors": custom_errors, "manifest": manifest}
    if custom_characters:
        atomic_write_json(get_session_dir(session_id) / "manifest.json", manifest)

    session_chars_dir = get_session_dir(session_id) / "characters"
    cast_ids = list(manifest["characters"].keys())
    facet_menu = list_facets(
        cast_ids,
        scenario_id=scenario_id,
        session_id=session_id,
        prefer_session=True,
        allow_fgo=payload.get("allow_fgo"),
    )

    await broadcast_event("genesis_progress", {
        "percent": 9,
        "phase": "正在校验召唤侧面与初始契约……",
        "log": f"[FACETS] locked {len(cast_ids)} characters",
    })

    # 确定从者模式下的玩家主控从者 ID（支持扮演剧本内从者、自建英灵与继承英灵态）
    resolved_player_servant_id: str | None = None
    if is_servant_start:
        if req_player_servant_id and req_player_servant_id in manifest["characters"] and (manifest["characters"].get(req_player_servant_id) or {}).get("class_name"):
            resolved_player_servant_id = req_player_servant_id
        else:
            for cid_cand, cmeta_cand in (manifest.get("characters") or {}).items():
                if (cmeta_cand or {}).get("source") == "custom" and (cmeta_cand or {}).get("class_name"):
                    resolved_player_servant_id = cid_cand
                    break
        if not resolved_player_servant_id:
            return {"ok": False, "errors": ["PLAYER_SERVANT_NOT_FOUND"], "manifest": manifest}

    sc_meta = load_scenario_meta(scenario_id) or {}
    supports_servants = bool(sc_meta.get("supports_servants", True))
    difficulty = str(payload.get("difficulty") or "STANDARD").upper()
    if difficulty not in ("STANDARD", "HARDCORE", "DESPAIR"):
        difficulty = "STANDARD"
    worldline_mode = normalize_worldline_mode(payload.get("worldline_mode"))
    wb_vis = str(payload.get("worldbook_visibility") or ("public" if difficulty == "DESPAIR" else "mage_common"))
    has_player_servant_init = bool(is_servant_start or replaced_slots or extra_summons or any(
        (m or {}).get("source") == "custom" and bool((m or {}).get("class_name"))
        for m in (manifest.get("characters") or {}).values()
    ))
    if not supports_servants:
        init_seals = 0
    elif payload.get("command_seals") is not None:
        init_seals = max(0, min(3, int(payload["command_seals"])))
    elif worldline_mode == "STRICT" and not has_player_servant_init:
        init_seals = 0
    else:
        init_seals = 3

    active_facets: dict[str, str] = {}
    bonds: dict[str, dict[str, Any]] = {}
    body_status: dict[str, dict[str, str]] = {}
    alive_servants: list[str] = []
    alive_masters: list[str] = []

    for cid in cast_ids:
        meta = facet_menu.get(cid, {})
        ov_default = (manifest.get("characters", {}).get(cid) or {}).get("override_default_facet")
        valid_opts = {o["facet_id"] for o in meta.get("options", [])}
        explicit_fid = selected_facets.get(cid) or ov_default
        if explicit_fid:
            if explicit_fid not in valid_opts:
                return {"ok": False, "errors": [f"FACET_NOT_SELECTED_OR_INVALID:{cid}"]}
            fid = explicit_fid
        elif meta.get("auto_selected"):
            fid = meta["facet_id"]
        elif meta.get("default_facet_id"):
            fid = meta["default_facet_id"]
        else:
            return {"ok": False, "errors": [f"FACET_NOT_SELECTED_OR_INVALID:{cid}"]}

        fpath = session_chars_dir / cid / "facets" / f"{fid}.md"
        if not fpath.is_file():
            return {"ok": False, "errors": [f"FACET_FILE_MISSING:{cid}:{fid}"]}

        prof = json.loads((session_chars_dir / cid / "profile.json").read_text(encoding="utf-8"))
        active_facets[cid] = fid
        init_bond = dict((prof.get("bond_profile") or {}).get("init") or {
            "trust": 15, "respect": 15, "affection": 10, "understanding": 5, "awe": 0, "betrayal_risk": 10
        })
        _g_str = str(prof.get("gender") or "").lower()
        _tr_set = {str(t or "").strip().lower() for t in (prof.get("traits") or [])}
        if ("女" in _g_str or "female" in _g_str or "女性" in _tr_set or "female" in _tr_set) and "romance" not in init_bond:
            init_bond["romance"] = 0
        bonds[cid] = init_bond

        is_servant = bool(prof.get("class_name"))
        if is_servant:
            alive_servants.append(cid)
            body_status[cid] = default_body_status(with_command_seal_mark=False)
        else:
            alive_masters.append(cid)
            body_status[cid] = default_body_status(with_command_seal_mark=(cid == resolved_master_id and init_seals > 0))

    wb_manifest = materialize_session_worldbook(
        scenario_id=scenario_id,
        session_id=session_id,
        reset_existing=True,
    )

    slot_bindings: dict[str, str] = {}
    for cid, meta in (manifest.get("characters") or {}).items():
        cls = meta.get("class_name")
        if cls:
            slot_bindings.setdefault(str(cls).strip().lower(), cid)
    if resolved_master_id:
        slot_bindings.setdefault("player_master", str(resolved_master_id))
    for k, v in (payload.get("slot_bindings") or {}).items():
        slot_bindings[str(k).strip().lower()] = str(v)

    locations = load_locations(scenario_id)

    # 解析开局时间节点与开局地点（支持 Day <= 0 前夜与 AI 自主择定地点）
    raw_start_loc = str(payload.get("start_location") or "").strip()
    req_loc_mode = str(payload.get("start_location_mode") or "").strip().lower()
    if req_loc_mode == "ai_decided" or raw_start_loc.lower() in ("", "auto"):
        start_location_mode = "ai_decided"
        resolved_start_loc = ""
    elif not locations or raw_start_loc in locations:
        start_location_mode = "fixed"
        resolved_start_loc = raw_start_loc
    else:
        start_location_mode = "ai_decided"
        resolved_start_loc = ""

    resolved_day = int(payload["start_day"]) if payload.get("start_day") is not None else 1
    raw_start_time = str(payload.get("start_time") or "").strip()
    if payload.get("start_hour") is not None:
        resolved_hour = int(payload["start_hour"]) % 24
        resolved_time = raw_start_time or hour_to_time_slot(resolved_hour)
    else:
        resolved_time = raw_start_time or "深夜"
        resolved_hour = SLOT_DEFAULT_HOUR.get(resolved_time, 22)

    time_anchor_id = str(payload.get("time_anchor_id") or "").strip()
    time_anchor_label = str(payload.get("time_anchor_label") or "").strip()
    player_opening_hook = str(payload.get("opening_hook") or "").strip()[:1000]
    if not player_opening_hook:
        for spec in custom_characters:
            if isinstance(spec, dict) and str(spec.get("opening_hook") or "").strip():
                player_opening_hook = str(spec["opening_hook"]).strip()[:1000]
                break

    # 从者模式（servant / inherit_servant）：按原配 / 无触媒随机 / 词条属性相性解析契约御主并干净替换原配从者
    servant_binding: dict[str, Any] | None = None
    if is_servant_start and resolved_player_servant_id:
        p_sv_prof = json.loads((session_chars_dir / resolved_player_servant_id / "profile.json").read_text(encoding="utf-8"))
        default_route = "canon_master" if req_player_servant_id else "no_relic_random"
        servant_summon_route = str(payload.get("servant_summon_route") or default_route).strip().lower()
        servant_binding = resolve_servant_mode_master(
            scenario_id,
            player_servant_id=resolved_player_servant_id,
            summon_route=servant_summon_route,
            class_name=str(p_sv_prof.get("class_name") or ""),
            alignment=str(p_sv_prof.get("alignment") or ""),
            attribute=str(p_sv_prof.get("attribute") or ""),
            traits=[str(t).strip() for t in (p_sv_prof.get("traits") or []) if str(t).strip()],
            worldline_mode=worldline_mode,
            time_anchor_id=time_anchor_id,
            glo_day=resolved_day,
            session_chars=set(manifest["characters"].keys()),
            seed=payload.get("roster_seed"),
        )
        resolved_master_id = servant_binding.get("matched_master_id") or None
        replaced_sv_id = str(servant_binding.get("replaced_servant_id") or "").strip()
        drop_ids: list[str] = []
        if replaced_sv_id and replaced_sv_id != resolved_player_servant_id:
            drop_ids.append(replaced_sv_id)
            if scenario_id == "fsn_fuyuki" and replaced_sv_id == "medea" and "sasaki_kojirou" != resolved_player_servant_id:
                drop_ids.append("sasaki_kojirou")
        dropped_list = list(manifest.get("dropped_originals") or [])
        for did in drop_ids:
            if did in alive_servants:
                alive_servants.remove(did)
            active_facets.pop(did, None)
            bonds.pop(did, None)
            body_status.pop(did, None)
            manifest.get("characters", {}).pop(did, None)
            if did not in dropped_list:
                dropped_list.append(did)
        if drop_ids:
            manifest["dropped_originals"] = dropped_list
            atomic_write_json(get_session_dir(session_id) / "manifest.json", manifest)
            for sk, sv in list(slot_bindings.items()):
                if sv in drop_ids:
                    slot_bindings.pop(sk, None)
        p_sv_cls = str(p_sv_prof.get("class_name") or "").strip().lower()
        if p_sv_cls:
            slot_bindings[p_sv_cls] = resolved_player_servant_id
        slot_bindings["player_servant"] = resolved_player_servant_id
        if resolved_master_id:
            slot_bindings["player_master"] = str(resolved_master_id)
        else:
            slot_bindings.pop("player_master", None)

        # 令咒属契约 NPC 御主所有；无主独立现界为 0
        init_seals = 3 if resolved_master_id else 0
        for mid_key in list(alive_masters):
            body_status[mid_key] = default_body_status(
                with_command_seal_mark=(bool(resolved_master_id) and mid_key == resolved_master_id and init_seals > 0)
            )

        bind_loc = str(servant_binding.get("summon_location") or "").strip()
        if start_location_mode == "ai_decided" and bind_loc and (not locations or bind_loc in locations):
            resolved_start_loc = bind_loc
            start_location_mode = "fixed"

    # Turn 0 默认在场角色：从者模式仅含玩家从者与契约御主；御主模式仅含玩家主控角色与创世已召唤搭档
    if payload.get("present_entities"):
        initial_present = [str(x) for x in payload["present_entities"] if str(x) in manifest["characters"]]
    elif is_servant_start and resolved_player_servant_id:
        initial_present = [resolved_player_servant_id]
        if resolved_master_id and str(resolved_master_id) in manifest["characters"]:
            initial_present.append(str(resolved_master_id))
    else:
        player_custom_ids = [
            cid for cid, meta in (manifest.get("characters") or {}).items()
            if (meta or {}).get("source") == "custom"
        ]
        partner_summon_ids: list[str] = []
        if start_mode in ("master", "inherit_master"):
            for new_cid in list(replaced_slots.values()) + list(extra_summons):
                scid = str(new_cid or "").strip()
                if scid and scid in manifest["characters"]:
                    partner_summon_ids.append(scid)
        initial_present = list(dict.fromkeys([
            *([str(resolved_master_id)] if resolved_master_id and str(resolved_master_id) in manifest["characters"] else []),
            *player_custom_ids,
            *partner_summon_ids,
        ]))
        if not initial_present:
            initial_present = list(cast_ids)

    opening_context: dict[str, Any] = {
        "time_anchor_id": time_anchor_id or "auto",
        "time_anchor_label": time_anchor_label,
        "start_location_mode": start_location_mode,
        "player_opening_hook": player_opening_hook,
        "elapsed_timeline_notes": [],
    }
    if servant_binding is not None:
        opening_context["servant_contract"] = servant_binding

    state = load_state()
    state.update({
        "phase": "ACTIVE",
        "worldline": scenario_id,
        "session_id": session_id,
        "difficulty": difficulty,
        "worldline_mode": worldline_mode,
        "start_mode": start_mode,
        "master_id": resolved_master_id,
        "player_servant": resolved_player_servant_id,
        "inherited_from": inherited_from,
        "completed_worldlines": completed_worldlines,
        "glo_day": resolved_day,
        "glo_turn": 0,
        "glo_location": resolved_start_loc,
        "glo_time": resolved_time,
        "glo_hour": resolved_hour,
        "weather": str(payload.get("start_weather") or ""),
        "opening_context": opening_context,
        "divergence_band": "CONVERGENCE",
        "worldbook_visibility": wb_vis,
        "unlocked_worldbook": {},
        "slot_bindings": slot_bindings,
        "revealed_facts": [],
        "command_seals": init_seals,
        "seal_style": str(payload.get("seal_style") or state.get("seal_style") or "fujimaru"),
        "seal_armed": False,
        "seal_intent": None,
        "command_log": [],
        "alive_servants": alive_servants,
        "alive_masters": alive_masters,
        "dead_servants": [],
        "dead_masters": [],
        "departed_masters": [],
        "present_entities": initial_present,
        "active_facets": active_facets,
        "bonds": bonds,
        "body_status": body_status,
        "plot_anchors_override": {},
        "ending_state": {
            "can_conclude": str(state.get("worldline_mode") or "").upper() in ("SANDBOX", "FREE_SANDBOX"),
            "unlock_reasons": ["FREE_SANDBOX"] if str(state.get("worldline_mode") or "").upper() in ("SANDBOX", "FREE_SANDBOX") else [],
            "end_signals": [],
            "proposal": None,
            "last_archive_id": None,
        },
    })
    state.pop("plot_shields", None)
    state.pop("plot_alert", None)

    # 分世界规则插件钩子：结算全战场主从编制（INTACT / DISPLACED / REASSIGNED）、槽位锁与蝴蝶效应
    roster_settlement = invoke_settle_genesis_roster(
        scenario_id=scenario_id,
        session_id=session_id,
        state=state,
        payload=payload,
        manifest=manifest,
    )

    shadow_init = init_world_shadow(
        state=state,
        scenario_id=scenario_id,
        locations=locations,
        session_id=session_id,
        activity_weights=roster_settlement.get("activity_weights") or payload.get("activity_weights"),
        actor_goals=roster_settlement.get("actor_goals"),
        master_id=resolved_master_id,
        reset_chronicle=True,
    )
    if roster_settlement.get("set_flags") or roster_settlement.get("clear_flags"):
        update_world_flags(
            session_id=session_id,
            add_flags=list(roster_settlement.get("set_flags") or []),
            clear_flags=list(roster_settlement.get("clear_flags") or []),
        )
    if roster_settlement.get("divergence_delta"):
        sh_gen = load_world_shadow(session_id)
        if isinstance(sh_gen, dict):
            _bump_divergence(sh_gen, state, int(roster_settlement["divergence_delta"]))
            save_world_shadow(sh_gen, session_id)
    if shadow_init.get("elapsed_pre_start_summary"):
        state["opening_context"]["elapsed_timeline_notes"] = list(shadow_init["elapsed_pre_start_summary"])
    state["opening_context"].setdefault("run_token", uuid.uuid4().hex[:12])
    mem_init = init_memory_db(
        state=state,
        session_id=session_id,
        reset=True,
        master_id=resolved_master_id,
        known_true_name_ids=payload.get("known_true_name_ids"),
    )
    # 若开局附带初始礼装/圣遗物/继承遗物，自动登记进 memory.db 的 mystic_assets
    initial_assets = list(payload.get("initial_assets") or [])
    if initial_assets:
        normalized_assets = [
            {
                "asset_id": a.get("asset_id"),
                "asset_type": a.get("asset_type") or a.get("kind") or "mystic_code",
                "name": a.get("name"),
                "owner_or_holder": a.get("owner_or_holder") or a.get("owner_id") or resolved_master_id or "",
                "location_id": a.get("location_id") or state.get("glo_location") or "",
                "significance_and_effect": a.get("significance_and_effect") or a.get("description") or a.get("desc") or "",
                "status": a.get("status") or "intact",
            }
            for a in initial_assets
            if isinstance(a, dict) and a.get("name")
        ]
        if normalized_assets:
            commit_memory_digest(
                payload={"asset_updates": normalized_assets},
                state=state,
                session_id=session_id,
            )
    save_state(state)

    wait_for_ai_opening = bool(payload.get("wait_for_ai_opening", False))
    await broadcast_event("genesis_progress", {
        "percent": 14 if wait_for_ai_opening else 92,
        "phase": "世界线与记忆库构建完毕……" if wait_for_ai_opening else "坐标锁定，正在展开舞台……",
        "log": f"[READY] servants={len(alive_servants)} masters={len(alive_masters)} worldbook={wb_manifest['entry_count']}",
    })
    await broadcast_event("state", _public_state_for_stage(state, session_id))

    if wait_for_ai_opening:
        _awaiting_opening_turn = True
        _opening_progress_pct = 16
        await broadcast_event("genesis_progress", {
            "percent": 16,
            "phase": "世界线已就绪 · 正在由导演 AI 编织第 1 幕序章（首次开团可能需要等待约 1–2 分钟）……",
            "log": "[DIRECTOR] 已触发开场指令，首次初始化与第 1 幕编织可能需要等待约 1–2 分钟，请耐心等候...",
        })
        await broadcast_event("genesis_awaiting_opening", {
            "worldline": scenario_id,
            "start_mode": start_mode,
            "title": f"{scenario_id} · 等待第 1 幕落盘",
            "phase": "世界线已就绪 · 正在由导演 AI 编织第 1 幕序章……",
        })
    else:
        _awaiting_opening_turn = False
        _opening_progress_pct = 100
        await broadcast_event("genesis_complete", {
            "title": f"{scenario_id} · 创世完成",
            "log": "[SYSTEM] 世界线坐标已锁定，进入第 1 幕。",
        })
    mark_genesis_draft_finalized(payload.get("draft_id"))
    return {
        "ok": True,
        "wait_for_ai_opening": wait_for_ai_opening,
        "state_summary": {
            "phase": state["phase"],
            "worldline": state["worldline"],
            "session_id": session_id,
            "difficulty": difficulty,
            "worldline_mode": worldline_mode,
            "glo_day": state["glo_day"],
            "day_label": format_day_label(state["glo_day"]),
            "glo_location": state["glo_location"],
            "opening_context": state["opening_context"],
            "master_id": state.get("master_id"),
            "player_servant": state.get("player_servant"),
            "servant_contract": state["opening_context"].get("servant_contract"),
            "divergence_band": state["divergence_band"],
            "present_entities": state["present_entities"],
            "alive_servants": state["alive_servants"],
            "alive_masters": state["alive_masters"],
            "dropped_originals": manifest["dropped_originals"],
            "active_facets": state["active_facets"],
            "slot_bindings": state["slot_bindings"],
            "war_roster": state.get("war_roster", {}),
            "slot_locks": state.get("slot_locks", {}),
            "worldbook": wb_manifest,
            "memory_db": mem_init,
            "ai_completion_hints": ai_completion_hints,
        },
    }


async def run_commit_turn(
    payload: dict[str, Any],
    allowed_facts: set[str] | None = None,
    cg_generator_fn=None,
) -> dict[str, Any]:
    """
    执行 commit_turn 校验、原子落账、令咒扣减、音频匹配、异步 CG 入队与 SSE 推送。
    """
    global _awaiting_opening_turn, _opening_progress_pct
    state = load_state()
    scenario_id = state.get("worldline") or "fsn_fuyuki"
    locations = load_locations(scenario_id)
    audio_reg = load_audio_registry()
    audio_tags_enum = set(audio_reg.get("tags_enum", []))
    vfx_registry = load_vfx_registry()
    issued = get_issued_clashes()

    sid = state.get("session_id") or DEFAULT_SESSION_ID
    session_chars_dir = get_session_dir(sid) / "characters"
    known_entities = (
        {p.name for p in session_chars_dir.iterdir() if p.is_dir()}
        if session_chars_dir.is_dir() else set()
    )

    effective_allowed_facts = (
        allowed_facts if allowed_facts is not None else get_allowed_fact_ids(state, session_id=sid)
    )

    shadow_for_pacing = load_world_shadow(sid) or {}
    pacing_info = compute_scene_pacing(state, shadow_for_pacing, session_id=sid)
    check = validate_commit_turn(
        payload=payload,
        state=state,
        issued_clashes=issued,
        consumed_clash_checker=is_consumed_clash,
        locations=locations,
        audio_tags_enum=audio_tags_enum,
        vfx_registry=vfx_registry,
        known_entities=known_entities,
        allowed_facts=effective_allowed_facts,
        has_pending_seal=has_pending_consumed_seal(),
        external_hostiles_present=pacing_info.get("external_hostiles_present"),
    )
    if not check["ok"]:
        return {"ok": False, "errors": check["errors"]}

    # ---------- intercept 轻分支：不递增幕数、不推进时间、不写 run_log ----------
    if payload["turn_kind"] == "intercept":
        ic = payload["intercept"]
        actor = ic["actor"]
        items = ic["unknown_items"]
        turn_no = int(state.get("glo_turn", 0))
        loc_name = (locations.get(state.get("glo_location", "")) or {}).get("name") or state.get("glo_location", "")
        time_slot = state.get("glo_time", "")
        msg = f"信息迷雾拦截：{actor} 当前无从得知 {'、'.join(items)}"
        await broadcast_event("intercept", {"actor": actor, "unknown_items": items, "message": msg})
        receipt = f"【第{turn_no}幕】{loc_name}·{time_slot}｜{msg}"
        return {"ok": True, "turn_no": turn_no, "receipt": receipt, "warnings": []}

    # ---------- scene 正常落账分支 ----------
    scene = payload["scene"]
    segments = payload["segments"]
    events = payload.get("events") or []
    summary = payload["summary"]

    # 1. 处理事件落账（地点 / 时间与天数 / 在场 / 7 部位体况 / 暗箱揭晓）
    present = list(state.get("present_entities") or [])
    seal_chant_override = ""
    vfx_to_emit: list[dict[str, Any]] = []
    old_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    old_slot = str(state.get("glo_time", "深夜"))
    old_hour = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(old_slot, 22)
    old_loc = str(state.get("glo_location") or "").strip()
    total_adv = 0
    total_adv_hours = 0
    used_hours_adv = False
    newly_revealed: list[str] = []
    pending_wb_unlocks: list[dict[str, str]] = []
    pending_withdrawals: list[dict[str, Any]] = []
    bond_before_snap: dict[str, tuple[dict[str, Any], dict[str, str] | None, dict[str, Any]]] = {}

    for ev in events:
        etype = ev["type"]
        if etype == "location_change":
            state["glo_location"] = ev["location_id"]
        elif etype == "time_advance":
            if ev.get("advance_hours") is not None:
                hrs = int(ev["advance_hours"])
                used_hours_adv = True
                total_adv_hours += hrs
                new_day, new_hour, new_slot = advance_day_and_hour(
                    int(state["glo_day"]) if state.get("glo_day") is not None else 1,
                    int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time", "深夜")), 22),
                    hrs,
                )
                state["glo_day"] = new_day
                state["glo_hour"] = new_hour
                state["glo_time"] = new_slot
            elif ev.get("advance_slots") is not None:
                steps = int(ev["advance_slots"])
                total_adv += steps
                new_day, new_slot = advance_day_and_slot(
                    int(state["glo_day"]) if state.get("glo_day") is not None else 1,
                    str(state.get("glo_time", "深夜")),
                    steps,
                )
                state["glo_day"] = new_day
                state["glo_time"] = new_slot
                state["glo_hour"] = SLOT_DEFAULT_HOUR.get(new_slot, 22)
            elif ev.get("day") is not None or ev.get("hour") is not None:
                cur_d = int(state["glo_day"]) if state.get("glo_day") is not None else 1
                cur_h = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time", "深夜")), 22)
                norm_ev_slot = normalize_time_slot(ev.get("time_slot"), hour=ev.get("hour"))
                tgt_d = int(ev["day"]) if ev.get("day") is not None else cur_d
                tgt_h = int(ev["hour"]) % 24 if ev.get("hour") is not None else (SLOT_DEFAULT_HOUR[norm_ev_slot] if norm_ev_slot in TIME_SLOTS else cur_h)
                delta_h = max(0, hour_to_absolute_index(tgt_d, tgt_h) - hour_to_absolute_index(cur_d, cur_h))
                used_hours_adv = True
                total_adv_hours += delta_h
                state["glo_day"] = tgt_d
                state["glo_hour"] = tgt_h
                state["glo_time"] = normalize_time_slot(ev.get("time_slot"), hour=tgt_h) or hour_to_time_slot(tgt_h)
        elif etype == "entity_enter":
            eid = ev["entity_id"]
            if eid not in present:
                present.append(eid)
        elif etype == "entity_exit":
            eid = ev["entity_id"]
            if eid in present:
                present.remove(eid)
        elif etype == "entity_withdraw":
            pending_withdrawals.append(dict(ev))
        elif etype == "reveal_fact":
            fid = str(ev.get("fact_id") or "").strip()
            if fid:
                newly_revealed.append(fid)
        elif etype == "unlock_worldbook":
            tid = str(ev.get("topic_id") or "").strip()
            stg = str(ev.get("stage") or "").strip().lower()
            rsn = str(ev.get("reason") or "").strip()
            if tid and stg in ("hint", "revealed"):
                pending_wb_unlocks.append({"topic_id": tid, "stage": stg, "reason": rsn})
        elif etype == "somatic_update":
            eid = ev["entity_id"]
            bs = state.setdefault("body_status", {}).setdefault(eid, default_body_status())
            for part, phrase in ev["updates"].items():
                bs[part] = phrase
        elif etype == "romance_somatic_update":
            eid = str(ev.get("entity_id") or "").strip()
            updates = ev.get("updates")
            if eid and isinstance(updates, dict):
                _p = {}
                pf_path = get_session_dir(sid) / "characters" / eid / "profile.json"
                if pf_path.is_file():
                    try:
                        _p = json.loads(pf_path.read_text(encoding="utf-8"))
                    except Exception:
                        _p = {}
                _g_str = str(_p.get("gender") or "").lower()
                _tr_set = {str(t or "").strip().lower() for t in (_p.get("traits") or [])}
                if "女" in _g_str or "female" in _g_str or "女性" in _tr_set or "female" in _tr_set:
                    rs = state.setdefault("romance_somatic", {}).setdefault(eid, {})
                    for part, phrase in updates.items():
                        if part in ("face", "chest", "abdomen", "feet", "hands"):
                            rs[part] = str(phrase).strip()
        elif etype == "bond_shift":
            eid = str(ev.get("entity_id") or "").strip()
            dim = str(ev.get("dimension") or "").strip().lower()
            delta_tag = str(ev.get("delta") or "").strip().lower()
            _BOND_DELTA_MAP = {
                "up_small": 5.0,
                "up_medium": 10.0,
                "up_large": 18.0,
                "down_small": -5.0,
                "down_medium": -12.0,
                "down_large": -22.0,
            }
            if eid and dim and delta_tag in _BOND_DELTA_MAP:
                b_entry = state.setdefault("bonds", {}).setdefault(eid, {
                    "trust": 15, "respect": 15, "affection": 10,
                    "understanding": 5, "awe": 0, "betrayal_risk": 10,
                })
                _p = {}
                pf_path = get_session_dir(sid) / "characters" / eid / "profile.json"
                if pf_path.is_file():
                    try:
                        _p = json.loads(pf_path.read_text(encoding="utf-8"))
                    except Exception:
                        _p = {}
                if eid not in bond_before_snap:
                    bond_before_snap[eid] = (
                        describe_bond_stage(b_entry),
                        describe_romance_stage(b_entry, _p),
                        _p,
                    )
                raw_step = _BOND_DELTA_MAP[delta_tag]
                cur_diff = str(state.get("difficulty") or "STANDARD").strip().upper()
                # 按难度加权羁绊与背叛代价：硬核/绝望下赢得信任更难、触雷与背叛风险飙升更快
                if dim == "betrayal_risk":
                    if raw_step > 0:
                        raw_step *= {"HARDCORE": 1.25, "DESPAIR": 1.50}.get(cur_diff, 1.0)
                    else:
                        raw_step *= {"HARDCORE": 0.85, "DESPAIR": 0.70}.get(cur_diff, 1.0)
                else:
                    w_val = 0.2
                    if dim == "romance":
                        _ROMANCE_DELTA_MAP = {
                            "up_small": 2.0,
                            "up_medium": 5.0,
                            "up_large": 10.0,
                            "down_small": -4.0,
                            "down_medium": -9.0,
                            "down_large": -16.0,
                        }
                        _g_str = str(_p.get("gender") or "").lower()
                        _tr_set = {str(t or "").strip().lower() for t in (_p.get("traits") or [])}
                        _is_female = ("女" in _g_str or "female" in _g_str or "女性" in _tr_set or "female" in _tr_set)
                        _weights = (_p.get("bond_profile") or {}).get("weights") or {}
                        cur_rom = float(b_entry.get("romance", 0))
                        # 恋慕维度仅对女性角色生效；若档案显式设 weights.romance == 0 则锁死
                        if (not _is_female) or ("romance" in _weights and float(_weights.get("romance", 0)) <= 0.0):
                            raw_step = 0.0
                        # 阶段防刷门控：进入高阶段后，低级日常交互不再涨恋慕分
                        elif delta_tag == "up_small" and cur_rom >= 20:
                            raw_step = 0.0
                        elif delta_tag in ("up_small", "up_medium") and cur_rom >= 65:
                            raw_step = 0.0
                        else:
                            raw_step = _ROMANCE_DELTA_MAP.get(delta_tag, 0.0)
                            w_val = float(_weights.get("romance", _weights.get("affection", 0.2)))
                            raw_step = raw_step * (0.75 + max(0.0, min(1.0, w_val)) * 1.25)
                            if raw_step > 0:
                                # 初见陌生期（信任+理解 < 30）恋慕升温放缓，避免一见钟情速通
                                base_bond = float(b_entry.get("trust", 0)) + float(b_entry.get("understanding", 0))
                                if base_bond < 30:
                                    raw_step *= 0.50
                                raw_step *= {"HARDCORE": 0.90, "DESPAIR": 0.75}.get(cur_diff, 1.0)
                            else:
                                raw_step *= {"HARDCORE": 1.25, "DESPAIR": 1.50}.get(cur_diff, 1.0)
                    else:
                        w_val = float(((_p.get("bond_profile") or {}).get("weights") or {}).get(dim, 0.2))
                        raw_step = raw_step * (0.75 + max(0.0, min(1.0, w_val)) * 1.25)
                        if raw_step > 0:
                            raw_step *= {"HARDCORE": 0.90, "DESPAIR": 0.75}.get(cur_diff, 1.0)
                        else:
                            raw_step *= {"HARDCORE": 1.25, "DESPAIR": 1.50}.get(cur_diff, 1.0)
                if raw_step != 0.0:
                    cur_val = float(b_entry.get(dim, 0))
                    new_val = max(0, min(100, int(round(cur_val + raw_step))))
                    # 恋人态门槛：信任 < 35 或理解 < 25 时，romance 最高暂卡在 64（停在暧昧拉扯）
                    if dim == "romance" and raw_step > 0 and (
                        float(b_entry.get("trust", 0)) < 35 or float(b_entry.get("understanding", 0)) < 25
                    ):
                        new_val = min(64, new_val)
                    b_entry[dim] = new_val
                    # 恋情阶段跃迁时同步更新后台 romance_somatic 基线体征（独立于战斗 body_status）
                    if dim == "romance":
                        rs_all = state.setdefault("romance_somatic", {})
                        if new_val <= 0:
                            rs_all.pop(eid, None)
                        else:
                            def _rom_tier(v: float) -> int:
                                if v < 20: return 1
                                if v < 40: return 2
                                if v < 65: return 3
                                if v < 85: return 4
                                return 5
                            if _rom_tier(new_val) != _rom_tier(cur_val) or eid not in rs_all:
                                _ROM_SOMATIC_PRESETS = {
                                    1: {
                                        "face": "视线偶尔多停留半拍，神情如常",
                                        "chest": "呼吸平稳，贴近时偶有半拍轻顿",
                                        "abdomen": "放松如常",
                                        "feet": "站姿自然，间距较初见略近",
                                        "hands": "动作从容",
                                    },
                                    2: {
                                        "face": "对视过久时耳尖微热，目光轻移",
                                        "chest": "胸口略微发紧，呼吸变轻",
                                        "abdomen": "小腹偶有发紧与微热感",
                                        "feet": "独处时脚尖下意识朝向对方或轻点地面",
                                        "hands": "指尖偶尔无意识轻碰衣角或器物边缘",
                                    },
                                    3: {
                                        "face": "双颊易泛浅红，目光柔和而藏着试探",
                                        "chest": "心跳明显加快，胸口起伏变浅",
                                        "abdomen": "小腹隐约泛热发紧，靠近时呼吸放慢",
                                        "feet": "步幅不自觉放缓，停步时距离拉近",
                                        "hands": "手背相擦时不再立刻抽离",
                                    },
                                    4: {
                                        "face": "面对面时眉眼彻底舒展，颊色温热",
                                        "chest": "贴近时胸口温热起伏，呼吸绵长轻颤",
                                        "abdomen": "小腹持续温热发软，防备完全卸下",
                                        "feet": "站姿完全放松，重心自然偏向对方一侧",
                                        "hands": "主动搭住袖口或掌心，指腹温热",
                                    },
                                    5: {
                                        "face": "目光几乎只落在对方身上，耳颈微热",
                                        "chest": "靠近便气息微乱，胸口紧贴时难抑悸动",
                                        "abdomen": "小腹发烫发紧，情绪浓烈到难以掩饰",
                                        "feet": "一步不离地贴近站立，步态轻而稳",
                                        "hands": "十指紧扣，力度清晰而不愿松开",
                                    },
                                }
                                rs_all[eid] = dict(_ROM_SOMATIC_PRESETS[_rom_tier(new_val)])
        elif etype == "vfx_cue":
            if ev["vfx_id"] == "command_seal":
                seal_chant_override = str(ev.get("chant") or "")
            else:
                vfx_to_emit.append(ev)

    state["present_entities"] = present
    state["glo_location"] = scene["location_id"]
    norm_scene_slot = normalize_time_slot(scene.get("time_slot"), hour=scene.get("hour"))
    if norm_scene_slot:
        state["glo_time"] = norm_scene_slot
    elif scene.get("hour") is not None:
        state["glo_time"] = hour_to_time_slot(int(scene["hour"]))
    # AI 直接输出 scene.day / scene.hour 时以 AI 输出为准（支持 Day <= 0），并自动推导推进了多少小时给暗箱
    if scene.get("day") is not None:
        state["glo_day"] = int(scene["day"])
    if scene.get("hour") is not None:
        state["glo_hour"] = int(scene["hour"]) % 24
    elif not used_hours_adv and total_adv == 0 and hour_to_time_slot(int(state.get("glo_hour", 22))) != state["glo_time"]:
        state["glo_hour"] = SLOT_DEFAULT_HOUR.get(state["glo_time"], 22)
    if "weather" in scene and scene["weather"] is not None:
        state["weather"] = str(scene["weather"]).strip()

    # 若开局为 AI 待定地点，第 1 幕落盘时把玩家与首幕在场角色在 world_shadow.json 的坐标同步锁定
    if int(state.get("glo_turn", 0)) == 0 and (not old_loc or (state.get("opening_context") or {}).get("start_location_mode") == "ai_decided"):
        opening_ctx = dict(state.get("opening_context") or {})
        opening_ctx["start_location_mode"] = "ai_resolved"
        state["opening_context"] = opening_ctx
        shadow_sync = load_world_shadow(sid)
        if isinstance(shadow_sync, dict):
            actors_map = shadow_sync.get("actors") or {}
            touched = False
            for aid, ameta in actors_map.items():
                if not isinstance(ameta, dict):
                    continue
                if ameta.get("is_player") or not ameta.get("location_id") or aid in present:
                    ameta["location_id"] = scene["location_id"]
                    touched = True
            if touched:
                save_world_shadow(shadow_sync, sid)

    old_abs_h = hour_to_absolute_index(old_day, old_hour)
    cur_day_now = int(state["glo_day"]) if state.get("glo_day") is not None else old_day
    cur_hour_now = int(state["glo_hour"]) if state.get("glo_hour") is not None else old_hour
    inferred_elapsed_hours = max(0, hour_to_absolute_index(cur_day_now, cur_hour_now) - old_abs_h)

    revealed_records: list[dict[str, Any]] = []
    if newly_revealed:
        revealed_records = mark_facts_revealed(state, newly_revealed, session_id=sid)

    if payload.get("set_world_flags") or payload.get("clear_world_flags"):
        update_world_flags(
            session_id=sid,
            add_flags=list(payload.get("set_world_flags") or []),
            clear_flags=list(payload.get("clear_world_flags") or []),
        )
        invoke_on_turn_event(
            "world_flag_change",
            {
                "set_flags": list(payload.get("set_world_flags") or []),
                "clear_flags": list(payload.get("clear_world_flags") or []),
            },
            state=state,
            session_id=sid,
        )

    # 关键时序修复：先结算本回合的局内退场/弃权/圣遗物被夺与交锋判死，再推进暗箱时钟与延迟召唤队列，
    # 避免本回合被击杀或离开的角色在推进时钟时仍错误完成召唤。
    for w_ev in pending_withdrawals:
        w_eid = str(w_ev.get("entity_id") or "").strip()
        w_reason = str(w_ev.get("reason") or "departed").strip().lower()
        w_note = str(w_ev.get("note") or "").strip()
        if not w_eid:
            continue
        if w_reason != "relic_stolen":
            apply_withdrawal(state, w_eid)
            if w_eid in present:
                present.remove(w_eid)
            shadow_w = load_world_shadow(sid)
            if shadow_w is not None:
                flags_w = set(shadow_w.get("world_flags") or [])
                flags_w.add(f"{w_eid}_{w_reason}")
                shadow_w["world_flags"] = sorted(flags_w)
                if w_eid in (shadow_w.get("actors") or {}):
                    shadow_w["actors"][w_eid]["activity_weight"] = 0.0
                save_world_shadow(shadow_w, sid)
        invoke_on_turn_event(
            "entity_withdraw",
            {"char_id": w_eid, "reason": w_reason, "note": w_note, "day": old_day, "hour": old_hour},
            state=state,
            session_id=sid,
        )
    state["present_entities"] = present

    clash_ids = list(payload.get("clash_ids") or [])
    known_clash_reports = list(get_known_clash_reports(clash_ids))
    consume_clashes(clash_ids)
    # 主角光环：黑盒判死的交锋在此提前同步状态、偏离度、世界标记与待召唤队列取消
    for rep in known_clash_reports:
        if not rep.get("death_verdict") or not rep.get("killed_entity"):
            continue
        dead_id = str(rep["killed_entity"])
        death = apply_death(state, dead_id)
        if dead_id in present:
            present.remove(dead_id)
        shadow_d = load_world_shadow(sid)
        if shadow_d is not None:
            _bump_divergence(shadow_d, state, death["divergence_delta"])
            flags = set(shadow_d.get("world_flags") or [])
            flags.add(f"{dead_id}_dead")
            shadow_d["world_flags"] = sorted(flags)
            if dead_id in (shadow_d.get("actors") or {}):
                shadow_d["actors"][dead_id]["activity_weight"] = 0.0
            save_world_shadow(shadow_d, sid)
        invoke_on_turn_event(
            "entity_death",
            {"char_id": dead_id, "tier": death["tier"]},
            state=state,
            session_id=sid,
        )
    state["present_entities"] = present

    # 消费上一幕已交付给导演的羁绊梦境提示（推进 dreamed_stage，防止重复做同一个梦）
    ack_delivered_dream_cues(state, session_id=sid)

    shadow_tick_summary = None
    if used_hours_adv and total_adv_hours > 0:
        shadow_tick_summary = tick_world_shadow(
            state=state,
            locations=locations,
            hours=total_adv_hours,
            start_day=old_day,
            start_slot=old_slot,
            start_hour=old_hour,
            session_id=sid,
        )
    elif total_adv > 0:
        shadow_tick_summary = tick_world_shadow(
            state=state,
            locations=locations,
            steps=total_adv,
            start_day=old_day,
            start_slot=old_slot,
            session_id=sid,
        )
    elif inferred_elapsed_hours > 0:
        shadow_tick_summary = tick_world_shadow(
            state=state,
            locations=locations,
            hours=inferred_elapsed_hours,
            start_day=old_day,
            start_slot=old_slot,
            start_hour=old_hour,
            session_id=sid,
        )

    # 2. 原子扣减待命令咒（若本轮 resolve_clash 已预扣，则此处补录 chant/summary 防双扣）
    consumed_seal = consume_command_seal_if_armed(state, summary=summary, chant=seal_chant_override, defer_log=False)

    # 3. 递增幕数
    turn_no = int(state.get("glo_turn", 0)) + 1
    state["glo_turn"] = turn_no

    # 3.5 超规格威胁客观暴露登记（迷雾严守：仅在正面压倒性交锋或公开宝具解放时登记目击者）
    sh_after = load_world_shadow(sid) or {}
    has_np_cue = any(
        ev.get("type") == "vfx_cue" and str(ev.get("vfx_id") or "") not in ("", "command_seal", "beam", "barrage", "domain", "slash")
        for ev in events
    )
    decisive_clash = any(
        str(rep.get("band") or "").upper() in ("DOMINANT", "CRUSHED") or bool(rep.get("np_released"))
        for rep in known_clash_reports
    )
    if (has_np_cue or decisive_clash) and isinstance(sh_after, dict) and sh_after:
        cur_loc_info = locations.get(state["glo_location"]) or {}
        is_public = str(cur_loc_info.get("concealment") or "medium") == "low"
        exp_res = record_player_threat_exposure(
            state,
            sh_after,
            witnesses=list(state.get("present_entities") or []),
            evidence=f"第{turn_no}幕在 {state['glo_location']} 展露异常战力/宝具威压：{summary[:45]}",
            location_id=str(state.get("glo_location") or ""),
            day=int(state.get("glo_day", 1)),
            time_slot=str(state.get("glo_time", "")),
            np_released=has_np_cue or any(bool(rep.get("np_released")) for rep in known_clash_reports),
            public_rumor=has_np_cue and is_public,
            session_id=sid,
        )
        loc_exp_res = record_player_location_exposure(
            state,
            sh_after,
            location_id=str(state.get("glo_location") or ""),
            witnesses=list(state.get("present_entities") or []),
            evidence=f"第{turn_no}幕在 {state['glo_location']} 展露异常战力/宝具威压：{summary[:45]}",
            day=int(state.get("glo_day", 1)),
            source="direct_witness",
            public_rumor=has_np_cue and is_public,
        )
        if exp_res.get("updated") or loc_exp_res.get("updated"):
            save_world_shadow(sh_after, sid)

    # 3.6 三层终局客观探测（更新 ending_state.can_conclude 与 end_signals）
    sc_meta_now = load_scenario_meta(str(state.get("worldline") or "")) or {}
    tl_pack = load_session_timeline(sid) or {}
    tl_events_now = list(tl_pack.get("events") or [])
    new_ending_state, ending_signal_hint = evaluate_campaign_end_signals(
        state=state,
        shadow=sh_after,
        scenario_meta=sc_meta_now,
        timeline_events=tl_events_now,
        session_id=sid,
    )
    state["ending_state"] = new_ending_state

    # 3.7 两段式机密世界书渐进解锁（AI 申报 + world_flags 客观兜底）
    newly_unlocked_wb: list[dict[str, Any]] = []
    try:
        wb_title_map = {str(e.get("id") or ""): str(e.get("title") or e.get("id") or "") for e in _resolve_worldbook_entries(state, session_id=sid)}
        for u_ev in pending_wb_unlocks:
            promoted = promote_worldbook_stage(
                state,
                u_ev["topic_id"],
                u_ev["stage"],
                reason=u_ev["reason"],
                title=wb_title_map.get(u_ev["topic_id"], u_ev["topic_id"]),
            )
            if promoted:
                newly_unlocked_wb.append(promoted)
        auto_wb = evaluate_auto_worldbook_unlocks(
            state,
            flags=set((sh_after or {}).get("world_flags") or []),
            session_id=sid,
        )
        if auto_wb:
            newly_unlocked_wb.extend(auto_wb)
    except Exception:
        pass

    save_state(state)

    relationship_transitions: list[dict[str, Any]] = []
    for eid, (before_bond_desc, before_rom_desc, prof_dict) in bond_before_snap.items():
        after_entry = (state.get("bonds") or {}).get(eid)
        after_bond_desc = describe_bond_stage(after_entry)
        after_rom_desc = describe_romance_stage(after_entry, prof_dict)
        if after_bond_desc["label"] != before_bond_desc["label"]:
            relationship_transitions.append({
                "char_id": eid,
                "track": "bond",
                "from": before_bond_desc["label"],
                "to": after_bond_desc["label"],
                "cue": after_bond_desc["cue"],
            })
        if after_bond_desc["high_betrayal"] != before_bond_desc["high_betrayal"]:
            relationship_transitions.append({
                "char_id": eid,
                "track": "betrayal",
                "active": after_bond_desc["high_betrayal"],
                "cue": after_bond_desc["betrayal_warning"] or "背叛警戒解除",
            })
        if before_rom_desc is not None and after_rom_desc is not None and after_rom_desc["label"] != before_rom_desc["label"]:
            relationship_transitions.append({
                "char_id": eid,
                "track": "romance",
                "from": before_rom_desc["label"],
                "to": after_rom_desc["label"],
                "cue": after_rom_desc["cue"],
            })

    # 4. 写 run_log（仅 scene）并静默归档进局内 SQLite 记忆库
    turn_deaths = [str(rep["killed_entity"]) for rep in known_clash_reports if rep.get("death_verdict") and rep.get("killed_entity")]
    append_run_log({
        "turn_no": turn_no,
        "day": state.get("glo_day", 1),
        "location_id": state["glo_location"],
        "time_slot": state["glo_time"],
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "summary": summary,
        "clash_ids": clash_ids,
        "events": [
            (
                {"type": "vfx_cue", "vfx_id": ev.get("vfx_id", "")}
                if ev.get("type") == "vfx_cue"
                else {
                    "type": "bond_shift",
                    "entity_id": str(ev.get("entity_id") or ""),
                    "dimension": str(ev.get("dimension") or ""),
                    "delta": str(ev.get("delta") or ""),
                }
            )
            for ev in events
            if ev.get("type") in ("vfx_cue", "bond_shift")
        ],
        "deaths": turn_deaths,
        "seal_used": consumed_seal is not None,
    })
    mem_res = record_turn_memory(
        state=state,
        turn_no=turn_no,
        segments=segments,
        summary=summary,
        memory_patch=payload.get("memory_patch"),
        locations=locations,
        session_id=sid,
    )
    if revealed_records:
        index_revealed_shadow_facts(
            revealed_records,
            revealed_turn=turn_no,
            glo_day=int(state.get("glo_day", 1)),
            time_slot=str(state.get("glo_time", "")),
            session_id=sid,
        )

    loc_name = (locations.get(state["glo_location"]) or {}).get("name") or state["glo_location"]

    # 直接按本轮 AI 输出的 JSON（scene）检索背景：scene.bg -> scene.bg_id -> location_id + time_slot/hour + bg_tags/tags/weather/world_flags
    scene_bg = scene.get("bg")
    if not scene_bg:
        explicit_bg_id = str(scene.get("bg_id") or "").strip() or None
        shadow_now = load_world_shadow(sid) or {}
        combined_bg_tags = list(scene.get("bg_tags") or []) + list(scene.get("tags") or [])
        bg_hit = match_bg(
            state["glo_location"],
            state["glo_time"],
            scenario_id=state.get("worldline"),
            tags=combined_bg_tags,
            hour=state.get("glo_hour"),
            bg_id=explicit_bg_id,
            world_flags=list(shadow_now.get("world_flags") or []),
            weather=str(state.get("weather") or "") or None,
        )
        scene_bg = bg_hit["url"] if bg_hit else None

    if scene_bg:
        try:
            shadow_bg = load_world_shadow(sid)
            if shadow_bg is not None:
                _record_visited_bg(
                    shadow_bg,
                    url=str(scene_bg),
                    location_id=str(state.get("glo_location") or ""),
                    location_name=str(loc_name or ""),
                    time_slot=str(state.get("glo_time") or ""),
                    day=int(state.get("glo_day", 1)),
                    bg_id=str(scene.get("bg_id") or "") or None,
                )
                save_world_shadow(shadow_bg, sid)
        except Exception:
            pass

    # 5. 推送 scene / state / vfx / audio（正文先行；带 segment_index 的特效随 scene 下发，由 VN 翻到对应句时卡点触发）
    segment_vfx_cues = [
        {k: v for k, v in ev.items() if k != "type"}
        for ev in vfx_to_emit
        if ev.get("segment_index") is not None
    ]
    immediate_vfx_cues = [
        {k: v for k, v in ev.items() if k != "type"}
        for ev in vfx_to_emit
        if ev.get("segment_index") is None
    ]

    raw_choices = payload.get("choices") or []
    choices_out: list[dict[str, str]] = []
    if isinstance(raw_choices, list):
        for idx, item in enumerate(raw_choices[:3]):
            if isinstance(item, str) and item.strip():
                choices_out.append({"id": f"c{idx + 1}", "text": item.strip(), "tone": ""})
            elif isinstance(item, dict) and str(item.get("text") or "").strip():
                choices_out.append({
                    "id": str(item.get("id") or f"c{idx + 1}").strip(),
                    "text": str(item.get("text") or "").strip(),
                    "tone": str(item.get("tone") or "").strip(),
                })

    scene_payload: dict[str, Any] = {
        "turn_no": turn_no,
        "day": state.get("glo_day", 1),
        "hour": int(state.get("glo_hour", 22)),
        "clock_label": format_hour(int(state.get("glo_hour", 22))),
        "location": loc_name,
        "location_id": state["glo_location"],
        "time_slot": state["glo_time"],
        "weather": str(state.get("weather") or ""),
        "bg": scene_bg,
        "segments": segments,
        "choices": choices_out,
    }
    if segment_vfx_cues:
        scene_payload["vfx_cues"] = segment_vfx_cues

    try:
        save_last_scene_meta(scene_payload, session_id=sid)
    except Exception:
        pass

    await broadcast_event("scene", scene_payload)
    await broadcast_event("state", _public_state_for_stage(state, sid))
    if newly_unlocked_wb:
        await broadcast_event("worldbook_update", {"unlocked": newly_unlocked_wb})

    if consumed_seal is not None:
        await broadcast_event("vfx", {
            "vfx_id": "command_seal",
            "style": consumed_seal["style"],
            "stroke_index": consumed_seal["stroke_index"],
            "chant": consumed_seal.get("chant", ""),
        })

    for ev in immediate_vfx_cues:
        await broadcast_event("vfx", ev)

    tags = scene.get("tags") or []
    if tags:
        bgm_res = match_bgm(tags)
        if bgm_res and bgm_res.get("switched"):
            await broadcast_event("audio", {
                "action": "crossfade_bgm",
                **bgm_res["track"],
                "pool": bgm_res.get("pool") or [],
                "matched_tags": bgm_res.get("matched_tags") or [],
            })
        elif bgm_res and bgm_res.get("reason") == "same_pool_kept" and bgm_res.get("pool"):
            await broadcast_event("audio", {
                "action": "update_bgm_pool",
                "pool": bgm_res.get("pool") or [],
                "matched_tags": bgm_res.get("matched_tags") or [],
            })

    # 若当前处于「等待导演 AI 落盘第 1 幕」读条态，在 scene/state/audio 均就绪后冲柱揭幕
    if _awaiting_opening_turn and turn_no >= 1:
        _awaiting_opening_turn = False
        _opening_progress_pct = 100
        await broadcast_event("genesis_complete", {
            "title": "序幕展开 · 契约成立",
            "log": f"[STAGE] 第 {turn_no} 幕已落盘（{loc_name}），正在揭开舞台帷幕……",
            "turn_no": turn_no,
            "location": loc_name,
        })

    # 6. 异步生 CG（受玩家环境设置 cg_enabled 开关控制；默认交由当前模型宿主原生生图：Nano Banana / GPT Image 等）
    cg_job: dict[str, Any] | None = None
    cg_req = payload.get("cg_request")
    if (
        load_gameplay_config().get("cg_enabled", True)
        and isinstance(cg_req, dict)
        and any(cg_req.get(k) for k in ("cg_id", "title", "composition", "camera", "mood", "action", "scene_beat", "prompt_extra"))
    ):
        cg_mode = resolve_cg_mode(
            requested_mode=cg_req.get("mode"),
            has_custom_generator=cg_generator_fn is not None,
        )
        state_copy = json.loads(json.dumps(state))
        if cg_mode == "external":
            try:
                cg_job = build_external_cg_job(
                    cg_request=cg_req,
                    turn_no=turn_no,
                    state=state_copy,
                    locations=locations,
                )
            except ValueError as exc:
                cg_job = {"mode": "external", "error": str(exc)}
        else:
            enqueue_cg_task(
                cg_request=cg_req,
                turn_no=turn_no,
                state=state_copy,
                broadcast_fn=broadcast_event,
                locations=locations,
                generator_fn=cg_generator_fn,
            )

    receipt = f"【第{turn_no}幕】{loc_name}·{format_hour(int(state.get('glo_hour', 22)))}（{state['glo_time']}）｜{summary}"
    resp: dict[str, Any] = {
        "ok": True,
        "turn_no": turn_no,
        "receipt": receipt,
        "warnings": check["warnings"],
    }
    if cg_job is not None:
        resp["cg_job"] = cg_job
    mem_tasks = mem_res.get("memory_tasks") or {}
    if (
        mem_tasks.get("pending_chronicle_backfill")
        or mem_tasks.get("pending_big_summary")
        or mem_tasks.get("suggest_rollover")
    ):
        resp["memory_tasks"] = mem_tasks
    pj_count = len((sh_after.get("pending_shadow_jobs") or []))
    if pj_count > 0:
        resp["pending_shadow_jobs_count"] = pj_count
        resp["shadow_jobs_hint"] = f"当前有 {pj_count} 条待推演的幕后 NPC 工单，下一幕落笔前请先调用 get_scene_brief() 并通过 commit_shadow_act 落盘。"
    if ending_signal_hint:
        resp["ending_signal_hint"] = ending_signal_hint
    if newly_unlocked_wb:
        resp["worldbook_unlocked"] = newly_unlocked_wb
    if relationship_transitions:
        resp["relationship_transitions"] = relationship_transitions
    return resp


async def run_request_seal_confirm(
    reason: str = "",
    intent: str | None = None,
    timeout_s: float = 60.0,
) -> dict[str, Any]:
    """
    令咒漏点开关 · 回合内阻塞确认协议（方案 1）
    - 若玩家在文本里明确使用令咒但 seal_armed == False，可调用此函数（供未来 MCP_tool.py 包装）
    - 向右栏推送 SSE seal_confirm_prompt，Python await 等待玩家点击确认/取消或超时
    - 确认后置 seal_armed = True，绝不在此处提前扣减（扣减仍在回合入口原子完成）
    """
    state = load_state()
    seals = int(state.get("command_seals", 0))
    if seals <= 0:
        return {"ok": False, "approved": False, "status": "no_seals", "seal_armed": False}

    clean_intent = intent if intent in _VALID_SEAL_INTENTS else None
    if state.get("seal_armed"):
        return {
            "ok": True,
            "approved": True,
            "already_armed": True,
            "status": "already_armed",
            "seal_armed": True,
            "seal_intent": state.get("seal_intent") or clean_intent,
            "command_seals": seals,
        }

    request_id = uuid.uuid4().hex[:12]
    safe_timeout = max(5.0, min(180.0, float(timeout_s)))
    loop = asyncio.get_running_loop()
    fut: asyncio.Future[dict[str, Any]] = loop.create_future()

    _pending_seal_confirms[request_id] = {
        "future": fut,
        "reason": str(reason or "检测到你可能想在本轮行使令咒，是否点亮待命开关？"),
        "intent": clean_intent,
        "created_at": time.time(),
    }

    await broadcast_event("seal_confirm_prompt", {
        "request_id": request_id,
        "reason": _pending_seal_confirms[request_id]["reason"],
        "intent": clean_intent,
        "timeout_s": safe_timeout,
        "command_seals": seals,
        "seal_style": state.get("seal_style") or "fujimaru",
    })

    try:
        decision = await asyncio.wait_for(fut, timeout=safe_timeout)
    except asyncio.TimeoutError:
        _pending_seal_confirms.pop(request_id, None)
        await broadcast_event("seal_confirm_resolved", {
            "request_id": request_id,
            "approved": False,
            "status": "timeout",
        })
        return {"ok": True, "approved": False, "status": "timeout", "seal_armed": False}
    finally:
        _pending_seal_confirms.pop(request_id, None)

    approved = bool(decision.get("approved"))
    chosen_intent = decision.get("intent") if decision.get("intent") in _VALID_SEAL_INTENTS else clean_intent
    latest = load_state()
    latest_seals = int(latest.get("command_seals", 0))

    if approved and latest_seals > 0:
        latest["seal_armed"] = True
        latest["seal_intent"] = chosen_intent
        save_state(latest)
        patch = {
            "command_seals": latest_seals,
            "seal_armed": True,
            "seal_intent": chosen_intent,
        }
        await broadcast_event("state", patch)
        await broadcast_event("seal_confirm_resolved", {
            "request_id": request_id,
            "approved": True,
            "status": "confirmed",
            "intent": chosen_intent,
        })
        return {"ok": True, "approved": True, "status": "confirmed", **patch}

    status = "no_seals" if approved else "cancelled"
    await broadcast_event("seal_confirm_resolved", {
        "request_id": request_id,
        "approved": False,
        "status": status,
    })
    return {
        "ok": True,
        "approved": False,
        "status": status,
        "seal_armed": bool(latest.get("seal_armed", False)),
        "command_seals": latest_seals,
    }


# ==================== HTTP / SSE 路由 ====================

class SealArmRequest(BaseModel):
    armed: bool
    intent: str | None = None


class SealUseRequest(BaseModel):
    intent: str | None = None
    chant: str = ""


class SealRestoreRequest(BaseModel):
    amount: int = 1
    reason: str = "fgo_refill"


class SealConfirmRequest(BaseModel):
    request_id: str
    approved: bool
    intent: str | None = None


class McpListFacetsRequest(BaseModel):
    char_ids: list[str]
    session_id: str | None = None
    prefer_session: bool = True
    include_non_default: bool = False


class McpGetLoreRequest(BaseModel):
    char_id: str
    session_id: str | None = None


class McpResolveClashRequest(BaseModel):
    attacker: str
    defender: str
    concept_tags: list[str] | None = None
    terrain_tags: list[str] | None = None
    tactic: str = "assault"
    violates_servant_code: bool = False
    exploited_intel: list[str] | None = None
    defender_exploited_intel: list[str] | None = None
    intel_rationale: str = ""


class McpSealConfirmRequest(BaseModel):
    reason: str = ""
    intent: str | None = None
    timeout_s: float = 60.0


class McpPublishCgRequest(BaseModel):
    cg_id: str
    turn_no: int = 0
    title: str = ""
    characters: list[str] | None = None
    source_path: str | None = None
    image_base64: str | None = None


class McpListWorldLoreRequest(BaseModel):
    session_id: str | None = None
    query: str | None = None


class McpSearchTmLoreRequest(BaseModel):
    query: str
    work: str | None = None
    kind: str | None = None
    limit: int = 3
    max_chars: int = 1200
    session_id: str | None = None


class McpGetWorldLoreRequest(BaseModel):
    topic_id: str
    session_id: str | None = None
    director_secret: bool = False
    reason: str = ""


class McpSceneBriefRequest(BaseModel):
    session_id: str | None = None
    max_surface_facts: int = 2


class McpInspectSceneRequest(BaseModel):
    location_id: str | None = None
    target_id: str | None = None
    session_id: str | None = None
    max_deep_facts: int = 3


class McpRecallMemoryRequest(BaseModel):
    query: str = ""
    code_index: str = ""
    char_id: str = ""
    location_id: str = ""
    include_raw: bool = False
    top_k: int = 5
    session_id: str | None = None


class McpResumeSessionRequest(BaseModel):
    recent_turns: int = 5
    session_id: str | None = None
    reset_rollover: bool = True


class GenesisRollTalentsRequest(BaseModel):
    count: int | None = None
    pick_count: int | None = None
    seed: int | None = None
    role: str = "master"
    draft_id: str | None = None
    is_reroll: bool = False


class GenesisRollMasterBodyRequest(BaseModel):
    draft_id: str | None = None
    seed: int | None = None
    is_reroll: bool = False


class GenesisRollServantPointsRequest(BaseModel):
    seed: int | None = None


class GenesisSummonRequest(BaseModel):
    scenario_id: str | None = None
    class_name: str | None = None
    catalyst: str = ""
    catalyst_char_id: str | None = None
    master_alignment: str = ""
    master_traits: list[str] | None = None
    exclude_char_ids: list[str] | None = None
    exclude_hero_roots: list[str] | None = None
    exclude_classes: list[str] | None = None
    allow_fgo: bool | None = None
    allow_extra_classes: bool = False
    allow_unsummonable: bool = False
    include_non_default: bool = False
    seed: int | None = None


class GenesisValidateBuildRequest(BaseModel):
    role: str = "master"
    draft_id: str | None = None
    roll_id: str | None = None
    selected_skill_ids: list[str] | None = None
    body_roll_id: str | None = None
    background_id: str | None = None
    circuit_count: str | None = None
    circuit_quality: str | None = None
    pool_id: str | None = None
    class_name: str | None = None
    stats: dict[str, str] | None = None
    noble_phantasms: list[dict[str, Any]] | None = None
    max_skills: int | None = None
    allow_extra_classes: bool = False


class SaveSlotRequest(BaseModel):
    label: str = ""
    session_id: str | None = None


class ProposeEndingRequest(BaseModel):
    ending_type: str = "NORMAL_END"
    ending_title: str = ""
    ending_badge: str = ""
    ending_subtitle: str = ""
    summary_preview: str = ""
    session_id: str | None = None


class ArchiveCampaignRequest(BaseModel):
    final_summary: str
    fgo_tags: list[str] | None = None
    ending_title: str = ""
    ending_type: str = "NORMAL_END"
    ending_badge: str = ""
    ending_subtitle: str = ""
    matched_achievements: list[dict[str, Any]] | None = None
    custom_epitaph: dict[str, Any] | None = None
    master_id: str | None = None
    master_name: str | None = None
    session_id: str | None = None
    extra_fgo_profile: dict[str, Any] | None = None


# ==================== 供独立 MCP_tool.py 进程转发的内部 HTTP 接口 ====================
# 说明：SSE event_queues、clash_id 账本与 _pending_seal_confirms 均驻留在本服务进程内存中，
# 因此独立 FastMCP 进程应通过 HTTP 调用以下 loopback 接口，而不是直接 import 函数另起状态。

@app.post("/api/mcp/list_facets")
async def mcp_list_facets(req: McpListFacetsRequest):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "").strip() or None
    return list_facets(
        req.char_ids,
        scenario_id=scenario_id,
        session_id=sid,
        prefer_session=req.prefer_session,
        include_non_default=req.include_non_default,
    )


@app.post("/api/mcp/finalize_genesis")
async def mcp_finalize_genesis(payload: dict[str, Any]):
    return await run_finalize_genesis(payload)


@app.post("/api/mcp/get_lore")
async def mcp_get_lore(req: McpGetLoreRequest):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    if _awaiting_opening_turn and int(state.get("glo_turn", 0)) == 0:
        await _bump_opening_progress(76, "正在查阅首幕登场角色档案……", f"[MCP] get_lore({req.char_id})")
    return get_lore(req.char_id, state, session_id=sid)


@app.post("/api/mcp/resolve_clash")
async def mcp_resolve_clash(req: McpResolveClashRequest):
    state = load_state()
    return resolve_clash(
        state=state,
        attacker=req.attacker,
        defender=req.defender,
        concept_tags=req.concept_tags,
        terrain_tags=req.terrain_tags,
        tactic=req.tactic,
        violates_servant_code=req.violates_servant_code,
        exploited_intel=req.exploited_intel,
        defender_exploited_intel=req.defender_exploited_intel,
        intel_rationale=req.intel_rationale,
    )


@app.post("/api/mcp/commit_turn")
async def mcp_commit_turn(payload: dict[str, Any]):
    state = load_state()
    if _awaiting_opening_turn and int(state.get("glo_turn", 0)) == 0:
        await _bump_opening_progress(88, "导演正在校验并落盘第 1 幕……", "[MCP] commit_turn() 校验与写入舞台")
    return await run_commit_turn(payload)


@app.post("/api/mcp/request_seal_confirm")
async def mcp_request_seal_confirm(req: McpSealConfirmRequest):
    return await run_request_seal_confirm(
        reason=req.reason,
        intent=req.intent,
        timeout_s=req.timeout_s,
    )


class McpRequestCgRequest(BaseModel):
    title: str = ""
    composition: str = ""
    camera: str = ""
    mood: str = ""
    action: str = ""
    characters: list[str] | None = None
    location_id: str | None = None
    time_slot: str | None = None
    aspect_ratio: str = "16:9"
    cg_id: str | None = None
    prompt_extra: str = ""
    session_id: str | None = None


@app.post("/api/mcp/request_cg")
async def mcp_request_cg(req: McpRequestCgRequest):
    """按需独立生成 CG 任务包（不推进回合），交由宿主原生生图能力（Nano Banana / GPT Image 等）异步出图。"""
    if not load_gameplay_config().get("cg_enabled", True):
        return {
            "ok": False,
            "error": "CG_DISABLED_BY_USER",
            "message": "玩家已在环境设置中关闭实时名场面 CG（当前为纯文字/无生图模型模式）。",
        }
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    locations = load_locations(scenario_id)
    cg_req: dict[str, Any] = {
        "title": req.title,
        "composition": req.composition,
        "camera": req.camera,
        "mood": req.mood,
        "action": req.action,
        "characters": req.characters or [],
        "location_id": req.location_id or state.get("glo_location") or "",
        "time_slot": req.time_slot or state.get("glo_time") or "",
        "aspect_ratio": req.aspect_ratio or "16:9",
        "prompt_extra": req.prompt_extra,
    }
    if req.cg_id:
        cg_req["cg_id"] = req.cg_id
    try:
        job = build_external_cg_job(
            cg_request=cg_req,
            turn_no=int(state.get("glo_turn", 0)),
            state={**state, "session_id": sid},
            locations=locations,
        )
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
    return {"ok": True, "cg_job": job}


@app.post("/api/mcp/publish_cg")
async def mcp_publish_cg(req: McpPublishCgRequest):
    try:
        state = load_state()
        return await publish_cg_asset(
            cg_id=req.cg_id,
            turn_no=req.turn_no,
            title=req.title,
            characters=req.characters,
            broadcast_fn=broadcast_event,
            source_path=req.source_path,
            image_base64=req.image_base64,
            worldline=str(state.get("worldline") or ""),
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/mcp/list_world_lore")
async def mcp_list_world_lore(req: McpListWorldLoreRequest = McpListWorldLoreRequest()):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    return list_world_lore(state, session_id=sid, query=req.query)


@app.post("/api/mcp/search_tm_lore")
async def mcp_search_tm_lore(req: McpSearchTmLoreRequest):
    state = load_state()
    return search_tm_lore(
        query=req.query,
        scenario_id=str(state.get("worldline") or ""),
        work=req.work,
        kind=req.kind,
        limit=req.limit,
        max_chars=req.max_chars,
    )


@app.get("/api/web_bridge/status")
async def web_bridge_status():
    state = load_state()
    return {
        "ok": True,
        "phase": state.get("phase"),
        "worldline": state.get("worldline"),
        "turn_no": int(state.get("glo_turn", 0)),
    }


@app.post("/api/web_bridge/reset_context")
async def web_bridge_reset_context():
    return reset_web_bridge_context()


@app.post("/api/web_bridge/prepare_turn")
async def web_bridge_prepare_turn(req: dict[str, Any]):
    body = req or {}
    return build_web_bridge_prompt(
        player_text=str(body.get("player_text") or ""),
        event_name=str(body.get("event") or "player_action"),
        force_full=bool(body.get("force_full", False)),
        use_external_skill=bool(body.get("use_external_skill", True)),
        skill_name=str(body.get("skill_name") or "chaldea-director"),
    )


@app.post("/api/web_bridge/submit_reply")
async def web_bridge_submit_reply(req: dict[str, Any]):
    body = req or {}
    raw_reply = str(body.get("raw_reply") or "")
    player_text = str(body.get("player_text") or "")
    event_name = str(body.get("event") or "player_action")
    use_external_skill = bool(body.get("use_external_skill", True))
    skill_name = str(body.get("skill_name") or "chaldea-director")

    save_last_bridge_reply(raw_reply)
    parsed = extract_json_payload(raw_reply)
    if not isinstance(parsed, dict):
        return {
            "ok": False,
            "status": "rejected",
            "error": "JSON_PARSE_ERROR: 未检测到合法 JSON 代码块，原稿已备份至 data/saves/_web_bridge_last_reply.txt",
        }

    mode = str(parsed.get("mode") or "").strip().lower()
    if mode == "need_tools" and isinstance(parsed.get("calls"), list) and parsed["calls"]:
        tool_results = execute_bridge_tools(parsed["calls"])
        followup = build_web_bridge_prompt(
            player_text=player_text,
            event_name=event_name,
            tool_results=tool_results,
            force_full=False,
            use_external_skill=use_external_skill,
            skill_name=skill_name,
        )
        return {
            "ok": True,
            "status": "need_followup",
            "tool_results": tool_results,
            "followup_prompt": followup["prompt"],
        }

    if mode == "archive_campaign":
        a_args = parsed.get("args") if isinstance(parsed.get("args"), dict) else parsed
        state = load_state()
        sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
        arc_res = await _finalize_archive_to_interlude(
            state=state,
            sid=sid,
            final_summary=str(a_args.get("final_summary") or "本局旅程已圆满收束。"),
            ending_title=str(a_args.get("ending_title") or f"{state.get('worldline')} · 终局归档"),
            ending_type=str(a_args.get("ending_type") or "NORMAL_END"),
            ending_badge=str(a_args.get("ending_badge") or ""),
            ending_subtitle=str(a_args.get("ending_subtitle") or ""),
            fgo_tags=a_args.get("fgo_tags") if isinstance(a_args.get("fgo_tags"), list) else [],
            matched_achievements=a_args.get("matched_achievements") if isinstance(a_args.get("matched_achievements"), list) else [],
            custom_epitaph=a_args.get("custom_epitaph") if isinstance(a_args.get("custom_epitaph"), dict) else None,
            skip_achievement_audit=False,
        )
        return {
            "ok": bool(arc_res.get("ok")),
            "status": "committed",
            "archived": True,
            "archive_id": arc_res.get("archive_id"),
            "receipt": "已归档结团并切入幕间",
        }

    if isinstance(parsed.get("shadow_acts"), list) and parsed["shadow_acts"]:
        apply_bridge_shadow_acts(parsed["shadow_acts"])

    if parsed.get("memory_digest"):
        apply_bridge_memory_digest(parsed["memory_digest"])

    commit_payload = parsed.get("commit_turn") if isinstance(parsed.get("commit_turn"), dict) else parsed
    audio_tags_enum = set((load_audio_registry() or {}).get("tags_enum") or [])
    commit_payload = sanitize_web_bridge_commit(commit_payload, audio_tags_enum)
    res = await run_commit_turn(commit_payload)
    if res.get("ok"):
        pe = parsed.get("propose_ending")
        if isinstance(pe, dict) and pe.get("ending_title"):
            try:
                await mcp_propose_ending(ProposeEndingRequest(
                    ending_type=str(pe.get("ending_type") or "NORMAL_END"),
                    ending_title=str(pe.get("ending_title") or ""),
                    summary_preview=str(pe.get("summary_preview") or ""),
                    ending_badge=str(pe.get("ending_badge") or ""),
                    ending_subtitle=str(pe.get("ending_subtitle") or ""),
                ))
            except Exception:
                pass
        return {
            "ok": True,
            "status": "committed",
            "turn_no": res.get("turn_no"),
            "receipt": res.get("receipt", ""),
            "warnings": res.get("warnings", []),
        }
    return {
        "ok": False,
        "status": "rejected",
        "errors": res.get("errors") or [],
        "error": "；".join(str(e.get("message") or e) for e in (res.get("errors") or [])[:3]),
    }


@app.post("/api/mcp/get_world_lore")
async def mcp_get_world_lore(req: McpGetWorldLoreRequest):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    if _awaiting_opening_turn and int(state.get("glo_turn", 0)) == 0:
        await _bump_opening_progress(68, "正在核对世界观设定词条……", f"[MCP] get_world_lore({req.topic_id})")
    return get_world_lore(
        req.topic_id,
        state,
        session_id=sid,
        director_secret=bool(req.director_secret),
        reason=str(req.reason or ""),
    )


@app.post("/api/mcp/get_scene_brief")
async def mcp_get_scene_brief(req: McpSceneBriefRequest = McpSceneBriefRequest()):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    if _awaiting_opening_turn and int(state.get("glo_turn", 0)) == 0:
        await _bump_opening_progress(58, "正在校准首幕坐标、在场角色与世界暗流……", "[MCP] get_scene_brief() 同步初始局势")
    return build_scene_brief(state, session_id=sid, max_surface_facts=req.max_surface_facts)


@app.post("/api/mcp/commit_shadow_act")
async def mcp_commit_shadow_act(payload: dict[str, Any]):
    state = load_state()
    scenario_id = state.get("worldline") or "fsn_fuyuki"
    sid = str(payload.get("session_id") or state.get("session_id") or DEFAULT_SESSION_ID)
    locations = load_locations(scenario_id)
    res = commit_shadow_act(state=state, act_payload=payload, locations=locations, session_id=sid)
    if res.get("ok"):
        await broadcast_event("state", {
            "divergence_band": state.get("divergence_band", "CONVERGENCE"),
            "difficulty": state.get("difficulty", "STANDARD"),
            "glo_day": state.get("glo_day", 1),
        })
    return res


@app.post("/api/mcp/inspect_scene")
async def mcp_inspect_scene(req: McpInspectSceneRequest = McpInspectSceneRequest()):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    loc_id = str(req.location_id or state.get("glo_location") or "").strip()
    res = inspect_scene_facts(
        state=state,
        session_id=sid,
        location_id=req.location_id,
        target_id=req.target_id,
        max_deep_facts=req.max_deep_facts,
    )
    auto_wb = evaluate_auto_worldbook_unlocks(state, inspected_location=loc_id, session_id=sid)
    if auto_wb:
        save_state(state)
        await broadcast_event("worldbook_update", {"unlocked": auto_wb})
        res["worldbook_unlocked"] = auto_wb
    return res


@app.post("/api/mcp/commit_memory_digest")
async def mcp_commit_memory_digest(payload: dict[str, Any]):
    state = load_state()
    sid = str(payload.get("session_id") or state.get("session_id") or DEFAULT_SESSION_ID)
    return commit_memory_digest(payload=payload, state=state, session_id=sid)


@app.post("/api/mcp/recall_memory")
async def mcp_recall_memory(req: McpRecallMemoryRequest = McpRecallMemoryRequest()):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    return recall_memory(
        query=req.query,
        code_index=req.code_index,
        char_id=req.char_id,
        location_id=req.location_id,
        include_raw=req.include_raw,
        top_k=req.top_k,
        session_id=sid,
    )


@app.post("/api/mcp/resume_session")
async def mcp_resume_session(req: McpResumeSessionRequest = McpResumeSessionRequest()):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    locations = load_locations(scenario_id)
    if _awaiting_opening_turn and int(state.get("glo_turn", 0)) == 0:
        await _bump_opening_progress(42, "导演已接管舞台 · 正在研读玩家灵基与世界书……", "[MCP] resume_session() 已读取档案与开场锚点")
    return build_resume_packet(
        state=state,
        locations=locations,
        recent_turns=req.recent_turns,
        session_id=sid,
        reset_rollover=req.reset_rollover,
    )


@app.post("/api/mcp/roll_talents")
async def mcp_roll_talents(req: GenesisRollTalentsRequest = GenesisRollTalentsRequest()):
    return roll_initial_talents(
        count=req.count,
        pick_count=req.pick_count,
        seed=req.seed,
        role=req.role,
        draft_id=req.draft_id,
        is_reroll=req.is_reroll,
    )


@app.post("/api/mcp/summon_servant")
async def mcp_summon_servant(req: GenesisSummonRequest = GenesisSummonRequest()):
    state = load_state()
    scenario_id = req.scenario_id or str(state.get("worldline") or "fsn_fuyuki")
    return summon_servant(
        scenario_id=scenario_id,
        class_name=req.class_name,
        catalyst=req.catalyst,
        catalyst_char_id=req.catalyst_char_id,
        master_alignment=req.master_alignment,
        master_traits=req.master_traits,
        exclude_char_ids=req.exclude_char_ids,
        exclude_hero_roots=req.exclude_hero_roots,
        exclude_classes=req.exclude_classes,
        allow_fgo=req.allow_fgo,
        allow_extra_classes=req.allow_extra_classes,
        allow_unsummonable=req.allow_unsummonable,
        include_non_default=req.include_non_default,
        seed=req.seed,
    )


@app.post("/api/mcp/midgame_summon_or_contract")
async def mcp_midgame_summon_or_contract(payload: dict[str, Any]):
    state = load_state()
    sid = str(payload.get("session_id") or state.get("session_id") or DEFAULT_SESSION_ID)
    res = execute_midgame_summon_or_contract(payload, state=state, session_id=sid)
    if res.get("ok") and res.get("action") in ("contract_existing", "summon_new"):
        save_state(state)
        sv_info = res.get("servant") or res.get("materialized") or {}
        sv_cid = str(sv_info.get("char_id") or "").strip()
        if sv_cid and res.get("master_id") == state.get("master_id"):
            try:
                commit_memory_digest(
                    payload={
                        "dossier_updates": [
                            {
                                "char_id": sv_cid,
                                "intel_level": "LV2",
                                "known_class": str(sv_info.get("class_name") or ""),
                                "known_contract": f"局内与 {res.get('master_id')} 正式缔结契约",
                            }
                        ]
                    },
                    state=state,
                    session_id=sid,
                )
            except Exception:
                pass
        await broadcast_event("state", _public_state_for_stage(state, sid))
    return res


async def _finalize_archive_to_interlude(
    *,
    state: dict[str, Any],
    sid: str,
    final_summary: str,
    ending_title: str,
    ending_type: str,
    ending_badge: str = "",
    ending_subtitle: str = "",
    fgo_tags: list[str] | None = None,
    matched_achievements: list[dict[str, Any]] | None = None,
    custom_epitaph: dict[str, Any] | None = None,
    master_id: str | None = None,
    master_name: str | None = None,
    extra_fgo_profile: dict[str, Any] | None = None,
    skip_achievement_audit: bool = False,
) -> dict[str, Any]:
    from datetime import datetime, timezone

    norm_type = normalize_ending_type(ending_type)
    wl = str(state.get("worldline") or "fsn_fuyuki")
    archive_id = f"leg_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    title_final = str(ending_title or f"{wl} · 终局归档").strip()

    if skip_achievement_audit:
        ach_res = {
            "newly_unlocked": [],
            "ignored_ids": [],
            "custom_epitaph": None,
        }
    else:
        ach_res = commit_unlocked_achievements(
            matched_achievements,
            custom_epitaph,
            archive_id=archive_id,
            worldline=wl,
            ending_title=title_final,
        )

    audit_stats = build_interlude_audit_pack(sid, state).get("campaign_stats") or {}
    arc_out = archive_completed_campaign(
        final_summary=final_summary,
        fgo_tags=fgo_tags,
        ending_title=title_final,
        ending_type=norm_type,
        ending_badge=ending_badge,
        ending_subtitle=ending_subtitle,
        unlocked_achievements=ach_res["newly_unlocked"],
        custom_epitaph=ach_res["custom_epitaph"],
        campaign_stats=audit_stats,
        master_id=master_id,
        master_name=master_name,
        session_id=sid,
        state=state,
        extra_fgo_profile=extra_fgo_profile,
        archive_id_override=archive_id,
    )
    archive_record = arc_out["archive"]

    es = dict(state.get("ending_state") or {})
    es["can_conclude"] = True
    es["last_archive_id"] = archive_id
    if isinstance(es.get("proposal"), dict):
        es["proposal"] = {**es["proposal"], "dismissed_by_player": True}
    state["ending_state"] = es
    state["phase"] = "INTERLUDE"
    save_state(state)

    codex = build_interlude_codex_view()
    interlude_payload = {
        "ok": True,
        "archive_id": archive_id,
        "archive": archive_record,
        "newly_unlocked": ach_res["newly_unlocked"],
        "custom_epitaph": ach_res["custom_epitaph"],
        "codex": codex,
    }
    public_st = _public_state_for_stage(state, sid)
    await broadcast_event("state", public_st)
    await broadcast_event("campaign_ended", interlude_payload)
    return {
        "ok": True,
        "archive_id": archive_id,
        "phase": "INTERLUDE",
        "ending_type": norm_type,
        "newly_unlocked_count": len(ach_res["newly_unlocked"]),
        "ignored_achievement_ids": ach_res["ignored_ids"],
        "archive": archive_record,
        "interlude_payload": interlude_payload,
    }


@app.post("/api/mcp/propose_ending")
async def mcp_propose_ending(req: ProposeEndingRequest):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    if str(state.get("phase") or "") != "ACTIVE":
        return {"ok": False, "error": "INVALID_PHASE", "message": "仅在 ACTIVE 阶段允许发起结团提案。"}
    norm_type = normalize_ending_type(req.ending_type)
    proposal = {
        "ending_type": norm_type,
        "ending_title": str(req.ending_title or f"{state.get('worldline')} · 终局").strip()[:48],
        "ending_badge": str(req.ending_badge or "").strip()[:32],
        "ending_subtitle": str(req.ending_subtitle or "").strip()[:48],
        "summary_preview": str(req.summary_preview or "").strip()[:160],
        "proposed_at_turn": int(state.get("glo_turn", 0)),
        "dismissed_by_player": False,
    }
    es = dict(state.get("ending_state") or {})
    reasons = list(es.get("unlock_reasons") or [])
    if "AI_PROPOSED" not in reasons:
        reasons.append("AI_PROPOSED")
    es["can_conclude"] = True
    es["unlock_reasons"] = reasons
    es["proposal"] = proposal
    state["ending_state"] = es
    save_state(state)
    await broadcast_event("ending_proposal", proposal)
    await broadcast_event("state", _public_state_for_stage(state, sid))
    return {"ok": True, "proposal": proposal}


@app.post("/api/mcp/get_interlude_audit_pack")
async def mcp_get_interlude_audit_pack(payload: dict[str, Any] | None = None):
    state = load_state()
    sid = str((payload or {}).get("session_id") or state.get("session_id") or DEFAULT_SESSION_ID)
    return build_interlude_audit_pack(session_id=sid, state=state)


@app.post("/api/mcp/archive_campaign")
async def mcp_archive_campaign(req: ArchiveCampaignRequest):
    state = load_state()
    sid = req.session_id or state.get("session_id") or DEFAULT_SESSION_ID
    return await _finalize_archive_to_interlude(
        state=state,
        sid=sid,
        final_summary=req.final_summary,
        ending_title=req.ending_title,
        ending_type=req.ending_type,
        ending_badge=req.ending_badge,
        ending_subtitle=req.ending_subtitle,
        fgo_tags=req.fgo_tags,
        matched_achievements=req.matched_achievements,
        custom_epitaph=req.custom_epitaph,
        master_id=req.master_id,
        master_name=req.master_name,
        extra_fgo_profile=req.extra_fgo_profile,
        skip_achievement_audit=False,
    )


@app.post("/api/interlude/dismiss_proposal")
async def interlude_dismiss_proposal_api():
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    es = dict(state.get("ending_state") or {})
    if isinstance(es.get("proposal"), dict):
        es["proposal"] = {**es["proposal"], "dismissed_by_player": True}
    es["can_conclude"] = True
    state["ending_state"] = es
    save_state(state)
    await broadcast_event("state", _public_state_for_stage(state, sid))
    return {"ok": True}


@app.post("/api/interlude/conclude_offline")
async def interlude_conclude_offline_api():
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    signals = list(es.get("end_signals") or [])
    inferred_type = "RETIRED_END"
    sig_codes = {str(sig.get("code") or "") for sig in signals}
    if "PLAYER_DEAD" in sig_codes:
        inferred_type = "BAD_END"
    elif "PRUNED_END" in sig_codes:
        inferred_type = "PRUNED_END"
    elif "PLAYER_LAST_SERVANT" in sig_codes:
        inferred_type = "GOOD_END"
    diegetic = build_diegetic_archive_view(sid) or {}
    arcs = list((diegetic.get("records") or {}).get("arcs") or [])
    rec = list((diegetic.get("records") or {}).get("recent_entries") or [])
    if arcs:
        summary_text = " ".join(str(a.get("summary") or "") for a in arcs[-2:]).strip()[:360]
    elif rec:
        summary_text = " ".join(str(r.get("summary") or "") for r in rec[:3]).strip()[:360]
    else:
        summary_text = f"于第 {int(state.get('glo_day', 1))} 日主动结束本次世界线观测（离线基础归档）。"
    proposal = es.get("proposal") if isinstance(es.get("proposal"), dict) else {}
    title = str(proposal.get("ending_title") or f"{state.get('worldline')} · 终局归档")
    res = await _finalize_archive_to_interlude(
        state=state,
        sid=sid,
        final_summary=summary_text,
        ending_title=title,
        ending_type=proposal.get("ending_type") or inferred_type,
        skip_achievement_audit=True,
    )
    return res["interlude_payload"]


@app.get("/api/interlude/current")
async def interlude_current_api():
    """强门禁：仅当 phase == INTERLUDE 时才返回幕间结算与成就图鉴，正篇阶段绝不泄露成就数据。"""
    state = load_state()
    if str(state.get("phase") or "") != "INTERLUDE":
        raise HTTPException(
            status_code=403,
            detail={"ok": False, "error": "INTERLUDE_NOT_ACTIVE"},
        )
    es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    aid = str(es.get("last_archive_id") or "").strip()
    archive = load_legacy_archive(aid) if aid else None
    if archive is None:
        all_arcs = list_legacy_archives()
        archive = all_arcs[0] if all_arcs else None
    return {
        "ok": True,
        "archive": archive,
        "newly_unlocked": list((archive or {}).get("unlocked_achievements") or []),
        "custom_epitaph": (archive or {}).get("custom_epitaph"),
        "codex": build_interlude_codex_view(),
    }


# ==================== 跑团自由度与生图配置 REST 路由 ====================

class GameplayConfigPatch(BaseModel):
    canon_event_scale: int | None = None
    shadow_activity_scale: int | None = None
    cg_enabled: bool | None = None
    director_model: str | None = None


@app.get("/api/config/gameplay")
async def get_gameplay_config_api():
    return {
        "ok": True,
        "config": load_gameplay_config(),
        "defaults": dict(DEFAULT_GAMEPLAY_CONFIG),
    }


@app.post("/api/config/gameplay")
async def save_gameplay_config_api(req: GameplayConfigPatch):
    updated = save_gameplay_config(req.model_dump(exclude_none=True))
    director_manager.apply_model_change(str(updated.get("director_model") or ""))
    return {
        "ok": True,
        "config": updated,
        "defaults": dict(DEFAULT_GAMEPLAY_CONFIG),
    }


@app.post("/api/config/gameplay/reset")
async def reset_gameplay_config_api():
    fresh = reset_gameplay_config()
    director_manager.apply_model_change(str(fresh.get("director_model") or ""))
    return {
        "ok": True,
        "config": fresh,
        "defaults": dict(DEFAULT_GAMEPLAY_CONFIG),
    }


# ==================== V0.2 创世初始化 / 随机召唤 / 多槽存档 / 跨局继承 REST 路由 ====================

@app.get("/api/genesis/options")
async def get_genesis_options_api():
    return get_genesis_options_bundle()


@app.get("/api/genesis/summon_rules")
async def get_genesis_summon_rules_api(
    scenario_id: str = "fsn_fuyuki",
    worldline_mode: str = "LOOSE",
    time_anchor_id: str = "",
    glo_day: int = 1,
    glo_hour: int = 22,
    allow_extra_classes: bool | None = None,
    allow_fgo_pool: bool | None = None,
    allow_duplicate_class: bool | None = None,
):
    state = load_state()
    sandbox_switches: dict[str, bool] = {}
    if allow_extra_classes is not None:
        sandbox_switches["allow_extra_classes"] = allow_extra_classes
    if allow_fgo_pool is not None:
        sandbox_switches["allow_fgo_pool"] = allow_fgo_pool
    if allow_duplicate_class is not None:
        sandbox_switches["allow_duplicate_class"] = allow_duplicate_class
    rules = invoke_get_summon_rules(
        scenario_id,
        worldline_mode=worldline_mode,
        time_anchor_id=time_anchor_id,
        glo_day=glo_day,
        glo_hour=glo_hour,
        sandbox_switches=sandbox_switches or None,
        state=state,
    )
    return {"ok": True, **rules}


@app.post("/api/genesis/roll_talents")
async def genesis_roll_talents_api(req: GenesisRollTalentsRequest = GenesisRollTalentsRequest()):
    return roll_initial_talents(
        count=req.count,
        pick_count=req.pick_count,
        seed=req.seed,
        role=req.role,
        draft_id=req.draft_id,
        is_reroll=req.is_reroll,
    )


@app.post("/api/genesis/roll_master_body")
async def genesis_roll_master_body_api(req: GenesisRollMasterBodyRequest = GenesisRollMasterBodyRequest()):
    return roll_master_body_tier(
        draft_id=req.draft_id,
        seed=req.seed,
        is_reroll=req.is_reroll,
    )


@app.post("/api/genesis/roll_servant_points")
async def genesis_roll_servant_points_api(req: GenesisRollServantPointsRequest = GenesisRollServantPointsRequest()):
    return roll_servant_point_pool(seed=req.seed)


@app.post("/api/genesis/validate_build")
async def genesis_validate_build_api(req: GenesisValidateBuildRequest):
    role = str(req.role or "master").strip().lower()
    if role == "servant":
        return validate_servant_build(
            payload=req.model_dump(),
            allow_extra_classes=req.allow_extra_classes,
        )
    return validate_master_build(req.model_dump())


@app.post("/api/genesis/preview_servant_match")
async def genesis_preview_servant_match_api(payload: dict[str, Any]):
    state = load_state()
    scenario_id = str(payload.get("scenario_id") or payload.get("worldline") or state.get("worldline") or "fsn_fuyuki")
    raw_traits = payload.get("traits")
    if isinstance(raw_traits, str):
        traits = [t.strip() for t in re.split(r"[,，、]+", raw_traits) if t.strip()]
    elif isinstance(raw_traits, list):
        traits = [str(t).strip() for t in raw_traits if str(t).strip()]
    else:
        traits = []
    return preview_servant_master_matches(
        scenario_id,
        summon_route=str(payload.get("summon_route") or "no_relic_random"),
        class_name=str(payload.get("class_name") or ""),
        alignment=str(payload.get("alignment") or ""),
        attribute=str(payload.get("attribute") or ""),
        traits=traits,
        player_servant_id=str(payload.get("player_servant_id") or ""),
        worldline_mode=str(payload.get("worldline_mode") or "LOOSE"),
        time_anchor_id=str(payload.get("time_anchor_id") or ""),
        glo_day=int(payload["glo_day"]) if payload.get("glo_day") is not None else 1,
    )


@app.post("/api/genesis/summon")
async def genesis_summon_api(req: GenesisSummonRequest = GenesisSummonRequest()):
    state = load_state()
    scenario_id = req.scenario_id or str(state.get("worldline") or "fsn_fuyuki")
    return summon_servant(
        scenario_id=scenario_id,
        class_name=req.class_name,
        catalyst=req.catalyst,
        catalyst_char_id=req.catalyst_char_id,
        master_alignment=req.master_alignment,
        master_traits=req.master_traits,
        exclude_char_ids=req.exclude_char_ids,
        exclude_hero_roots=req.exclude_hero_roots,
        exclude_classes=req.exclude_classes,
        allow_fgo=req.allow_fgo,
        allow_extra_classes=req.allow_extra_classes,
        allow_unsummonable=req.allow_unsummonable,
        include_non_default=req.include_non_default,
        seed=req.seed,
    )


class DirectorAutoPromptRequest(BaseModel):
    event: str = "player_action"
    text: str
    reset_session: bool = False


@app.get("/api/director/status")
async def director_status_api():
    return {"ok": True, **director_manager.status()}


@app.get("/api/director/models")
async def director_models_api(refresh: int = 0):
    models = await asyncio.to_thread(list_available_models, bool(refresh))
    st = director_manager.status()
    return {
        "ok": True,
        "available": bool(st.get("available")),
        "models": models,
        "configured_model": st.get("configured_model", ""),
        "active_model": st.get("active_model", ""),
        "active_model_label": st.get("active_model_label", "agy 默认"),
    }


@app.post("/api/director/auto_prompt")
async def director_auto_prompt_api(req: DirectorAutoPromptRequest):
    """当宿主未绑定对话或全局栏无法投递 ui/message 时，由后端自动拉起/复用后台 agy 会话执行本回合。"""
    async def _err_broadcast(err_payload: dict[str, Any]) -> None:
        await broadcast_event("director_error", err_payload)

    return await director_manager.dispatch(
        event_name=req.event,
        raw_text=req.text,
        reset_first=bool(req.reset_session or req.event == "genesis_complete"),
        on_progress=_bump_opening_progress,
        on_error_broadcast=_err_broadcast,
    )


@app.post("/api/genesis/start")
async def genesis_start_api(payload: dict[str, Any]):
    director_manager.stop()
    return await run_finalize_genesis(payload)


@app.post("/api/genesis/reset")
async def genesis_reset_api():
    """清空当前运行中进度并回退至初始 GENESIS 状态（保留手动存档槽位与历代档案）。"""
    global _awaiting_opening_turn, _opening_progress_pct
    _awaiting_opening_turn = False
    _opening_progress_pct = 0
    director_manager.stop()
    for req_id, entry in list(_pending_seal_confirms.items()):
        fut = entry.get("future")
        if fut and not fut.done():
            fut.set_result({"approved": False, "reason": "reset"})
        _pending_seal_confirms.pop(req_id, None)
    fresh = reset_runtime_state(DEFAULT_SESSION_ID)
    pub = _public_state_for_stage(fresh, DEFAULT_SESSION_ID)
    await broadcast_event("genesis_abort", {"reason": "reset"})
    await broadcast_event("state", pub)
    return {"ok": True, "state": pub}


@app.get("/api/saves")
async def list_saves_api():
    return {"ok": True, "slots": list_save_slots()}


@app.post("/api/saves/{slot_id}")
async def save_slot_api(slot_id: str, req: SaveSlotRequest = SaveSlotRequest()):
    res = save_to_slot(slot_id=slot_id, label=req.label, session_id=req.session_id)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res)
    return res


@app.post("/api/saves/{slot_id}/load")
async def load_slot_api(slot_id: str):
    global _awaiting_opening_turn, _opening_progress_pct
    res = load_from_slot(slot_id=slot_id)
    if not res.get("ok"):
        code = 404 if str(res.get("error", "")).startswith("SAVE_SLOT_NOT_FOUND") else 400
        raise HTTPException(status_code=code, detail=res)
    _awaiting_opening_turn = False
    _opening_progress_pct = 0
    restored = res["state"]
    sid = str(restored.get("session_id") or DEFAULT_SESSION_ID)
    public_st = _public_state_for_stage(restored, sid)
    await broadcast_event("genesis_abort", {"reason": "load_slot"})
    await broadcast_event("state", public_st)
    return {"ok": True, "slot_id": slot_id, "meta": res["meta"], "state": public_st}


@app.delete("/api/saves/{slot_id}")
async def delete_slot_api(slot_id: str):
    res = delete_save_slot(slot_id=slot_id)
    if not res.get("ok"):
        code = 404 if str(res.get("error", "")).startswith("SAVE_SLOT_NOT_FOUND") else 400
        raise HTTPException(status_code=code, detail=res)
    return res


@app.get("/api/legacy/archives")
async def list_legacy_archives_api():
    return {"ok": True, "archives": list_legacy_archives()}


@app.post("/api/legacy/archive_current")
async def archive_current_campaign_api(req: ArchiveCampaignRequest):
    return archive_completed_campaign(
        final_summary=req.final_summary,
        fgo_tags=req.fgo_tags,
        ending_title=req.ending_title,
        master_id=req.master_id,
        master_name=req.master_name,
        session_id=req.session_id,
        extra_fgo_profile=req.extra_fgo_profile,
    )


@app.get("/api/legacy/archives/{archive_id}/scenarios")
async def legacy_eligible_scenarios_api(archive_id: str, mode: str = "master"):
    res = get_eligible_scenarios_for_legacy(archive_id=archive_id, inherit_mode=mode)
    if not res.get("ok"):
        code = 404 if str(res.get("error", "")).startswith("LEGACY_ARCHIVE_NOT_FOUND") else 400
        raise HTTPException(status_code=code, detail=res)
    return res


@app.get("/api/hud")
async def get_hud():
    state = load_state()
    return {
        "phase": state.get("phase", "GENESIS"),
        "turn_no": state.get("glo_turn", state.get("turn_no", 0)),
        "time_slot": state.get("glo_time", state.get("time_slot", "深夜")),
        "command_seals": state.get("command_seals", 3),
        "seal_armed": state.get("seal_armed", False),
        "seal_intent": state.get("seal_intent"),
    }


@app.get("/api/state")
async def get_state():
    state = load_state()
    return _public_state_for_stage(state)


@app.get("/api/stage/history")
async def get_stage_history_api(limit: int = 300):
    """舞台只读历史回放接口：重启/刷新/读档缺前端缓存时，从本局 SQLite turn_transcripts 恢复已呈现正文。"""
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    phase = str(state.get("phase") or "GENESIS")
    if phase == "GENESIS" and int(state.get("glo_turn") or 0) <= 0:
        return {"ok": True, "phase": phase, "session_id": sid, "worldline": state.get("worldline"), "turns": []}
    hist = get_stage_turn_history(session_id=sid, limit=limit)
    return {
        "ok": True,
        "phase": phase,
        "session_id": sid,
        "worldline": state.get("worldline"),
        "turns": hist["turns"],
    }


@app.post("/api/seal/arm")
async def set_seal_arm(req: SealArmRequest):
    state = load_state()
    seals = int(state.get("command_seals", 0))
    if req.armed and seals <= 0:
        raise HTTPException(status_code=409, detail={"ok": False, "error": "NO_COMMAND_SEALS"})

    state["seal_armed"] = bool(req.armed)
    state["seal_intent"] = req.intent if state["seal_armed"] else None
    save_state(state)

    patch = {
        "command_seals": seals,
        "seal_armed": state["seal_armed"],
        "seal_intent": state["seal_intent"],
    }
    await broadcast_event("state", patch)
    return {"ok": True, **patch}


@app.post("/api/seal/use")
async def use_command_seal_now(req: SealUseRequest):
    """
    直接行使令咒（前端点击令咒弹窗 -> 选意图/输入台词 -> 确认）：
    原子扣减 1 划、写入 command_log、广播 state 与 command_seal 破碎演出。
    """
    state = load_state()
    seals = int(state.get("command_seals", 0))
    if seals <= 0:
        raise HTTPException(status_code=409, detail={"ok": False, "error": "NO_COMMAND_SEALS"})

    stroke_index = 4 - seals  # 1 -> 2 -> 3
    new_seals = seals - 1
    clean_intent = req.intent if req.intent in _VALID_SEAL_INTENTS else None
    clean_chant = str(req.chant or "").strip()[:60]
    intent_label = {"command": "绝对命令", "boost": "强行强化", "save": "紧急保命"}.get(clean_intent, "令咒行使")

    log_entry = {
        "turn_no": int(state.get("glo_turn", 0)),
        "stroke_index": stroke_index,
        "intent": clean_intent,
        "chant": clean_chant,
        "summary": clean_chant or intent_label,
    }
    cmd_log = list(state.get("command_log") or [])
    cmd_log.append(log_entry)

    state["command_seals"] = new_seals
    state["seal_armed"] = False
    state["seal_intent"] = None
    state["command_log"] = cmd_log
    save_state(state)

    style = str(state.get("seal_style") or "fujimaru")
    patch = {
        "command_seals": new_seals,
        "seal_armed": False,
        "seal_intent": None,
        "command_log": cmd_log,
    }
    await broadcast_event("state", patch)
    await broadcast_event("vfx", {
        "vfx_id": "command_seal",
        "style": style,
        "stroke_index": stroke_index,
        "chant": clean_chant,
    })
    return {
        "ok": True,
        "stroke_index": stroke_index,
        "intent": clean_intent,
        "chant": clean_chant,
        "style": style,
        **patch,
    }


@app.post("/api/seal/restore")
async def restore_command_seals(req: SealRestoreRequest):
    """补充令咒（如 FGO 规则每日恢复 / 剧本事件），上限固定为 3。"""
    state = load_state()
    seals = int(state.get("command_seals", 0))
    add = max(1, min(3, int(req.amount or 1)))
    new_seals = min(3, seals + add)
    state["command_seals"] = new_seals
    save_state(state)

    patch = {"command_seals": new_seals}
    await broadcast_event("state", patch)
    return {"ok": True, "reason": req.reason, **patch}


@app.post("/api/seal/confirm")
async def confirm_seal_prompt(req: SealConfirmRequest):
    entry = _pending_seal_confirms.get(req.request_id)
    if not entry:
        raise HTTPException(status_code=404, detail={"ok": False, "error": "CONFIRM_REQUEST_NOT_FOUND"})
    fut: asyncio.Future[dict[str, Any]] = entry["future"]
    if fut.done():
        raise HTTPException(status_code=409, detail={"ok": False, "error": "CONFIRM_ALREADY_RESOLVED"})

    if req.approved:
        state = load_state()
        if int(state.get("command_seals", 0)) <= 0:
            fut.set_result({"approved": False, "intent": None})
            raise HTTPException(status_code=409, detail={"ok": False, "error": "NO_COMMAND_SEALS"})

    chosen_intent = req.intent if req.intent in _VALID_SEAL_INTENTS else entry.get("intent")
    fut.set_result({"approved": bool(req.approved), "intent": chosen_intent})
    return {"ok": True, "request_id": req.request_id, "approved": bool(req.approved)}


def _scan_portrait_library() -> dict[str, Any]:
    """扫描本地 asset/portraits/{char_id}/ 目录（优先读取 index.json 文件夹索引，兼顾免配置平铺图片）。"""
    portraits_dir = Path(ASSET_DIR) / "portraits"
    portraits: dict[str, dict[str, str]] = {}
    avatars: dict[str, str] = {}
    folders: dict[str, dict[str, Any]] = {}
    aliases: dict[str, str] = {}
    meta: dict[str, Any] = {}
    if not portraits_dir.is_dir():
        return {"portraits": portraits, "avatars": avatars, "folders": folders, "aliases": aliases, "meta": meta}

    reg_path = portraits_dir / "portrait_registry.json"
    if reg_path.is_file():
        try:
            reg = json.loads(reg_path.read_text(encoding="utf-8"))
            if isinstance(reg.get("aliases"), dict):
                aliases = {str(k).strip(): str(v).strip() for k, v in reg["aliases"].items() if str(k).strip() and str(v).strip()}
            if isinstance(reg.get("meta"), dict):
                meta = dict(reg["meta"])
        except Exception:
            pass

    allowed_ext = {".png", ".webp", ".jpg", ".jpeg"}
    for sub in sorted(portraits_dir.iterdir()):
        if not sub.is_dir() or sub.name.startswith("_") or sub.name.startswith("."):
            continue
        cid = sub.name
        prefix = f"/asset/portraits/{cid}"
        idx_path = sub / "index.json"
        if idx_path.is_file():
            try:
                cidx = json.loads(idx_path.read_text(encoding="utf-8"))
                if isinstance(cidx, dict):
                    expr_map: dict[str, str] = {}
                    base_rel = str(cidx.get("base") or "").strip().lstrip("/")
                    avatar_rel = str(cidx.get("avatar") or "").strip().lstrip("/")
                    if base_rel and (sub / base_rel).is_file():
                        expr_map["normal"] = f"{prefix}/{base_rel}"
                    sem_map = cidx.get("semantic_map")
                    if isinstance(sem_map, dict):
                        for k, rel in sem_map.items():
                            r = str(rel or "").strip().lstrip("/")
                            if r and (sub / r).is_file():
                                expr_map[str(k).strip().lower()] = f"{prefix}/{r}"
                    exprs = cidx.get("expressions")
                    if isinstance(exprs, dict):
                        for k, rel in exprs.items():
                            r = str(rel or "").strip().lstrip("/")
                            if r and (sub / r).is_file():
                                expr_map[str(k).strip().lower()] = f"{prefix}/{r}"
                    if expr_map:
                        portraits[cid] = expr_map
                    avatar_url = f"{prefix}/{avatar_rel}" if (avatar_rel and (sub / avatar_rel).is_file()) else expr_map.get("normal")
                    if avatar_url:
                        avatars[cid] = avatar_url
                    folders[cid] = {
                        "index": f"{prefix}/index.json",
                        "avatar": avatar_url,
                        "base": expr_map.get("normal"),
                        "expression_count": int(cidx.get("expression_count") or (len(exprs) if isinstance(exprs, dict) else 0)),
                    }
                    continue
            except Exception:
                pass

        # 回退：未生成 index.json 时直接扫描目录及 expressions/ 子目录
        expr_map = {}
        avatar_url = None
        for f in sorted(sub.iterdir()):
            if f.is_file() and f.suffix.lower() in allowed_ext:
                stem = f.stem.strip().lower()
                if stem == "avatar":
                    avatar_url = f"{prefix}/{f.name}"
                else:
                    expr_map[stem] = f"{prefix}/{f.name}"
        expr_sub = sub / "expressions"
        if expr_sub.is_dir():
            for f in sorted(expr_sub.iterdir()):
                if f.is_file() and f.suffix.lower() in allowed_ext:
                    expr_map[f.stem.strip().lower()] = f"{prefix}/expressions/{f.name}"
        if expr_map:
            portraits[cid] = expr_map
        if not avatar_url and "normal" in expr_map:
            avatar_url = expr_map["normal"]
        if avatar_url:
            avatars[cid] = avatar_url
        if expr_map or avatar_url:
            folders[cid] = {
                "index": None,
                "avatar": avatar_url,
                "base": expr_map.get("normal"),
                "expression_count": sum(1 for k in expr_map if k.startswith("expr_")),
            }

    return {"portraits": portraits, "avatars": avatars, "folders": folders, "aliases": aliases, "meta": meta}


@app.get("/api/portraits")
def api_portraits() -> dict[str, Any]:
    return {"ok": True, **_scan_portrait_library()}


@app.get("/api/backgrounds")
async def get_backgrounds_api(location_id: str | None = None):
    state = load_state()
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    return {
        "worldline": scenario_id,
        "location_id": location_id,
        "backgrounds": list_backgrounds(scenario_id=scenario_id, location_id=location_id),
    }


def _record_visited_bg(
    shadow: dict[str, Any],
    *,
    url: str,
    location_id: str = "",
    location_name: str = "",
    time_slot: str = "",
    day: int = 1,
    bg_id: str | None = None,
) -> None:
    """在 world_shadow.json 中按 URL 去重记录本局实际触发过的场景空镜与已到访地点（不污染 state.json）。"""
    clean_url = str(url or "").strip()
    clean_loc = str(location_id or "").strip()
    if clean_loc:
        v_locs = shadow.setdefault("visited_locations", [])
        if isinstance(v_locs, list) and clean_loc not in v_locs:
            v_locs.append(clean_loc)
    if not clean_url:
        return
    v_bgs = shadow.setdefault("visited_bgs", [])
    if not isinstance(v_bgs, list):
        v_bgs = []
        shadow["visited_bgs"] = v_bgs
    for item in v_bgs:
        if isinstance(item, dict) and item.get("url") == clean_url:
            if location_name and not item.get("location_name"):
                item["location_name"] = location_name
            return
    v_bgs.append({
        "url": clean_url,
        "bg_id": bg_id or Path(clean_url).stem,
        "location_id": clean_loc,
        "location_name": location_name or clean_loc,
        "time_slot": time_slot,
        "day": int(day),
    })


@app.get("/api/locations")
async def get_locations_api():
    state = load_state()
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    loc_map = load_locations(scenario_id)
    nodes = list(loc_map.values())
    cur_loc = str(state.get("glo_location") or "")
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    shadow_now = load_world_shadow(sid) or {}
    bg_hit = match_bg(
        cur_loc,
        state.get("glo_time"),
        scenario_id=scenario_id,
        hour=state.get("glo_hour"),
        world_flags=list(shadow_now.get("world_flags") or []),
        weather=str(state.get("weather") or "") or None,
    )
    cur_bg_url = bg_hit["url"] if bg_hit else None
    if cur_bg_url or cur_loc:
        try:
            shadow_mut = load_world_shadow(sid)
            if shadow_mut is not None:
                before_cnt = len(shadow_mut.get("visited_bgs") or [])
                before_loc_cnt = len(shadow_mut.get("visited_locations") or [])
                _record_visited_bg(
                    shadow_mut,
                    url=str(cur_bg_url or ""),
                    location_id=cur_loc,
                    location_name=str((loc_map.get(cur_loc) or {}).get("name") or cur_loc),
                    time_slot=str(state.get("glo_time") or ""),
                    day=int(state.get("glo_day", 1)),
                    bg_id=str(bg_hit.get("id") or "") if isinstance(bg_hit, dict) else None,
                )
                if len(shadow_mut.get("visited_bgs") or []) != before_cnt or len(shadow_mut.get("visited_locations") or []) != before_loc_cnt:
                    save_world_shadow(shadow_mut, sid)
        except Exception:
            pass
    return {
        "worldline": scenario_id,
        "current_location": cur_loc,
        "current_time": str(state.get("glo_time") or ""),
        "current_hour": int(state.get("glo_hour", 22)),
        "clock_label": format_hour(int(state.get("glo_hour", 22))),
        "current_bg": cur_bg_url,
        "nodes": nodes,
    }


@app.get("/api/audio/library")
async def get_audio_library_api():
    reg = load_audio_registry()
    bgm_list = []
    for item in reg.get("bgm", []) or []:
        if not isinstance(item, dict) or not item.get("file"):
            continue
        rel = str(item["file"]).replace("\\", "/").lstrip("/")
        stem = Path(rel).stem
        bgm_list.append({
            "bgm_id": str(item.get("id") or stem),
            "title": str(item.get("title") or stem),
            "url": f"/asset/audio/{rel}",
            "tags": list(item.get("tags") or []),
            "volume": float(item.get("volume", 0.5)),
            "loop": bool(item.get("loop", True)),
        })
    return {
        "tags_enum": list(reg.get("tags_enum") or []),
        "bgm": bgm_list,
    }


_SHEET_STAT_KEYS = ("STR", "END", "AGI", "MANA", "LCK", "NP")


def _sheet_text_map(raw: Any) -> dict[str, str]:
    """把 {名称: 描述} 技能表规整成纯文本字典，供前端状态面板直接展开。"""
    if not isinstance(raw, dict):
        return {}
    out: dict[str, str] = {}
    for k, v in raw.items():
        key = str(k or "").strip()
        if key:
            out[key] = str(v or "").strip()
    return out


def _build_character_sheet(prof: dict[str, Any]) -> dict[str, Any]:
    """从角色 profile.json 取只读灵基档案；刻意不带羁绊数值/内部标识。"""
    stats_raw = prof.get("stats") if isinstance(prof.get("stats"), dict) else {}
    stats = {k: str(stats_raw.get(k) or "—") for k in _SHEET_STAT_KEYS}
    nps: list[dict[str, str]] = []
    for np in prof.get("noble_phantasms") or []:
        if not isinstance(np, dict):
            continue
        nps.append({
            "name": str(np.get("name") or ""),
            "ruby": str(np.get("ruby") or ""),
            "rank": str(np.get("rank") or ""),
            "kind": str(np.get("kind") or ""),
            "concept": str(np.get("concept") or ""),
        })
    base_body = prof.get("base_body") if isinstance(prof.get("base_body"), dict) else {}
    bg_detail = prof.get("custom_background_detail") if isinstance(prof.get("custom_background_detail"), dict) else {}
    return {
        "role": "servant" if prof.get("class_name") else "master",
        "gender": str(prof.get("gender") or ""),
        "alignment": str(prof.get("alignment") or ""),
        "attribute": str(prof.get("attribute") or ""),
        "tier": prof.get("tier"),
        "stats": stats,
        "traits": [str(t).strip() for t in (prof.get("traits") or []) if str(t).strip()],
        "class_skills": _sheet_text_map(prof.get("class_skills")),
        "personal_skills": _sheet_text_map(prof.get("personal_skills")),
        "noble_phantasms": nps,
        "base_body": {
            "physique": str(base_body.get("physique") or ""),
            "default_attire": str(base_body.get("default_attire") or ""),
            "body_features": [str(x).strip() for x in (base_body.get("body_features") or []) if str(x).strip()],
        },
        "background": {
            "appearance": str(bg_detail.get("appearance") or ""),
            "personality": str(bg_detail.get("personality") or ""),
            "opening_hook": str(bg_detail.get("opening_hook") or ""),
        },
        "scenario_note": str(prof.get("scenario_note") or ""),
    }


@app.get("/api/archive/session")
async def get_session_archive_api():
    """
    只读局内档案（严守信息迷雾：若已启用 memory.db，则仅暴露已遭遇/建档角色，
    未看破真名者仅显代号并屏蔽阵营/属性，绝不泄露高羁绊切片、数值好感或数据库内部编号）
    """
    state = load_state()
    session_id = str(state.get("session_id") or DEFAULT_SESSION_ID)
    session_dir = get_session_dir(session_id)
    chars_dir = session_dir / "characters"
    alive_servants = set(state.get("alive_servants") or [])
    alive_masters = set(state.get("alive_masters") or [])
    dead_servants = set(state.get("dead_servants") or [])
    dead_masters = set(state.get("dead_masters") or [])
    departed_masters = set(state.get("departed_masters") or [])
    present = set(state.get("present_entities") or [])
    body_status = state.get("body_status") or {}

    diegetic = build_diegetic_archive_view(session_id)
    dossiers_by_id = (diegetic or {}).get("dossiers_by_id") or {}
    enforce_dossier_fog = bool(diegetic is not None and dossiers_by_id)

    entities: list[dict[str, Any]] = []
    profile_by_cid: dict[str, dict[str, Any]] = {}
    seen_cids: set[str] = set()
    if chars_dir.is_dir():
        for d in sorted(chars_dir.iterdir()):
            pf = d / "profile.json"
            if not d.is_dir() or not pf.is_file():
                continue
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
            except Exception:
                continue
            cid = d.name
            if enforce_dossier_fog and cid not in dossiers_by_id:
                continue
            profile_by_cid[cid] = prof
            seen_cids.add(cid)
            is_servant = bool(prof.get("class_name"))
            if cid in dead_servants or cid in dead_masters:
                vital = "已退场"
            elif cid in departed_masters:
                vital = "已离场"
            elif cid in alive_servants or cid in alive_masters:
                vital = "存活"
            else:
                vital = "未明"

            dos = dossiers_by_id.get(cid)
            if dos is not None:
                tn_known = bool(dos.get("true_name_known"))
                disp_name = str(dos.get("display_name") or cid)
                cls_display = dos.get("known_class") or (prof.get("class_name") if tn_known else None)
                entities.append({
                    "char_id": cid,
                    "display_name": disp_name,
                    "true_name": disp_name,
                    "true_name_known": tn_known,
                    "intel_level": dos.get("intel_level", "LV1"),
                    "class_name": cls_display,
                    "is_servant": is_servant,
                    "vital": vital,
                    "present": cid in present,
                    "alignment": prof.get("alignment") if tn_known else None,
                    "attribute": prof.get("attribute") if tn_known else None,
                    "known_contract": dos.get("known_contract") or "",
                    "known_abilities": list(dos.get("known_abilities") or []),
                    "impression_note": dos.get("impression_note") or "",
                    "status_note": dos.get("status_note") or "",
                    "body_status": body_status.get(cid) or default_body_status(),
                })
            else:
                raw_name = str(prof.get("true_name") or cid)
                entities.append({
                    "char_id": cid,
                    "display_name": raw_name,
                    "true_name": raw_name,
                    "true_name_known": True,
                    "class_name": prof.get("class_name"),
                    "is_servant": is_servant,
                    "vital": vital,
                    "present": cid in present,
                    "alignment": prof.get("alignment"),
                    "attribute": prof.get("attribute"),
                    "body_status": body_status.get(cid) or default_body_status(),
                })

    # 补充在剧情中新遭遇但不在 characters/ 目录里的临时人物档案
    for cid, dos in dossiers_by_id.items():
        if cid in seen_cids:
            continue
        disp_name = str(dos.get("display_name") or cid)
        entities.append({
            "char_id": cid,
            "display_name": disp_name,
            "true_name": disp_name,
            "true_name_known": bool(dos.get("true_name_known")),
            "intel_level": dos.get("intel_level", "LV1"),
            "class_name": dos.get("known_class") or None,
            "is_servant": dos.get("role_type") == "servant",
            "vital": "已退场" if (cid in dead_servants or cid in dead_masters) else ("已离场" if cid in departed_masters else ("存活" if (cid in alive_servants or cid in alive_masters) else "未明")),
            "present": cid in present,
            "alignment": None,
            "attribute": None,
            "known_contract": dos.get("known_contract") or "",
            "known_abilities": list(dos.get("known_abilities") or []),
            "impression_note": dos.get("impression_note") or "",
            "status_note": dos.get("status_note") or "",
            "body_status": body_status.get(cid) or default_body_status(),
        })

    # ---- 灵基档案展开层（status / glossary 共用）----
    # 真名迷雾只认 dossier 的 true_name_known：哪怕是自己的从者，未看破也不得提前揭示真名/阵营/属性。
    # 玩家主控角色（自建 / player_servant / player_master / master_id）依然下发灵基参数、技能与宝具面板，
    # 但身份字段按 dossier 脱敏；其他角色必须已看破真名才下发完整 profile 卡，否则 sheet=null（前端迷雾态）。
    player_master_id = str(state.get("master_id") or "").strip()
    player_owned_ids = {player_master_id, "player_master", "player_servant"}
    player_owned_ids.discard("")
    war_roster = state.get("war_roster") or {}
    slot_bindings = state.get("slot_bindings") or {}
    player_servant_ids: set[str] = {"player_servant"}
    if slot_bindings.get("player_servant"):
        player_servant_ids.add(str(slot_bindings["player_servant"]).strip())
    if state.get("player_servant"):
        player_servant_ids.add(str(state["player_servant"]).strip())
    if player_master_id and isinstance(war_roster, dict):
        masters_map = war_roster.get("masters") if isinstance(war_roster.get("masters"), dict) else {}
        slots_map = war_roster.get("slots") if isinstance(war_roster.get("slots"), dict) else {}
        for m_entry in (masters_map.get(player_master_id), war_roster.get(player_master_id)):
            if isinstance(m_entry, dict):
                if m_entry.get("servant_id"):
                    player_servant_ids.add(str(m_entry["servant_id"]).strip())
                for sid_item in (m_entry.get("servant_ids") or m_entry.get("servants") or []):
                    if sid_item:
                        player_servant_ids.add(str(sid_item).strip())
        for container in (slots_map, masters_map, war_roster):
            for _k, _v in container.items():
                if isinstance(_v, dict) and str(_v.get("master_id") or "").strip() == player_master_id:
                    if _v.get("servant_id"):
                        player_servant_ids.add(str(_v["servant_id"]).strip())
                    for sid_item in (_v.get("servant_ids") or _v.get("servants") or []):
                        if sid_item:
                            player_servant_ids.add(str(sid_item).strip())

    is_servant_start = state.get("start_mode") in ("servant", "inherit_servant")
    player_sv_id = str(state.get("player_servant") or "").strip()
    for ent in entities:
        cid = str(ent.get("char_id") or "")
        prof = profile_by_cid.get(cid)
        is_sv = bool(ent.get("is_servant"))
        known_contract = str(ent.get("known_contract") or "")
        if is_servant_start:
            is_self = bool(cid and ((player_sv_id and cid == player_sv_id) or cid == "player_servant" or (prof is not None and prof.get("is_custom") and is_sv)))
            is_player_servant = is_self
            is_player_master = bool(player_master_id and cid == player_master_id)
        else:
            is_self = bool(prof is not None and (prof.get("is_custom") or cid in player_owned_ids))
            is_player_master = bool(
                (cid == player_master_id and bool(player_master_id))
                or (cid == "player_master")
                or (not is_sv and is_self)
            )
            is_player_servant = bool(
                is_sv and (
                    cid in player_servant_ids
                    or (prof is not None and prof.get("is_custom"))
                    or (prof is not None and player_master_id and str(prof.get("master_id") or "").strip() == player_master_id)
                    or (player_master_id and player_master_id in known_contract)
                )
            )
        name_known = True if (is_servant_start and is_self) else bool(ent.get("true_name_known"))
        ent["is_self"] = is_self
        ent["is_player_master"] = is_player_master
        ent["is_player_servant"] = is_player_servant
        if not name_known:
            ent["alignment"] = None
            ent["attribute"] = None
        can_reveal = bool(prof is not None and (name_known or is_self or is_player_servant))
        sheet = _build_character_sheet(prof) if can_reveal else None
        if sheet is not None and not name_known:
            # 灵基面板可给玩家自己的从者看，但真名未看破时阵营 / 属性保持迷雾。
            sheet["alignment"] = ""
            sheet["attribute"] = ""
        ent["sheet"] = sheet
        ent["role"] = "servant" if is_sv else "master"

    # 合并局内礼装/圣遗物/工房据点与旧 items 字段
    merged_items: list[Any] = []
    seen_item_names: set[str] = set()
    for asset in (diegetic or {}).get("assets") or []:
        aname = str(asset.get("name") or "").strip()
        if aname:
            seen_item_names.add(aname)
            merged_items.append(asset)
    for raw_item in list(state.get("inventory") or state.get("items") or []):
        iname = raw_item if isinstance(raw_item, str) else str(raw_item.get("name") or raw_item.get("id") or "")
        if iname and iname not in seen_item_names:
            seen_item_names.add(iname)
            merged_items.append(raw_item)

    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    scenario_meta = load_scenario_meta(scenario_id) or {}
    shadow_arc = load_world_shadow(session_id) or {}
    visited_bgs = [x for x in (shadow_arc.get("visited_bgs") or []) if isinstance(x, dict) and x.get("url")]
    visited_loc_ids = [str(x) for x in (shadow_arc.get("visited_locations") or []) if x]
    cur_loc_now = str(state.get("glo_location") or "").strip()
    if cur_loc_now and cur_loc_now not in visited_loc_ids:
        visited_loc_ids.append(cur_loc_now)
    loc_map_arc = load_locations(scenario_id)
    bg_by_loc: dict[str, str] = {}
    for _b in visited_bgs:
        _lid = str(_b.get("location_id") or "").strip()
        if _lid and _lid not in bg_by_loc:
            bg_by_loc[_lid] = str(_b.get("url") or "")
    visited_locations: list[dict[str, Any]] = []
    for _lid in visited_loc_ids:
        _meta = loc_map_arc.get(_lid) or {}
        if not _meta and not bg_by_loc.get(_lid):
            continue
        visited_locations.append({
            "id": _lid,
            "name": str(_meta.get("name") or _lid),
            "region": str(_meta.get("region") or _meta.get("area") or ""),
            "desc": str(_meta.get("desc") or _meta.get("description") or _meta.get("lore") or ""),
            "tags": list(_meta.get("tags") or []),
            "bg_url": bg_by_loc.get(_lid) or "",
        })

    return {
        "phase": state.get("phase", "GENESIS"),
        "worldline": scenario_id,
        "scenario_title": str(scenario_meta.get("title") or ""),
        "scenario_subtitle": str(scenario_meta.get("subtitle") or ""),
        "difficulty": state.get("difficulty", "STANDARD"),
        "start_mode": state.get("start_mode", "master"),
        "master_id": state.get("master_id"),
        "player_servant": state.get("player_servant"),
        "glo_day": state.get("glo_day", 1),
        "glo_turn": state.get("glo_turn", 0),
        "glo_location": state.get("glo_location", ""),
        "glo_time": state.get("glo_time", ""),
        "glo_hour": int(state.get("glo_hour", SLOT_DEFAULT_HOUR.get(str(state.get("glo_time") or "深夜"), 22))),
        "clock_label": format_hour(int(state.get("glo_hour", SLOT_DEFAULT_HOUR.get(str(state.get("glo_time") or "深夜"), 22)))),
        "weather": str(state.get("weather") or ""),
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "command_seals": state.get("command_seals", 3),
        "seal_armed": bool(state.get("seal_armed", False)),
        "command_log": list(state.get("command_log") or []),
        "items": merged_items,
        "entities": entities,
        "visited_bgs": visited_bgs,
        "visited_locations": visited_locations,
        "records": (diegetic or {}).get("records") or {"arcs": [], "recent_entries": [], "covenants": []},
        "fog_enforced": enforce_dossier_fog,
    }


@app.get("/api/worldbook")
async def get_worldbook_api():
    """舞台『用语辞典』只读接口：严格按当前 worldbook_visibility 与 unlocked_worldbook 过滤，绝不向玩家下发 locked 机密。"""
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    catalog = list_world_lore(state, session_id=sid, include_director_secrets=False)
    entries: list[dict[str, Any]] = []
    for meta in catalog.get("entries") or []:
        detail = get_world_lore(str(meta.get("id") or ""), state, session_id=sid, director_secret=False)
        if not detail.get("ok"):
            continue
        entries.append({
            "id": meta.get("id"),
            "title": meta.get("title"),
            "tags": list(meta.get("tags") or []),
            "must_read": bool(meta.get("must_read")),
            "visibility": meta.get("visibility"),
            "unlock_stage": detail.get("unlock_stage") or meta.get("unlock_stage") or "open",
            "has_more": bool(detail.get("has_more", False)),
            "source": meta.get("source"),
            "content": detail.get("content") or "",
        })
    return {
        "ok": True,
        "visibility": catalog.get("visibility") or state.get("worldbook_visibility") or "public",
        "entries": entries,
    }


@app.get("/events")
async def events():
    q: asyncio.Queue = asyncio.Queue()
    event_queues.append(q)

    async def event_generator():
        try:
            yield {
                "event": "connected",
                "data": json.dumps({"ok": True, "ui_version": _get_ui_asset_version()}, ensure_ascii=False),
            }
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield {"comment": "keep-alive"}
        finally:
            if q in event_queues:
                event_queues.remove(q)

    return EventSourceResponse(event_generator())


@app.post("/api/test/bgm")
async def test_bgm(tags: list[str] = ["深夜", "神秘", "冬木"], force: bool = True):
    res = match_bgm(tags, force=force)
    if not res:
        return {"ok": False, "reason": "no_match"}
    if res["switched"]:
        payload = {"action": "crossfade_bgm", **res["track"]}
        await broadcast_event("audio", payload)
    return {"ok": True, **res}


@app.get("/api/vfx/catalog")
def api_vfx_catalog() -> dict[str, Any]:
    reg = load_vfx_registry()
    items = list(reg.values())
    owner_map: dict[str, list[str]] = {}
    for item in items:
        vid = item.get("vfx_id")
        for owner in (item.get("owners") or []):
            owner_map.setdefault(str(owner), []).append(vid)
    return {"ok": True, "count": len(items), "items": items, "owners": owner_map}


@app.post("/api/test/vfx")
async def test_vfx(vfx_id: str = "artoria_excalibur", owner_id: str = "", chant: str = ""):
    reg = load_vfx_registry()
    resolved_id = vfx_id
    if owner_id and vfx_id not in reg:
        for item in reg.values():
            if owner_id in (item.get("owners") or []):
                resolved_id = item["vfx_id"]
                break
    entry = reg.get(resolved_id) or {}
    payload = {
        "vfx_id": resolved_id,
        "owner_id": owner_id,
        "chant": chant or entry.get("title") or "",
        "ruby": entry.get("ruby") or "",
        "colors": entry.get("default_colors") or {},
    }
    await broadcast_event("vfx", payload)
    return {"ok": True, **payload}


@app.post("/api/test/scene")
async def test_scene(payload: dict[str, Any]):
    await broadcast_event("scene", payload)
    return {"ok": True, "turn_no": payload.get("turn_no", 0)}


@app.post("/api/test/seal_confirm")
async def test_seal_confirm(reason: str = "检测到你明确表达了使用令咒，但尚未点亮待命开关。", intent: str = "command", timeout_s: float = 30.0):
    asyncio.create_task(run_request_seal_confirm(reason=reason, intent=intent, timeout_s=timeout_s))
    return {"ok": True, "dispatched": True}


@app.post("/api/system/shutdown")
async def system_shutdown(request: Request):
    """仅限本机回环调用：用于进入界面的『退出』按钮停止插件后台服务。"""
    client_host = request.client.host if request.client else ""
    if client_host not in ("127.0.0.1", "::1", "localhost", "testclient"):
        raise HTTPException(status_code=403, detail="Only local shutdown is allowed")

    import threading

    def _delayed_exit() -> None:
        import time
        time.sleep(0.35)
        try:
            director_manager.stop()
        except Exception:
            pass
        os._exit(0)

    threading.Thread(target=_delayed_exit, daemon=True).start()
    return {"ok": True, "status": "shutting_down"}


if os.path.exists(ASSET_DIR):
    app.mount("/asset", StaticFiles(directory=ASSET_DIR), name="asset")


@app.get("/")
async def call_INDEX_FILE():
    return FileResponse(
        INDEX_FILE,
        media_type="text/html",
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
        },
    )


if os.path.exists(WEB_DIR):
    app.mount("/", StaticFiles(directory=WEB_DIR), name="web")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765)
