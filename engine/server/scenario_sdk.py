"""
Chaldea Engine · 分世界规则插件标准库与动态加载器（Scenario SDK）

设计目标（类 C 标准库 + 按世界挂载脚本架构）：
1. 引擎主干（app.py / summon_engine.py / plot_anchor.py / world_sim.py）保持世界无关，只调用本 SDK 暴露的 4 个标准钩子；
2. 本模块提供统一的「标准库函数」（槽位归一化、局内补招物化、原作御主三态 INTACT/DISPLACED/REASSIGNED 结算、
   无从者单人保命钩子覆写、无主从者登记、局内动态召唤与断契重签）；
3. 每个剧本目录 data/lore/scenarios/<scenario_id>/ 下可按需放置 rules.py，实现以下任一可选钩子：
   - get_summon_rules(ctx: dict) -> dict
   - filter_candidates(candidates: list[dict], ctx: dict) -> list[dict]
   - settle_genesis_roster(ctx: GenesisSettlementContext) -> dict | None
   - on_turn_event(event_type: str, event_data: dict, ctx: TurnEventContext) -> dict | None
4. 未提供 rules.py 的世界（如魔夜、空境、月姬、FSR、FZ 等）自动回退到基于 scenario_meta.json 的零破坏默认实现，
   100% 兼容既有剧本与存档。
"""

from __future__ import annotations

from dataclasses import dataclass, field
import importlib.util
import json
import random
import re
import shutil
from pathlib import Path
from typing import Any

from lore_loader import (
    GLOBAL_CHARS_DIR,
    SCENARIOS_DIR,
    _merge_profile_override,
    list_facets,
    load_scenario_meta,
    resolve_char_source,
)
from state_store import (
    DEFAULT_SESSION_ID,
    atomic_write_json,
    default_body_status,
    get_session_dir,
    hour_to_absolute_index,
    load_world_shadow,
    save_world_shadow,
)

CANONICAL_SEVEN_CLASSES: tuple[str, ...] = (
    "Saber",
    "Archer",
    "Lancer",
    "Rider",
    "Caster",
    "Assassin",
    "Berserker",
)

EXTRA_CLASSES: tuple[str, ...] = (
    "Ruler",
    "Avenger",
    "Alter Ego",
    "MoonCancer",
    "Foreigner",
    "Pretender",
    "Shielder",
    "Beast",
)

_CLASS_LOOKUP: dict[str, str] = {
    c.lower(): c for c in (*CANONICAL_SEVEN_CLASSES, *EXTRA_CLASSES)
}
_CLASS_LOOKUP.update({
    "alter_ego": "Alter Ego",
    "alterego": "Alter Ego",
    "mooncancer": "MoonCancer",
    "moon_cancer": "MoonCancer",
})

_SAFE_SCENARIO_RE = re.compile(r"^[A-Za-z0-9_-]{1,60}$")

# (scenario_id -> (mtime_ns, module))
_RULES_MODULE_CACHE: dict[str, tuple[int, Any]] = {}


def normalize_class_name(raw: str | None) -> str:
    """将任意大小写职阶名归一化为标准写法（如 'saber' -> 'Saber', 'alter_ego' -> 'Alter Ego'）。"""
    text = str(raw or "").strip()
    if not text:
        return ""
    low = text.lower()
    if low in _CLASS_LOOKUP:
        return _CLASS_LOOKUP[low]
    return text


def normalize_worldline_mode(raw: str | None) -> str:
    """兼容 STRICT/LOOSE/SANDBOX 与协议文档中的 CANON/SEMI_SANDBOX/FREE_SANDBOX。"""
    m = str(raw or "LOOSE").strip().upper()
    if m in ("STRICT", "CANON"):
        return "STRICT"
    if m in ("SANDBOX", "FREE_SANDBOX"):
        return "SANDBOX"
    return "LOOSE"


def has_scenario_rules(scenario_id: str) -> bool:
    sid = str(scenario_id or "").strip()
    if not _SAFE_SCENARIO_RE.match(sid):
        return False
    return (SCENARIOS_DIR / sid / "rules.py").is_file()


def load_scenario_rules(scenario_id: str) -> Any | None:
    """
    动态按需加载 data/lore/scenarios/<scenario_id>/rules.py。
    - 基于文件 mtime_ns 自动热重载；
    - 若该世界未定义 rules.py，返回 None（走通用默认逻辑）。
    """
    sid = str(scenario_id or "").strip()
    if not _SAFE_SCENARIO_RE.match(sid):
        return None
    rules_path = SCENARIOS_DIR / sid / "rules.py"
    if not rules_path.is_file():
        _RULES_MODULE_CACHE.pop(sid, None)
        return None
    mtime_ns = rules_path.stat().st_mtime_ns
    cached = _RULES_MODULE_CACHE.get(sid)
    if cached is not None and cached[0] == mtime_ns:
        return cached[1]

    mod_name = f"chaldea_scenario_rules_{sid}"
    spec = importlib.util.spec_from_file_location(mod_name, str(rules_path))
    if spec is None or spec.loader is None:
        return None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    _RULES_MODULE_CACHE[sid] = (mtime_ns, module)
    return module


# ==================== 上下文数据对象（供分世界 rules.py 调用） ====================

@dataclass
class GenesisSettlementContext:
    scenario_id: str
    session_id: str
    state: dict[str, Any]
    payload: dict[str, Any]
    manifest: dict[str, Any]
    scenario_meta: dict[str, Any]
    worldline_mode: str
    start_mode: str
    time_anchor_id: str
    glo_day: int
    glo_hour: int
    player_master_id: str | None
    player_servants: list[str]
    replaced_slots: dict[str, str]
    extra_summons: list[str]
    sandbox_switches: dict[str, bool]
    war_roster: dict[str, Any]
    slot_locks: dict[str, Any]
    summon_catalyst: str = ""
    summon_mode: str = ""
    player_servant_id: str | None = None
    player_servant_binding: dict[str, Any] | None = None
    activity_weights: dict[str, float] = field(default_factory=dict)
    actor_goals: dict[str, dict[str, Any]] = field(default_factory=dict)
    set_flags: list[str] = field(default_factory=list)
    clear_flags: list[str] = field(default_factory=list)
    divergence_delta: int = 0
    notes: list[str] = field(default_factory=list)

    def add_flag(self, flag: str) -> None:
        fl = str(flag or "").strip()
        if fl and fl not in self.set_flags:
            self.set_flags.append(fl)
        if fl in self.clear_flags:
            self.clear_flags.remove(fl)

    def remove_flag(self, flag: str) -> None:
        fl = str(flag or "").strip()
        if fl and fl not in self.clear_flags:
            self.clear_flags.append(fl)
        if fl in self.set_flags:
            self.set_flags.remove(fl)

    def add_note(self, note: str) -> None:
        text = str(note or "").strip()
        if text and text not in self.notes:
            self.notes.append(text)

    def set_actor_goal(
        self,
        char_id: str,
        *,
        long_term_goal: str | None = None,
        dynamic_goal: str | None = None,
        goal_stage: str | None = None,
        wake_flags: list[str] | None = None,
        wake_weight: float | None = None,
        wake_on_high_divergence: bool | None = None,
    ) -> None:
        cid = str(char_id or "").strip()
        if not cid:
            return
        cur = self.actor_goals.setdefault(cid, {})
        if long_term_goal is not None:
            cur["long_term_goal"] = str(long_term_goal).strip()[:60]
        if dynamic_goal is not None:
            cur["dynamic_goal"] = str(dynamic_goal).strip()[:70]
        if goal_stage is not None:
            cur["goal_stage"] = str(goal_stage).strip().lower()
        if wake_flags is not None:
            cur["wake_flags"] = [str(f).strip() for f in wake_flags if str(f).strip()]
        if wake_weight is not None:
            cur["wake_weight"] = max(0.0, float(wake_weight))
        if wake_on_high_divergence is not None:
            cur["wake_on_high_divergence"] = bool(wake_on_high_divergence)


@dataclass
class TurnEventContext:
    scenario_id: str
    session_id: str
    state: dict[str, Any]
    scenario_meta: dict[str, Any]
    worldline_mode: str
    set_flags: list[str] = field(default_factory=list)
    clear_flags: list[str] = field(default_factory=list)
    divergence_delta: int = 0
    notes: list[str] = field(default_factory=list)

    def add_flag(self, flag: str) -> None:
        fl = str(flag or "").strip()
        if fl and fl not in self.set_flags:
            self.set_flags.append(fl)
        if fl in self.clear_flags:
            self.clear_flags.remove(fl)

    def remove_flag(self, flag: str) -> None:
        fl = str(flag or "").strip()
        if fl and fl not in self.clear_flags:
            self.clear_flags.append(fl)
        if fl in self.set_flags:
            self.set_flags.remove(fl)

    def add_note(self, note: str) -> None:
        text = str(note or "").strip()
        if text and text not in self.notes:
            self.notes.append(text)


# ==================== C 标准库风格辅助 API（供各世界 rules.py 直接调用） ====================

def get_default_servants_by_slot(scenario_meta: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    """解析 scenario_meta.default_cast.servants，按 slot 小写归组。"""
    raw = ((scenario_meta.get("default_cast") or {}).get("servants")) or []
    grouped: dict[str, list[dict[str, Any]]] = {}
    for entry in raw:
        if not isinstance(entry, dict) or not entry.get("char_id"):
            continue
        slot_key = str(entry.get("slot") or "").strip().lower()
        if not slot_key:
            continue
        grouped.setdefault(slot_key, []).append(dict(entry))
    return grouped


def read_session_char_profile(session_id: str, char_id: str) -> dict[str, Any] | None:
    pf = get_session_dir(session_id) / "characters" / char_id / "profile.json"
    if not pf.is_file():
        return None
    try:
        return json.loads(pf.read_text(encoding="utf-8"))
    except Exception:
        return None


def materialize_servant_into_session(
    char_id: str,
    *,
    scenario_id: str,
    session_id: str,
    state: dict[str, Any],
    facet_id: str | None = None,
    allow_fgo: bool = False,
    prefer_global_pool: bool = True,
) -> dict[str, Any]:
    """
    将一名新召唤（或暗箱补位召唤）的从者物化进 data/sessions/{session_id}/characters/{char_id}/，
    并原子同步 manifest.json、active_facets、bonds、body_status 与 alive_servants。
    """
    cid = str(char_id or "").strip()
    if not cid:
        return {"ok": False, "error": "EMPTY_CHAR_ID"}

    session_dir = get_session_dir(session_id)
    session_chars_dir = session_dir / "characters"
    session_chars_dir.mkdir(parents=True, exist_ok=True)
    dst_dir = session_chars_dir / cid

    source_tag = "session"
    need_copy = not (dst_dir / "profile.json").is_file()
    if not need_copy and prefer_global_pool and facet_id and not (dst_dir / "facets" / f"{facet_id}.md").is_file():
        need_copy = True
    if need_copy:
        resolved = resolve_char_source(
            cid,
            scenario_id=None if prefer_global_pool else scenario_id,
            allow_global=True,
        )
        if resolved is None and prefer_global_pool:
            resolved = resolve_char_source(cid, scenario_id=scenario_id, allow_global=True)
        if resolved is None:
            return {"ok": False, "error": f"CHAR_NOT_FOUND:{cid}"}
        src_dir, source_tag = resolved
        shutil.copytree(src_dir, dst_dir, dirs_exist_ok=True)

        ov_file = SCENARIOS_DIR / scenario_id / "overrides" / f"{cid}.json"
        if ov_file.is_file():
            try:
                prof_raw = json.loads((dst_dir / "profile.json").read_text(encoding="utf-8"))
                ov_patch = json.loads(ov_file.read_text(encoding="utf-8"))
                merged = _merge_profile_override(prof_raw, ov_patch)
                atomic_write_json(dst_dir / "profile.json", merged)
            except Exception:
                pass

    prof = json.loads((dst_dir / "profile.json").read_text(encoding="utf-8"))
    cls_name = normalize_class_name(prof.get("class_name"))
    hroot = str(prof.get("hero_root") or cid)

    # 选定激活侧面（确保对应 .md 文件真实存在于局内目录）
    chosen_facet = str(facet_id or "").strip()
    if chosen_facet and not (dst_dir / "facets" / f"{chosen_facet}.md").is_file():
        chosen_facet = ""
    if not chosen_facet:
        f_menu = list_facets(
            [cid],
            scenario_id=scenario_id,
            session_id=session_id,
            prefer_session=True,
            allow_fgo=allow_fgo,
        ).get(cid, {})
        if f_menu.get("auto_selected") and f_menu.get("facet_id"):
            chosen_facet = str(f_menu["facet_id"])
        elif f_menu.get("default_facet_id"):
            chosen_facet = str(f_menu["default_facet_id"])
        elif f_menu.get("options"):
            chosen_facet = str(f_menu["options"][0]["facet_id"])
        else:
            facets_map = prof.get("facets") or {}
            if isinstance(facets_map, dict) and facets_map:
                for cand_fid in facets_map.keys():
                    if (dst_dir / "facets" / f"{cand_fid}.md").is_file():
                        chosen_facet = str(cand_fid)
                        break

    if chosen_facet:
        state.setdefault("active_facets", {})[cid] = chosen_facet

    init_bond = dict(
        (prof.get("bond_profile") or {}).get("init")
        or {"trust": 15, "respect": 15, "affection": 10, "understanding": 5, "awe": 0, "betrayal_risk": 10}
    )
    state.setdefault("bonds", {}).setdefault(cid, init_bond)
    state.setdefault("body_status", {}).setdefault(
        cid, default_body_status(with_command_seal_mark=False)
    )

    if cls_name:
        alive_s = list(state.get("alive_servants") or [])
        if cid not in alive_s:
            alive_s.append(cid)
            state["alive_servants"] = alive_s
        dead_s = list(state.get("dead_servants") or [])
        if cid in dead_s:
            dead_s.remove(cid)
            state["dead_servants"] = dead_s
    else:
        alive_m = list(state.get("alive_masters") or [])
        if cid not in alive_m:
            alive_m.append(cid)
            state["alive_masters"] = alive_m

    manifest_path = session_dir / "manifest.json"
    if manifest_path.is_file():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}
    else:
        manifest = {"scenario_id": scenario_id, "characters": {}}
    manifest.setdefault("characters", {})[cid] = {
        "source": source_tag,
        "class_name": cls_name or prof.get("class_name"),
        "hero_root": hroot,
        "override_applied": False,
    }
    atomic_write_json(manifest_path, manifest)

    return {
        "ok": True,
        "char_id": cid,
        "true_name": prof.get("true_name", cid),
        "class_name": cls_name,
        "hero_root": hroot,
        "active_facet": chosen_facet,
    }


def remove_character_from_active_war(
    char_id: str,
    *,
    state: dict[str, Any],
    manifest: dict[str, Any] | None = None,
    session_id: str | None = None,
    purge_session_files: bool = False,
) -> None:
    """
    将未现界或因顶替连锁取消召唤的原作从者/角色移出本局活跃列表（不记入 dead_servants，因为从未现界）。
    """
    cid = str(char_id or "").strip()
    if not cid:
        return
    for key in ("alive_servants", "alive_masters", "present_entities"):
        arr = list(state.get(key) or [])
        if cid in arr:
            arr.remove(cid)
            state[key] = arr
    for map_key in ("active_facets", "bonds", "body_status"):
        mp = state.get(map_key)
        if isinstance(mp, dict):
            mp.pop(cid, None)
    sb = state.get("slot_bindings")
    if isinstance(sb, dict):
        for sk in [k for k, v in sb.items() if v == cid]:
            sb.pop(sk, None)
    if isinstance(manifest, dict) and isinstance(manifest.get("characters"), dict):
        manifest["characters"].pop(cid, None)
        if session_id:
            atomic_write_json(get_session_dir(session_id) / "manifest.json", manifest)
    if purge_session_files and session_id:
        cdir = get_session_dir(session_id) / "characters" / cid
        if cdir.is_dir():
            shutil.rmtree(cdir, ignore_errors=True)


def displace_master(
    ctx: GenesisSettlementContext,
    master_id: str,
    *,
    reason: str,
    hooks: list[str] | None = None,
    tier: str = "core",
    activity_weight: float | None = None,
    set_flags: list[str] | None = None,
    clear_flags: list[str] | None = None,
    drop_uncontracted_servants: list[str] | None = None,
) -> None:
    """
    标准库函数：将一名因玩家抢占职阶或时间线变动而失去从者的原作御主置为 DISPLACED 态：
    - war_roster 标记 has_servant=False, command_seals=0；
    - 覆写 plot_anchors_override[master_id]，剥离「从者跨距救场」钩子，仅保留个人魔术/礼装保命底牌；
    - 可选下调后台暗箱行动权重并同步世界旗标；
    - 可选将本不该现界的原配从者移出活跃列表。
    """
    mid = str(master_id or "").strip()
    if not mid:
        return
    ctx.war_roster.setdefault("masters", {})[mid] = {
        "status": "DISPLACED",
        "has_servant": False,
        "servant_id": None,
        "class_name": None,
        "command_seals": 0,
        "revealed_to_player": True,
        "displaced_reason": reason,
    }
    if hooks:
        ctx.state.setdefault("plot_anchors_override", {})[mid] = {
            "tier": tier,
            "hooks": [str(h).strip() for h in hooks if str(h).strip()],
        }
    bs = ctx.state.get("body_status") or {}
    if mid in bs and isinstance(bs[mid], dict):
        bs[mid]["right_arm"] = "完好"
    if activity_weight is not None:
        ctx.activity_weights[mid] = float(activity_weight)
    for fl in set_flags or []:
        ctx.add_flag(fl)
    for fl in clear_flags or []:
        ctx.remove_flag(fl)
    for scid in drop_uncontracted_servants or []:
        # 绝不误删玩家自己刚召唤或顶替选中的伙伴
        if scid in ctx.player_servants:
            continue
        remove_character_from_active_war(
            scid,
            state=ctx.state,
            manifest=ctx.manifest,
            session_id=ctx.session_id,
            purge_session_files=False,
        )
    ctx.add_note(f"[{mid} -> DISPLACED] {reason}")


