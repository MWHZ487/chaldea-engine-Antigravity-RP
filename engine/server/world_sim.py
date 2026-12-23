"""
Chaldea Engine · 世界线暗箱推演、时间轴事件树与两层惰性显影（V0.3 Phase 1）

核心架构（按用户拍板方案）：
1. 独立局内目录：
   - data/sessions/{session_id}/world_shadow.json      Python 独占黑箱索引
   - data/sessions/{session_id}/npc_chronicle/*.jsonl  AI 幕后推演结果的独立归档（按角色/回合）
2. 活动系数（activity_weight）：
   - activity_weight == 0：永不进入随机点名池，仅由 timeline_events.json 剧本事件触发。
   - activity_weight > 0 ：每次 time_advance 推进时段时，Python 按权重随机点名 1–2 名非在场存活角色，
     写入 pending_shadow_jobs，下一回合开头顺手交给 AI 按人设轻推演并落盘（兼容 Antigravity/GPT/千问）。
3. 时间轴事件树与 4 档缺失降级：
   - 支持指定角色 ID 与职阶/职责槽位（slot:），按 SKIP / DROP_OPTIONAL / SUBSTITUTE / MUTATE 确定性裁决；
     核心缺席无替补则标为 invalidated、累加偏离度并释放关联角色进入沙盒。
4. 防信息轰炸与冷热分层不硬删：
   - 记录状态流转 active -> revealed / merged / faded（普通痕迹 >= 8 时段转 faded，permanent 持久生效）。
   - 同地点同类轻量痕迹自动归并（merged + multi_incident）；同地/同人新事件自动联动升温（related_fact_ids）。
   - get_scene_brief 硬限流单轮 Top 2 表层（surface）痕迹；深层（deep）线索须玩家主动勘查 inspect_scene 才解锁。
5. 偏离度脱敏：
   - divergence_index（0–100）仅存 world_shadow.json；对外仅同步定性档位词 divergence_band。
"""

from __future__ import annotations

import json
import os
import random
import shutil
import stat
import uuid
from pathlib import Path
from typing import Any

from clash_engine import simulate_offscreen_clash
from plot_anchor import apply_death
from scenario_sdk import (
    materialize_servant_into_session,
    normalize_class_name,
    normalize_worldline_mode,
    resolve_due_pending_summons,
)
from lore_loader import _bond_stage_index, find_active_special_ties, load_scenario_meta, load_session_timeline, suggest_worldbook_topics
from state_store import (
    DEFAULT_SESSION_ID,
    HOURS_PER_SHADOW_TICK,
    SLOT_DEFAULT_HOUR,
    advance_day_and_hour,
    advance_day_and_slot,
    append_npc_chronicle,
    event_window_to_abs_hour,
    format_hour,
    get_npc_chronicle_dir,
    get_session_dir,
    hour_to_absolute_index,
    hour_to_time_slot,
    load_world_shadow,
    save_state,
    save_world_shadow,
    slot_to_absolute_index,
)
from timeline_prep import (
    DEFAULT_LOOKAHEAD_HOURS,
    check_preparing_disruption,
    clear_preparing_record,
    collect_preparing_busy_actors,
    scan_and_stage_preparing_events,
)

LOOKAHEAD_PREP_ENABLED = True

DIVERGENCE_BAND_LABELS: dict[str, str] = {
    "CONVERGENCE": "收束",
    "DRIFT": "偏离",
    "SINGULARITY": "特异化",
    "PRUNING_ALERT": "剪定警戒",
}

LIGHT_MERGEABLE_ENCOUNTERS = frozenset({"skirmish_withdraw", "patrol_trace", "scout_trace"})
NORMAL_FADE_SLOTS = 8  # 普通非永久痕迹经过 8 个时段（2 天）自然转 faded（冷态归档，不物理删除）

# 基地锚定与禁区隔离常数
RESTRICTED_LOCATION_TAGS = frozenset({"grail_site", "restricted", "restricted_area"})
ACTIVE_ENCOUNTER_TAGS = frozenset({"battlefield", "urban", "bridge", "leyline", "commercial"})
VALID_ROAM_MODES = frozenset({"bound", "tethered", "roamer"})
BOUND_RETURN_SLOTS = 1       # bound（死守型）离巢后 1 个空闲时段即静默归位
TETHERED_RETURN_SLOTS = 2    # tethered / 低活跃(<=0.4) 离巢后 2 个空闲时段静默回巢


def _is_restricted_location(loc_id: str, locations: dict[str, dict[str, Any]]) -> bool:
    tags = {str(t).strip().lower() for t in ((locations.get(loc_id) or {}).get("tags") or [])}
    return bool(tags & RESTRICTED_LOCATION_TAGS)


def _resolve_actor_anchor(
    cid: str,
    prof: dict[str, Any],
    tl_anchors: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    weight: float,
) -> tuple[str | None, list[str], str]:
    """解析角色的基地锚定（timeline_events.json.actor_anchors 优先，角色 profile.json 兜底）。"""
    raw = tl_anchors.get(cid) if isinstance(tl_anchors.get(cid), dict) else {}
    raw_hb = raw.get("home_base") or prof.get("home_base")
    hb = str(raw_hb).strip() if raw_hb else None
    if hb and locations and hb not in locations:
        hb = None

    raw_patrol = raw.get("patrol_zone") if "patrol_zone" in raw else prof.get("patrol_zone")
    patrol: list[str] = []
    if isinstance(raw_patrol, list):
        for loc in raw_patrol:
            lid = str(loc or "").strip()
            if lid and (not locations or lid in locations) and lid not in patrol:
                patrol.append(lid)
    if hb and hb not in patrol:
        patrol.insert(0, hb)

    raw_mode = str(raw.get("roam_mode") or prof.get("roam_mode") or "").strip().lower()
    if raw_mode in VALID_ROAM_MODES:
        mode = raw_mode
    elif weight <= 0.0:
        mode = "bound"
    elif weight <= 0.4 and hb:
        mode = "tethered"
    else:
        mode = "roamer"
    return hb, patrol, mode


def _choose_candidate_locations(
    cid: str,
    meta: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    loc_ids: list[str],
    actors: dict[str, dict[str, Any]],
    alive_set: set[str],
    present_set: set[str],
    rng: random.Random,
) -> tuple[list[str], str | None]:
    """
    基于基地锚定（home_base / patrol_zone / roam_mode）与禁区过滤生成 1–3 个合理候选地点：
    - 非本势力角色绝不刷进 grail_site / restricted / restricted_area 禁区；
    - bound 死守老巢；
    - tethered 优先在基地+活动圈内活动，若离巢则把 home_base 强制排进第 1 候选；
    - roamer 优先巡逻圈与热点战场/有他人在场的节点，避免大地图碰面稀释。
    """
    cur_loc = str(meta.get("location_id") or (loc_ids[0] if loc_ids else ""))
    base_lost = bool(meta.get("base_lost", False))
    raw_hb = meta.get("home_base")
    home_base = str(raw_hb) if (raw_hb and not base_lost and (not locations or raw_hb in locations)) else None
    patrol = [str(l) for l in (meta.get("patrol_zone") or []) if not locations or l in locations]
    mode = "roamer" if base_lost else str(meta.get("roam_mode") or "roamer")
    if mode not in VALID_ROAM_MODES:
        mode = "roamer"

    own_whitelist = set(patrol)
    if home_base:
        own_whitelist.add(home_base)
    if cur_loc:
        own_whitelist.add(cur_loc)

    # 若为非玩家角色，过滤掉未暴露的玩家安全屋/当前落脚点（严禁暗箱开上帝视角堵门）
    player_protected_locs: set[str] = set()
    is_npc = not bool(meta.get("is_player"))
    if is_npc:
        for om in actors.values():
            if isinstance(om, dict) and om.get("is_player"):
                for pk in ("home_base", "location_id"):
                    pl = str(om.get(pk) or "").strip()
                    if pl and pl not in own_whitelist:
                        player_protected_locs.add(pl)

    def _npc_can_target(lid: str) -> bool:
        if not is_npc or lid not in player_protected_locs:
            return True
        return lid in own_whitelist or bool(meta.get("_known_player_locs") and lid in meta["_known_player_locs"])

    allowed_pool = [
        l for l in loc_ids
        if ((not _is_restricted_location(l, locations)) or (l in own_whitelist))
        and _npc_can_target(l)
    ] or [l for l in loc_ids if _npc_can_target(l)] or list(loc_ids)

    candidates: list[str] = []

    def _add(lid: str | None) -> None:
        if lid and lid not in candidates and (not locations or lid in locations):
            candidates.append(lid)

    return_home_hint: str | None = None

    if mode == "bound" and home_base:
        _add(home_base)
        if cur_loc != home_base:
            return_home_hint = home_base
            _add(cur_loc)
        return candidates[:3], return_home_hint

    if mode == "tethered" and home_base:
        if cur_loc != home_base:
            # 离巢状态：强回巢引力，home_base 强制排第 1 位
            return_home_hint = home_base
            _add(home_base)
            _add(cur_loc)
            patrol_other = [l for l in patrol if l not in candidates]
            rng.shuffle(patrol_other)
            if patrol_other:
                _add(patrol_other[0])
            return candidates[:3], return_home_hint

        # 驻巢状态：~75% 在基地+巡逻圈内活动，~25% 越界外出侦察
        _add(cur_loc)
        patrol_other = [l for l in patrol if l != cur_loc]
        rng.shuffle(patrol_other)
        outside = [l for l in allowed_pool if l not in own_whitelist]
        rng.shuffle(outside)

        if rng.random() < 0.75 and patrol_other:
            for p in patrol_other[:2]:
                _add(p)
            if len(candidates) < 3 and outside:
                _add(outside[0])
        else:
            if patrol_other:
                _add(patrol_other[0])
            if outside:
                _add(outside[0])
            if len(candidates) < 3 and len(outside) > 1:
                _add(outside[1])
        return candidates[:3], None

    # roamer 游击巡逻型：优先巡逻圈 + 热点/他人在场节点
    _add(cur_loc)
    patrol_other = [l for l in patrol if l != cur_loc]
    rng.shuffle(patrol_other)
    if patrol_other:
        _add(patrol_other[0])

    # 统计当前非在场活跃 NPC 所在非禁区地点，适度提升大地图有效交锋概率
    occupied_locs = {
        str(ometa.get("location_id") or "")
        for oid, ometa in actors.items()
        if oid != cid
        and oid in alive_set
        and not ometa.get("is_player")
        and oid not in present_set
        and ometa.get("location_id") in allowed_pool
    }
    hot_pool = [
        l for l in allowed_pool
        if l not in candidates and (
            l in occupied_locs
            or bool({str(t).lower() for t in ((locations.get(l) or {}).get("tags") or [])} & ACTIVE_ENCOUNTER_TAGS)
        )
    ]
    cold_pool = [l for l in allowed_pool if l not in candidates and l not in hot_pool]
    rng.shuffle(hot_pool)
    rng.shuffle(cold_pool)

    # 70% 从热点/巡逻圈补充，30% 全城随机漫游
    if hot_pool and rng.random() < 0.7:
        _add(hot_pool.pop(0))
    for pool in (patrol_other[1:], hot_pool, cold_pool):
        for loc in pool:
            if len(candidates) >= 3:
                break
            _add(loc)
        if len(candidates) >= 3:
            break

    return candidates[:3], None


def compute_divergence_band(index: int, difficulty: str = "STANDARD") -> str:
    val = max(0, min(100, int(index)))
    if val <= 25:
        return "CONVERGENCE"
    if val <= 55:
        return "DRIFT"
    if val <= 80:
        return "SINGULARITY"
    return "PRUNING_ALERT"


def freshness_stage(age_slots: int, permanent: bool = False) -> str:
    if age_slots <= 0:
        return "fresh"
    if age_slots <= 2:
        return "settling"
    if age_slots < NORMAL_FADE_SLOTS or permanent:
        return "coverup"
    return "faded"


def _clean_dir(path: Path) -> None:
    if path.exists():
        def _onexc(fn, p, _err):
            os.chmod(p, stat.S_IWRITE | stat.S_IREAD)
            fn(p)
        shutil.rmtree(path, onexc=_onexc)
    path.mkdir(parents=True, exist_ok=True)


def _read_session_char_profile(char_id: str, session_id: str) -> dict[str, Any]:
    path = get_session_dir(session_id) / "characters" / char_id / "profile.json"
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


VALID_GOAL_STAGES = frozenset({"observing", "preparing", "executing", "pivoting"})
DERAILED_ROSTER_STATUSES = frozenset({
    "DISPLACED",
    "OVERSEER_ONLY",
    "OVERSEER_AIDE",
    "SURVIVED_ENFORCER",
    "DORMANT_OBSERVER",
})
SHADOW_ACT_GUARDRAILS = (
    "【暗箱护栏】1) 只推演阶段性微动作（踩点/布局/试探/蓄势/留物证），严禁在幕后一步完成长期目标或处决核心角色；"
    "2) 只更新本工单主角自己的坐标与 next_dynamic_goal（长期目标只读不可改），严禁替未入单 NPC 瞬移、结契或判死；"
    "3) 若有对外行动，务必落地可被玩家撞见/探查的 surface_clue 或 deep_clue。"
)
SHADOW_NPC_CRAFT_PROTOCOL = (
    "【NPC幕后写作法】1) 严守局部信息边界（只用已知事实与旧npc_chronicle，禁上帝视角）；"
    "2) 填 situation_assessment（1~2句贴合角色口吻的局势/威胁判断与私心）；"
    "3) 填 action_summary（单步克制微动作：踩点/传信/设阵/试探/盯梢御主等）；"
    "4) 留脱敏 surface_clue/deep_clue（禁真名职阶）；"
    "5) 更新 next_dynamic_goal（若谈成表面临时停战/背刺解盟/放风，填可选 diplomacy_action）。"
)


