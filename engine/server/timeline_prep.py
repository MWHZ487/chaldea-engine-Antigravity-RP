"""
Chaldea Engine · 时间轴事件战前筹备预热、提前锁人赶路与截胡降级模块（timeline_prep.py）

核心职责（挂载于 engine/server/world_sim.py）：
1. 提前 4~8 小时前瞻（Lookahead Window）：
   - 在 tick_world_shadow 推进时间时，向前扫描未来 (cur_abs_hour, cur_abs_hour + lookahead_hours] 窗口内的 pending 事件；
   - 满足前置条件与存活校验的事件自动从 pending 转入 preparing（战前筹备态）。
2. 筹备期锁人与分阶段赶路（Anti-Teleportation Staging）：
   - 距离正戏 > 4 小时（约 2 个时段前）：将非在场核心执行人先收拢回各自 home_base（工房/据点整备术式），若无据点则提前潜入事发地；
   - 距离正戏 <= 4 小时（约 1 个时段前）：将非在场核心执行人暗箱坐标推进至事件目标 location_id 踩点布阵；
   - 全程加入 busy_actors 忙碌锁，禁止静默回巢引力拉回，也禁止随机闲逛抽样器将其抽去无关街区。
3. 自动投放下风口前兆物证（Foreshadowing Clues）：
   - 事件首次转入 preparing 时，优先读取事件配置的 prep_clue，未配置时按事件类型自动合成不剧透真名的表层（surface）与深层（deep）物理前兆线索写入目标地点；
   - 玩家路过可见表层异样，主动调用 inspect_scene（魔眼/魔术探查）可提前看破数小时内将有行动。
4. 筹备期玩家截胡与重创降级（Pre-Event Disruption Downgrade）：
   - 若筹备期间玩家写入破坏旗标（<event_id>_disrupted 或 <location_id>_prep_destroyed），正戏到点直接流产（invalidated）；
   - 若筹备期间核心执行人被玩家撞破并打进重伤/因果庇护戒备态（plot_alert[cid] == True 或核心躯干/四肢受损），正戏到点时不再满状态强行爆发，自动降级为 mutated（变体残缺后果）或 invalidated，并推高世界线偏移度。
"""

from __future__ import annotations

from typing import Any, Callable

DEFAULT_LOOKAHEAD_HOURS: int = 8
NEAR_STAGING_HOURS: int = 4

SLOT_DEFAULT_HOUR_FALLBACK: dict[str, int] = {
    "清晨": 6,
    "午后": 13,
    "黄昏": 17,
    "深夜": 22,
}

CORE_COMBAT_BODY_PARTS: tuple[str, ...] = (
    "head",
    "chest",
    "left_arm",
    "right_arm",
    "legs",
)


def compute_event_abs_hour(
    ev: dict[str, Any],
    slot_hour_map: dict[str, int] | None = None,
) -> int | None:
    """将 timeline_events.json 条目的 window 转换为绝对小时索引（Day 1 00:00 为 0）。兼容旧式顶层 day/time_slot。"""
    win = ev.get("window")
    if not isinstance(win, dict) or (win.get("day") is None and win.get("day_range") is None):
        if ev.get("day") is not None:
            win = {"day": ev["day"], "time_slot": ev.get("time_slot"), "hour": ev.get("hour")}
        else:
            return None
    if win.get("day") is None:
        return None
    day = int(win["day"])
    smap = slot_hour_map or SLOT_DEFAULT_HOUR_FALLBACK
    if win.get("hour") is not None:
        hour = int(win["hour"]) % 24
    else:
        slot = str(win.get("time_slot") or "深夜").strip()
        hour = int(smap.get(slot, 22))
    return (day - 1) * 24 + hour


