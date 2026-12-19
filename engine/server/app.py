import asyncio #从没见过的呢...需要用来排等待序列
import json
import os
from pathlib import Path
from typing import Any
from pydantic import BaseModel
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sse_starlette.sse import EventSourceResponse
import uvicorn
from state_store import ROOT_DIR, ENGINE_DIR, load_state, save_state
from audio_selecor import match_bgm  # 注意和你实际文件名保持一致

WEB_DIR = os.path.join(ENGINE_DIR, "web")
INDEX_FILE = os.path.join(WEB_DIR, "index.html")
ASSET_DIR = os.path.join(ROOT_DIR, "asset")
app = FastAPI() #有种不明觉厉的感觉？ 不过这个其实是OOP实例呢，只不过是已经创建好的


class SealArmRequest(BaseModel):
    armed: bool
    intent: str | None = None


@app.get("/api/hud") #SATATE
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


# 前端初始化要拉的 /api/state
@app.get("/api/state")
async def get_state():
    return load_state()


if os.path.exists(ASSET_DIR):
    app.mount("/asset", StaticFiles(directory=ASSET_DIR), name="asset")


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


# 简易 SSE 订阅队列池（每个打开的网页标签页占一个队列）
event_queues: list[asyncio.Queue] = []

async def broadcast_event(event_name: str, data: dict):
    payload = {"event": event_name, "data": json.dumps(data, ensure_ascii=False)}
    for q in list(event_queues):
        await q.put(payload)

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
@app.get("/") #从后端唤起
async def call_INDEX_FILE():
    return FileResponse(INDEX_FILE, media_type="text/html")

if os.path.exists(WEB_DIR):
    app.mount("/", StaticFiles(directory=WEB_DIR), name="web") #这如果挂/web的话，会出现渲染不出的问题（只在/web找文件）



if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765)