def _extract_actor_goal_state(
    prof: dict[str, Any],
    roster_entry: dict[str, Any] | None = None,
    override: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """从角色 motivation_profile、war_roster 脱轨态与规则插件覆写提取双层目标（长期只读 + 动态可演进）。"""
    mp = prof.get("motivation_profile") if isinstance(prof.get("motivation_profile"), dict) else {}
    gw = mp.get("grail_wish") if isinstance(mp.get("grail_wish"), dict) else {}
    fallbacks = [str(x).strip() for x in (mp.get("fallback_agenda") or []) if str(x).strip()]

    long_term = str(mp.get("long_term_goal") or gw.get("true_desire") or "").strip()[:60]
    default_dyn = str(mp.get("default_dynamic_goal") or gw.get("surface") or "").strip()[:70]

    r_status = str((roster_entry or {}).get("status") or "").strip().upper()
    if r_status in DERAILED_ROSTER_STATUSES and fallbacks:
        dyn = fallbacks[0][:70]
        stage = "pivoting"
    else:
        dyn = default_dyn or (fallbacks[0][:70] if fallbacks else "")
        stage = "observing"

    wake_flags = [str(f).strip() for f in (mp.get("wake_flags") or []) if str(f).strip()]
    wake_weight = float(mp.get("wake_weight") or 0.0)
    wake_on_high_div = bool(mp.get("wake_on_high_divergence", False))

    if isinstance(override, dict):
        if override.get("long_term_goal"):
            long_term = str(override["long_term_goal"]).strip()[:60]
        if override.get("dynamic_goal"):
            dyn = str(override["dynamic_goal"]).strip()[:70]
        if override.get("goal_stage") and str(override["goal_stage"]).lower() in VALID_GOAL_STAGES:
            stage = str(override["goal_stage"]).lower()
        if "wake_flags" in override and isinstance(override["wake_flags"], list):
            wake_flags = [str(f).strip() for f in override["wake_flags"] if str(f).strip()]
        if override.get("wake_weight") is not None:
            wake_weight = max(0.0, float(override["wake_weight"]))
        if "wake_on_high_divergence" in override:
            wake_on_high_div = bool(override["wake_on_high_divergence"])

    return {
        "long_term_goal": long_term,
        "dynamic_goal": dyn,
        "goal_stage": stage,
        "fallback_agenda": fallbacks[:3],
        "wake_flags": wake_flags,
        "wake_weight": wake_weight,
        "wake_on_high_divergence": wake_on_high_div,
    }


def _read_recent_chronicle_notes(char_id: str, session_id: str, limit: int = 3) -> list[str]:
    """读取角色最近 1~3 条幕后纪年摘要（含局势判断），供下一次推演承接上下文、防止复读机。"""
    cfile = get_npc_chronicle_dir(session_id) / f"{char_id}.jsonl"
    if not cfile.is_file():
        return []
    try:
        lines = [ln.strip() for ln in cfile.read_text(encoding="utf-8").splitlines() if ln.strip()]
    except Exception:
        return []
    notes: list[str] = []
    for raw in lines[-max(1, int(limit)):]:
        try:
            row = json.loads(raw)
        except Exception:
            continue
        summary = str(row.get("action_summary") or "").strip()
        assess = str(row.get("situation_assessment") or "").strip()
        if not summary and not assess:
            continue
        day_lbl = f"第{row.get('day')}日" if row.get("day") is not None else ""
        slot_lbl = str(row.get("time_slot") or "")
        loc_lbl = str(row.get("target_location") or "")
        body = summary[:60] if summary else ""
        if assess:
            body = f"{body}｜判断：{assess[:70]}" if body else f"判断：{assess[:70]}"
        notes.append(f"[{day_lbl}{slot_lbl}@{loc_lbl}] {body}")
    return notes


def _count_prior_worldline_completions(worldline: str) -> int:
    """只读统计该剧本的历史正式结团周目数：仅扫描 data/legacy_archives/*.json，避免未结团存档被误判为多周目。"""
    wl = str(worldline or "").strip()
    if not wl:
        return 0
    from state_store import DATA_DIR

    leg_dir = Path(DATA_DIR) / "legacy_archives"
    cnt = 0
    if leg_dir.is_dir():
        for fp in leg_dir.glob("*.json"):
            try:
                rec = json.loads(fp.read_text(encoding="utf-8"))
            except Exception:
                continue
            if not isinstance(rec, dict):
                continue
            completed = set(str(x) for x in (rec.get("completed_worldlines") or []))
            if wl in completed or str(rec.get("latest_worldline") or "") == wl:
                cnt += 1
    return cnt


def init_world_shadow(
    state: dict[str, Any],
    scenario_id: str,
    locations: dict[str, dict[str, Any]],
    session_id: str = DEFAULT_SESSION_ID,
    activity_weights: dict[str, float] | None = None,
    actor_goals: dict[str, dict[str, Any]] | None = None,
    master_id: str | None = None,
    reset_chronicle: bool = True,
) -> dict[str, Any]:
    """创世锁单时初始化 world_shadow.json 与 npc_chronicle/ 独立目录。"""
    if reset_chronicle:
        _clean_dir(get_npc_chronicle_dir(session_id))
    else:
        get_npc_chronicle_dir(session_id)

    timeline = load_session_timeline(session_id)
    tl_weights = dict(timeline.get("activity_weights") or {})
    if activity_weights:
        tl_weights.update(activity_weights)
    tl_anchors = dict(timeline.get("actor_anchors") or {})

    # 读取局内 manifest.json（获取 replacement_cascades 连锁结果）与剧本 scenario_meta.json
    mf_path = get_session_dir(session_id) / "manifest.json"
    manifest: dict[str, Any] = {}
    if mf_path.is_file():
        try:
            manifest = json.loads(mf_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}
    cascade_effects = manifest.get("cascade_effects") or {}
    demoted_npcs = set(cascade_effects.get("demoted_to_npc") or [])
    sc_meta = load_scenario_meta(scenario_id)
    slot_rules = sc_meta.get("slot_rules") or {}
    route_groups = dict(slot_rules.get("route_groups") or {})

    default_loc_fallback = str(sc_meta.get("default_location") or "").strip() or "custom_origin"
    loc_ids = list(locations.keys()) or [default_loc_fallback]
    public_locs = [l for l in loc_ids if not _is_restricted_location(l, locations)] or loc_ids
    raw_start_loc = str(state.get("glo_location") or "").strip()
    start_loc = raw_start_loc if raw_start_loc else ""
    all_alive = list(dict.fromkeys(
        list(state.get("alive_masters") or []) + list(state.get("alive_servants") or [])
    ))
    alive_set = set(all_alive)

    actors: dict[str, dict[str, Any]] = {}
    present = set(state.get("present_entities") or [])
    is_servant_start = str(state.get("start_mode") or "master").strip().lower() in ("servant", "inherit_servant")
    player_sv_id = str(state.get("player_servant") or "").strip()
    for idx, cid in enumerate(all_alive):
        prof = _read_session_char_profile(cid, session_id)
        if is_servant_start:
            is_player = bool(
                (player_sv_id and cid == player_sv_id)
                or cid == "player_servant"
                or (prof.get("is_custom") and prof.get("class_name"))
            )
        else:
            is_player = bool(
                (master_id and cid == master_id)
                or cid in ("player_master", "player_servant")
                or prof.get("is_custom")
            )
        if cid in demoted_npcs:
            # 因席位顶替连锁降为表侧非参战 NPC（如美狄亚缺席 -> 葛木），强制 activity_weight = 0.0
            w = 0.0
        elif cid in tl_weights:
            w = float(tl_weights[cid])
        elif "activity_weight" in prof:
            w = float(prof["activity_weight"])
        else:
            w = 0.0 if is_player else 1.0

        home_base, patrol_zone, roam_mode = _resolve_actor_anchor(cid, prof, tl_anchors, locations, w)

        # 在场角色与玩家同处（若开局地点为 AI 待定，则暂置空字符串，待第 1 幕落盘后同步）；
        # 其余角色严格落位至各自基地（home_base），无基地者落位非禁区公共节点
        if is_player or cid in present:
            loc_id = start_loc
        elif home_base:
            loc_id = home_base
        elif patrol_zone:
            loc_id = patrol_zone[0]
        else:
            loc_id = public_locs[idx % len(public_locs)]

        roster_masters = (state.get("war_roster") or {}).get("masters") or {}
        goal_state = _extract_actor_goal_state(
            prof,
            roster_entry=roster_masters.get(cid) if isinstance(roster_masters, dict) else None,
            override=(actor_goals or {}).get(cid) if isinstance(actor_goals, dict) else None,
        )
        war_roster_all = state.get("war_roster") or {}
        rogue_ids = set((war_roster_all.get("rogue_servants") or {}).keys())
        ruler_id = str((war_roster_all.get("ruler") or {}).get("servant_id") or "")
        raw_stance = str(prof.get("stance") or "").strip().lower()
        if raw_stance in ("active_combatant", "territorial_neutral", "civilian"):
            actor_stance = raw_stance
        elif cid in rogue_ids or (ruler_id and cid == ruler_id):
            actor_stance = "territorial_neutral"
        else:
            actor_stance = "active_combatant"

        actors[cid] = {
            "location_id": loc_id,
            "home_base": home_base,
            "patrol_zone": patrol_zone,
            "roam_mode": roam_mode,
            "base_lost": False,
            "away_slots": 0,
            "activity_weight": max(0.0, w),
            "is_player": is_player,
            "stance": actor_stance,
            "class_name": prof.get("class_name"),
            "released_to_sandbox": False,
            "last_acted_slot": -1,
            "hidden_wounds": [],
            **goal_state,
        }

    start_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    start_hour = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time") or "深夜"), 22)
    start_abs_hour = hour_to_absolute_index(start_day, start_hour)
    worldline_mode = normalize_worldline_mode(state.get("worldline_mode"))

    events_state: dict[str, str] = {}
    elapsed_flags_add: list[str] = []
    elapsed_flags_clear: list[str] = []
    elapsed_route_lock: dict[str, str] = {}
    elapsed_candidates: list[tuple[int, str]] = []
    seen_elapsed_titles: set[str] = set()
    for ev in (timeline.get("events") or []):
        if not isinstance(ev, dict) or not ev.get("id"):
            continue
        eid = str(ev["id"])
        win = ev.get("window") or {}
        if win.get("day") is not None:
            ev_abs = event_window_to_abs_hour(int(win["day"]), win.get("time_slot"), win.get("hour"))
            if ev_abs < start_abs_hour:
                # 路线专属事件：开局未指定路线时不能断定发生过（避免三条路线的过去混写）
                ev_route = str(ev.get("route_id") or "").strip()
                chosen_route = str((state.get("opening_context") or {}).get("route_id") or "").strip()
                if ev.get("route_group") and ev_route and ev_route != chosen_route:
                    events_state[eid] = "elapsed_route_unresolved"
                    continue
                events_state[eid] = "elapsed_pre_start"
                # 已发生事件的后果落盘：死亡 / 世界标记，使状态与所选时间点一致
                done = ev.get("on_elapsed") or {}
                for dead_id in (done.get("deaths") or []):
                    if str(dead_id) in alive_set:
                        apply_death(state, str(dead_id))
                        actors.pop(str(dead_id), None)
                        alive_set.discard(str(dead_id))
                elapsed_flags_add.extend(done.get("set_flags") or [])
                elapsed_flags_clear.extend(done.get("clear_flags") or [])
                if ev.get("route_group") and ev_route:
                    elapsed_route_lock[str(ev["route_group"])] = ev_route
                title = str(ev.get("title") or "").strip()
                if worldline_mode != "SANDBOX" and title and title not in seen_elapsed_titles:
                    seen_elapsed_titles.add(title)
                    day_lbl = f"第{int(win['day'])}日" if int(win["day"]) >= 1 else "前夜"
                    slot_lbl = str(win.get("time_slot") or "")
                    elapsed_candidates.append((ev_abs, f"{day_lbl}{slot_lbl}：{title}"))
                continue
        events_state[eid] = "pending"

    elapsed_candidates.sort(key=lambda pair: pair[0])
    elapsed_pre_start_summary = [label for _, label in elapsed_candidates[-6:]]

    # Phase 2 预留：三层灵脉节点状态（UNCLAIMED / CLAIMED / FORTIFIED）
    map_state = {
        lid: {
            "owner": None,
            "tier": "UNCLAIMED",
            "concealment": (locations.get(lid) or {}).get("concealment", "medium"),
        }
        for lid in loc_ids
    }

    shadow: dict[str, Any] = {
        "session_id": session_id,
        "scenario_id": scenario_id,
        "divergence_index": 0,
        "counter_force_active": False,
        "gas_leak_count": 0,
        "world_flags": sorted(set(elapsed_flags_add) - set(elapsed_flags_clear)),
        "route_groups": route_groups,
        "locked_routes": dict(elapsed_route_lock),
        "actors": actors,
        "events_state": events_state,
        "elapsed_pre_start_summary": elapsed_pre_start_summary,
        "pending_scene_events": [],
        "pending_shadow_jobs": [],
        "shadow_hour_bucket": 0,
        "facts_locked": [],
        "unlocked_deep_ids": [],
        "map_state": map_state,
        "player_threat_intel": {
            "level": "normal",
            "player_peak_tier": 0,
            "scenario_median_tier": 0,
            "aware_actors": {},
            "recent_evidence": [],
        },
        "coalitions": [],
        "known_player_locations": {},
        "prior_worldline_runs": _count_prior_worldline_completions(scenario_id),
        "shadow_log": [],
    }

    # 按本世界 scenario_meta.json 声明的 initial_flag_rules 推导初始状态标志
    init_flags: list[str] = []
    for rule in slot_rules.get("initial_flag_rules") or []:
        if not isinstance(rule, dict):
            continue
        ok = True
        if rule.get("if_alive") and str(rule["if_alive"]) not in alive_set:
            ok = False
        if rule.get("if_absent") and str(rule["if_absent"]) in alive_set:
            ok = False
        if rule.get("if_absent_all"):
            if any(str(x) in alive_set for x in rule["if_absent_all"]):
                ok = False
        if ok:
            init_flags.extend(str(f) for f in (rule.get("set_flags") or []) if f)

    _apply_world_flags(shadow, add_flags=init_flags)
    _apply_world_flags(
        shadow,
        add_flags=list(cascade_effects.get("set_flags") or []),
        clear_flags=list(cascade_effects.get("clear_flags") or []),
    )

    init_div = int(cascade_effects.get("divergence_delta") or 0)
    if init_div:
        _bump_divergence(shadow, state, init_div)
    else:
        state["divergence_band"] = compute_divergence_band(0, state.get("difficulty", "STANDARD"))

    if cascade_effects.get("notes"):
        shadow["shadow_log"].append({
            "kind": "genesis_cascade",
            "triggered_by": list(cascade_effects.get("triggered_by") or []),
            "divergence_delta": init_div,
            "world_flags": list(shadow["world_flags"]),
            "notes": list(cascade_effects["notes"]),
        })

    save_world_shadow(shadow, session_id)
    return shadow


def _apply_world_flags(
    shadow: dict[str, Any],
    add_flags: list[str] | None = None,
    clear_flags: list[str] | None = None,
) -> dict[str, Any]:
    """
    更新世界线标志 world_flags，并强制校验 route_groups 路线互斥锁：
    - 若某标志属于某个 route_group（如 fsn_route: route_fate / route_ubw / route_hf）：
      * 组内尚无锁定路线 -> 锁定该路线并自动清除同组其他互斥标志；
      * 组内已锁定其他路线 -> 拒绝写入冲突路线标志，绝不并发执行互斥路线！
    """
    flags = list(shadow.get("world_flags") or [])
    flag_set = set(flags)
    route_groups: dict[str, list[str]] = shadow.get("route_groups") or {}
    locked_routes: dict[str, str] = shadow.setdefault("locked_routes", {})

    # 建立 flag -> group 反向映射
    flag_to_group: dict[str, str] = {}
    for gname, members in route_groups.items():
        for m in members or []:
            flag_to_group[str(m)] = str(gname)

    added: list[str] = []
    rejected: list[str] = []
    cleared: list[str] = []

    for raw_c in clear_flags or []:
        cf = str(raw_c or "").strip()
        if cf in flag_set:
            flag_set.remove(cf)
            cleared.append(cf)

    for raw_f in add_flags or []:
        f = str(raw_f or "").strip()
        if not f:
            continue
        grp = flag_to_group.get(f)
        if grp:
            existing_route = locked_routes.get(grp)
            if existing_route and existing_route != f:
                rejected.append(f)
                continue
            locked_routes[grp] = f
            # 清理同组其他互斥标志
            for sibling in route_groups.get(grp) or []:
                sib = str(sibling)
                if sib != f and sib in flag_set:
                    flag_set.remove(sib)
                    cleared.append(sib)
        if f not in flag_set:
            flag_set.add(f)
            added.append(f)

    shadow["world_flags"] = sorted(flag_set)
    return {"added": added, "cleared": cleared, "rejected_conflicts": rejected}


def update_world_flags(
    session_id: str = DEFAULT_SESSION_ID,
    add_flags: list[str] | None = None,
    clear_flags: list[str] | None = None,
) -> dict[str, Any]:
    """外部/回合落账更新世界线标志（保留路线互斥硬锁）。"""
    shadow = load_world_shadow(session_id)
    if shadow is None:
        return {"ok": False, "error": f"WORLD_SHADOW_NOT_INITIALIZED:{session_id}"}
    res = _apply_world_flags(shadow, add_flags=add_flags, clear_flags=clear_flags)
    save_world_shadow(shadow, session_id)
    return {
        "ok": True,
        "world_flags": shadow["world_flags"],
        "locked_routes": shadow.get("locked_routes") or {},
        **res,
    }


PASSIVE_DIVERGENCE_DAILY_CAP: int = 10


def _bump_divergence(
    shadow: dict[str, Any],
    state: dict[str, Any],
    delta: int,
    *,
    source: str = "direct",
    day: int | None = None,
) -> int:
    raw_delta = int(delta or 0)
    if not raw_delta:
        return 0
    applied = raw_delta
    if source == "passive_event" and raw_delta > 0:
        day_key = str(day if day is not None else state.get("glo_day", 1))
        cap_map = shadow.setdefault("passive_div_by_day", {})
        used_today = int(cap_map.get(day_key, 0))
        room = max(0, PASSIVE_DIVERGENCE_DAILY_CAP - used_today)
        applied = min(raw_delta, room)
        if applied <= 0:
            return 0
        cap_map[day_key] = used_today + applied
    shadow["divergence_index"] = max(0, min(100, int(shadow.get("divergence_index", 0)) + applied))
    diff = str(state.get("difficulty", "STANDARD"))
    band = compute_divergence_band(shadow["divergence_index"], diff)
    shadow["counter_force_active"] = (diff == "DESPAIR" and band in ("SINGULARITY", "PRUNING_ALERT"))
    state["divergence_band"] = band
    return applied


_CANON_SLOT_ORIGINS: frozenset[str] = frozenset({
    "canon_intact",
    "canon_default",
    "pending_summon_intact",
    "dynamic_event_summon",
})


def _resolve_participant_ref(ref: str, state: dict[str, Any], alive_set: set[str]) -> str | None:
    if ref.startswith("slot:"):
        slot_key = ref.split(":", 1)[1].strip().lower()
        war_roster = state.get("war_roster") or {}
        war_slots = {
            str(k).lower(): v
            for k, v in ((war_roster.get("slots") or {}).items())
            if isinstance(v, dict)
        }
        if slot_key in war_slots:
            slot_info = war_slots[slot_key]
            origin = str(slot_info.get("origin") or "").strip().lower()
            sv_id = str(slot_info.get("servant_id") or "").strip()
            slot_mid = str(slot_info.get("master_id") or "").strip()
            if not sv_id or sv_id not in alive_set:
                return None
            if not origin or origin in _CANON_SLOT_ORIGINS:
                return sv_id
            if origin == "player_servant":
                p_mid = str(state.get("master_id") or "").strip()
                m_meta = ((war_roster.get("masters") or {}).get(slot_mid)) or {}
                m_status = str(m_meta.get("status") or "").strip().upper()
                if slot_mid and slot_mid != "player_master" and slot_mid == p_mid and m_status != "DISPLACED":
                    return sv_id
                return None
            return None
        bindings = {str(k).lower(): v for k, v in (state.get("slot_bindings") or {}).items()}
        bound = bindings.get(slot_key)
        if not bound or bound not in alive_set:
            return None
        if str(state.get("start_mode") or "master").strip().lower() == "master":
            p_sv = str(state.get("player_servant") or "").strip()
            if p_sv and bound == p_sv:
                return None
        return bound
    return ref if ref in alive_set else None


def _register_fact(
    shadow: dict[str, Any],
    *,
    location_id: str,
    entity_ids: list[str],
    visibility: str,
    encounter_type: str,
    clue: str,
    day: int,
    time_slot: str,
    turn_no: int,
    priority: int = 1,
    permanent: bool = False,
    trait_signatures: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    outcome_band: str | None = None,
    np_released: bool = False,
    source_event: str | None = None,
) -> dict[str, Any]:
    """
    向 facts_locked 写入一条新痕迹，并执行两大防轰炸与联动机制：
    1. 同地点/同人未消散旧痕迹 -> 挂载 related_fact_ids 并刷新热度（联动升温）。
    2. 同地点同类轻量表面痕迹（priority=1, non-permanent） -> 旧条转 merged（冷），新条打 multi_incident=True。
    """
    abs_slot = slot_to_absolute_index(day, time_slot)
    facts: list[dict[str, Any]] = shadow.setdefault("facts_locked", [])
    ent_set = set(entity_ids)
    related_ids: list[str] = []
    multi_incident = False

    for old in facts:
        if old.get("status") not in ("active", "revealed"):
            continue
        same_loc = old.get("location_id") == location_id
        same_ent = bool(ent_set & set(old.get("entity_ids") or []))
        if same_loc or same_ent:
            if old.get("status") == "active":
                old["last_touched_abs_slot"] = abs_slot
                related_ids.append(old["fact_id"])

        # 同地点同类轻量表层痕迹自动归并，防止一地攒出多条重复小事
        if (
            visibility == "surface"
            and priority == 1
            and not permanent
            and encounter_type in LIGHT_MERGEABLE_ENCOUNTERS
            and same_loc
            and old.get("status") == "active"
            and old.get("visibility") == "surface"
            and int(old.get("priority", 1)) == 1
            and not old.get("permanent", False)
            and old.get("encounter_type") in LIGHT_MERGEABLE_ENCOUNTERS
        ):
            old["status"] = "merged"
            multi_incident = True

    fact_id = f"f_d{day}_{uuid.uuid4().hex[:8]}"
    record: dict[str, Any] = {
        "fact_id": fact_id,
        "location_id": location_id,
        "entity_ids": list(dict.fromkeys(entity_ids)),
        "visibility": "deep" if visibility == "deep" else "surface",
        "status": "active",
        "priority": max(1, min(3, int(priority))),
        "permanent": bool(permanent),
        "encounter_type": encounter_type,
        "clue": clue,
        "trait_signatures": list(trait_signatures or []),
        "terrain_tags": list(terrain_tags or []),
        "outcome_band": outcome_band,
        "np_released": bool(np_released),
        "multi_incident": multi_incident,
        "related_fact_ids": related_ids[-4:],
        "source_event": source_event,
        "created_day": int(day),
        "created_slot": time_slot,
        "created_turn": int(turn_no),
        "created_abs_slot": abs_slot,
        "last_touched_abs_slot": abs_slot,
    }
    facts.append(record)
    return record


def _apply_event_trigger_effects(
    shadow: dict[str, Any],
    state: dict[str, Any],
    on_trig: dict[str, Any],
    *,
    location_id: str,
    session_id: str,
    r_group: str = "",
    r_id: str = "",
) -> list[str]:
    """执行事件触发后的结构化机械效果（旗标、唤醒 0.0 黑手、物化补唤从者等）。"""
    notes: list[str] = []
    trig_add = list(on_trig.get("set_flags") or [])
    if r_group and r_id:
        trig_add.append(r_id)
    if trig_add or on_trig.get("clear_flags"):
        _apply_world_flags(
            shadow,
            add_flags=trig_add,
            clear_flags=list(on_trig.get("clear_flags") or []),
        )
    if on_trig.get("divergence_delta"):
        _bump_divergence(shadow, state, int(on_trig["divergence_delta"]))

    actors = shadow.setdefault("actors", {})
    for w_cid, w_cfg in (on_trig.get("wake_actors") or {}).items():
        if w_cid not in actors or not isinstance(w_cfg, dict):
            continue
        am = actors[w_cid]
        if w_cfg.get("activity_weight") is not None:
            am["activity_weight"] = max(float(am.get("activity_weight", 0.0)), float(w_cfg["activity_weight"]))
        if w_cfg.get("dynamic_goal"):
            am["dynamic_goal"] = str(w_cfg["dynamic_goal"]).strip()[:70]
        if w_cfg.get("goal_stage") and str(w_cfg["goal_stage"]).lower() in VALID_GOAL_STAGES:
            am["goal_stage"] = str(w_cfg["goal_stage"]).lower()
        notes.append(f"woke:{w_cid}")

    mat_specs = on_trig.get("materialize_servant")
    if isinstance(mat_specs, dict):
        mat_specs = [mat_specs]
    for spec in (mat_specs or []):
        if not isinstance(spec, dict) or not spec.get("servant_id"):
            continue
        sv_id = str(spec["servant_id"]).strip()
        if sv_id in (state.get("alive_servants") or []):
            continue
        m_res = materialize_servant_into_session(
            sv_id,
            scenario_id=str(state.get("worldline") or shadow.get("scenario_id") or "fsn_fuyuki"),
            session_id=session_id,
            state=state,
            facet_id=spec.get("facet_id"),
            prefer_global_pool=bool(spec.get("prefer_global_pool", False)),
        )
        if not m_res.get("ok"):
            continue
        cls_norm = normalize_class_name(spec.get("class_name") or m_res.get("class_name"))
        cls_key = cls_norm.lower()
        master_id = str(spec.get("master_id") or "").strip() or None
        if cls_key:
            state.setdefault("slot_bindings", {})[cls_key] = sv_id
            locks = state.setdefault("slot_locks", {})
            open_cls = [normalize_class_name(c) for c in (locks.get("open_classes") or []) if c]
            locks["open_classes"] = [c for c in open_cls if c.lower() != cls_key]
            locked_cls = [normalize_class_name(c) for c in (locks.get("locked_classes") or []) if c]
            if cls_norm and cls_norm not in locked_cls:
                locked_cls.append(cls_norm)
            locks["locked_classes"] = locked_cls
            wr = state.setdefault("war_roster", {})
            wr.setdefault("slots", {})[cls_key] = {
                "class_name": cls_norm,
                "servant_id": sv_id,
                "master_id": master_id,
                "origin": "dynamic_event_summon",
                "revealed_to_player": False,
            }
            if master_id:
                wr.setdefault("masters", {})[master_id] = {
                    "status": "REASSIGNED",
                    "has_servant": True,
                    "servant_id": sv_id,
                    "class_name": cls_norm,
                    "command_seals": 3,
                    "revealed_to_player": False,
                    "fog_of_war": True,
                    "reason": str(spec.get("reason") or f"借空席暗箱补唤 {cls_norm}"),
                }
        prof_sv = _read_session_char_profile(sv_id, session_id)
        actors[sv_id] = {
            "location_id": location_id or state.get("glo_location") or "",
            "home_base": location_id or None,
            "patrol_zone": [location_id] if location_id else [],
            "roam_mode": "roamer",
            "base_lost": False,
            "away_slots": 0,
            "activity_weight": float(spec.get("activity_weight", 0.9)),
            "is_player": False,
            "class_name": cls_norm or prof_sv.get("class_name"),
            "released_to_sandbox": True,
            "last_acted_slot": -1,
            "hidden_wounds": [],
            **_extract_actor_goal_state(prof_sv),
        }
        notes.append(f"materialized:{sv_id}")

    return notes


def _evaluate_timeline_window(
    shadow: dict[str, Any],
    state: dict[str, Any],
    timeline_events: list[dict[str, Any]],
    locations: dict[str, dict[str, Any]],
    cur_day: int,
    cur_slot: str,
    rng: random.Random,
    abs_hour_range: tuple[int, int] | None = None,
) -> list[dict[str, Any]]:
    """
    对当前窗口内的 pending / preparing 剧本与动态事件执行裁决：
    - 固定时间事件：匹配 abs_hour_range 或 (cur_day, cur_slot)；
    - 浮动动态事件（window.day_range=[min_day, max_day]）：满足 min_divergence / any_flags / require_counter_force 等前置条件时，
      若配置 prep_hours>0 则先走 preparing 筹备前兆窗口（供玩家截胡），筹备期满再正式引爆；
    - SANDBOX 模式下仅放行 sandbox_eligible=True 的世界机制级危机事件。
    """
    mode = normalize_worldline_mode(state.get("worldline_mode"))
    is_sandbox = mode == "SANDBOX"

    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    revealed_set = set(state.get("revealed_facts") or [])
    events_state = shadow.setdefault("events_state", {})
    prep_map = shadow.get("preparing_events") or {}
    div_idx = int(shadow.get("divergence_index", 0))
    cf_active = bool(shadow.get("counter_force_active", False))
    cur_abs_h = abs_hour_range[1] if abs_hour_range is not None else hour_to_absolute_index(
        cur_day, int(state.get("glo_hour", SLOT_DEFAULT_HOUR.get(cur_slot, 22)))
    )
    outcomes: list[dict[str, Any]] = []

    for ev in timeline_events:
        eid = str(ev.get("id") or "")
        if not eid or events_state.get(eid, "pending") not in ("pending", "preparing"):
            continue
        if is_sandbox and not bool(ev.get("sandbox_eligible", False)):
            continue

        win = ev.get("window")
        if not isinstance(win, dict) or (win.get("day") is None and win.get("day_range") is None):
            if ev.get("day") is not None:
                win = {"day": ev["day"], "time_slot": ev.get("time_slot"), "hour": ev.get("hour")}
            else:
                win = {}
        day_range = win.get("day_range")
        is_floating = isinstance(day_range, (list, tuple)) and len(day_range) == 2
        if is_floating:
            min_d, max_d = int(day_range[0]), int(day_range[1])
            if cur_day < min_d:
                continue
            if cur_day > max_d:
                events_state[eid] = "invalidated"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "invalidated", "reason": "window_expired"})
                continue
            p_info = prep_map.get(eid) if isinstance(prep_map.get(eid), dict) else None
            prep_h = int(ev.get("prep_hours", 4))
            if prep_h > 0:
                if events_state.get(eid) != "preparing" or not p_info or p_info.get("trigger_abs_hour") is None:
                    # 首次进入浮动窗口：留待本拍末尾 scan_and_stage_preparing_events 转入 preparing 投放前兆，给玩家截胡机会
                    continue
                if cur_abs_h < int(p_info["trigger_abs_hour"]):
                    continue
            elif win.get("time_slot") and str(win["time_slot"]) != cur_slot:
                continue
        else:
            if win.get("day") is None:
                continue
            ev_day = int(win["day"])
            ev_slot = win.get("time_slot")
            ev_hour = win.get("hour")
            if abs_hour_range is not None:
                ev_abs = event_window_to_abs_hour(ev_day, ev_slot, ev_hour)
                if not (abs_hour_range[0] < ev_abs <= abs_hour_range[1]):
                    continue
            else:
                if ev_day != cur_day or ev_slot != cur_slot:
                    continue

        # 路线互斥组检查（不叠加偏离度：互斥路线只静默跳过）
        r_group = str(ev.get("route_group") or "").strip()
        r_id = str(ev.get("route_id") or "").strip()
        locked_routes = shadow.get("locked_routes") or {}
        if r_group and r_id and locked_routes.get(r_group) and locked_routes[r_group] != r_id:
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "route_mutually_excluded"})
            continue

        pre = ev.get("preconditions") or {}
        world_flags_set = set(shadow.get("world_flags") or [])
        known_tokens = revealed_set | world_flags_set

        max_div = pre.get("max_divergence")
        if max_div is not None and div_idx > int(max_div):
            events_state[eid] = "invalidated"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "invalidated", "reason": "divergence_exceeded"})
            continue
        min_div = pre.get("min_divergence")
        bypass_div_tokens = set(pre.get("bypass_min_divergence_flags") or [])
        div_bypassed = bool(bypass_div_tokens and (bypass_div_tokens & known_tokens))
        if min_div is not None and not div_bypassed and div_idx < int(min_div):
            if not is_floating:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "divergence_below_min"})
            continue
        if pre.get("require_counter_force") and not cf_active:
            if not is_floating:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
            continue

        req_tokens = set(pre.get("required_facts") or []) | set(pre.get("required_flags") or [])
        if req_tokens and not req_tokens.issubset(known_tokens):
            if not is_floating:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "precondition_facts_missing"})
            continue

        any_tokens = set(pre.get("any_flags") or []) | set(pre.get("any_facts") or [])
        if any_tokens and not (any_tokens & known_tokens):
            if not is_floating:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "any_flags_not_met"})
            continue

        forbid_tokens = set(pre.get("forbidden_flags") or []) | set(pre.get("forbidden_facts") or [])
        if forbid_tokens and (forbid_tokens & known_tokens):
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "forbidden_flag_active"})
            continue

        any_alive_refs = list(pre.get("any_alive") or [])
        if any_alive_refs:
            has_any_alive = any(_resolve_participant_ref(str(ref), state, alive_set) is not None for ref in any_alive_refs)
            if not has_any_alive:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "any_alive_all_absent"})
                continue

        # 倾向检定（支持玩家环境设置中的 canon_event_scale 自由度滑块缩放非 fixed 事件概率）
        tendency = float(ev.get("tendency", 1.0))
        if str(ev.get("fixity") or "").lower() != "fixed":
            try:
                from achievements import load_gameplay_config
                gp_cfg = load_gameplay_config()
            except Exception:
                gp_cfg = {"canon_event_scale": 100}
            canon_scale = max(0.0, min(1.0, float(gp_cfg.get("canon_event_scale", 100)) / 100.0))
            if canon_scale <= 0.0:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "user_freedom_scale"})
                continue
            if mode == "STRICT":
                eff_tendency = tendency * canon_scale
            else:
                eff_tendency = tendency * canon_scale
                if not is_sandbox:
                    prior_runs = int(shadow.get("prior_worldline_runs", 0))
                    if prior_runs >= 1 or div_idx >= 25:
                        shift = min(0.25, 0.12 * min(prior_runs, 2) + (0.10 if div_idx >= 25 else 0.0))
                        eff_tendency = max(0.0, eff_tendency - shift)
            if eff_tendency < 1.0 and rng.random() > eff_tendency:
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "reason": "tendency_not_triggered"})
                continue

        parts = ev.get("participants")
        if not isinstance(parts, dict):
            parts = {
                "required": list(ev.get("required") or []),
                "optional": list(ev.get("optional") or []),
            }
        req_refs = list(parts.get("required") or [])
        opt_refs = list(parts.get("optional") or [])
        on_missing = ev.get("on_missing") or (
            {"divergence_delta": ev.get("divergence_delta")} if ev.get("divergence_delta") is not None else {}
        )

        resolved_req: list[str] = []
        missing_req: list[str] = []
        for ref in req_refs:
            cid = _resolve_participant_ref(ref, state, alive_set)
            if cid:
                resolved_req.append(cid)
            else:
                missing_req.append(ref)

        resolved_opt: list[str] = []
        missing_opt: list[str] = []
        for ref in opt_refs:
            cid = _resolve_participant_ref(ref, state, alive_set)
            if cid:
                resolved_opt.append(cid)
            else:
                missing_opt.append(ref)

        # 处理可选角色缺失
        opt_policy = str(on_missing.get("optional") or "DROP_OPTIONAL").upper()
        if missing_opt and opt_policy == "SKIP":
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "optional_missing"})
            continue

        loc_id = str(ev.get("location_id") or state.get("glo_location") or "")
        turn_no = int(state.get("glo_turn", 0))
        div_delta = int(on_missing.get("divergence_delta", 5))

        # 处理核心必到角色缺失：
        # 优先止血：若事件属于某条未锁定的互斥分支路线（如未进 HF 线却缺咒腕哈桑），直接静默 SKIP 且 +0 偏离度，防止三线并行滚雪球
        if missing_req and r_group and r_id and locked_routes.get(r_group) != r_id:
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "unlocked_route_missing_actor", "missing": missing_req})
            continue

        # 其余必到角色缺失：4 档降级 SKIP / DROP_OPTIONAL / SUBSTITUTE / MUTATE -> 兜底 INVALIDATED
        if missing_req:
            req_policy = str(on_missing.get("required") or on_missing.get("policy") or "INVALIDATED").upper()
            if req_policy == "SKIP":
                events_state[eid] = "skipped"
                clear_preparing_record(shadow, eid)
                outcomes.append({"event_id": eid, "status": "skipped", "missing": missing_req})
                continue

            if req_policy == "SUBSTITUTE":
                fb_ref = on_missing.get("fallback_slot") or on_missing.get("fallback_actor")
                fb_cid = _resolve_participant_ref(str(fb_ref), state, alive_set) if fb_ref else None
                if fb_cid and fb_cid not in resolved_req:
                    resolved_req.append(fb_cid)
                    missing_req = []
                elif on_missing.get("alt_variant"):
                    req_policy = "MUTATE"
                else:
                    req_policy = "INVALIDATED"

            if missing_req and req_policy == "INVALIDATED" and str(ev.get("fixity") or "").lower() == "fixed" and on_missing.get("alt_variant"):
                req_policy = "MUTATE"  # 既定事件不会凭空作废，核心缺席时以变体形式发生

            if missing_req and req_policy == "MUTATE":
                alt = on_missing.get("alt_variant") or {}
                events_state[eid] = "mutated"
                clear_preparing_record(shadow, eid)
                if alt.get("set_flags"):
                    wf = shadow.setdefault("world_flags", [])
                    for fl in alt["set_flags"]:
                        s_fl = str(fl).strip()
                        if s_fl and s_fl not in wf:
                            wf.append(s_fl)
                _bump_divergence(shadow, state, div_delta, source="passive_event", day=cur_day)
                if alt.get("surface_clue"):
                    _register_fact(
                        shadow,
                        location_id=loc_id,
                        entity_ids=resolved_req + resolved_opt,
                        visibility="surface",
                        encounter_type=str(alt.get("encounter_type") or "event_aftermath"),
                        clue=str(alt["surface_clue"]),
                        day=cur_day,
                        time_slot=cur_slot,
                        turn_no=turn_no,
                        priority=2,
                        permanent=bool(alt.get("permanent", False)),
                        terrain_tags=list((locations.get(loc_id) or {}).get("tags") or []),
                        source_event=eid,
                    )
                if alt.get("deep_clue"):
                    _register_fact(
                        shadow,
                        location_id=loc_id,
                        entity_ids=resolved_req + resolved_opt,
                        visibility="deep",
                        encounter_type=str(alt.get("encounter_type") or "event_aftermath"),
                        clue=str(alt["deep_clue"]),
                        day=cur_day,
                        time_slot=cur_slot,
                        turn_no=turn_no,
                        priority=2,
                        permanent=bool(alt.get("permanent", False)),
                        terrain_tags=list((locations.get(loc_id) or {}).get("tags") or []),
                        source_event=eid,
                    )
                if state.get("glo_location") == loc_id:
                    shadow.setdefault("pending_scene_events", []).append({
                        "event_id": eid,
                        "status": "mutated",
                        "title": alt.get("title") or ev.get("title") or eid,
                        "location_id": loc_id,
                        "participants": resolved_req + resolved_opt,
                        "bg_id": alt.get("bg_id") or ev.get("bg_id"),
                        "bg_applied": False,
                        "note": "原定核心角色缺席，事件已按变体后果演进。",
                    })
                outcomes.append({"event_id": eid, "status": "mutated", "missing": missing_req})
                continue

            if missing_req:
                # 兜底：INVALIDATED + 偏离度累加 + 释放受波及存活角色进入沙盒
                events_state[eid] = "invalidated"
                clear_preparing_record(shadow, eid)
                _bump_divergence(shadow, state, div_delta, source="passive_event", day=cur_day)
                for cid in resolved_req + resolved_opt:
                    if cid in shadow.get("actors", {}):
                        shadow["actors"][cid]["released_to_sandbox"] = True
                outcomes.append({"event_id": eid, "status": "invalidated", "missing": missing_req})
                continue

        # 筹备期玩家截胡/重创降级校验：若筹备期阵眼被毁或核心执行人被打伤/破盾戒备，不再满状态强行爆发
        if LOOKAHEAD_PREP_ENABLED:
            disruption = check_preparing_disruption(
                ev=ev,
                shadow=shadow,
                state=state,
                resolved_req=resolved_req,
            )
            if disruption.get("disrupted"):
                d_mode = str(disruption.get("mode") or "invalidated").lower()
                d_reason = str(disruption.get("reason") or "prep_disrupted")
                if d_mode == "mutated" and on_missing.get("alt_variant"):
                    alt = on_missing.get("alt_variant") or {}
                    events_state[eid] = "mutated"
                    clear_preparing_record(shadow, eid)
                    if alt.get("set_flags"):
                        wf = shadow.setdefault("world_flags", [])
                        for fl in alt["set_flags"]:
                            s_fl = str(fl).strip()
                            if s_fl and s_fl not in wf:
                                wf.append(s_fl)
                    _bump_divergence(shadow, state, div_delta)
                    if alt.get("surface_clue"):
                        _register_fact(
                            shadow,
                            location_id=loc_id,
                            entity_ids=resolved_req + resolved_opt,
                            visibility="surface",
                            encounter_type=str(alt.get("encounter_type") or "event_aftermath"),
                            clue=str(alt["surface_clue"]),
                            day=cur_day,
                            time_slot=cur_slot,
                            turn_no=turn_no,
                            priority=2,
                            permanent=bool(alt.get("permanent", False)),
                            terrain_tags=list((locations.get(loc_id) or {}).get("tags") or []),
                            source_event=eid,
                        )
                    if alt.get("deep_clue"):
                        _register_fact(
                            shadow,
                            location_id=loc_id,
                            entity_ids=resolved_req + resolved_opt,
                            visibility="deep",
                            encounter_type=str(alt.get("encounter_type") or "event_aftermath"),
                            clue=str(alt["deep_clue"]),
                            day=cur_day,
                            time_slot=cur_slot,
                            turn_no=turn_no,
                            priority=2,
                            permanent=bool(alt.get("permanent", False)),
                            terrain_tags=list((locations.get(loc_id) or {}).get("tags") or []),
                            source_event=eid,
                        )
                    if state.get("glo_location") == loc_id:
                        shadow.setdefault("pending_scene_events", []).append({
                            "event_id": eid,
                            "status": "mutated",
                            "title": alt.get("title") or ev.get("title") or eid,
                            "location_id": loc_id,
                            "participants": resolved_req + resolved_opt,
                            "bg_id": alt.get("bg_id") or ev.get("bg_id"),
                            "bg_applied": False,
                            "note": "筹备期遭玩家截胡或重创，事件已按变体残缺后果演进。",
                        })
                    outcomes.append({"event_id": eid, "status": "mutated", "reason": d_reason})
                    continue
                events_state[eid] = "invalidated"
                clear_preparing_record(shadow, eid)
                _bump_divergence(shadow, state, div_delta)
                for cid in resolved_req + resolved_opt:
                    if cid in shadow.get("actors", {}):
                        shadow["actors"][cid]["released_to_sandbox"] = True
                outcomes.append({"event_id": eid, "status": "invalidated", "reason": d_reason})
                continue

        # 事件满足条件，执行路线锁定与 on_trigger 机械效果（旗标/唤醒黑手/物化补唤从者），再按玩家是否在场分流
        on_trig = ev.get("on_trigger") or {}
        trig_notes = _apply_event_trigger_effects(
            shadow,
            state,
            on_trig,
            location_id=loc_id,
            session_id=str(shadow.get("session_id") or state.get("session_id") or DEFAULT_SESSION_ID),
            r_group=r_group,
            r_id=r_id,
        )

        active_participants = list(dict.fromkeys(resolved_req + resolved_opt))
        if state.get("glo_location") == loc_id:
            events_state[eid] = "triggered"
            clear_preparing_record(shadow, eid)
            pend = shadow.setdefault("pending_scene_events", [])
            if not any(x.get("event_id") == eid for x in pend):
                pend.append({
                    "event_id": eid,
                    "status": "triggered",
                    "title": ev.get("title") or eid,
                    "location_id": loc_id,
                    "participants": active_participants,
                    "dropped_optional": missing_opt,
                    "bg_id": ev.get("bg_id"),
                    "bg_applied": False,
                })
            outcomes.append({"event_id": eid, "status": "triggered", "participants": active_participants})
        else:
            events_state[eid] = "resolved_offscreen"
            clear_preparing_record(shadow, eid)
            # 玩家不在场：生成待 AI 下回合顺手推演的幕后事件工单
            lead = active_participants[0] if active_participants else None
            if lead:
                job_id = f"job_ev_{uuid.uuid4().hex[:8]}"
                lead_meta = (shadow.get("actors") or {}).get(lead) or {}
                lead_hb = lead_meta.get("home_base") if not lead_meta.get("base_lost") else None
                shadow.setdefault("pending_shadow_jobs", []).append({
                    "job_id": job_id,
                    "kind": "timeline_offscreen",
                    "event_id": eid,
                    "title": ev.get("title") or eid,
                    "char_id": lead,
                    "co_actors": active_participants[1:],
                    "current_location": loc_id,
                    "candidate_locations": [loc_id],
                    "home_base": lead_hb,
                    "roam_mode": lead_meta.get("roam_mode") or "roamer",
                    "return_home_hint": lead_hb if (lead_hb and lead_hb != loc_id and lead_meta.get("roam_mode") in ("bound", "tethered")) else None,
                    "day": cur_day,
                    "time_slot": cur_slot,
                    "clash_verdict": None,
                })
            outcomes.append({"event_id": eid, "status": "resolved_offscreen", "participants": active_participants})

    return outcomes


