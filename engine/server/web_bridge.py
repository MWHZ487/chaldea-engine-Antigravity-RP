"""
Chaldea Engine · Gemini 网页端轻桥接引擎 v2
- 供独立 Chrome 扩展（chaldea-gemini-web-bridge）通过 localhost HTTP 调用；
- 特性：
  1. 按 char_id 精细上下文指纹缓存（首次入场/换侧面/真名揭晓/阶段跃迁才发完整档案，平时只发 ~1.5 KB 动态状态）；
  2. 支持 Gemini 网页版外部 Skill 模式（跳过重发 SKILL.md，仅带 1 句轻引用）或周期本地附带 SKILL.md；
  3. 全生命周期覆盖：创世首幕（genesis_complete）、常规回合（player_action）、全套 need_tools、
     记忆压缩（commit_memory_digest）、结团提案（propose_ending）、终局幕间成就审计（conclude_campaign -> archive_campaign）；
  4. 网页桥接模式明确下发 cg_enabled: False，保持纯 JSON 极速稳定；
  5. 宽容 JSON 解析（去尾逗号/BOM/零宽字符）+ 原稿备份至 data/saves/_web_bridge_last_reply.txt。
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from achievements import build_interlude_audit_pack
from clash_engine import resolve_clash
from lore_loader import (
    _bond_stage_index,
    get_lore,
    get_world_lore,
    list_world_lore,
    load_locations,
)
from memory_db import (
    _compute_memory_tasks,
    _connect as _mem_connect,
    commit_memory_digest,
    fetch_npc_prior_encounters,
    fetch_rollover_chronicle_and_dossiers,
    has_memory_db,
    recall_memory,
)
from scenario_sdk import execute_midgame_summon_or_contract
from state_store import DATA_DIR, DEFAULT_SESSION_ID, ROOT_DIR, load_state, load_world_shadow
from tm_lore_kb import search_tm_lore
from world_sim import build_scene_brief, commit_shadow_act, inspect_scene_facts

SKILL_MD_PATH = Path(ROOT_DIR) / ".agents" / "skills" / "run-trpg" / "SKILL.md"
GENESIS_MD_PATH = Path(ROOT_DIR) / ".agents" / "skills" / "run-trpg" / "references" / "genesis_and_modes.md"
LAST_REPLY_BACKUP_PATH = Path(DATA_DIR) / "saves" / "_web_bridge_last_reply.txt"

FULL_SKILL_INTERVAL = 6  # 未启用外部 Skill 时，每 6 回合本地附带一次完整 SKILL.md

_RISK_CHECK_ACTION_RE = re.compile(
    r"潜行|隐匿|匿迹|敛息|藏身|躲藏|躲进|阴影|跟踪|尾随|偷听|窃听|暗听|盯梢|窥听|暗中观察|"
    r"埋伏|伏击|偷袭|耳目符|炼符|画符|制符|炼制|炼成|布阵|设阵|绊线符|"
    r"破阵|破解|拆陷阱|拆除|解咒|解除结界|识破幻术|驱散|"
    r"抗毒|抵抗|豁免|急救|拔毒|进攻|攻击|拔剑|开战|突袭|宝具|解放真名"
)


def _collect_same_location_shadow_actors(
    state: dict[str, Any],
    sid: str,
    dossier_map: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    shadow = load_world_shadow(sid) or {}
    cur_loc = str(state.get("glo_location") or "").strip()
    actors = shadow.get("actors") if isinstance(shadow, dict) else None
    if not cur_loc or not isinstance(actors, dict):
        return []
    present_set = {str(x).strip() for x in (state.get("present_entities") or []) if str(x).strip()}
    alive_set = {
        str(x).strip()
        for x in (list(state.get("alive_servants") or []) + list(state.get("alive_masters") or []))
        if str(x).strip()
    }
    player_own_ids = {
        str(x).strip()
        for x in (state.get("master_id"), state.get("player_servant"), "player_master", "player_servant")
        if str(x or "").strip()
    }
    out: list[dict[str, Any]] = []
    for cid, ameta in actors.items():
        cid_s = str(cid).strip()
        if not cid_s or not isinstance(ameta, dict):
            continue
        if str(ameta.get("location_id") or "").strip() != cur_loc:
            continue
        if cid_s in present_set or cid_s in player_own_ids:
            continue
        if alive_set and cid_s not in alive_set:
            continue
        item: dict[str, Any] = {
            "char_id": cid_s,
            "true_name_known": bool((dossier_map.get(cid_s) or {}).get("true_name_known", False)),
        }
        prior = fetch_npc_prior_encounters(sid, cid_s)
        if prior:
            item["previously_met"] = True
            item["known_alias"] = prior.get("known_alias") or (dossier_map.get(cid_s) or {}).get("known_alias") or ""
            item["impression_note"] = prior.get("impression_note") or (dossier_map.get(cid_s) or {}).get("impression_note") or ""
            if prior.get("prior_encounters"):
                item["prior_encounters"] = prior["prior_encounters"]
            item["director_note"] = prior.get("director_note") or ""
        out.append(item)
        if len(out) >= 6:
            break
    return out

_BRIDGE_CONTEXT_CACHE: dict[str, Any] = {
    "session_id": None,
    "last_skill_turn": None,
    "sent_chars": {},  # char_id -> (active_facet, bond_stage, romance_stage, true_name_known)
    "sent_static_world": False,
}


def reset_web_bridge_context() -> dict[str, Any]:
    """重置桥接上下文缓存（换新 Gemini 对话时调用，下轮自动补发完整档案与静态世界信息）。"""
    _BRIDGE_CONTEXT_CACHE["session_id"] = None
    _BRIDGE_CONTEXT_CACHE["last_skill_turn"] = None
    _BRIDGE_CONTEXT_CACHE["sent_chars"] = {}
    _BRIDGE_CONTEXT_CACHE["sent_static_world"] = False
    return {"ok": True}


def save_last_bridge_reply(raw_reply: str) -> None:
    """将每次收到的网页端原始回复覆写备份，确保任何解析/校验拒收都不会丢原稿。"""
    try:
        LAST_REPLY_BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
        LAST_REPLY_BACKUP_PATH.write_text(str(raw_reply or ""), encoding="utf-8")
    except Exception:
        pass


def _load_compact_craft_rules() -> str:
    if not SKILL_MD_PATH.is_file():
        return ""
    raw = SKILL_MD_PATH.read_text(encoding="utf-8")
    return re.sub(r"^---\s*\n.*?\n---\s*\n?", "", raw, count=1, flags=re.S).strip()


def _load_genesis_opening_rules() -> str:
    if not GENESIS_MD_PATH.is_file():
        return ""
    raw = GENESIS_MD_PATH.read_text(encoding="utf-8")
    m = re.search(r"(##\s*2\.\s*第\s*1\s*幕开场铁律.*)", raw, re.S)
    return m.group(1).strip()[:2200] if m else raw[:1800]


def _load_dossier_map(sid: str) -> dict[str, dict[str, Any]]:
    dossier_map: dict[str, dict[str, Any]] = {}
    if has_memory_db(sid):
        try:
            with _mem_connect(sid) as conn:
                for r in conn.execute(
                    """
                    SELECT char_id, true_name_known, known_alias, known_class,
                           impression_note, status_note, last_seen_day, last_seen_location,
                           known_abilities_json
                    FROM entity_dossier
                    """
                ).fetchall():
                    try:
                        abilities = json.loads(r["known_abilities_json"] or "[]")
                        if not isinstance(abilities, list):
                            abilities = []
                    except Exception:
                        abilities = []
                    dossier_map[str(r["char_id"])] = {
                        "true_name_known": bool(r["true_name_known"]),
                        "known_alias": str(r["known_alias"] or ""),
                        "known_class": str(r["known_class"] or ""),
                        "impression_note": str(r["impression_note"] or ""),
                        "status_note": str(r["status_note"] or ""),
                        "last_seen_day": int(r["last_seen_day"]) if r["last_seen_day"] is not None else None,
                        "last_seen_location": str(r["last_seen_location"] or ""),
                        "known_abilities": abilities,
                    }
        except Exception:
            pass
    return dossier_map


def _collect_present_lore_with_fp(
    state: dict[str, Any],
    sid: str,
    char_ids: list[str] | None = None,
) -> list[tuple[dict[str, Any], dict[str, Any], tuple[Any, ...]]]:
    """
    收集角色 (full_entry, delta_entry, fingerprint) 三元组。
    严格剔除原始 bonds 数值字典，严守真名迷雾 fog_warning。
    """
    dossier_map = _load_dossier_map(sid)
    targets = char_ids if char_ids is not None else list(state.get("present_entities") or [])
    out: list[tuple[dict[str, Any], dict[str, Any], tuple[Any, ...]]] = []
    for cid in targets[:6]:
        res = get_lore(cid, state, session_id=sid)
        if not res.get("ok"):
            continue
        prof = res.get("profile") or {}
        sf = res.get("state_facts") or {}
        d_info = dossier_map.get(cid) or {}
        tn_known = bool(d_info.get("true_name_known", cid == state.get("master_id")))
        known_alias = d_info.get("known_alias") or (
            prof.get("true_name") if tn_known else (prof.get("class_name") or "身份未明者")
        )
        active_facet = str(sf.get("active_facet") or "")
        bond_stage = _bond_stage_index(sf.get("bonds"))
        bond_stage_label = str(sf.get("bond_stage") or "")
        bond_cue = str(sf.get("bond_cue") or "")
        betrayal_warning = str(sf.get("betrayal_warning") or "")
        romance_stage = str(sf.get("romance_stage") or "")
        romance_cue = str(sf.get("romance_cue") or "")
        fp = (active_facet, bond_stage, romance_stage, bool(betrayal_warning), tn_known)

        full_entry: dict[str, Any] = {
            "char_id": cid,
            "true_name_known": tn_known,
            "known_alias": known_alias,
            "director_only_true_name": prof.get("true_name"),
            "class_name": prof.get("class_name"),
            "gender": prof.get("gender"),
            "alignment": prof.get("alignment"),
            "active_facet": active_facet,
            "bond_stage_index": bond_stage,
            "bond_stage": bond_stage_label,
            "bond_cue": bond_cue,
            "body_status": sf.get("body_status"),
            "base_body": prof.get("base_body") or {},
            "motivation_profile": res.get("motivation_profile") or prof.get("motivation_profile") or {},
            "class_skills": prof.get("class_skills") or {},
            "personal_skills": prof.get("personal_skills") or {},
            "noble_phantasms": prof.get("noble_phantasms") or [],
            "lore": str(res.get("lore") or "")[:600],
            "facet_slice": str(res.get("facet_slice") or "")[:900],
        }
        delta_entry: dict[str, Any] = {
            "char_id": cid,
            "true_name_known": tn_known,
            "known_alias": known_alias,
            "bond_stage": bond_stage_label,
            "bond_cue": bond_cue,
            "body_status": sf.get("body_status"),
        }
        if betrayal_warning:
            full_entry["betrayal_warning"] = betrayal_warning
            delta_entry["betrayal_warning"] = betrayal_warning
        if not tn_known:
            warn = (
                "【真名未揭晓】玩家尚不知此人真名与历史称号！正文旁白与玩家台词严禁直呼其真名或称号，"
                "仅可用外貌称呼、known_alias 或对方自报的代称；但 segments[].speaker 与 portrait 仍填 char_id。"
            )
            full_entry["fog_warning"] = warn
            delta_entry["fog_warning"] = warn
        if romance_stage:
            full_entry["romance_stage"] = romance_stage
            delta_entry["romance_stage"] = romance_stage
            if romance_cue:
                full_entry["romance_cue"] = romance_cue
                delta_entry["romance_cue"] = romance_cue
        if sf.get("romance_somatic"):
            full_entry["romance_somatic"] = sf["romance_somatic"]
            delta_entry["romance_somatic"] = sf["romance_somatic"]
        if sf.get("prior_interaction_memory"):
            full_entry["prior_interaction_memory"] = sf["prior_interaction_memory"]
            delta_entry["prior_interaction_memory"] = sf["prior_interaction_memory"]
        out.append((full_entry, delta_entry, fp))
    return out


def _fetch_recent_turns(sid: str, limit: int = 6) -> list[dict[str, Any]]:
    if not has_memory_db(sid):
        return []
    try:
        with _mem_connect(sid) as conn:
            rows = conn.execute(
                """
                SELECT t.turn_no, t.plain_text, COALESCE(c.summary, '') AS summary
                FROM turn_transcripts t
                LEFT JOIN chronicle c ON c.turn_no = t.turn_no
                ORDER BY t.turn_no DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [
                {
                    "turn": int(r["turn_no"]),
                    "summary": str(r["summary"] or ""),
                    "excerpt": str(r["plain_text"] or "")[:900],
                }
                for r in reversed(rows)
            ]
    except Exception:
        return []


