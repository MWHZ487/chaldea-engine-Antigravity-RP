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
from scenario_sdk import normalize_worldline_mode
from lore_loader import load_scenario_meta, load_session_timeline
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

    allowed_pool = [
        l for l in loc_ids
        if (not _is_restricted_location(l, locations)) or (l in own_whitelist)
    ] or list(loc_ids)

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
    if val <= 30:
        return "CONVERGENCE"
    if val <= 65:
        return "DRIFT"
    if val <= 85:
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


def init_world_shadow(
    state: dict[str, Any],
    scenario_id: str,
    locations: dict[str, dict[str, Any]],
    session_id: str = DEFAULT_SESSION_ID,
    activity_weights: dict[str, float] | None = None,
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
    for idx, cid in enumerate(all_alive):
        prof = _read_session_char_profile(cid, session_id)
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

        actors[cid] = {
            "location_id": loc_id,
            "home_base": home_base,
            "patrol_zone": patrol_zone,
            "roam_mode": roam_mode,
            "base_lost": False,
            "away_slots": 0,
            "activity_weight": max(0.0, w),
            "is_player": is_player,
            "class_name": prof.get("class_name"),
            "released_to_sandbox": False,
            "last_acted_slot": -1,
            "hidden_wounds": [],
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


def _bump_divergence(shadow: dict[str, Any], state: dict[str, Any], delta: int) -> None:
    if not delta:
        return
    shadow["divergence_index"] = max(0, min(100, int(shadow.get("divergence_index", 0)) + int(delta)))
    diff = str(state.get("difficulty", "STANDARD"))
    band = compute_divergence_band(shadow["divergence_index"], diff)
    shadow["counter_force_active"] = (diff == "DESPAIR" and band in ("SINGULARITY", "PRUNING_ALERT"))
    state["divergence_band"] = band


def _resolve_participant_ref(ref: str, state: dict[str, Any], alive_set: set[str]) -> str | None:
    if ref.startswith("slot:"):
        slot_key = ref.split(":", 1)[1].strip().lower()
        bindings = {str(k).lower(): v for k, v in (state.get("slot_bindings") or {}).items()}
        bound = bindings.get(slot_key)
        return bound if (bound and bound in alive_set) else None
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
    对当前窗口内的 pending 剧本事件执行 4 档缺失降级裁决：
    - 若提供 abs_hour_range=(start_exclusive, end_inclusive)，则只要事件绝对小时落在该区间内即触发（长活动/跨夜绝不漏检）；
    - 否则按旧 (cur_day, cur_slot) 精确匹配。
    """
    mode = normalize_worldline_mode(state.get("worldline_mode"))
    if mode == "SANDBOX":
        return []

    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    revealed_set = set(state.get("revealed_facts") or [])
    events_state = shadow.setdefault("events_state", {})
    outcomes: list[dict[str, Any]] = []

    for ev in timeline_events:
        eid = str(ev.get("id") or "")
        if not eid or events_state.get(eid, "pending") not in ("pending", "preparing"):
            continue
        win = ev.get("window") or {}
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
        max_div = pre.get("max_divergence")
        if max_div is not None and int(shadow.get("divergence_index", 0)) > int(max_div):
            events_state[eid] = "invalidated"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "invalidated", "reason": "divergence_exceeded"})
            continue

        world_flags_set = set(shadow.get("world_flags") or [])
        known_tokens = revealed_set | world_flags_set

        req_tokens = set(pre.get("required_facts") or []) | set(pre.get("required_flags") or [])
        if req_tokens and not req_tokens.issubset(known_tokens):
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "precondition_facts_missing"})
            continue

        forbid_tokens = set(pre.get("forbidden_flags") or []) | set(pre.get("forbidden_facts") or [])
        if forbid_tokens and (forbid_tokens & known_tokens):
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "forbidden_flag_active"})
            continue

        # 倾向检定（STRICT 必过，LOOSE 按 tendency 概率；fixity=fixed 的既定事件不掷骰）
        tendency = float(ev.get("tendency", 1.0))
        if str(ev.get("fixity") or "").lower() != "fixed" and mode != "STRICT" and tendency < 1.0 and rng.random() > tendency:
            events_state[eid] = "skipped"
            clear_preparing_record(shadow, eid)
            outcomes.append({"event_id": eid, "status": "skipped", "reason": "tendency_not_triggered"})
            continue

        parts = ev.get("participants") or {}
        req_refs = list(parts.get("required") or [])
        opt_refs = list(parts.get("optional") or [])
        on_missing = ev.get("on_missing") or {}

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
        div_delta = int(on_missing.get("divergence_delta", 10))

        # 处理核心必到角色缺失：4 档降级 SKIP / DROP_OPTIONAL / SUBSTITUTE / MUTATE -> 兜底 INVALIDATED
        if missing_req:
            req_policy = str(on_missing.get("required") or "INVALIDATED").upper()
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
                        "note": "原定核心角色缺席，事件已按变体后果演进。",
                    })
                outcomes.append({"event_id": eid, "status": "mutated", "missing": missing_req})
                continue

            if missing_req:
                # 兜底：INVALIDATED + 偏离度累加 + 释放受波及存活角色进入沙盒
                events_state[eid] = "invalidated"
                clear_preparing_record(shadow, eid)
                _bump_divergence(shadow, state, div_delta)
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

        # 事件满足条件，落标路线互斥与 on_trigger 标志，再按玩家是否在场分流
        on_trig = ev.get("on_trigger") or {}
        trig_add = list(on_trig.get("set_flags") or [])
        if r_group and r_id:
            trig_add.append(r_id)
        if trig_add or on_trig.get("clear_flags"):
            _apply_world_flags(
                shadow,
                add_flags=trig_add,
                clear_flags=list(on_trig.get("clear_flags") or []),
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

    if hours is not None:
        elapsed_hours = max(0, int(hours))
        base_hour = int(start_hour if start_hour is not None else state.get("glo_hour", SLOT_DEFAULT_HOUR.get(base_slot, 22)))
        cur_day, cur_hour, cur_slot = advance_day_and_hour(base_day, base_hour, elapsed_hours)
        if elapsed_hours > 0:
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

    # 仅按最终落定新时段执行一次随机抽人（避免跨多时段一次塞爆 pending_shadow_jobs）
    weighted_pool: list[tuple[str, float]] = []
    for cid, meta in sorted(actors.items()):
        if cid not in alive_set:
            continue
        if meta.get("is_player") or cid in present_set or cid in already_queued or cid in prep_busy:
            continue
        w = float(meta.get("activity_weight", 0.0))
        if w <= 0.0:
            continue  # 硬铁律：activity_weight == 0 永不被随机抽中
        # 脱离原著进入沙盒的角色微升活跃度
        eff_w = w * (1.25 if meta.get("released_to_sandbox") else 1.0)
        weighted_pool.append((cid, eff_w))

    picked_ids = _weighted_sample_without_replacement(weighted_pool, max_rolls, roller)
    for cid in picked_ids:
        meta = actors[cid]
        cur_loc = meta.get("location_id") or loc_ids[0]
        # 按基地锚定 + 活动圈 + 禁区过滤生成 1–3 个候选地点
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

        # 预检测候选目标点是否驻有其他非在场敌对角色 -> 若有，提前用 Python 算好硬胜负原子
        clash_verdict = None
        co_actor = None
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
            "day": cur_day,
            "time_slot": cur_slot,
            "clash_verdict": clash_verdict,
        }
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
        "silent_returns": silent_returns,
        "rolled_jobs": rolled_jobs,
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
        div_delta = max(div_delta, 10)
    elif isinstance(clash_verdict, dict) and clash_verdict.get("major_upset"):
        div_delta = max(div_delta, 8)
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
        "action_summary": str(act_payload.get("action_summary") or ""),
        "clash_verdict": clash_verdict,
        "fact_ids": [f["fact_id"] for f in created_facts],
    }
    chronicle_path = append_npc_chronicle(char_id, chronicle_entry, session_id=sid)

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

    return {
        "ok": True,
        "char_id": char_id,
        "target_location": target_loc,
        "chronicle_file": f"data/sessions/{sid}/npc_chronicle/{chronicle_path.name}",
        "fact_ids": [f["fact_id"] for f in created_facts],
        "divergence_band": state.get("divergence_band", "CONVERGENCE"),
        "remaining_shadow_jobs": len(shadow["pending_shadow_jobs"]),
    }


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
    return {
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
        "command_seals": int(state.get("command_seals", 3)),
        "seal_armed": bool(state.get("seal_armed", False)),
        "pending_shadow_jobs": list(shadow.get("pending_shadow_jobs") or []),
        "pending_scene_events": scene_events,
        "surface_facts": top_surface,
        "hidden_surface_overflow_count": overflow,
    }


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