def _weighted_sample_without_replacement(
    items: list[tuple[str, float]],
    k: int,
    rng: random.Random,
) -> list[str]:
    pool = [(cid, w) for cid, w in items if w > 0.0]
    chosen: list[str] = []
    for _ in range(min(k, len(pool))):
        total = sum(w for _, w in pool)
        if total <= 0:
            break
        pick = rng.uniform(0.0, total)
        acc = 0.0
        selected_idx = len(pool) - 1
        for i, (cid, w) in enumerate(pool):
            acc += w
            if acc >= pick:
                selected_idx = i
                break
        chosen.append(pool.pop(selected_idx)[0])
    return chosen


def auto_settle_stale_shadow_jobs(
    state: dict[str, Any],
    shadow: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    cur_day: int,
    cur_slot: str,
    *,
    session_id: str = DEFAULT_SESSION_ID,
    max_age_slots: int = 2,
    max_keep_fresh: int = 4,
    rng: random.Random | None = None,
) -> list[dict[str, Any]]:
    """
    自动兜底轻结算过期或积压的 pending_shadow_jobs，防止网页/导演端漏交 shadow_acts 导致幕后停摆：
    - 严守信息迷雾：所有自动登记的痕迹绝不泄露任何角色真名或职阶；
    - 保留最新 max_keep_fresh 条未过期工单给导演 AI 细演。
    """
    pending_jobs: list[dict[str, Any]] = list(shadow.get("pending_shadow_jobs") or [])
    if not pending_jobs:
        return []

    r = rng or random.Random()
    cur_abs = slot_to_absolute_index(cur_day, cur_slot)
    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    player_cur_loc = str(state.get("glo_location") or "").strip()
    turn_no = int(state.get("glo_turn", 0))
    actors = shadow.setdefault("actors", {})

    to_settle: list[dict[str, Any]] = []
    fresh_jobs: list[dict[str, Any]] = []
    for j in pending_jobs:
        j_day = int(j.get("day", cur_day))
        j_slot = str(j.get("time_slot") or cur_slot)
        j_abs = slot_to_absolute_index(j_day, j_slot)
        if (cur_abs - j_abs) >= max_age_slots:
            to_settle.append(j)
        else:
            fresh_jobs.append(j)

    if len(fresh_jobs) > max_keep_fresh:
        overflow = len(fresh_jobs) - max_keep_fresh
        to_settle.extend(fresh_jobs[:overflow])
        fresh_jobs = fresh_jobs[overflow:]

    if not to_settle:
        return []

    settled: list[dict[str, Any]] = []
    for job in to_settle:
        char_id = str(job.get("char_id") or "").strip()
        if not char_id or (alive_set and char_id not in alive_set):
            continue

        actor_meta = actors.setdefault(char_id, {
            "location_id": str(job.get("current_location") or ""),
            "activity_weight": 0.5,
            "is_player": False,
            "released_to_sandbox": False,
            "last_acted_slot": -1,
            "hidden_wounds": [],
        })
        from_loc = str(actor_meta.get("location_id") or job.get("current_location") or "")
        hb = str(actor_meta.get("home_base") or job.get("home_base") or "").strip()
        cands = [
            str(x).strip()
            for x in (job.get("candidate_locations") or [])
            if str(x).strip() and (not locations or str(x).strip() in locations)
        ]

        if job.get("return_home_hint") and hb and (not locations or hb in locations) and not actor_meta.get("base_lost"):
            target_loc = hb
        else:
            non_player_cands = [c for c in cands if c != player_cur_loc]
            pool = non_player_cands or cands
            other_pool = [c for c in pool if c != from_loc]
            pick_pool = other_pool or pool
            target_loc = r.choice(pick_pool) if pick_pool else from_loc

        j_day = int(job.get("day", cur_day))
        j_slot = str(job.get("time_slot") or cur_slot)
        j_abs = slot_to_absolute_index(j_day, j_slot)
        actor_meta["location_id"] = target_loc
        actor_meta["last_acted_slot"] = j_abs
        actor_meta["away_slots"] = 0

        loc_info = locations.get(target_loc) or {}
        loc_name = str(loc_info.get("name") or target_loc or "某处")
        co_actors = [str(x).strip() for x in (job.get("co_actors") or []) if str(x).strip()]
        involved = list(dict.fromkeys([char_id] + co_actors))
        clash_verdict = job.get("clash_verdict")
        created_facts: list[dict[str, Any]] = []
        encounter_type = "patrol_trace"

        if isinstance(clash_verdict, dict):
            encounter_type = str(clash_verdict.get("encounter_type") or "fierce_clash")
            loser_id = str(clash_verdict.get("loser") or "").strip()
            if loser_id and clash_verdict.get("loser_wound_part") and loser_id in actors:
                actors[loser_id].setdefault("hidden_wounds", []).append({
                    "part": clash_verdict["loser_wound_part"],
                    "severity": clash_verdict.get("severity", "light"),
                    "day": j_day,
                    "time_slot": j_slot,
                })
            div_delta = 0
            if clash_verdict.get("np_released") and loc_info.get("concealment") == "low":
                shadow["gas_leak_count"] = int(shadow.get("gas_leak_count", 0)) + 1
                div_delta = 5
            elif clash_verdict.get("major_upset"):
                div_delta = 4
            if div_delta:
                _bump_divergence(shadow, state, div_delta)

            created_facts.append(_register_fact(
                shadow,
                location_id=target_loc,
                entity_ids=involved,
                visibility="surface",
                encounter_type=encounter_type,
                clue=f"{loc_name}一带曾传来短暂而凌厉的异样动静，随后迅速重归寂静。",
                day=j_day,
                time_slot=j_slot,
                turn_no=turn_no,
                priority=2,
                terrain_tags=list(loc_info.get("tags") or []),
                outcome_band=clash_verdict.get("band"),
                np_released=bool(clash_verdict.get("np_released", False)),
                source_event=job.get("event_id"),
            ))
            created_facts.append(_register_fact(
                shadow,
                location_id=target_loc,
                entity_ids=involved,
                visibility="deep",
                encounter_type=encounter_type,
                clue=f"{loc_name}暗处残留微弱魔力交错的余波与急促撤离的足迹。",
                day=j_day,
                time_slot=j_slot,
                turn_no=turn_no,
                priority=2,
                terrain_tags=list(loc_info.get("tags") or []),
                outcome_band=clash_verdict.get("band"),
                np_released=bool(clash_verdict.get("np_released", False)),
                source_event=job.get("event_id"),
            ))
        elif str(job.get("kind") or "") == "timeline_offscreen" or r.random() < 0.35:
            created_facts.append(_register_fact(
                shadow,
                location_id=target_loc,
                entity_ids=involved,
                visibility="surface",
                encounter_type="patrol_trace",
                clue=f"{loc_name}附近偶有行色匆匆的生面孔短暂停留后隐入暗巷。",
                day=j_day,
                time_slot=j_slot,
                turn_no=turn_no,
                priority=1,
                terrain_tags=list(loc_info.get("tags") or []),
                source_event=job.get("event_id"),
            ))

        if not actor_meta.get("is_player") and target_loc and target_loc != player_cur_loc:
            k_entry = (shadow.get("known_player_locations") or {}).get(target_loc)
            if isinstance(k_entry, dict) and k_entry.get("active", True):
                by_map = k_entry.get("by_actors") or {}
                if char_id in by_map:
                    by_map.pop(char_id, None)
                    if not by_map:
                        k_entry["active"] = False

        action_summary = (
            f"在{loc_name}一带与不明势力短暂交手后迅速撤离"
            if isinstance(clash_verdict, dict)
            else f"自{locations.get(from_loc, {}).get('name', from_loc) if from_loc else '暗处'}悄然转往{loc_name}巡查动向"
        )
        append_npc_chronicle(
            char_id,
            {
                "job_id": job.get("job_id"),
                "char_id": char_id,
                "co_actors": co_actors,
                "day": j_day,
                "time_slot": j_slot,
                "turn_no": turn_no,
                "from_location": from_loc,
                "target_location": target_loc,
                "encounter_type": encounter_type,
                "action_summary": action_summary,
                "auto_settled": True,
                "clash_verdict": clash_verdict,
                "fact_ids": [f["fact_id"] for f in created_facts],
            },
            session_id=session_id,
        )
        shadow.setdefault("shadow_log", []).append({
            "kind": "auto_settle_shadow_job",
            "char_id": char_id,
            "day": j_day,
            "time_slot": j_slot,
            "target_location": target_loc,
            "encounter_type": encounter_type,
            "fact_ids": [f["fact_id"] for f in created_facts],
        })
        settled.append({
            "job_id": job.get("job_id"),
            "char_id": char_id,
            "target_location": target_loc,
            "fact_ids": [f["fact_id"] for f in created_facts],
        })

    shadow["pending_shadow_jobs"] = fresh_jobs
    return settled