def _fetch_memory_extras(sid: str) -> dict[str, Any]:
    out: dict[str, Any] = {
        "big_summaries": [],
        "active_plots": [],
        "mystic_assets": [],
        "memory_tasks": {},
    }
    if not has_memory_db(sid):
        return out
    try:
        with _mem_connect(sid) as conn:
            bs_rows = conn.execute(
                "SELECT arc_title, from_turn, to_turn, summary_text FROM big_summary ORDER BY to_turn DESC LIMIT 2"
            ).fetchall()
            out["big_summaries"] = [
                {"arc": r["arc_title"], "turns": f"{r['from_turn']}-{r['to_turn']}", "summary": str(r["summary_text"] or "")[:400]}
                for r in reversed(bs_rows)
            ]
            pl_rows = conn.execute(
                "SELECT category, title, detail, deadline_note FROM covenants_and_plots WHERE LOWER(status) = 'active' ORDER BY updated_turn DESC LIMIT 6"
            ).fetchall()
            out["active_plots"] = [
                {"category": r["category"], "title": r["title"], "detail": str(r["detail"] or "")[:180], "deadline": r["deadline_note"] or ""}
                for r in pl_rows
            ]
            as_rows = conn.execute(
                "SELECT asset_type, name, owner_or_holder, location_id, significance_and_effect FROM mystic_assets WHERE LOWER(status) IN ('intact', 'damaged', 'active') ORDER BY updated_turn DESC LIMIT 8"
            ).fetchall()
            out["mystic_assets"] = [
                {
                    "type": r["asset_type"],
                    "name": r["name"],
                    "owner": r["owner_or_holder"],
                    "location_id": r["location_id"],
                    "effect": str(r["significance_and_effect"] or "")[:160],
                }
                for r in as_rows
            ]
            tasks = _compute_memory_tasks(conn)
            slim_tasks: dict[str, Any] = {}
            if tasks.get("pending_chronicle_backfill"):
                raw_bf = tasks["pending_chronicle_backfill"]
                if isinstance(raw_bf, list):
                    slim_tasks["pending_chronicle_backfill"] = [
                        {
                            "code_index": it.get("code_index"),
                            "turn_no": it.get("turn_no"),
                            "summary": it.get("summary"),
                            "excerpt": str(it.get("raw_text") or "")[:240],
                        }
                        for it in raw_bf[:2]
                        if isinstance(it, dict)
                    ]
                else:
                    slim_tasks["pending_chronicle_backfill"] = raw_bf
            if tasks.get("pending_big_summary"):
                raw_pbs = tasks["pending_big_summary"]
                raw_entries = list(raw_pbs.get("entries") or [])
                batch_entries = raw_entries[:20]
                if batch_entries:
                    slim_tasks["pending_big_summary"] = {
                        "total_unarchived": int(raw_pbs.get("count") or len(raw_entries)),
                        "batch_count": len(batch_entries),
                        "from_code": batch_entries[0].get("code_index"),
                        "to_code": batch_entries[-1].get("code_index"),
                        "previous_arc": raw_pbs.get("previous_arc"),
                        "entries": [
                            f"{e.get('code_index')}|T{e.get('turn_no')}(D{e.get('day')}{e.get('time_slot')}·{e.get('location')}) {str(e.get('chronicle_text') or e.get('summary') or '')[:100]}"
                            for e in batch_entries
                        ],
                    }
            out["memory_tasks"] = slim_tasks
    except Exception:
        pass
    return out


