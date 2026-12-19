#MUSIC
import os
import json
from state_store import ROOT_DIR
import time

ASSETS_DIR = os.path.join(ROOT_DIR, "asset")
AUDIO_SELECT_FILE = os.path.join(ASSETS_DIR, "audio", "audio_registry.json")

# 防抽搐状态（保存在内存中）
_last_track_id = None
_last_switch_time = 0.0
MIN_SWITCH_INTERVAL = 8.0 #不频繁切歌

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


def match_bgm(tags, playlist=None, force=False, min_interval=MIN_SWITCH_INTERVAL):
    """
    选曲优先级：
    1. 命中标签数降序
    2. priority 降序
    防抽搐：同曲不切、冷却未满不切（force=True 可强制切换）
    """
    global _last_track_id, _last_switch_time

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
    best_track = None
    best_score = (0, float("-inf"))

    for track in bgm_list:
        if playlist and track.get("playlist") != playlist:
            continue
        hit_count = len(target_tags & set(track.get("tags", [])))
        if hit_count == 0:
            continue
        score = (hit_count, track.get("priority", 0))
        if score > best_score:
            best_score = score
            best_track = track

    if best_track is None:
        return None

    track_id = best_track["id"]
    now = time.monotonic()

    if track_id == _last_track_id and not force:
        return {"switched": False, "reason": "same_track", "track": _format_track(best_track)}
    if _last_track_id is not None and not force and (now - _last_switch_time) < min_interval:
        return {"switched": False, "reason": "cooldown", "track": _format_track(best_track)}

    _last_track_id = track_id
    _last_switch_time = now
    return {"switched": True, "reason": "matched", "track": _format_track(best_track)}











# print("当前查找路径:", AUDIO_SELECT_FILE)
# print("文件是否存在:", os.path.exists(AUDIO_SELECT_FILE))
# print("读到的 BGM 数量:", len(load_audio_registry().get("bgm", [])))
# if __name__ == "__main__":
#     # 直接运行测一把
#     print("测试 1（深夜/神秘/冬木）:", match_bgm(["深夜", "神秘", "冬木"]))
#     print("测试 2（冷却内切决战）:", match_bgm(["决战", "史诗"]))
#     print("测试 3（force 强制切决战）:", match_bgm(["决战", "史诗"], force=True))