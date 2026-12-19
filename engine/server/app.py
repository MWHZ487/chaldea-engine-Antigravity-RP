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
import time
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse
import uvicorn

from audio_selecor import load_audio_registry, match_bgm
from bg_selector import match_bg
from cg_worker import enqueue_cg_task
from clash_engine import resolve_clash
from lint_engine import validate_commit_turn
from lore_loader import (
    get_lore,
    list_facets,
    load_locations,
    materialize_session_cast,
)
from state_store import (
    ASSET_DIR,
    DEFAULT_SESSION_ID,
    ENGINE_DIR,
    TIME_SLOTS,
    advance_time_slot,
    append_run_log,
    consume_clashes,
    consume_command_seal_if_armed,
    default_body_status,
    get_issued_clashes,
    get_session_dir,
    has_pending_consumed_seal,
    is_consumed_clash,
    load_state,
    save_state,
)

WEB_DIR = os.path.join(ENGINE_DIR, "web")
INDEX_FILE = os.path.join(WEB_DIR, "index.html")
VFX_REGISTRY_FILE = Path(ASSET_DIR) / "vfx" / "registry.json"

app = FastAPI()

# SSE 订阅队列池（每个打开的舞台标签页占一个队列）
event_queues: list[asyncio.Queue] = []

# 令咒漏点弹窗 · 回合内阻塞确认挂起表（方案 1：request_id -> { future, intent, reason, created_at }）
_pending_seal_confirms: dict[str, dict[str, Any]] = {}
_VALID_SEAL_INTENTS = {"command", "boost", "save"}


async def broadcast_event(event_name: str, data: dict[str, Any]) -> None:
    payload = {"event": event_name, "data": json.dumps(data, ensure_ascii=False)}
    for q in list(event_queues):
        await q.put(payload)