def _build_conclude_audit_prompt(
    state: dict[str, Any],
    sid: str,
    player_text: str,
    use_external_skill: bool,
    skill_name: str,
) -> dict[str, Any]:
    pack = build_interlude_audit_pack(session_id=sid, state=state)
    es = state.get("ending_state") if isinstance(state.get("ending_state"), dict) else {}
    proposal = es.get("proposal") if isinstance(es.get("proposal"), dict) else {}
    parts = [
        f"【Chaldea Engine · 终局结团与幕间成就审计（遵循 {skill_name} Skill）】"
        if use_external_skill
        else "【Chaldea Engine · 终局结团与幕间成就审计】",
        "玩家已确认结团。请严格依据下方阶段大总结、单幕摘要与 campaign_stats 完成成就审计：",
        "- 仅允许从 candidate_achievements 提供的 ID 中勾选真正达成的条目（宁缺毋滥，严禁编造 ID）；",
        "- 为每条成就写一句贴合本局经历的 unlock_note；",
        "- 创作 1 枚本局专属灵基铭牌 custom_epitaph: {title, desc}；",
        "- 只输出 **1 个** ```txt ... ``` 代码块，内含合法 JSON：",
        '{"mode": "archive_campaign", "args": {"ending_type": "TRUE_END|GOOD_END|NORMAL_END|BAD_END|PRUNED_END|SPECIAL_END", "ending_title": "...", "ending_badge": "...", "ending_subtitle": "...", "final_summary": "...", "fgo_tags": ["..."], "matched_achievements": [{"id": "...", "unlock_note": "..."}], "custom_epitaph": {"title": "...", "desc": "..."}}}',
        "",
        "【结团提案参考（如有）】",
        json.dumps(proposal, ensure_ascii=False),
        "",
        "【幕间审计数据包（JSON）】",
        json.dumps(pack, ensure_ascii=False),
    ]
    if player_text:
        parts.extend(["", "【玩家结团备注】", player_text])
    return {
        "ok": True,
        "phase": state.get("phase"),
        "turn_no": int(state.get("glo_turn", 0)),
        "prompt_mode": "conclude_audit",
        "full_chars_sent": [],
        "prompt": "\n".join(parts),
    }