def tick_world_shadow(
    state: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    steps: int = 1,
    start_day: int | None = None,
    start_slot: str | None = None,
    hours: int | None = None,
    start_hour: int | None = None,
    rng: random.Random | None = None,
    max_rolls: int = 2,
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    时间推进时由纯 Python 零 Token 执行暗箱调度：
    - 小时制模式（hours is not None）：
      1. 所有落在 (start_abs_hour, end_abs_hour] 的待演剧本事件按顺序结算（长活动/跨夜绝不漏检）；
      2. shadow_hour_bucket 累加 elapsed hours，每满 4 小时（HOURS_PER_SHADOW_TICK）触发 1 轮暗箱节拍，余数保留给下次。
    - 兼容旧时段模式（hours is None）：按 steps 个时段逐格推进。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid)
    if shadow is None:
        shadow = init_world_shadow(state, state.get("worldline") or "fsn_fuyuki", locations, sid)

    roller = rng or random.Random()
    timeline = load_session_timeline(sid)
    tl_events = list(timeline.get("events") or [])
    loc_ids = list(locations.keys()) or [state.get("glo_location") or "fuyuki_bridge"]
    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    present_set = set(state.get("present_entities") or [])

    base_day = int(start_day if start_day is not None else state.get("glo_day", 1))
    base_slot = str(start_slot if start_slot is not None else state.get("glo_time", "深夜"))

    event_results: list[dict[str, Any]] = []
    rolled_jobs: list[dict[str, Any]] = []
    staged_prep: list[dict[str, Any]] = []
    summon_resolutions: list[dict[str, Any]] = []

    if hours is not None:
        elapsed_hours = max(0, int(hours))
        base_hour = int(start_hour if start_hour is not None else state.get("glo_hour", SLOT_DEFAULT_HOUR.get(base_slot, 22)))
        cur_day, cur_hour, cur_slot = advance_day_and_hour(base_day, base_hour, elapsed_hours)
        if elapsed_hours > 0:
            summon_resolutions.extend(
                resolve_due_pending_summons(
                    state=state,
                    shadow=shadow,
                    locations=locations,
                    cur_day=cur_day,
                    cur_hour=cur_hour,
                    session_id=sid,
                    rng=roller,
                    register_fact_fn=_register_fact,
                )
            )
            start_abs_h = hour_to_absolute_index(base_day, base_hour)
            end_abs_h = start_abs_h + elapsed_hours
            event_results.extend(
                _evaluate_timeline_window(
                    shadow, state, tl_events, locations, cur_day, cur_slot, roller,
                    abs_hour_range=(start_abs_h, end_abs_h),
                )
            )
        if LOOKAHEAD_PREP_ENABLED:
            cur_abs_h = hour_to_absolute_index(cur_day, cur_hour)
            staged_prep.extend(
                scan_and_stage_preparing_events(
                    shadow=shadow,
                    state=state,
                    timeline_events=tl_events,
                    locations=locations,
                    cur_day=cur_day,
                    cur_slot=cur_slot,
                    cur_abs_hour=cur_abs_h,
                    resolve_participant_fn=_resolve_participant_ref,
                    register_fact_fn=_register_fact,
                    lookahead_hours=DEFAULT_LOOKAHEAD_HOURS,
                    slot_hour_map=SLOT_DEFAULT_HOUR,
                )
            )
        bucket = int(shadow.get("shadow_hour_bucket", 0)) + elapsed_hours
        step_count, rem_bucket = divmod(bucket, HOURS_PER_SHADOW_TICK)
        shadow["shadow_hour_bucket"] = rem_bucket
        if step_count == 0:
            dream_triggered = _evaluate_bond_dream_queue(
                state=state,
                shadow=shadow,
                base_day=base_day,
                base_hour=base_hour,
                cur_day=cur_day,
                cur_hour=cur_hour,
                session_id=sid,
            )
            state["divergence_band"] = compute_divergence_band(
                int(shadow.get("divergence_index", 0)),
                str(state.get("difficulty", "STANDARD")),
            )
            save_world_shadow(shadow, sid)
            return {
                "ok": True,
                "day": cur_day,
                "hour": cur_hour,
                "time_slot": cur_slot,
                "ticks_executed": 0,
                "shadow_hour_bucket": rem_bucket,
                "divergence_band": state["divergence_band"],
                "events": event_results,
                "preparing_events": staged_prep,
                "summon_resolutions": summon_resolutions,
                "dream_sync_triggered": dream_triggered,
                "silent_returns": [],
                "rolled_jobs": [],
                "faded_count": 0,
            }
    else:
        step_count = max(1, int(steps or 1))
        cur_day, cur_slot = base_day, base_slot
        cur_hour = SLOT_DEFAULT_HOUR.get(cur_slot, 22)
        for _ in range(step_count):
            cur_day, cur_slot = advance_day_and_slot(cur_day, cur_slot, 1)
            cur_hour = SLOT_DEFAULT_HOUR.get(cur_slot, 22)
            summon_resolutions.extend(
                resolve_due_pending_summons(
                    state=state,
                    shadow=shadow,
                    locations=locations,
                    cur_day=cur_day,
                    cur_hour=cur_hour,
                    session_id=sid,
                    rng=roller,
                    register_fact_fn=_register_fact,
                )
            )
            event_results.extend(
                _evaluate_timeline_window(shadow, state, tl_events, locations, cur_day, cur_slot, roller)
            )
        if LOOKAHEAD_PREP_ENABLED:
            cur_abs_h = hour_to_absolute_index(cur_day, SLOT_DEFAULT_HOUR.get(cur_slot, 22))
            staged_prep.extend(
                scan_and_stage_preparing_events(
                    shadow=shadow,
                    state=state,
                    timeline_events=tl_events,
                    locations=locations,
                    cur_day=cur_day,
                    cur_slot=cur_slot,
                    cur_abs_hour=cur_abs_h,
                    resolve_participant_fn=_resolve_participant_ref,
                    register_fact_fn=_register_fact,
                    lookahead_hours=DEFAULT_LOOKAHEAD_HOURS,
                    slot_hour_map=SLOT_DEFAULT_HOUR,
                )
            )
        rem_bucket = int(shadow.get("shadow_hour_bucket", 0))

    # 自动轻结算过期或积压的幕后工单，避免导演端漏交 shadow_acts 导致 NPC 长期锁死
    auto_settled = auto_settle_stale_shadow_jobs(
        state,
        shadow,
        locations,
        cur_day,
        cur_slot,
        session_id=sid,
        max_age_slots=2,
        max_keep_fresh=4,
        rng=roller,
    )

    # 零 Token 静默回巢引力：防止 bound / tethered / 低活跃(<=0.4) 幕后角色离巢后长期卡死在街头
    actors: dict[str, dict[str, Any]] = shadow.get("actors") or {}
    already_queued = {j.get("char_id") for j in (shadow.get("pending_shadow_jobs") or [])}
    prep_busy = collect_preparing_busy_actors(shadow) if LOOKAHEAD_PREP_ENABLED else set()
    busy_actors = set(already_queued) | prep_busy
    for j in shadow.get("pending_shadow_jobs") or []:
        for co in (j.get("co_actors") or []):
            busy_actors.add(co)
    for ev in shadow.get("pending_scene_events") or []:
        for p in (ev.get("participants") or []):
            busy_actors.add(p)

    silent_returns: list[dict[str, Any]] = []
    for cid, meta in sorted(actors.items()):
        if cid not in alive_set or meta.get("is_player") or cid in present_set:
            continue
        hb = meta.get("home_base")
        if not hb or (locations and hb not in locations) or meta.get("base_lost"):
            continue
        cur_loc = meta.get("location_id")
        if cur_loc == hb:
            meta["away_slots"] = 0
            continue
        if cid in busy_actors:
            continue
        away = int(meta.get("away_slots", 0)) + step_count
        meta["away_slots"] = away
        mode = str(meta.get("roam_mode") or "roamer")
        w = float(meta.get("activity_weight", 0.0))
        threshold: int | None = None
        if mode == "bound":
            threshold = BOUND_RETURN_SLOTS
        elif mode == "tethered" or w <= 0.4:
            threshold = TETHERED_RETURN_SLOTS
        if threshold is not None and away >= threshold:
            meta["location_id"] = hb
            meta["away_slots"] = 0
            silent_returns.append({
                "char_id": cid,
                "from": cur_loc,
                "to": hb,
                "roam_mode": mode,
                "after_slots": away,
            })

    # 0.0 幕后黑手动态唤醒：命中 wake_flags 或进入高偏离时，自动抬升权重并推入暗箱活跃池
    wf_now = set(shadow.get("world_flags") or [])
    div_now = int(shadow.get("divergence_index", 0))
    for cid, meta in sorted(actors.items()):
        if cid not in alive_set or meta.get("is_player"):
            continue
        if float(meta.get("activity_weight", 0.0)) > 0.0:
            continue
        ww = float(meta.get("wake_weight") or 0.0)
        if ww <= 0.0:
            continue
        w_flags = set(meta.get("wake_flags") or [])
        if (w_flags and (w_flags & wf_now)) or (bool(meta.get("wake_on_high_divergence")) and div_now >= 45):
            meta["activity_weight"] = ww
            meta["released_to_sandbox"] = True

    # 仅按最终落定新时段执行一次随机抽人（避免跨多时段一次塞爆 pending_shadow_jobs）
    try:
        from achievements import load_gameplay_config
        _gp_cfg = load_gameplay_config()
    except Exception:
        _gp_cfg = {"shadow_activity_scale": 100}
    shadow_scale_pct = float(_gp_cfg.get("shadow_activity_scale", 100))
    shadow_scale = max(0.5, min(2.0, shadow_scale_pct / 100.0))
    eff_max_rolls = min(3, max_rolls + 1) if shadow_scale_pct >= 150 else max_rolls
    wl_mode = normalize_worldline_mode(state.get("worldline_mode"))

    weighted_pool: list[tuple[str, float]] = []
    for cid, meta in sorted(actors.items()):
        if cid not in alive_set:
            continue
        if meta.get("is_player") or cid in present_set or cid in already_queued or cid in prep_busy:
            continue
        w = float(meta.get("activity_weight", 0.0))
        if w <= 0.0:
            continue  # 硬铁律：activity_weight == 0 永不被随机抽中
        # 脱离原著进入沙盒的角色微升活跃度；多周目半沙盒也适度抬高暗箱自由涌现权重；叠加玩家自由度滑块倍率
        eff_w = w * (1.25 if meta.get("released_to_sandbox") else 1.0)
        if int(shadow.get("prior_worldline_runs", 0)) >= 1 and wl_mode != "STRICT":
            eff_w *= 1.15
        eff_w *= shadow_scale
        weighted_pool.append((cid, eff_w))

    picked_ids = _weighted_sample_without_replacement(weighted_pool, eff_max_rolls, roller)
    for cid in picked_ids:
        meta = actors[cid]
        cur_loc = meta.get("location_id") or loc_ids[0]
        known_for_cid = get_known_player_locations_for_actor(shadow, cid)
        meta["_known_player_locs"] = set(known_for_cid.keys())
        try:
            # 按基地锚定 + 活动圈 + 禁区过滤 + 玩家据点暴露门槛 生成 1–3 个候选地点
            candidates, return_home_hint = _choose_candidate_locations(
                cid=cid,
                meta=meta,
                locations=locations,
                loc_ids=loc_ids,
                actors=actors,
                alive_set=alive_set,
                present_set=present_set,
                rng=roller,
            )
        finally:
            meta.pop("_known_player_locs", None)

        # 预检测候选目标点是否驻有其他非在场敌对角色 -> 中立灵地守护者禁止无端自动开战，临时同盟不互殴
        clash_verdict = None
        co_actor = None
        neutral_encounter = False
        ally_rendezvous = False
        actor_is_neutral = (str(meta.get("stance") or "active_combatant") == "territorial_neutral")
        threat_intel = shadow.setdefault("player_threat_intel", {
            "level": "normal",
            "player_peak_tier": 0,
            "scenario_median_tier": 0,
            "aware_actors": {},
            "recent_evidence": [],
        })
        aware_map = threat_intel.setdefault("aware_actors", {})
        # 若 NPC 移动至留有公开/高能玩家魔力余波（np_released）的地点，且玩家方处于超规格威胁态，则客观察觉异常
        if threat_intel.get("level") in ("overwhelming", "anomaly") and cid not in aware_map:
            cand_set = set(candidates)
            for fact in shadow.get("facts_locked") or []:
                if fact.get("status") != "active" or fact.get("location_id") not in cand_set:
                    continue
                if fact.get("np_released") or fact.get("public_rumor") or int(fact.get("priority", 1)) >= 3:
                    aware_map[cid] = {
                        "since_day": cur_day,
                        "evidence": f"在 {fact.get('location_id')} 观测到异常残余魔力波动：{str(fact.get('clue') or '')[:60]}",
                        "source": "mana_trace_detected",
                    }
                    break
        for cand_loc in candidates:
            if cand_loc == cur_loc and len(candidates) > 1:
                continue
            occupants = [
                oid for oid, ometa in actors.items()
                if oid != cid
                and oid in alive_set
                and not ometa.get("is_player")
                and oid not in present_set
                and ometa.get("location_id") == cand_loc
            ]
            if occupants:
                co_actor = occupants[0]
                co_is_neutral = (str((actors.get(co_actor) or {}).get("stance") or "active_combatant") == "territorial_neutral")
                if are_coalition_allies(shadow, cid, co_actor):
                    ally_rendezvous = True
                    clash_verdict = None
                elif actor_is_neutral or co_is_neutral:
                    neutral_encounter = True
                    clash_verdict = None
                else:
                    loc_info = locations.get(cand_loc) or {}
                    clash_verdict = simulate_offscreen_clash(
                        attacker=cid,
                        defender=co_actor,
                        session_id=sid,
                        terrain_tags=list(loc_info.get("tags") or []),
                        concealment=str(loc_info.get("concealment") or "medium"),
                        rng=roller,
                    )
                    clash_verdict["clash_location_id"] = cand_loc
                break

        ties_hits = (
            find_active_special_ties([cid, co_actor], state, session_id=sid, max_hits=2)
            if co_actor
            else []
        )
        eff_guardrails = SHADOW_ACT_GUARDRAILS + (
            " 【中立守护者铁律】涉及无主从者/中立裁定者，除非对方强行夺取灵脉、当面虐杀平民或主动动手挑衅，否则严禁发动攻击，只演驻守警示、擦肩而过或交易试探！"
            if (actor_is_neutral or neutral_encounter)
            else ""
        ) + (
            " 【表面临时停战协议】双方当前存在表面临时停战/结盟，暂不触发无意义的偶发遭遇战；"
            "但这绝非不可违背的强制魔术誓约——若其中一方本性嗜背叛、见利忘义或另有所图，"
            "完全可在暗箱中假意配合、趁机下绊，或直接通过 diplomacy_action={'action':'break_coalition',...} 撕毁协议反戈一击。"
            if ally_rendezvous
            else ""
        )
        actor_coalitions = [
            {
                "id": c.get("id"),
                "members": list(c.get("members") or []),
                "target": c.get("target") or "player_faction",
                "note": str(c.get("note") or ""),
            }
            for c in (shadow.get("coalitions") or [])
            if c.get("active", True) and cid in (c.get("members") or [])
        ]
        job = {
            "job_id": f"job_act_{uuid.uuid4().hex[:8]}",
            "kind": "autonomous_activity",
            "char_id": cid,
            "co_actors": [co_actor] if co_actor else [],
            "current_location": cur_loc,
            "candidate_locations": candidates,
            "home_base": meta.get("home_base") if not meta.get("base_lost") else None,
            "roam_mode": "roamer" if meta.get("base_lost") else (meta.get("roam_mode") or "roamer"),
            "return_home_hint": return_home_hint,
            "released_to_sandbox": bool(meta.get("released_to_sandbox", False)),
            "long_term_goal": str(meta.get("long_term_goal") or ""),
            "dynamic_goal": str(meta.get("dynamic_goal") or ""),
            "goal_stage": str(meta.get("goal_stage") or "observing"),
            "recent_chronicle_notes": _read_recent_chronicle_notes(cid, sid, limit=3),
            "active_ties_triggers": ties_hits,
            "active_coalitions": actor_coalitions,
            "divergence_band": str(state.get("divergence_band") or "CONVERGENCE"),
            "counter_force_active": bool(shadow.get("counter_force_active", False)),
            "guardrails": eff_guardrails,
            "craft_protocol": SHADOW_NPC_CRAFT_PROTOCOL,
            "day": cur_day,
            "time_slot": cur_slot,
            "clash_verdict": clash_verdict,
        }
        if cid in aware_map and threat_intel.get("level") in ("overwhelming", "anomaly"):
            a_entry = aware_map[cid]
            job["detected_player_threat"] = {
                "perceived_scale": "异常破格级威压" if threat_intel.get("level") == "anomaly" else "压倒性高位战力",
                "evidence": str(a_entry.get("evidence") or ""),
                "source": str(a_entry.get("source") or "direct_witness"),
                "note": "严禁套用模板，请完全按该角色独立档案与性格自行推演应对（结盟/坐山观虎斗/放风借刀/绕开从者盯死御主/独自迎战等）。",
            }
        if known_for_cid:
            job["tracked_player_locations"] = [
                {
                    "location_id": k_loc,
                    "evidence": str(k_info.get("evidence") or ""),
                    "source": str(k_info.get("source") or "direct_witness"),
                    "since_day": int(k_info.get("since_day") or cur_day),
                }
                for k_loc, k_info in known_for_cid.items()
            ]
        if ally_rendezvous:
            job["interaction_policy"] = "ally_rendezvous"
        elif actor_is_neutral or neutral_encounter:
            job["interaction_policy"] = "neutral_guardian"
        shadow.setdefault("pending_shadow_jobs", []).append(job)
        rolled_jobs.append(job)

    # 自然衰减扫描：超过 NORMAL_FADE_SLOTS（8 时段）的普通非永久 active 痕迹转为 faded（冷态不删除）
    cur_abs = slot_to_absolute_index(cur_day, cur_slot)
    faded_count = 0
    for fact in shadow.get("facts_locked") or []:
        if fact.get("status") != "active" or fact.get("permanent", False):
            continue
        ref_abs = int(fact.get("last_touched_abs_slot", fact.get("created_abs_slot", cur_abs)))
        if (cur_abs - ref_abs) >= NORMAL_FADE_SLOTS:
            fact["status"] = "faded"
            faded_count += 1

    shadow.setdefault("shadow_log", []).append({
        "kind": "tick",
        "day": cur_day,
        "time_slot": cur_slot,
        "events": event_results,
        "preparing_events": staged_prep,
        "silent_returns": silent_returns,
        "rolled_actors": picked_ids,
        "faded_count": faded_count,
    })

    state["divergence_band"] = compute_divergence_band(
        int(shadow.get("divergence_index", 0)),
        str(state.get("difficulty", "STANDARD")),
    )
    base_hour_eff = int(start_hour if start_hour is not None else state.get("glo_hour", SLOT_DEFAULT_HOUR.get(base_slot, 22)))
    dream_triggered = _evaluate_bond_dream_queue(
        state=state,
        shadow=shadow,
        base_day=base_day,
        base_hour=base_hour_eff,
        cur_day=cur_day,
        cur_hour=cur_hour,
        session_id=sid,
    )
    save_world_shadow(shadow, sid)
    return {
        "ok": True,
        "day": cur_day,
        "hour": cur_hour,
        "time_slot": cur_slot,
        "ticks_executed": step_count,
        "shadow_hour_bucket": rem_bucket,
        "divergence_band": state["divergence_band"],
        "events": event_results,
        "preparing_events": staged_prep,
        "summon_resolutions": summon_resolutions,
        "dream_sync_triggered": dream_triggered,
        "silent_returns": silent_returns,
        "rolled_jobs": rolled_jobs,
        "auto_settled_jobs": auto_settled,
        "faded_count": faded_count,
    }