def _synthesize_prep_clues(ev: dict[str, Any]) -> tuple[str, str]:
    """当旧版 timeline_events.json 未显式声明 prep_clue 时，按事件语义生成零真名剧透的型月物理前兆。"""
    explicit = ev.get("prep_clue") or ev.get("prep_clues")
    if isinstance(explicit, dict):
        s_clue = str(explicit.get("surface") or explicit.get("surface_clue") or "").strip()
        d_clue = str(explicit.get("deep") or explicit.get("deep_clue") or "").strip()
        if s_clue or d_clue:
            return (
                s_clue or "周遭空气略显紧绷，暗处似乎刚有人完成过一轮踩点。",
                d_clue or "经魔术探查可辨：隐蔽处留有尚未激发的预备术式残响，数小时内此处将有行动展开。",
            )
    elif isinstance(explicit, str) and explicit.strip():
        return (
            explicit.strip(),
            "经魔术探查可辨：隐蔽处留有尚未激发的预备术式残响，数小时内此处将有行动展开。",
        )

    blob = f"{ev.get('id', '')} {ev.get('title', '')} {ev.get('brief', '')}".lower()
    if any(k in blob for k in ("结界", "神殿", "柳洞寺", "灵脉", "boundary", "temple", "ritual", "caster")):
        return (
            "空气里浮着一丝极淡的臭氧涩味，廊角与阴影处的虫鸣声不知何时彻底断绝了",
            "墙基与灵脉节点暗处已钉入尚未激活的预备术式楔子，魔力正缓慢向阵眼汇聚，预计数小时内便会正式发动",
        )
    if any(k in blob for k in ("暗杀", "灭口", "潜伏", "偷袭", "assassin", "ambush", "stalk")):
        return (
            "风向未变，高处檐角或林影间却偶尔掠过一道令后颈发凉的视线感",
            "气息遮断的余波残留在高处死角，有人已提前封锁了退路并完成猎杀踩点，只等入夜或时机成熟",
        )
    if any(k in blob for k in ("交锋", "遭遇", "追击", "侦察", "巡查", "duel", "clash", "scout", "lancer", "archer")):
        return (
            "附近街区的飞鸟与野猫成群惊散，高处铁架边缘残留着刚落脚不久的轻捷踏痕",
            "高处屋脊与制高点残留着非人级高速起落的魔力震荡，似乎有人已将此片区域锁定为接下来的交战或索敌目标",
        )
    return (
        "这片区域的气氛比平日异样冷清，暗处似乎有人刚刚完成过一轮事前布置",
        "灵脉表层泛着人为梳理过的微弱涟漪，显示数小时内将有魔术师或从者在此展开行动",
    )


def collect_preparing_busy_actors(shadow: dict[str, Any]) -> set[str]:
    """返回当前所有处于 preparing 筹备态事件的核心执行人集合，供 tick_world_shadow 移出随机闲逛与静默回巢池。"""
    prep_map = shadow.get("preparing_events") or {}
    events_state = shadow.get("events_state") or {}
    busy: set[str] = set()
    for eid, info in prep_map.items():
        if events_state.get(eid) != "preparing" or not isinstance(info, dict):
            continue
        for cid in info.get("lead_actors") or []:
            if cid:
                busy.add(str(cid))
    return busy


def is_actor_wounded_or_alerted(
    char_id: str,
    state: dict[str, Any],
    baseline_wounds: dict[str, str] | None = None,
) -> tuple[bool, str]:
    """
    判定筹备中的核心角色是否在筹备窗口期内遭玩家重创或打入因果庇护戒备态：
    1. plot_alert[char_id] 为 True（且进入筹备时原本未被触发）；
    2. 核心战斗躯干/四肢（head/chest/left_arm/right_arm/legs）出现相比进入筹备时新增的非「完好」伤势。
    """
    alert_map = state.get("plot_alert") or {}
    if bool(alert_map.get(char_id)):
        return True, f"{char_id}_plot_shield_broken_alert"

    body_all = state.get("body_status") or {}
    cur_body = body_all.get(char_id) or {}
    base = baseline_wounds or {}
    for part in CORE_COMBAT_BODY_PARTS:
        val = str(cur_body.get(part) or "完好").strip()
        old_val = str(base.get(part) or "完好").strip()
        if not val.startswith("完好") and val != old_val:
            return True, f"{char_id}_wounded_{part}:{val}"

    return False, ""