_SHADOW_JOB_KEEP_KEYS: tuple[str, ...] = (
    "job_id", "kind", "char_id", "co_actors", "current_location",
    "candidate_locations", "home_base", "return_home_hint", "dynamic_goal",
    "goal_stage", "day", "time_slot", "clash_verdict", "interaction_policy",
    "event_id", "title",
)


def _compact_shadow_jobs_for_bridge(raw_jobs: Any, limit: int = 2) -> list[dict[str, Any]]:
    if not isinstance(raw_jobs, list) or not raw_jobs:
        return []
    out: list[dict[str, Any]] = []
    for j in raw_jobs[-max(1, int(limit)):]:
        if not isinstance(j, dict):
            continue
        out.append({k: j[k] for k in _SHADOW_JOB_KEEP_KEYS if k in j and j[k] not in (None, "", [])})
    return out


def _output_contract_block() -> list[str]:
    return [
        "",
        "【输出格式硬要求】",
        "你必须只输出 **1 个** ```txt ... ``` 代码块，里面放纯合法 JSON（严禁用 ```json 标签以免网页折叠成树形视图，也不要在代码块外写多余说明）。二选一：",
        "1) 若本回合涉及交锋、潜行/隐匿/跟踪/偷听（stealth）、炼符/制器/布阵（craft）、破阵/拆陷阱/识幻术（dispel）、抗毒/魔眼/诅咒豁免与急救（resist），或需临时查不在场角色/设定/回忆/中途召唤（且上面尚未给出工具结果），严禁直接判成功，必须先输出：",
        '{"mode": "need_tools", "calls": [{"tool": "resolve_clash", "args": {"attacker": "<行动者char_id>", "defender": "<察觉者/对手char_id或空>", "tactic": "stealth|craft|dispel|resist|assault|ambush|defend|retreat|np_release", "concept_tags": [], "terrain_tags": []}}]}',
        "（其他可用工具：get_lore / inspect_scene / list_world_lore / get_world_lore / search_tm_lore / recall_memory / request_seal_confirm / midgame_summon_or_contract）",
        "2) 否则直接输出最终落账（含 shadow_acts 处理 pending_shadow_jobs、可选 memory_digest 处理 memory_tasks、可选 propose_ending 弹出结团提案）：",
        '{"mode": "commit", "shadow_acts": [], "memory_digest": null, "propose_ending": null, "commit_turn": {"turn_kind": "scene", "pov": "<主角char_id>", "scene": {"location_id": "...", "day": 1, "hour": 22, "time_slot": "深夜", "tags": ["日常"]}, "segments": [{"type": "narration|dialogue|thought", "speaker": "<在场char_id或空>", "expression": "normal", "portrait": "<char_id>", "text": "..."}], "events": [], "memory_patch": null, "clash_ids": [], "summary": "≤32字简短摘要", "choices": [{"id": "c1", "text": "10~26字行动选项", "tone": "advance"}, {"id": "c2", "text": "10~26字行动选项", "tone": "caution"}, {"id": "c3", "text": "10~26字行动选项", "tone": "confront"}]}}',
        '若 pending_shadow_jobs 非空，请在 shadow_acts 中逐条顺手提交轻推演（不占正文、不剧透玩家）：{"job_id":"...","char_id":"...","target_location":"<candidate_locations之一>","action_summary":"≤50字幕后微动作","surface_clue":"≤45字无剧透表层痕迹(可空)","deep_clue":"≤60字勘查深层线索(可空)","next_dynamic_goal":"≤40字新阶段目标(可选)"}。',
        "注意：scene.time_slot 仅限 清晨|午后|黄昏|深夜（可省略只填 scene.hour 0..23 自动映射）；scene.tags 仅限 ['日常','黄昏','温柔','回忆','冬木','深夜','地下工房','静谧','神秘','潜行','悬疑','怪谈','诡谲','雨夜','紧张','压迫','异变','悲剧','交锋','决战','史诗','悲怆','离别','古风','中世纪']；summary 必须 ≤32 字；expression 仅限 normal|neutral|smile|happy|angry|battle|serious|surprised|sad|blush|smug；网页桥接模式严禁输出 cg_request。",
        '立绘退场规则：角色退场、进入独处/无人空镜时在该 segment 设 "hide_portrait": true；无立绘的玩家独白/旁白不要把 player_master 填进 portrait（留空 "" 即可）。',
        "events[] 精确格式（严禁把 memory_patch 放进 events[]）：",
        '- 移动：{"type":"location_change","location_id":"<地点id>"}',
        '- 推进时间：{"type":"time_advance","advance_hours":<非负整数>}（或 {"type":"time_advance","day":<整数>,"hour":<0..23>}，也直接支持改 scene.day/scene.hour）',
        '- 角色进退场：{"type":"entity_enter|entity_exit","entity_id":"<char_id>"}；弃权/退场：{"type":"entity_withdraw","entity_id":"<char_id>","reason":"departed|abandoned_war|incapacitated|relic_stolen","note":"..."}',
        '- 好感/恋情：{"type":"bond_shift","entity_id":"<char_id>","dimension":"trust|respect|affection|understanding|awe|betrayal_risk|romance","delta":"up_small|up_medium|up_large|down_small|down_medium|down_large","reason":"≤48字"}（affection 仅记战友情/普通默契，无恋爱暧昧；romance 仅女性，专记恋爱/暧昧心动如爱称动摇、近身整衣领、耳热、吃醋、表白。文账一致：严禁在无恋慕倾向时平白写脸红暧昧，一旦写出心动/暧昧回应必须同步记 dimension:"romance" 勿偷懒只记 affection，并严格遵循 romance_cue 控尺不抢跑）',
        '- 体况/恋情体征：{"type":"somatic_update","entity_id":"<char_id>","updates":{"head|chest|left_arm|right_arm|legs|feet|attire":"≤25字"}}；{"type":"romance_somatic_update","entity_id":"<char_id>","updates":{"face|chest|abdomen|feet|hands":"≤25字"}}（仅女性）',
        '- 揭晓/世界书/特效：{"type":"reveal_fact","fact_id":"..."}、{"type":"unlock_worldbook","topic_id":"...","stage":"hint|revealed","reason":"≤60字"}、{"type":"vfx_cue","vfx_id":"...","clash_id":"<交锋时必填>"}',
        '顶层 commit_turn.memory_patch：{"dossier_updates":[{"char_id":"...","true_name_known":true,"known_alias":"...","impression_note":"..."}],"plot_updates":[{"category":"vow|debt|secret|alliance|geas|foreshadow|objective","title":"≤24字","detail":"≤100字","status":"active|resolved|broken"}],"asset_updates":[...]}。',
        '顶层 memory_digest（仅在 memory_tasks.pending_big_summary 非空时顺手提交）：{"big_summary":{"arc_title":"≤18字","from_code":"...","to_code":"...","summary_text":"120~260字客观阶段总结"},"plot_updates":[...]}。',
        "旧识连续性硬约束：凡 prior_interaction_memory / known_dossiers / chronicle_digest 中已有交集的角色，重逢时必须按旧识衔接（承接此前称呼与互动，严禁当成初次见面）；重要约定、私密昵称与据点暗标应写入 memory_patch.plot_updates。",
    ]


