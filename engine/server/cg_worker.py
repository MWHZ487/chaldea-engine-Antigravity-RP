"""
Chaldea Engine · 后台异步 Nano 生 CG 工作器（V0.1）
严格实现 Live CG Protocol：
- 正文先行，绝不阻塞 commit_turn
- 4 层防穿帮提示词拼装（base_body + body_status 非完好覆写 + location/time/构图 + 画风锚定禁水印）
- 后台异步调 google.genai 生图 -> 落地 asset/cg/{cg_id}.png -> 原子更新 asset/cg/index.json -> SSE 广播 cg_ready
- 任何异常/超时仅记录日志，绝不弹窗或回滚已提交回合
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
from pathlib import Path
from typing import Any, Awaitable, Callable

from state_store import (
    ASSET_DIR,
    DEFAULT_SESSION_ID,
    atomic_write_json,
    get_session_dir,
)

logger = logging.getLogger("chaldea.cg_worker")

CG_DIR = Path(ASSET_DIR) / "cg"
CG_INDEX_FILE = CG_DIR / "index.json"
STYLE_ANCHOR = (
    "Type-Moon / Fate visual novel galgame event CG, cinematic dramatic lighting, "
    "rich painterly anime illustration, sharp focal composition, high detail. "
    "Strictly NO text, NO watermark, NO logo, NO UI frame, NO speech bubble."
)

BroadcastFn = Callable[[str, dict[str, Any]], Awaitable[None]]
GeneratorFn = Callable[[str, Path], Awaitable[None]]


def _load_profile_for_cg(char_id: str, session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any]:
    path = get_session_dir(session_id) / "characters" / char_id / "profile.json"
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def build_cg_prompt(
    cg_request: dict[str, Any],
    state: dict[str, Any],
    locations: dict[str, dict[str, Any]] | None = None,
) -> str:
    """4 层防穿帮提示词拼装（由 Python 独占完成，避免 AI 漏写战损或画错发色/礼装）。"""
    sid = state.get("session_id") or DEFAULT_SESSION_ID
    characters = cg_request.get("characters") or []
    body_map = state.get("body_status") or {}

    parts: list[str] = []

    # 1 & 2. 外貌原貌 + 实时战损覆写
    for cid in characters:
        prof = _load_profile_for_cg(cid, sid)
        name = prof.get("true_name") or cid
        base_body = prof.get("base_body") or {}
        physique = base_body.get("physique", "")
        attire = base_body.get("default_attire", "")
        feats = ", ".join(base_body.get("body_features") or [])

        char_desc = f"[Character: {name}]"
        if physique:
            char_desc += f" Physique: {physique}."
        if attire:
            char_desc += f" Default attire: {attire}."
        if feats:
            char_desc += f" Key features: {feats}."

        # 实时 7 部位战损覆写
        bs = body_map.get(cid) or {}
        damaged = [f"{k}: {v}" for k, v in bs.items() if v and v != "完好"]
        if damaged:
            char_desc += f" Current battle damage/condition override: {'; '.join(damaged)}."
        parts.append(char_desc)

    # 3. 场景、光线、构图与氛围
    loc_id = cg_request.get("location_id") or ""
    loc_hint = ((locations or {}).get(loc_id) or {}).get("visual_hint") or loc_id
    time_slot = cg_request.get("time_slot") or state.get("glo_time") or ""
    comp = cg_request.get("composition") or ""
    mood = cg_request.get("mood") or ""
    parts.append(f"[Scene] Location: {loc_hint}. Time/Lighting: {time_slot}.")
    if comp:
        parts.append(f"[Composition] {comp}.")
    if mood:
        parts.append(f"[Mood] {mood}.")

    # 4. 画风锚定（禁文字水印/UI 边框）
    parts.append(f"[Style] {STYLE_ANCHOR}")
    return "\n".join(parts)


def append_cg_index(entry: dict[str, Any]) -> None:
    CG_DIR.mkdir(parents=True, exist_ok=True)
    items: list[dict[str, Any]] = []
    if CG_INDEX_FILE.is_file():
        try:
            loaded = json.loads(CG_INDEX_FILE.read_text(encoding="utf-8"))
            if isinstance(loaded, list):
                items = loaded
        except Exception:
            items = []
    items = [x for x in items if x.get("cg_id") != entry.get("cg_id")]
    items.append(entry)
    atomic_write_json(CG_INDEX_FILE, items)


async def default_nano_generate(prompt: str, out_path: Path) -> None:
    """
    调用 google.genai（Nano / Imagen）生图并写入 out_path。
    未配置 GEMINI_API_KEY 或网络不可用时抛异常，由外层静默兜底记日志。
    """
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise RuntimeError("未检测到 GEMINI_API_KEY / GOOGLE_API_KEY，跳过实际云端生图")

    from google import genai  # type: ignore

    def _call() -> bytes:
        client = genai.Client(api_key=api_key)
        model_name = os.getenv("CHALDEA_CG_MODEL", "imagen-3.0-generate-002")
        resp = client.models.generate_images(
            model=model_name,
            prompt=prompt,
            config={"number_of_images": 1, "output_mime_type": "image/png"},
        )
        img = resp.generated_images[0].image
        if hasattr(img, "image_bytes") and img.image_bytes:
            return img.image_bytes
        if hasattr(img, "b64_json") and img.b64_json:
            return base64.b64decode(img.b64_json)
        raise RuntimeError("生图响应未返回图片字节")

    data = await asyncio.to_thread(_call)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(data)


async def run_cg_job(
    cg_request: dict[str, Any],
    turn_no: int,
    state: dict[str, Any],
    broadcast_fn: BroadcastFn | None = None,
    locations: dict[str, dict[str, Any]] | None = None,
    generator_fn: GeneratorFn | None = None,
) -> dict[str, Any] | None:
    """执行单次异步生图任务；失败时仅记日志不抛异常。"""
    cg_id = str(cg_request.get("cg_id") or f"turn_{turn_no:03d}_cg").strip()
    cg_id = "".join(ch for ch in cg_id if ch.isalnum() or ch in ("_", "-"))
    out_path = CG_DIR / f"{cg_id}.png"
    prompt = build_cg_prompt(cg_request, state, locations=locations)
    gen = generator_fn or default_nano_generate

    try:
        await gen(prompt, out_path)
        entry = {
            "cg_id": cg_id,
            "turn_no": turn_no,
            "title": cg_request.get("title") or cg_request.get("mood") or cg_id,
            "characters": list(cg_request.get("characters") or []),
            "url": f"/asset/cg/{cg_id}.png",
        }
        append_cg_index(entry)
        if broadcast_fn is not None:
            await broadcast_fn("cg_ready", entry)
        return entry
    except Exception as exc:
        logger.warning("[CGWorker] 生图失败（已静默兜底，不回滚回合）cg_id=%s err=%s", cg_id, exc)
        return None


def enqueue_cg_task(
    cg_request: dict[str, Any],
    turn_no: int,
    state: dict[str, Any],
    broadcast_fn: BroadcastFn | None = None,
    locations: dict[str, dict[str, Any]] | None = None,
    generator_fn: GeneratorFn | None = None,
) -> asyncio.Task:
    """将生图任务扔进后台 asyncio 队列，commit_turn 立即继续返回回执。"""
    return asyncio.create_task(
        run_cg_job(
            cg_request=cg_request,
            turn_no=turn_no,
            state=state,
            broadcast_fn=broadcast_fn,
            locations=locations,
            generator_fn=generator_fn,
        )
    )