def scan_and_stage_preparing_events(
    *,
    shadow: dict[str, Any],
    state: dict[str, Any],
    timeline_events: list[dict[str, Any]],
    locations: dict[str, dict[str, Any]],
    cur_day: int,
    cur_slot: str,
    cur_abs_hour: int,
    resolve_participant_fn: Callable[[str, dict[str, Any], set[str]], str | None],
    register_fact_fn: Callable[..., dict[str, Any]],
    lookahead_hours: int = DEFAULT_LOOKAHEAD_HOURS,
    slot_hour_map: dict[str, int] | None = None,
) -> list[dict[str, Any]]:
    """
    向前扫描未来 (cur_abs_hour, cur_abs_hour + lookahead_hours] 小时内的待发事件：
    - 将符合前置条件且核心角色存活的 pending 事件切为 preparing；
    - 按剩余小时数分两段调度核心角色暗箱坐标（>4h 先回据点整备，<=4h 潜入目标地布阵）；
    - 在目标地点一次性投放表层与深层战前前兆线索。
    """
    mode = str(state.get("worldline_mode") or "LOOSE").strip().upper()
    is_sandbox = mode in ("SANDBOX", "FREE_SANDBOX")

    alive_set = set(state.get("alive_servants") or []) | set(state.get("alive_masters") or [])
    present_set = set(state.get("present_entities") or [])
    revealed_set = set(state.get("revealed_facts") or [])
    world_flags_set = set(shadow.get("world_flags") or [])
    known_tokens = revealed_set | world_flags_set
    div_idx = int(shadow.get("divergence_index", 0))
    cf_active = bool(shadow.get("counter_force_active", False))

    events_state = shadow.setdefault("events_state", {})
    prep_map = shadow.setdefault("preparing_events", {})
    actors = shadow.setdefault("actors", {})
    locked_routes = shadow.get("locked_routes") or {}
    turn_no = int(state.get("glo_turn", 0))

    staged_outcomes: list[dict[str, Any]] = []

    for ev in timeline_events:
        eid = str(ev.get("id") or "").strip()
        if not eid:
            continue
        if is_sandbox and not bool(ev.get("sandbox_eligible", False)):
            continue
        cur_st = events_state.get(eid, "pending")
        if cur_st not in ("pending", "preparing"):
            continue

        win = ev.get("window") or {}
        day_range = win.get("day_range")
        is_floating = isinstance(day_range, (list, tuple)) and len(day_range) == 2
        trigger_abs_override: int | None = None
        if is_floating:
            min_d, max_d = int(day_range[0]), int(day_range[1])
            if not (min_d <= cur_day <= max_d):
                continue
            prep_h = int(ev.get("prep_hours", 4))
            if prep_h <= 0:
                continue
            existing_prep = prep_map.get(eid) if isinstance(prep_map.get(eid), dict) else None
            if cur_st == "preparing" and existing_prep and existing_prep.get("trigger_abs_hour") is not None:
                trigger_abs_override = int(existing_prep["trigger_abs_hour"])
                hours_until = max(0, trigger_abs_override - cur_abs_hour)
            else:
                trigger_abs_override = cur_abs_hour + prep_h
                hours_until = prep_h
            ev_abs = trigger_abs_override
        else:
            ev_abs = compute_event_abs_hour(ev, slot_hour_map=slot_hour_map)
            if ev_abs is None:
                continue
            hours_until = ev_abs - cur_abs_hour
            if not (0 < hours_until <= max(1, int(lookahead_hours))):
                continue

        # 路线互斥与偏移度/旗标预检
        r_group = str(ev.get("route_group") or "").strip()
        r_id = str(ev.get("route_id") or "").strip()
        if r_group and r_id and locked_routes.get(r_group) and locked_routes[r_group] != r_id:
            continue

        pre = ev.get("preconditions") or {}
        max_div = pre.get("max_divergence")
        if max_div is not None and div_idx > int(max_div):
            continue
        min_div = pre.get("min_divergence")
        bypass_div_tokens = set(pre.get("bypass_min_divergence_flags") or [])
        div_bypassed = bool(bypass_div_tokens and (bypass_div_tokens & known_tokens))
        if min_div is not None and not div_bypassed and div_idx < int(min_div):
            continue
        if pre.get("require_counter_force") and not cf_active:
            continue

        req_tokens = set(pre.get("required_facts") or []) | set(pre.get("required_flags") or [])
        if req_tokens and not req_tokens.issubset(known_tokens):
            continue
        any_tokens = set(pre.get("any_flags") or []) | set(pre.get("any_facts") or [])
        if any_tokens and not (any_tokens & known_tokens):
            continue

        forbid_tokens = set(pre.get("forbidden_flags") or []) | set(pre.get("forbidden_facts") or [])
        if forbid_tokens and (forbid_tokens & known_tokens):
            continue

        any_alive_refs = list(pre.get("any_alive") or [])
        if any_alive_refs:
            has_any_alive = any(resolve_participant_fn(str(ref), state, alive_set) is not None for ref in any_alive_refs)
            if not has_any_alive:
                continue

        parts = ev.get("participants") or {}
        req_refs = list(parts.get("required") or [])
        opt_refs = list(parts.get("optional") or [])
        resolved_req = [
            cid for ref in req_refs
            if (cid := resolve_participant_fn(ref, state, alive_set)) is not None
        ]
        # 核心角色已缺席时不进入正常筹备（留待正戏窗口走 SUBSTITUTE / MUTATE / INVALIDATED）
        if len(resolved_req) < len(req_refs):
            continue
        resolved_opt = [
            cid for ref in opt_refs
            if (cid := resolve_participant_fn(ref, state, alive_set)) is not None
        ]

        loc_id = str(ev.get("location_id") or state.get("glo_location") or "").strip()
        if not loc_id:
            continue

        # 首次进入 preparing：记录基线体况并投放表层 + 深层前兆线索
        if cur_st == "pending" or eid not in prep_map:
            events_state[eid] = "preparing"
            baseline_body: dict[str, dict[str, str]] = {}
            pre_alert_snapshot: dict[str, bool] = {}
            for cid in resolved_req:
                baseline_body[cid] = dict((state.get("body_status") or {}).get(cid) or {})
                pre_alert_snapshot[cid] = bool((state.get("plot_alert") or {}).get(cid))

            surf_clue, deep_clue = _synthesize_prep_clues(ev)
            terrain_tags = list((locations.get(loc_id) or {}).get("tags") or [])
            f_surf = register_fact_fn(
                shadow,
                location_id=loc_id,
                entity_ids=resolved_req,
                visibility="surface",
                encounter_type="prep_foreshadow",
                clue=surf_clue,
                day=cur_day,
                time_slot=cur_slot,
                turn_no=turn_no,
                priority=2,
                permanent=False,
                terrain_tags=terrain_tags,
                source_event=f"prep:{eid}",
            )
            f_deep = register_fact_fn(
                shadow,
                location_id=loc_id,
                entity_ids=resolved_req,
                visibility="deep",
                encounter_type="prep_foreshadow",
                clue=deep_clue,
                day=cur_day,
                time_slot=cur_slot,
                turn_no=turn_no,
                priority=2,
                permanent=False,
                terrain_tags=terrain_tags,
                source_event=f"prep:{eid}",
            )

            prep_map[eid] = {
                "event_id": eid,
                "title": ev.get("title") or eid,
                "target_location": loc_id,
                "lead_actors": resolved_req,
                "optional_actors": resolved_opt,
                "entered_prep_day": cur_day,
                "entered_prep_slot": cur_slot,
                "entered_prep_abs_hour": cur_abs_hour,
                "target_abs_hour": ev_abs,
                "trigger_abs_hour": trigger_abs_override,
                "hours_until": hours_until,
                "staging_phase": "on_site" if hours_until <= NEAR_STAGING_HOURS else "workshop_muster",
                "baseline_body": baseline_body,
                "pre_alert_snapshot": pre_alert_snapshot,
                "prep_fact_ids": [f_surf["fact_id"], f_deep["fact_id"]],
            }
        else:
            prep_map[eid]["hours_until"] = hours_until
            prep_map[eid]["staging_phase"] = (
                "on_site" if hours_until <= NEAR_STAGING_HOURS else "workshop_muster"
            )

        # 分两段推进非玩家、非当前同场的核心角色暗箱坐标
        moved_actors: list[dict[str, str]] = []
        for cid in resolved_req:
            ameta = actors.get(cid)
            if not isinstance(ameta, dict) or ameta.get("is_player") or cid in present_set:
                continue
            hb = ameta.get("home_base") if not ameta.get("base_lost") else None
            if hours_until <= NEAR_STAGING_HOURS or not hb:
                dest_loc = loc_id
            else:
                dest_loc = str(hb)
            prev_loc = str(ameta.get("location_id") or "")
            ameta["location_id"] = dest_loc
            ameta["away_slots"] = 0
            ameta["preparing_event_id"] = eid
            if prev_loc != dest_loc:
                moved_actors.append({"char_id": cid, "from": prev_loc, "to": dest_loc})

        staged_outcomes.append({
            "event_id": eid,
            "status": "preparing",
            "hours_until": hours_until,
            "staging_phase": prep_map[eid]["staging_phase"],
            "target_location": loc_id,
            "lead_actors": resolved_req,
            "moved_actors": moved_actors,
        })

    return staged_outcomes