def build_web_bridge_prompt(
    player_text: str,
    event_name: str = "player_action",
    tool_results: list[dict[str, Any]] | None = None,
    lint_errors: list[dict[str, Any]] | None = None,
    force_full: bool = False,
    use_external_skill: bool = True,
    skill_name: str = "chaldea-director",
) -> dict[str, Any]:
    """构建发给 Gemini 网页端的单轮/增量/终局提示词。"""
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    scenario_id = str(state.get("worldline") or "fsn_fuyuki")
    turn_no = int(state.get("glo_turn", 0))
    clean_skill = str(skill_name or "chaldea-director").strip() or "chaldea-director"

    if event_name == "conclude_campaign":
        return _build_conclude_audit_prompt(
            state=state,
            sid=sid,
            player_text=str(player_text or "").strip(),
            use_external_skill=bool(use_external_skill),
            skill_name=clean_skill,
        )

    is_opening = event_name == "genesis_complete" or turn_no == 0
    is_followup = bool(tool_results or lint_errors)
    session_changed = _BRIDGE_CONTEXT_CACHE.get("session_id") != sid
    if session_changed:
        _BRIDGE_CONTEXT_CACHE["session_id"] = sid
        _BRIDGE_CONTEXT_CACHE["last_skill_turn"] = None
        _BRIDGE_CONTEXT_CACHE["sent_chars"] = {}
        _BRIDGE_CONTEXT_CACHE["sent_static_world"] = False

    send_static_world = bool(
        (force_full or is_opening or session_changed or not _BRIDGE_CONTEXT_CACHE.get("sent_static_world"))
        and (not is_followup)
    )

    last_skill_turn = _BRIDGE_CONTEXT_CACHE.get("last_skill_turn")
    need_skill_text = bool(
        (not use_external_skill)
        and (not is_followup)
        and (
            force_full
            or is_opening
            or last_skill_turn is None
            or (turn_no - int(last_skill_turn)) >= FULL_SKILL_INTERVAL
        )
    )

    locations = load_locations(scenario_id)
    brief = build_scene_brief(state, session_id=sid)
    mem_extras = _fetch_memory_extras(sid)

    # 若是首幕开场，确保玩家主控角色也被打包进去
    target_chars = list(state.get("present_entities") or [])
    if is_opening:
        for pk in (state.get("master_id"), state.get("player_servant")):
            ps = str(pk or "").strip()
            if ps and ps not in target_chars:
                target_chars.insert(0, ps)

    sent_chars: dict[str, tuple[Any, ...]] = _BRIDGE_CONTEXT_CACHE.setdefault("sent_chars", {})
    present_full_to_send: list[dict[str, Any]] = []
    present_delta_to_send: list[dict[str, Any]] = []
    full_chars_sent: list[str] = []

    if not is_followup:
        for full_entry, delta_entry, fp in _collect_present_lore_with_fp(state, sid, target_chars):
            cid = str(full_entry["char_id"])
            if force_full or is_opening or sent_chars.get(cid) != fp:
                present_full_to_send.append(full_entry)
                full_chars_sent.append(cid)
                sent_chars[cid] = fp
            else:
                present_delta_to_send.append(delta_entry)

    compact_shadow_jobs = _compact_shadow_jobs_for_bridge(brief.get("pending_shadow_jobs"), limit=2)
    ctx: dict[str, Any] = {
        "prompt_mode": "full_refresh" if (send_static_world or present_full_to_send) else "delta",
        "event_name": event_name,
        "phase": state.get("phase"),
        "worldline": scenario_id,
        "turn_no": turn_no,
        "day": state.get("glo_day"),
        "time_slot": state.get("glo_time"),
        "hour": state.get("glo_hour"),
        "location_id": state.get("glo_location"),
        "weather": state.get("weather"),
        "master_id": state.get("master_id"),
        "player_servant": state.get("player_servant"),
        "start_mode": state.get("start_mode"),
        "present_entities": state.get("present_entities") or [],
        "command_seals": int(state.get("command_seals", 3)),
        "seal_armed": bool(state.get("seal_armed", False)),
        "cg_enabled": False,
        "scene_brief": {
            "divergence_band": brief.get("divergence_band"),
            "scene_pacing": brief.get("scene_pacing"),
            "surface_facts": brief.get("surface_facts"),
            "prep_foreshadow": brief.get("prep_foreshadow"),
            "active_ties_triggers": brief.get("active_ties_triggers"),
            "pending_shadow_jobs": compact_shadow_jobs,
            "pending_scene_events": brief.get("pending_scene_events"),
        },
        "active_plots": mem_extras["active_plots"],
    }
    if send_static_world and mem_extras.get("memory_tasks"):
        ctx["memory_tasks"] = mem_extras["memory_tasks"]
    elif (mem_extras.get("memory_tasks") or {}).get("pending_big_summary"):
        ctx["memory_tasks"] = {"pending_big_summary": mem_extras["memory_tasks"]["pending_big_summary"]}
    if present_full_to_send:
        ctx["present_characters_lore"] = present_full_to_send
    if present_delta_to_send:
        ctx["present_dynamic_state"] = present_delta_to_send

    dossier_map = _load_dossier_map(sid)
    same_loc_actors = _collect_same_location_shadow_actors(state, sid, dossier_map)
    if same_loc_actors:
        ctx["same_location_actors_director_only"] = {
            "fog_note": "仅供导演暗面推演与 resolve_clash(defender) 传参，未遭遇/未看破前正文与台词严禁剧透真名与职阶",
            "actors": same_loc_actors,
        }

    if send_static_world:
        recent_turns = _fetch_recent_turns(sid, limit=6)
        rollover_mem = fetch_rollover_chronicle_and_dossiers(
            sid,
            exclude_char_ids={str(state.get("master_id") or "").strip(), "player_master"},
        )
        wb_index = list_world_lore(state, session_id=sid)
        wb_topics = [
            {"id": e.get("id"), "title": e.get("title")}
            for e in ((wb_index.get("entries") or []) if isinstance(wb_index, dict) else [])[:15]
            if isinstance(e, dict) and e.get("id")
        ]
        ctx["available_locations"] = [
            {"id": lid, "name": (linfo or {}).get("name") or lid}
            for lid, linfo in locations.items()
        ]
        ctx["mystic_assets"] = mem_extras["mystic_assets"]
        ctx["big_summaries"] = mem_extras["big_summaries"]
        ctx["chronicle_digest"] = rollover_mem["chronicle_digest"]
        ctx["known_dossiers"] = rollover_mem["known_dossiers"]
        ctx["worldbook_topics"] = wb_topics
        ctx["recent_turns"] = recent_turns
        _BRIDGE_CONTEXT_CACHE["sent_static_world"] = True

    if is_opening and state.get("opening_context"):
        ctx["opening_context"] = state.get("opening_context")

    parts: list[str] = ["【Chaldea Engine · 网页桥接导演指令】"]
    if need_skill_text:
        craft_rules = _load_compact_craft_rules()
        if craft_rules:
            parts.extend([
                "你现在担任型月 TRPG 导演。严格服从黑盒上下文与以下完整写作规程，严禁泄露任何数值、ID 或工程词。",
                "",
                craft_rules,
                "",
            ])
        _BRIDGE_CONTEXT_CACHE["last_skill_turn"] = turn_no
    elif use_external_skill:
        parts.append(f"【请严格遵循本对话已加载的 {clean_skill} Skill 导演规程、角色声纹与真名迷雾铁律（严禁泄露任何数值、未揭晓真名与工程词）。】")
        parts.append("")
    else:
        parts.append("延续上文导演规程、已发角色完整档案与真名迷雾铁律（严禁泄露未揭晓真名与任何数值）。")
        parts.append("")

    if is_opening:
        opening_rules = _load_genesis_opening_rules()
        if opening_rules:
            parts.extend(["【首幕开场特别规程】", opening_rules, ""])

    parts.extend([
        "【当前权威黑盒上下文（JSON）】",
        json.dumps(ctx, ensure_ascii=False),
        "",
        f"【本轮玩家行动（{event_name}）】",
        str(player_text or "继续推进开场/当前局面").strip(),
    ])

    pending_bs = (mem_extras.get("memory_tasks") or {}).get("pending_big_summary")
    if (not is_followup) and isinstance(pending_bs, dict) and pending_bs.get("entries"):
        parts.extend([
            "",
            f"【阶段大总结归档提醒】当前有 {pending_bs.get('total_unarchived', 0)} 条未归并纪要，本批请优先归并 {pending_bs.get('from_code')} ~ {pending_bs.get('to_code')}（共 {pending_bs.get('batch_count', 0)} 条，见 memory_tasks.pending_big_summary）。",
            "请在顶层 memory_digest 中顺手提交精炼阶段总结（不占正文、严禁剧透未看破真名），并把重要约定/私密称呼/长期伏笔写进 plot_updates：",
            '{"big_summary":{"arc_title":"≤18字阶段标题","from_code":"' + str(pending_bs.get("from_code") or "") + '","to_code":"' + str(pending_bs.get("to_code") or "") + '","summary_text":"120~260字客观阶段总结（含地点、人物交集、重要约定与伏笔）"},"plot_updates":[{"category":"vow|debt|secret|alliance|geas|foreshadow|objective","title":"≤24字标题","detail":"≤100字详情","status":"active"}]}',
        ])

    if (not is_followup) and compact_shadow_jobs:
        parts.extend([
            "",
            f"【幕后 NPC 工单提醒】当前有 {len(compact_shadow_jobs)} 条待落盘的幕后 NPC 行动工单（见 scene_brief.pending_shadow_jobs）。",
            "请在不占用正文篇幅、不向玩家剧透真名与行动的前提下，在顶层 shadow_acts 中顺手提交对应轻推演：",
            '{"job_id":"...","char_id":"...","target_location":"<candidate_locations之一>","action_summary":"≤50字幕后微动作","surface_clue":"≤45字无剧透表层痕迹(可空)","deep_clue":"≤60字勘查深层线索(可空)","next_dynamic_goal":"≤40字新阶段目标(可选)"}',
        ])

    if (not is_followup) and _RISK_CHECK_ACTION_RE.search(str(player_text or "")):
        parts.extend([
            "",
            "【黑盒掷骰门禁提醒】检测到本轮玩家行动涉及潜行/隐匿/偷听/造物/破阵/豁免或交锋。",
            "若存在失败风险或对方察觉可能，严禁直接输出 commit 凭空判成功！必须先只输出 need_tools 让本地 Python 掷骰裁决：",
            '{"mode":"need_tools","calls":[{"tool":"resolve_clash","args":{"attacker":"<行动者char_id>","defender":"<察觉者/对手char_id或空>","tactic":"stealth|craft|dispel|resist|assault|ambush|defend|retreat|np_release","concept_tags":[],"terrain_tags":[]}}]}',
        ])

    if tool_results:
        parts.extend([
            "",
            "【本地黑盒工具已执行并返回结果（你必须严格服从以下战报/档案，直接进入最终 commit 输出；若含 clash_id 必须全部原样填入 commit_turn.clash_ids，严禁将失败/暴露战报改写成成功）】",
            json.dumps(tool_results, ensure_ascii=False),
        ])

    if lint_errors:
        parts.extend([
            "",
            "【上一条输出未通过黑盒验收，请严格按以下错误修正后重新输出单个 JSON 块】",
            json.dumps(lint_errors, ensure_ascii=False),
        ])

    if send_static_world or need_skill_text or is_opening or is_followup:
        parts.extend(_output_contract_block())
    else:
        parts.extend([
            "",
            "【输出格式】沿用上文契约，只输出 1 个 ```txt ... ``` 代码块（mode 为 need_tools 或 commit；中文 tags；summary ≤32 字；禁 cg_request）。",
        ])

    return {
        "ok": True,
        "phase": state.get("phase"),
        "turn_no": turn_no,
        "prompt_mode": ctx["prompt_mode"],
        "full_chars_sent": full_chars_sent,
        "used_external_skill": bool(use_external_skill),
        "prompt": "\n".join(parts),
    }