def keep_master_intact(
    ctx: GenesisSettlementContext,
    master_id: str,
    *,
    servant_id: str,
    class_name: str,
    command_seals: int = 3,
    pre_summoned: bool = True,
    note: str = "",
) -> None:
    """标准库函数：确认一名原作御主维持原著主从契约（INTACT）。"""
    mid = str(master_id or "").strip()
    sid = str(servant_id or "").strip()
    cls = normalize_class_name(class_name)
    cls_key = cls.lower()
    if mid:
        ctx.war_roster.setdefault("masters", {})[mid] = {
            "status": "INTACT",
            "has_servant": True,
            "servant_id": sid,
            "class_name": cls,
            "command_seals": int(command_seals),
            "pre_summoned": bool(pre_summoned),
            "revealed_to_player": False,
            "note": note,
        }
    if cls_key and sid:
        ctx.war_roster.setdefault("slots", {})[cls_key] = {
            "class_name": cls,
            "servant_id": sid,
            "master_id": mid or None,
            "origin": "canon_intact",
            "pre_summoned": bool(pre_summoned),
            "revealed_to_player": False,
        }
        ctx.state.setdefault("slot_bindings", {})[cls_key] = sid


def activate_surviving_master(
    ctx: GenesisSettlementContext,
    master_id: str,
    *,
    servant_id: str | None = None,
    class_name: str | None = None,
    command_seals: int = 0,
    status: str = "SURVIVED_ACTIVE",
    reason: str = "",
    hooks: list[str] | None = None,
    tier: str = "major",
    activity_weight: float = 0.78,
    set_flags: list[str] | None = None,
) -> None:
    """
    标准库函数：激活在原著开战前本该遇害、但因时间线蝴蝶效应存活下来的御主/执行者（如巴泽特）。
    """
    mid = str(master_id or "").strip()
    if not mid:
        return
    # 确保角色已物化在局内
    materialize_servant_into_session(
        mid,
        scenario_id=ctx.scenario_id,
        session_id=ctx.session_id,
        state=ctx.state,
        prefer_global_pool=False,
    )
    cls = normalize_class_name(class_name) if class_name else None
    ctx.war_roster.setdefault("masters", {})[mid] = {
        "status": status,
        "has_servant": bool(servant_id),
        "servant_id": servant_id,
        "class_name": cls,
        "command_seals": int(command_seals),
        "revealed_to_player": False,
        "reason": reason,
    }
    if hooks:
        ctx.state.setdefault("plot_anchors_override", {})[mid] = {
            "tier": tier,
            "hooks": [str(h).strip() for h in hooks if str(h).strip()],
        }
    ctx.activity_weights[mid] = float(activity_weight)
    for fl in set_flags or []:
        ctx.add_flag(fl)
    if reason:
        ctx.add_note(f"[{mid} -> {status}] {reason}")


def reassign_master_to_open_class(
    ctx: GenesisSettlementContext,
    master_id: str,
    *,
    preferred_classes: list[str] | None = None,
    reserved_classes: set[str] | list[str] | None = None,
    catalyst: str = "",
    relic_linked_servants: list[str] | None = None,
    fallback_on_relic_miss: str = "affinity_fallback",
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    extra_filter_context: dict[str, Any] | None = None,
    reason: str = "",
    seed: int | None = None,
) -> dict[str, Any]:
    """
    标准库函数：为被抢占职阶或失位顺延的原作御主从当前尚未锁定的圣杯空席中
    暗箱补抽一名合规从者（REASSIGNED，对玩家保持战争迷雾）：
    1. 优先按 relic_linked_servants（圣遗物直连白名单）在全部非预留空职阶中检索匹配英灵；
    2. 其次用 catalyst 跨全部非预留空职阶做关键词严格匹配（require_catalyst_hit=True），不再死锁首个空职阶；
    3. 若剩余空席均无圣遗物命中：
       - fallback_on_relic_miss == "displace" -> 返回 RELIC_NO_OPEN_MATCH（如韦伯手握披风却无匹配空席，转 DISPLACED）；
       - fallback_on_relic_miss == "affinity_fallback" -> 放下失效触媒，从非预留空席改走无触媒相性召唤。
    """
    from summon_engine import list_summon_candidates, summon_servant

    reserved_set = {normalize_class_name(c) for c in (reserved_classes or []) if normalize_class_name(c)}
    raw_open = [normalize_class_name(c) for c in (ctx.slot_locks.get("open_classes") or [])]
    available_open = [c for c in raw_open if c and c not in reserved_set]
    if not available_open:
        return {"ok": False, "error": "NO_OPEN_CLASS_FOR_REASSIGN", "master_id": master_id}

    used_ids: set[str] = set(ctx.state.get("alive_servants") or []) | set(ctx.state.get("dead_servants") or [])
    used_roots: set[str] = set()
    for cid in list(used_ids):
        prof = read_session_char_profile(ctx.session_id, cid)
        if prof:
            used_roots.add(str(prof.get("hero_root") or cid))
        else:
            used_roots.add(cid)

    allow_fgo = bool(ctx.sandbox_switches.get("allow_fgo_pool", False))
    allow_extra = bool(ctx.sandbox_switches.get("allow_extra_classes", False))
    all_known_lower = {c.lower() for c in (*CANONICAL_SEVEN_CLASSES, *EXTRA_CLASSES)}
    open_lower = {c.lower() for c in available_open}
    disallowed_classes = all_known_lower - open_lower
    rng = random.Random(seed) if seed is not None else random.SystemRandom()

    draw: dict[str, Any] | None = None
    reassigned_via = "affinity_fallback"
    clean_cat = str(catalyst or "").strip()
    linked_ids = [str(x).strip() for x in (relic_linked_servants or []) if str(x).strip()]

    # Pass 1: 圣遗物直连白名单跨所有非预留空职阶检索
    if linked_ids:
        all_cands = list_summon_candidates(
            class_name=None,
            exclude_char_ids=used_ids,
            exclude_hero_roots=used_roots,
            require_ready=True,
            scenario_id=ctx.scenario_id,
            allow_fgo=allow_fgo,
            allow_extra_classes=allow_extra,
        )
        if extra_filter_context:
            all_cands = invoke_filter_candidates(
                all_cands,
                scenario_id=ctx.scenario_id,
                class_name=None,
                catalyst=clean_cat,
                allow_fgo=allow_fgo,
                allow_extra_classes=allow_extra,
                extra_context=extra_filter_context,
            )
        cand_map = {
            str(c.get("id")): c
            for c in all_cands
            if normalize_class_name(c.get("class_name")) in available_open
        }
        pref_set = {normalize_class_name(c) for c in (preferred_classes or []) if normalize_class_name(c)}
        matched_linked: list[tuple[str, float]] = []
        for idx, lcid in enumerate(linked_ids):
            cinfo = cand_map.get(lcid)
            if not cinfo:
                continue
            w = max(1.0, 4.0 - idx * 0.45)
            if pref_set and normalize_class_name(cinfo.get("class_name")) in pref_set:
                w *= 1.35
            matched_linked.append((lcid, w))

        if matched_linked:
            tot = sum(w for _, w in matched_linked)
            pick_r = rng.uniform(0.0, tot)
            acc = 0.0
            picked_cid = matched_linked[-1][0]
            for lcid, w in matched_linked:
                acc += w
                if acc >= pick_r:
                    picked_cid = lcid
                    break
            cand_draw = summon_servant(
                scenario_id=ctx.scenario_id,
                catalyst=clean_cat,
                catalyst_char_id=picked_cid,
                exclude_char_ids=used_ids,
                exclude_hero_roots=used_roots,
                allow_fgo=allow_fgo,
                allow_extra_classes=allow_extra,
                seed=seed,
            )
            if cand_draw.get("ok"):
                draw = cand_draw
                reassigned_via = "relic_whitelist"

    # Pass 2: 圣遗物关键词跨全部非预留空职阶严格匹配
    if draw is None and clean_cat:
        cand_draw = summon_servant(
            scenario_id=ctx.scenario_id,
            class_name=None,
            catalyst=clean_cat,
            master_alignment=master_alignment,
            master_traits=master_traits,
            exclude_char_ids=used_ids,
            exclude_hero_roots=used_roots,
            exclude_classes=disallowed_classes,
            allow_fgo=allow_fgo,
            allow_extra_classes=allow_extra,
            require_catalyst_hit=True,
            extra_filter_context=extra_filter_context,
            seed=seed,
        )
        if cand_draw.get("ok"):
            draw = cand_draw
            reassigned_via = "relic_catalyst"

    # Pass 3: 圣遗物在所有空席均未命中时的兜底策略
    if draw is None:
        if (linked_ids or clean_cat) and str(fallback_on_relic_miss or "").strip().lower() == "displace":
            return {"ok": False, "error": "RELIC_NO_OPEN_MATCH", "master_id": master_id}
        pref_open = [
            normalize_class_name(pc)
            for pc in (preferred_classes or [])
            if normalize_class_name(pc) in available_open
        ]
        target_pool = pref_open or available_open
        fallback_exclude = all_known_lower - {c.lower() for c in target_pool}
        draw = summon_servant(
            scenario_id=ctx.scenario_id,
            class_name=None,
            catalyst="",
            master_alignment=master_alignment,
            master_traits=master_traits,
            exclude_char_ids=used_ids,
            exclude_hero_roots=used_roots,
            exclude_classes=fallback_exclude,
            allow_fgo=allow_fgo,
            allow_extra_classes=allow_extra,
            extra_filter_context=extra_filter_context,
            seed=seed,
        )
        reassigned_via = "affinity_fallback"

    if not draw or not draw.get("ok"):
        return draw or {"ok": False, "error": "REASSIGN_SUMMON_FAILED", "master_id": master_id}

    sv = draw["servant"]
    new_cid = str(sv["char_id"])
    chosen_facet = draw.get("active_facet") or (
        (draw.get("facet_options") or [{}])[0].get("facet_id")
    )

    mat = materialize_servant_into_session(
        new_cid,
        scenario_id=ctx.scenario_id,
        session_id=ctx.session_id,
        state=ctx.state,
        facet_id=chosen_facet,
        allow_fgo=allow_fgo,
        prefer_global_pool=True,
    )
    if not mat.get("ok"):
        return mat

    cls_norm = normalize_class_name(sv.get("class_name") or available_open[0])
    cls_key = cls_norm.lower()
    ctx.manifest.setdefault("characters", {})[new_cid] = {
        "source": "global_reassigned",
        "class_name": cls_norm,
        "hero_root": sv.get("hero_root", new_cid),
        "override_applied": False,
    }
    atomic_write_json(get_session_dir(ctx.session_id) / "manifest.json", ctx.manifest)

    ctx.state.setdefault("slot_bindings", {})[cls_key] = new_cid
    ctx.war_roster.setdefault("masters", {})[master_id] = {
        "status": "REASSIGNED",
        "has_servant": True,
        "servant_id": new_cid,
        "class_name": cls_norm,
        "command_seals": 3,
        "revealed_to_player": False,
        "fog_of_war": True,
        "reassigned_via": reassigned_via,
        "reason": reason or f"原定职阶受阻，改以空缺席位 {cls_norm} 完成了暗箱召唤。",
    }
    ctx.war_roster.setdefault("slots", {})[cls_key] = {
        "class_name": cls_norm,
        "servant_id": new_cid,
        "master_id": master_id,
        "origin": "reassigned_fog",
        "reassigned_via": reassigned_via,
        "revealed_to_player": False,
    }

    # 更新槽位锁：该空席已被暗箱占用
    cur_open = [normalize_class_name(c) for c in (ctx.slot_locks.get("open_classes") or [])]
    ctx.slot_locks["open_classes"] = [c for c in cur_open if c.lower() != cls_key]
    cur_locked = [normalize_class_name(c) for c in (ctx.slot_locks.get("locked_classes") or [])]
    if cls_norm not in cur_locked:
        cur_locked.append(cls_norm)
    ctx.slot_locks["locked_classes"] = cur_locked

    ctx.add_note(f"[{master_id} -> REASSIGNED:{reassigned_via}] 暗箱补召 {cls_norm}（迷雾未揭晓）")
    return {
        "ok": True,
        "master_id": master_id,
        "class_name": cls_norm,
        "servant_id": new_cid,
        "reassigned_via": reassigned_via,
        "active_facet": mat.get("active_facet"),
    }


# ==================== 冬木通用卡池过滤与三路径多米诺结算标准库 ====================

_EASTERN_TRAIT_MARKERS: tuple[str, ...] = (
    "日本",
    "和风",
    "源氏",
    "幕末",
    "新选组",
    "平安",
    "战国",
    "江户",
    "神道",
    "武士",
)

_EASTERN_FLAG_CACHE: dict[str, bool] = {}
_ANTI_HERO_FLAG_CACHE: dict[str, bool] = {}
_ANTI_HERO_TRAIT_MARKERS: tuple[str, ...] = (
    "反英雄",
    "魔性",
    "怪物",
    "妖",
    "复仇",
    "诅咒",
    "恶",
)


def is_anti_hero_servant(cand: dict[str, Any]) -> bool:
    """判定候选从者是否具备反英雄/恶属性特质（如 FSN 间桐樱受圣杯与间桐相性束缚必召反英雄）。"""
    cid = str(cand.get("id") or "").strip()
    if cid and cid in _ANTI_HERO_FLAG_CACHE:
        return _ANTI_HERO_FLAG_CACHE[cid]
    al = str(cand.get("alignment") or "")
    traits_str = " ".join(str(t) for t in (cand.get("traits") or []))
    if ("恶" in al) or any(m in traits_str for m in ("反英雄", "魔性", "怪物", "复仇")):
        if cid:
            _ANTI_HERO_FLAG_CACHE[cid] = True
        return True
    hit = False
    pf = GLOBAL_CHARS_DIR / cid / "profile.json" if cid else None
    if pf and pf.is_file():
        try:
            prof = json.loads(pf.read_text(encoding="utf-8"))
            p_al = str(prof.get("alignment") or "")
            p_tr = " ".join(str(t) for t in (prof.get("traits") or []))
            hit = ("恶" in p_al) or any(m in p_tr for m in _ANTI_HERO_TRAIT_MARKERS)
        except Exception:
            hit = False
    if cid:
        _ANTI_HERO_FLAG_CACHE[cid] = hit
    return hit


def is_hassan_lineage(cand: dict[str, Any]) -> bool:
    cid = str(cand.get("id") or "").lower()
    hroot = str(cand.get("hero_root") or "").lower()
    tname = str(cand.get("true_name") or "")
    return ("hassan" in cid) or ("hassan" in hroot) or ("哈桑" in tname)


def is_eastern_servant(cand: dict[str, Any]) -> bool:
    """判定候选从者是否属日本本土英灵（用于冬木无触媒随机池软降权，绝不做硬禁）。"""
    cid = str(cand.get("id") or "").strip()
    if cid in _EASTERN_FLAG_CACHE:
        return _EASTERN_FLAG_CACHE[cid]
    blob = f"{cid} {cand.get('true_name', '')} {' '.join(str(t) for t in (cand.get('traits') or []))}"
    if any(m in blob for m in _EASTERN_TRAIT_MARKERS):
        _EASTERN_FLAG_CACHE[cid] = True
        return True
    pf = GLOBAL_CHARS_DIR / cid / "profile.json"
    hit = False
    if pf.is_file():
        try:
            prof = json.loads(pf.read_text(encoding="utf-8"))
            p_blob = f"{prof.get('true_name', '')} {' '.join(str(t) for t in (prof.get('traits') or []))}"
            hit = any(m in p_blob for m in _EASTERN_TRAIT_MARKERS)
        except Exception:
            hit = False
    _EASTERN_FLAG_CACHE[cid] = hit
    return hit


def filter_fuyuki_candidates(
    candidates: list[dict[str, Any]],
    ctx: dict[str, Any],
    *,
    eastern_no_catalyst_weight: float = 0.35,
    exclude_wraiths: tuple[str, ...] = ("sasaki_kojirou",),
) -> list[dict[str, Any]]:
    """
    冬木大圣杯（FSN / FZ 通用）候选池过滤法则：
    1. 常规随机召唤池剔除违规架设亡灵（如柳洞寺山门伪 Assassin 佐佐木小次郎）；
    2. 不硬禁日本/东亚本土英灵：有圣遗物 100% 放行；无触媒非 FGO 随机池中略降本土权重以贴合西方圣杯基调；
    3. Assassin 哈桑铁律仅作用于「无触媒（catalyst 为空）」且非 FGO 池：一旦玩家提供明确圣遗物，直接放行全刺客池。
    """
    if not candidates:
        return candidates

    ex_set = set(exclude_wraiths)
    pool = [dict(c) for c in candidates if str(c.get("id") or "").strip() not in ex_set]
    if not pool:
        pool = [dict(c) for c in candidates]

    if bool(ctx.get("anti_hero_only", False)):
        anti_pool = [c for c in pool if is_anti_hero_servant(c)]
        if anti_pool:
            pool = anti_pool

    allow_fgo = bool(ctx.get("allow_fgo", False))
    clean_cat = str(ctx.get("catalyst") or "").strip()
    has_catalyst = bool(clean_cat)

    # 仅在「无触媒且非 FGO 池」时，对 Assassin 施加哈桑词源铁律，并对日本本土英灵施加轻度降权
    if not has_catalyst and not allow_fgo:
        if not bool(ctx.get("allow_non_hassan_assassin", False)):
            req_cls = normalize_class_name(ctx.get("class_name"))
            if req_cls == "Assassin":
                hassans = [c for c in pool if is_hassan_lineage(c)]
                if hassans:
                    pool = hassans
            else:
                non_assassins = [c for c in pool if normalize_class_name(c.get("class_name")) != "Assassin"]
                hassans = [
                    c for c in pool
                    if normalize_class_name(c.get("class_name")) == "Assassin" and is_hassan_lineage(c)
                ]
                if non_assassins or hassans:
                    pool = non_assassins + hassans

        if 0.0 < eastern_no_catalyst_weight < 1.0:
            for c in pool:
                if is_eastern_servant(c):
                    c["_rule_weight_mult"] = float(c.get("_rule_weight_mult", 1.0)) * eastern_no_catalyst_weight

    return pool