def check_preparing_disruption(
    *,
    ev: dict[str, Any],
    shadow: dict[str, Any],
    state: dict[str, Any],
    resolved_req: list[str],
) -> dict[str, Any]:
    """
    在事件到达触发窗口时检查其 preparing 阶段是否已被玩家挫败或打残：
    - 返回 {"disrupted": False} 表示筹备完好，照常爆发；
    - 返回 {"disrupted": True, "mode": "invalidated" | "mutated", "reason": ...} 表示筹备被破，
      调用方应跳过满状态爆发并按降级分支结算。
    """
    eid = str(ev.get("id") or "").strip()
    loc_id = str(ev.get("location_id") or "").strip()
    prep_map = shadow.get("preparing_events") or {}
    prep_info = prep_map.get(eid)

    flags = set(shadow.get("world_flags") or [])
    if f"{eid}_disrupted" in flags or (loc_id and f"{loc_id}_prep_destroyed" in flags):
        return {
            "disrupted": True,
            "mode": "invalidated",
            "reason": "prep_ritual_destroyed",
        }

    if not isinstance(prep_info, dict):
        return {"disrupted": False}

    baseline_body = prep_info.get("baseline_body") or {}
    pre_alerts = prep_info.get("pre_alert_snapshot") or {}
    alert_now = state.get("plot_alert") or {}

    for cid in resolved_req:
        # 仅当进入筹备时尚未触发 alert、而在筹备期内被打爆一层庇护盾时算截胡重创
        newly_alerted = bool(alert_now.get(cid)) and not bool(pre_alerts.get(cid, False))
        if newly_alerted:
            has_alt = bool((ev.get("on_missing") or {}).get("alt_variant"))
            return {
                "disrupted": True,
                "mode": "mutated" if has_alt else "invalidated",
                "reason": f"prep_actor_shield_broken:{cid}",
                "actor": cid,
            }
        wounded, w_reason = is_actor_wounded_or_alerted(
            cid,
            state,
            baseline_wounds=baseline_body.get(cid) or {},
        )
        if wounded and not w_reason.endswith("_alert"):
            has_alt = bool((ev.get("on_missing") or {}).get("alt_variant"))
            return {
                "disrupted": True,
                "mode": "mutated" if has_alt else "invalidated",
                "reason": f"prep_actor_wounded:{w_reason}",
                "actor": cid,
            }

    return {"disrupted": False}


def clear_preparing_record(shadow: dict[str, Any], event_id: str) -> None:
    """事件在正戏窗口结算完毕（触发/变体/作废）后，清理角色身上的 preparing_event_id 临时锁。"""
    prep_map = shadow.get("preparing_events")
    info = prep_map.pop(event_id, None) if isinstance(prep_map, dict) else None
    actors = shadow.get("actors") or {}
    for cid, ameta in actors.items():
        if isinstance(ameta, dict) and ameta.get("preparing_event_id") == event_id:
            ameta.pop("preparing_event_id", None)
    # 同时将已过期的战前前兆线索平稳归入冷态，避免正戏都打完了还提示“数小时内将有行动”
    if isinstance(info, dict):
        prep_fids = set(info.get("prep_fact_ids") or [])
        if prep_fids:
            for fact in shadow.get("facts_locked") or []:
                if fact.get("fact_id") in prep_fids and fact.get("status") == "active":
                    fact["status"] = "faded"