def _clean_json_text(raw: str) -> str:
    s = str(raw or "")
    s = re.sub(r"[\ufeff\u200b\u200c\u200d]", "", s)
    return s.strip()


def _try_parse_json_obj(cand: str) -> dict[str, Any] | None:
    if not cand:
        return None
    for variant in (cand, re.sub(r",\s*([}\]])", r"\1", cand)):
        try:
            obj = json.loads(variant)
            if isinstance(obj, dict):
                return obj
        except Exception:
            continue
    return None


def extract_json_payload(raw_reply: str) -> dict[str, Any] | None:
    """从 Gemini 网页版原始回复中稳健提取最后一个合法 JSON 对象（容错尾逗号/BOM/零宽字符）。"""
    text = _clean_json_text(raw_reply)
    if not text:
        return None
    # 1. 优先匹配 ```txt / ```json / ... ``` 围栏
    blocks = re.findall(r"```(?:json|txt|text|chaldea_json)?\s*(\{.*?\})\s*```", text, re.S | re.I)
    for blk in reversed(blocks):
        obj = _try_parse_json_obj(blk.strip())
        if obj is not None:
            return obj
    # 2. 兼容尾部未闭合围栏
    m_open = re.search(r"```(?:json|txt|text|chaldea_json)?\s*(\{.*)$", text, re.S | re.I)
    if m_open:
        tail = m_open.group(1)
        end = tail.rfind("}")
        if end > 0:
            obj = _try_parse_json_obj(tail[: end + 1].strip())
            if obj is not None:
                return obj
    # 3. 兜底匹配最外层花括号
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        return _try_parse_json_obj(text[start : end + 1])
    return None


