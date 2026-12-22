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
import io
import json
import logging
import os
import re
import tempfile
import uuid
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
_VALID_CG_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
_ALLOWED_CG_EXTS = {".png", ".jpg", ".jpeg", ".webp"}
_MAX_CG_BYTES = 25 * 1024 * 1024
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
    characters = list(cg_request.get("characters") or [])
    if not characters:
        characters = [str(c) for c in (state.get("present_entities") or []) if c][:4]
    body_map = state.get("body_status") or {}

    parts: list[str] = []

    # 1 & 2. 外貌原貌（兼容预设 base_body 与自建角色 appearance / master_meta.appearance）+ 实时战损覆写
    for cid in characters:
        prof = _load_profile_for_cg(cid, sid)
        name = prof.get("true_name") or cid
        base_body = prof.get("base_body") or {}
        m_meta = prof.get("master_meta") if isinstance(prof.get("master_meta"), dict) else {}
        physique = str(base_body.get("physique") or "").strip()
        attire = str(base_body.get("default_attire") or "").strip()
        feats = ", ".join(str(x) for x in (base_body.get("body_features") or []) if x)
        custom_app = str(prof.get("appearance") or m_meta.get("appearance") or "").strip()

        char_desc = f"[Character: {name}]"
        if physique:
            char_desc += f" Physique: {physique}."
        if attire:
            char_desc += f" Default attire: {attire}."
        if feats:
            char_desc += f" Key features: {feats}."
        if custom_app:
            char_desc += f" Appearance details: {custom_app[:240]}."

        # 实时 7 部位战损覆写
        bs = body_map.get(cid) or {}
        damaged = [f"{k}: {v}" for k, v in bs.items() if v and v != "完好"]
        if damaged:
            char_desc += f" Current battle damage/condition override: {'; '.join(damaged)}."
        parts.append(char_desc)

    # 3. 场景、光线、构图、动作与氛围
    loc_id = str(cg_request.get("location_id") or state.get("glo_location") or "").strip()
    loc_hint = ((locations or {}).get(loc_id) or {}).get("visual_hint") or loc_id
    time_slot = str(cg_request.get("time_slot") or state.get("glo_time") or "").strip()
    comp = str(cg_request.get("composition") or cg_request.get("camera") or "").strip()
    action = str(cg_request.get("action") or cg_request.get("scene_beat") or "").strip()
    mood = str(cg_request.get("mood") or "").strip()
    extra = str(cg_request.get("prompt_extra") or "").strip()
    parts.append(f"[Scene] Location: {loc_hint}. Time/Lighting: {time_slot}.")
    if action:
        parts.append(f"[Action] {action}.")
    if comp:
        parts.append(f"[Composition] {comp}.")
    if mood:
        parts.append(f"[Mood] {mood}.")
    if extra:
        parts.append(f"[Extra] {extra}.")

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
    worldline: str = "",
) -> dict[str, Any] | None:
    """执行单次异步生图任务；失败时仅记日志不抛异常。"""
    cg_id = str(cg_request.get("cg_id") or f"turn_{turn_no:03d}_cg").strip()
    cg_id = "".join(ch for ch in cg_id if ch.isalnum() or ch in ("_", "-"))
    out_path = CG_DIR / f"{cg_id}.png"
    prompt = build_cg_prompt(cg_request, state, locations=locations)
    gen = generator_fn or default_nano_generate
    wl = str(worldline or state.get("worldline") or "").strip()

    try:
        await gen(prompt, out_path)
        entry = {
            "cg_id": cg_id,
            "turn_no": turn_no,
            "title": cg_request.get("title") or cg_request.get("mood") or cg_id,
            "characters": list(cg_request.get("characters") or []),
            "worldline": wl,
            "url": f"/asset/cg/{cg_id}.png",
        }
        append_cg_index(entry)
        if broadcast_fn is not None:
            await broadcast_fn("cg_ready", entry)
        return entry
    except Exception as exc:
        logger.warning("[CGWorker] 生图失败（已静默兜底，不回滚回合）cg_id=%s err=%s", cg_id, exc)
        return None


def sanitize_cg_id(raw_id: str) -> str:
    cid = str(raw_id or "").strip()
    if not _VALID_CG_ID_RE.match(cid):
        raise ValueError(f"非法 cg_id（仅允许 1–80 位字母/数字/_/-）：{cid!r}")
    return cid


