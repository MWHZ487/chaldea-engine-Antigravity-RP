"""
Chaldea Engine · commit_turn 校验与 lint 引擎（V0.1 封板版）
严格实现 AGENT WORK/commit_turn_draft.md：
- H1：clash_id 集合校验 + INTERCEPT_AFTER_CLASH
- H2：GENESIS_LOCKED / SCHEMA_INVALID / ENUM_INVALID / SPEAKER_NOT_PRESENT（回忆豁免）/ EVENT_REJECTED / SEGMENT_TOO_LONG / INTERCEPT_HAS_PAYLOAD
- H3：数值泄露（LEAK_PERCENT / LEAK_STAT_NUMBER / LEAK_STAT_CN / LEAK_STATUS_BAR）
- H4：标签/宏/围栏/具名标题与行首或带括号 M00–M09
- 软警告（照常提交，最多 5 条，同类合并）
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from state_store import BODY_PARTS, DATA_DIR, TIME_SLOTS, advance_time_slot

RULES_FILE = Path(DATA_DIR) / "lint" / "rules_v01.json"

ALLOWED_EVENT_TYPES = frozenset({
    "location_change", "time_advance", "entity_enter", "entity_exit",
    "reveal_fact", "vfx_cue", "somatic_update",
})
ALLOWED_SEG_TYPES = frozenset({"narration", "dialogue", "thought"})
ALLOWED_TURN_KINDS = frozenset({"scene", "intercept"})

MARKUP_TAG_RE = re.compile(r"</?[A-Za-z][A-Za-z0-9_-]*(?:\s[^<>]*)?/?>")
MODULE_HEADER_RE = re.compile(r"(?:^|\n)M0[0-9](?![A-Za-z0-9])|[【\[\(（]M0[0-9][】\]\)）]")
PERCENT_RE = re.compile(r"[%％‰]")
STAT_CN_RE = re.compile(
    r"[一二三四五六七八九十百千半两几]+(?:成(?:血|魔力)|点(?:伤害|血|魔力))"
)
STATUS_BAR_LINE_RE = re.compile(
    r"(?:^|\n)\s*(?:血量|HP|耐久|魔力|MP|NP|好感|好感度|羁绊|信任|偏离度|偏离|伤害)\s*[:：]\s*\d+",
    re.I,
)
DIGIT_D_RE = re.compile(r"\bd\d+\b", re.I)
ELLIPSIS_RE = re.compile(r"……")
PAREN_RE = re.compile(r"[（(][^）)\n]{1,60}[）)]")
QUANT_DIGIT_RE = re.compile(r"(?<!第)(?<!\d)(\d+)(?!(?:年|点|:\d|次|章|幕|号))\s*(?:名|位|个|人|天|小时|只|把|件|划|道|张|次)")
RANK_TOKEN_RE = re.compile(r"(?<![A-Za-z])(?:EX|[A-E])(?:\+{1,3}|-{1,2})?(?![A-Za-z])")
PUNCT_NOISE_RE = re.compile(r"[!！]{2,}|[😂🤣😭😅😊😍😘👍❤️🔥✨]")


def load_rules(path: Path | None = None) -> dict[str, Any]:
    target = path or RULES_FILE
    if target.is_file():
        return json.loads(target.read_text(encoding="utf-8"))
    return {}


def _err(code: str, path: str, message: str, fix_hint: str) -> dict[str, str]:
    return {"code": code, "path": path, "message": message, "fix_hint": fix_hint}


def _check_h3_numeric(text: str, path: str, rules: dict[str, Any], errors: list[dict[str, str]]) -> None:
    if not text:
        return
    if PERCENT_RE.search(text):
        errors.append(_err("LEAK_PERCENT", path, "正文/摘要/体况中严禁出现百分比符号", "改用体感与定性描写"))
    if STAT_CN_RE.search(text):
        errors.append(_err("LEAK_STAT_CN", path, "严禁出现汉字数字+成/点+血量/魔力/伤害", "改为定性伤势或体感描写"))
    if STATUS_BAR_LINE_RE.search(text):
        errors.append(_err("LEAK_STATUS_BAR", path, "严禁出现状态栏式「标签：数字」行", "删除数值栏播报"))
    if DIGIT_D_RE.search(text):
        errors.append(_err("LEAK_STAT_NUMBER", path, "严禁在正文泄露骰点记法", "删除骰点表达"))

    words = rules.get("numeric_leak_words", [])
    if words:
        escaped = "|".join(re.escape(w) for w in words)
        near_re = re.compile(
            rf"(?:{escaped}).{{0,3}}[\d０-９]|[\d０-９].{{0,3}}(?:{escaped})"
        )
        if near_re.search(text):
            errors.append(_err("LEAK_STAT_NUMBER", path, "数字紧邻游戏数值词，疑似泄露私有数值", "删去具体数字并改用定性描写"))


def _check_h4_markup(text: str, path: str, rules: dict[str, Any], errors: list[dict[str, str]]) -> None:
    if not text:
        return
    if MARKUP_TAG_RE.search(text):
        errors.append(_err("MARKUP_TAG", path, "严禁出现 HTML/XML 标签", "移除尖括号标签"))
    if "{{" in text or "}}" in text:
        errors.append(_err("MARKUP_MACRO", path, "严禁出现模板宏标记", "移除双花括号"))
    if "```" in text:
        errors.append(_err("MARKUP_CODE_FENCE", path, "严禁出现代码围栏", "移除三个连续反引号"))
    for header in rules.get("markup_headers", []):
        if f"【{header}】" in text:
            errors.append(_err("MARKUP_HEADER", path, f"严禁输出具名标题【{header}】", "删除模块标题标记"))
    if MODULE_HEADER_RE.search(text):
        errors.append(_err("MARKUP_HEADER", path, "严禁输出模块编号标记 M00–M09", "删除行首或带括号模块编号"))


def validate_commit_turn(
    payload: dict[str, Any],
    state: dict[str, Any],
    issued_clashes: dict[str, dict[str, Any]] | None = None,
    consumed_clash_checker=None,
    locations: dict[str, Any] | None = None,
    audio_tags_enum: set[str] | None = None,
    vfx_registry: dict[str, dict[str, Any]] | None = None,
    known_entities: set[str] | None = None,
    allowed_facts: set[str] | None = None,
    rules: dict[str, Any] | None = None,
    has_pending_seal: bool = False,
) -> dict[str, Any]:
    """
    校验 commit_turn 入参：
    返回 { ok: bool, errors: list[dict], warnings: list[dict] }
    """
    cfg = rules if rules is not None else load_rules()
    limits = cfg.get("limits", {})
    issued = issued_clashes or {}
    errors: list[dict[str, str]] = []
    raw_warnings: list[dict[str, Any]] = []

    # 创世锁
    if state.get("phase") == "GENESIS":
        return {
            "ok": False,
            "errors": [_err("GENESIS_LOCKED", "state.phase", "创世阶段严禁调用 commit_turn", "先完成 list_facets 与 finalize_genesis")],
            "warnings": [],
        }

    if not isinstance(payload, dict):
        return {
            "ok": False,
            "errors": [_err("SCHEMA_INVALID", "$", "入参必须是 JSON 对象", "传入符合契约的字典")],
            "warnings": [],
        }

    turn_kind = payload.get("turn_kind")
    if turn_kind not in ALLOWED_TURN_KINDS:
        return {
            "ok": False,
            "errors": [_err("ENUM_INVALID", "turn_kind", f"非法 turn_kind: {turn_kind}", "仅允许 scene 或 intercept")],
            "warnings": [],
        }

    # ==================== intercept 轻分支 ====================
    if turn_kind == "intercept":
        if issued:
            errors.append(_err("INTERCEPT_AFTER_CLASH", "turn_kind", "本回合已结算交锋，禁止改走 intercept", "请按正常 scene 回合提交"))
        if payload.get("clash_ids"):
            errors.append(_err("CLASH_FORBIDDEN", "clash_ids", "intercept 回合不得携带 clash_ids", "移除 clash_ids"))
        for forbidden in ("scene", "segments", "events", "summary", "cg_request"):
            if forbidden in payload and payload[forbidden] is not None:
                errors.append(_err("INTERCEPT_HAS_PAYLOAD", forbidden, f"intercept 回合不得包含 {forbidden}", f"移除 {forbidden}"))
        ic = payload.get("intercept")
        if not isinstance(ic, dict) or not ic.get("actor") or not isinstance(ic.get("unknown_items"), list):
            errors.append(_err("SCHEMA_INVALID", "intercept", "intercept 必须包含 actor 与 unknown_items[]", "补全 intercept 对象"))
        return {"ok": len(errors) == 0, "errors": errors, "warnings": []}

    # ==================== scene 正常分支 ====================
    for req_key in ("pov", "scene", "segments", "summary"):
        if req_key not in payload or payload[req_key] is None:
            errors.append(_err("SCHEMA_INVALID", req_key, f"缺少必填字段 {req_key}", f"补充 {req_key}"))

    # H1: clash_ids 按集合校验
    submitted_clashes = payload.get("clash_ids") or []
    if not isinstance(submitted_clashes, list):
        errors.append(_err("SCHEMA_INVALID", "clash_ids", "clash_ids 必须是字符串数组", "传入 list[str]"))
        submitted_clashes = []
    submitted_set = set(submitted_clashes)
    issued_set = set(issued.keys())

    missing = issued_set - submitted_set
    if missing:
        errors.append(_err("CLASH_ID_MISSING", "clash_ids", f"缺少本回合已签发的 clash_id: {sorted(missing)}", "补齐本回合所有 issued clash_id"))
    unknown = set()
    for cid in submitted_set:
        if cid not in issued_set:
            if consumed_clash_checker and consumed_clash_checker(cid):
                unknown.add(cid)
            else:
                unknown.add(cid)
    if unknown:
        errors.append(_err("CLASH_ID_UNKNOWN", "clash_ids", f"包含非法或已消耗的 clash_id: {sorted(unknown)}", "仅使用本回合签发的有效 clash_id"))

    # scene 字段校验
    scene = payload.get("scene") if isinstance(payload.get("scene"), dict) else {}
    loc_id = scene.get("location_id")
    time_slot = scene.get("time_slot")
    if time_slot not in TIME_SLOTS:
        errors.append(_err("ENUM_INVALID", "scene.time_slot", f"非法时段: {time_slot}", f"取自 {list(TIME_SLOTS)}"))
    if locations and loc_id not in locations:
        errors.append(_err("ENUM_INVALID", "scene.location_id", f"未知地点: {loc_id}", "取自 data/lore/locations.json"))
    tags = scene.get("tags") or []
    if audio_tags_enum and isinstance(tags, list):
        bad_tags = [t for t in tags if t not in audio_tags_enum]
        if bad_tags:
            errors.append(_err("ENUM_INVALID", "scene.tags", f"非法音频标签: {bad_tags}", "取自 audio_registry.json 的 tags_enum"))

    # summary 校验
    summary = str(payload.get("summary") or "")
    max_sum = int(limits.get("summary_max_length", 30))
    if len(summary) > max_sum:
        errors.append(_err("SCHEMA_INVALID", "summary", f"summary 超过 {max_sum} 字", "压缩回执摘要"))
    _check_h3_numeric(summary, "summary", cfg, errors)
    _check_h4_markup(summary, "summary", cfg, errors)

    # 在场存活名单
    alive_set = set(state.get("alive_servants", [])) | set(state.get("alive_masters", []))
    present_set = set(state.get("present_entities", [])) or alive_set
    all_known = known_entities if known_entities is not None else (alive_set | set(state.get("dead_servants", [])) | set(state.get("dead_masters", [])))

    # segments[] 校验 + 软警告收集
    segments = payload.get("segments") if isinstance(payload.get("segments"), list) else []
    total_chars = 0
    dialogue_chars = 0
    ellipsis_total = 0
    simile_total = 0
    d_hard = int(limits.get("dialogue_hard_max", 300))
    n_hard = int(limits.get("narration_hard_max", 600))
    d_soft = int(limits.get("dialogue_soft_max", 120))
    n_soft = int(limits.get("narration_soft_max", 200))

    for i, seg in enumerate(segments):
        p = f"segments[{i}]"
        if not isinstance(seg, dict):
            errors.append(_err("SCHEMA_INVALID", p, "segment 必须是对象", "传入合法 segment"))
            continue
        stype = seg.get("type")
        if stype not in ALLOWED_SEG_TYPES:
            errors.append(_err("ENUM_INVALID", f"{p}.type", f"非法 segment type: {stype}", "仅允许 narration/dialogue/thought"))
            continue

        text = str(seg.get("text") or "")
        is_fb = bool(seg.get("is_flashback", False))
        speaker = seg.get("speaker")

        if stype in ("dialogue", "thought"):
            if not speaker:
                errors.append(_err("SCHEMA_INVALID", f"{p}.speaker", f"{stype} 必须指定 speaker", "补充角色 ID"))
            elif is_fb:
                if all_known and speaker not in all_known and speaker != "master":
                    errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.speaker", f"回忆角色不存在: {speaker}", "确认角色 ID"))
            else:
                if speaker != "master" and (speaker not in alive_set or speaker not in present_set):
                    errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.speaker", f"发言者不在场或已死亡: {speaker}", "若是回忆请设 is_flashback=true"))

        portrait = seg.get("portrait")
        if isinstance(portrait, dict) and portrait.get("entity"):
            ent = portrait["entity"]
            if is_fb:
                if all_known and ent not in all_known and ent != "master":
                    errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.portrait.entity", f"立绘角色不存在: {ent}", "确认角色 ID"))
            elif ent != "master" and ent not in alive_set:
                errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.portrait.entity", f"立绘角色已死亡或未登场: {ent}", "若是回忆请设 is_flashback=true"))

        max_len = d_hard if stype == "dialogue" else n_hard
        if len(text) > max_len:
            errors.append(_err("SEGMENT_TOO_LONG", f"{p}.text", f"单段超过硬上限 {max_len} 字", "按 ADV 节奏拆段"))

        _check_h3_numeric(text, f"{p}.text", cfg, errors)
        _check_h4_markup(text, f"{p}.text", cfg, errors)

        # ---- 软警告 ----
        total_chars += len(text)
        if stype == "dialogue":
            dialogue_chars += len(text)
            if len(text) > d_soft:
                raw_warnings.append({"code": "W_SEGMENT_LONG", "segment_index": i, "excerpt": text[:16], "hint": "对白偏长，建议拆分"})
        else:
            if len(text) > n_soft:
                raw_warnings.append({"code": "W_SEGMENT_LONG", "segment_index": i, "excerpt": text[:16], "hint": "旁白偏长，建议按一屏拆段"})
            if "你" in text:
                raw_warnings.append({"code": "W_POV_SECOND", "segment_index": i, "excerpt": "你", "hint": "旁白/心理段保持第三人称有限视角"})
            if PAREN_RE.search(text):
                raw_warnings.append({"code": "W_PAREN", "segment_index": i, "excerpt": PAREN_RE.search(text).group(0), "hint": "避免在旁白/心理用括号解释"})

        if stype == "thought":
            sents = [s for s in re.split(r"[。！？!?]+", text) if s.strip()]
            if len(sents) > int(limits.get("thought_max_sentences", 3)):
                raw_warnings.append({"code": "W_THOUGHT_LONG", "segment_index": i, "excerpt": text[:16], "hint": "单个心理段建议不超过三句"})

        for bw in cfg.get("banned_words", []):
            if bw in text:
                raw_warnings.append({"code": "W_BANNED_WORD", "segment_index": i, "excerpt": bw, "hint": "命中禁词，建议换朴实动作/感官描写"})
        for cp in cfg.get("contrast_patterns", []):
            m = re.search(cp, text)
            if m:
                raw_warnings.append({"code": "W_CONTRAST", "segment_index": i, "excerpt": m.group(0), "hint": "减少「不是……而是……」转折句"})
        tone_pat = cfg.get("tone_pattern")
        if tone_pat and re.search(tone_pat, text):
            raw_warnings.append({"code": "W_TONE", "segment_index": i, "excerpt": re.search(tone_pat, text).group(0), "hint": "对话尽量靠用词动作传语气"})
        for mp in cfg.get("meta_phrases", []):
            if mp in text:
                raw_warnings.append({"code": "W_META", "segment_index": i, "excerpt": mp, "hint": "避免元叙事/高维叙述"})

        ellipsis_total += len(ELLIPSIS_RE.findall(text))
        for sm in cfg.get("simile_markers", []):
            cnt = text.count(sm)
            simile_total += cnt
            if cnt > 0:
                for dom in cfg.get("simile_banned_domains", []):
                    if dom in text:
                        raw_warnings.append({"code": "W_SIMILE_DOMAIN", "segment_index": i, "excerpt": f"{sm}/{dom}", "hint": "避免机器/手术刀/小动物类比喻"})
        if QUANT_DIGIT_RE.search(text):
            raw_warnings.append({"code": "W_DIGIT", "segment_index": i, "excerpt": QUANT_DIGIT_RE.search(text).group(0), "hint": "数量词优先用汉字"})
        rank_ctx = cfg.get("rank_context_words", [])
        if rank_ctx:
            for rm in RANK_TOKEN_RE.finditer(text):
                win = text[max(0, rm.start() - 3): rm.end() + 3]
                if any(cw in win for cw in rank_ctx):
                    raw_warnings.append({"code": "W_RANK_LETTER", "segment_index": i, "excerpt": win, "hint": "少直接报面板等级字母，改写体感与现象"})
        if PUNCT_NOISE_RE.search(text):
            raw_warnings.append({"code": "W_PUNCT_NOISE", "segment_index": i, "excerpt": PUNCT_NOISE_RE.search(text).group(0), "hint": "移除噪声标点/颜文字"})
        for meme in cfg.get("noise_memes", []):
            if meme in text:
                raw_warnings.append({"code": "W_PUNCT_NOISE", "segment_index": i, "excerpt": meme, "hint": "避免网络梗"})

    # 全回合级软警告
    if ellipsis_total > int(limits.get("ellipsis_max", 2)):
        raw_warnings.append({"code": "W_ELLIPSIS", "segment_index": -1, "excerpt": f"共 {ellipsis_total} 处", "hint": "每轮省略号不超过两次"})
    if simile_total > int(limits.get("simile_max", 3)):
        raw_warnings.append({"code": "W_SIMILE_COUNT", "segment_index": -1, "excerpt": f"共 {simile_total} 处", "hint": "明喻每幕至多两三处"})
    if total_chars < int(limits.get("scene_min_length", 700)):
        raw_warnings.append({"code": "W_LENGTH_LOW", "segment_index": -1, "excerpt": f"{total_chars} 字", "hint": "常规回合建议 700 字起"})
    if total_chars > 0:
        ratio = dialogue_chars / total_chars
        if ratio < float(limits.get("dialogue_ratio_min", 0.1)) or ratio > float(limits.get("dialogue_ratio_max", 0.4)):
            raw_warnings.append({"code": "W_DIALOGUE_RATIO", "segment_index": -1, "excerpt": f"{ratio:.0%}", "hint": "对白占比建议保持在两到三成"})
    if segments:
        last = segments[-1]
        last_txt = str(last.get("text") or "")
        if last.get("type") == "thought":
            raw_warnings.append({"code": "W_ENDING", "segment_index": len(segments) - 1, "excerpt": last_txt[:16], "hint": "不建议以心理段收尾"})
        elif any(w in last_txt for w in cfg.get("ending_summary_words", [])):
            raw_warnings.append({"code": "W_ENDING", "segment_index": len(segments) - 1, "excerpt": last_txt[:16], "hint": "收尾避免总结/抒情句"})

    # 战报不符软警告
    full_text = "\n".join(str(s.get("text") or "") for s in segments)
    mismatch_map = cfg.get("report_mismatch", {})
    for meta in issued.values():
        rep = meta.get("report") or {}
        if rep.get("band") == "CRUSHED":
            for w in mismatch_map.get("CRUSHED", []):
                if w in full_text:
                    raw_warnings.append({"code": "W_REPORT_MISMATCH", "segment_index": -1, "excerpt": w, "hint": "战报为 CRUSHED，不可写成险胜"})
        if rep.get("death_verdict"):
            for w in mismatch_map.get("DEAD", []):
                if w in full_text:
                    raw_warnings.append({"code": "W_REPORT_MISMATCH", "segment_index": -1, "excerpt": w, "hint": "战报已宣判死亡，不可强行留命"})

    # events[] 校验（7 类 V0.1 事件）
    events = payload.get("events") or []
    if not isinstance(events, list):
        errors.append(_err("SCHEMA_INVALID", "events", "events 必须是数组", "传入 list[dict]"))
        events = []

    last_loc_ev = None
    total_adv = 0
    somatic_max = int(limits.get("somatic_max_length", 25))
    for i, ev in enumerate(events):
        p = f"events[{i}]"
        if not isinstance(ev, dict):
            errors.append(_err("SCHEMA_INVALID", p, "事件必须是对象", "传入合法事件字典"))
            continue
        etype = ev.get("type")
        if etype not in ALLOWED_EVENT_TYPES:
            errors.append(_err("ENUM_INVALID", f"{p}.type", f"非法事件类型: {etype}", f"仅允许 {sorted(ALLOWED_EVENT_TYPES)}"))
            continue

        if etype == "location_change":
            target_loc = ev.get("location_id")
            if locations and target_loc not in locations:
                errors.append(_err("EVENT_REJECTED", p, f"未知目标地点: {target_loc}", "取自 locations.json"))
            last_loc_ev = target_loc
        elif etype == "time_advance":
            slots = ev.get("advance_slots")
            if not isinstance(slots, int) or slots <= 0:
                errors.append(_err("EVENT_REJECTED", p, "advance_slots 必须是正整数", "时间只能向前推进"))
            else:
                total_adv += slots
        elif etype == "entity_enter":
            eid = ev.get("entity_id")
            if eid not in alive_set:
                errors.append(_err("EVENT_REJECTED", p, f"登场实体不存在或已死亡: {eid}", "检查存活名单"))
            elif eid in present_set and state.get("present_entities"):
                errors.append(_err("EVENT_REJECTED", p, f"实体已在场: {eid}", "不要重复 entity_enter"))
        elif etype == "entity_exit":
            eid = ev.get("entity_id")
            if state.get("present_entities") and eid not in present_set:
                errors.append(_err("EVENT_REJECTED", p, f"离场实体当前不在场: {eid}", "先确认在场名单"))
        elif etype == "reveal_fact":
            fid = ev.get("fact_id")
            if allowed_facts is not None and fid not in allowed_facts:
                errors.append(_err("EVENT_REJECTED", p, f"不允许揭晓的暗箱事实: {fid}", "遵循惰性显影原则"))
        elif etype == "vfx_cue":
            vid = ev.get("vfx_id")
            if vid == "command_seal":
                if not state.get("seal_armed", False) and not has_pending_seal:
                    errors.append(_err("EVENT_REJECTED", p, "未点亮令咒待命开关，禁止触发 command_seal", "先让玩家点亮右栏令咒按钮"))
            elif vfx_registry and vid not in vfx_registry:
                errors.append(_err("ENUM_INVALID", p, f"未知 vfx_id: {vid}", "取自 asset/vfx/registry.json"))
            elif vfx_registry and vfx_registry[vid].get("kind") == "combat":
                cid = ev.get("clash_id")
                if not cid or cid not in submitted_set:
                    errors.append(_err("CLASH_REQUIRED", p, f"战斗类特效 {vid} 必须挂载有效 clash_id", "填入本回合 clash_id"))
        elif etype == "somatic_update":
            eid = ev.get("entity_id")
            updates = ev.get("updates")
            if not eid or not isinstance(updates, dict) or not updates:
                errors.append(_err("EVENT_REJECTED", p, "somatic_update 必须包含 entity_id 与非空 updates", "按 7 部位字典提交"))
                continue
            for part, val in updates.items():
                if part not in BODY_PARTS:
                    errors.append(_err("EVENT_REJECTED", f"{p}.updates.{part}", f"非法部位键: {part}", f"仅限 {list(BODY_PARTS)}"))
                    continue
                if not isinstance(val, str) or len(val) > somatic_max:
                    errors.append(_err("EVENT_REJECTED", f"{p}.updates.{part}", f"部位描述必须 ≤ {somatic_max} 字", "精简为短语"))
                    continue
                _check_h3_numeric(val, f"{p}.updates.{part}", cfg, errors)

    if last_loc_ev is not None and last_loc_ev != loc_id:
        errors.append(_err("EVENT_REJECTED", "events", "最后一个 location_change 必须等于 scene.location_id", "对齐地点字段"))
    if total_adv > 0:
        expected_slot = advance_time_slot(str(state.get("glo_time", "深夜")), total_adv)
        if expected_slot != time_slot:
            errors.append(_err("EVENT_REJECTED", "events", f"time_advance 后应为 {expected_slot}，与 scene.time_slot={time_slot} 不符", "对齐时段字段"))

    # 合并同类软警告，最多保留 max_warnings 条
    merged: dict[str, dict[str, Any]] = {}
    for w in raw_warnings:
        code = w["code"]
        if code not in merged:
            merged[code] = {**w, "count": 1}
        else:
            merged[code]["count"] += 1
    max_w = int(limits.get("max_warnings", 5))
    warnings = list(merged.values())[:max_w]

    return {"ok": len(errors) == 0, "errors": errors, "warnings": warnings}
