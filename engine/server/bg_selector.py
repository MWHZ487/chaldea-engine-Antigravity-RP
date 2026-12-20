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
        "tags": list(entry.get("tags") or []),
        "url": f"/asset/background/{rel}",
    }


def _tag_matches(entry_tag: str, req_tags: list[str]) -> bool:
    et = entry_tag.strip().lower()
    if not et:
        return False
    for rt in req_tags:
        if rt == et:
            return True
        if len(et) >= 2 and (et in rt or rt in et):
            return True
    return False


def _score_tags(entry: dict[str, Any], req_tags: list[str]) -> int | None:
    """
    计算背景变体与场景 tags 的命中分：
    - 若条目声明了 tag_groups（二维数组，如 [["结界","鲜血神殿"], ["教室","室内"]]），
      则每个分组至少命中 1 个词才允许选用，返回命中的分组数（否则返回 None 排除）；
    - 若条目声明了 tags + require_tag=True，则至少命中 1 个词才允许选用（否则返回 None 排除）；
    - 普通条目返回命中数（0 表示无特定变体加成）。
    """
    tag_groups = entry.get("tag_groups")
    if isinstance(tag_groups, list) and tag_groups:
        if not req_tags:
            return None
        matched_groups = 0
        for grp in tag_groups:
            if not isinstance(grp, list) or not grp:
                continue
            if any(_tag_matches(str(t), req_tags) for t in grp):
                matched_groups += 1
            else:
                return None
        return matched_groups

    entry_tags = [str(t).strip() for t in (entry.get("tags") or []) if str(t).strip()]
    # 按命中的请求标签去重计分，避免同义词表（如 "鲜血神殿" + "神殿"）重复刷分压过复合变体
    hits = (
        sum(1 for rt in req_tags if any(_tag_matches(et, [rt]) for et in entry_tags))
        if (entry_tags and req_tags)
        else 0
    )
    if entry.get("require_tag") is True and hits <= 0:
        return None
    return hits


def _scenario_match_rank(entry: dict[str, Any], scenario_id: str | None) -> int | None:
    """
    检查背景条目是否适用于当前剧本：
    - 条目声明了 scenario_id / scenarios 且命中当前剧本 -> 返回 2（专属优先）
    - 条目未限定剧本（跨世界观通用/共享） -> 返回 1
    - 条目限定了其他剧本 -> 返回 None（排除）
    """
    entry_sc = str(entry.get("scenario_id") or "").strip()
    entry_scs = [str(s).strip() for s in (entry.get("scenarios") or []) if str(s).strip()]
    if entry_sc:
        entry_scs.append(entry_sc)
    if not entry_scs:
        return 1
    if scenario_id and scenario_id in entry_scs:
        return 2
    return None


def get_bg_by_id(bg_id: str) -> dict[str, Any] | None:
    """按 bg_id 精确查找背景档案条目（仅返回磁盘真实存在的文件）。"""
    target = str(bg_id or "").strip()
    if not target:
        return None
    reg = load_bg_registry()
    for item in reg.get("backgrounds", []):
        if isinstance(item, dict) and str(item.get("id") or "") == target:
            if _entry_exists(item) is not None:
                return _format_bg(item)
    return None


def list_backgrounds(scenario_id: str | None = None, location_id: str | None = None) -> list[dict[str, Any]]:
    """返回指定剧本（或地点）下磁盘真实存在的轻量背景索引，供 AI 选图与前端查阅。"""
    reg = load_bg_registry()
    out: list[dict[str, Any]] = []
    for item in reg.get("backgrounds", []):
        if not isinstance(item, dict):
            continue
        if _scenario_match_rank(item, scenario_id) is None:
            continue
        if location_id and str(item.get("location_id") or "") != location_id:
            continue
        if _entry_exists(item) is None:
            continue
        out.append({
            "bg_id": str(item.get("id") or ""),
            "location_id": str(item.get("location_id") or ""),
            "time_slots": list(item.get("time_slots") or []),
            "hour_range": list(item["hour_range"]) if isinstance(item.get("hour_range"), list) else None,
            "tags": list(item.get("tags") or []),
            "default": bool(item.get("default", False)),
            "url": f"/asset/background/{str(item.get('file') or '').strip().replace(chr(92), '/').lstrip('/')}",
        })
    return out


def _hour_in_range(hour: int | None, hour_range: Any) -> bool:
    """检查小时（0–23）是否落在 hour_range=[start, end] 内（支持跨午夜区间，如 [19, 4]）。"""
    if hour is None or not isinstance(hour_range, list) or len(hour_range) != 2:
        return False
    try:
        start = int(hour_range[0]) % 24
        end = int(hour_range[1]) % 24
        h = int(hour) % 24
    except (TypeError, ValueError):
        return False
    if start <= end:
        return start <= h <= end
    return h >= start or h <= end


def match_bg(
    location_id: str,
    time_slot: str | None = None,
    scenario_id: str | None = None,
    tags: list[str] | None = None,
    hour: int | None = None,
    bg_id: str | None = None,
    world_flags: list[str] | None = None,
    weather: str | None = None,
) -> dict[str, Any] | None:
    """
    确定性匹配背景（四级优先级）：
    1) 显式 bg_id（事件绑定或 AI 点图）直接命中；
    2) 剧本专属 > 变体标签命中（scene.bg_tags + weather + world_flags） > 小时区间 hour_range > 粗时段 time_slots > default > 兜底图。
    带 require_tag=true 或 tag_groups 的特殊变体仅在标签命中时启用，绝不误剧透普通场景。
    """
    if bg_id:
        direct = get_bg_by_id(bg_id)
        if direct is not None:
            return direct

    if not location_id:
        return None

    merged_tags: list[str] = []
    for src in (tags or [], [weather] if weather else [], world_flags or []):
        for raw in src:
            t = str(raw or "").strip().lower()
            if t and t not in merged_tags:
                merged_tags.append(t)

    reg = load_bg_registry()
    scored: list[tuple[tuple[int, int, int, int, int, int], int, dict[str, Any]]] = []
    for idx, item in enumerate(reg.get("backgrounds", [])):
        if not isinstance(item, dict):
            continue
        if str(item.get("location_id") or "") != location_id:
            continue
        sc_rank = _scenario_match_rank(item, scenario_id)
        if sc_rank is None:
            continue
        tag_hits = _score_tags(item, merged_tags)
        if tag_hits is None:
            continue
        if _entry_exists(item) is None:
            continue

        slots = [str(s) for s in (item.get("time_slots") or [])]
        hr_hit = 1 if _hour_in_range(hour, item.get("hour_range")) else 0
        time_hit = 1 if (time_slot and time_slot in slots) else 0
        is_default = 1 if item.get("default") is True else 0
        is_open_slot = 1 if (not slots and not item.get("hour_range")) else 0
        # 评分维度：(剧本专属, 变体标签命中数, 小时区间精确命中, 粗时段命中, default标记, 不限时段)
        score = (sc_rank, tag_hits, hr_hit, time_hit, is_default, is_open_slot)
        scored.append((score, -idx, item))

    if not scored:
        return None

    scored.sort(key=lambda row: (row[0], row[1]), reverse=True)
    return _format_bg(scored[0][2])