def commit_shadow_act(
    state: dict[str, Any],
    act_payload: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    接收 AI 顺手推演完成的幕后角色行动：
    1. 原子追加至独立目录 data/sessions/{session_id}/npc_chronicle/{char_id}.jsonl；
    2. 更新 world_shadow.json 的角色位置、隐藏伤势、偏离度与两层 facts_locked（含同地归并与联动升温）；
    3. 清理对应 pending_shadow_job。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid)
    if shadow is None:
        shadow = init_world_shadow(state, state.get("worldline") or "fsn_fuyuki", locations, sid)

    char_id = str(act_payload.get("char_id") or "").strip()
    if not char_id:
        return {"ok": False, "error": "SHADOW_ACT_MISSING_CHAR_ID"}

    action_summary = str(act_payload.get("action_summary") or "").strip()
    if not action_summary:
        return {
            "ok": False,
            "error": "SHADOW_ACT_MISSING_SUMMARY",
            "message": "action_summary 不能为空，请简述该 NPC 本拍具体微动作。",
        }

    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    if alive_set and char_id not in alive_set:
        return {"ok": False, "error": f"SHADOW_ACT_CHAR_NOT_ALIVE:{char_id}"}

    actors = shadow.setdefault("actors", {})
    actor_meta = actors.setdefault(char_id, {
        "location_id": state.get("glo_location") or "",
        "activity_weight": 1.0,
        "is_player": False,
        "released_to_sandbox": False,
        "last_acted_slot": -1,
        "hidden_wounds": [],
    })

    from_loc = str(actor_meta.get("location_id") or "")
    target_loc = str(act_payload.get("target_location") or from_loc or state.get("glo_location") or "")
    if locations and target_loc not in locations:
        return {"ok": False, "error": f"SHADOW_ACT_UNKNOWN_LOCATION:{target_loc}"}

    job_id = act_payload.get("job_id")
    pending_jobs = shadow.get("pending_shadow_jobs") or []
    matched_job = None
    kept_jobs = []
    for j in pending_jobs:
        if matched_job is None and ((job_id and j.get("job_id") == job_id) or (not job_id and j.get("char_id") == char_id)):
            matched_job = j
        else:
            kept_jobs.append(j)
    shadow["pending_shadow_jobs"] = kept_jobs

    day = int(act_payload.get("day") or (matched_job or {}).get("day") or state.get("glo_day", 1))
    time_slot = str(act_payload.get("time_slot") or (matched_job or {}).get("time_slot") or state.get("glo_time", "深夜"))
    turn_no = int(state.get("glo_turn", 0))
    abs_slot = slot_to_absolute_index(day, time_slot)

    actor_meta["location_id"] = target_loc
    actor_meta["last_acted_slot"] = abs_slot
    # 抵达目标点（无论回巢还是刚外出落点）均重置离巢计时，留出合理拦截窗口
    actor_meta["away_slots"] = 0

    # 动态目标演进（长期目标 long_term_goal 严格只读不可覆写，防 OOC 漂移）
    next_dyn = str(act_payload.get("next_dynamic_goal") or "").strip()
    if next_dyn:
        actor_meta["dynamic_goal"] = next_dyn[:70]
    situation_assessment = str(act_payload.get("situation_assessment") or "").strip()[:160]
    if situation_assessment:
        actor_meta["last_assessment"] = situation_assessment
    new_stage = str(act_payload.get("goal_stage") or "").strip().lower()
    if new_stage in VALID_GOAL_STAGES:
        actor_meta["goal_stage"] = new_stage

    warnings: list[str] = []
    if (matched_job or {}).get("detected_player_threat") and not situation_assessment and not next_dyn:
        warnings.append("该工单含超规格威胁目击情报（detected_player_threat），建议补充 situation_assessment 或 next_dynamic_goal 记录该角色自主判断与应对。")

    # 可选外交动作：结盟 / 解盟 / 向他方放风散播威胁情报
    diplo = act_payload.get("diplomacy_action")
    diplo_applied = None
    if isinstance(diplo, dict):
        d_act = str(diplo.get("action") or "").strip().lower()
        d_target = str(diplo.get("target_char_id") or "").strip()
        d_note = str(diplo.get("note") or "").strip()[:120]
        if d_target and d_target != char_id:
            coalitions = shadow.setdefault("coalitions", [])
            threat_intel = shadow.setdefault("player_threat_intel", {
                "level": "normal",
                "player_peak_tier": 0,
                "scenario_median_tier": 0,
                "aware_actors": {},
                "recent_evidence": [],
            })
            aware_map = threat_intel.setdefault("aware_actors", {})
            if d_act == "form_coalition":
                pair_set = {char_id, d_target}
                existing = next(
                    (c for c in coalitions if c.get("active", True) and set(c.get("members") or []) == pair_set),
                    None,
                )
                if existing is None:
                    existing = {
                        "id": f"coal_{uuid.uuid4().hex[:8]}",
                        "members": sorted(pair_set),
                        "target": str(diplo.get("target") or "player_faction"),
                        "note": d_note,
                        "formed_day": day,
                        "active": True,
                    }
                    coalitions.append(existing)
                elif d_note:
                    existing["note"] = d_note
                if char_id in aware_map and d_target not in aware_map:
                    aware_map[d_target] = {
                        "since_day": day,
                        "evidence": d_note or str(aware_map[char_id].get("evidence") or "经同盟渠道获悉异常战力"),
                        "source": f"coalition_from:{char_id}",
                    }
                # 结盟时同步共享已暴露的玩家据点/落脚点情报
                for k_loc, k_info in get_known_player_locations_for_actor(shadow, char_id).items():
                    _grant_player_loc_to_actor(
                        shadow,
                        location_id=k_loc,
                        actor_id=d_target,
                        evidence=d_note or str(k_info.get("evidence") or "经同盟渠道获悉落脚点"),
                        source=f"coalition_from:{char_id}",
                        day=day,
                    )
                diplo_applied = {"action": "form_coalition", "coalition_id": existing["id"], "target_char_id": d_target}
            elif d_act == "break_coalition":
                pair_set = {char_id, d_target}
                broken = 0
                for c in coalitions:
                    if c.get("active", True) and pair_set.issubset(set(c.get("members") or [])):
                        c["active"] = False
                        broken += 1
                diplo_applied = {"action": "break_coalition", "broken_count": broken, "target_char_id": d_target}
            elif d_act == "leak_threat_intel":
                src_ev = str((aware_map.get(char_id) or {}).get("evidence") or "流传出异常破格战力的目击风声")
                aware_map[d_target] = {
                    "since_day": day,
                    "evidence": d_note or src_ev,
                    "source": f"intel_from:{char_id}",
                }
                for k_loc, k_info in get_known_player_locations_for_actor(shadow, char_id).items():
                    _grant_player_loc_to_actor(
                        shadow,
                        location_id=k_loc,
                        actor_id=d_target,
                        evidence=d_note or str(k_info.get("evidence") or "经情报交易获悉落脚点"),
                        source=f"intel_from:{char_id}",
                        day=day,
                    )
                diplo_applied = {"action": "leak_threat_intel", "target_char_id": d_target}

    # 剧情据点失守或迁巢钩子
    if act_payload.get("base_lost") is True:
        actor_meta["base_lost"] = True
    new_hb = str(act_payload.get("new_home_base") or "").strip()
    if new_hb and (not locations or new_hb in locations):
        actor_meta["home_base"] = new_hb
        actor_meta["base_lost"] = False
        pz = list(actor_meta.get("patrol_zone") or [])
        if new_hb not in pz:
            pz.insert(0, new_hb)
        actor_meta["patrol_zone"] = pz

    clash_verdict = (matched_job or {}).get("clash_verdict") or act_payload.get("clash_verdict")
    encounter_type = str(
        act_payload.get("encounter_type")
        or (clash_verdict or {}).get("encounter_type")
        or "patrol_trace"
    )
    co_actors = list(act_payload.get("co_actors") or (matched_job or {}).get("co_actors") or [])
    involved = list(dict.fromkeys([char_id] + co_actors))

    # 若发生硬碰撞且有战损部位，记录隐藏伤势供见面时显影
    if isinstance(clash_verdict, dict) and clash_verdict.get("loser") and clash_verdict.get("loser_wound_part"):
        loser_id = clash_verdict["loser"]
        if loser_id in actors:
            actors[loser_id].setdefault("hidden_wounds", []).append({
                "part": clash_verdict["loser_wound_part"],
                "severity": clash_verdict.get("severity", "light"),
                "day": day,
                "time_slot": time_slot,
            })

    # 偏离度与低隐蔽掩盖计数
    div_delta = int(act_payload.get("divergence_delta") or 0)
    loc_info = locations.get(target_loc) or {}
    if encounter_type == "coverup_incident" or (
        isinstance(clash_verdict, dict) and clash_verdict.get("np_released") and loc_info.get("concealment") == "low"
    ):
        shadow["gas_leak_count"] = int(shadow.get("gas_leak_count", 0)) + 1
        div_delta = max(div_delta, 5)
    elif isinstance(clash_verdict, dict) and clash_verdict.get("major_upset"):
        div_delta = max(div_delta, 4)
    _bump_divergence(shadow, state, div_delta)

    # 登记 surface / deep 两层痕迹（带自动归并与联动升温）
    priority = int(act_payload.get("priority") or (3 if encounter_type == "coverup_incident" else (2 if encounter_type == "fierce_clash" else 1)))
    permanent = bool(act_payload.get("permanent", False))
    created_facts: list[dict[str, Any]] = []

    surface_clue = str(act_payload.get("surface_clue") or "").strip()
    if surface_clue:
        created_facts.append(_register_fact(
            shadow,
            location_id=target_loc,
            entity_ids=involved,
            visibility="surface",
            encounter_type=encounter_type,
            clue=surface_clue,
            day=day,
            time_slot=time_slot,
            turn_no=turn_no,
            priority=priority,
            permanent=permanent,
            trait_signatures=(clash_verdict or {}).get("trait_signatures") or act_payload.get("trait_signatures"),
            terrain_tags=list(loc_info.get("tags") or []),
            outcome_band=(clash_verdict or {}).get("band"),
            np_released=bool((clash_verdict or {}).get("np_released", False)),
            source_event=(matched_job or {}).get("event_id"),
        ))

    deep_clue = str(act_payload.get("deep_clue") or "").strip()
    if deep_clue:
        created_facts.append(_register_fact(
            shadow,
            location_id=target_loc,
            entity_ids=involved,
            visibility="deep",
            encounter_type=encounter_type,
            clue=deep_clue,
            day=day,
            time_slot=time_slot,
            turn_no=turn_no,
            priority=priority,
            permanent=permanent,
            trait_signatures=(clash_verdict or {}).get("trait_signatures") or act_payload.get("trait_signatures"),
            terrain_tags=list(loc_info.get("tags") or []),
            outcome_band=(clash_verdict or {}).get("band"),
            np_released=bool((clash_verdict or {}).get("np_released", False)),
            source_event=(matched_job or {}).get("event_id"),
        ))

    # 写入角色独立幕后纪年文件 data/sessions/{session_id}/npc_chronicle/{char_id}.jsonl
    chronicle_entry = {
        "job_id": job_id or (matched_job or {}).get("job_id"),
        "char_id": char_id,
        "co_actors": co_actors,
        "day": day,
        "time_slot": time_slot,
        "turn_no": turn_no,
        "from_location": from_loc,
        "target_location": target_loc,
        "encounter_type": encounter_type,
        "action_summary": action_summary,
        "situation_assessment": situation_assessment,
        "diplomacy_action": diplo_applied,
        "clash_verdict": clash_verdict,
        "fact_ids": [f["fact_id"] for f in created_facts],
    }
    chronicle_path = append_npc_chronicle(char_id, chronicle_entry, session_id=sid)

    # 若 NPC 前往了之前已知的玩家旧落脚点，但玩家此时已不在该处，自动标为扑空/失效
    player_cur_loc = str(state.get("glo_location") or "").strip()
    if not actor_meta.get("is_player") and target_loc and target_loc != player_cur_loc:
        k_entry = (shadow.get("known_player_locations") or {}).get(target_loc)
        if isinstance(k_entry, dict) and k_entry.get("active", True):
            by_map = k_entry.get("by_actors") or {}
            if char_id in by_map:
                by_map.pop(char_id, None)
                if not by_map:
                    k_entry["active"] = False

    if act_payload.get("set_world_flags") or act_payload.get("clear_world_flags"):
        _apply_world_flags(
            shadow,
            add_flags=list(act_payload.get("set_world_flags") or []),
            clear_flags=list(act_payload.get("clear_world_flags") or []),
        )

    shadow.setdefault("shadow_log", []).append({
        "kind": "commit_shadow_act",
        "char_id": char_id,
        "day": day,
        "time_slot": time_slot,
        "target_location": target_loc,
        "encounter_type": encounter_type,
        "fact_ids": [f["fact_id"] for f in created_facts],
    })
    save_world_shadow(shadow, sid)
    save_state(state)

    out_res: dict[str, Any] = {
        "ok": True,
        "char_id": char_id,
        "target_location": target_loc,
        "chronicle_file": f"data/sessions/{sid}/npc_chronicle/{chronicle_path.name}",
        "fact_ids": [f["fact_id"] for f in created_facts],
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "remaining_shadow_jobs": len(shadow["pending_shadow_jobs"]),
    }
    if warnings:
        out_res["warnings"] = warnings
    if diplo_applied:
        out_res["diplomacy_applied"] = diplo_applied
    return out_res