def has_server_cg_backend() -> bool:
    return bool(os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY"))


def resolve_cg_mode(
    requested_mode: str | None = None,
    has_custom_generator: bool = False,
) -> str:
    """
    决定本轮生图走哪条链路（全宿主通用）：
    - "server"：后端静默调 google.genai 或自定义 generator_fn（需 API Key）
    - "external"：后端只返回 4 层防穿帮 prompt（cg_job），交由当前 LLM 宿主
      （Antigravity Nano Banana / GPT Image / Qwen Image 等 Plan 额度工具）并发出图，
      完成后再调 publish_cg_asset 落盘并广播 SSE cg_ready。
    """
    if has_custom_generator:
        return "server"
    env_mode = (os.getenv("CHALDEA_CG_MODE") or "external").strip().lower()
    req_mode = (requested_mode or "").strip().lower()
    if req_mode in ("external", "server"):
        return req_mode
    if env_mode == "server":
        return "server"
    return "external"


def build_external_cg_job(
    cg_request: dict[str, Any],
    turn_no: int,
    state: dict[str, Any],
    locations: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    raw_id = str(cg_request.get("cg_id") or "").strip()
    cg_id = sanitize_cg_id(raw_id) if raw_id else f"turn_{int(turn_no):03d}_{uuid.uuid4().hex[:6]}"
    chars = list(cg_request.get("characters") or [])
    if not chars:
        chars = [str(c) for c in (state.get("present_entities") or []) if c][:4]
    return {
        "mode": "external",
        "cg_id": cg_id,
        "turn_no": int(turn_no),
        "title": cg_request.get("title") or cg_request.get("mood") or cg_id,
        "characters": chars,
        "worldline": str(state.get("worldline") or ""),
        "aspect_ratio": str(cg_request.get("aspect_ratio") or "16:9"),
        "target_path": f"asset/cg/{cg_id}.png",
        "publish_endpoint": "/api/mcp/publish_cg",
        "prompt": build_cg_prompt(cg_request, state, locations=locations),
        "host_instructions": (
            "【宿主原生生图指令】正文已先行推给舞台。请立即调用当前模型宿主自带的原生生图能力"
            "（如 Antigravity 的 image-generator 子代理 / Nano Banana、GPT Image 或其他宿主内置生图工具），"
            "严格按 prompt 与 aspect_ratio 异步出图，严禁改走本地 ComfyUI/Krea2 工作流；"
            f"出图后立即调用 publish_cg(cg_id='{cg_id}', turn_no={int(turn_no)}, title=..., characters=..., source_path=...) 落盘并推送舞台。"
            "若当前宿主或模型不具备生图能力、无额度或生图失败，请直接静默跳过 publish_cg，绝不报错、不输出伪造图片链接、不中断跑团叙事。"
        ),
    }


def _to_png_bytes(raw_bytes: bytes) -> bytes:
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return raw_bytes
    try:
        from PIL import Image  # type: ignore
        with Image.open(io.BytesIO(raw_bytes)) as im:
            buf = io.BytesIO()
            im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB").save(buf, format="PNG")
            return buf.getvalue()
    except Exception:
        # 无 Pillow 或非图像校验场景保持原字节（调用方负责传合法图片）
        return raw_bytes


def _atomic_write_bytes(target: Path, data: bytes) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise


async def publish_cg_asset(
    cg_id: str,
    turn_no: int = 0,
    title: str = "",
    characters: list[str] | None = None,
    broadcast_fn: BroadcastFn | None = None,
    source_path: str | None = None,
    image_base64: str | None = None,
    worldline: str = "",
) -> dict[str, Any]:
    """
    通用外部出图落盘与广播接口（适配 Antigravity / GPT / Qwen 等任意多模态宿主）。
    支持三种交接方式（三选一）：
    1. 传 source_path（宿主生图工具把图片保存到了本地临时/产物路径）
    2. 传 image_base64（宿主生图工具直接返回 base64 或 data URI）
    3. 两者皆空（宿主已直接写入 asset/cg/{cg_id}.png）
    """
    clean_id = sanitize_cg_id(cg_id)
    out_path = CG_DIR / f"{clean_id}.png"

    if source_path and image_base64:
        raise ValueError("source_path 与 image_base64 只能传其中一个")

    if image_base64:
        b64 = image_base64.strip()
        if "," in b64 and b64.lower().startswith("data:image/"):
            b64 = b64.split(",", 1)[1]
        raw = base64.b64decode(b64, validate=True)
        if len(raw) > _MAX_CG_BYTES:
            raise ValueError("CG 图片超过 25 MB 上限")
        _atomic_write_bytes(out_path, _to_png_bytes(raw))
    elif source_path:
        src = Path(source_path)
        if not src.is_file():
            raise FileNotFoundError(f"source_path 不存在：{src}")
        if src.suffix.lower() not in _ALLOWED_CG_EXTS:
            raise ValueError(f"不支持的图片格式：{src.suffix}")
        raw = src.read_bytes()
        if len(raw) > _MAX_CG_BYTES:
            raise ValueError("CG 图片超过 25 MB 上限")
        _atomic_write_bytes(out_path, _to_png_bytes(raw))
    else:
        if not out_path.is_file():
            raise FileNotFoundError(f"未传图片源，且目标文件尚不存在：asset/cg/{clean_id}.png")

    entry = {
        "cg_id": clean_id,
        "turn_no": int(turn_no),
        "title": title or clean_id,
        "characters": list(characters or []),
        "worldline": str(worldline or "").strip(),
        "url": f"/asset/cg/{clean_id}.png",
    }
    append_cg_index(entry)
    if broadcast_fn is not None:
        await broadcast_fn("cg_ready", entry)
    return {"ok": True, **entry}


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