def load_vfx_registry() -> dict[str, dict[str, Any]]:
    if not VFX_REGISTRY_FILE.is_file():
        return {}
    items = json.loads(VFX_REGISTRY_FILE.read_text(encoding="utf-8"))
    return {item["vfx_id"]: item for item in items if isinstance(item, dict) and "vfx_id" in item}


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
    scenario_id = str(payload.get("worldline") or payload.get("scenario_id") or "fsn_fuyuki")
    session_id = str(payload.get("session_id") or DEFAULT_SESSION_ID)
    base_cast_ids = list(payload.get("base_cast_ids") or [])
    replaced_slots = dict(payload.get("replaced_slots") or {})
    extra_summons = list(payload.get("extra_summons") or [])
    selected_facets = dict(payload.get("selected_facets") or {})
    allow_global_fallback = bool(payload.get("allow_global_fallback", False))

    await broadcast_event("genesis_start", {"mode": "summon", "worldline": scenario_id})
    await broadcast_event("genesis_progress", {
        "percent": 25,
        "phase": "正在物化本局独立角色档案……",
        "log": f"[GENESIS] scenario={scenario_id} replacing={list(replaced_slots.keys())}",
    })

    manifest = materialize_session_cast(
        scenario_id=scenario_id,
        base_cast_ids=base_cast_ids,
        replaced_slots=replaced_slots,
        extra_summons=extra_summons,
        session_id=session_id,
        reset_existing=True,
        allow_global_fallback=allow_global_fallback,
    )
    if manifest["errors"]:
        return {"ok": False, "errors": manifest["errors"], "manifest": manifest}

    session_chars_dir = get_session_dir(session_id) / "characters"
    cast_ids = list(manifest["characters"].keys())
    facet_menu = list_facets(cast_ids, session_id=session_id, prefer_session=True)

    await broadcast_event("genesis_progress", {
        "percent": 65,
        "phase": "正在校验召唤侧面与初始契约……",
        "log": f"[FACETS] locked {len(cast_ids)} characters",
    })

    active_facets: dict[str, str] = {}
    bonds: dict[str, dict[str, Any]] = {}
    body_status: dict[str, dict[str, str]] = {}
    alive_servants: list[str] = []
    alive_masters: list[str] = []

    for cid in cast_ids:
        meta = facet_menu.get(cid, {})
        if meta.get("auto_selected"):
            fid = meta["facet_id"]
        else:
            fid = selected_facets.get(cid)
            valid_opts = {o["facet_id"] for o in meta.get("options", [])}
            if not fid or fid not in valid_opts:
                return {"ok": False, "errors": [f"FACET_NOT_SELECTED_OR_INVALID:{cid}"]}

        fpath = session_chars_dir / cid / "facets" / f"{fid}.md"
        if not fpath.is_file():
            return {"ok": False, "errors": [f"FACET_FILE_MISSING:{cid}:{fid}"]}

        prof = json.loads((session_chars_dir / cid / "profile.json").read_text(encoding="utf-8"))
        active_facets[cid] = fid
        init_bond = dict((prof.get("bond_profile") or {}).get("init") or {
            "trust": 15, "respect": 15, "affection": 10, "understanding": 5, "awe": 0, "betrayal_risk": 10
        })
        bonds[cid] = init_bond

        is_servant = bool(prof.get("class_name"))
        if is_servant:
            alive_servants.append(cid)
            body_status[cid] = default_body_status(with_command_seal_mark=False)
        else:
            alive_masters.append(cid)
            body_status[cid] = default_body_status(with_command_seal_mark=(cid == payload.get("master_id")))

    state = load_state()
    state.update({
        "phase": "ACTIVE",
        "worldline": scenario_id,
        "session_id": session_id,
        "difficulty": "STANDARD",  # V0.1 仅开放普通模式
        "glo_turn": 0,
        "glo_location": str(payload.get("start_location") or "emiya_residence"),
        "glo_time": str(payload.get("start_time") or "深夜"),
        "command_seals": 3,
        "seal_style": str(payload.get("seal_style") or state.get("seal_style") or "fujimaru"),
        "seal_armed": False,
        "seal_intent": None,
        "command_log": [],
        "alive_servants": alive_servants,
        "alive_masters": alive_masters,
        "dead_servants": [],
        "dead_masters": [],
        "present_entities": list(payload.get("present_entities") or cast_ids),
        "active_facets": active_facets,
        "bonds": bonds,
        "body_status": body_status,
    })
    save_state(state)

    await broadcast_event("genesis_progress", {
        "percent": 92,
        "phase": "坐标锁定，正在展开舞台……",
        "log": f"[READY] servants={len(alive_servants)} masters={len(alive_masters)}",
    })
    await broadcast_event("state", state)
    await broadcast_event("genesis_complete", {
        "title": f"{scenario_id} · 创世完成",
        "log": "[SYSTEM] 世界线坐标已锁定，进入第 1 幕。",
    })
    return {
        "ok": True,
        "state_summary": {
            "phase": state["phase"],
            "worldline": state["worldline"],
            "session_id": session_id,
            "alive_servants": alive_servants,
            "alive_masters": alive_masters,
            "dropped_originals": manifest["dropped_originals"],
            "active_facets": active_facets,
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
    state = load_state()
    scenario_id = state.get("worldline") or "fsn_fuyuki"
    locations = load_locations(scenario_id)
    audio_reg = load_audio_registry()
    audio_tags_enum = set(audio_reg.get("tags_enum", []))
    vfx_registry = load_vfx_registry()
    issued = get_issued_clashes()

    session_chars_dir = get_session_dir(state.get("session_id") or DEFAULT_SESSION_ID) / "characters"
    known_entities = (
        {p.name for p in session_chars_dir.iterdir() if p.is_dir()}
        if session_chars_dir.is_dir() else set()
    )

    check = validate_commit_turn(
        payload=payload,
        state=state,
        issued_clashes=issued,
        consumed_clash_checker=is_consumed_clash,
        locations=locations,
        audio_tags_enum=audio_tags_enum,
        vfx_registry=vfx_registry,
        known_entities=known_entities,
        allowed_facts=allowed_facts,
        has_pending_seal=has_pending_consumed_seal(),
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

    # 1. 处理事件落账（地点 / 时间 / 在场 / 7 部位体况）
    present = list(state.get("present_entities") or [])
    seal_chant_override = ""
    vfx_to_emit: list[dict[str, Any]] = []

    for ev in events:
        etype = ev["type"]
        if etype == "location_change":
            state["glo_location"] = ev["location_id"]
        elif etype == "time_advance":
            state["glo_time"] = advance_time_slot(state.get("glo_time", "深夜"), ev["advance_slots"])
        elif etype == "entity_enter":
            eid = ev["entity_id"]
            if eid not in present:
                present.append(eid)
        elif etype == "entity_exit":
            eid = ev["entity_id"]
            if eid in present:
                present.remove(eid)
        elif etype == "somatic_update":
            eid = ev["entity_id"]
            bs = state.setdefault("body_status", {}).setdefault(eid, default_body_status())
            for part, phrase in ev["updates"].items():
                bs[part] = phrase
        elif etype == "vfx_cue":
            if ev["vfx_id"] == "command_seal":
                seal_chant_override = str(ev.get("chant") or "")
            else:
                vfx_to_emit.append(ev)

    state["present_entities"] = present
    state["glo_location"] = scene["location_id"]
    state["glo_time"] = scene["time_slot"]

    # 2. 原子扣减待命令咒（若本轮 resolve_clash 已预扣，则此处补录 chant/summary 防双扣）
    consumed_seal = consume_command_seal_if_armed(state, summary=summary, chant=seal_chant_override, defer_log=False)

    # 3. 消耗 clash_id 并递增幕数
    clash_ids = list(payload.get("clash_ids") or [])
    consume_clashes(clash_ids)
    turn_no = int(state.get("glo_turn", 0)) + 1
    state["glo_turn"] = turn_no
    save_state(state)

    # 4. 写 run_log（仅 scene）
    append_run_log({
        "turn_no": turn_no,
        "location_id": state["glo_location"],
        "time_slot": state["glo_time"],
        "summary": summary,
        "clash_ids": clash_ids,
        "seal_used": consumed_seal is not None,
    })

    loc_name = (locations.get(state["glo_location"]) or {}).get("name") or state["glo_location"]

    # 默认背景匹配：若 AI/调用方未显式传 bg，则按地点+时段从本地 bg_registry.json 确定性匹配
    scene_bg = scene.get("bg")
    if not scene_bg:
        bg_hit = match_bg(state["glo_location"], state["glo_time"])
        scene_bg = bg_hit["url"] if bg_hit else None

    # 5. 推送 scene / state / vfx / audio（正文先行）
    await broadcast_event("scene", {
        "turn_no": turn_no,
        "location": loc_name,
        "location_id": state["glo_location"],
        "time_slot": state["glo_time"],
        "bg": scene_bg,
        "segments": segments,
    })
    await broadcast_event("state", {
        "phase": state["phase"],
        "glo_turn": turn_no,
        "glo_location": state["glo_location"],
        "glo_time": state["glo_time"],
        "command_seals": state["command_seals"],
        "seal_armed": state["seal_armed"],
        "seal_intent": state["seal_intent"],
        "command_log": state["command_log"],
        "body_status": state["body_status"],
    })

    if consumed_seal is not None:
        await broadcast_event("vfx", {
            "vfx_id": "command_seal",
            "style": consumed_seal["style"],
            "stroke_index": consumed_seal["stroke_index"],
            "chant": consumed_seal.get("chant", ""),
        })

    for ev in vfx_to_emit:
        await broadcast_event("vfx", {k: v for k, v in ev.items() if k != "type"})

    tags = scene.get("tags") or []
    if tags:
        bgm_res = match_bgm(tags)
        if bgm_res and bgm_res.get("switched"):
            await broadcast_event("audio", {"action": "crossfade_bgm", **bgm_res["track"]})

    # 6. 异步生 CG（绝不阻塞回执返回）
    cg_req = payload.get("cg_request")
    if isinstance(cg_req, dict) and cg_req.get("cg_id"):
        enqueue_cg_task(
            cg_request=cg_req,
            turn_no=turn_no,
            state=json.loads(json.dumps(state)),
            broadcast_fn=broadcast_event,
            locations=locations,
            generator_fn=cg_generator_fn,
        )

    receipt = f"【第{turn_no}幕】{loc_name}·{state['glo_time']}｜{summary}"
    return {
        "ok": True,
        "turn_no": turn_no,
        "receipt": receipt,
        "warnings": check["warnings"],
    }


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
    return load_state()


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


@app.get("/api/locations")
async def get_locations_api():
    state = load_state()
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    loc_map = load_locations(scenario_id)
    nodes = list(loc_map.values())
    cur_loc = str(state.get("glo_location") or "")
    bg_hit = match_bg(cur_loc, state.get("glo_time"))
    return {
        "worldline": scenario_id,
        "current_location": cur_loc,
        "current_time": str(state.get("glo_time") or ""),
        "current_bg": bg_hit["url"] if bg_hit else None,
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


@app.get("/api/archive/session")
async def get_session_archive_api():
    """
    只读局内档案（严守信息迷雾：仅返回公开基础信息与体况，绝不泄露高羁绊切片/隐藏底牌/数值好感）
    """
    state = load_state()
    session_id = str(state.get("session_id") or DEFAULT_SESSION_ID)
    session_dir = get_session_dir(session_id)
    chars_dir = session_dir / "characters"
    alive_servants = set(state.get("alive_servants") or [])
    alive_masters = set(state.get("alive_masters") or [])
    dead_servants = set(state.get("dead_servants") or [])
    dead_masters = set(state.get("dead_masters") or [])
    present = set(state.get("present_entities") or [])
    body_status = state.get("body_status") or {}

    entities: list[dict[str, Any]] = []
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
            is_servant = bool(prof.get("class_name"))
            if cid in dead_servants or cid in dead_masters:
                vital = "已退场"
            elif cid in alive_servants or cid in alive_masters:
                vital = "存活"
            else:
                vital = "未明"
            entities.append({
                "char_id": cid,
                "true_name": str(prof.get("true_name") or cid),
                "class_name": prof.get("class_name"),
                "is_servant": is_servant,
                "vital": vital,
                "present": cid in present,
                "alignment": prof.get("alignment"),
                "attribute": prof.get("attribute"),
                "body_status": body_status.get(cid) or default_body_status(),
            })

    return {
        "phase": state.get("phase", "GENESIS"),
        "worldline": state.get("worldline", "fsn_fuyuki"),
        "glo_turn": state.get("glo_turn", 0),
        "glo_location": state.get("glo_location", ""),
        "glo_time": state.get("glo_time", ""),
        "command_seals": state.get("command_seals", 3),
        "seal_armed": bool(state.get("seal_armed", False)),
        "command_log": list(state.get("command_log") or []),
        "items": list(state.get("inventory") or state.get("items") or []),
        "entities": entities,
    }


@app.get("/events")
async def events():
    q: asyncio.Queue = asyncio.Queue()
    event_queues.append(q)

    async def event_generator():
        try:
            yield {
                "event": "connected",
                "data": json.dumps({"ok": True}, ensure_ascii=False),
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


@app.post("/api/test/vfx")
async def test_vfx(vfx_id: str = "artoria_excalibur", chant: str = ""):
    await broadcast_event("vfx", {"vfx_id": vfx_id, "chant": chant})
    return {"ok": True, "vfx_id": vfx_id}


@app.post("/api/test/seal_confirm")
async def test_seal_confirm(reason: str = "检测到你明确表达了使用令咒，但尚未点亮待命开关。", intent: str = "command", timeout_s: float = 30.0):
    asyncio.create_task(run_request_seal_confirm(reason=reason, intent=intent, timeout_s=timeout_s))
    return {"ok": True, "dispatched": True}


if os.path.exists(ASSET_DIR):
    app.mount("/asset", StaticFiles(directory=ASSET_DIR), name="asset")


@app.get("/")
async def call_INDEX_FILE():
    return FileResponse(INDEX_FILE, media_type="text/html")


if os.path.exists(WEB_DIR):
    app.mount("/", StaticFiles(directory=WEB_DIR), name="web")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765)
