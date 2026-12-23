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

from memory_db import (
    VALID_ASSET_STATUSES,
    VALID_ASSET_TYPES,
    VALID_INTEL_LEVELS,
    VALID_PLOT_CATEGORIES,
    VALID_PLOT_STATUSES,
    VALID_ROLE_TYPES,
)
from bg_selector import get_bg_by_id
from state_store import (
    BODY_PARTS,
    DATA_DIR,
    SLOT_DEFAULT_HOUR,
    TIME_SLOTS,
    advance_day_and_hour,
    advance_time_slot,
    hour_to_absolute_index,
    hour_to_time_slot,
    normalize_time_slot,
)

RULES_FILE = Path(DATA_DIR) / "lint" / "rules_v01.json"

ALLOWED_EVENT_TYPES = frozenset({
    "location_change", "time_advance", "entity_enter", "entity_exit", "entity_withdraw",
    "reveal_fact", "unlock_worldbook", "vfx_cue", "somatic_update", "romance_somatic_update", "bond_shift",
})
ROMANCE_SOMATIC_PARTS = ("face", "chest", "abdomen", "feet", "hands")
VALID_WORLDBOOK_STAGES = frozenset({"hint", "revealed"})
VALID_WITHDRAW_REASONS = frozenset({
    "departed", "abandoned_war", "incapacitated", "relic_stolen",
})
VALID_BOND_DIMENSIONS = frozenset({
    "trust", "respect", "affection", "understanding", "awe", "betrayal_risk", "romance",
})
VALID_BOND_DELTAS = frozenset({
    "up_small", "up_medium", "up_large", "down_small", "down_medium", "down_large",
})
ALLOWED_SEG_TYPES = frozenset({"narration", "dialogue", "thought"})
ALLOWED_TURN_KINDS = frozenset({"scene", "intercept"})
ALLOWED_ACTION_TYPES = frozenset({"activity", "combat", "dialogue"})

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
JARGON_CLICHE_RE = re.compile(
    r"魔术回路|大源|小源|根源之涡|魔力残渣|魔力余波|灵基波动|术式阵基|追踪术式|概念武装|抑止力|结界残痕|魔力压迫"
)
AMBUSH_POS_RE = re.compile(r"窗外|门外|檐口|屋脊|巷口|门缝")
AMBUSH_MOOK_RE = re.compile(r"纸符|纸鹤|纸虫|眼线|斥候|合围|暗哨|巡丁|差役|跟踪")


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
    external_hostiles_present: bool | None = None,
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
        for forbidden in ("scene", "segments", "events", "summary", "cg_request", "memory_patch", "choices"):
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
    scene_hour = scene.get("hour")
    raw_time_slot = scene.get("time_slot")
    time_slot = normalize_time_slot(raw_time_slot, hour=scene_hour)
    if time_slot not in TIME_SLOTS:
        errors.append(_err("ENUM_INVALID", "scene.time_slot", f"非法时段: {raw_time_slot}", f"传入 scene.hour（0..23，自动推算）或取自 {list(TIME_SLOTS)}"))
    if locations and loc_id not in locations:
        errors.append(_err("ENUM_INVALID", "scene.location_id", f"未知地点: {loc_id}", "取自当前剧本 locations_patch.json"))
    tags = scene.get("tags") or []
    if audio_tags_enum and isinstance(tags, list):
        bad_tags = [t for t in tags if t not in audio_tags_enum]
        if bad_tags:
            errors.append(_err("ENUM_INVALID", "scene.tags", f"非法音频标签: {bad_tags}", "取自 audio_registry.json 的 tags_enum"))

    # 背景差分独立通道（与音频 tags_enum 彻底解耦）
    bg_tags = scene.get("bg_tags")
    if bg_tags is not None:
        if not isinstance(bg_tags, list) or len(bg_tags) > 12 or any(not isinstance(t, str) or not t.strip() for t in bg_tags):
            errors.append(_err("SCHEMA_INVALID", "scene.bg_tags", "bg_tags 必须是不超过 12 项的非空字符串数组", "例如 [\"室内\", \"结界\"]"))
    bg_id = scene.get("bg_id")
    if bg_id is not None and str(bg_id).strip():
        if get_bg_by_id(str(bg_id).strip()) is None:
            errors.append(_err("ENUM_INVALID", "scene.bg_id", f"未知背景档案 ID: {bg_id}", "取自 asset/background/bg_registry.json"))
    scene_day = scene.get("day")
    if scene_day is not None and (isinstance(scene_day, bool) or not isinstance(scene_day, int) or not (-30 <= scene_day <= 999)):
        errors.append(_err("SCHEMA_INVALID", "scene.day", f"非法天数: {scene_day}", "取 -30..999 整数（0 表示序幕前夜，负数表示战前天数）"))
    if scene_hour is not None:
        if isinstance(scene_hour, bool) or not isinstance(scene_hour, int) or not (0 <= scene_hour <= 23):
            errors.append(_err("ENUM_INVALID", "scene.hour", f"非法小时值: {scene_hour}", "取 0..23 整数"))
    action_type = scene.get("action_type")
    if action_type is not None and str(action_type).strip() not in ALLOWED_ACTION_TYPES:
        errors.append(_err("ENUM_INVALID", "scene.action_type", f"非法 action_type: {action_type}", f"取自 {sorted(ALLOWED_ACTION_TYPES)}"))
    weather = scene.get("weather")
    if weather is not None and (not isinstance(weather, str) or len(weather) > 24):
        errors.append(_err("SCHEMA_INVALID", "scene.weather", "scene.weather 必须是 ≤24 字的字符串", "如 \"snow\" / \"rain\" / \"clear\""))

    # summary 校验
    summary = str(payload.get("summary") or "")
    max_sum = int(limits.get("summary_max_length", 30))
    if len(summary) > max_sum:
        errors.append(_err("SCHEMA_INVALID", "summary", f"summary 超过 {max_sum} 字", "压缩回执摘要"))
    _check_h3_numeric(summary, "summary", cfg, errors)
    _check_h4_markup(summary, "summary", cfg, errors)

    # 在场存活名单（present_set 保留回合前状态供 entity_enter/exit 校验；
    # speaking_present_set 并入本回合通过 events[].entity_enter 新登场的存活角色，允许其同回合发言）
    alive_set = set(state.get("alive_servants", [])) | set(state.get("alive_masters", []))
    present_set = set(state.get("present_entities", [])) or set(alive_set)
    speaking_present_set = set(present_set)
    raw_events_for_present = payload.get("events") if isinstance(payload.get("events"), list) else []
    for ev in raw_events_for_present:
        if isinstance(ev, dict) and ev.get("type") == "entity_enter":
            ent_id = str(ev.get("entity_id") or "").strip()
            if ent_id and ent_id in alive_set:
                speaking_present_set.add(ent_id)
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
                if speaker != "master" and (speaker not in alive_set or speaker not in speaking_present_set):
                    errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.speaker", f"发言者不在场或已死亡: {speaker}", "若是回忆请设 is_flashback=true"))

        portrait = seg.get("portrait")
        if portrait is not None:
            ent = None
            if isinstance(portrait, str):
                ent = portrait.strip() or None
            elif isinstance(portrait, dict) and portrait.get("entity"):
                ent = str(portrait["entity"]).strip() or None
            elif isinstance(portrait, dict) and portrait.get("char_id"):
                ent = str(portrait["char_id"]).strip() or None
            else:
                errors.append(_err("SCHEMA_INVALID", f"{p}.portrait", "portrait 必须是角色 ID 字符串或含 entity 的对象", "例如 \"artoria_pendragon\" 或 {\"entity\": \"artoria_pendragon\"}"))
            if ent and ent not in ("master", "player_master", "player_servant"):
                if is_fb:
                    if all_known and ent not in all_known:
                        errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.portrait", f"回忆立绘角色不存在: {ent}", "确认角色 ID"))
                elif ent not in alive_set:
                    errors.append(_err("SPEAKER_NOT_PRESENT", f"{p}.portrait", f"立绘角色已死亡或未登场: {ent}", "若是回忆请设 is_flashback=true"))

        if "hide_portrait" in seg and seg["hide_portrait"] is not None and not isinstance(seg["hide_portrait"], bool):
            errors.append(_err("SCHEMA_INVALID", f"{p}.hide_portrait", "hide_portrait 必须是布尔值", "填 true 或 false"))

        expr = seg.get("expression")
        if expr is not None:
            if not isinstance(expr, str):
                errors.append(_err("SCHEMA_INVALID", f"{p}.expression", "expression 必须是字符串", "使用 normal/smile/happy/angry/battle/serious/surprised/sad/blush/smug 等"))
            else:
                expr_clean = expr.strip().lower()
                known_expr_en = {
                    "normal", "neutral", "default", "smile", "happy", "angry",
                    "sad", "surprised", "serious", "battle", "blush", "smug", "tired",
                }
                if expr_clean and expr_clean.isascii() and expr_clean not in known_expr_en:
                    raw_warnings.append({"code": "W_EXPRESSION_UNKNOWN", "segment_index": i, "excerpt": expr_clean[:16], "hint": "建议使用标准表情键（normal/neutral/smile/happy/angry/battle/serious/surprised/sad/blush/smug）"})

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
            if len(sents) > int(limits.get("thought_max_sentences", 6)):
                raw_warnings.append({"code": "W_THOUGHT_LONG", "segment_index": i, "excerpt": text[:16], "hint": "单个心理段略长，可适当拆分换气"})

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
    if ellipsis_total > int(limits.get("ellipsis_max", 8)):
        raw_warnings.append({"code": "W_ELLIPSIS", "segment_index": -1, "excerpt": f"共 {ellipsis_total} 处", "hint": "省略号略多，适当换用停顿或动作"})
    if simile_total > int(limits.get("simile_max", 8)):
        raw_warnings.append({"code": "W_SIMILE_COUNT", "segment_index": -1, "excerpt": f"共 {simile_total} 处", "hint": "明喻略密，可更多直写物理感官"})
    if total_chars < int(limits.get("scene_min_length", 1100)):
        raw_warnings.append({"code": "W_LENGTH_LOW", "segment_index": -1, "excerpt": f"{total_chars} 字", "hint": "常规回合建议展开至 1200 字以上，给对白与细节留足空间"})
    if total_chars > 0:
        ratio = dialogue_chars / total_chars
        if ratio < float(limits.get("dialogue_ratio_min", 0.18)) or ratio > float(limits.get("dialogue_ratio_max", 0.65)):
            raw_warnings.append({"code": "W_DIALOGUE_RATIO", "segment_index": -1, "excerpt": f"{ratio:.0%}", "hint": "对白占比建议保持在 20%–65% 之间"})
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
    total_adv_hours = 0
    used_hours_adv = False
    used_slots_adv = False
    sim_day = int(state["glo_day"]) if state.get("glo_day") is not None else 1
    sim_hour = int(state["glo_hour"]) if state.get("glo_hour") is not None else SLOT_DEFAULT_HOUR.get(str(state.get("glo_time", "深夜")), 22)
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
            has_hours = "advance_hours" in ev and ev.get("advance_hours") is not None
            has_slots = "advance_slots" in ev and ev.get("advance_slots") is not None
            if has_hours:
                hrs = ev.get("advance_hours")
                if isinstance(hrs, bool) or not isinstance(hrs, int) or hrs < 0:
                    errors.append(_err("EVENT_REJECTED", p, "advance_hours 必须是非负整数", "时间只能向前推进（上限不限）"))
                else:
                    used_hours_adv = True
                    total_adv_hours += hrs
                    sim_day, sim_hour, _ = advance_day_and_hour(sim_day, sim_hour, hrs)
            elif has_slots:
                slots = ev.get("advance_slots")
                if isinstance(slots, bool) or not isinstance(slots, int) or slots <= 0:
                    errors.append(_err("EVENT_REJECTED", p, "advance_slots 必须是正整数", "时间只能向前推进"))
                else:
                    used_slots_adv = True
                    total_adv += slots
            elif (ev.get("day") is not None) or (ev.get("hour") is not None):
                raw_day = ev.get("day")
                raw_hour = ev.get("hour")
                raw_slot = ev.get("time_slot")
                norm_slot = normalize_time_slot(raw_slot, hour=raw_hour) if raw_slot is not None else None
                time_target_err = False
                if raw_day is not None and (isinstance(raw_day, bool) or not isinstance(raw_day, int) or not (-30 <= raw_day <= 999)):
                    errors.append(_err("EVENT_REJECTED", f"{p}.day", f"非法目标天数: {raw_day}", "取 -30..999 整数"))
                    time_target_err = True
                if raw_hour is not None and (isinstance(raw_hour, bool) or not isinstance(raw_hour, int) or not (0 <= raw_hour <= 23)):
                    errors.append(_err("EVENT_REJECTED", f"{p}.hour", f"非法目标小时值: {raw_hour}", "取 0..23 整数"))
                    time_target_err = True
                if raw_slot is not None and norm_slot is None:
                    errors.append(_err("ENUM_INVALID", f"{p}.time_slot", f"非法时段: {raw_slot}", f"取自 {list(TIME_SLOTS)}"))
                    time_target_err = True
                if not time_target_err:
                    tgt_day = raw_day if raw_day is not None else sim_day
                    tgt_hour = raw_hour if raw_hour is not None else (SLOT_DEFAULT_HOUR[norm_slot] if norm_slot in TIME_SLOTS else sim_hour)
                    cur_abs = hour_to_absolute_index(sim_day, sim_hour)
                    tgt_abs = hour_to_absolute_index(tgt_day, tgt_hour)
                    if tgt_abs < cur_abs:
                        errors.append(_err("EVENT_REJECTED", p, "time_advance 目标时间早于当前时间，时间只能向前推进", "确认目标 day/hour 不早于当前时刻"))
                    else:
                        used_hours_adv = True
                        total_adv_hours += (tgt_abs - cur_abs)
                        sim_day, sim_hour = tgt_day, tgt_hour
            else:
                errors.append(_err("EVENT_REJECTED", p, "time_advance 必须提供 advance_hours、advance_slots 或目标 day/hour", "推荐使用 advance_hours（整点小时）或 day+hour"))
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
        elif etype == "entity_withdraw":
            eid = str(ev.get("entity_id") or "").strip()
            if not eid:
                errors.append(_err("SCHEMA_INVALID", f"{p}.entity_id", "entity_withdraw 缺少 entity_id", "填写离开战场/弃权/被夺圣遗物的角色 ID"))
            elif known_entities and eid not in known_entities:
                errors.append(_err("ENTITY_UNKNOWN", f"{p}.entity_id", f"未知实体 ID: {eid}", "核对角色清单"))
            reason = str(ev.get("reason") or "departed").strip().lower()
            if reason not in VALID_WITHDRAW_REASONS:
                errors.append(_err("ENUM_INVALID", f"{p}.reason", f"非法退场原因: {reason}", f"仅允许 {sorted(VALID_WITHDRAW_REASONS)}"))
            if ev.get("note") is not None and not isinstance(ev.get("note"), str):
                errors.append(_err("SCHEMA_INVALID", f"{p}.note", "entity_withdraw.note 必须是字符串", "简述离场或圣遗物被夺经过"))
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
            elif vfx_registry and vid in vfx_registry:
                vfx_meta = vfx_registry[vid]
                owners = {str(o).strip() for o in (vfx_meta.get("owners") or []) if str(o).strip()}
                is_exclusive_np = bool(owners) and not bool(vfx_meta.get("generic"))
                if vfx_meta.get("kind") == "combat":
                    cid = ev.get("clash_id")
                    if not cid or cid not in submitted_set:
                        errors.append(_err("CLASH_REQUIRED", p, f"战斗类特效 {vid} 必须挂载有效 clash_id", "填入本回合 clash_id"))
                    elif is_exclusive_np and cid in issued:
                        rep = (issued[cid] or {}).get("report") or {}
                        if str(rep.get("tactic") or "").strip().lower() != "np_release":
                            errors.append(_err(
                                "NP_RELEASE_REQUIRED",
                                p,
                                f"专属宝具 {vid} 仅允许在真名解放（tactic='np_release'）交锋中触发",
                                "普通交锋请改用 slash/beam/barrage/domain 通用模板，真名解放请先调用 resolve_clash(tactic='np_release')",
                            ))
                        elif rep.get("attacker") not in owners and rep.get("defender") not in owners:
                            errors.append(_err(
                                "NP_OWNER_MISMATCH",
                                p,
                                f"专属宝具 {vid} 不属于本场交锋双方（{rep.get('attacker')} / {rep.get('defender')}）",
                                "仅可触发当前交锋角色的专属宝具或通用模板",
                            ))
                elif is_exclusive_np:
                    # 专属防御/辅助宝具（如 Avalon / Rho Aias / Lord Camelot / Garden of Avalon）：
                    # 若挂载 clash_id，则严格校验 np_release 与攻守归属；未挂载 clash_id 时校验至少一名持有者在场存活
                    cid = ev.get("clash_id")
                    if cid:
                        if cid not in submitted_set:
                            errors.append(_err("CLASH_ID_UNKNOWN", p, f"辅助宝具 {vid} 引用了无效 clash_id: {cid}", "填入本回合有效 clash_id 或省略"))
                        elif cid in issued:
                            rep = (issued[cid] or {}).get("report") or {}
                            if str(rep.get("tactic") or "").strip().lower() != "np_release":
                                errors.append(_err(
                                    "NP_RELEASE_REQUIRED",
                                    p,
                                    f"专属宝具 {vid} 挂入交锋时仅允许在 tactic='np_release' 下触发",
                                    "真名解放请使用 tactic='np_release'，非交锋独立守护请省略 clash_id",
                                ))
                            elif rep.get("attacker") not in owners and rep.get("defender") not in owners:
                                errors.append(_err(
                                    "NP_OWNER_MISMATCH",
                                    p,
                                    f"专属宝具 {vid} 不属于本场交锋双方（{rep.get('attacker')} / {rep.get('defender')}）",
                                    "仅可触发当前交锋角色的专属宝具或通用 buff 模板",
                                ))
                    else:
                        if not (owners & speaking_present_set):
                            errors.append(_err(
                                "NP_OWNER_MISMATCH",
                                p,
                                f"专属辅助宝具 {vid} 的持有者（{sorted(owners)}）均未在场或已退场",
                                "仅可触发本回合在场存活角色的专属宝具或通用 buff 模板",
                            ))
            if "segment_index" in ev and ev["segment_index"] is not None:
                si = ev["segment_index"]
                if isinstance(si, bool) or not isinstance(si, int) or si < 0 or (segments and si >= len(segments)):
                    errors.append(_err("EVENT_REJECTED", f"{p}.segment_index", f"非法 segment_index: {si}", f"需为 0..{max(0, len(segments) - 1)} 整数或省略"))
            if "timing" in ev and ev["timing"] is not None:
                tm = str(ev["timing"]).strip().lower()
                if tm not in ("after", "before"):
                    errors.append(_err("ENUM_INVALID", f"{p}.timing", f"非法 timing: {ev['timing']}", "仅允许 'after'（默认，读完该句点击触发）或 'before'"))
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
        elif etype == "romance_somatic_update":
            eid = ev.get("entity_id")
            updates = ev.get("updates")
            if not eid or not isinstance(updates, dict) or not updates:
                errors.append(_err("EVENT_REJECTED", p, "romance_somatic_update 必须包含 entity_id 与非空 updates", "按 face/chest/abdomen/feet/hands 字典提交"))
                continue
            for part, val in updates.items():
                if part not in ROMANCE_SOMATIC_PARTS:
                    errors.append(_err("EVENT_REJECTED", f"{p}.updates.{part}", f"非法恋情体征部位键: {part}", f"仅限 {list(ROMANCE_SOMATIC_PARTS)}"))
                    continue
                if not isinstance(val, str) or len(val) > somatic_max:
                    errors.append(_err("EVENT_REJECTED", f"{p}.updates.{part}", f"体征描述必须 ≤ {somatic_max} 字", "精简为定性短语"))
                    continue
                _check_h3_numeric(val, f"{p}.updates.{part}", cfg, errors)
        elif etype == "bond_shift":
            eid = str(ev.get("entity_id") or "").strip()
            dim = str(ev.get("dimension") or "").strip().lower()
            delta = str(ev.get("delta") or "").strip().lower()
            reason = str(ev.get("reason") or "").strip()
            if not eid or eid not in alive_set:
                errors.append(_err("EVENT_REJECTED", f"{p}.entity_id", f"好感变更目标不存在或已退场: {eid}", "仅允许填写存活角色的 char_id"))
            if dim not in VALID_BOND_DIMENSIONS:
                errors.append(_err("ENUM_INVALID", f"{p}.dimension", f"非法好感维度: {dim}", f"仅允许 {sorted(VALID_BOND_DIMENSIONS)}"))
            if delta not in VALID_BOND_DELTAS:
                errors.append(_err("ENUM_INVALID", f"{p}.delta", f"非法定性增减档位: {delta}", f"仅允许 {sorted(VALID_BOND_DELTAS)}"))
            if reason:
                if len(reason) > 48:
                    errors.append(_err("EVENT_REJECTED", f"{p}.reason", "bond_shift.reason 不得超过 48 字", "精简为定性短语"))
                _check_h3_numeric(reason, f"{p}.reason", cfg, errors)
        elif etype == "unlock_worldbook":
            tid = str(ev.get("topic_id") or "").strip()
            stg = str(ev.get("stage") or "").strip().lower()
            reason = str(ev.get("reason") or "").strip()
            if not tid:
                errors.append(_err("EVENT_REJECTED", f"{p}.topic_id", "unlock_worldbook 必须提供非空 topic_id", "取自 worldbook_secret_index 或 list_world_lore"))
            else:
                try:
                    from lore_loader import _resolve_worldbook_entries
                    wb_entries = _resolve_worldbook_entries(state, session_id=state.get("session_id"))
                    valid_ids = {str(x.get("id") or "") for x in wb_entries}
                    if valid_ids and tid not in valid_ids:
                        errors.append(_err("EVENT_REJECTED", f"{p}.topic_id", f"未知世界书词条 ID: {tid}", "取自 worldbook_secret_index 或 list_world_lore"))
                except Exception:
                    pass
            if stg not in VALID_WORLDBOOK_STAGES:
                errors.append(_err("ENUM_INVALID", f"{p}.stage", f"非法世界书解锁阶段: {stg}", "仅允许 'hint'（征兆层）或 'revealed'（真相层）"))
            if reason:
                if len(reason) > 60:
                    errors.append(_err("EVENT_REJECTED", f"{p}.reason", "unlock_worldbook.reason 不得超过 60 字", "精简为简短剧情依据"))
                _check_h3_numeric(reason, f"{p}.reason", cfg, errors)

    if last_loc_ev is not None and last_loc_ev != loc_id:
        errors.append(_err("EVENT_REJECTED", "events", "最后一个 location_change 必须等于 scene.location_id", "对齐地点字段"))
    # 已取消 4 小时硬性下限与严格时点算术拦截：时间由 AI 在每轮 scene 中自由输出；
    # 若显式使用旧版 advance_slots，仍保留基本对齐校验以兼容既有测试。
    if total_adv > 0 and not used_hours_adv and scene_hour is None:
        expected_slot = advance_time_slot(str(state.get("glo_time", "深夜")), total_adv)
        if expected_slot != time_slot:
            errors.append(_err("EVENT_REJECTED", "events", f"time_advance 后应为 {expected_slot}，与 scene.time_slot={time_slot} 不符", "对齐时段字段"))

    # 可选 memory_patch 轻量结构与枚举校验
    mem_patch = payload.get("memory_patch")
    if mem_patch is not None:
        if not isinstance(mem_patch, dict):
            errors.append(_err("SCHEMA_INVALID", "memory_patch", "memory_patch 必须是 JSON 对象", "传入字典或省略该字段"))
        else:
            d_updates = mem_patch.get("dossier_updates")
            if d_updates is not None:
                if not isinstance(d_updates, list):
                    errors.append(_err("SCHEMA_INVALID", "memory_patch.dossier_updates", "dossier_updates 必须是数组", "传入 list[dict]"))
                else:
                    for idx, item in enumerate(d_updates):
                        dp = f"memory_patch.dossier_updates[{idx}]"
                        if not isinstance(item, dict) or not str(item.get("char_id") or "").strip():
                            errors.append(_err("SCHEMA_INVALID", dp, "每项 dossier_update 必须包含非空 char_id", "补齐 char_id"))
                            continue
                        ilv = item.get("intel_level")
                        if ilv is not None and str(ilv).upper() not in VALID_INTEL_LEVELS:
                            errors.append(_err("ENUM_INVALID", f"{dp}.intel_level", f"非法情报等级: {ilv}", f"仅允许 {sorted(VALID_INTEL_LEVELS)}"))
                        rt = item.get("role_type")
                        if rt is not None and str(rt).lower() not in VALID_ROLE_TYPES:
                            errors.append(_err("ENUM_INVALID", f"{dp}.role_type", f"非法角色类别: {rt}", f"仅允许 {sorted(VALID_ROLE_TYPES)}"))

            p_updates = mem_patch.get("plot_updates")
            if p_updates is not None:
                if not isinstance(p_updates, list):
                    errors.append(_err("SCHEMA_INVALID", "memory_patch.plot_updates", "plot_updates 必须是数组", "传入 list[dict]"))
                else:
                    for idx, item in enumerate(p_updates):
                        pp = f"memory_patch.plot_updates[{idx}]"
                        if not isinstance(item, dict):
                            errors.append(_err("SCHEMA_INVALID", pp, "plot_update 必须是对象", "传入字典"))
                            continue
                        cat = item.get("category")
                        if cat is not None and str(cat).lower() not in VALID_PLOT_CATEGORIES:
                            errors.append(_err("ENUM_INVALID", f"{pp}.category", f"非法誓约/伏笔类别: {cat}", f"仅允许 {sorted(VALID_PLOT_CATEGORIES)}"))
                        st = item.get("status")
                        if st is not None and str(st).lower() not in VALID_PLOT_STATUSES:
                            errors.append(_err("ENUM_INVALID", f"{pp}.status", f"非法誓约/伏笔状态: {st}", f"仅允许 {sorted(VALID_PLOT_STATUSES)}"))

            a_updates = mem_patch.get("asset_updates")
            if a_updates is not None:
                if not isinstance(a_updates, list):
                    errors.append(_err("SCHEMA_INVALID", "memory_patch.asset_updates", "asset_updates 必须是数组", "传入 list[dict]"))
                else:
                    for idx, item in enumerate(a_updates):
                        ap = f"memory_patch.asset_updates[{idx}]"
                        if not isinstance(item, dict):
                            errors.append(_err("SCHEMA_INVALID", ap, "asset_update 必须是对象", "传入字典"))
                            continue
                        at = item.get("asset_type")
                        if at is not None and str(at).lower() not in VALID_ASSET_TYPES:
                            errors.append(_err("ENUM_INVALID", f"{ap}.asset_type", f"非法礼装/据点类别: {at}", f"仅允许 {sorted(VALID_ASSET_TYPES)}"))
                        st = item.get("status")
                        if st is not None and str(st).lower() not in VALID_ASSET_STATUSES:
                            errors.append(_err("ENUM_INVALID", f"{ap}.status", f"非法礼装/据点状态: {st}", f"仅允许 {sorted(VALID_ASSET_STATUSES)}"))

    # 可选 choices[] 校验（舞台内 3 项推荐行动 + 前端固定第 4 项自由输入）
    raw_choices = payload.get("choices")
    if raw_choices is not None:
        if not isinstance(raw_choices, list) or len(raw_choices) > 4:
            errors.append(_err("SCHEMA_INVALID", "choices", "choices 必须是不超过 4 项的数组（推荐 3 项）", "传入 3 项 {id, text, tone?} 对象"))
        else:
            for idx, ch in enumerate(raw_choices):
                cp = f"choices[{idx}]"
                ctext = ch.strip() if isinstance(ch, str) else (str(ch.get("text") or "").strip() if isinstance(ch, dict) else "")
                if not ctext:
                    errors.append(_err("SCHEMA_INVALID", cp, "选项必须包含非空 text", "传入 {id: 'c1', text: '...'}"))
                    continue
                if len(ctext) > 48:
                    errors.append(_err("SCHEMA_INVALID", f"{cp}.text", "单条选项文本不得超过 48 字", "精简为 10~28 字行动短语"))
                _check_h3_numeric(ctext, f"{cp}.text", cfg, errors)
                _check_h4_markup(ctext, f"{cp}.text", cfg, errors)

    # 非战斗术语过密 & 平静拍点凭空刷敌软警告（仅警告，绝不硬拒卡回合）
    full_turn_text = "\n".join(
        str(s.get("text") or "") for s in segments if isinstance(s, dict)
    )
    turn_clashes = payload.get("clash_ids") if isinstance(payload.get("clash_ids"), list) else []
    if not turn_clashes and str(action_type or "").strip() != "combat":
        jargon_hits = JARGON_CLICHE_RE.findall(full_turn_text)
        if len(jargon_hits) > 5:
            raw_warnings.append({
                "code": "JARGON_DENSITY_HIGH",
                "path": "segments",
                "message": f"非战斗回合魔术套词密度偏高（{len(jargon_hits)} 次），建议下幕多用日常人话与具体五感。",
            })
    if external_hostiles_present is False:
        has_non_player_enter = any(
            isinstance(ev, dict)
            and ev.get("type") == "entity_enter"
            and str(ev.get("entity_id") or "").strip() not in ("player_master", "player_servant", "master", str(state.get("master_id") or ""))
            for ev in raw_events_for_present
        )
        if not has_non_player_enter:
            tail_txt = full_turn_text[-450:]
            if AMBUSH_POS_RE.search(tail_txt) and AMBUSH_MOOK_RE.search(tail_txt):
                raw_warnings.append({
                    "code": "UNGROUNDED_AMBUSH_TROPE",
                    "path": "segments",
                    "message": "当前在场无正式敌对单位，结尾却出现门窗外刷眼线/杂兵征兆；下幕请聚焦当前空间、人物互动与玩家主动探索。",
                })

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
