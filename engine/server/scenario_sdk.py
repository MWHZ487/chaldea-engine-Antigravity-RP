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
    activity_weights: dict[str, float] = field(default_factory=dict)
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
    catalyst: str = "",
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    reason: str = "",
    seed: int | None = None,
) -> dict[str, Any]:
    """
    标准库函数：为早期时间锚点被抢占职阶的核心魔术师（如远坂凛、巴泽特）从当前尚未锁定的圣杯空席中
    暗箱补抽一名合规 history 从者（REASSIGNED，对玩家保持战争迷雾）。
    """
    from summon_engine import summon_servant

    open_list = [normalize_class_name(c) for c in (ctx.slot_locks.get("open_classes") or [])]
    open_list = [c for c in open_list if c]
    if not open_list:
        return {"ok": False, "error": "NO_OPEN_CLASS_FOR_REASSIGN"}

    target_cls = open_list[0]
    if preferred_classes:
        for pc in preferred_classes:
            npc = normalize_class_name(pc)
            if npc in open_list:
                target_cls = npc
                break

    used_ids: set[str] = set(ctx.state.get("alive_servants") or []) | set(ctx.state.get("dead_servants") or [])
    used_roots: set[str] = set()
    for cid in list(used_ids):
        prof = read_session_char_profile(ctx.session_id, cid)
        if prof:
            used_roots.add(str(prof.get("hero_root") or cid))
        else:
            used_roots.add(cid)

    occupied_classes = {
        normalize_class_name(c).lower()
        for c in (ctx.slot_locks.get("locked_classes") or [])
        if normalize_class_name(c).lower() != target_cls.lower()
    }

    allow_fgo = bool(ctx.sandbox_switches.get("allow_fgo_pool", False))
    allow_extra = bool(ctx.sandbox_switches.get("allow_extra_classes", False))

    draw = summon_servant(
        scenario_id=ctx.scenario_id,
        class_name=target_cls,
        catalyst=catalyst,
        master_alignment=master_alignment,
        master_traits=master_traits,
        exclude_char_ids=used_ids,
        exclude_hero_roots=used_roots,
        exclude_classes=occupied_classes,
        allow_fgo=allow_fgo,
        allow_extra_classes=allow_extra,
        seed=seed,
    )
    if not draw.get("ok"):
        return draw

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

    cls_norm = normalize_class_name(sv.get("class_name") or target_cls)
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
        "reason": reason or f"原定职阶被抢占，改以空缺席位 {cls_norm} 完成了暗箱召唤。",
    }
    ctx.war_roster.setdefault("slots", {})[cls_key] = {
        "class_name": cls_norm,
        "servant_id": new_cid,
        "master_id": master_id,
        "origin": "reassigned_fog",
        "revealed_to_player": False,
    }

    # 更新槽位锁：该空席已被暗箱占用
    cur_open = [normalize_class_name(c) for c in (ctx.slot_locks.get("open_classes") or [])]
    ctx.slot_locks["open_classes"] = [c for c in cur_open if c.lower() != cls_key]
    cur_locked = [normalize_class_name(c) for c in (ctx.slot_locks.get("locked_classes") or [])]
    if cls_norm not in cur_locked:
        cur_locked.append(cls_norm)
    ctx.slot_locks["locked_classes"] = cur_locked

    ctx.add_note(f"[{master_id} -> REASSIGNED] 暗箱补召 {cls_norm}（迷雾未揭晓）")
    return {
        "ok": True,
        "master_id": master_id,
        "class_name": cls_norm,
        "servant_id": new_cid,
        "active_facet": mat.get("active_facet"),
    }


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
        "notes": [],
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

    # 识别玩家侧从者（顶替召唤 + 额外召唤 + 自建从者）
    player_servants: list[str] = []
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
    for ps_id in player_servants:
        cmeta = (manifest.get("characters") or {}).get(ps_id) or {}
        p_cls = normalize_class_name(cmeta.get("class_name"))
        if p_cls:
            player_servant_classes.append(p_cls)
            slots_table[p_cls.lower()] = {
                "class_name": p_cls,
                "servant_id": ps_id,
                "master_id": player_master_id,
                "origin": "player",
                "revealed_to_player": True,
            }
            state.setdefault("slot_bindings", {})[p_cls.lower()] = ps_id

    if player_master_id:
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

    if event_type == "entity_death":
        dead_id = str(event_data.get("char_id") or "").strip()
        if dead_id:
            # 1) 若阵亡的是御主且其契约从者仍存活 -> 登记为无主从者（单独行动重签窗口）
            m_entry = masters_map.get(dead_id)
            if isinstance(m_entry, dict):
                m_entry["status"] = "DEAD"
                sv_id = str(m_entry.get("servant_id") or "").strip()
                if sv_id and sv_id in (state.get("alive_servants") or []):
                    register_masterless_servant(
                        state,
                        sv_id,
                        class_name=str(m_entry.get("class_name") or ""),
                        former_master_id=dead_id,
                        location_id=str(state.get("glo_location") or ""),
                        reason=f"原御主 {dead_id} 已阵亡，从者暂凭残存魔力或单独行动滞留现世，可尝试重签契约。",
                    )
                    ctx.add_flag(f"{sv_id}_masterless")

            # 2) 若阵亡的是从者 -> 清理无主表，并将关联御主标记为 LOST_SERVANT
            ml_map = slot_locks.get("masterless_servants")
            if isinstance(ml_map, dict):
                ml_map.pop(dead_id, None)
            for mid, m_info in masters_map.items():
                if isinstance(m_info, dict) and m_info.get("servant_id") == dead_id:
                    if m_info.get("status") != "DEAD":
                        m_info["status"] = "LOST_SERVANT"
                        m_info["has_servant"] = False
                        m_info["servant_id"] = None
            for sk, s_info in slots_map.items():
                if isinstance(s_info, dict) and s_info.get("servant_id") == dead_id:
                    s_info["deceased"] = True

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
