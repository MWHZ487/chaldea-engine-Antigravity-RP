#MUSIC
from collections import deque
import json
import os
import random
import time
from state_store import ROOT_DIR

ASSETS_DIR = os.path.join(ROOT_DIR, "asset")
AUDIO_SELECT_FILE = os.path.join(ASSETS_DIR, "audio", "audio_registry.json")

# 防抽搐与近期防重复状态（保存在内存中）
_last_track_id = None
_last_switch_time = 0.0
_recent_track_ids = deque(maxlen=6)
_last_pool_signature = frozenset()
MIN_SWITCH_INTERVAL = 8.0  # 不频繁切歌


def reset_audio_matcher_state():
    """清空选曲器记忆（供测试或重置跑团调用）。"""
    global _last_track_id, _last_switch_time, _last_pool_signature
    _last_track_id = None
    _last_switch_time = 0.0
    _recent_track_ids.clear()
    _last_pool_signature = frozenset()


def load_audio_registry():
    """读取完整的 audio_registry.json。"""
    if not os.path.exists(AUDIO_SELECT_FILE):
        return {"tags_enum": [], "playlists": {}, "bgm": [], "sfx": []}
    with open(AUDIO_SELECT_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def _format_track(track, fade_ms=1200):
    """对齐前端 audio_player.js crossfadeBgm() 的参数格式。"""
    return {
        "bgm_id": track["id"],
        "id": track["id"],
        "title": track.get("title", track["id"]),
        "playlist": track.get("playlist", ""),
        "file": track["file"],
        "url": f"/asset/audio/{track['file']}",
        "tags": track.get("tags", []),
        "priority": track.get("priority", 0),
        "volume": track.get("volume", 0.45),
        "loop": track.get("loop", True),
        "fade_ms": fade_ms,
    }


def match_bgm(tags, playlist=None, force=False, min_interval=MIN_SWITCH_INTERVAL, exclude_id=None, seed=None):
    """
    标签池内加权随机选曲（告别死锁单首高 priority 曲目）：
    1. 筛出命中任意标签的曲目，先取 max_hit 池；
    2. 若池长不足 3 且 max_hit >= 2，自动放宽纳入 hit_count >= max_hit - 1 的曲目；
       若仍不足 3，再补充同主播放列表内 hit_count >= 1 的曲目，确保池子充沛；
    3. 同池播放中且未 force/exclude_id 时不粗暴掐歌，返回 same_pool_kept 与最新 pool 供前端曲终自动随机下一首；
    4. 切歌时在 pool 中避开当前曲并降低近期播过曲目权重，按命中度加权随机抽取。
    """
    global _last_track_id, _last_switch_time, _last_pool_signature

    registry = load_audio_registry()
    bgm_list = registry.get("bgm", [])
    if not bgm_list:
        return None
    valid_tags = set(registry.get("tags_enum", []))
    target_tags = {str(t).strip() for t in (tags or []) if str(t).strip()}
    if valid_tags:
        target_tags &= valid_tags
    if not target_tags:
        return None

    scored = []
    for track in bgm_list:
        if playlist and track.get("playlist") != playlist:
            continue
        hit_count = len(target_tags & set(track.get("tags", [])))
        if hit_count <= 0:
            continue
        scored.append((hit_count, track))

    if not scored:
        return None

    max_hit = max(h for h, _ in scored)
    pool_scored = [(h, t) for h, t in scored if h == max_hit]
    if len(pool_scored) < 3 and max_hit >= 2:
        pool_scored = [(h, t) for h, t in scored if h >= max_hit - 1]
    if len(pool_scored) < 3:
        # 找到命中最多的主播放列表，把同播放列表下 hit_count >= 1 的曲目补入池子
        pl_counts = {}
        for h, t in pool_scored:
            pl = str(t.get("playlist") or "")
            if pl:
                pl_counts[pl] = pl_counts.get(pl, 0) + h
        if pl_counts:
            primary_pl = max(pl_counts.items(), key=lambda kv: kv[1])[0]
            seen_ids = {t["id"] for _, t in pool_scored}
            for h, t in scored:
                if t["id"] not in seen_ids and str(t.get("playlist") or "") == primary_pl:
                    pool_scored.append((h, t))
                    seen_ids.add(t["id"])
        if len(pool_scored) < 3:
            seen_ids = {t["id"] for _, t in pool_scored}
            for h, t in sorted(scored, key=lambda x: (x[0], x[1].get("priority", 0)), reverse=True):
                if t["id"] not in seen_ids:
                    pool_scored.append((h, t))
                    seen_ids.add(t["id"])
                if len(pool_scored) >= 3:
                    break

    pool_by_id = {t["id"]: t for _, t in pool_scored}
    pool_ids = frozenset(pool_by_id.keys())
    formatted_pool = [_format_track(t) for _, t in pool_scored]
    now = time.monotonic()

    if not force and not exclude_id and _last_track_id is not None and _last_track_id in pool_ids:
        _last_pool_signature = pool_ids
        cur_track = pool_by_id[_last_track_id]
        return {
            "switched": False,
            "reason": "same_pool_kept",
            "track": _format_track(cur_track),
            "pool": formatted_pool,
            "matched_tags": sorted(target_tags),
        }

    if _last_track_id is not None and not force and not exclude_id and (now - _last_switch_time) < min_interval:
        cur_track = pool_by_id.get(_last_track_id) or pool_scored[0][1]
        return {
            "switched": False,
            "reason": "cooldown",
            "track": _format_track(cur_track),
            "pool": formatted_pool,
            "matched_tags": sorted(target_tags),
        }

    blocked = set()
    if exclude_id:
        blocked.add(str(exclude_id))
    if _last_track_id and len(pool_scored) >= 2:
        blocked.add(_last_track_id)

    pick_candidates = [(h, t) for h, t in pool_scored if t["id"] not in blocked]
    if not pick_candidates:
        pick_candidates = list(pool_scored)

    rng = random.Random(seed) if seed is not None else random.SystemRandom()
    weights = [
        (float(h) ** 1.35) * (0.18 if t["id"] in _recent_track_ids else 1.0)
        for h, t in pick_candidates
    ]
    chosen = rng.choices([t for _, t in pick_candidates], weights=weights, k=1)[0]
    track_id = chosen["id"]

    _last_track_id = track_id
    _last_switch_time = now
    _last_pool_signature = pool_ids
    _recent_track_ids.append(track_id)
    return {
        "switched": True,
        "reason": "matched_random",
        "track": _format_track(chosen),
        "pool": formatted_pool,
        "matched_tags": sorted(target_tags),
    }