def detect_player_summon_path(
    ctx: GenesisSettlementContext,
    canon_specs: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    无须额外前端按钮，自动从玩家提交的 summon_catalyst / summon_mode / 实际召出从者推断三条路径：
    - STOLEN_CATALYST：带了非空触媒，且命中某原作御主圣遗物关键词、或经由触媒召出了该御主的原配从者；
    - OWN_CATALYST：带了非空触媒但未截胡该原作御主圣遗物（原御主保留圣遗物）；
    - NO_CATALYST：未填触媒的无触媒随机/相性召唤（即使凑巧摇中某原作从者，仅防 hero_root 冲突，不视作偷走圣遗物）。
    """
    raw_cat = str(ctx.summon_catalyst or "").strip()
    cat_low = raw_cat.lower()
    s_mode = str(ctx.summon_mode or "").strip().lower()
    p_servants = set(ctx.player_servants or [])

    if not p_servants and not raw_cat:
        return {"global_path": "NONE", "summon_catalyst": "", "stolen_masters": [], "by_master": {}}

    stolen_masters: list[str] = []
    by_master: dict[str, dict[str, Any]] = {}
    for spec in canon_specs:
        mid = str(spec.get("master_id") or "").strip()
        if not mid:
            continue
        c_sv = str(spec.get("canon_servant_id") or "").strip()
        kws = [str(k).strip().lower() for k in (spec.get("relic_keywords") or []) if str(k).strip()]
        has_relic = bool(kws or spec.get("relic_name"))

        kw_hit = bool(cat_low and kws and any(k in cat_low for k in kws))
        same_sv_with_cat = bool(
            cat_low
            and c_sv
            and c_sv in p_servants
            and s_mode in ("catalyst_exact", "catalyst_weighted", "")
        )
        explicit_replace_with_cat = bool(cat_low and c_sv and c_sv in ctx.replaced_slots)

        if has_relic and (kw_hit or same_sv_with_cat or explicit_replace_with_cat):
            m_path = "STOLEN_CATALYST"
            stolen_masters.append(mid)
        elif raw_cat:
            m_path = "OWN_CATALYST"
        else:
            m_path = "NO_CATALYST"

        by_master[mid] = {
            "path": m_path,
            "relic_name": str(spec.get("relic_name") or ""),
            "relic_stolen": m_path == "STOLEN_CATALYST",
        }

    global_path = "STOLEN_CATALYST" if stolen_masters else ("OWN_CATALYST" if raw_cat else "NO_CATALYST")
    return {
        "global_path": global_path,
        "summon_catalyst": raw_cat,
        "stolen_masters": stolen_masters,
        "by_master": by_master,
    }


def run_domino_roster_settlement(
    ctx: GenesisSettlementContext,
    canon_specs: list[dict[str, Any]],
    *,
    allow_reassign: bool = True,
    allow_dup: bool = False,
    extra_non_slot_servants: set[str] | None = None,
    defer_future_summons: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """
    按原著召唤时序执行的通用多米诺席位结算引擎：
    - 区分「截胡原作圣遗物 / 自有圣遗物占职阶 / 无触媒相性顺位」三条路径；
    - 支持 reserved_slot（如 FSN 士郎的 Saber 受阿瓦隆宿命预留，非玩家抢 Saber/截阿瓦隆时，其他御主改召绝不占走该席）；
    - 支持从者模式（servant / inherit_servant）：直接绑定玩家契约御主（PLAYER_CONTRACTED_MASTER）、移除被替换原配从者，
      跨职阶替换时允许被挤占职阶的御主动态补进空席；
    - 支持 defer_future_summons=True：将尚未到召唤日的阵营暂存进 war_roster.pending_summons 延迟召唤队列，
      不提前物化其从者、也不提前写死挤压旗标（如 bluebeard_absent），待时钟推进或局内死亡/离场时动态结算；
    - 7 席被前序御主与玩家填满后，排在最末尾且无预留的御主（如 FZ 雨生龙之介）自然被挤出转为 DISPLACED。
    """
    session_chars = set((ctx.manifest.get("characters") or {}).keys())
    non_slot_sv = set(extra_non_slot_servants or set())
    is_servant_start = ctx.start_mode in ("servant", "inherit_servant")
    binding = dict(ctx.player_servant_binding or {}) if is_servant_start else {}
    bound_mid = str(binding.get("matched_master_id") or "").strip() if is_servant_start else ""
    player_sv_id = str(ctx.player_servant_id or "").strip() if is_servant_start else ""
    replaced_sv_id = str(binding.get("replaced_servant_id") or "").strip() if is_servant_start else ""

    if is_servant_start and player_sv_id and bound_mid and player_sv_id in non_slot_sv:
        non_slot_sv.discard(player_sv_id)

    # 1) 统计玩家侧占据的职阶与已出场 hero_root
    player_classes: set[str] = set()
    used_servants: set[str] = set()
    used_hero_roots: set[str] = set()
    for ps_id in ctx.player_servants:
        pmeta = (ctx.manifest.get("characters") or {}).get(ps_id) or {}
        pcls = normalize_class_name(pmeta.get("class_name"))
        is_free_non_slot = bool(is_servant_start and not bound_mid and ps_id in non_slot_sv)
        if pcls and not is_free_non_slot:
            player_classes.add(pcls)
        used_servants.add(ps_id)
        used_hero_roots.add(str(pmeta.get("hero_root") or ps_id))

    path_info = detect_player_summon_path(ctx, canon_specs)
    stolen_set = set(path_info.get("stolen_masters") or [])
    ctx.war_roster["summon_path"] = path_info

    # 2) 初始化本局可分配标准七席（先扣除玩家所占常规职阶；allow_dup=True 时不互斥）
    open_classes: list[str] = [
        c for c in CANONICAL_SEVEN_CLASSES
        if allow_dup or c not in player_classes
    ]

    # 3) 计算预留席位（如 FSN 士郎的 Saber：只要玩家没抢该职阶、没顶替该御主/从者、没截胡其圣遗物，就为他锁留该席）
    reserved_map: dict[str, str] = {}
    for spec in canon_specs:
        mid = str(spec.get("master_id") or "").strip()
        cls = normalize_class_name(spec.get("canon_class"))
        c_sv = str(spec.get("canon_servant_id") or "").strip()
        if not spec.get("reserved_slot") or not cls or cls not in open_classes:
            continue
        if mid == ctx.player_master_id or mid == bound_mid or mid in stolen_set or c_sv in ctx.replaced_slots or c_sv in used_servants:
            continue
        reserved_map[cls] = mid

    settled_masters: set[str] = set()
    outcomes: dict[str, dict[str, Any]] = {}
    pending_summons: list[dict[str, Any]] = []
    cur_abs_h = hour_to_absolute_index(ctx.glo_day, ctx.glo_hour)
    cross_class_swap = False

    def _hero_root_of(cid: str) -> str:
        cmeta = (ctx.manifest.get("characters") or {}).get(cid) or {}
        if isinstance(cmeta, dict) and cmeta.get("hero_root"):
            return str(cmeta["hero_root"])
        prof = read_session_char_profile(ctx.session_id, cid)
        if prof and prof.get("hero_root"):
            return str(prof["hero_root"])
        return cid

    def _sync_slot_locks() -> None:
        locked_now = [c for c in CANONICAL_SEVEN_CLASSES if c not in open_classes]
        ctx.slot_locks["open_classes"] = list(open_classes)
        ctx.slot_locks["locked_classes"] = sorted(set(locked_now))

    # 3b) 从者模式：提前固化玩家契约御主，并清理其被替换的原配从者
    if is_servant_start and bound_mid:
        p_meta = (ctx.manifest.get("characters") or {}).get(player_sv_id) or {}
        p_cls = normalize_class_name(p_meta.get("class_name") or binding.get("player_class"))
        bound_spec = next((s for s in canon_specs if str(s.get("master_id") or "").strip() == bound_mid), None)
        bound_canon_cls = normalize_class_name((bound_spec or {}).get("canon_class"))
        if bound_canon_cls and p_cls and bound_canon_cls != p_cls:
            cross_class_swap = True
        to_drop: list[str] = []
        if replaced_sv_id and replaced_sv_id != player_sv_id:
            to_drop.append(replaced_sv_id)
        if bound_spec:
            c_sv_b = str(bound_spec.get("canon_servant_id") or "").strip()
            if c_sv_b and c_sv_b != player_sv_id and c_sv_b not in to_drop:
                to_drop.append(c_sv_b)
            for ex_d in bound_spec.get("extra_drop_servants") or []:
                ex_s = str(ex_d or "").strip()
                if ex_s and ex_s != player_sv_id and ex_s not in to_drop:
                    to_drop.append(ex_s)
        for drop_cid in to_drop:
            remove_character_from_active_war(
                drop_cid,
                state=ctx.state,
                manifest=ctx.manifest,
                session_id=ctx.session_id,
            )
        if p_cls:
            ctx.war_roster.setdefault("slots", {})[p_cls.lower()] = {
                "class_name": p_cls,
                "servant_id": player_sv_id,
                "master_id": bound_mid,
                "origin": "player_servant",
                "revealed_to_player": True,
            }
            ctx.state.setdefault("slot_bindings", {})[p_cls.lower()] = player_sv_id
        ctx.war_roster.setdefault("masters", {})[bound_mid] = {
            "status": "PLAYER_CONTRACTED_MASTER",
            "has_servant": True,
            "servant_id": player_sv_id,
            "class_name": p_cls,
            "command_seals": int(ctx.state.get("command_seals", 3)),
            "revealed_to_player": True,
            "summon_route": str(binding.get("summon_route") or ""),
            "replaced_servant_id": replaced_sv_id or None,
            "matched_tags": list(binding.get("matched_tags") or []),
            "note": str(binding.get("match_reason") or ""),
        }
        if bound_canon_cls:
            reserved_map.pop(bound_canon_cls, None)
        if p_cls:
            reserved_map.pop(p_cls, None)
        settled_masters.add(bound_mid)
        outcomes[bound_mid] = {
            "status": "PLAYER_CONTRACTED_MASTER",
            "servant_id": player_sv_id,
            "class_name": p_cls,
            "replaced_servant_id": replaced_sv_id or None,
        }
        if ctx.state.get("master_id") == bound_mid:
            # 防止 pass 4/5 误把契约御主当成玩家御主跳过或覆写
            pass

    effective_allow_reassign = bool(allow_reassign or cross_class_swap)

    # 4) 先行固定 pre_summoned=True 且未被玩家抢占/截胡的已现界阵营
    pre_summoned_classes: set[str] = set()
    for spec in canon_specs:
        mid = str(spec.get("master_id") or "").strip()
        cls = normalize_class_name(spec.get("canon_class"))
        c_sv = str(spec.get("canon_servant_id") or "").strip()
        if not spec.get("pre_summoned") or mid == ctx.player_master_id or mid in settled_masters:
            continue
        if mid not in session_chars and not spec.get("allow_missing_master_in_session"):
            continue
        c_hroot = _hero_root_of(c_sv) if c_sv else ""
        class_ok = (cls in open_classes) or allow_dup
        sv_ok = bool(c_sv and c_sv in (ctx.state.get("alive_servants") or []) and c_sv not in used_servants and c_hroot not in used_hero_roots and c_sv not in ctx.replaced_slots)
        if class_ok and sv_ok and mid not in stolen_set:
            keep_master_intact(
                ctx,
                mid,
                servant_id=c_sv,
                class_name=cls,
                pre_summoned=True,
                note=str(spec.get("intact_note") or ""),
            )
            if cls in open_classes:
                open_classes.remove(cls)
            if cls in CANONICAL_SEVEN_CLASSES:
                pre_summoned_classes.add(cls)
            reserved_map.pop(cls, None)
            used_servants.add(c_sv)
            used_hero_roots.add(c_hroot)
            settled_masters.add(mid)
            outcomes[mid] = {"status": "INTACT", "class_name": cls, "servant_id": c_sv, "pre_summoned": True}

    occupied_now = len({c for c in (player_classes | pre_summoned_classes) if c in CANONICAL_SEVEN_CLASSES})
    can_defer = bool(defer_future_summons and (allow_dup or occupied_now < 7))

    # 5) 严格按原著召唤时序执行多米诺结算（或将未来召唤推迟入队列）
    for idx, spec in enumerate(canon_specs):
        mid = str(spec.get("master_id") or "").strip()
        cls = normalize_class_name(spec.get("canon_class"))
        c_sv = str(spec.get("canon_servant_id") or "").strip()
        if not mid or mid in settled_masters:
            continue

        # 玩家直接顶替该原作御主：只清理未被玩家选中的原配从者（若职阶已被玩家占）
        if mid == ctx.player_master_id:
            if c_sv and c_sv not in ctx.player_servants and (cls not in open_classes or c_sv in ctx.replaced_slots):
                remove_character_from_active_war(c_sv, state=ctx.state, manifest=ctx.manifest, session_id=ctx.session_id)
            settled_masters.add(mid)
            outcomes[mid] = {"status": "PLAYER_REPLACED_MASTER"}
            continue

        if mid not in session_chars and not spec.get("allow_missing_master_in_session"):
            if c_sv and c_sv not in ctx.player_servants and c_sv in (ctx.state.get("alive_servants") or []):
                remove_character_from_active_war(c_sv, state=ctx.state, manifest=ctx.manifest, session_id=ctx.session_id)
            settled_masters.add(mid)
            continue

        # 5a) 战前延迟召唤队列：未来时间点才召唤的阵营暂不物化从者、不提前判死挤出
        s_day = spec.get("scheduled_day")
        s_hour = int(spec.get("scheduled_hour", 22))
        already_full_no_reassign = (not open_classes) and (not allow_dup) and (not pending_summons) and (not spec.get("allow_reassign", True))
        if can_defer and not spec.get("pre_summoned") and s_day is not None and not already_full_no_reassign:
            s_day_int = int(s_day)
            if hour_to_absolute_index(s_day_int, s_hour) > cur_abs_h:
                if c_sv and c_sv not in ctx.player_servants and c_sv in (ctx.state.get("alive_servants") or []):
                    remove_character_from_active_war(
                        c_sv,
                        state=ctx.state,
                        manifest=ctx.manifest,
                        session_id=ctx.session_id,
                        purge_session_files=False,
                    )
                if cls:
                    ctx.state.get("slot_bindings", {}).pop(cls.lower(), None)
                    ctx.war_roster.get("slots", {}).pop(cls.lower(), None)
                relic_stolen = mid in stolen_set
                is_sv_summoner = bool(spec.get("servant_summoner", False))
                if not is_sv_summoner:
                    ctx.war_roster.setdefault("masters", {})[mid] = {
                        "status": "PENDING_SUMMON",
                        "has_servant": False,
                        "servant_id": None,
                        "class_name": None,
                        "command_seals": 0,
                        "pre_summoned": False,
                        "revealed_to_player": False,
                        "scheduled_day": s_day_int,
                        "scheduled_hour": s_hour,
                        "pending_status": "SCHEDULED",
                        "note": f"尚未至召唤日程（预计 Day {s_day_int} {s_hour:02d}:00 举行仪式）。",
                    }
                pending_summons.append({
                    "master_id": mid,
                    "canon_class": cls,
                    "canon_servant_id": c_sv,
                    "scheduled_day": s_day_int,
                    "scheduled_hour": s_hour,
                    "location_id": str(spec.get("summon_location") or ""),
                    "status": "SCHEDULED",
                    "reserved_slot": bool(spec.get("reserved_slot", False)),
                    "servant_summoner": is_sv_summoner,
                    "extra_drop_servants": list(spec.get("extra_drop_servants") or []),
                    "relic_name": str(spec.get("relic_name") or ""),
                    "relic_keywords": list(spec.get("relic_keywords") or []),
                    "relic_stolen": relic_stolen,
                    "relic_linked_servants": list(spec.get("relic_linked_servants") or []),
                    "relic_catalyst_query": str(spec.get("relic_catalyst_query") or ""),
                    "backup_linked_servants": list(spec.get("backup_linked_servants") or []),
                    "backup_catalyst_query": str(spec.get("backup_catalyst_query") or ""),
                    "allow_reassign": bool(spec.get("allow_reassign", True)),
                    "allow_reassign_when_stolen": bool(spec.get("allow_reassign_when_stolen", False)),
                    "fallback_on_relic_miss": str(spec.get("fallback_on_relic_miss") or "affinity_fallback"),
                    "stolen_fallback": str(spec.get("stolen_fallback") or "affinity_fallback"),
                    "preferred_reassign_classes": list(spec.get("preferred_reassign_classes") or []),
                    "master_alignment": str(spec.get("master_alignment") or ""),
                    "master_traits": list(spec.get("master_traits") or []),
                    "anti_hero_only": bool(spec.get("anti_hero_only", False) or (spec.get("extra_filter_context") or {}).get("anti_hero_only", False)),
                    "allow_chaos_evil_fallback": bool(spec.get("allow_chaos_evil_fallback", False)),
                    "intact_note": str(spec.get("intact_note") or ""),
                    "keep_relic_reassign_reason": str(spec.get("keep_relic_reassign_reason") or ""),
                    "stolen_reassign_reason": str(spec.get("stolen_reassign_reason") or ""),
                    "displaced_reason": str(spec.get("displaced_reason") or ""),
                    "squeezed_reason": str(spec.get("squeezed_reason") or ""),
                    "stolen_displaced_reason": str(spec.get("stolen_displaced_reason") or ""),
                    "relic_miss_reason": str(spec.get("relic_miss_reason") or ""),
                    "displaced_hooks": list(spec.get("displaced_hooks") or []),
                    "displaced_tier": str(spec.get("displaced_tier") or "major"),
                    "displaced_weight": float(spec["displaced_weight"]) if spec.get("displaced_weight") is not None else None,
                    "reassigned_flags": list(spec.get("reassigned_flags") or []),
                    "stolen_flags": list(spec.get("stolen_flags") or []),
                    "displaced_flags": list(spec.get("displaced_flags") or []),
                    "clear_flags": list(spec.get("clear_flags") or []),
                    "order_index": idx,
                })
                if relic_stolen:
                    for fl in spec.get("stolen_flags") or []:
                        ctx.add_flag(fl)
                settled_masters.add(mid)
                outcomes[mid] = {
                    "status": "PENDING_SUMMON",
                    "scheduled_day": s_day_int,
                    "scheduled_hour": s_hour,
                    "relic_stolen": relic_stolen,
                }
                continue

        c_hroot = _hero_root_of(c_sv) if c_sv else ""
        relic_stolen = mid in stolen_set
        class_ok = (cls in open_classes) or allow_dup
        sv_alive = bool(c_sv and c_sv in (ctx.state.get("alive_servants") or []))
        sv_ok = bool(sv_alive and c_sv not in used_servants and c_hroot not in used_hero_roots and c_sv not in ctx.replaced_slots)

        if class_ok and sv_ok and not relic_stolen:
            keep_master_intact(
                ctx,
                mid,
                servant_id=c_sv,
                class_name=cls,
                pre_summoned=bool(spec.get("pre_summoned", False)),
                note=str(spec.get("intact_note") or ""),
            )
            if cls in open_classes:
                open_classes.remove(cls)
            reserved_map.pop(cls, None)
            used_servants.add(c_sv)
            used_hero_roots.add(c_hroot)
            settled_masters.add(mid)
            outcomes[mid] = {"status": "INTACT", "class_name": cls, "servant_id": c_sv}
            continue

        # 原配受阻：先移出未现界的原配从者（绝不误删玩家自己召出的同角色）
        if c_sv and c_sv not in ctx.player_servants:
            remove_character_from_active_war(c_sv, state=ctx.state, manifest=ctx.manifest, session_id=ctx.session_id)
        reserved_map.pop(cls, None)

        # 计算该御主可用空席（尊重他人的宿命预留席位）
        other_reserved = {rc for rc, owner in reserved_map.items() if owner != mid}
        usable_open = [c for c in open_classes if c not in other_reserved]
        _sync_slot_locks()

        can_try_reassign = (
            effective_allow_reassign
            and bool(spec.get("allow_reassign", True))
            and bool(usable_open)
            and (not relic_stolen or bool(spec.get("allow_reassign_when_stolen", False)))
        )

        reassigned_res: dict[str, Any] | None = None
        if can_try_reassign:
            step_seed = (int(seed) + idx * 97) if seed is not None else None
            if relic_stolen:
                r_linked = list(spec.get("backup_linked_servants") or [])
                r_cat = str(spec.get("backup_catalyst_query") or "")
                r_fb = str(spec.get("stolen_fallback") or "affinity_fallback")
                r_reason = str(
                    spec.get("stolen_reassign_reason")
                    or f"原定圣遗物被提前截胡，{mid} 改用备选手段从剩余空席完成了暗箱召唤。"
                )
            else:
                r_linked = list(spec.get("relic_linked_servants") or [])
                r_cat = str(spec.get("relic_catalyst_query") or "")
                r_fb = str(spec.get("fallback_on_relic_miss") or "affinity_fallback")
                r_reason = str(
                    spec.get("keep_relic_reassign_reason")
                    or f"原定职阶 {cls} 已被先行占据，{mid} 仍持有既有圣遗物，改从剩余空席响应了其他职阶英灵。"
                )

            cand = reassign_master_to_open_class(
                ctx,
                mid,
                preferred_classes=spec.get("preferred_reassign_classes"),
                reserved_classes=other_reserved,
                catalyst=r_cat,
                relic_linked_servants=r_linked,
                fallback_on_relic_miss=r_fb,
                master_alignment=str(spec.get("master_alignment") or ""),
                master_traits=list(spec.get("master_traits") or []),
                extra_filter_context=spec.get("extra_filter_context"),
                reason=r_reason,
                seed=step_seed,
            )
            if cand.get("ok"):
                reassigned_res = cand

        if reassigned_res is not None:
            new_cls = normalize_class_name(reassigned_res.get("class_name"))
            new_sv = str(reassigned_res.get("servant_id") or "")
            if new_cls in open_classes:
                open_classes.remove(new_cls)
            if new_sv:
                used_servants.add(new_sv)
                used_hero_roots.add(_hero_root_of(new_sv))
            for fl in spec.get("reassigned_flags") or []:
                ctx.add_flag(fl)
            if relic_stolen:
                for fl in spec.get("stolen_flags") or []:
                    ctx.add_flag(fl)
            if callable(spec.get("on_reassigned")):
                spec["on_reassigned"](ctx, reassigned_res, relic_stolen)
            settled_masters.add(mid)
            outcomes[mid] = {
                "status": "REASSIGNED",
                "class_name": new_cls,
                "servant_id": new_sv,
                "relic_stolen": relic_stolen,
                "reassigned_via": reassigned_res.get("reassigned_via"),
            }
            continue

        # 无法补召 -> DISPLACED（附带区分被截胡 / 保留触媒却无空席或无匹配）
        if relic_stolen:
            d_reason = str(spec.get("stolen_displaced_reason") or spec.get("displaced_reason") or f"{mid} 原定圣遗物已被提前截胡，未能完成从者召唤。")
        elif not usable_open:
            d_reason = str(spec.get("squeezed_reason") or spec.get("displaced_reason") or f"圣杯七席已在先序召唤与连锁改召中尽数占满，{mid} 失去召唤名额。")
        else:
            d_reason = str(spec.get("relic_miss_reason") or spec.get("displaced_reason") or f"原定职阶 {cls} 已被占且现有圣遗物无法在剩余空席响应英灵，{mid} 沦为无从者失格者。")

        d_flags = list(spec.get("displaced_flags") or [])
        if relic_stolen:
            d_flags.extend(spec.get("stolen_flags") or [])
        extra_drops = [c_sv] if c_sv else []
        extra_drops.extend(spec.get("extra_drop_servants") or [])
        displace_master(
            ctx,
            mid,
            reason=d_reason,
            hooks=spec.get("displaced_hooks"),
            tier=str(spec.get("displaced_tier") or "core"),
            activity_weight=spec.get("displaced_weight"),
            set_flags=d_flags,
            clear_flags=list(spec.get("clear_flags") or []),
            drop_uncontracted_servants=extra_drops,
        )
        if callable(spec.get("on_displaced")):
            spec["on_displaced"](ctx, relic_stolen, not usable_open)
        settled_masters.add(mid)
        outcomes[mid] = {
            "status": "DISPLACED",
            "relic_stolen": relic_stolen,
            "squeezed_out": not usable_open,
        }

    # 6) 最终重校 slot_locks（忽略第八骑受肉等非占槽特例）
    occupied_final: set[str] = set()
    for scid in list(ctx.state.get("alive_servants") or []):
        if scid in non_slot_sv:
            continue
        prof = read_session_char_profile(ctx.session_id, scid) or {}
        c_norm = normalize_class_name(prof.get("class_name"))
        if c_norm in CANONICAL_SEVEN_CLASSES:
            occupied_final.add(c_norm)
    ctx.slot_locks["locked_classes"] = sorted(occupied_final)
    ctx.slot_locks["open_classes"] = [c for c in CANONICAL_SEVEN_CLASSES if c not in occupied_final]
    if non_slot_sv:
        ctx.slot_locks["non_slot_servants"] = sorted(non_slot_sv)
    if pending_summons:
        pending_summons.sort(key=lambda e: (int(e["scheduled_day"]), int(e["scheduled_hour"]), int(e["order_index"])))
        ctx.war_roster["pending_summons"] = pending_summons
        recompute_pending_summon_queue(state=ctx.state, session_id=ctx.session_id)
        for e in pending_summons:
            mid = e["master_id"]
            if mid in outcomes and outcomes[mid].get("status") == "PENDING_SUMMON":
                outcomes[mid]["pending_status"] = e["status"]
    ctx.war_roster["domino_outcomes"] = outcomes
    return {"path_info": path_info, "outcomes": outcomes, "pending_summons": pending_summons}


# ==================== 战前延迟召唤队列与动态重算引擎 ====================

def _refresh_slot_locks_from_alive(state: dict[str, Any], session_id: str) -> list[str]:
    """按当前实际存活且占常规七席的从者重校 slot_locks，返回当前开放常规职阶列表。"""
    locks = state.setdefault("slot_locks", {})
    non_slot_sv = set(locks.get("non_slot_servants") or [])
    occupied: set[str] = set()
    for scid in list(state.get("alive_servants") or []):
        if scid in non_slot_sv:
            continue
        prof = read_session_char_profile(session_id, scid) or {}
        c_norm = normalize_class_name(prof.get("class_name"))
        if c_norm in CANONICAL_SEVEN_CLASSES:
            occupied.add(c_norm)
    # 兼容已被死去但尚未解锁的席位：保留原本手动锁死的槽位（仅以现界/已死亡占槽为准）
    for scid in list(state.get("dead_servants") or []):
        if scid in non_slot_sv:
            continue
        prof = read_session_char_profile(session_id, scid) or {}
        c_norm = normalize_class_name(prof.get("class_name"))
        if c_norm in CANONICAL_SEVEN_CLASSES:
            occupied.add(c_norm)
    open_cls = [c for c in CANONICAL_SEVEN_CLASSES if c not in occupied]
    locks["locked_classes"] = sorted(occupied)
    locks["open_classes"] = open_cls
    return open_cls


def recompute_pending_summon_queue(
    *,
    state: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    重算战前延迟召唤队列（pending_summons）：
    - 已死亡（dead_masters）或离场/弃权（departed_masters）的待召唤御主自动标 CANCELLED；
    - 剩余待召唤席位按 (scheduled_day, scheduled_hour, order_index) 分配 SCHEDULED / WAITLISTED；
    - 任何前期死亡、离场或圣遗物被夺（且无后手）都会立刻释放预估名额，自动将末位 WAITLISTED（如雨生龙之介）升格为 SCHEDULED。
    """
    war_roster = state.setdefault("war_roster", {})
    queue: list[dict[str, Any]] = list(war_roster.get("pending_summons") or [])
    if not queue:
        return {"scheduled": [], "waitlisted": [], "cancelled": [], "promoted": [], "demoted": []}

    open_cls = _refresh_slot_locks_from_alive(state, session_id)
    allow_dup = bool(
        (state.get("slot_locks") or {}).get("allow_duplicate_class")
        or (state.get("sandbox_switches") or {}).get("allow_duplicate_class", False)
    )
    dead_set = set(state.get("dead_masters") or [])
    dead_sv_set = set(state.get("dead_servants") or [])
    departed_set = set(state.get("departed_masters") or [])
    masters_map = war_roster.setdefault("masters", {})

    remaining_slots = 99 if allow_dup else max(0, len(open_cls))
    queue.sort(key=lambda e: (int(e.get("scheduled_day", 0)), int(e.get("scheduled_hour", 22)), int(e.get("order_index", 0))))

    scheduled: list[str] = []
    waitlisted: list[str] = []
    cancelled: list[str] = []
    promoted: list[str] = []
    demoted: list[str] = []

    alloc_entries: list[dict[str, Any]] = []
    for entry in queue:
        mid = str(entry.get("master_id") or "").strip()
        is_sv_summoner = bool(entry.get("servant_summoner", False))
        prev_st = str(entry.get("status") or "").upper()
        if prev_st in ("COMPLETED", "CANCELLED"):
            if prev_st == "CANCELLED":
                cancelled.append(mid)
            continue

        if (is_sv_summoner and mid in dead_sv_set) or ((not is_sv_summoner) and (mid in dead_set or mid in departed_set)):
            entry["status"] = "CANCELLED"
            entry["cancel_reason"] = "dead" if (mid in dead_sv_set or mid in dead_set) else str(entry.get("cancel_reason") or "departed")
            cancelled.append(mid)
            if (not is_sv_summoner) and isinstance(masters_map.get(mid), dict):
                masters_map[mid]["pending_status"] = "CANCELLED"
                masters_map[mid]["status"] = "DEAD" if mid in dead_set else "DEPARTED"
            continue

        alloc_entries.append(entry)

    # 先为正式人类御主预留席位，再将剩余空席分给从者违规召唤（如 FSN 伪 Assassin 佐佐木小次郎）
    ordered_for_alloc = [e for e in alloc_entries if not e.get("servant_summoner", False)] + [
        e for e in alloc_entries if e.get("servant_summoner", False)
    ]
    for entry in ordered_for_alloc:
        mid = str(entry.get("master_id") or "").strip()
        is_sv_summoner = bool(entry.get("servant_summoner", False))
        prev_st = str(entry.get("status") or "").upper()
        will_consume = not (bool(entry.get("relic_stolen")) and not bool(entry.get("allow_reassign_when_stolen")))
        if not will_consume:
            # 圣遗物已失且无后手：到点时将自然转为 DISPLACED，不预占后续席位
            new_st = "SCHEDULED"
        elif remaining_slots > 0:
            new_st = "SCHEDULED"
            remaining_slots -= 1
        else:
            new_st = "WAITLISTED"

        entry["status"] = new_st
        if (not is_sv_summoner) and isinstance(masters_map.get(mid), dict):
            masters_map[mid]["pending_status"] = new_st
        if new_st == "SCHEDULED":
            scheduled.append(mid)
            if prev_st == "WAITLISTED":
                promoted.append(mid)
        else:
            waitlisted.append(mid)
            if prev_st == "SCHEDULED":
                demoted.append(mid)

    war_roster["pending_summons"] = queue
    return {
        "scheduled": scheduled,
        "waitlisted": waitlisted,
        "cancelled": cancelled,
        "promoted": promoted,
        "demoted": demoted,
    }


def _register_shadow_actor_for_summoned(
    shadow: dict[str, Any],
    *,
    servant_id: str,
    class_name: str,
    master_id: str,
    fallback_location: str,
    session_id: str,
) -> str:
    """将动态到点召唤出的从者注册进 world_shadow.actors 并返回落点坐标。"""
    actors = shadow.setdefault("actors", {})
    m_meta = actors.get(master_id) or {}
    loc = str(m_meta.get("location_id") or fallback_location or "")
    prof = read_session_char_profile(session_id, servant_id) or {}
    mp = prof.get("motivation_profile") if isinstance(prof.get("motivation_profile"), dict) else {}
    actors[servant_id] = {
        "location_id": loc,
        "home_base": m_meta.get("home_base") or (loc or None),
        "patrol_zone": list(m_meta.get("patrol_zone") or ([loc] if loc else [])),
        "roam_mode": "roamer",
        "base_lost": False,
        "away_slots": 0,
        "activity_weight": float(m_meta.get("activity_weight", 0.8) or 0.8),
        "is_player": False,
        "class_name": class_name or prof.get("class_name"),
        "released_to_sandbox": True,
        "last_acted_slot": -1,
        "hidden_wounds": [],
        "long_term_goal": str(mp.get("grail_wish", {}).get("wish") or "")[:60] if isinstance(mp.get("grail_wish"), dict) else "",
        "dynamic_goal": str(mp.get("default_dynamic_goal") or "")[:70],
        "goal_stage": "executing",
    }
    return loc


def resolve_due_pending_summons(
    *,
    state: dict[str, Any],
    shadow: dict[str, Any],
    locations: dict[str, dict[str, Any]],
    cur_day: int,
    cur_hour: int,
    session_id: str = DEFAULT_SESSION_ID,
    rng: random.Random | None = None,
    register_fact_fn: Any = None,
) -> list[dict[str, Any]]:
    """
    在世界时钟推进到 cur_day / cur_hour 时，自动结算所有已到点的待召唤仪式：
    - 优先调用剧本 rules.py 的 resolve_pending_summon_spec(entry, state, shadow, session_id)（如 FZ 肯尼斯保留大帝披风）；
    - 分支 1：原配空席未占且圣遗物在手 -> 完整召出原配从者（INTACT）；
    - 分支 2：allow_chaos_evil_fallback（如龙之介在 Caster 被占时改召混沌·恶他职）或三路径跨空席改召（REASSIGNED，真名迷雾）；
    - 分支 3：无空席或圣遗物遗失/无匹配 -> 正式转为 DISPLACED 并写入 displaced_flags + plot_anchors_override。
    """
    from summon_engine import list_summon_candidates, summon_servant

    war_roster = state.setdefault("war_roster", {})
    queue: list[dict[str, Any]] = list(war_roster.get("pending_summons") or [])
    if not queue:
        return []

    recompute_pending_summon_queue(state=state, session_id=session_id)
    cur_abs_h = hour_to_absolute_index(cur_day, cur_hour)
    scenario_id = str(state.get("worldline") or shadow.get("scenario_id") or "fsn_fuyuki").strip()
    mod = load_scenario_rules(scenario_id)
    allow_dup = bool(
        (state.get("slot_locks") or {}).get("allow_duplicate_class")
        or (state.get("sandbox_switches") or {}).get("allow_duplicate_class", False)
    )
    allow_fgo = bool((state.get("sandbox_switches") or {}).get("allow_fgo_pool", False))
    allow_extra = bool((state.get("sandbox_switches") or {}).get("allow_extra_classes", False))
    all_known_lower = {c.lower() for c in (*CANONICAL_SEVEN_CLASSES, *EXTRA_CLASSES)}
    dead_set = set(state.get("dead_masters") or [])
    departed_set = set(state.get("departed_masters") or [])
    masters_map = war_roster.setdefault("masters", {})
    slots_map = war_roster.setdefault("slots", {})
    flags = set(shadow.get("world_flags") or [])
    results: list[dict[str, Any]] = []
    shadow_dirty = False

    def _add_surface_mana_pulse(loc_id: str, eid: str) -> None:
        if not loc_id or loc_id not in (locations or {}):
            return
        lname = str((locations.get(loc_id) or {}).get("name") or loc_id)
        clue = f"夜幕下「{lname}」方向曾短暂掠过一股异常沉重却转瞬即逝的魔力脉动。"
        if callable(register_fact_fn):
            from state_store import hour_to_time_slot
            register_fact_fn(
                shadow,
                location_id=loc_id,
                entity_ids=[],
                visibility="surface",
                encounter_type="mana_pulse",
                clue=clue,
                day=int(cur_day),
                time_slot=hour_to_time_slot(int(cur_hour)),
                turn_no=int(state.get("glo_turn", 0)),
                priority=1,
                source_event=f"pending_summon:{eid}",
            )
            return
        facts = shadow.setdefault("facts_locked", [])
        src_key = f"pending_summon:{eid}"
        if any(f.get("source_event") == src_key for f in facts if isinstance(f, dict)):
            return
        facts.append({
            "fact_id": f"SH_SUMMON_{eid}",
            "location_id": loc_id,
            "entity_ids": [],
            "visibility": "surface",
            "encounter_type": "mana_pulse",
            "clue": clue,
            "day": int(cur_day),
            "time_slot": "",
            "status": "active",
            "source_event": src_key,
        })

    for entry in queue:
        if entry.get("status") not in ("SCHEDULED", "WAITLISTED"):
            continue
        s_abs_h = hour_to_absolute_index(int(entry.get("scheduled_day", 0)), int(entry.get("scheduled_hour", 22)))
        if s_abs_h > cur_abs_h:
            continue

        mid = str(entry.get("master_id") or "").strip()
        if not mid or mid in dead_set or mid in departed_set:
            entry["status"] = "CANCELLED"
            entry["cancel_reason"] = "dead" if mid in dead_set else "departed"
            results.append({"master_id": mid, "outcome": "CANCELLED", "reason": entry["cancel_reason"]})
            continue

        # 允许剧本规则钩子按当前局势动态覆写该待召唤条目（例如 FZ 肯尼斯在韦伯离场后保留大帝披风，或 FSN 美狄亚未据守柳洞寺时取消小次郎）
        eff_entry = dict(entry)
        is_sv_summoner = bool(eff_entry.get("servant_summoner", False))
        if mod is not None and hasattr(mod, "resolve_pending_summon_spec"):
            hook_out = mod.resolve_pending_summon_spec(eff_entry, state, shadow, session_id)
            if isinstance(hook_out, dict):
                for fl in hook_out.get("set_flags") or []:
                    flags.add(str(fl))
                    shadow_dirty = True
                for fl in hook_out.get("clear_flags") or []:
                    flags.discard(str(fl))
                    shadow_dirty = True
                if hook_out.get("cancel"):
                    entry["status"] = "CANCELLED"
                    entry["cancel_reason"] = str(hook_out.get("cancel_reason") or "rule_cancelled")
                    results.append({"master_id": mid, "outcome": "CANCELLED", "reason": entry["cancel_reason"]})
                    continue

        open_classes = _refresh_slot_locks_from_alive(state, session_id)
        used_ids = set(state.get("alive_servants") or []) | set(state.get("dead_servants") or [])
        used_roots: set[str] = set()
        for u_id in used_ids:
            u_prof = read_session_char_profile(session_id, u_id) or {}
            used_roots.add(str(u_prof.get("hero_root") or u_id))

        cls = normalize_class_name(eff_entry.get("canon_class"))
        c_sv = str(eff_entry.get("canon_servant_id") or "").strip()
        relic_stolen = bool(eff_entry.get("relic_stolen"))
        c_prof = read_session_char_profile(session_id, c_sv) if c_sv else None
        if not c_prof and c_sv:
            src_hit = resolve_char_source(c_sv, scenario_id=scenario_id, allow_global=True)
            if src_hit and (src_hit[0] / "profile.json").is_file():
                try:
                    c_prof = json.loads((src_hit[0] / "profile.json").read_text(encoding="utf-8"))
                except Exception:
                    c_prof = None
        c_hroot = str((c_prof or {}).get("hero_root") or c_sv)

        class_ok = bool(cls and ((cls in open_classes) or allow_dup))
        sv_ok = bool(c_sv and c_sv not in used_ids and c_hroot not in used_roots)

        # ---- 分支 1：原配职阶空着且圣遗物在手 -> 完整原配召唤 ----
        if not relic_stolen and class_ok and sv_ok:
            mat = materialize_servant_into_session(
                c_sv,
                scenario_id=scenario_id,
                session_id=session_id,
                state=state,
                allow_fgo=allow_fgo,
                prefer_global_pool=False,
            )
            if mat.get("ok"):
                cls_norm = normalize_class_name(cls or mat.get("class_name"))
                cls_key = cls_norm.lower()
                state.setdefault("slot_bindings", {})[cls_key] = c_sv
                if not is_sv_summoner:
                    masters_map[mid] = {
                        "status": "INTACT",
                        "has_servant": True,
                        "servant_id": c_sv,
                        "class_name": cls_norm,
                        "command_seals": 3,
                        "pre_summoned": False,
                        "revealed_to_player": False,
                        "note": str(eff_entry.get("intact_note") or ""),
                    }
                slots_map[cls_key] = {
                    "class_name": cls_norm,
                    "servant_id": c_sv,
                    "master_id": mid,
                    "origin": "pending_summon_intact",
                    "revealed_to_player": False,
                }
                loc_used = _register_shadow_actor_for_summoned(
                    shadow,
                    servant_id=c_sv,
                    class_name=cls_norm,
                    master_id=mid,
                    fallback_location=str(eff_entry.get("location_id") or ""),
                    session_id=session_id,
                )
                _add_surface_mana_pulse(loc_used, f"{mid}_{cur_day}")
                shadow_dirty = True
                entry["status"] = "COMPLETED"
                entry["outcome"] = "INTACT"
                entry["summoned_servant_id"] = c_sv
                entry["summoned_class"] = cls_norm
                if mod is not None and hasattr(mod, "on_turn_event"):
                    ev_ctx = TurnEventContext(
                        scenario_id=scenario_id,
                        session_id=session_id,
                        state=state,
                        scenario_meta=load_scenario_meta(scenario_id) or {},
                        worldline_mode=normalize_worldline_mode(state.get("worldline_mode")),
                    )
                    mod.on_turn_event(
                        "pending_summon_resolved",
                        {"char_id": mid, "outcome": "INTACT", "servant_id": c_sv, "class_name": cls_norm, "relic_stolen": relic_stolen},
                        ev_ctx,
                    )
                    for fl in ev_ctx.set_flags:
                        flags.add(str(fl))
                        shadow_dirty = True
                    for fl in ev_ctx.clear_flags:
                        flags.discard(str(fl))
                        shadow_dirty = True
                results.append({"master_id": mid, "outcome": "INTACT", "class_name": cls_norm, "servant_id": c_sv})
                _refresh_slot_locks_from_alive(state, session_id)
                continue

        # ---- 分支 2A：无触媒混沌·恶顺延兜底（如 FZ 3-A 龙之介在 Caster 被占时改召他职恶/反英雄从者） ----
        draw: dict[str, Any] | None = None
        reassigned_via = ""
        reserved_other = {
            normalize_class_name(q.get("canon_class"))
            for q in queue
            if q.get("master_id") != mid
            and q.get("reserved_slot")
            and q.get("status") in ("SCHEDULED", "WAITLISTED")
        }
        reassign_open_classes = [c for c in open_classes if c not in reserved_other]
        extra_filter_ctx = {"anti_hero_only": True} if bool(eff_entry.get("anti_hero_only")) else None
        if bool(eff_entry.get("allow_chaos_evil_fallback")) and reassign_open_classes:
            disallowed = all_known_lower - {c.lower() for c in reassign_open_classes}
            cand_draw = summon_servant(
                scenario_id=scenario_id,
                class_name=None,
                catalyst="",
                master_alignment=str(eff_entry.get("master_alignment") or "混沌·恶"),
                master_traits=list(eff_entry.get("master_traits") or ["杀人狂", "血阵", "混沌", "恶"]),
                exclude_char_ids=used_ids,
                exclude_hero_roots=used_roots,
                exclude_classes=disallowed,
                allow_fgo=allow_fgo,
                allow_extra_classes=allow_extra,
                extra_filter_context={"anti_hero_only": True},
                seed=int(rng.randint(1, 999999)) if rng is not None else None,
            )
            if cand_draw.get("ok"):
                draw = cand_draw
                reassigned_via = "chaos_evil_fallback"

        # ---- 分支 2B：标准三路径改召（直连白名单 -> 触媒词条严格匹配 -> 相性兜底） ----
        elif (
            bool(eff_entry.get("allow_reassign", True))
            and reassign_open_classes
            and (not relic_stolen or bool(eff_entry.get("allow_reassign_when_stolen", False)))
        ):
            linked_ids = list(eff_entry.get("backup_linked_servants") or []) if relic_stolen else list(eff_entry.get("relic_linked_servants") or [])
            clean_cat = str(eff_entry.get("backup_catalyst_query") or "") if relic_stolen else str(eff_entry.get("relic_catalyst_query") or "")
            fb_policy = str(eff_entry.get("stolen_fallback") or "affinity_fallback") if relic_stolen else str(eff_entry.get("fallback_on_relic_miss") or "affinity_fallback")
            pref_classes = [normalize_class_name(c) for c in (eff_entry.get("preferred_reassign_classes") or []) if normalize_class_name(c)]
            disallowed = all_known_lower - {c.lower() for c in reassign_open_classes}
            local_seed = int(rng.randint(1, 999999)) if rng is not None else None

            if linked_ids:
                all_cands = list_summon_candidates(
                    class_name=None,
                    exclude_char_ids=used_ids,
                    exclude_hero_roots=used_roots,
                    require_ready=True,
                    scenario_id=scenario_id,
                    allow_fgo=allow_fgo,
                    allow_extra_classes=allow_extra,
                )
                cand_map = {
                    str(c.get("id")): c
                    for c in all_cands
                    if normalize_class_name(c.get("class_name")) in reassign_open_classes
                }
                picked_cid = next((lcid for lcid in linked_ids if lcid in cand_map), None)
                if picked_cid:
                    cd = summon_servant(
                        scenario_id=scenario_id,
                        catalyst=clean_cat,
                        catalyst_char_id=picked_cid,
                        exclude_char_ids=used_ids,
                        exclude_hero_roots=used_roots,
                        allow_fgo=allow_fgo,
                        allow_extra_classes=allow_extra,
                        extra_filter_context=extra_filter_ctx,
                        seed=local_seed,
                    )
                    if cd.get("ok"):
                        draw = cd
                        reassigned_via = "relic_whitelist"

            if draw is None and clean_cat:
                cd = summon_servant(
                    scenario_id=scenario_id,
                    class_name=None,
                    catalyst=clean_cat,
                    master_alignment=str(eff_entry.get("master_alignment") or ""),
                    master_traits=list(eff_entry.get("master_traits") or []),
                    exclude_char_ids=used_ids,
                    exclude_hero_roots=used_roots,
                    exclude_classes=disallowed,
                    allow_fgo=allow_fgo,
                    allow_extra_classes=allow_extra,
                    extra_filter_context=extra_filter_ctx,
                    require_catalyst_hit=True,
                    seed=local_seed,
                )
                if cd.get("ok"):
                    draw = cd
                    reassigned_via = "relic_catalyst"

            if draw is None and fb_policy.strip().lower() != "displace":
                pref_open = [c for c in pref_classes if c in reassign_open_classes]
                target_pool = pref_open or reassign_open_classes
                fb_exclude = all_known_lower - {c.lower() for c in target_pool}
                cd = summon_servant(
                    scenario_id=scenario_id,
                    class_name=None,
                    catalyst="",
                    master_alignment=str(eff_entry.get("master_alignment") or ""),
                    master_traits=list(eff_entry.get("master_traits") or []),
                    exclude_char_ids=used_ids,
                    exclude_hero_roots=used_roots,
                    exclude_classes=fb_exclude,
                    allow_fgo=allow_fgo,
                    allow_extra_classes=allow_extra,
                    extra_filter_context=extra_filter_ctx,
                    seed=local_seed,
                )
                if cd.get("ok"):
                    draw = cd
                    reassigned_via = "affinity_fallback"

        if draw is not None and draw.get("ok"):
            sv = draw["servant"]
            new_cid = str(sv["char_id"])
            chosen_facet = draw.get("active_facet") or ((draw.get("facet_options") or [{}])[0].get("facet_id"))
            mat = materialize_servant_into_session(
                new_cid,
                scenario_id=scenario_id,
                session_id=session_id,
                state=state,
                facet_id=chosen_facet,
                allow_fgo=allow_fgo,
                prefer_global_pool=True,
            )
            if mat.get("ok"):
                cls_norm = normalize_class_name(sv.get("class_name") or mat.get("class_name"))
                cls_key = cls_norm.lower()
                state.setdefault("slot_bindings", {})[cls_key] = new_cid
                masters_map[mid] = {
                    "status": "REASSIGNED",
                    "has_servant": True,
                    "servant_id": new_cid,
                    "class_name": cls_norm,
                    "command_seals": 3,
                    "revealed_to_player": False,
                    "fog_of_war": True,
                    "reassigned_via": reassigned_via,
                    "reason": str(
                        eff_entry.get("stolen_reassign_reason")
                        if relic_stolen
                        else eff_entry.get("keep_relic_reassign_reason")
                    ) or f"原定职阶受阻，改从剩余空席 {cls_norm} 完成暗箱召唤。",
                }
                slots_map[cls_key] = {
                    "class_name": cls_norm,
                    "servant_id": new_cid,
                    "master_id": mid,
                    "origin": f"pending_summon_{reassigned_via}",
                    "revealed_to_player": False,
                }
                loc_used = _register_shadow_actor_for_summoned(
                    shadow,
                    servant_id=new_cid,
                    class_name=cls_norm,
                    master_id=mid,
                    fallback_location=str(eff_entry.get("location_id") or ""),
                    session_id=session_id,
                )
                _add_surface_mana_pulse(loc_used, f"{mid}_{cur_day}")
                if reassigned_via == "chaos_evil_fallback":
                    flags.add("bluebeard_absent")
                    flags.add(f"{mid}_alt_servant")
                else:
                    for fl in eff_entry.get("reassigned_flags") or []:
                        flags.add(str(fl))
                    if relic_stolen:
                        for fl in eff_entry.get("stolen_flags") or []:
                            flags.add(str(fl))
                shadow_dirty = True
                entry["status"] = "COMPLETED"
                entry["outcome"] = "REASSIGNED"
                entry["reassigned_via"] = reassigned_via
                entry["summoned_servant_id"] = new_cid
                entry["summoned_class"] = cls_norm
                if mod is not None and hasattr(mod, "on_turn_event"):
                    ev_ctx = TurnEventContext(
                        scenario_id=scenario_id,
                        session_id=session_id,
                        state=state,
                        scenario_meta=load_scenario_meta(scenario_id) or {},
                        worldline_mode=normalize_worldline_mode(state.get("worldline_mode")),
                    )
                    mod.on_turn_event(
                        "pending_summon_resolved",
                        {"char_id": mid, "outcome": "REASSIGNED", "reassigned_via": reassigned_via, "servant_id": new_cid, "class_name": cls_norm, "relic_stolen": relic_stolen},
                        ev_ctx,
                    )
                    for fl in ev_ctx.set_flags:
                        flags.add(str(fl))
                        shadow_dirty = True
                    for fl in ev_ctx.clear_flags:
                        flags.discard(str(fl))
                        shadow_dirty = True
                results.append({"master_id": mid, "outcome": "REASSIGNED", "reassigned_via": reassigned_via, "class_name": cls_norm, "servant_id": new_cid})
                _refresh_slot_locks_from_alive(state, session_id)
                continue

        # ---- 分支 3：无空席或圣遗物遗失/无匹配 -> 正式转为 DISPLACED ----
        squeezed_out = not open_classes
        if relic_stolen:
            d_reason = str(eff_entry.get("stolen_displaced_reason") or eff_entry.get("displaced_reason") or f"{mid} 圣遗物已失，未能完成召唤。")
        elif squeezed_out:
            d_reason = str(eff_entry.get("squeezed_reason") or eff_entry.get("displaced_reason") or f"圣杯七席已满，{mid} 错失最后召唤机会。")
        else:
            d_reason = str(eff_entry.get("relic_miss_reason") or eff_entry.get("displaced_reason") or f"{mid} 未能匹配到可用从者。")

        entry["status"] = "CANCELLED"
        entry["outcome"] = "DISPLACED"
        entry["cancel_reason"] = "relic_stolen" if relic_stolen else ("squeezed_out" if squeezed_out else "no_match")
        if not is_sv_summoner:
            masters_map[mid] = {
                "status": "DISPLACED",
                "has_servant": False,
                "servant_id": None,
                "class_name": None,
                "command_seals": 0,
                "revealed_to_player": False,
                "displaced_reason": d_reason,
            }
        player_sv_id_now = str(state.get("player_servant") or "").strip()
        for drop_sv in (eff_entry.get("extra_drop_servants") or []):
            drop_sid = str(drop_sv or "").strip()
            if not drop_sid or drop_sid == player_sv_id_now:
                continue
            if drop_sid in (state.get("alive_servants") or []):
                state["alive_servants"].remove(drop_sid)
            for q in queue:
                if q.get("canon_servant_id") == drop_sid and q.get("status") not in ("COMPLETED", "CANCELLED"):
                    q["status"] = "CANCELLED"
                    q["cancel_reason"] = "summoner_displaced"
        if eff_entry.get("displaced_hooks"):
            state.setdefault("plot_anchors_override", {})[mid] = {
                "tier": str(eff_entry.get("displaced_tier") or "major"),
                "hooks": [str(h) for h in eff_entry["displaced_hooks"] if str(h).strip()],
            }
        if eff_entry.get("displaced_weight") is not None and mid in (shadow.get("actors") or {}):
            shadow["actors"][mid]["activity_weight"] = float(eff_entry["displaced_weight"])
        for fl in eff_entry.get("displaced_flags") or []:
            flags.add(str(fl))
        if relic_stolen:
            for fl in eff_entry.get("stolen_flags") or []:
                flags.add(str(fl))
        shadow_dirty = True
        if mod is not None and hasattr(mod, "on_turn_event"):
            ev_ctx = TurnEventContext(
                scenario_id=scenario_id,
                session_id=session_id,
                state=state,
                scenario_meta=load_scenario_meta(scenario_id) or {},
                worldline_mode=normalize_worldline_mode(state.get("worldline_mode")),
            )
            mod.on_turn_event(
                "pending_summon_displaced",
                {"char_id": mid, "relic_stolen": relic_stolen, "squeezed_out": squeezed_out},
                ev_ctx,
            )
            for fl in ev_ctx.set_flags:
                flags.add(str(fl))
            for fl in ev_ctx.clear_flags:
                flags.discard(str(fl))
        results.append({"master_id": mid, "outcome": "DISPLACED", "reason": entry["cancel_reason"]})

    if shadow_dirty:
        shadow["world_flags"] = sorted(flags)
        save_world_shadow(shadow, session_id)
    war_roster["pending_summons"] = queue
    recompute_pending_summon_queue(state=state, session_id=session_id)
    return results


def register_masterless_servant(
    state: dict[str, Any],
    servant_id: str,
    *,
    class_name: str = "",
    former_master_id: str | None = None,
    location_id: str = "",
    reason: str = "",
    contractable: bool = True,
) -> None:
    """将断契/丧主的存活从者登记到 slot_locks.masterless_servants，供局内紧急重签契约查询与校验。"""
    sid = str(servant_id or "").strip()
    if not sid:
        return
    locks = state.setdefault("slot_locks", {})
    ml_map = locks.setdefault("masterless_servants", {})
    ml_map[sid] = {
        "servant_id": sid,
        "class_name": normalize_class_name(class_name),
        "former_master_id": former_master_id,
        "location_id": location_id,
        "reason": reason or "原御主断契或阵亡，处于魔力流失的单独行动窗口期",
        "contractable": bool(contractable),
    }


# ==================== 从者模式：御主召唤相性表与三路径匹配引擎 ====================

def _split_alignment_axes(raw: str | None) -> tuple[str, str]:
    text = str(raw or "").strip()
    if not text:
        return "", ""
    parts = [p.strip() for p in re.split(r"[·•/\s]+", text) if p.strip()]
    if len(parts) >= 2:
        return parts[0], parts[1]
    return parts[0], ""


def _tokenize_servant_traits(traits: list[str] | None) -> tuple[set[str], set[str]]:
    """返回 (归一化完整词条集合, 拆分后的子词集合)。"""
    exact: set[str] = set()
    sub: set[str] = set()
    for raw in traits or []:
        s = str(raw or "").strip()
        if not s:
            continue
        low = s.lower()
        exact.add(low)
        for tok in re.split(r"[,，、/·•\s|]+", low):
            tok_c = tok.strip()
            if len(tok_c) >= 2:
                sub.add(tok_c)
    return exact, sub


def invoke_get_master_summon_profiles(
    scenario_id: str,
    *,
    worldline_mode: str = "LOOSE",
    time_anchor_id: str = "",
    glo_day: int = 1,
    session_chars: set[str] | None = None,
) -> list[dict[str, Any]]:
    """
    获取指定剧本在给定时间锚点下的合法御主召唤相性表。
    优先调用 rules.py.get_master_summon_profiles(ctx)，未定义时从 scenario_meta.json 自动推导兜底。
    """
    sid = str(scenario_id or "fsn_fuyuki").strip()
    norm_mode = normalize_worldline_mode(worldline_mode)
    mod = load_scenario_rules(sid)
    if mod is not None and hasattr(mod, "get_master_summon_profiles"):
        profiles = mod.get_master_summon_profiles({
            "scenario_id": sid,
            "worldline_mode": norm_mode,
            "time_anchor_id": str(time_anchor_id or "").strip(),
            "glo_day": int(glo_day),
        })
        if isinstance(profiles, list):
            cleaned = [dict(p) for p in profiles if isinstance(p, dict) and p.get("master_id")]
            if session_chars is not None:
                filtered = [p for p in cleaned if str(p["master_id"]) in session_chars]
                if filtered:
                    return filtered
            return cleaned

    meta = load_scenario_meta(sid) or {}
    out: list[dict[str, Any]] = []
    seen: set[str] = set()
    for entry in ((meta.get("default_cast") or {}).get("servants") or []):
        if not isinstance(entry, dict):
            continue
        mid = str(entry.get("master_id") or "").strip()
        if not mid or mid in seen:
            continue
        if session_chars is not None and mid not in session_chars:
            continue
        seen.add(mid)
        prof_path = SCENARIOS_DIR / sid / "characters" / mid / "profile.json"
        disp = mid
        align = ""
        if prof_path.is_file():
            try:
                mp = json.loads(prof_path.read_text(encoding="utf-8"))
                disp = str(mp.get("true_name") or mid)
                align = str(mp.get("alignment") or "")
            except Exception:
                pass
        c_cls = normalize_class_name(entry.get("slot") or "")
        out.append({
            "master_id": mid,
            "display_name": disp,
            "canon_class": c_cls,
            "canon_servant_id": str(entry.get("char_id") or "").strip() or None,
            "has_relic": False,
            "relic_name": "",
            "summon_location": str(meta.get("default_location") or ""),
            "alignment": align,
            "affinity_tags": [t for t in (align,) if t],
            "no_relic_weight": 1.0,
            "eligible_note": "自动推导的剧本参战御主。",
        })
    return out


def _score_master_for_servant(
    profile: dict[str, Any],
    *,
    class_name: str = "",
    alignment: str = "",
    attribute: str = "",
    traits: list[str] | None = None,
) -> dict[str, Any]:
    exact_traits, sub_traits = _tokenize_servant_traits(traits)
    aff_tags = [str(t).strip() for t in (profile.get("affinity_tags") or []) if str(t).strip()]
    relic_name = str(profile.get("relic_name") or "").strip()
    note_text = str(profile.get("eligible_note") or "").strip().lower()

    score = 0.0
    matched_tags: list[str] = []
    seen_hits: set[str] = set()
    tag_hits = 0

    for tag in aff_tags:
        t_low = tag.lower()
        t_parts = [p.strip() for p in re.split(r"[,，、/·•\s|]+", t_low) if len(p.strip()) >= 2]
        if t_low in exact_traits:
            score += 4.0
            tag_hits += 1
            if tag not in seen_hits:
                seen_hits.add(tag)
                matched_tags.append(tag)
            continue
        hit_sub = False
        for et in exact_traits:
            if len(et) >= 2 and (et in t_low or t_low in et):
                hit_sub = True
                break
        if not hit_sub:
            for st in sub_traits:
                if st in t_low or any(st == tp for tp in t_parts):
                    hit_sub = True
                    break
        if hit_sub:
            score += 2.4
            tag_hits += 1
            if tag not in seen_hits:
                seen_hits.add(tag)
                matched_tags.append(tag)

    # 圣遗物名与说明的补充子串命中（不重复叠加已命中的词条）
    if relic_name:
        r_low = relic_name.lower()
        for tok in exact_traits | sub_traits:
            if len(tok) >= 2 and tok in r_low and relic_name not in seen_hits:
                score += 2.4
                tag_hits += 1
                seen_hits.add(relic_name)
                matched_tags.append(relic_name)
                break
    elif note_text:
        for tok in exact_traits:
            if len(tok) >= 2 and tok in note_text and tok not in seen_hits:
                score += 1.2
                tag_hits += 1
                seen_hits.add(tok)
                matched_tags.append(tok)
                break

    # 阵营共鸣（含第二倾向 extra_alignment）
    sv_law, sv_moral = _split_alignment_axes(alignment)
    best_align_bonus = 0.0
    for cand_align in (profile.get("alignment"), profile.get("extra_alignment")):
        m_law, m_moral = _split_alignment_axes(cand_align)
        if not (sv_law or sv_moral) or not (m_law or m_moral):
            continue
        if sv_law and sv_moral and sv_law == m_law and sv_moral == m_moral:
            best_align_bonus = max(best_align_bonus, 2.0)
        elif (sv_law and sv_law == m_law) or (sv_moral and sv_moral == m_moral):
            best_align_bonus = max(best_align_bonus, 0.8)
    score += best_align_bonus

    # 职阶一致加成
    cls_norm = normalize_class_name(class_name)
    m_cls = normalize_class_name(profile.get("canon_class"))
    if cls_norm and m_cls and cls_norm == m_cls:
        score += 1.2

    # 隐藏属性轻微补正（仅用于打破平局）
    if attribute and str(attribute).strip() == "兽" and "魔性" in aff_tags:
        score += 0.5

    return {
        "score": round(score, 2),
        "tag_hits": tag_hits,
        "matched_tags": matched_tags,
        "align_bonus": best_align_bonus,
        "class_match": bool(cls_norm and m_cls and cls_norm == m_cls),
    }


def _compute_no_relic_weight(
    profile: dict[str, Any],
    *,
    class_name: str = "",
    alignment: str = "",
    traits: list[str] | None = None,
) -> float:
    base_w = float(profile.get("no_relic_weight", 1.0) or 1.0)
    cls_norm = normalize_class_name(class_name)
    boost_tags = [str(t).strip().lower() for t in (profile.get("no_relic_boost_tags") or []) if str(t).strip()]
    if boost_tags:
        exact_t, sub_t = _tokenize_servant_traits(traits)
        sv_law, sv_moral = _split_alignment_axes(alignment)
        blob = exact_t | sub_t | {cls_norm.lower(), sv_law.lower(), sv_moral.lower()}
        if any(bt in blob or any(bt in b for b in blob if len(b) >= 2) for bt in boost_tags):
            base_w = max(base_w, float(profile.get("no_relic_boost_weight", 1.15) or 1.15))

    m_cls = normalize_class_name(profile.get("canon_class"))
    if cls_norm and m_cls and cls_norm == m_cls:
        base_w *= 1.45
    sv_law, sv_moral = _split_alignment_axes(alignment)
    m_law, m_moral = _split_alignment_axes(profile.get("alignment"))
    if (sv_law and sv_law == m_law) or (sv_moral and sv_moral == m_moral):
        base_w *= 1.25
    return max(0.05, round(base_w, 3))


def _load_scenario_servant_meta_for_match(scenario_id: str, servant_id: str) -> dict[str, Any]:
    sid = str(scenario_id or "").strip()
    sv_id = str(servant_id or "").strip()
    if not sv_id:
        return {}
    pf = SCENARIOS_DIR / sid / "characters" / sv_id / "profile.json"
    if not pf.is_file():
        pf = GLOBAL_CHARS_DIR / sv_id / "profile.json"
    if not pf.is_file():
        return {}
    try:
        return json.loads(pf.read_text(encoding="utf-8"))
    except Exception:
        return {}


def preview_servant_master_matches(
    scenario_id: str,
    *,
    summon_route: str = "no_relic_random",
    class_name: str = "",
    alignment: str = "",
    attribute: str = "",
    traits: list[str] | None = None,
    player_servant_id: str = "",
    worldline_mode: str = "LOOSE",
    time_anchor_id: str = "",
    glo_day: int = 1,
    session_chars: set[str] | None = None,
) -> dict[str, Any]:
    """
    只读预览从者模式下不同受召途径的御主候补池（保留随机感，不落盘）。
    """
    route = str(summon_route or "no_relic_random").strip().lower()
    sv_id = str(player_servant_id or "").strip()
    eff_class = class_name
    eff_align = alignment
    eff_attr = attribute
    eff_traits = list(traits or [])

    if sv_id:
        prof = _load_scenario_servant_meta_for_match(scenario_id, sv_id)
        if prof:
            eff_class = eff_class or str(prof.get("class_name") or "")
            eff_align = eff_align or str(prof.get("alignment") or "")
            eff_attr = eff_attr or str(prof.get("attribute") or "")
            if not eff_traits:
                eff_traits = [str(t).strip() for t in (prof.get("traits") or []) if str(t).strip()]

    all_masters = invoke_get_master_summon_profiles(
        scenario_id,
        worldline_mode=worldline_mode,
        time_anchor_id=time_anchor_id,
        glo_day=glo_day,
        session_chars=session_chars,
    )

    if route == "masterless":
        return {
            "ok": True,
            "summon_route": "masterless",
            "candidate_pool": [],
            "summary": "无主独立现界，开局不绑定契约御主，也不替换任何正规参战从者。",
        }

    if route == "canon_master":
        matched = None
        if sv_id:
            if scenario_id == "fsn_fuyuki" and sv_id == "medea" and (
                time_anchor_id in ("canon_rainy_caster", "semi_s3_caster_betrayal") or int(glo_day) == -9
            ):
                matched = None
            else:
                matched = next((m for m in all_masters if str(m.get("canon_servant_id") or "") == sv_id), None)
        if matched is None:
            return {
                "ok": True,
                "summon_route": "canon_master",
                "is_masterless": True,
                "candidate_pool": [],
                "summary": "该从者在当前时间节点为无主/独立现界，不绑定御主，也不替换正规七席。",
            }
        return {
            "ok": True,
            "summon_route": "canon_master",
            "is_masterless": False,
            "candidate_pool": [
                {
                    "master_id": matched["master_id"],
                    "display_name": matched["display_name"],
                    "canon_class": matched["canon_class"],
                    "canon_servant_id": matched.get("canon_servant_id"),
                    "has_relic": bool(matched.get("has_relic")),
                    "relic_name": str(matched.get("relic_name") or ""),
                    "summon_location": str(matched.get("summon_location") or ""),
                    "score": 10.0,
                    "matched_tags": [],
                }
            ],
            "summary": f"遵循原配契约，将以「{matched['display_name']}」为御主现界（零替换）。",
        }

    if route == "no_relic_random":
        pool_src = [m for m in all_masters if not m.get("has_relic")]
        used_fallback = False
        if not pool_src:
            pool_src = list(all_masters)
            used_fallback = True
        cands = []
        for m in pool_src:
            w = _compute_no_relic_weight(m, class_name=eff_class, alignment=eff_align, traits=eff_traits)
            cands.append({
                "master_id": m["master_id"],
                "display_name": m["display_name"],
                "canon_class": m["canon_class"],
                "canon_servant_id": m.get("canon_servant_id"),
                "has_relic": bool(m.get("has_relic")),
                "relic_name": str(m.get("relic_name") or ""),
                "summon_location": str(m.get("summon_location") or ""),
                "weight": w,
                "score": w,
                "matched_tags": [],
            })
        cands.sort(key=lambda x: x["weight"], reverse=True)
        note = (
            "此世界暂无无触媒御主，将从全部参战御主中随机响应并替换其原配从者。"
            if used_fallback
            else f"将从 {len(cands)} 位无实体圣遗物的御主中加权随机响应，并替换该御主的原配从者。"
        )
        return {
            "ok": True,
            "summon_route": "no_relic_random",
            "candidate_pool": cands,
            "summary": note,
        }

    # trait_affinity
    scored = []
    for m in all_masters:
        sc = _score_master_for_servant(
            m,
            class_name=eff_class,
            alignment=eff_align,
            attribute=eff_attr,
            traits=eff_traits,
        )
        scored.append({
            "master_id": m["master_id"],
            "display_name": m["display_name"],
            "canon_class": m["canon_class"],
            "canon_servant_id": m.get("canon_servant_id"),
            "has_relic": bool(m.get("has_relic")),
            "relic_name": str(m.get("relic_name") or ""),
            "summon_location": str(m.get("summon_location") or ""),
            "score": sc["score"],
            "tag_hits": sc["tag_hits"],
            "matched_tags": sc["matched_tags"],
            "class_match": sc["class_match"],
        })
    scored.sort(key=lambda x: (x["tag_hits"] > 0, x["score"], x["tag_hits"]), reverse=True)
    has_tag_hit = any(x["tag_hits"] > 0 for x in scored)
    if has_tag_hit:
        max_sc = max(x["score"] for x in scored if x["tag_hits"] > 0)
        resonance = [x for x in scored if x["tag_hits"] > 0 and x["score"] >= max_sc * 0.55]
        summary = f"已与 {len(resonance)} 位御主产生词条共鸣，开局将从中加权随机响应并替换其原配从者。"
    else:
        resonance = scored[:3]
        summary = "尚未命中专属圣遗物/词条，将按阵营与灵基相性从高契合候选中随机响应并替换原从者。"
    return {
        "ok": True,
        "summon_route": "trait_affinity",
        "has_tag_hit": has_tag_hit,
        "resonance_ids": [x["master_id"] for x in resonance],
        "candidate_pool": scored,
        "summary": summary,
    }


def resolve_servant_mode_master(
    scenario_id: str,
    *,
    player_servant_id: str,
    summon_route: str = "no_relic_random",
    class_name: str = "",
    alignment: str = "",
    attribute: str = "",
    traits: list[str] | None = None,
    worldline_mode: str = "LOOSE",
    time_anchor_id: str = "",
    glo_day: int = 1,
    session_chars: set[str] | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """
    创世锁单时最终拍板从者模式的契约御主与被替换原从者。
    """
    route = str(summon_route or "no_relic_random").strip().lower()
    if route not in ("canon_master", "no_relic_random", "trait_affinity", "masterless"):
        route = "no_relic_random"
    rng = random.Random(seed) if seed is not None else random.SystemRandom()

    prev = preview_servant_master_matches(
        scenario_id,
        summon_route=route,
        class_name=class_name,
        alignment=alignment,
        attribute=attribute,
        traits=traits,
        player_servant_id=player_servant_id,
        worldline_mode=worldline_mode,
        time_anchor_id=time_anchor_id,
        glo_day=glo_day,
        session_chars=session_chars,
    )
    pool = list(prev.get("candidate_pool") or [])
    if route in ("masterless",) or (route == "canon_master" and not pool):
        return {
            "summon_route": route,
            "matched_master_id": None,
            "matched_master_name": "",
            "is_masterless": True,
            "replaced_servant_id": None,
            "summon_location": "",
            "player_class": normalize_class_name(class_name),
            "matched_tags": [],
            "match_score": 0.0,
            "match_reason": str(prev.get("summary") or "无主独立现界。"),
            "candidate_pool": [],
        }

    chosen: dict[str, Any]
    if route == "canon_master":
        chosen = pool[0]
        reason = f"遵循原配契约，由 {chosen['display_name']} 作为御主现界。"
        replaced_sv = None
    elif route == "no_relic_random":
        weights = [max(0.05, float(c.get("weight", 1.0) or 1.0)) for c in pool]
        chosen = rng.choices(pool, weights=weights, k=1)[0]
        replaced_raw = str(chosen.get("canon_servant_id") or "").strip()
        replaced_sv = replaced_raw if (replaced_raw and replaced_raw != player_servant_id) else None
        reason = (
            f"无触媒相性响应：{chosen['display_name']}（原定 {chosen['canon_class']} 席）在未持固定圣遗物下唤出了你"
            + ("，并替代了原本的召唤结果。" if replaced_sv else "。")
        )
    else:
        res_ids = set(prev.get("resonance_ids") or [])
        target_pool = [c for c in pool if c["master_id"] in res_ids] if res_ids else pool[:3]
        if prev.get("has_tag_hit"):
            weights = [max(0.1, float(c.get("score", 1.0)) ** 1.5) for c in target_pool]
            chosen = rng.choices(target_pool, weights=weights, k=1)[0]
            tags_str = "、".join(chosen.get("matched_tags") or [])
            reason = f"词条相性共鸣（命中：{tags_str}），{chosen['display_name']} 响应呼唤唤出了你。"
        else:
            weights = [max(0.5, float(c.get("score", 0.0)) + 1.0) for c in target_pool]
            chosen = rng.choices(target_pool, weights=weights, k=1)[0]
            reason = f"未命中专属词条，按阵营与灵基相性由 {chosen['display_name']} 随机响应唤出了你。"
        replaced_raw = str(chosen.get("canon_servant_id") or "").strip()
        replaced_sv = replaced_raw if (replaced_raw and replaced_raw != player_servant_id) else None

    return {
        "summon_route": route,
        "matched_master_id": chosen["master_id"],
        "matched_master_name": chosen["display_name"],
        "is_masterless": False,
        "replaced_servant_id": replaced_sv,
        "summon_location": str(chosen.get("summon_location") or ""),
        "player_class": normalize_class_name(class_name),
        "matched_tags": list(chosen.get("matched_tags") or []),
        "match_score": float(chosen.get("score", 0.0)),
        "match_reason": reason,
        "candidate_pool": [
            {
                "master_id": c["master_id"],
                "display_name": c["display_name"],
                "canon_class": c["canon_class"],
                "has_relic": bool(c.get("has_relic")),
                "relic_name": str(c.get("relic_name") or ""),
                "score": float(c.get("score", 0.0)),
                "matched_tags": list(c.get("matched_tags") or []),
            }
            for c in pool
        ],
    }


# ==================== 引擎主干调用的 4 个标准钩子入口 ====================

def invoke_get_summon_rules(
    scenario_id: str,
    *,
    worldline_mode: str = "LOOSE",
    time_anchor_id: str = "",
    glo_day: int = 1,
    glo_hour: int = 22,
    sandbox_switches: dict[str, Any] | None = None,
    state: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    钩子 1：查询指定世界观在给定模式与时间锚点下的召唤与槽位规则。
    未配置 rules.py 的世界自动按 scenario_meta.json 生成通用默认策略。
    """
    meta = load_scenario_meta(scenario_id) or {}
    norm_mode = normalize_worldline_mode(worldline_mode)
    sw = dict(sandbox_switches or (state or {}).get("sandbox_switches") or {})
    supports_servants = bool(meta.get("supports_servants", True))

    default_allow_extra = bool(
        sw.get("allow_extra_classes")
        if "allow_extra_classes" in sw
        else ((meta.get("summon_policy") or {}).get("allow_extra_classes_default", False))
    )
    default_allow_fgo = bool(
        sw.get("allow_fgo_pool")
        if "allow_fgo_pool" in sw
        else str(scenario_id).lower().startswith("fgo")
    )
    default_allow_dup = bool(sw.get("allow_duplicate_class", False))

    base_rules: dict[str, Any] = {
        "scenario_id": scenario_id,
        "supports_servants": supports_servants,
        "has_custom_rules_plugin": has_scenario_rules(scenario_id),
        "worldline_mode": norm_mode,
        "time_anchor_id": str(time_anchor_id or "").strip(),
        "allow_genesis_summon": supports_servants and (norm_mode != "STRICT"),
        "locked_classes": [],
        "open_classes": list(CANONICAL_SEVEN_CLASSES) if supports_servants else [],
        "pre_summoned_slots": [],
        "allow_extra_classes": default_allow_extra if norm_mode == "SANDBOX" else False,
        "allow_fgo_pool": default_allow_fgo if norm_mode == "SANDBOX" else str(scenario_id).lower().startswith("fgo"),
        "allow_duplicate_class": default_allow_dup if norm_mode == "SANDBOX" else False,
        "special_contract_targets": [],
        "displaced_policy": "none",
        "entry_points": [],
        "notes": [str((meta.get("summon_policy") or {}).get("eastern_exclusion_note") or "").strip()] if (not supports_servants and (meta.get("summon_policy") or {}).get("eastern_exclusion_note")) else [],
    }

    mod = load_scenario_rules(scenario_id)
    if mod is not None and hasattr(mod, "get_summon_rules"):
        ctx = {
            "scenario_id": scenario_id,
            "scenario_meta": meta,
            "worldline_mode": norm_mode,
            "time_anchor_id": str(time_anchor_id or "").strip(),
            "glo_day": int(glo_day),
            "glo_hour": int(glo_hour),
            "sandbox_switches": sw,
            "state": state or {},
            "base_rules": dict(base_rules),
        }
        custom = mod.get_summon_rules(ctx)
        if isinstance(custom, dict):
            base_rules.update(custom)

    if not supports_servants:
        base_rules["supports_servants"] = False
        base_rules["allow_genesis_summon"] = False
        base_rules["locked_classes"] = []
        base_rules["open_classes"] = []
        base_rules["allow_extra_classes"] = False
        base_rules["allow_duplicate_class"] = False

    base_rules["locked_classes"] = [normalize_class_name(c) for c in (base_rules.get("locked_classes") or []) if c]
    base_rules["open_classes"] = [normalize_class_name(c) for c in (base_rules.get("open_classes") or []) if c]
    return base_rules


def invoke_filter_candidates(
    candidates: list[dict[str, Any]],
    *,
    scenario_id: str,
    class_name: str | None = None,
    catalyst: str = "",
    allow_fgo: bool = False,
    allow_extra_classes: bool = False,
    extra_context: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """
    钩子 2：在 summon_engine.summon_servant 候选池抽取前，允许当前世界的 rules.py 施加世界专属过滤或触媒法则
    （例如冬木第五次圣杯战争正规召唤 Assassin 席位仅响应哈桑·萨巴赫系）。
    """
    if not candidates:
        return candidates
    mod = load_scenario_rules(scenario_id)
    if mod is None or not hasattr(mod, "filter_candidates"):
        return candidates
    ctx = {
        "scenario_id": scenario_id,
        "class_name": normalize_class_name(class_name) if class_name else "",
        "catalyst": catalyst,
        "allow_fgo": bool(allow_fgo),
        "allow_extra_classes": bool(allow_extra_classes),
        **(extra_context or {}),
    }
    filtered = mod.filter_candidates(list(candidates), ctx)
    if isinstance(filtered, list):
        return filtered
    return candidates


def invoke_settle_genesis_roster(
    *,
    scenario_id: str,
    session_id: str,
    state: dict[str, Any],
    payload: dict[str, Any],
    manifest: dict[str, Any],
) -> dict[str, Any]:
    """
    钩子 3：在 finalize_genesis 完成基础角色物化后、初始化 world_shadow 与 memory_db 之前调用。
    - 先为所有剧本构建标准化的 war_roster 与 slot_locks 初始真值；
    - 若当前剧本存在 rules.py.settle_genesis_roster(ctx)，执行该世界专属的名额抢占、原作御主三态结算与蝴蝶效应修正。
    """
    meta = load_scenario_meta(scenario_id) or {}
    norm_mode = normalize_worldline_mode(payload.get("worldline_mode") or state.get("worldline_mode"))
    start_mode = str(payload.get("start_mode") or state.get("start_mode") or "master").strip().lower()
    time_anchor_id = str(payload.get("time_anchor_id") or (state.get("opening_context") or {}).get("time_anchor_id") or "").strip()
    glo_day = int(state.get("glo_day", 1))
    glo_hour = int(state.get("glo_hour", 22))
    player_master_id = state.get("master_id")

    raw_sw = payload.get("sandbox_switches") or {}
    sandbox_switches = {
        "allow_extra_classes": bool(payload.get("allow_extra_classes", raw_sw.get("allow_extra_classes", False))),
        "allow_fgo_pool": bool(payload.get("allow_fgo", payload.get("allow_fgo_pool", raw_sw.get("allow_fgo_pool", False)))),
        "allow_duplicate_class": bool(payload.get("allow_duplicate_class", raw_sw.get("allow_duplicate_class", False))),
    }
    state["sandbox_switches"] = sandbox_switches

    replaced_slots = dict(payload.get("replaced_slots") or {})
    extra_summons = [str(x).strip() for x in (payload.get("extra_summons") or []) if str(x).strip()]

    # 识别玩家侧从者（从者模式仅取玩家本人从者；御主模式取顶替召唤 + 额外召唤 + 自建从者）
    is_servant_start = start_mode in ("servant", "inherit_servant")
    opening_ctx = dict(state.get("opening_context") or {})
    servant_binding = dict(opening_ctx.get("servant_contract") or {}) if is_servant_start else {}
    resolved_player_sv = str(state.get("player_servant") or payload.get("player_servant_id") or "").strip() if is_servant_start else ""

    player_servants: list[str] = []
    if is_servant_start:
        if resolved_player_sv:
            player_servants.append(resolved_player_sv)
        else:
            for cid, cmeta in (manifest.get("characters") or {}).items():
                if (cmeta or {}).get("source") == "custom" and (cmeta or {}).get("class_name"):
                    resolved_player_sv = cid
                    player_servants.append(cid)
                    break
    else:
        for scid in [*replaced_slots.values(), *extra_summons]:
            s = str(scid or "").strip()
            if s and s not in player_servants:
                player_servants.append(s)
        for cid, cmeta in (manifest.get("characters") or {}).items():
            if (cmeta or {}).get("source") == "custom" and (cmeta or {}).get("class_name"):
                if cid not in player_servants:
                    player_servants.append(cid)

    # 构建通用初始 war_roster 与 slot_locks
    rules_policy = invoke_get_summon_rules(
        scenario_id,
        worldline_mode=norm_mode,
        time_anchor_id=time_anchor_id,
        glo_day=glo_day,
        glo_hour=glo_hour,
        sandbox_switches=sandbox_switches,
        state=state,
    )

    slots_table: dict[str, dict[str, Any]] = {}
    masters_table: dict[str, dict[str, Any]] = {}

    for entry in ((meta.get("default_cast") or {}).get("servants") or []):
        if not isinstance(entry, dict):
            continue
        cid = str(entry.get("char_id") or "").strip()
        slot_raw = str(entry.get("slot") or "").strip().lower()
        mid = entry.get("master_id")
        if not cid or cid not in (state.get("alive_servants") or []):
            continue
        cls_norm = normalize_class_name(slot_raw if slot_raw in _CLASS_LOOKUP else (
            (manifest.get("characters", {}).get(cid) or {}).get("class_name") or slot_raw
        ))
        # 跳过同槽备用条目（如 fsn 默认同时列了小次郎与咒腕时，优先记录首条，后续交由 rules.py 精细裁定）
        if slot_raw not in slots_table:
            slots_table[slot_raw] = {
                "class_name": cls_norm,
                "servant_id": cid,
                "master_id": mid,
                "origin": "canon_default",
                "revealed_to_player": False,
            }
        if mid and mid not in masters_table:
            masters_table[str(mid)] = {
                "status": "INTACT",
                "has_servant": True,
                "servant_id": cid,
                "class_name": cls_norm,
                "command_seals": 3,
                "revealed_to_player": False,
            }

    # 登记玩家主从进入 war_roster
    player_servant_classes: list[str] = []
    bound_mid = str(servant_binding.get("matched_master_id") or "").strip() if is_servant_start else ""
    for ps_id in player_servants:
        cmeta = (manifest.get("characters") or {}).get(ps_id) or {}
        p_cls = normalize_class_name(cmeta.get("class_name"))
        if p_cls:
            player_servant_classes.append(p_cls)
            slots_table[p_cls.lower()] = {
                "class_name": p_cls,
                "servant_id": ps_id,
                "master_id": bound_mid or player_master_id if not is_servant_start else (bound_mid or None),
                "origin": "player_servant" if is_servant_start else "player",
                "revealed_to_player": True,
            }
            state.setdefault("slot_bindings", {})[p_cls.lower()] = ps_id

    if is_servant_start:
        if bound_mid:
            masters_table[bound_mid] = {
                "status": "PLAYER_CONTRACTED_MASTER",
                "has_servant": True,
                "servant_id": resolved_player_sv,
                "class_name": player_servant_classes[0] if player_servant_classes else None,
                "command_seals": int(state.get("command_seals", 3)),
                "revealed_to_player": True,
                "summon_route": str(servant_binding.get("summon_route") or ""),
                "replaced_servant_id": servant_binding.get("replaced_servant_id"),
                "matched_tags": list(servant_binding.get("matched_tags") or []),
                "note": str(servant_binding.get("match_reason") or ""),
            }
    elif player_master_id:
        masters_table[str(player_master_id)] = {
            "status": "PLAYER",
            "has_servant": bool(player_servants),
            "servant_id": player_servants[0] if player_servants else None,
            "class_name": player_servant_classes[0] if player_servant_classes else None,
            "command_seals": int(state.get("command_seals", 3)) if player_servants or norm_mode != "STRICT" else int(state.get("command_seals", 0)),
            "revealed_to_player": True,
        }

    occupied_std = {
        normalize_class_name(info.get("class_name"))
        for k, info in slots_table.items()
        if normalize_class_name(info.get("class_name")) in CANONICAL_SEVEN_CLASSES
    }
    open_std = (
        [c for c in CANONICAL_SEVEN_CLASSES if c not in occupied_std]
        if bool(meta.get("supports_servants", True))
        else []
    )

    war_roster: dict[str, Any] = {
        "scenario_id": scenario_id,
        "worldline_mode": norm_mode,
        "time_anchor_id": time_anchor_id or "auto",
        "locked_at_genesis": True,
        "slots": slots_table,
        "masters": masters_table,
    }
    slot_locks: dict[str, Any] = {
        "supports_servants": bool(meta.get("supports_servants", True)),
        "locked_classes": sorted(occupied_std),
        "open_classes": open_std,
        "allow_extra_classes": bool(rules_policy.get("allow_extra_classes", False)),
        "allow_fgo_pool": bool(rules_policy.get("allow_fgo_pool", False)),
        "allow_duplicate_class": bool(rules_policy.get("allow_duplicate_class", False)),
        "masterless_servants": {},
        "special_contract_targets": list(rules_policy.get("special_contract_targets") or []),
    }

    state["war_roster"] = war_roster
    state["slot_locks"] = slot_locks

    init_weights: dict[str, float] = {
        str(k): float(v)
        for k, v in (payload.get("activity_weights") or {}).items()
        if v is not None
    }

    ctx = GenesisSettlementContext(
        scenario_id=scenario_id,
        session_id=session_id,
        state=state,
        payload=payload,
        manifest=manifest,
        scenario_meta=meta,
        worldline_mode=norm_mode,
        start_mode=start_mode,
        time_anchor_id=time_anchor_id,
        glo_day=glo_day,
        glo_hour=glo_hour,
        player_master_id=str(player_master_id) if player_master_id else None,
        player_servants=player_servants,
        replaced_slots=replaced_slots,
        extra_summons=extra_summons,
        sandbox_switches=sandbox_switches,
        war_roster=war_roster,
        slot_locks=slot_locks,
        summon_catalyst=str(payload.get("summon_catalyst") or payload.get("catalyst") or "").strip(),
        summon_mode=str(payload.get("summon_mode") or "").strip(),
        player_servant_id=resolved_player_sv or None,
        player_servant_binding=servant_binding or None,
        activity_weights=init_weights,
    )

    mod = load_scenario_rules(scenario_id)
    if mod is not None and hasattr(mod, "settle_genesis_roster"):
        mod.settle_genesis_roster(ctx)

    state["war_roster"] = ctx.war_roster
    state["slot_locks"] = ctx.slot_locks
    if ctx.notes:
        state.setdefault("opening_context", {})["roster_settlement_notes"] = list(ctx.notes)

    return {
        "activity_weights": ctx.activity_weights,
        "actor_goals": ctx.actor_goals,
        "set_flags": ctx.set_flags,
        "clear_flags": ctx.clear_flags,
        "divergence_delta": ctx.divergence_delta,
        "notes": ctx.notes,
    }


def invoke_on_turn_event(
    event_type: str,
    event_data: dict[str, Any],
    *,
    state: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    钩子 4：正式跑团（phase == ACTIVE）期间发生关键状态变更（角色死亡、旗标切换、中途召唤/重签契约）时触发。
    - 通用层自动维护「御主阵亡 -> 其存活从者进入无主可重签态」与「从者阵亡 -> 其御主转入丧从态」；
    - 分世界 rules.py 可在此解锁隐藏席位（例如伪 Assassin 小次郎退场 -> 解锁真 Assassin 席位）。
    """
    scenario_id = str(state.get("worldline") or "fsn_fuyuki").strip()
    meta = load_scenario_meta(scenario_id) or {}
    norm_mode = normalize_worldline_mode(state.get("worldline_mode"))
    ctx = TurnEventContext(
        scenario_id=scenario_id,
        session_id=session_id,
        state=state,
        scenario_meta=meta,
        worldline_mode=norm_mode,
    )

    war_roster = state.setdefault("war_roster", {})
    slot_locks = state.setdefault("slot_locks", {})
    masters_map = war_roster.setdefault("masters", {})
    slots_map = war_roster.setdefault("slots", {})

    if event_type in ("entity_death", "entity_withdraw"):
        target_id = str(event_data.get("char_id") or "").strip()
        is_death = event_type == "entity_death"
        reason = str(event_data.get("reason") or ("dead" if is_death else "departed")).strip().lower()
        if target_id:
            pending_q: list[dict[str, Any]] = war_roster.get("pending_summons") or []
            pending_entry = next(
                (e for e in pending_q if str(e.get("master_id") or "") == target_id and e.get("status") not in ("COMPLETED", "CANCELLED")),
                None,
            )

            # A) 尚在战前延迟召唤队列中的御主
            if pending_entry is not None:
                if (not is_death) and reason == "relic_stolen":
                    pending_entry["relic_stolen"] = True
                    ctx.add_flag(f"{target_id}_relic_stolen")
                    re_info = recompute_pending_summon_queue(state=state, session_id=session_id)
                    if "ryuunosuke" in re_info.get("promoted", []):
                        ctx.remove_flag("bluebeard_absent")
                        ctx.add_note("前期圣遗物被夺释放了预估名额，雨生龙之介重新获得召唤机会。")
                    ctx.add_note(f"{target_id} 的原定圣遗物已在局内被夺走，将在其召唤日按失圣遗物分支结算。")
                else:
                    pending_entry["status"] = "CANCELLED"
                    pending_entry["cancel_reason"] = reason
                    pending_entry["cancel_day"] = int(state.get("glo_day", 0))
                    m_entry = masters_map.setdefault(target_id, {})
                    if isinstance(m_entry, dict):
                        m_entry["status"] = "DEAD" if is_death else "DEPARTED"
                        m_entry["has_servant"] = False
                        m_entry["servant_id"] = None
                        m_entry["class_name"] = None
                        m_entry["command_seals"] = 0
                        m_entry["pending_status"] = "CANCELLED"
                    re_info = recompute_pending_summon_queue(state=state, session_id=session_id)
                    if re_info.get("promoted"):
                        for p_mid in re_info["promoted"]:
                            if p_mid == "ryuunosuke":
                                ctx.remove_flag("bluebeard_absent")
                        ctx.add_note(
                            f"{target_id} 在完成召唤前退场（{reason}），空出名额已动态递补：{', '.join(re_info['promoted'])}。"
                        )

            # B) 已完成召唤的御主死亡或弃权/离场 -> 其存活从者进入无主可重签态（不重开职阶空席）
            elif reason != "relic_stolen":
                m_entry = masters_map.get(target_id)
                if isinstance(m_entry, dict):
                    m_entry["status"] = "DEAD" if is_death else "DEPARTED"
                    sv_id = str(m_entry.get("servant_id") or "").strip()
                    if sv_id and sv_id in (state.get("alive_servants") or []):
                        register_masterless_servant(
                            state,
                            sv_id,
                            class_name=str(m_entry.get("class_name") or ""),
                            former_master_id=target_id,
                            location_id=str(state.get("glo_location") or ""),
                            reason=f"原御主 {target_id} 已{'阵亡' if is_death else '离场/弃权'}，从者暂凭残存魔力或单独行动滞留现世，可尝试重签契约。",
                        )
                        ctx.add_flag(f"{sv_id}_masterless")

            # C) 若退场/阵亡的是从者 -> 清理无主表，并将关联御主标记为 LOST_SERVANT
            if is_death:
                ml_map = slot_locks.get("masterless_servants")
                if isinstance(ml_map, dict):
                    ml_map.pop(target_id, None)
                for mid, m_info in masters_map.items():
                    if isinstance(m_info, dict) and m_info.get("servant_id") == target_id:
                        if m_info.get("status") not in ("DEAD", "DEPARTED"):
                            m_info["status"] = "LOST_SERVANT"
                            m_info["has_servant"] = False
                            m_info["servant_id"] = None
                for sk, s_info in slots_map.items():
                    if isinstance(s_info, dict) and s_info.get("servant_id") == target_id:
                        s_info["deceased"] = True

    elif event_type == "midgame_summon":
        re_info = recompute_pending_summon_queue(state=state, session_id=session_id)
        if re_info.get("demoted"):
            ctx.add_note(f"局内新召唤占用空席，待召唤队列顺延压入候补：{', '.join(re_info['demoted'])}。")

    mod = load_scenario_rules(scenario_id)
    if mod is not None and hasattr(mod, "on_turn_event"):
        mod.on_turn_event(event_type, dict(event_data), ctx)

    # 若产生了世界旗标或偏离度增量，同步落入 world_shadow
    if ctx.set_flags or ctx.clear_flags or ctx.divergence_delta:
        shadow = load_world_shadow(session_id)
        if isinstance(shadow, dict):
            flags = set(shadow.get("world_flags") or [])
            for fl in ctx.set_flags:
                flags.add(fl)
            for fl in ctx.clear_flags:
                flags.discard(fl)
            shadow["world_flags"] = sorted(flags)
            if ctx.divergence_delta:
                from world_sim import _bump_divergence
                _bump_divergence(shadow, state, ctx.divergence_delta)
            save_world_shadow(shadow, session_id)

    return {
        "set_flags": ctx.set_flags,
        "clear_flags": ctx.clear_flags,
        "divergence_delta": ctx.divergence_delta,
        "notes": ctx.notes,
    }


# ==================== 局内（ACTIVE 阶段）动态召唤与断契重签执行器 ====================

def execute_midgame_summon_or_contract(
    payload: dict[str, Any],
    *,
    state: dict[str, Any],
    session_id: str = DEFAULT_SESSION_ID,
) -> dict[str, Any]:
    """
    正式跑团期间（phase == ACTIVE）供导演 AI 调用的权威契约/补招引擎：
    - action="query_status"：只读查询当前空缺职阶、无主可契约从者、玩家契约与供魔状态；
    - action="contract_existing"：与局内已现界的无主/叛逃从者（如雨夜濒死美狄亚、丧主从者）缔结正式或自供魔契约；
    - action="summon_new"：在局内存在合法空缺席位（如击杀伪 Assassin 解锁真 Assassin 席位，或开局无从者中途仪式召唤）时，
      抽取并物化新从者入场，同步更新 state / manifest / world_shadow / memory_db。
    """
    from summon_engine import summon_servant

    scenario_id = str(state.get("worldline") or "fsn_fuyuki").strip()
    action = str(payload.get("action") or "query_status").strip().lower()
    master_id = str(payload.get("master_id") or state.get("master_id") or "player_master").strip()
    slot_locks = state.setdefault("slot_locks", {})
    war_roster = state.setdefault("war_roster", {})
    sandbox_sw = state.get("sandbox_switches") or {}

    if action == "query_status":
        rules_now = invoke_get_summon_rules(
            scenario_id,
            worldline_mode=str(state.get("worldline_mode") or "LOOSE"),
            time_anchor_id=str((state.get("opening_context") or {}).get("time_anchor_id") or ""),
            glo_day=int(state.get("glo_day", 1)),
            glo_hour=int(state.get("glo_hour", 22)),
            sandbox_switches=sandbox_sw,
            state=state,
        )
        return {
            "ok": True,
            "action": "query_status",
            "scenario_id": scenario_id,
            "worldline_mode": state.get("worldline_mode"),
            "master_id": master_id,
            "command_seals": state.get("command_seals", 0),
            "slot_locks": slot_locks,
            "player_roster_entry": (war_roster.get("masters") or {}).get(master_id),
            "summon_rules": rules_now,
        }

    if state.get("phase") != "ACTIVE":
        return {"ok": False, "error": "PHASE_NOT_ACTIVE", "message": "仅在 phase == ACTIVE 正式跑团期间可调用局内召唤/重签工具。"}

    if action in ("contract_existing", "summon_new") and not bool(slot_locks.get("supports_servants", True)):
        return {
            "ok": False,
            "error": "SUMMON_UNSUPPORTED_IN_WORLD",
            "message": "当前世界线不存在英灵召唤与令咒契约体系。",
        }

    # 分支 A：与已现界的无主/断契从者缔结契约（如雨夜柳洞寺美狄亚、丧主从者、非圣杯自供魔系留）
    if action == "contract_existing":
        target_sid = str(payload.get("servant_id") or payload.get("char_id") or "").strip()
        if not target_sid:
            return {"ok": False, "error": "MISSING_SERVANT_ID"}
        if target_sid in (state.get("dead_servants") or []):
            return {"ok": False, "error": f"SERVANT_ALREADY_DEAD:{target_sid}"}

        # 确保角色在局内目录中存在
        mat = materialize_servant_into_session(
            target_sid,
            scenario_id=scenario_id,
            session_id=session_id,
            state=state,
            facet_id=payload.get("facet_id"),
            allow_fgo=bool(sandbox_sw.get("allow_fgo_pool", False)),
            prefer_global_pool=False,
        )
        if not mat.get("ok"):
            return mat

        ml_map = slot_locks.setdefault("masterless_servants", {})
        special_targets = set(slot_locks.get("special_contract_targets") or [])
        force_takeover = bool(payload.get("force_takeover", False))

        # 校验该从者是否确系无主、特殊可契约目标（如雨夜美狄亚）或显式夺权（如万符必应破戒/令咒夺取）
        current_owner = None
        for mid, minfo in (war_roster.get("masters") or {}).items():
            if isinstance(minfo, dict) and minfo.get("servant_id") == target_sid and minfo.get("status") not in ("DEAD", "DISPLACED", "LOST_SERVANT"):
                if mid != master_id:
                    current_owner = mid
                    break

        if current_owner and target_sid not in ml_map and target_sid not in special_targets and not force_takeover:
            return {
                "ok": False,
                "error": f"SERVANT_HAS_ACTIVE_MASTER:{target_sid}:{current_owner}",
                "message": "该从者仍有存活御主契约在身；除非原御主阵亡/断契，或使用万符必应破戒等强制夺契手段（force_takeover=true），否则无法直接签约。",
            }

        # 若是从原临时关联人（如尚未遇上美狄亚的葛木）处提前截胡，将原关联人平稳置为无从者日常态
        if current_owner and current_owner != master_id:
            old_m = war_roster.setdefault("masters", {}).get(current_owner)
            if isinstance(old_m, dict):
                old_m["status"] = "DISPLACED"
                old_m["has_servant"] = False
                old_m["servant_id"] = None
                old_m["command_seals"] = 0

        ml_map.pop(target_sid, None)
        self_mana_tether = bool(payload.get("self_mana_tether", False))
        cls_norm = mat["class_name"]
        cls_key = cls_norm.lower()

        if master_id == str(state.get("master_id") or "") and not self_mana_tether:
            if int(state.get("command_seals", 0)) <= 0:
                state["command_seals"] = int(payload.get("grant_command_seals") or 3)
            bs_m = state.setdefault("body_status", {}).setdefault(master_id, default_body_status(True))
            if "令咒" not in str(bs_m.get("right_arm") or ""):
                bs_m["right_arm"] = "完好（令咒显现）"

        war_roster.setdefault("masters", {})[master_id] = {
            "status": "PLAYER" if master_id == state.get("master_id") else "CONTRACTED",
            "has_servant": True,
            "servant_id": target_sid,
            "class_name": cls_norm,
            "command_seals": 0 if self_mana_tether else int(state.get("command_seals", 3)),
            "self_mana_tether": self_mana_tether,
            "mana_burden": "100%_SELF_OD" if self_mana_tether else "GRAIL_ASSISTED",
            "revealed_to_player": True,
        }
        if cls_key:
            war_roster.setdefault("slots", {})[cls_key] = {
                "class_name": cls_norm,
                "servant_id": target_sid,
                "master_id": master_id,
                "origin": "midgame_recontract",
                "self_mana_tether": self_mana_tether,
                "revealed_to_player": True,
            }
            state.setdefault("slot_bindings", {})[cls_key] = target_sid

        if bool(payload.get("enter_scene", True)):
            present = list(state.get("present_entities") or [])
            if target_sid not in present:
                present.append(target_sid)
                state["present_entities"] = present

        ev_out = invoke_on_turn_event(
            "midgame_contract",
            {
                "master_id": master_id,
                "servant_id": target_sid,
                "class_name": cls_norm,
                "self_mana_tether": self_mana_tether,
            },
            state=state,
            session_id=session_id,
        )
        return {
            "ok": True,
            "action": "contract_existing",
            "master_id": master_id,
            "servant": mat,
            "self_mana_tether": self_mana_tether,
            "command_seals": state.get("command_seals", 0),
            "hook_effects": ev_out,
        }

    # 分支 B：局内响应圣杯空缺席位（或异常沙盒）召唤全新从者
    if action == "summon_new":
        req_cls = normalize_class_name(payload.get("class_name"))
        allow_dup = bool(slot_locks.get("allow_duplicate_class") or sandbox_sw.get("allow_duplicate_class", False))
        allow_extra = bool(slot_locks.get("allow_extra_classes") or sandbox_sw.get("allow_extra_classes", False))
        allow_fgo = bool(slot_locks.get("allow_fgo_pool") or sandbox_sw.get("allow_fgo_pool", False))

        open_classes = [normalize_class_name(c) for c in (slot_locks.get("open_classes") or []) if c]
        locked_classes = [normalize_class_name(c) for c in (slot_locks.get("locked_classes") or []) if c]

        if not allow_dup:
            if req_cls and req_cls in locked_classes and req_cls not in open_classes:
                return {
                    "ok": False,
                    "error": f"CLASS_SLOT_LOCKED_OR_OCCUPIED:{req_cls}",
                    "open_classes": open_classes,
                    "message": f"当前圣杯容器中 {req_cls} 席位已被占据，开放空席为：{open_classes or '无'}。",
                }
            if not req_cls:
                if len(open_classes) == 1:
                    req_cls = open_classes[0]
                elif not open_classes and not allow_extra:
                    return {
                        "ok": False,
                        "error": "NO_OPEN_GRAIL_SLOTS",
                        "message": "当前圣杯七骑席位已全部满员锁定，无法执行常规补位召唤。",
                    }

        used_ids = set(state.get("alive_servants") or []) | set(state.get("dead_servants") or [])
        used_roots: set[str] = set()
        for cid in used_ids:
            prof = read_session_char_profile(session_id, cid)
            used_roots.add(str((prof or {}).get("hero_root") or cid))

        ex_classes = (
            set()
            if allow_dup
            else {c.lower() for c in locked_classes if c.lower() not in {oc.lower() for oc in open_classes}}
        )

        draw = summon_servant(
            scenario_id=scenario_id,
            class_name=req_cls or None,
            catalyst=str(payload.get("catalyst") or ""),
            catalyst_char_id=payload.get("catalyst_char_id"),
            master_alignment=str(payload.get("master_alignment") or ""),
            master_traits=payload.get("master_traits"),
            exclude_char_ids=used_ids,
            exclude_hero_roots=used_roots,
            exclude_classes=ex_classes,
            allow_fgo=allow_fgo,
            allow_extra_classes=allow_extra,
            allow_unsummonable=bool(payload.get("allow_unsummonable", False)),
            seed=payload.get("seed"),
        )
        if not draw.get("ok"):
            return draw

        sv = draw["servant"]
        new_cid = str(sv["char_id"])
        chosen_facet = (
            str(payload.get("facet_id") or "").strip()
            or draw.get("active_facet")
            or ((draw.get("facet_options") or [{}])[0].get("facet_id"))
        )

        mat = materialize_servant_into_session(
            new_cid,
            scenario_id=scenario_id,
            session_id=session_id,
            state=state,
            facet_id=chosen_facet,
            allow_fgo=allow_fgo,
            prefer_global_pool=True,
        )
        if not mat.get("ok"):
            return mat

        cls_norm = mat["class_name"] or normalize_class_name(sv.get("class_name"))
        cls_key = cls_norm.lower()
        self_mana_tether = bool(payload.get("self_mana_tether", False))

        # 更新槽位占用
        slot_locks["open_classes"] = [c for c in open_classes if c.lower() != cls_key]
        if cls_norm and cls_norm not in locked_classes:
            locked_classes.append(cls_norm)
        slot_locks["locked_classes"] = locked_classes

        if master_id == str(state.get("master_id") or "") and not self_mana_tether:
            if int(state.get("command_seals", 0)) <= 0:
                state["command_seals"] = int(payload.get("grant_command_seals") or 3)
            bs_m = state.setdefault("body_status", {}).setdefault(master_id, default_body_status(True))
            if "令咒" not in str(bs_m.get("right_arm") or ""):
                bs_m["right_arm"] = "完好（三划令咒）"

        war_roster.setdefault("masters", {})[master_id] = {
            "status": "PLAYER" if master_id == state.get("master_id") else "CONTRACTED",
            "has_servant": True,
            "servant_id": new_cid,
            "class_name": cls_norm,
            "command_seals": 0 if self_mana_tether else int(state.get("command_seals", 3)),
            "self_mana_tether": self_mana_tether,
            "mana_burden": "100%_SELF_OD" if self_mana_tether else "GRAIL_ASSISTED",
            "revealed_to_player": master_id == state.get("master_id"),
        }
        if cls_key:
            war_roster.setdefault("slots", {})[cls_key] = {
                "class_name": cls_norm,
                "servant_id": new_cid,
                "master_id": master_id,
                "origin": "midgame_summon",
                "self_mana_tether": self_mana_tether,
                "revealed_to_player": master_id == state.get("master_id"),
            }
            state.setdefault("slot_bindings", {})[cls_key] = new_cid

        if bool(payload.get("enter_scene", master_id == state.get("master_id"))):
            present = list(state.get("present_entities") or [])
            if new_cid not in present:
                present.append(new_cid)
                state["present_entities"] = present

        # 同步注册进 world_shadow.actors 以免暗箱漏追踪
        shadow = load_world_shadow(session_id)
        if isinstance(shadow, dict):
            actors = shadow.setdefault("actors", {})
            actors.setdefault(new_cid, {
                "char_id": new_cid,
                "is_player": master_id == state.get("master_id"),
                "location_id": str(state.get("glo_location") or ""),
                "roam_mode": "tethered",
                "activity_weight": 0.0 if master_id == state.get("master_id") else 0.7,
            })
            save_world_shadow(shadow, session_id)

        ev_out = invoke_on_turn_event(
            "midgame_summon",
            {
                "master_id": master_id,
                "servant_id": new_cid,
                "class_name": cls_norm,
                "self_mana_tether": self_mana_tether,
            },
            state=state,
            session_id=session_id,
        )
        return {
            "ok": True,
            "action": "summon_new",
            "master_id": master_id,
            "summon_result": draw,
            "materialized": mat,
            "command_seals": state.get("command_seals", 0),
            "slot_locks": slot_locks,
            "hook_effects": ev_out,
        }

    return {"ok": False, "error": f"UNKNOWN_MIDGAME_ACTION:{action}"}