def execute_bridge_tools(calls: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """执行 Gemini 网页版请求的 need_tools 本地黑盒工具（严守零 numeric bonds 泄露与真名迷雾）。"""
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    dossier_map = _load_dossier_map(sid)
    results: list[dict[str, Any]] = []

    for call in (calls or [])[:4]:
        if not isinstance(call, dict):
            continue
        tname = str(call.get("tool") or "").strip()
        args = call.get("args") if isinstance(call.get("args"), dict) else {}
        try:
            if tname == "resolve_clash":
                res = resolve_clash(
                    state=state,
                    attacker=str(args.get("attacker") or ""),
                    defender=str(args.get("defender") or ""),
                    concept_tags=args.get("concept_tags"),
                    terrain_tags=args.get("terrain_tags"),
                    tactic=str(args.get("tactic") or "assault"),
                    violates_servant_code=bool(args.get("violates_servant_code", False)),
                    exploited_intel=args.get("exploited_intel"),
                    defender_exploited_intel=args.get("defender_exploited_intel"),
                    intel_rationale=str(args.get("intel_rationale") or ""),
                )
            elif tname == "get_lore":
                cid = str(args.get("char_id") or "").strip()
                raw_lore = get_lore(cid, state, session_id=sid)
                if isinstance(raw_lore, dict):
                    d_info = dossier_map.get(cid) or {}
                    tn_known = bool(d_info.get("true_name_known", cid == state.get("master_id")))
                    raw_lore["true_name_known"] = tn_known
                    if d_info.get("known_alias"):
                        raw_lore["known_alias"] = d_info["known_alias"]
                    if not tn_known:
                        raw_lore["fog_warning"] = (
                            "【真名未揭晓】玩家尚不知此人真名与历史称号，正文与玩家台词严禁直呼真名。"
                        )
                    if isinstance(raw_lore.get("state_facts"), dict):
                        raw_lore["state_facts"] = {
                            k: v for k, v in raw_lore["state_facts"].items() if k != "bonds"
                        }
                res = raw_lore
            elif tname == "inspect_scene":
                res = inspect_scene_facts(
                    state=state,
                    session_id=sid,
                    location_id=args.get("location_id") or state.get("glo_location"),
                    target_id=args.get("target_id"),
                )
            elif tname == "list_world_lore":
                res = list_world_lore(state, query=args.get("query"), session_id=sid)
            elif tname == "get_world_lore":
                res = get_world_lore(
                    str(args.get("topic_id") or ""),
                    state,
                    session_id=sid,
                    director_secret=bool(args.get("director_secret", False)),
                    reason=str(args.get("reason") or ""),
                )
            elif tname == "search_tm_lore":
                res = search_tm_lore(
                    query=str(args.get("query") or ""),
                    work=args.get("work"),
                    kind=args.get("kind"),
                    limit=int(args.get("limit") or 3),
                )
            elif tname == "recall_memory":
                res = recall_memory(
                    query=str(args.get("query") or ""),
                    code_index=str(args.get("code_index") or ""),
                    char_id=str(args.get("char_id") or ""),
                    location_id=str(args.get("location_id") or ""),
                    include_raw=bool(args.get("include_raw", False)),
                    top_k=int(args.get("top_k") or 5),
                    session_id=sid,
                )
            elif tname == "request_seal_confirm":
                armed = bool(state.get("seal_armed", False))
                seals = int(state.get("command_seals", 0))
                res = {
                    "ok": True,
                    "approved": armed and seals > 0,
                    "command_seals": seals,
                    "seal_armed": armed,
                    "message": (
                        "令咒已待命，可按令咒生效结算。"
                        if (armed and seals > 0)
                        else "（检测到令咒意图，请先点亮右栏令咒待命开关后再发送）"
                    ),
                }
            elif tname == "midgame_summon_or_contract":
                res = execute_midgame_summon_or_contract(args, state=state, session_id=sid)
            else:
                res = {"ok": False, "error": f"UNSUPPORTED_BRIDGE_TOOL:{tname}"}
        except Exception as exc:
            res = {"ok": False, "error": str(exc)}
        results.append({"tool": tname, "args": args, "result": res})
    return results


def apply_bridge_shadow_acts(shadow_acts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    locations = load_locations(str(state.get("worldline") or "fsn_fuyuki"))
    out: list[dict[str, Any]] = []
    for act in (shadow_acts or [])[:4]:
        if isinstance(act, dict) and act.get("char_id") and act.get("action_summary"):
            out.append(commit_shadow_act(state, act, locations, session_id=sid))
    return out


def apply_bridge_memory_digest(digest_payload: Any) -> dict[str, Any] | None:
    if not isinstance(digest_payload, dict) or not digest_payload:
        return None
    state = load_state()
    sid = str(state.get("session_id") or DEFAULT_SESSION_ID)
    try:
        return commit_memory_digest(payload=digest_payload, state=state, session_id=sid)
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


_TAG_ALIAS_MAP = {
    "daily": "日常", "calm": "静谧", "night": "深夜", "dusk": "黄昏",
    "stealth": "潜行", "mystery": "悬疑", "combat": "交锋", "battle": "交锋",
    "tense": "紧张", "epic": "史诗", "sad": "悲怆", "warm": "温柔", "rain": "雨夜",
}
_VALID_EXPRESSIONS = frozenset({
    "normal", "neutral", "smile", "happy", "angry", "battle", "serious", "surprised", "sad", "blush", "smug",
})
_EXPR_ALIAS = {"cold": "serious", "calm": "neutral", "smirk": "smug", "shock": "surprised", "shy": "blush"}


def sanitize_web_bridge_commit(payload: dict[str, Any], valid_audio_tags: set[str]) -> dict[str, Any]:
    """在提交 run_commit_turn 前自动兜底修正网页端常见的轻量展示格式小偏差，并移除 cg_request。"""
    if not isinstance(payload, dict):
        return payload
    out = dict(payload)
    out.pop("cg_request", None)
    if str(out.get("turn_kind") or "").strip().lower() == "intercept":
        return out

    scene = dict(out.get("scene") or {}) if isinstance(out.get("scene"), dict) else {}
    raw_tags = scene.get("tags") if isinstance(scene.get("tags"), list) else []
    clean_tags: list[str] = []
    for t in raw_tags:
        s = str(t or "").strip()
        mapped = _TAG_ALIAS_MAP.get(s.lower(), s)
        if mapped in valid_audio_tags and mapped not in clean_tags:
            clean_tags.append(mapped)
    if not clean_tags:
        clean_tags = ["日常"] if "日常" in valid_audio_tags else (sorted(valid_audio_tags)[:1] if valid_audio_tags else [])
    scene["tags"] = clean_tags[:3]
    out["scene"] = scene

    summary = str(out.get("summary") or "").strip()
    if len(summary) > 34:
        summary = summary[:33].rstrip("，、；。") + "…"
    out["summary"] = summary or "推进当前局面。"

    if isinstance(out.get("segments"), list):
        fixed_segs = []
        for seg in out["segments"]:
            if not isinstance(seg, dict):
                continue
            s = dict(seg)
            expr = str(s.get("expression") or "normal").strip().lower()
            expr = _EXPR_ALIAS.get(expr, expr)
            s["expression"] = expr if expr in _VALID_EXPRESSIONS else "normal"
            fixed_segs.append(s)
        out["segments"] = fixed_segs

    if isinstance(out.get("choices"), list):
        fixed_choices = []
        for ch in out["choices"][:3]:
            if not isinstance(ch, dict):
                continue
            c = dict(ch)
            txt = str(c.get("text") or "").strip()
            if len(txt) > 28:
                txt = txt[:27].rstrip("，、；。") + "…"
            c["text"] = txt
            fixed_choices.append(c)
        out["choices"] = fixed_choices

    return out