# ==================== 两层惰性显影与出口阀门（Top 2） ====================

def _enrich_fact_view(fact: dict[str, Any], cur_day: int, cur_slot: str, cur_turn: int) -> dict[str, Any]:
    cur_abs = slot_to_absolute_index(cur_day, cur_slot)
    created_abs = int(fact.get("created_abs_slot", cur_abs))
    age_slots = max(0, cur_abs - created_abs)
    age_turns = max(0, cur_turn - int(fact.get("created_turn", cur_turn)))
    return {
        "fact_id": fact["fact_id"],
        "location_id": fact["location_id"],
        "entity_ids": fact.get("entity_ids", []),
        "visibility": fact["visibility"],
        "encounter_type": fact.get("encounter_type", ""),
        "clue": fact.get("clue", ""),
        "trait_signatures": fact.get("trait_signatures", []),
        "terrain_tags": fact.get("terrain_tags", []),
        "outcome_band": fact.get("outcome_band"),
        "np_released": bool(fact.get("np_released", False)),
        "multi_incident": bool(fact.get("multi_incident", False)),
        "related_fact_ids": fact.get("related_fact_ids", []),
        "permanent": bool(fact.get("permanent", False)),
        "priority": int(fact.get("priority", 1)),
        "age_slots": age_slots,
        "age_turns": age_turns,
        "freshness_stage": freshness_stage(age_slots, bool(fact.get("permanent", False))),
    }


def _matching_active_facts(
    shadow: dict[str, Any],
    state: dict[str, Any],
    *,
    visibility: str,
    location_id: str | None = None,
    entity_filter: set[str] | None = None,
) -> list[dict[str, Any]]:
    revealed_set = set(state.get("revealed_facts") or [])
    cur_abs = slot_to_absolute_index(int(state.get("glo_day", 1)), str(state.get("glo_time", "深夜")))
    matched: list[dict[str, Any]] = []
    for fact in shadow.get("facts_locked") or []:
        if fact.get("status") != "active":
            continue
        if fact.get("fact_id") in revealed_set:
            continue
        if fact.get("visibility") != visibility:
            continue
        ref_abs = int(fact.get("last_touched_abs_slot", fact.get("created_abs_slot", cur_abs)))
        if not fact.get("permanent", False) and (cur_abs - ref_abs) >= NORMAL_FADE_SLOTS:
            continue

        loc_hit = bool(location_id and fact.get("location_id") == location_id)
        ent_hit = bool(entity_filter and (entity_filter & set(fact.get("entity_ids") or [])))
        if loc_hit or ent_hit:
            matched.append(fact)

    # 排序：永久重大事件 > 高优先级 > 最近联动升温 > 最新创建
    matched.sort(
        key=lambda f: (
            1 if f.get("permanent") else 0,
            int(f.get("priority", 1)),
            int(f.get("last_touched_abs_slot", 0)),
            int(f.get("created_turn", 0)),
        ),
        reverse=True,
    )
    return matched


def _collect_player_side_ids_ws(state: dict[str, Any]) -> set[str]:
    side: set[str] = {"player_master", "player_servant", "master"}
    mid = str(state.get("master_id") or "").strip()
    if mid:
        side.add(mid)
    psv = str(state.get("player_servant") or "").strip()
    if psv:
        side.add(psv)
    wr = state.get("war_roster") or {}
    for slot_info in (wr.get("slots") or {}).values():
        if not isinstance(slot_info, dict):
            continue
        if slot_info.get("origin") == "player" or (mid and slot_info.get("master_id") == mid):
            sv = str(slot_info.get("servant_id") or "").strip()
            if sv:
                side.add(sv)
    if mid and isinstance((wr.get("masters") or {}).get(mid), dict):
        sv2 = str(wr["masters"][mid].get("servant_id") or "").strip()
        if sv2:
            side.add(sv2)
    return side


def _is_formal_combatant_profile(cid: str, shadow: dict[str, Any], session_id: str) -> bool:
    pf = get_session_dir(session_id) / "characters" / cid / "profile.json"
    if pf.is_file():
        try:
            prof = json.loads(pf.read_text(encoding="utf-8"))
            if str(prof.get("role") or "").lower() in ("master", "servant") or bool(prof.get("class_name")):
                return True
        except Exception:
            pass
    actor = (shadow.get("actors") or {}).get(cid) or {}
    if isinstance(actor, dict):
        if str(actor.get("role") or "").lower() in ("master", "servant") or bool(actor.get("class_name")):
            return True
    return False


