"""
Chaldea Engine · 本地默认背景标签匹配器
按「location_id + glo_time（地点 + 时段）」优先匹配；
若缺该时段图，自动回退至同地点默认背景。仅返回磁盘真实存在的文件 URL，绝不编造路径。
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from state_store import ASSET_DIR

BG_DIR = Path(ASSET_DIR) / "background"
BG_REGISTRY_FILE = BG_DIR / "bg_registry.json"


def load_bg_registry() -> dict[str, Any]:
    if not BG_REGISTRY_FILE.is_file():
        return {"backgrounds": []}
    try:
        data = json.loads(BG_REGISTRY_FILE.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("backgrounds"), list):
            return data
    except Exception:
        pass
    return {"backgrounds": []}


def _entry_exists(entry: dict[str, Any]) -> Path | None:
    rel = str(entry.get("file") or "").strip().replace("\\", "/").lstrip("/")
    if not rel or ".." in rel.split("/"):
        return None
    full = (BG_DIR / rel).resolve()
    try:
        full.relative_to(BG_DIR.resolve())
    except ValueError:
        return None
    return full if full.is_file() else None


def _format_bg(entry: dict[str, Any]) -> dict[str, Any]:
    rel = str(entry.get("file") or "").strip().replace("\\", "/").lstrip("/")
    return {
        "bg_id": str(entry.get("id") or rel),
        "location_id": str(entry.get("location_id") or ""),
        "time_slots": list(entry.get("time_slots") or []),
        "url": f"/asset/background/{rel}",
    }


def match_bg(location_id: str, time_slot: str | None = None) -> dict[str, Any] | None:
    """
    确定性匹配默认背景：
    1) location_id + time_slot 精确命中
    2) 同 location_id 下 default=true 或未限制 time_slots 的默认图
    3) 同 location_id 下首张磁盘真实存在的图
    """
    if not location_id:
        return None

    reg = load_bg_registry()
    candidates = [
        item for item in reg.get("backgrounds", [])
        if isinstance(item, dict)
        and str(item.get("location_id") or "") == location_id
        and _entry_exists(item) is not None
    ]
    if not candidates:
        return None

    # 1. 地点 + 时段优先
    if time_slot:
        for item in candidates:
            slots = [str(s) for s in (item.get("time_slots") or [])]
            if time_slot in slots:
                return _format_bg(item)

    # 2. 同地点默认背景（default=true 或空 time_slots）
    for item in candidates:
        if item.get("default") is True:
            return _format_bg(item)
    for item in candidates:
        if not item.get("time_slots"):
            return _format_bg(item)

    # 3. 兜底返回同地点第一张真实存在图片
    return _format_bg(candidates[0])