def compute_scene_pacing(
    state: dict[str, Any],
    shadow: dict[str, Any],
    scene_events: list[dict[str, Any]] | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """根据回合数、在场正式御主/从者与待演危机事件给出正向定拍信号（前 10 回合无正式敌方单位时不捏造杂兵开战）。"""
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    cur_turn = int(state.get("glo_turn", 0))
    player_side = _collect_player_side_ids_ws(state)
    present_set = {str(x).strip() for x in (state.get("present_entities") or []) if str(x).strip()}
    hostile_units_present = sorted(
        cid for cid in present_set
        if cid not in player_side and _is_formal_combatant_profile(cid, shadow or {}, sid)
    )
    has_events = bool(scene_events)
    has_hostile_unit = bool(hostile_units_present or has_events)
    if cur_turn < 10 and not has_hostile_unit:
        mode = "OPENING_BOND" if cur_turn == 0 else "PREP_DAILY"
        return {
            "mode": mode,
            "external_hostiles_present": False,
            "combat_allowed": False,
            "hostile_units_present": [],
            "note": "前 10 回合在场无敌方御主/从者且无强制危机事件，不凭空捏造杂兵开战，聚焦当前空间、人物对话与主动探索。",
        }
    return {
        "mode": "TENSION_ENCOUNTER" if has_hostile_unit else "OPEN_PLAY",
        "external_hostiles_present": has_hostile_unit,
        "combat_allowed": True,
        "hostile_units_present": hostile_units_present,
        "note": "存在正式敌对单位或已度过开局筹备期，可依局面自然展开博弈或交锋。",
    }


def build_scene_brief(
    state: dict[str, Any],
    session_id: str | None = None,
    max_surface_facts: int = 2,
) -> dict[str, Any]:
    """
    回合开头极简简报（严格限流出口阀门 Top 2，严禁泄露 divergence_index 数字与未勘查 deep 线索）。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid) or {}
    cur_day = int(state.get("glo_day", 1))
    cur_slot = str(state.get("glo_time", "深夜"))
    cur_turn = int(state.get("glo_turn", 0))
    cur_loc = str(state.get("glo_location", ""))
    present_set = set(state.get("present_entities") or [])

    all_surface = _matching_active_facts(
        shadow,
        state,
        visibility="surface",
        location_id=cur_loc,
        entity_filter=present_set,
    )
    cap = max(1, int(max_surface_facts))
    top_surface = [_enrich_fact_view(f, cur_day, cur_slot, cur_turn) for f in all_surface[:cap]]
    overflow = max(0, len(all_surface) - len(top_surface))

    # 只暴露当前地点的待演事件
    scene_events = [
        ev for ev in (shadow.get("pending_scene_events") or [])
        if ev.get("location_id") == cur_loc
    ]

    band = str(state.get("divergence_band") or "CONVERGENCE")
    cur_hour = int(state.get("glo_hour", SLOT_DEFAULT_HOUR.get(cur_slot, 22)))
    active_ties = find_active_special_ties(present_set, state, session_id=sid, max_hits=4)
    actors_map = shadow.get("actors") or {}
    neutral_present = sorted(
        cid for cid in present_set
        if str((actors_map.get(cid) or {}).get("stance") or "") == "territorial_neutral"
    )
    pending_jobs_enriched: list[dict[str, Any]] = []
    for raw_j in (shadow.get("pending_shadow_jobs") or []):
        j_copy = dict(raw_j)
        if not j_copy.get("craft_protocol"):
            j_copy["craft_protocol"] = SHADOW_NPC_CRAFT_PROTOCOL
        pending_jobs_enriched.append(j_copy)

    threat_intel = shadow.get("player_threat_intel") or {}
    aware_map = threat_intel.get("aware_actors") or {}
    present_aware = {
        cid: {
            "perceived_scale": "异常破格级威压" if threat_intel.get("level") == "anomaly" else "压倒性高位战力",
            "evidence": str((aware_map[cid] or {}).get("evidence") or ""),
            "source": str((aware_map[cid] or {}).get("source") or ""),
        }
        for cid in sorted(present_set)
        if cid in aware_map and threat_intel.get("level") in ("overwhelming", "anomaly")
    }
    active_coalitions = [
        {
            "id": c.get("id"),
            "members": list(c.get("members") or []),
            "target": c.get("target") or "player_faction",
            "note": str(c.get("note") or ""),
        }
        for c in (shadow.get("coalitions") or [])
        if c.get("active", True)
    ]

    brief_out = {
        "ok": True,
        "day": cur_day,
        "hour": cur_hour,
        "clock_label": format_hour(cur_hour),
        "time_slot": cur_slot,
        "weather": str(state.get("weather") or ""),
        "shadow_hour_bucket": int(shadow.get("shadow_hour_bucket", 0)),
        "turn_no": cur_turn,
        "location_id": cur_loc,
        "divergence_band": band,
        "divergence_label": DIVERGENCE_BAND_LABELS.get(band, "收束"),
        "counter_force_active": bool(shadow.get("counter_force_active", False)),
        "command_seals": int(state.get("command_seals", 3)),
        "seal_armed": bool(state.get("seal_armed", False)),
        "active_ties_triggers": active_ties,
        "pending_shadow_jobs": pending_jobs_enriched,
        "pending_scene_events": scene_events,
        "scene_pacing": compute_scene_pacing(state, shadow, scene_events=scene_events, session_id=sid),
        "surface_facts": top_surface,
        "hidden_surface_overflow_count": overflow,
    }
    if present_aware:
        brief_out["present_npc_threat_awareness"] = present_aware
    if active_coalitions:
        brief_out["active_coalitions"] = active_coalitions
    if neutral_present:
        brief_out["neutral_guardians_present"] = neutral_present
        brief_out["neutral_guardians_rule"] = "在场中立灵地守护者非夺取灵脉、虐杀平民或主动挑衅绝不轻启战端。"

    # 轻量世界书提醒（无正文，防止 AI 忘查绿灯/机密触发词条）
    try:
        wb_suggestions = suggest_worldbook_topics(
            state,
            location_id=cur_loc,
            present_entities=present_set,
            world_flags=set(shadow.get("world_flags") or []),
            session_id=sid,
            max_hits=3,
        )
        if wb_suggestions:
            brief_out["suggested_worldbook_topics"] = wb_suggestions
    except Exception:
        pass

    # 羁绊驱动的梦境同步状态（方案 A：零额外填表，纯 Python 黑盒按羁绊跨档放行）
    dream_status = _get_dream_sync_brief(state, shadow, session_id=sid)
    if dream_status:
        brief_out["contracted_bond_stage"] = dream_status["bond_stage"]
        brief_out["master_memory_reveal_tier"] = dream_status["master_memory_reveal_tier"]
        brief_out["master_memory_reveal_label"] = dream_status["master_memory_reveal_label"]
        if dream_status.get("dream_sync_cue"):
            brief_out["dream_sync_cue"] = dream_status["dream_sync_cue"]
    return brief_out


# ==================== 羁绊驱动 · 梦境同步黑盒（方案 A） ====================

_MASTER_REVEAL_LABELS = {
    0: "完全锁定（初遇严禁知晓御主过去，只可见外貌衣着、魔力体感与当下言行）",
    1: "碎片残影（仅允许梦见无前因后果的模糊意象、气味或情绪波动）",
    2: "往事轮廓（允许梦见某个过往事件片段，但不得直接点破核心动机与底牌）",
    3: "核心真相（高羁绊解锁，允许在梦中触及御主真正的过去与执念）",
}


def _resolve_contracted_pair(state: dict[str, Any]) -> tuple[str, str, dict[str, Any] | int | None] | None:
    """解析当前玩家主控的唯一主从契约对 (master_id, servant_id, bond_entry)。"""
    start_mode = str(state.get("start_mode") or "master").strip().lower()
    bonds = state.get("bonds") if isinstance(state.get("bonds"), dict) else {}
    alive_servants = [str(x) for x in (state.get("alive_servants") or []) if str(x).strip()]
    slot_bindings = state.get("slot_bindings") if isinstance(state.get("slot_bindings"), dict) else {}

    if start_mode in ("servant", "inherit_servant"):
        servant_id = str(state.get("player_servant") or "").strip()
        master_id = str(state.get("master_id") or "").strip()
        if not servant_id or not master_id or master_id == servant_id:
            return None
        bond_entry = bonds.get(master_id) if master_id in bonds else bonds.get(servant_id)
        return master_id, servant_id, bond_entry

    master_id = str(state.get("master_id") or "player_master").strip()
    war_roster = state.get("war_roster") if isinstance(state.get("war_roster"), dict) else {}
    wr_slots = war_roster.get("slots") if isinstance(war_roster.get("slots"), dict) else {}
    wr_masters = war_roster.get("masters") if isinstance(war_roster.get("masters"), dict) else {}
    servant_id = ""
    # 1. 优先读取显式 player_servant
    ps = str(state.get("player_servant") or "").strip()
    if ps and ps in alive_servants:
        servant_id = ps
    # 2. 次选 war_roster.slots 中属于玩家御主的契约席位
    if not servant_id and wr_slots:
        for slot in wr_slots.values():
            if not isinstance(slot, dict):
                continue
            origin = str(slot.get("origin") or "").strip().lower()
            bound_master = str(slot.get("master_id") or "").strip()
            bound_srv = str(slot.get("servant_id") or "").strip()
            if bound_srv and bound_srv in alive_servants and (
                bound_master == master_id or origin in ("player", "midgame_recontract", "midgame_summon")
            ):
                servant_id = bound_srv
                break
    # 3. 次选 war_roster.masters[master_id].servant_id
    if not servant_id and isinstance(wr_masters.get(master_id), dict):
        m_sv = str(wr_masters[master_id].get("servant_id") or "").strip()
        if m_sv and m_sv in alive_servants:
            servant_id = m_sv
    # 4. 兼容旧式 slot_bindings（字典或字符串）
    if not servant_id:
        sb_ps = str(slot_bindings.get("player_servant") or "").strip()
        if sb_ps and sb_ps in alive_servants:
            servant_id = sb_ps
    if not servant_id:
        for _, slot in slot_bindings.items():
            if not isinstance(slot, dict):
                continue
            bound_master = str(slot.get("master_id") or slot.get("master") or "").strip()
            bound_srv = str(slot.get("servant_id") or slot.get("servant") or slot.get("char_id") or "").strip()
            if bound_master == master_id and bound_srv and bound_srv in alive_servants:
                servant_id = bound_srv
                break
    # 5. 仅在无 war_roster 时（极简单元测试）回退取 bonds 中首个存活从者
    if not servant_id and (not wr_slots and not wr_masters):
        for cid in bonds:
            c = str(cid).strip()
            if c and c != master_id and c in alive_servants:
                servant_id = c
                break
    if not servant_id:
        return None
    bond_entry = bonds.get(servant_id) if servant_id in bonds else bonds.get(master_id)
    return master_id, servant_id, bond_entry


def _extract_facet_stage_text(char_dir: Path, prof: dict[str, Any], target_stage: int) -> str:
    """从角色 facets/*.md 的『## 综合契约状态切片』截取当前羁绊阶段对应片段。"""
    facets = prof.get("facets") if isinstance(prof.get("facets"), dict) else {}
    if not facets:
        return ""
    chosen_file = ""
    for fmeta in facets.values():
        if isinstance(fmeta, dict) and fmeta.get("default") and fmeta.get("file"):
            chosen_file = str(fmeta["file"])
            break
    if not chosen_file:
        first_meta = next((m for m in facets.values() if isinstance(m, dict) and m.get("file")), None)
        if first_meta:
            chosen_file = str(first_meta["file"])
    if not chosen_file:
        return ""
    fpath = char_dir / "facets" / chosen_file
    if not fpath.is_file():
        return ""
    try:
        text = fpath.read_text(encoding="utf-8")
    except Exception:
        return ""
    stage_idx = max(0, min(4, int(target_stage)))
    stage_names = ("阶段一", "阶段二", "阶段三", "阶段四", "阶段五")
    header_prefix = f"### {stage_names[stage_idx]}"
    pos = text.find(header_prefix)
    if pos == -1:
        return ""
    body = text[pos:]
    lines = body.splitlines()
    if not lines:
        return ""
    picked: list[str] = []
    for line in lines[1:]:
        if line.startswith("### ") or line.startswith("## "):
            break
        s = line.strip()
        if s:
            picked.append(s)
    return " ".join(picked).strip()[:280]


def _load_servant_dream_hint(servant_id: str, target_stage: int, session_id: str) -> str:
    """按优先级从角色档案读取当前羁绊阶段可揭示的梦境素材提示（局内 → 全局角色库 → facets 切片兜底）。"""
    sess_dir = get_session_dir(session_id) / "characters" / servant_id
    global_dir = Path(__file__).resolve().parents[2] / "data" / "lore" / "characters" / servant_id
    prof: dict[str, Any] = {}
    chosen_dir: Path | None = None
    for cand_dir in (sess_dir, global_dir):
        pf = cand_dir / "profile.json"
        if pf.is_file():
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
                chosen_dir = cand_dir
                break
            except Exception:
                continue

    mp = prof.get("motivation_profile") if isinstance(prof.get("motivation_profile"), dict) else {}
    dream_tiers = mp.get("dream_tiers") if isinstance(mp.get("dream_tiers"), dict) else {}
    tier_key = f"stage_{target_stage}"
    if dream_tiers.get(tier_key):
        return str(dream_tiers[tier_key]).strip()

    bl = mp.get("bond_layers") if isinstance(mp.get("bond_layers"), dict) else {}
    if target_stage >= 3 and bl.get("high"):
        return str(bl["high"]).strip()
    if target_stage >= 2 and bl.get("mid"):
        return str(bl["mid"]).strip()
    if target_stage >= 1 and bl.get("low"):
        return str(bl["low"]).strip()

    # 全局 333 名从者复用：自动截取 facets/*.md 对应羁绊阶段切片 + grail_wish 核心线索
    parts: list[str] = []
    search_dirs = [d for d in (chosen_dir, global_dir) if d is not None]
    seen_dirs: set[Path] = set()
    for d in search_dirs:
        if d in seen_dirs:
            continue
        seen_dirs.add(d)
        slice_txt = _extract_facet_stage_text(d, prof, target_stage)
        if slice_txt:
            parts.append(f"【本档态度切片】{slice_txt}")
            break
    gw = mp.get("grail_wish") if isinstance(mp.get("grail_wish"), dict) else {}
    if target_stage >= 3 and gw.get("true_desire"):
        parts.append(f"【深层执念】{str(gw['true_desire']).strip()}")
    if target_stage >= 2 and gw.get("rewrite_hint"):
        parts.append(f"【松动方向】{str(gw['rewrite_hint']).strip()}")
    if parts:
        return "；".join(parts) + "（请据此结合该从者生平演绎一次简短梦境碎片）"
    return f"请依据 get_lore('{servant_id}') 当前羁绊阶段切片，只演绎本档新解锁的生平碎片。"


def _evaluate_bond_dream_queue(
    state: dict[str, Any],
    shadow: dict[str, Any],
    base_day: int,
    base_hour: int,
    cur_day: int,
    cur_hour: int,
    session_id: str,
) -> list[dict[str, Any]]:
    """
    纯粹由羁绊跨档驱动的入睡梦境触发器：
    - 仅当跨越夜晚/清晨（cur_day > base_day，或同日凌晨跨过 06:00）且 current_stage > dreamed_stage 时排队。
    - 绝不靠计时器乱放梦；同一羁绊档位演过一次后永不重复。
    """
    crossed_night = (cur_day > base_day) or (cur_day == base_day and base_hour < 6 and cur_hour >= 6)
    if not crossed_night:
        return []

    pair = _resolve_contracted_pair(state)
    if not pair:
        return []
    master_id, servant_id, bond_entry = pair
    current_stage = _bond_stage_index(bond_entry)
    if current_stage <= 0:
        return []

    dream_map = shadow.setdefault("dream_sync", {})
    pair_key = f"{master_id}::{servant_id}"
    entry = dream_map.setdefault(pair_key, {
        "master_id": master_id,
        "servant_id": servant_id,
        "dreamed_stage": 0,
        "last_dream_day": None,
        "pending_cue": None,
    })
    dreamed_stage = int(entry.get("dreamed_stage", 0))
    if current_stage <= dreamed_stage:
        return []

    existing = entry.get("pending_cue")
    if isinstance(existing, dict) and int(existing.get("target_stage", 0)) >= current_stage:
        return []

    reveal_tier = min(3, current_stage)
    cue = {
        "pair_key": pair_key,
        "master_id": master_id,
        "servant_id": servant_id,
        "prev_dreamed_stage": dreamed_stage,
        "target_stage": current_stage,
        "bond_label": f"羁绊 {current_stage + 1}",
        "triggered_day": cur_day,
        "master_memory_reveal_tier": reveal_tier,
        "master_memory_reveal_label": _MASTER_REVEAL_LABELS.get(reveal_tier, _MASTER_REVEAL_LABELS[0]),
        "servant_memory_hint": _load_servant_dream_hint(servant_id, current_stage, session_id),
        "delivered": False,
        "instruction": (
            f"【羁绊跨档梦境同步】已跨入「羁绊 {current_stage + 1}」。"
            "本幕入睡/歇息过渡时请安排一次简短梦境同步，只演本档新解锁的记忆片段；"
            "严禁透支更高羁绊的秘密，提交本幕后引擎会自动标记本档已完成、不会重复做梦。"
        ),
    }
    entry["pending_cue"] = cue
    return [{
        "pair_key": pair_key,
        "target_stage": current_stage,
        "bond_label": cue["bond_label"],
    }]


def _get_dream_sync_brief(
    state: dict[str, Any],
    shadow: dict[str, Any],
    session_id: str,
) -> dict[str, Any] | None:
    """读取当前主从契约对的记忆揭示权限与待演梦境提示；读取时标记 delivered=True。"""
    pair = _resolve_contracted_pair(state)
    if not pair:
        return None
    master_id, servant_id, bond_entry = pair
    current_stage = _bond_stage_index(bond_entry)
    reveal_tier = min(3, current_stage)
    out: dict[str, Any] = {
        "bond_stage": current_stage,
        "master_memory_reveal_tier": reveal_tier,
        "master_memory_reveal_label": _MASTER_REVEAL_LABELS.get(reveal_tier, _MASTER_REVEAL_LABELS[0]),
        "dream_sync_cue": None,
    }
    dream_map = shadow.get("dream_sync")
    if isinstance(dream_map, dict):
        entry = dream_map.get(f"{master_id}::{servant_id}")
        cue = entry.get("pending_cue") if isinstance(entry, dict) else None
        if isinstance(cue, dict):
            if not cue.get("delivered"):
                cue["delivered"] = True
                save_world_shadow(shadow, session_id)
            out["dream_sync_cue"] = {
                k: v for k, v in cue.items() if k != "delivered"
            }
    return out


def ack_delivered_dream_cues(state: dict[str, Any], session_id: str | None = None) -> list[str]:
    """在 commit_turn 时消费已通过 get_scene_brief 交付给导演的梦境提示，推进 dreamed_stage 防重复。"""
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid)
    if not isinstance(shadow, dict):
        return []
    dream_map = shadow.get("dream_sync")
    if not isinstance(dream_map, dict):
        return []
    acked: list[str] = []
    dirty = False
    for pair_key, entry in dream_map.items():
        if not isinstance(entry, dict):
            continue
        cue = entry.get("pending_cue")
        if isinstance(cue, dict) and cue.get("delivered"):
            target_stage = int(cue.get("target_stage", 0))
            entry["dreamed_stage"] = max(int(entry.get("dreamed_stage", 0)), target_stage)
            entry["last_dream_day"] = int(state.get("glo_day", cue.get("triggered_day") or 1))
            entry["pending_cue"] = None
            acked.append(pair_key)
            dirty = True
    if dirty:
        save_world_shadow(shadow, sid)
    return acked


def pop_scene_event_bg(location_id: str, session_id: str = DEFAULT_SESSION_ID) -> str | None:
    """读取并一次性标记当前地点待演事件的 bg_id，防止旧事件图片永久锁死该地点。"""
    if not location_id:
        return None
    shadow = load_world_shadow(session_id)
    if shadow is None:
        return None
    for ev in shadow.get("pending_scene_events") or []:
        if ev.get("location_id") == location_id and ev.get("bg_id") and not ev.get("bg_applied"):
            ev["bg_applied"] = True
            save_world_shadow(shadow, session_id)
            return str(ev["bg_id"])
    return None


def inspect_scene_facts(
    state: dict[str, Any],
    session_id: str | None = None,
    location_id: str | None = None,
    target_id: str | None = None,
    max_deep_facts: int = 3,
) -> dict[str, Any]:
    """
    玩家主动勘查现场或魔术探查时调用：解锁当前地点/目标关联的 deep 深层线索，
    并加入 unlocked_deep_ids 使 commit_turn 的 reveal_fact 合法通过校验。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid)
    if shadow is None:
        return {"ok": True, "location_id": location_id or state.get("glo_location", ""), "deep_facts": []}

    loc_id = location_id or str(state.get("glo_location", ""))
    ent_filter = {target_id} if target_id else (set(state.get("present_entities") or []) if not location_id else set())
    matched = _matching_active_facts(
        shadow,
        state,
        visibility="deep",
        location_id=loc_id,
        entity_filter=ent_filter,
    )[:max(1, int(max_deep_facts))]

    cur_day = int(state.get("glo_day", 1))
    cur_slot = str(state.get("glo_time", "深夜"))
    cur_turn = int(state.get("glo_turn", 0))

    unlocked = set(shadow.get("unlocked_deep_ids") or [])
    views = []
    for f in matched:
        unlocked.add(f["fact_id"])
        views.append(_enrich_fact_view(f, cur_day, cur_slot, cur_turn))

    shadow["unlocked_deep_ids"] = sorted(unlocked)
    save_world_shadow(shadow, sid)
    return {
        "ok": True,
        "location_id": loc_id,
        "target_id": target_id,
        "deep_facts": views,
    }


def get_allowed_fact_ids(state: dict[str, Any], session_id: str | None = None) -> set[str] | None:
    """
    计算本回合允许在 commit_turn.events[].reveal_fact 中引用的 fact_id 集合：
    - 若当前局未初始化 world_shadow.json（兼容旧测试），返回 None（不拦截）；
    - 若已初始化，仅允许：已揭晓（revealed_facts） + 当前可见 surface 痕迹 + 主动勘查解锁的 unlocked_deep_ids。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    shadow = load_world_shadow(sid)
    if shadow is None:
        return None

    allowed = set(state.get("revealed_facts") or [])
    allowed.update(shadow.get("unlocked_deep_ids") or [])
    visible_surface = _matching_active_facts(
        shadow,
        state,
        visibility="surface",
        location_id=str(state.get("glo_location", "")),
        entity_filter=set(state.get("present_entities") or []),
    )
    for f in visible_surface:
        allowed.add(f["fact_id"])
    return allowed


def mark_facts_revealed(
    state: dict[str, Any],
    fact_ids: list[str],
    session_id: str | None = None,
) -> list[dict[str, Any]]:
    """commit_turn 成功落账 reveal_fact 后，将对应痕迹转为 revealed（冷态），并返回已显影事实供记忆库索引。"""
    if not fact_ids:
        return []
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    revealed = list(state.get("revealed_facts") or [])
    for fid in fact_ids:
        if fid and fid not in revealed:
            revealed.append(fid)
    state["revealed_facts"] = revealed

    shadow = load_world_shadow(sid)
    if shadow is None:
        return []
    fid_set = set(fact_ids)
    changed = False
    matched_facts: list[dict[str, Any]] = []
    for f in shadow.get("facts_locked") or []:
        if f.get("fact_id") in fid_set:
            if f.get("status") != "revealed":
                f["status"] = "revealed"
                changed = True
            matched_facts.append(dict(f))
    if changed:
        save_world_shadow(shadow, sid)
    return matched_facts


# ==================== 超规格威胁感知、临时同盟与终局探测 ====================

def are_coalition_allies(shadow: dict[str, Any] | None, char_a: str, char_b: str) -> bool:
    """判定两名角色在暗箱中是否处于生效的临时同盟关系（同盟相遇不强制互殴）。"""
    if not shadow or not char_a or not char_b or char_a == char_b:
        return False
    for c in shadow.get("coalitions") or []:
        if not c.get("active", True):
            continue
        members = set(c.get("members") or [])
        if char_a in members and char_b in members:
            return True
    return False


def _get_player_controlled_ids(state: dict[str, Any]) -> list[str]:
    slot_bindings = state.get("slot_bindings") or {}
    raw_ids = [
        state.get("master_id"),
        state.get("player_servant"),
        slot_bindings.get("player_master"),
        slot_bindings.get("player_servant"),
    ]
    out: list[str] = []
    for cid in raw_ids:
        s = str(cid or "").strip()
        if s and s not in out:
            out.append(s)
    return out


def compute_player_threat_profile(
    state: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """比较玩家方最高灵格 tier 与本局其他角色中位 tier，输出纯客观定性档位。"""
    chars_dir = get_session_dir(session_id) / "characters"
    player_ids = set(_get_player_controlled_ids(state))
    player_tiers: list[float] = []
    other_tiers: list[float] = []
    if chars_dir.is_dir():
        for pf in chars_dir.glob("*/profile.json"):
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
            except Exception:
                continue
            cid = str(prof.get("id") or pf.parent.name).strip()
            t_val = prof.get("tier")
            if t_val is None:
                continue
            try:
                tf = float(t_val)
            except Exception:
                continue
            if cid in player_ids:
                player_tiers.append(tf)
            elif str(prof.get("status") or "alive") != "dead":
                other_tiers.append(tf)
    peak_tier = max(player_tiers) if player_tiers else 0.0
    if other_tiers:
        s_tiers = sorted(other_tiers)
        mid = len(s_tiers) // 2
        median_tier = s_tiers[mid] if len(s_tiers) % 2 == 1 else (s_tiers[mid - 1] + s_tiers[mid]) / 2.0
    else:
        median_tier = 3.0

    gap = peak_tier - median_tier
    if peak_tier >= 6.0 or (peak_tier >= 4.0 and gap >= 2.0):
        level = "anomaly"
    elif peak_tier >= 4.0 and gap >= 1.0:
        level = "overwhelming"
    else:
        level = "normal"

    return {
        "level": level,
        "player_peak_tier": peak_tier,
        "scenario_median_tier": round(median_tier, 2),
    }


def record_player_threat_exposure(
    state: dict[str, Any],
    shadow: dict[str, Any],
    *,
    witnesses: list[str],
    evidence: str,
    location_id: str,
    day: int,
    time_slot: str,
    np_released: bool = False,
    public_rumor: bool = False,
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    迷雾严守版超规格威胁暴露登记：
    - 若玩家方藏拙未出手，aware_actors 始终为空；
    - 仅在正面碾压/宝具解放/公开高能余波时，将实际目击的非玩家角色记入 aware_actors。
    """
    prof = compute_player_threat_profile(state, session_id=session_id)
    ti = shadow.setdefault("player_threat_intel", {
        "level": "normal",
        "player_peak_tier": 0,
        "scenario_median_tier": 0,
        "aware_actors": {},
        "recent_evidence": [],
    })
    ti["level"] = prof["level"]
    ti["player_peak_tier"] = prof["player_peak_tier"]
    ti["scenario_median_tier"] = prof["scenario_median_tier"]

    if prof["level"] == "normal" and not (np_released and prof["player_peak_tier"] >= 5):
        return {"updated": False, "level": prof["level"], "new_witnesses": []}

    player_ids = set(_get_player_controlled_ids(state))
    alive_set = set(state.get("alive_masters") or []) | set(state.get("alive_servants") or [])
    aware_map = ti.setdefault("aware_actors", {})
    clean_ev = str(evidence or "").strip()[:100] or f"在 {location_id} 目击到异常规格的魔力与战力展现"
    new_witnesses: list[str] = []
    for wid in witnesses:
        w = str(wid or "").strip()
        if not w or w in player_ids:
            continue
        if alive_set and w not in alive_set:
            continue
        if w not in aware_map:
            aware_map[w] = {
                "since_day": int(day),
                "evidence": clean_ev,
                "source": "direct_witness",
            }
            new_witnesses.append(w)

    recent = list(ti.get("recent_evidence") or [])
    recent.append({
        "day": int(day),
        "time_slot": str(time_slot or ""),
        "location_id": str(location_id or ""),
        "evidence": clean_ev,
        "np_released": bool(np_released),
        "public_rumor": bool(public_rumor),
    })
    ti["recent_evidence"] = recent[-6:]

    if public_rumor and location_id:
        for f in shadow.get("facts_locked") or []:
            if f.get("location_id") == location_id and f.get("status") == "active":
                f["public_rumor"] = True

    return {"updated": True, "level": prof["level"], "new_witnesses": new_witnesses}


def _grant_player_loc_to_actor(
    shadow: dict[str, Any],
    *,
    location_id: str,
    actor_id: str,
    evidence: str,
    source: str,
    day: int,
) -> bool:
    lid = str(location_id or "").strip()
    aid = str(actor_id or "").strip()
    if not lid or not aid:
        return False
    kmap = shadow.setdefault("known_player_locations", {})
    entry = kmap.setdefault(lid, {"active": True, "by_actors": {}, "last_exposed_day": int(day)})
    entry["active"] = True
    entry["last_exposed_day"] = int(day)
    by_actors = entry.setdefault("by_actors", {})
    if aid in by_actors:
        return False
    by_actors[aid] = {
        "since_day": int(day),
        "evidence": str(evidence or "").strip()[:100] or f"在 {lid} 发现目标踪迹",
        "source": str(source or "direct_witness"),
    }
    return True


def record_player_location_exposure(
    state: dict[str, Any],
    shadow: dict[str, Any],
    *,
    location_id: str,
    witnesses: list[str],
    evidence: str,
    day: int,
    source: str = "direct_witness",
    public_rumor: bool = False,
) -> dict[str, Any]:
    """登记某敌方/阵营客观察觉玩家落脚点/据点（严禁无依据全图共享）。"""
    lid = str(location_id or "").strip()
    if not lid:
        return {"updated": False, "location_id": "", "new_actors": []}
    player_ids = set(_get_player_controlled_ids(state))
    alive_set = set(state.get("alive_masters") or []) | set(state.get("alive_servants") or [])
    new_actors: list[str] = []
    for wid in witnesses:
        w = str(wid or "").strip()
        if not w or w in player_ids:
            continue
        if alive_set and w not in alive_set:
            continue
        if _grant_player_loc_to_actor(
            shadow, location_id=lid, actor_id=w, evidence=evidence, source=source, day=day
        ):
            new_actors.append(w)
    if public_rumor:
        if _grant_player_loc_to_actor(
            shadow,
            location_id=lid,
            actor_id="__public__",
            evidence=evidence or f"{lid} 传出异常波动风声",
            source="public_rumor",
            day=day,
        ):
            new_actors.append("__public__")
    return {"updated": bool(new_actors), "location_id": lid, "new_actors": new_actors}


def get_known_player_locations_for_actor(
    shadow: dict[str, Any] | None,
    actor_id: str,
) -> dict[str, dict[str, Any]]:
    """返回指定非玩家角色（及其活跃同盟）目前合法掌握的玩家落脚点字典。"""
    if not isinstance(shadow, dict) or not actor_id:
        return {}
    kmap = shadow.get("known_player_locations") or {}
    if not isinstance(kmap, dict) or not kmap:
        return {}
    mates: set[str] = {actor_id, "__public__"}
    for c in shadow.get("coalitions") or []:
        if isinstance(c, dict) and c.get("active", True):
            members = {str(m).strip() for m in (c.get("members") or []) if str(m).strip()}
            if actor_id in members:
                mates.update(members)
    out: dict[str, dict[str, Any]] = {}
    for lid, entry in kmap.items():
        if not isinstance(entry, dict) or not entry.get("active", True):
            continue
        by_map = entry.get("by_actors") or {}
        for m in mates:
            if m in by_map:
                out[str(lid)] = dict(by_map[m])
                break
    return out


def is_player_loc_known_to(
    shadow: dict[str, Any] | None,
    actor_id: str,
    location_id: str,
) -> bool:
    lid = str(location_id or "").strip()
    if not lid:
        return False
    return lid in get_known_player_locations_for_actor(shadow, actor_id)


def clear_player_location_exposure(
    shadow: dict[str, Any],
    *,
    location_id: str | None = None,
    actor_id: str | None = None,
) -> int:
    """玩家反追踪/清除眼线/隐匿结界后，作废对应的已暴露坐标记录。"""
    kmap = shadow.get("known_player_locations") or {}
    if not isinstance(kmap, dict):
        return 0
    cleared = 0
    targets = [location_id] if location_id else list(kmap.keys())
    for lid in targets:
        entry = kmap.get(lid)
        if not isinstance(entry, dict) or not entry.get("active", True):
            continue
        if actor_id:
            if actor_id in (entry.get("by_actors") or {}):
                entry["by_actors"].pop(actor_id, None)
                cleared += 1
                if not entry["by_actors"]:
                    entry["active"] = False
        else:
            entry["active"] = False
            entry["by_actors"] = {}
            cleared += 1
    return cleared


def _collect_pending_summon_ids(state: dict[str, Any]) -> set[str]:
    wr = state.get("war_roster") or {}
    ids: set[str] = set()
    for entry in wr.get("pending_summons") or []:
        if str(entry.get("status") or "").upper() in ("CANCELLED", "CANCELED", "RESOLVED", "FAILED"):
            continue
        for k in ("master_id", "servant_id", "char_id"):
            val = str(entry.get(k) or "").strip()
            if val:
                ids.add(val)
    return ids


def _has_active_pending_summons(state: dict[str, Any]) -> bool:
    wr = state.get("war_roster") or {}
    for entry in wr.get("pending_summons") or []:
        if str(entry.get("status") or "SCHEDULED").upper() in ("SCHEDULED", "READY", "PENDING"):
            return True
    return False


def compute_reachable_timeline_events(
    state: dict[str, Any],
    shadow: dict[str, Any] | None,
    timeline_events: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    精确计算当前分支剩余仍可触发的原作时间线节点数：
    - 兼容现代 window（day_range / day+time_slot+hour）与旧式 day/time_slot/required 两种结构；
    - 剔除已被互斥路线锁排除、被 forbidden_flags 锁死、偏离度超限、核心角色永久退场或已过时间窗的节点。
    """
    sh = shadow or {}
    events_state = sh.get("events_state") or {}
    locked_routes = sh.get("locked_routes") or {}
    route_groups = sh.get("route_groups") or {}
    known_tokens = set(sh.get("world_flags") or []) | set(state.get("revealed_facts") or [])
    div_idx = int(sh.get("divergence_index", 0))

    cur_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    cur_slot = str(state.get("glo_time") or "深夜")
    cur_hour = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(cur_slot, 22)
    cur_abs_h = hour_to_absolute_index(cur_day, cur_hour)

    pending_ids = _collect_pending_summon_ids(state)
    alive_set = set(state.get("alive_masters") or []) | set(state.get("alive_servants") or []) | pending_ids
    permanent_absent = (
        set(state.get("dead_masters") or [])
        | set(state.get("dead_servants") or [])
        | set(state.get("departed_masters") or [])
    ) - pending_ids

    # 预建立 flag -> route_group 反向索引，快速识别被互斥锁排除的路线前提
    flag_to_group: dict[str, str] = {}
    for gname, members in route_groups.items():
        for m in members or []:
            flag_to_group[str(m)] = str(gname)

    reachable_ids: list[str] = []
    last_reachable_day: int | None = None
    total = 0

    for ev in timeline_events or []:
        if not isinstance(ev, dict):
            continue
        eid = str(ev.get("id") or "").strip()
        if not eid:
            continue
        total += 1

        if events_state.get(eid, "pending") not in ("pending", "preparing"):
            continue

        # 1. 路线互斥检查
        r_group = str(ev.get("route_group") or "").strip()
        r_id = str(ev.get("route_id") or "").strip()
        if r_group and r_id and locked_routes.get(r_group) and locked_routes[r_group] != r_id:
            continue

        pre = ev.get("preconditions") or {}
        req_flags = set(pre.get("required_flags") or [])
        route_conflict = False
        for rf in req_flags:
            grp = flag_to_group.get(str(rf))
            if grp and locked_routes.get(grp) and locked_routes[grp] != str(rf):
                route_conflict = True
                break
        if route_conflict:
            continue

        # 2. 禁用旗标 / 偏离度上限
        forbid_tokens = set(pre.get("forbidden_flags") or []) | set(pre.get("forbidden_facts") or [])
        if forbid_tokens and (forbid_tokens & known_tokens):
            continue
        max_div = pre.get("max_divergence")
        if max_div is not None and div_idx > int(max_div):
            continue

        # 3. 存活与必到角色检查
        any_alive_refs = list(pre.get("any_alive") or [])
        if any_alive_refs and not any(_resolve_participant_ref(str(ref), state, alive_set) is not None for ref in any_alive_refs):
            continue

        parts = ev.get("participants") or {}
        req_refs = list(parts.get("required") or [])
        on_missing = ev.get("on_missing") or {}
        req_policy = str(on_missing.get("required") or on_missing.get("policy") or "INVALIDATED").upper()
        missing_permanent = False
        war_roster_cnt = state.get("war_roster") or {}
        war_slots_cnt = {
            str(k).lower(): v
            for k, v in ((war_roster_cnt.get("slots") or {}).items())
            if isinstance(v, dict)
        }
        for ref in req_refs:
            r_str = str(ref)
            if r_str.startswith("slot:"):
                slot_key = r_str.split(":", 1)[1].strip().lower()
                slot_info = war_slots_cnt.get(slot_key)
                if slot_info is not None:
                    origin = str(slot_info.get("origin") or "").strip().lower()
                    sv_id = str(slot_info.get("servant_id") or "").strip()
                    slot_mid = str(slot_info.get("master_id") or "").strip()
                    if origin and origin not in _CANON_SLOT_ORIGINS:
                        if origin == "player_servant":
                            p_mid = str(state.get("master_id") or "").strip()
                            m_meta = ((war_roster_cnt.get("masters") or {}).get(slot_mid)) or {}
                            m_status = str(m_meta.get("status") or "").strip().upper()
                            if not (slot_mid and slot_mid != "player_master" and slot_mid == p_mid and m_status != "DISPLACED"):
                                missing_permanent = True
                                break
                        else:
                            missing_permanent = True
                            break
                    elif sv_id and sv_id in permanent_absent and sv_id not in alive_set:
                        missing_permanent = True
                        break
                    continue
                bindings = {str(k).lower(): v for k, v in (state.get("slot_bindings") or {}).items()}
                bound = bindings.get(slot_key)
                if bound and bound in permanent_absent and bound not in alive_set:
                    missing_permanent = True
                    break
            elif r_str in permanent_absent and r_str not in alive_set:
                missing_permanent = True
                break
        if missing_permanent and (req_policy in ("SKIP", "INVALIDATED") or (r_group and r_id and locked_routes.get(r_group) != r_id)):
            continue

        # 4. 时间窗检查（兼容现代 window 与旧式顶层 day）
        win = ev.get("window")
        ev_end_day: int | None = None
        if isinstance(win, dict) and win:
            day_range = win.get("day_range")
            if isinstance(day_range, (list, tuple)) and len(day_range) == 2:
                ev_end_day = int(day_range[1])
                if cur_day > ev_end_day:
                    continue
            elif win.get("day") is not None:
                ev_end_day = int(win["day"])
                ev_abs = event_window_to_abs_hour(ev_end_day, win.get("time_slot"), win.get("hour"))
                if ev_abs < cur_abs_h:
                    continue
        elif ev.get("day") is not None:
            ev_end_day = int(ev["day"])
            if ev_end_day < cur_day:
                continue

        reachable_ids.append(eid)
        if ev_end_day is not None:
            last_reachable_day = ev_end_day if last_reachable_day is None else max(last_reachable_day, ev_end_day)

    return {
        "total": total,
        "reachable_count": len(reachable_ids),
        "reachable_ids": reachable_ids,
        "last_reachable_day": last_reachable_day,
    }


def _invoke_optional_scenario_end_hook(
    worldline: str,
    state: dict[str, Any],
    shadow: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """安全调用剧本 rules.py 中可选的 check_campaign_end(state, shadow) 钩子。"""
    import importlib.util
    from state_store import DATA_DIR

    rules_path = Path(DATA_DIR) / "lore" / "scenarios" / str(worldline or "") / "rules.py"
    if not rules_path.is_file():
        return None
    try:
        mod_name = f"_chaldea_end_hook_{worldline}"
        spec = importlib.util.spec_from_file_location(mod_name, rules_path)
        if not spec or not spec.loader:
            return None
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        fn = getattr(mod, "check_campaign_end", None)
        if not callable(fn):
            return None
        res = fn(state, shadow or {})
        return res if isinstance(res, dict) and res.get("ended") else None
    except Exception:
        return None


def _get_player_servant_ids(
    state: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> set[str]:
    """收集当前局所有归属玩家方的从者 ID（兼容主控从者模式、slot_bindings、war_roster 与 profile.master_id）。"""
    slot_bindings = state.get("slot_bindings") or {}
    sv_ids: set[str] = set()
    for raw in (state.get("player_servant"), slot_bindings.get("player_servant")):
        s = str(raw or "").strip()
        if s:
            sv_ids.add(s)

    player_master_ids = {
        str(x).strip()
        for x in (state.get("master_id"), slot_bindings.get("player_master"), "player_master")
        if str(x or "").strip()
    }

    wr_masters = (state.get("war_roster") or {}).get("masters") or {}
    if isinstance(wr_masters, dict):
        for pmid in player_master_ids:
            m_entry = wr_masters.get(pmid)
            if not isinstance(m_entry, dict):
                continue
            sid_one = str(m_entry.get("servant_id") or "").strip()
            if sid_one:
                sv_ids.add(sid_one)
            for s_item in m_entry.get("servant_ids") or []:
                s_str = str(s_item or "").strip()
                if s_str:
                    sv_ids.add(s_str)

    chars_dir = get_session_dir(session_id) / "characters"
    if chars_dir.is_dir() and player_master_ids:
        for sid in state.get("alive_servants") or []:
            s_str = str(sid or "").strip()
            if not s_str or s_str in sv_ids:
                continue
            pf = chars_dir / s_str / "profile.json"
            if not pf.is_file():
                continue
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
                if str(prof.get("master_id") or "").strip() in player_master_ids:
                    sv_ids.add(s_str)
            except Exception:
                continue
    return sv_ids


def evaluate_campaign_end_signals(
    state: dict[str, Any],
    shadow: dict[str, Any] | None,
    scenario_meta: dict[str, Any] | None,
    timeline_events: list[dict[str, Any]] | None,
    session_id: str = DEFAULT_SESSION_ID,
) -> tuple[dict[str, Any], str]:
    """
    三层终局探测第一层（纯客观 Python 黑盒探测）：
    返回 (updated_ending_state, ending_signal_hint)。
    """
    sh = shadow or {}
    meta = scenario_meta or {}
    worldline = str(state.get("worldline") or "")
    worldline_mode = str(state.get("worldline_mode") or "LOOSE").strip().upper()
    start_mode = str(state.get("start_mode") or "master").strip().lower()
    difficulty = str(state.get("difficulty") or "STANDARD").strip().upper()
    turn_no = int(state.get("glo_turn", 0))
    prev_es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    proposal = prev_es.get("proposal")
    last_archive_id = prev_es.get("last_archive_id")

    signals: list[dict[str, Any]] = []
    dead_masters = set(state.get("dead_masters") or [])
    dead_servants = set(state.get("dead_servants") or [])
    slot_bindings = state.get("slot_bindings") or {}

    # 1. 主角阵亡（BAD_END）
    if start_mode in ("servant", "inherit_servant"):
        p_ids = [str(state.get("player_servant") or ""), str(slot_bindings.get("player_servant") or "")]
        if any(pid and pid in dead_servants for pid in p_ids):
            signals.append({"code": "PLAYER_DEAD", "suggested_ending_type": "BAD_END", "detail": "玩家主控从者已阵亡退场"})
    else:
        p_ids = [str(state.get("master_id") or ""), str(slot_bindings.get("player_master") or "")]
        if any(pid and pid in dead_masters for pid in p_ids):
            signals.append({"code": "PLAYER_DEAD", "suggested_ending_type": "BAD_END", "detail": "玩家主控御主已阵亡"})

    # 2. 圣杯战争决出最后幸存者：区分「仅剩玩家方从者」与「仅剩他方/无从者」
    if bool(meta.get("supports_servants", True)) and turn_no >= 1 and not _has_active_pending_summons(state):
        alive_sv = list(state.get("alive_servants") or [])
        actors_map = sh.get("actors") or {}
        player_sv_ids = _get_player_servant_ids(state, session_id)
        player_alive_sv = [s for s in alive_sv if s in player_sv_ids]
        combatant_alive_sv = [
            s for s in alive_sv
            if str((actors_map.get(s) or {}).get("stance") or "active_combatant") != "territorial_neutral"
        ]
        rival_alive_sv = [s for s in combatant_alive_sv if s not in player_sv_ids]
        if len(player_alive_sv) >= 1 and len(rival_alive_sv) == 0:
            signals.append({
                "code": "PLAYER_LAST_SERVANT",
                "suggested_ending_type": "GOOD_END",
                "detail": "圣杯战争其余参战从者均已退场，仅剩玩家方从者存活（可进行圣杯许愿、破坏大圣杯或收束后日谈）",
            })
        elif len(combatant_alive_sv) <= 1:
            signals.append({
                "code": "WAR_CONCLUDED",
                "suggested_ending_type": "NORMAL_END",
                "detail": f"当前在世参战从者仅剩 {len(combatant_alive_sv)} 骑且无待召唤队列",
            })

    # 3. 绝望模式人理剪定（PRUNED_END）
    if difficulty == "DESPAIR" and int(sh.get("divergence_index", 0)) >= 100:
        signals.append({
            "code": "PRUNED_END",
            "suggested_ending_type": "PRUNED_END",
            "detail": "绝望模式下世界线偏离度已达剪定阈值",
        })

    # 4. 剧本专属终局钩子（可选）
    sc_end = _invoke_optional_scenario_end_hook(worldline, state, sh)
    if sc_end:
        signals.append({
            "code": "SCENARIO_END",
            "suggested_ending_type": str(sc_end.get("ending_type") or "TRUE_END"),
            "detail": str(sc_end.get("reason") or "已达成剧本专属终局条件"),
        })

    # 5. 非自由沙盒模式下，当前路线剩余可达原作节点归零
    is_free_sandbox = worldline_mode in ("SANDBOX", "FREE_SANDBOX")
    if not is_free_sandbox and turn_no >= 1 and timeline_events:
        reach = compute_reachable_timeline_events(state, sh, timeline_events)
        if reach["total"] > 0 and reach["reachable_count"] == 0:
            signals.append({
                "code": "TIMELINE_EXHAUSTED",
                "suggested_ending_type": "NORMAL_END",
                "detail": "当前路线分支下已无剩余可达的原作事件节点",
            })

    unlock_reasons: list[str] = []
    if is_free_sandbox:
        unlock_reasons.append("FREE_SANDBOX")
    for sig in signals:
        code = str(sig["code"])
        if code not in unlock_reasons:
            unlock_reasons.append(code)
    if proposal:
        unlock_reasons.append("AI_PROPOSED")

    can_conclude = bool(unlock_reasons)
    updated_es = {
        "can_conclude": can_conclude,
        "unlock_reasons": unlock_reasons,
        "end_signals": signals,
        "proposal": proposal,
        "last_archive_id": last_archive_id,
    }

    hint = ""
    has_active_proposal = isinstance(proposal, dict) and not proposal.get("dismissed_by_player", False)
    if signals and str(state.get("phase") or "ACTIVE") == "ACTIVE" and not has_active_proposal:
        sig_desc = "、".join(f"{s['code']}（{s['detail']}）" for s in signals)
        hint = (
            f"【终局信号提醒】本局已触及客观终局条件：{sig_desc}。"
            "请先自然推进并写完后日谈/终幕演出；当你认为收束完毕时，"
            "调用 propose_ending(ending_type, ending_title, summary_preview) "
            "向玩家弹出「结团 · 进入幕间 / 不结团 · 继续扮演」选择，绝不绕过玩家直接调用 archive_campaign。"
        )
    return updated_es, hint
