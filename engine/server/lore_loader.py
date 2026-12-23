"""
Chaldea Engine · 角色档案物化与索引模块（V0.1）

核心机制（按用户拍板方案）：
1. 世界观优先（Scenario-First）：
   - 每个剧本目录 data/lore/scenarios/{scenario_id}/characters/ 存放该世界观本土/专属版本；
   - 全局库 data/lore/characters/ 仅在 FGO 剧本或随机/顶替召唤时作为候补池（过滤 summonable: true）。
2. 初始化冲突替换与局内物化复制（Session Bundle）：
   - 例如在 FZ/FSN 世界观中玩家顶替某原御主并随机召唤新 Caster，原槽位 Caster 不再被拷入本局档案，
     改为从全局库抽取新 Caster 拷入 data/sessions/{session_id}/characters/{char_id}/。
   - 若存在 scenarios/{scenario_id}/overrides/{char_id}.json，则在复制后的局内 profile.json 上打浅合并补丁，
     全程绝不回写任何静态源文件。
3. 局内唯一真相读取：
   - get_lore(char_id) 严格只读局内物化档案 data/sessions/{session_id}/characters/{char_id}/，
     按 state.json -> 激活侧面（按 bonds 切片）-> lore.md -> profile.json 固定 4 步组装。
"""

from __future__ import annotations

import json
import os
import random
import re
import shutil
import stat
from pathlib import Path
from typing import Any

from state_store import (
    DATA_DIR,
    DEFAULT_SESSION_ID,
    atomic_write_json,
    get_session_dir,
)

LORE_DIR = Path(DATA_DIR) / "lore"
GLOBAL_CHARS_DIR = LORE_DIR / "characters"
GLOBAL_WORLDBOOK_DIR = LORE_DIR / "worldbook"
SCENARIOS_DIR = LORE_DIR / "scenarios"
LOCATIONS_FILE = LORE_DIR / "locations.json"

VISIBILITY_LEVELS = {"public": 0, "mage_common": 1, "restricted": 2}
STANDARD_SEVEN_CLASSES = frozenset({
    "saber", "archer", "lancer", "rider", "caster", "assassin", "berserker",
})
STAGE_HEADERS = ("阶段一", "阶段二", "阶段三", "阶段四", "阶段五")
OVERRIDE_HEADER = "特殊覆写：高背叛风险"


def _parse_location_items(raw: Any) -> dict[str, dict[str, Any]]:
    items: list[Any] = []
    if isinstance(raw, list):
        items = raw
    elif isinstance(raw, dict):
        if isinstance(raw.get("locations"), list):
            items = raw["locations"]
        elif isinstance(raw.get("nodes"), list):
            items = raw["nodes"]
    out: dict[str, dict[str, Any]] = {}
    for item in items:
        if isinstance(item, dict) and item.get("id"):
            out[str(item["id"])] = item
    return out


def load_locations(scenario_id: str | None = None) -> dict[str, dict[str, Any]]:
    """
    读取地点注册表，返回 {location_id: info}。
    优先级（世界观优先）：
    1) data/lore/scenarios/{scenario_id}/locations_patch.json
    2) data/lore/locations.json 中的 scenarios[scenario_id]
    """
    raw_global: dict[str, Any] = {}
    if LOCATIONS_FILE.is_file():
        try:
            raw_global = json.loads(LOCATIONS_FILE.read_text(encoding="utf-8"))
        except Exception:
            raw_global = {}

    sid = str(scenario_id or raw_global.get("default_scenario") or "fsn_fuyuki").strip()

    # 1. 优先加载剧本专属 locations_patch.json
    patch_file = SCENARIOS_DIR / sid / "locations_patch.json"
    if patch_file.is_file():
        try:
            parsed = _parse_location_items(json.loads(patch_file.read_text(encoding="utf-8")))
            if parsed:
                return parsed
        except Exception:
            pass

    # 2. 兜底回退至全局 locations.json
    scenarios = raw_global.get("scenarios", {})
    items = scenarios.get(sid, []) if isinstance(scenarios, dict) else []
    return _parse_location_items(items)


def _merge_profile_override(prof: dict[str, Any], ov_patch: dict[str, Any]) -> dict[str, Any]:
    """
    将剧本 overrides/{char_id}.json 合并到角色 profile.json 副本中：
    - 对 list 型 traits 执行保序去重并集追加，防止覆盖原角色核心特质（如 龙/神性/王/人型）；
    - 若补丁显式提供 default_facets，同步调整 facets.*.default 标记；
    - 其余字段浅合并覆盖。
    """
    merged = dict(prof)
    for k, v in (ov_patch or {}).items():
        if k == "traits" and isinstance(v, list) and isinstance(merged.get("traits"), list):
            seen: set[str] = set()
            combined: list[str] = []
            for item in list(merged["traits"]) + list(v):
                s = str(item or "").strip()
                if s and s not in seen:
                    seen.add(s)
                    combined.append(s)
            merged["traits"] = combined
        else:
            merged[k] = v

    ov_df = (ov_patch or {}).get("default_facets")
    if isinstance(ov_df, list) and ov_df and isinstance(merged.get("facets"), dict):
        primary = str(ov_df[0]).strip()
        if primary in merged["facets"]:
            for fid, finfo in merged["facets"].items():
                if isinstance(finfo, dict):
                    finfo["default"] = (fid == primary)
    return merged


def _is_valid_char_dir(path: Path) -> bool:
    return path.is_dir() and (path / "profile.json").is_file()


def resolve_char_source(
    char_id: str,
    scenario_id: str | None = None,
    allow_global: bool = True,
) -> tuple[Path, str] | None:
    """
    定位角色源目录（世界观专属优先，全局库兜底）。
    返回 (源目录路径, 来源标记 "scenario:<id>" | "global")。
    """
    if scenario_id:
        sc_dir = SCENARIOS_DIR / scenario_id / "characters" / char_id
        if _is_valid_char_dir(sc_dir):
            return sc_dir, f"scenario:{scenario_id}"

    if allow_global:
        gl_dir = GLOBAL_CHARS_DIR / char_id
        if _is_valid_char_dir(gl_dir):
            return gl_dir, "global"

    return None


def list_scenario_cast(scenario_id: str) -> list[str]:
    """列出某剧本专属目录下的全部角色 ID。"""
    sc_chars = SCENARIOS_DIR / scenario_id / "characters"
    if not sc_chars.is_dir():
        return []
    return sorted(p.name for p in sc_chars.iterdir() if _is_valid_char_dir(p))


def resolve_worldline_facets(
    prof: dict[str, Any],
    scenario_id: str | None = None,
    allow_fgo: bool | None = None,
    strict_summon_pool: bool = False,
) -> tuple[list[str], list[str]]:
    """
    根据世界线规则与 profile.json["facets"] 解析：
    1. allowed_facets: 当前世界线允许现界的全部切面 ID（非 FGO 禁 fgo 切面；空 tags 禁入随机池）；
    2. preferred_facets: 在各允许的卡池桶（history / fgo）内优先筛出 default=true 的默认切面集合
       （用于剔除同池内 default=false 的御主绑定态/灾厄态，同时保留双池角色在 FGO 线中的 PHH+FGO 双候选，
        以及双 default=true 角色的并列随机候选）。
    """
    use_fgo = bool(allow_fgo) if allow_fgo is not None else bool(
        scenario_id and str(scenario_id).strip().lower().startswith("fgo")
    )
    pool_tags: tuple[str, ...] = ("history", "fgo") if use_fgo else ("history",)
    extra_tags: set[str] = set()
    if not strict_summon_pool:
        extra_tags.update({"custom", "scenario"})
        if scenario_id and str(scenario_id).strip():
            extra_tags.add(f"scenario:{str(scenario_id).strip().lower()}")

    allowed_set = set(pool_tags) | extra_tags
    facets_dict = prof.get("facets") or {}
    if not isinstance(facets_dict, dict) or not facets_dict:
        return [], []

    allowed_facets: list[str] = []
    tags_by_fid: dict[str, set[str]] = {}
    default_by_fid: dict[str, bool] = {}

    for raw_fid, finfo in facets_dict.items():
        if not isinstance(finfo, dict):
            continue
        fid = str(raw_fid)
        ftags = {str(t).strip().lower() for t in (finfo.get("tags") or []) if str(t).strip()}
        allow_any_scenario = (not strict_summon_pool) and (scenario_id is None) and any(
            t.startswith("scenario:") for t in ftags
        )
        if (ftags & allowed_set) or allow_any_scenario:
            allowed_facets.append(fid)
            tags_by_fid[fid] = ftags
            default_by_fid[fid] = bool(finfo.get("default", False))

    if not allowed_facets:
        return [], []

    preferred_facets: list[str] = []
    seen_pref: set[str] = set()

    for btag in pool_tags:
        bucket = [fid for fid in allowed_facets if btag in tags_by_fid[fid]]
        if not bucket:
            continue
        bucket_defaults = [fid for fid in bucket if default_by_fid[fid]]
        for fid in (bucket_defaults if bucket_defaults else bucket):
            if fid not in seen_pref:
                preferred_facets.append(fid)
                seen_pref.add(fid)

    if not strict_summon_pool:
        extra_bucket = [
            fid for fid in allowed_facets
            if fid not in seen_pref and (
                (tags_by_fid[fid] & extra_tags)
                or any(t.startswith("scenario:") for t in tags_by_fid[fid])
            )
        ]
        if extra_bucket:
            extra_defaults = [fid for fid in extra_bucket if default_by_fid[fid]]
            for fid in (extra_defaults if extra_defaults else extra_bucket):
                if fid not in seen_pref:
                    preferred_facets.append(fid)
                    seen_pref.add(fid)

    return allowed_facets, preferred_facets


def list_summon_candidates(
    class_name: str | None = None,
    exclude_char_ids: set[str] | None = None,
    exclude_hero_roots: set[str] | None = None,
    require_ready: bool = False,
    scenario_id: str | None = None,
    allow_fgo: bool | None = None,
    allow_extra_classes: bool = True,
    include_scenario_native: bool = True,
) -> list[dict[str, Any]]:
    """
    从全局 characters/（及可选同剧本 characters/ 本土从者）筛选可用于常规召唤/顶替召唤的候补从者：
    - 全局池过滤 summonable: false；
    - 若传入 scenario_id 且 include_scenario_native=True，同剧本专属从者（如 FSR 周瑜/枪阶贞德/狂阶武藏等）
      优先覆盖同名全局版本进入开放候补池（是否允许被抽中仍由各世界 rules.py.filter_candidates 精滤）；
    - 按侧面 TAG 与 default 过滤：非 FGO 世界观仅接受含 "history" 的侧面（本土从者含 scenario:<id>），
      FGO 世界观接受 "history" 或 "fgo"；空 tags ([]) 不允许被随机抽出；
    - 当合规默认候选侧面 >= 2 时标记 needs_facet_pick=True，交由 AI 通过 list_facets 拍板或等权随机。
    """
    exclude_ids = exclude_char_ids or set()
    exclude_roots = exclude_hero_roots or set()
    target_cls = class_name.strip().lower() if class_name else None
    use_fgo = bool(allow_fgo) if allow_fgo is not None else bool(
        scenario_id and str(scenario_id).strip().lower().startswith("fgo")
    )
    by_id: dict[str, dict[str, Any]] = {}

    if GLOBAL_CHARS_DIR.is_dir():
        for p in sorted(GLOBAL_CHARS_DIR.iterdir()):
            if not _is_valid_char_dir(p) or p.name in exclude_ids:
                continue
            prof = json.loads((p / "profile.json").read_text(encoding="utf-8"))
            if not prof.get("summonable", False):
                continue
            if require_ready and prof.get("status") != "ready":
                continue
            if prof.get("hero_root") in exclude_roots:
                continue
            p_cls = str(prof.get("class_name") or "").strip().lower()
            if target_cls:
                if p_cls != target_cls:
                    continue
            elif not allow_extra_classes and p_cls not in STANDARD_SEVEN_CLASSES:
                continue

            allowed_facets, matching_facets = resolve_worldline_facets(
                prof,
                scenario_id=scenario_id,
                allow_fgo=use_fgo,
                strict_summon_pool=True,
            )
            if not matching_facets:
                continue

            cid = str(prof.get("id", p.name))
            by_id[cid] = {
                "id": cid,
                "catalog_no": prof.get("catalog_no"),
                "hero_root": prof.get("hero_root", p.name),
                "true_name": prof.get("true_name", p.name),
                "class_name": prof.get("class_name"),
                "tier": prof.get("tier", 3),
                "status": prof.get("status", "ready"),
                "source": "global",
                "traits": list(prof.get("traits") or []),
                "alignment": str(prof.get("alignment") or ""),
                "matching_facets": matching_facets,
                "allowed_facets": allowed_facets,
                "auto_facet": matching_facets[0] if len(matching_facets) == 1 else None,
                "needs_facet_pick": len(matching_facets) >= 2,
            }

    if include_scenario_native and scenario_id:
        sc_chars_dir = SCENARIOS_DIR / str(scenario_id).strip() / "characters"
        if sc_chars_dir.is_dir():
            for p in sorted(sc_chars_dir.iterdir()):
                if not _is_valid_char_dir(p) or p.name in exclude_ids:
                    continue
                try:
                    prof = json.loads((p / "profile.json").read_text(encoding="utf-8"))
                except Exception:
                    continue
                p_cls_raw = str(prof.get("class_name") or "").strip()
                is_sv = bool(p_cls_raw) or str(prof.get("role") or "").strip().lower() == "servant"
                if not is_sv or not p_cls_raw:
                    continue
                if require_ready and prof.get("status") != "ready":
                    continue
                hroot = str(prof.get("hero_root") or p.name)
                if hroot in exclude_roots:
                    continue
                p_cls = p_cls_raw.lower()
                if target_cls:
                    if p_cls != target_cls:
                        continue
                elif not allow_extra_classes and p_cls not in STANDARD_SEVEN_CLASSES:
                    continue

                allowed_facets, matching_facets = resolve_worldline_facets(
                    prof,
                    scenario_id=scenario_id,
                    allow_fgo=use_fgo,
                    strict_summon_pool=False,
                )
                if not matching_facets:
                    facets_cfg = prof.get("facets") if isinstance(prof.get("facets"), dict) else {}
                    matching_facets = [
                        str(fid) for fid, fi in facets_cfg.items()
                        if isinstance(fi, dict) and bool(fi.get("default", False))
                    ] or list(facets_cfg.keys())
                    allowed_facets = list(facets_cfg.keys())
                if not matching_facets:
                    continue

                cid = str(prof.get("id", p.name))
                by_id[cid] = {
                    "id": cid,
                    "catalog_no": prof.get("catalog_no"),
                    "hero_root": hroot,
                    "true_name": prof.get("true_name", p.name),
                    "class_name": p_cls_raw,
                    "tier": prof.get("tier", 3),
                    "status": prof.get("status", "ready"),
                    "source": f"scenario:{scenario_id}",
                    "traits": list(prof.get("traits") or []),
                    "alignment": str(prof.get("alignment") or ""),
                    "matching_facets": matching_facets,
                    "allowed_facets": allowed_facets,
                    "auto_facet": matching_facets[0] if len(matching_facets) == 1 else None,
                    "needs_facet_pick": len(matching_facets) >= 2,
                }

    return [by_id[k] for k in sorted(by_id.keys())]


def pick_random_replacement_servant(
    class_name: str,
    exclude_char_ids: set[str] | None = None,
    exclude_hero_roots: set[str] | None = None,
    rng: random.Random | None = None,
    scenario_id: str | None = None,
    allow_fgo: bool | None = None,
) -> dict[str, Any] | None:
    """随机抽取一名可召唤、侧面 TAG 合规且不撞灵基的顶替从者（并列默认切面自动等权随机）。"""
    candidates = list_summon_candidates(
        class_name=class_name,
        exclude_char_ids=exclude_char_ids,
        exclude_hero_roots=exclude_hero_roots,
        scenario_id=scenario_id,
        allow_fgo=allow_fgo,
    )
    if not candidates:
        return None
    picker = rng or random
    chosen = dict(picker.choice(candidates))
    chosen["selected_facet"] = chosen["auto_facet"] or picker.choice(chosen["matching_facets"])
    return chosen


# ==================== 局内独立档案物化（Session Materialization） ====================

def load_scenario_meta(scenario_id: str | None) -> dict[str, Any]:
    """读取剧本目录 data/lore/scenarios/{scenario_id}/scenario_meta.json（不存在时返回空字典）。"""
    if not scenario_id:
        return {}
    mf = SCENARIOS_DIR / str(scenario_id).strip() / "scenario_meta.json"
    if not mf.is_file():
        return {}
    try:
        return json.loads(mf.read_text(encoding="utf-8"))
    except Exception:
        return {}


def materialize_session_cast(
    scenario_id: str,
    base_cast_ids: list[str],
    replaced_slots: dict[str, str] | None = None,
    extra_summons: list[str] | None = None,
    session_id: str = DEFAULT_SESSION_ID,
    reset_existing: bool = True,
    allow_global_fallback: bool = False,
    selected_facets: dict[str, str] | None = None,
) -> dict[str, Any]:
    """
    将本局实际出场的全部角色复制到 data/sessions/{session_id}/characters/：
    - replaced_slots: { "被顶替掉的原角色id": "新召唤顶替角色id" }
      原角色会被直接移出本局档案，绝不拷入；
    - 自动读取 scenario_meta.json 的 slot_rules.replacement_cascades，执行本世界优先的声明式连锁：
      also_drop（连带退场，如美狄亚->小次郎）、demote_to_npc（降为表侧NPC，如葛木）、set_flags/clear_flags/divergence_delta；
    - 优先级：scenarios/{scenario_id}/characters/{cid} > characters/{cid}
    - 若存在 scenarios/{scenario_id}/overrides/{cid}.json，合并到局内副本 profile.json
    """
    replaced = replaced_slots or {}
    dropped_ids = {k for k, v in replaced.items() if k and k != v}
    sel_facets = selected_facets or {}

    # 本世界设定优先：解析 scenario_meta.json 声明的席位替换连锁规则
    sc_meta = load_scenario_meta(scenario_id)
    cascades_map = (sc_meta.get("slot_rules") or {}).get("replacement_cascades") or {}
    demoted_npcs: set[str] = set()
    cascade_set_flags: list[str] = []
    cascade_clear_flags: list[str] = []
    cascade_div_delta = 0
    cascade_notes: list[str] = []
    triggered_cascades: list[str] = []

    for orig_cid in list(replaced.keys()):
        if replaced.get(orig_cid) == orig_cid:
            continue
        rule = cascades_map.get(orig_cid)
        if not isinstance(rule, dict):
            continue
        triggered_cascades.append(orig_cid)
        for dep_cid in rule.get("also_drop") or []:
            if dep_cid:
                dropped_ids.add(str(dep_cid).strip())
        for npc_cid in rule.get("demote_to_npc") or []:
            if npc_cid:
                demoted_npcs.add(str(npc_cid).strip())
        for fl in rule.get("set_flags") or []:
            if fl and fl not in cascade_set_flags:
                cascade_set_flags.append(str(fl).strip())
        for fl in rule.get("clear_flags") or []:
            if fl and fl not in cascade_clear_flags:
                cascade_clear_flags.append(str(fl).strip())
        cascade_div_delta += int(rule.get("divergence_delta") or 0)
        if rule.get("summary"):
            cascade_notes.append(str(rule["summary"]))

    # 汇总本局最终名单（保持顺序去重）
    final_ids: list[str] = []
    seen: set[str] = set()
    for cid in base_cast_ids:
        if cid in dropped_ids:
            continue
        if cid not in seen:
            final_ids.append(cid)
            seen.add(cid)
    for new_cid in list(replaced.values()) + (extra_summons or []):
        if new_cid and new_cid not in seen:
            final_ids.append(new_cid)
            seen.add(new_cid)

    session_dir = get_session_dir(session_id)
    session_chars_dir = session_dir / "characters"
    if reset_existing and session_chars_dir.exists():
        def _onexc(fn, p, _err):
            os.chmod(p, stat.S_IWRITE | stat.S_IREAD)
            fn(p)
        shutil.rmtree(session_chars_dir, onexc=_onexc)
    session_chars_dir.mkdir(parents=True, exist_ok=True)

    is_fgo = scenario_id.lower().startswith("fgo")
    overrides_dir = SCENARIOS_DIR / scenario_id / "overrides"
    manifest_entries: dict[str, dict[str, Any]] = {}
    used_hero_roots: set[str] = set()
    used_classes: set[str] = set()
    errors: list[str] = []

    for cid in final_ids:
        is_summon_addition = cid in replaced.values() or (extra_summons and cid in extra_summons)
        # 区分来源边界：
        # - 新召唤/顶替召唤从者（is_summon_addition=True）默认从全局英灵座 characters/ 抽取；
        #   但若 selected_facets 显式指定了剧本本土切面，或全局库不存在该角色（如 FSR 独有从者），则回退至当前剧本本土档案；
        # - 原生世界阵容（is_summon_addition=False）优先从本世界 scenarios/<id>/characters/ 物化。
        if is_summon_addition:
            req_fid = str(sel_facets.get(cid) or "").strip()
            prefer_native = bool(
                req_fid
                and (SCENARIOS_DIR / scenario_id / "characters" / cid / "facets" / f"{req_fid}.md").is_file()
                and not (GLOBAL_CHARS_DIR / cid / "facets" / f"{req_fid}.md").is_file()
            )
            if prefer_native:
                resolved = resolve_char_source(cid, scenario_id=scenario_id, allow_global=True)
            else:
                resolved = resolve_char_source(cid, scenario_id=None, allow_global=True)
                if resolved is None:
                    resolved = resolve_char_source(cid, scenario_id=scenario_id, allow_global=False)
        else:
            resolved = resolve_char_source(
                cid,
                scenario_id=scenario_id,
                allow_global=is_fgo or allow_global_fallback,
            )
        if resolved is None:
            errors.append(f"CHAR_NOT_FOUND:{cid}")
            continue

        src_dir, source_tag = resolved
        prof = json.loads((src_dir / "profile.json").read_text(encoding="utf-8"))

        # 校验从者 hero_root 与职阶唯一性（人类/非从者 class_name=None 不占槽位；FGO 世界允许同一英灵不同灵基并存）
        cls = prof.get("class_name")
        hroot = prof.get("hero_root", cid)
        if cls:
            if not is_fgo and hroot in used_hero_roots:
                errors.append(f"HERO_ROOT_COLLISION:{cid}:{hroot}")
                continue
            used_hero_roots.add(hroot)
            used_classes.add(str(cls))

        dst_dir = session_chars_dir / cid
        shutil.copytree(src_dir, dst_dir, dirs_exist_ok=True)

        # 应用剧本覆盖补丁到局内副本（绝不改动静态源文件；traits 采用并集追加）
        override_applied = False
        override_default_facet = None
        ov_file = overrides_dir / f"{cid}.json"
        if ov_file.is_file():
            ov_patch = json.loads(ov_file.read_text(encoding="utf-8"))
            prof = _merge_profile_override(prof, ov_patch)
            atomic_write_json(dst_dir / "profile.json", prof)
            override_applied = True
            ov_df = ov_patch.get("default_facets")
            if isinstance(ov_df, list) and ov_df:
                override_default_facet = str(ov_df[0]).strip()

        # 若触发席位顶替连锁降级（如美狄亚被顶替 -> 葛木维持表侧普通教师）
        demoted = cid in demoted_npcs
        if demoted:
            prof["role"] = "npc"
            prof["activity_weight"] = 0.0
            prof["cascade_note"] = "原关联从者已在本局被顶替未现世，维持表侧非参战身份。"
            atomic_write_json(dst_dir / "profile.json", prof)

        manifest_entries[cid] = {
            "source": source_tag,
            "class_name": cls,
            "hero_root": hroot,
            "override_applied": override_applied,
            "override_default_facet": override_default_facet,
            "demoted_to_npc": demoted,
        }

    cascade_effects = {
        "triggered_by": triggered_cascades,
        "demoted_to_npc": sorted(demoted_npcs),
        "set_flags": cascade_set_flags,
        "clear_flags": cascade_clear_flags,
        "divergence_delta": cascade_div_delta,
        "notes": cascade_notes,
    }
    manifest = {
        "session_id": session_id,
        "scenario_id": scenario_id,
        "dropped_originals": sorted(dropped_ids),
        "replaced_slots": replaced,
        "cascade_effects": cascade_effects,
        "characters": manifest_entries,
        "errors": errors,
    }
    atomic_write_json(session_dir / "manifest.json", manifest)
    return manifest


# ==================== list_facets 轻量菜单 ====================

def _extract_facet_preview(md_path: Path) -> str:
    """只提取 `## 人格底色与记忆范围` 下的前 2 行，绝不泄露高羁绊切片与秘密底牌。"""
    text = md_path.read_text(encoding="utf-8")
    m = re.search(r"##\s*人格底色与记忆范围\s*\n(.*?)(?:\n##\s|\Z)", text, re.S)
    if not m:
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()][:2]
        return "\n".join(lines)
    lines = [ln.strip() for ln in m.group(1).splitlines() if ln.strip()][:2]
    return "\n".join(lines)


def list_facets(
    char_ids: list[str],
    scenario_id: str | None = None,
    session_id: str = DEFAULT_SESSION_ID,
    prefer_session: bool = True,
    allow_fgo: bool | None = None,
    include_non_default: bool = False,
    global_only: bool = False,
) -> dict[str, Any]:
    """
    结合 profile.json["facets"] 世界线 TAG / default 与磁盘 facets/*.md 返回合规切面菜单：
    - 自动剔除当前世界线禁止的切面（如非 FGO 世界线自动过滤 ["fgo"] 专属切面）；
    - 防误选硬锁：默认 include_non_default=False，同池仅暴露 default=true 的常规切面，
      杜绝 AI 在玩家只点名从者真名时误选 default=false 的特殊/绑定/灾厄态；
      仅当显式传入 include_non_default=True 时才暴露其余非默认切面；
    - 若最终暴露切面仅 1 个，自动直选（auto_selected=True）；
    - 多侧面仅返回 `## 人格底色与记忆范围` 前 2 行菜单。
    """
    session_dir = get_session_dir(session_id)
    session_chars_dir = session_dir / "characters"
    eff_scenario = str(scenario_id).strip() if (scenario_id and str(scenario_id).strip()) else None
    if eff_scenario is None and prefer_session:
        mf_path = session_dir / "manifest.json"
        if mf_path.is_file():
            try:
                mf_data = json.loads(mf_path.read_text(encoding="utf-8"))
                eff_scenario = str(mf_data.get("scenario_id") or "").strip() or None
            except Exception:
                eff_scenario = None

    result: dict[str, Any] = {}

    for cid in char_ids:
        target_dir: Path | None = None
        if global_only:
            gl_dir = GLOBAL_CHARS_DIR / cid
            target_dir = gl_dir if _is_valid_char_dir(gl_dir) else None
        elif prefer_session and _is_valid_char_dir(session_chars_dir / cid):
            target_dir = session_chars_dir / cid
        else:
            resolved = resolve_char_source(cid, scenario_id=eff_scenario, allow_global=True)
            target_dir = resolved[0] if resolved else None

        if target_dir is None:
            result[cid] = {"error": "CHAR_NOT_FOUND"}
            continue

        facets_dir = target_dir / "facets"
        md_files = sorted(facets_dir.glob("*.md")) if facets_dir.is_dir() else []
        if not md_files:
            result[cid] = {"error": "NO_FACETS"}
            continue
        disk_map = {f.stem: f for f in md_files}

        prof: dict[str, Any] = {}
        pf = target_dir / "profile.json"
        if pf.is_file():
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
            except Exception:
                prof = {}

        allowed_fids, preferred_fids = resolve_worldline_facets(
            prof,
            scenario_id=eff_scenario,
            allow_fgo=allow_fgo,
            strict_summon_pool=False,
        )
        valid_fids = [fid for fid in allowed_fids if fid in disk_map]
        pref_fids = [fid for fid in preferred_fids if fid in disk_map]

        # 兜底：若显式点名入局的特殊角色（如 summonable=false 空 tags Boss/泳装）无世界线匹配 tag，回退到其定义的磁盘切面
        if not valid_fids:
            facets_cfg = prof.get("facets") if isinstance(prof.get("facets"), dict) else {}
            valid_fids = [str(fid) for fid in facets_cfg.keys() if str(fid) in disk_map] or sorted(disk_map.keys())
            pref_fids = [
                fid for fid in valid_fids
                if isinstance(facets_cfg.get(fid), dict) and bool(facets_cfg[fid].get("default", False))
            ] or list(valid_fids)

        # 硬锁：默认仅暴露 default=true 的常规切面（pref_fids），防止 AI 误选 default=false 特殊侧面
        exposed_fids = valid_fids if include_non_default else (pref_fids if pref_fids else valid_fids)
        hidden_non_default = [fid for fid in valid_fids if fid not in set(exposed_fids)]

        pref_set = set(pref_fids)
        options = [
            {
                "facet_id": fid,
                "preview": _extract_facet_preview(disk_map[fid]),
                "default": fid in pref_set,
            }
            for fid in exposed_fids
        ]
        default_facet_id = pref_fids[0] if len(pref_fids) == 1 else (exposed_fids[0] if len(exposed_fids) == 1 else None)

        if len(exposed_fids) == 1:
            only_fid = exposed_fids[0]
            result[cid] = {
                "auto_selected": True,
                "facet_id": only_fid,
                "default_facet_id": only_fid,
                "default_facet_ids": pref_fids,
                "hidden_non_default_facets": hidden_non_default,
                "options": options,
            }
        else:
            result[cid] = {
                "auto_selected": False,
                "default_facet_id": default_facet_id,
                "default_facet_ids": pref_fids,
                "hidden_non_default_facets": hidden_non_default,
                "options": options,
            }
    return result


# ==================== get_lore 四步固定组装（只读局内物化档案） ====================

BOND_STAGE_TABLE: tuple[tuple[str, str], ...] = (
    ("Lv1 初见戒备（公事公办）", "严格保持距离与防备，只论契约与利害，不主动分享私事，对试探保持冷淡或警惕。"),
    ("Lv2 初步磨合（有限配合）", "承认玩家作为搭档/御主的基本价值，肯配合战术并给出务实建议，但仍严守私人边界与底牌。"),
    ("Lv3 并肩信赖（显露真性情）", "防备明显松动，会主动替玩家兜底、流露平时藏起的性格棱角或过往执念，态度较初见明显更直率或柔和。"),
    ("Lv4 生死相托（敞开心扉）", "把玩家视为极少数真正懂自己的人，愿直面自身罪孽、软肋或真正愿望，危急关头本能优先护住玩家。"),
    ("Lv5 灵魂共鸣（唯一羁绊）", "无条件默契与深层托付，哪怕违背原本处世惯性也愿站在玩家身侧，神态与声线藏着独一无二的偏袒。"),
)
HIGH_BETRAYAL_CUE: str = "【高背叛警戒】角色对你的不满或戒心已近临界，表面敷衍下暗藏反水、拒令或倒戈杀意，言辞明显带刺或疏离。"
ROMANCE_STAGE_CUES: dict[str, str] = {
    "无恋慕倾向": "无恋慕倾向：严禁平白写脸红、耳根泛红或暧昧肢体接触；若玩家主动撩拨且你确实写出心动/暧昧回应，必须同步提交 bond_shift(dimension='romance')。",
    "初生好感（偶尔在意）": "初生好感：保持极度克制，外表如常，只允许眼神多停半拍、站距略近或语气微松等极细微反常，绝不动辄脸红娇羞。",
    "暗生悸动（暧昧试探）": "暗恋克制期：人前依旧维持原人设冷硬/体面，仅在独处或对视过久时偶尔流露耳尖微热、目光轻移、呼吸轻顿等本人未察觉的微动作，切忌频繁脸红或直白调情。",
    "心意升温（偏爱与拉扯）": "心意升温：克制中透出明显偏爱与试探拉扯，肢体相擦不再立刻抽离，双颊可偶泛浅红，但未到明说表白。",
    "互明心意（恋人态）": "互明心意（恋人态）：防备已卸，独处时允许主动亲近、搭手与温柔回应，但仍须保留角色本色与声纹。",
    "深爱执念（生死相托）": "深爱执念：情感浓烈而笃定，视线与步调高度贴近，生死关头愿毫不犹豫相托。",
}


def _bond_stage_index(bond_entry: dict[str, Any] | int | None) -> int:
    """将 0-5 整数等级或多维感情字典映射为阶段索引 0..4（四维核心/五维取高 + 恋慕加权）。"""
    if isinstance(bond_entry, int):
        lvl = max(0, min(5, bond_entry))
        return 0 if lvl <= 1 else lvl - 1
    if isinstance(bond_entry, dict):
        core_avg = sum(float(bond_entry.get(k, 0) or 0) for k in ("trust", "respect", "affection", "understanding")) / 4.0
        avg_5d = sum(float(bond_entry.get(k, 0) or 0) for k in ("trust", "respect", "affection", "understanding", "awe")) / 5.0
        rom_bonus = min(12.0, max(0.0, float(bond_entry.get("romance", 0) or 0)) * 0.15)
        score = max(core_avg, avg_5d) + rom_bonus
        if score < 20:
            return 0
        if score < 40:
            return 1
        if score < 60:
            return 2
        if score < 80:
            return 3
        return 4
    return 0


def describe_bond_stage(bond_entry: dict[str, Any] | int | None) -> dict[str, Any]:
    """返回仅导演可见的定性羁绊阶段与演技控尺（绝不含数值）。"""
    idx = _bond_stage_index(bond_entry)
    label, cue = BOND_STAGE_TABLE[idx]
    betrayal = float(bond_entry.get("betrayal_risk", 0) or 0) if isinstance(bond_entry, dict) else 0.0
    high_betrayal = betrayal >= 60.0
    return {
        "index": idx,
        "label": label,
        "cue": cue,
        "high_betrayal": high_betrayal,
        "betrayal_warning": HIGH_BETRAYAL_CUE if high_betrayal else None,
    }


def _romance_stage_label(bond_entry: dict[str, Any] | int | None, prof: dict[str, Any] | None = None) -> str | None:
    """将女性角色的 romance 恋慕值映射为定性阶段词（不泄数值）；非女性角色返回 None。"""
    p = prof or {}
    g_str = str(p.get("gender") or "").lower()
    tr_set = {str(t or "").strip().lower() for t in (p.get("traits") or [])}
    if not ("女" in g_str or "female" in g_str or "女性" in tr_set or "female" in tr_set):
        return None
    val = float(bond_entry.get("romance", 0)) if isinstance(bond_entry, dict) else 0.0
    if val <= 0:
        return "无恋慕倾向"
    if val < 20:
        return "初生好感（偶尔在意）"
    if val < 40:
        return "暗生悸动（暧昧试探）"
    if val < 65:
        return "心意升温（偏爱与拉扯）"
    if val < 85:
        return "互明心意（恋人态）"
    return "深爱执念（生死相托）"


def describe_romance_stage(
    bond_entry: dict[str, Any] | int | None,
    prof: dict[str, Any] | None = None,
) -> dict[str, str] | None:
    """返回女性角色定性恋慕阶段与演技控尺；非女性角色返回 None。"""
    lbl = _romance_stage_label(bond_entry, prof)
    if lbl is None:
        return None
    return {"label": lbl, "cue": ROMANCE_STAGE_CUES.get(lbl, "")}


def _slice_facet_by_bond(text: str, bond_entry: dict[str, Any] | int | None) -> str:
    """只保留基础设定 + 当前羁绊阶段切片（及高背叛风险覆写），隐藏其余高羁绊阶段。"""
    head_split = re.split(r"(?=##\s*综合契约状态切片)", text, maxsplit=1)
    head = head_split[0].strip()
    if len(head_split) == 1:
        return head

    body = head_split[1]
    stage_idx = _bond_stage_index(bond_entry)
    target_header = STAGE_HEADERS[stage_idx]

    sections = re.split(r"(?=###\s*)", body)
    kept: list[str] = []
    for sec in sections:
        s = sec.strip()
        if not s:
            continue
        if s.startswith(f"### {target_header}"):
            kept.append(s)
        elif OVERRIDE_HEADER in s and isinstance(bond_entry, dict) and float(bond_entry.get("betrayal_risk", 0)) >= 60:
            kept.append(s)

    return head + ("\n\n" + "\n\n".join(kept) if kept else "")


def _load_session_dropped_ids(session_id: str) -> set[str]:
    mf = get_session_dir(session_id) / "manifest.json"
    if not mf.is_file():
        return set()
    try:
        data = json.loads(mf.read_text(encoding="utf-8"))
        return {str(x).strip() for x in (data.get("dropped_originals") or []) if str(x).strip()}
    except Exception:
        return set()


def _filter_motivation_by_bond(prof: dict[str, Any], bond_entry: dict[str, Any] | int | None) -> dict[str, Any]:
    """按当前羁绊阶段裁剪 motivation_profile 中的高羁绊敏感子项，防止开局剧透或白给。"""
    mp = prof.get("motivation_profile")
    if not isinstance(mp, dict):
        return prof

    stage_idx = _bond_stage_index(bond_entry)
    out_prof = dict(prof)
    out_mp = dict(mp)

    # 1. grail_wish.rewrite_hint 仅在羁绊阶段三及以上（stage_idx >= 2）解锁
    gw = out_mp.get("grail_wish")
    if isinstance(gw, dict):
        gw_copy = dict(gw)
        if stage_idx < 2 and "rewrite_hint" in gw_copy:
            gw_copy.pop("rewrite_hint", None)
        out_mp["grail_wish"] = gw_copy

    # 2. 若角色档案附带了结构化 bond_layers，严格按当前阶段裁剪
    bl = out_mp.get("bond_layers")
    if isinstance(bl, dict):
        bl_copy: dict[str, Any] = {}
        if "low" in bl:
            bl_copy["low"] = bl["low"]
        if stage_idx >= 2 and "mid" in bl:
            bl_copy["mid"] = bl["mid"]
        if stage_idx >= 3 and "high" in bl:
            bl_copy["high"] = bl["high"]
        out_mp["bond_layers"] = bl_copy

    out_prof["motivation_profile"] = out_mp
    return out_prof


def find_active_special_ties(
    entity_ids: list[str] | set[str],
    state: dict[str, Any],
    session_id: str | None = None,
    max_hits: int = 4,
) -> list[dict[str, str]]:
    """
    检查同场（台前在场或后台撞车）角色之间是否命中 motivation_profile.special_ties，
    返回轻量化关系/失态触发提示，供 get_scene_brief 与 pending_shadow_jobs 主动推送给导演。
    """
    clean_ids = list(dict.fromkeys(str(x).strip() for x in (entity_ids or []) if str(x).strip()))
    if len(clean_ids) < 2:
        return []

    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "").strip() or None
    session_chars = get_session_dir(sid) / "characters"

    profiles: dict[str, dict[str, Any]] = {}
    match_tokens: dict[str, set[str]] = {}
    for cid in clean_ids:
        pf = session_chars / cid / "profile.json"
        prof: dict[str, Any] | None = None
        if pf.is_file():
            try:
                prof = json.loads(pf.read_text(encoding="utf-8"))
            except Exception:
                prof = None
        if prof is None:
            resolved = resolve_char_source(cid, scenario_id=scenario_id, allow_global=True)
            if resolved is not None:
                try:
                    prof = json.loads((resolved[0] / "profile.json").read_text(encoding="utf-8"))
                except Exception:
                    prof = None
        if not isinstance(prof, dict):
            continue
        profiles[cid] = prof
        toks: set[str] = {cid.lower()}
        if prof.get("hero_root"):
            toks.add(str(prof["hero_root"]).strip().lower())
        if prof.get("true_name"):
            toks.add(str(prof["true_name"]).strip().lower())
        if prof.get("class_name"):
            toks.add(str(prof["class_name"]).strip().lower())
        if prof.get("role"):
            toks.add(str(prof["role"]).strip().lower())
        for t in prof.get("traits") or []:
            st = str(t or "").strip().lower()
            if st:
                toks.add(st)
        match_tokens[cid] = toks

    hits: list[dict[str, str]] = []
    seen_pairs: set[tuple[str, str, str]] = set()
    for a_id in clean_ids:
        prof_a = profiles.get(a_id)
        if not prof_a:
            continue
        mp = prof_a.get("motivation_profile")
        ties = mp.get("special_ties") if isinstance(mp, dict) else None
        if not isinstance(ties, list):
            continue
        for tie in ties:
            if not isinstance(tie, dict):
                continue
            target_raw = str(tie.get("target") or "").strip()
            target_low = target_raw.lower()
            extra_tags = {str(x).strip().lower() for x in (tie.get("target_tags") or []) if str(x).strip()}
            for b_id in clean_ids:
                if b_id == a_id:
                    continue
                b_toks = match_tokens.get(b_id) or {b_id.lower()}
                matched = False
                if target_low and (target_low in b_toks or any(target_low in tk for tk in b_toks if len(target_low) >= 2)):
                    matched = True
                elif extra_tags and (extra_tags & b_toks):
                    matched = True
                if not matched:
                    continue
                key = (a_id, b_id, target_raw)
                if key in seen_pairs:
                    continue
                seen_pairs.add(key)
                hits.append({
                    "actor_id": a_id,
                    "target_id": b_id,
                    "relation": str(tie.get("relation") or "").strip(),
                    "trigger": str(tie.get("trigger") or "").strip(),
                })
                if len(hits) >= max(1, int(max_hits)):
                    return hits
    return hits


def get_lore(
    char_id: str,
    state: dict[str, Any],
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    严格按「三级读取优先级 + 四步内容组装」返回角色上下文：
    三级读取优先级（统一规范）：
      1. 当前档案（data/sessions/{session_id}/characters/{char_id}）
      2. 当前世界观（data/lore/scenarios/{worldline}/characters/{char_id}）
      3. 总世界观（data/lore/characters/{char_id}）
    （若角色在当前局 manifest.json 中被明确顶替移出 dropped_originals，直接拦截不复活。）
    四步内容组装：
      1. state.json -> 2. 激活侧面（按 bonds 切片）-> 3. lore.md -> 4. profile.json
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "").strip() or None

    if char_id in _load_session_dropped_ids(sid):
        return {"ok": False, "error": f"CHAR_DROPPED_IN_SESSION:{char_id}"}

    char_dir: Path | None = None
    resolved_from = ""
    session_char_dir = get_session_dir(sid) / "characters" / char_id
    if _is_valid_char_dir(session_char_dir):
        char_dir = session_char_dir
        resolved_from = "session"
    else:
        fallback = resolve_char_source(char_id, scenario_id=scenario_id, allow_global=True)
        if fallback is not None:
            char_dir, resolved_from = fallback

    if char_dir is None:
        return {"ok": False, "error": f"CHAR_NOT_FOUND:{char_id}"}

    prof = json.loads((char_dir / "profile.json").read_text(encoding="utf-8"))
    if resolved_from != "session" and scenario_id:
        ov_file = SCENARIOS_DIR / scenario_id / "overrides" / f"{char_id}.json"
        if ov_file.is_file():
            try:
                prof = _merge_profile_override(prof, json.loads(ov_file.read_text(encoding="utf-8")))
            except Exception:
                pass
    lore_text = (char_dir / "lore.md").read_text(encoding="utf-8") if (char_dir / "lore.md").is_file() else ""

    active_facet = (state.get("active_facets") or {}).get(char_id)
    if not active_facet:
        _, pref_fids = resolve_worldline_facets(prof, scenario_id=scenario_id)
        if pref_fids:
            active_facet = pref_fids[0]
        else:
            df = prof.get("default_facets") or []
            active_facet = df[0] if df else None

    bond_entry = (state.get("bonds") or {}).get(char_id)
    facet_slice = ""
    if active_facet:
        fpath = char_dir / "facets" / f"{active_facet}.md"
        if fpath.is_file():
            facet_slice = _slice_facet_by_bond(fpath.read_text(encoding="utf-8"), bond_entry)

    alive_set = set(state.get("alive_servants", [])) | set(state.get("alive_masters", []))
    dead_set = set(state.get("dead_servants", [])) | set(state.get("dead_masters", []))
    alive_status = "dead" if char_id in dead_set else ("alive" if char_id in alive_set else "unknown")

    bond_desc = describe_bond_stage(bond_entry)
    rom_desc = describe_romance_stage(bond_entry, prof)
    romance_somatic = (state.get("romance_somatic") or {}).get(char_id)
    state_facts: dict[str, Any] = {
        "alive_status": alive_status,
        "active_facet": active_facet,
        "bonds": bond_entry,
        "bond_stage": bond_desc["label"],
        "bond_cue": bond_desc["cue"],
        "body_status": (state.get("body_status") or {}).get(char_id, {}),
    }
    if bond_desc.get("betrayal_warning"):
        state_facts["betrayal_warning"] = bond_desc["betrayal_warning"]
    if rom_desc is not None:
        state_facts["romance_stage"] = rom_desc["label"]
        state_facts["romance_cue"] = rom_desc["cue"]
        if isinstance(romance_somatic, dict) and romance_somatic:
            state_facts["romance_somatic"] = romance_somatic

    player_own_ids: set[str] = {
        str(x).strip()
        for x in (state.get("master_id"), state.get("player_servant"), "player_master", "player_servant")
        if str(x or "").strip()
    }
    for s_info in ((state.get("war_roster") or {}).get("slots") or {}).values():
        if isinstance(s_info, dict) and str(s_info.get("origin") or "").strip().lower() in ("player", "player_servant", "midgame_recontract"):
            sv_s = str(s_info.get("servant_id") or "").strip()
            if sv_s:
                player_own_ids.add(sv_s)
    if char_id not in player_own_ids:
        try:
            from memory_db import fetch_npc_prior_encounters
            prior_mem = fetch_npc_prior_encounters(sid, char_id)
            if prior_mem:
                state_facts["prior_interaction_memory"] = prior_mem
        except Exception:
            pass

    return {
        "ok": True,
        "char_id": char_id,
        "session_id": sid,
        "resolved_from": resolved_from,
        # 1. state.json（最高优先级）
        "state_facts": state_facts,
        # 2. 激活侧面（按当前羁绊切片）
        "facet_slice": facet_slice,
        # 3. 通用背景
        "lore": lore_text,
        # 4. 只读硬属性（motivation_profile 已按当前羁绊阶段自动过滤高羁绊敏感子项）
        "profile": _filter_motivation_by_bond(prof, bond_entry),
    }


# ==================== 总世界书 + 分世界书物化与按需查询 ====================

def _safe_rmtree(path: Path) -> None:
    if not path.exists():
        return
    def _onexc(fn, p, _err):
        os.chmod(p, stat.S_IWRITE | stat.S_IREAD)
        fn(p)
    shutil.rmtree(path, onexc=_onexc)


def materialize_session_worldbook(
    scenario_id: str,
    session_id: str = DEFAULT_SESSION_ID,
    reset_existing: bool = True,
) -> dict[str, Any]:
    """
    将总世界书（data/lore/worldbook/）与分世界书（data/lore/scenarios/{scenario_id}/worldbook/）
    按同 ID 分世界书覆写总世界书的规则合并拷入 data/sessions/{session_id}/worldbook/，
    同时将 timeline_events.json 拷入局内目录（静态源文件绝不回写）。
    """
    session_dir = get_session_dir(session_id)
    wb_dst = session_dir / "worldbook"
    if reset_existing and wb_dst.exists():
        _safe_rmtree(wb_dst)
    wb_dst.mkdir(parents=True, exist_ok=True)

    merged: dict[str, dict[str, Any]] = {}
    order: list[str] = []

    def _ingest_dir(src_dir: Path, source_tag: str) -> None:
        idx_file = src_dir / "index.json"
        if not idx_file.is_file():
            return
        raw = json.loads(idx_file.read_text(encoding="utf-8"))
        for entry in raw.get("entries") or []:
            eid = str(entry.get("id") or "").strip()
            rel_file = str(entry.get("file") or "").strip()
            if not eid or not rel_file:
                continue
            src_md = src_dir / rel_file
            dst_name = f"{eid}.md"
            if src_md.is_file():
                shutil.copy2(src_md, wb_dst / dst_name)
            if eid not in merged:
                order.append(eid)
            merged[eid] = {
                "id": eid,
                "title": entry.get("title") or eid,
                "file": dst_name,
                "visibility": entry.get("visibility") or "mage_common",
                "tags": list(entry.get("tags") or []),
                "must_read": bool(entry.get("must_read", False)),
                "status": entry.get("status") or "ready",
                "source": source_tag,
                "director_trigger": str(entry.get("director_trigger") or "").strip(),
                "hint_on_flags": [str(x).strip() for x in (entry.get("hint_on_flags") or []) if str(x).strip()],
                "reveal_on_flags": [str(x).strip() for x in (entry.get("reveal_on_flags") or []) if str(x).strip()],
                "hint_on_inspect_locations": [str(x).strip() for x in (entry.get("hint_on_inspect_locations") or []) if str(x).strip()],
                "trigger_tags": [str(x).strip() for x in (entry.get("trigger_tags") or []) if str(x).strip()],
            }

    _ingest_dir(GLOBAL_WORLDBOOK_DIR, "global")
    sc_wb_dir = SCENARIOS_DIR / scenario_id / "worldbook"
    _ingest_dir(sc_wb_dir, f"scenario:{scenario_id}")

    entries_list = [merged[eid] for eid in order]
    index_out = {
        "session_id": session_id,
        "scenario_id": scenario_id,
        "entries": entries_list,
    }
    atomic_write_json(wb_dst / "index.json", index_out)

    # 拷贝时间轴事件表（含 activity_weights）至局内独立目录
    tl_src = sc_wb_dir / "timeline_events.json"
    tl_dst = session_dir / "timeline_events.json"
    if tl_src.is_file():
        shutil.copy2(tl_src, tl_dst)
    else:
        atomic_write_json(tl_dst, {
            "scenario_id": scenario_id,
            "status": "placeholder",
            "activity_weights": {},
            "events": [],
        })

    return {
        "ok": True,
        "session_id": session_id,
        "scenario_id": scenario_id,
        "entry_count": len(entries_list),
        "must_read_ids": [e["id"] for e in entries_list if e.get("must_read")],
        "overridden_ids": [e["id"] for e in entries_list if e.get("source") == f"scenario:{scenario_id}"],
    }


WORLDBOOK_STAGE_ORDER: dict[str, int] = {
    "locked": 0,
    "hint": 1,
    "revealed": 2,
    "open": 3,
}
_VALID_WORLDBOOK_UNLOCK_STAGES = frozenset({"hint", "revealed"})
_HINT_FOOTER = "\n\n> *……更深层的因果仍笼罩在迷雾之中，有待进一步调查与印证。*"


def _extract_worldbook_stage_content(md_text: str, stage: str) -> tuple[str, bool]:
    """
    两段式世界书切片：
    - stage == "hint"：仅返回标题/前言 + `## 征兆与表层传闻` 小节（遇 `## 核心真相` 或 `<!-- KB_ENRICH_START -->` 立即截断）；
      若未写显式 `## 征兆与表层传闻` 标题，回退返回前 1 个 `##` 小节或前 35% 非空行。
    - stage in ("revealed", "open")：返回完整正文，has_more=False。
    """
    raw = str(md_text or "").strip()
    if stage in ("revealed", "open"):
        return raw, False
    if not raw:
        return "", False

    # 剥除尾部 KB_ENRICH 摘录避免征兆层误泄真相
    body_clean = re.split(r"<!--\s*KB_ENRICH_START\s*-->", raw, maxsplit=1)[0].strip()

    # 优先识别显式 `## 征兆与表层传闻` 与 `## 核心真相`
    m_hint = re.search(r"(^|\n)##\s*征兆与表层传闻\s*\n", body_clean)
    if m_hint:
        preamble = body_clean[:m_hint.start()].strip()
        after_hint = body_clean[m_hint.start():].lstrip("\n")
        # 切到下一个二级标题（如 `## 核心真相`）之前
        next_h2 = re.search(r"\n##\s+(?!征兆与表层传闻)", after_hint)
        hint_section = after_hint[:next_h2.start()].strip() if next_h2 else after_hint.strip()
        out = f"{preamble}\n\n{hint_section}".strip() if preamble else hint_section
        has_more = bool(re.search(r"##\s*核心真相", body_clean)) or (next_h2 is not None)
        return (out + _HINT_FOOTER if has_more else out), has_more

    # 回退：若存在 `## 核心真相`，截取其之前全部内容
    m_truth = re.search(r"\n##\s*核心真相", body_clean)
    if m_truth:
        return body_clean[:m_truth.start()].strip() + _HINT_FOOTER, True

    # 回退：截取至第二个 `##` 或前 35% 行
    h2_matches = list(re.finditer(r"(?m)^##\s+", body_clean))
    if len(h2_matches) >= 2:
        return body_clean[:h2_matches[1].start()].strip() + _HINT_FOOTER, True
    lines = [ln for ln in body_clean.splitlines()]
    cut = max(2, int(len(lines) * 0.35))
    return "\n".join(lines[:cut]).strip() + _HINT_FOOTER, True


def _visibility_rank(level: str | None) -> int:
    return VISIBILITY_LEVELS.get(str(level or "mage_common"), 1)


def get_worldbook_unlock_stage(entry: dict[str, Any], state: dict[str, Any]) -> str:
    """判定词条对当前玩家的可见阶段：open / revealed / hint / locked。"""
    max_rank = _visibility_rank(state.get("worldbook_visibility", "mage_common"))
    if _visibility_rank(entry.get("visibility")) <= max_rank:
        return "open"
    unlocked_map = state.get("unlocked_worldbook") if isinstance(state.get("unlocked_worldbook"), dict) else {}
    cur = str(unlocked_map.get(str(entry.get("id") or "")) or "").strip().lower()
    if cur == "revealed":
        return "revealed"
    if cur == "hint":
        return "hint"
    return "locked"


def promote_worldbook_stage(
    state: dict[str, Any],
    topic_id: str,
    target_stage: str,
    *,
    reason: str = "",
    title: str = "",
) -> dict[str, Any] | None:
    """单调递增升级机密世界书解锁阶段（locked -> hint -> revealed，永不回退）。"""
    tid = str(topic_id or "").strip()
    stg = str(target_stage or "").strip().lower()
    if not tid or stg not in _VALID_WORLDBOOK_UNLOCK_STAGES:
        return None
    unlocked_map = state.setdefault("unlocked_worldbook", {})
    if not isinstance(unlocked_map, dict):
        unlocked_map = {}
        state["unlocked_worldbook"] = unlocked_map
    cur = str(unlocked_map.get(tid) or "locked").strip().lower()
    if WORLDBOOK_STAGE_ORDER.get(stg, 0) <= WORLDBOOK_STAGE_ORDER.get(cur, 0):
        return None
    unlocked_map[tid] = stg
    return {
        "topic_id": tid,
        "title": title or tid,
        "from_stage": cur,
        "to_stage": stg,
        "reason": str(reason or "").strip(),
    }


def _resolve_worldbook_entries(
    state: dict[str, Any],
    session_id: str | None = None,
) -> list[dict[str, Any]]:
    """
    严格按三级读取优先级合并世界书目录（同 ID 高优先覆写低优先）：
      1. 当前档案（data/sessions/{session_id}/worldbook/）
      2. 当前世界观（data/lore/scenarios/{worldline}/worldbook/）
      3. 总世界观（data/lore/worldbook/）
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    scenario_id = str(state.get("worldline") or "").strip() or None

    layers: list[tuple[Path, str]] = [(GLOBAL_WORLDBOOK_DIR, "global")]
    if scenario_id:
        layers.append((SCENARIOS_DIR / scenario_id / "worldbook", f"scenario:{scenario_id}"))
    layers.append((get_session_dir(sid) / "worldbook", "session"))

    merged: dict[str, dict[str, Any]] = {}
    order: list[str] = []

    for src_dir, tier_tag in layers:
        idx_file = src_dir / "index.json"
        if not idx_file.is_file():
            continue
        try:
            raw = json.loads(idx_file.read_text(encoding="utf-8"))
        except Exception:
            continue
        for entry in raw.get("entries") or []:
            eid = str(entry.get("id") or "").strip()
            rel_file = str(entry.get("file") or "").strip()
            if not eid or not rel_file:
                continue
            if eid not in merged:
                order.append(eid)
            merged[eid] = {
                "id": eid,
                "title": entry.get("title") or eid,
                "file": rel_file,
                "visibility": entry.get("visibility") or "mage_common",
                "tags": list(entry.get("tags") or []),
                "must_read": bool(entry.get("must_read", False)),
                "status": entry.get("status") or "ready",
                "source": entry.get("source") or tier_tag,
                "resolved_from": tier_tag,
                "director_trigger": str(entry.get("director_trigger") or "").strip(),
                "hint_on_flags": [str(x).strip() for x in (entry.get("hint_on_flags") or []) if str(x).strip()],
                "reveal_on_flags": [str(x).strip() for x in (entry.get("reveal_on_flags") or []) if str(x).strip()],
                "hint_on_inspect_locations": [str(x).strip() for x in (entry.get("hint_on_inspect_locations") or []) if str(x).strip()],
                "trigger_tags": [str(x).strip() for x in (entry.get("trigger_tags") or []) if str(x).strip()],
                "_md_path": src_dir / rel_file,
            }

    return [merged[eid] for eid in order]


def evaluate_auto_worldbook_unlocks(
    state: dict[str, Any],
    *,
    flags: set[str] | None = None,
    inspected_location: str | None = None,
    session_id: str | None = None,
) -> list[dict[str, Any]]:
    """根据 world_flags 与 inspect_scene 地点声明式钩子自动推进受限世界书阶段（只升不降）。"""
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    loc = str(inspected_location or "").strip()
    flag_set = {str(x).strip() for x in (flags or set()) if str(x).strip()}
    if not loc and not flag_set:
        return []

    max_rank = _visibility_rank(state.get("worldbook_visibility", "mage_common"))
    promoted: list[dict[str, Any]] = []
    for e in _resolve_worldbook_entries(state, session_id=sid):
        if _visibility_rank(e.get("visibility")) <= max_rank:
            continue
        eid = e["id"]
        title = str(e.get("title") or eid)
        if flag_set and (flag_set & set(e.get("reveal_on_flags") or [])):
            res = promote_worldbook_stage(state, eid, "revealed", reason="触发核心真相标记", title=title)
            if res:
                promoted.append(res)
            continue
        if loc and loc in set(e.get("hint_on_inspect_locations") or []):
            res = promote_worldbook_stage(state, eid, "hint", reason=f"勘查地点 {loc}", title=title)
            if res:
                promoted.append(res)
        elif flag_set and (flag_set & set(e.get("hint_on_flags") or [])):
            res = promote_worldbook_stage(state, eid, "hint", reason="触发关键线索标记", title=title)
            if res:
                promoted.append(res)
    return promoted


def suggest_worldbook_topics(
    state: dict[str, Any],
    *,
    location_id: str = "",
    present_entities: set[str] | list[str] | None = None,
    world_flags: set[str] | None = None,
    session_id: str | None = None,
    max_hits: int = 3,
) -> list[dict[str, Any]]:
    """供 get_scene_brief() 返回的轻量词条提醒（不含正文，防 AI 忘查绿灯/机密词条）。"""
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    loc = str(location_id or "").strip()
    ents = {str(x).strip() for x in (present_entities or []) if str(x).strip()}
    flags = {str(x).strip() for x in (world_flags or set()) if str(x).strip()}
    tokens = ents | flags | ({loc} if loc else set())
    if not tokens:
        return []

    hits: list[tuple[int, dict[str, Any]]] = []
    for e in _resolve_worldbook_entries(state, session_id=sid):
        if e.get("must_read"):
            continue
        score = 0
        loc_hooks = set(e.get("hint_on_inspect_locations") or [])
        t_tags = set(e.get("trigger_tags") or [])
        f_hooks = set(e.get("hint_on_flags") or []) | set(e.get("reveal_on_flags") or [])
        if loc and loc in loc_hooks:
            score += 4
        if tokens & t_tags:
            score += 3
        if flags & f_hooks:
            score += 4
        if loc and loc in set(e.get("tags") or []):
            score += 2
        if score <= 0:
            continue
        ustg = get_worldbook_unlock_stage(e, state)
        # 已完全对玩家开放且无额外钩子的普通词条轻降权；未完全揭晓的机密词条优先提醒导演留意
        if ustg in ("locked", "hint"):
            score += 1
        hits.append((
            score,
            {
                "id": e["id"],
                "title": e["title"],
                "unlock_stage": ustg,
                **({"director_trigger": e["director_trigger"]} if e.get("director_trigger") and ustg != "open" else {}),
            },
        ))

    hits.sort(key=lambda x: (-x[0], x[1]["id"]))
    return [item for _, item in hits[:max(1, int(max_hits))]]


def list_world_lore(
    state: dict[str, Any],
    session_id: str | None = None,
    include_director_secrets: bool = True,
    query: str | None = None,
) -> dict[str, Any]:
    """
    按「当前档案 > 当前世界观 > 总世界观」与当前情报权限返回轻量目录（不含正文）：
    - entries：对玩家可见的 open / hint / revealed 词条；
    - director_secret_entries（仅 include_director_secrets=True 时返回）：尚未对玩家开放的 locked 机密索引（仅含触发时机提示）；
    - query（可选）：按关键词过滤目录（visible 可匹配当前已解锁层正文，locked 仅匹配元数据与触发提示，绝不泄露未解锁真相）。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    q = str(query or "").strip().lower()
    visible: list[dict[str, Any]] = []
    secrets: list[dict[str, Any]] = []
    total_v = 0
    total_s = 0
    for e in _resolve_worldbook_entries(state, session_id=sid):
        ustg = get_worldbook_unlock_stage(e, state)
        if ustg == "locked":
            total_s += 1
            if include_director_secrets:
                if q:
                    hay_s = " ".join([
                        str(e.get("id") or ""),
                        str(e.get("title") or ""),
                        " ".join(str(t) for t in (e.get("tags") or [])),
                        str(e.get("director_trigger") or ""),
                    ]).lower()
                    if q not in hay_s:
                        continue
                secrets.append({
                    "id": e["id"],
                    "title": e["title"],
                    "tags": e["tags"],
                    "visibility": e["visibility"],
                    "unlock_stage": "locked",
                    "director_trigger": e.get("director_trigger") or "",
                    "source": e["source"],
                    "resolved_from": e["resolved_from"],
                })
            continue
        total_v += 1
        if q:
            meta_hay = " ".join([
                str(e.get("id") or ""),
                str(e.get("title") or ""),
                " ".join(str(t) for t in (e.get("tags") or [])),
            ]).lower()
            matched = q in meta_hay
            if not matched:
                md_path: Path = e["_md_path"]
                if md_path.is_file():
                    raw_txt = md_path.read_text(encoding="utf-8", errors="ignore")
                    if ustg in ("open", "revealed"):
                        vis_txt = raw_txt
                    else:
                        vis_txt, _ = _extract_worldbook_stage_content(raw_txt, ustg)
                    matched = q in vis_txt.lower()
            if not matched:
                continue
        visible.append({
            "id": e["id"],
            "title": e["title"],
            "tags": e["tags"],
            "must_read": e["must_read"],
            "visibility": e["visibility"],
            "unlock_stage": ustg,
            "source": e["source"],
            "resolved_from": e["resolved_from"],
            "status": e["status"],
        })
    out: dict[str, Any] = {
        "ok": True,
        "session_id": sid,
        "visibility": state.get("worldbook_visibility", "mage_common"),
        "entries": visible,
    }
    if q:
        out["query"] = str(query).strip()
        out["total_before_filter"] = {
            "entries": total_v,
            "director_secret_entries": total_s,
        }
    if include_director_secrets:
        out["director_secret_entries"] = secrets
    return out


def get_world_lore(
    topic_id: str,
    state: dict[str, Any],
    session_id: str | None = None,
    director_secret: bool = False,
    reason: str = "",
) -> dict[str, Any]:
    """
    按「当前档案 > 当前世界观 > 总世界观」读取单条世界书（支持方案 A 导演暗面调阅 + 两段式渐进揭示）：
    - open：正常返回全文；
    - locked / hint / revealed：
      * 若 director_secret=True：返回全文并附带 player_knowledge_stage 与 spoiler_guard 强警示（绝不自动解锁给玩家）；
      * 若 director_secret=False：locked 硬拒；hint 仅返回征兆层并标 has_more=True；revealed 返回全文。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    entries = _resolve_worldbook_entries(state, session_id=sid)
    if not entries:
        return {"ok": False, "error": f"WORLDBOOK_NOT_INITIALIZED:{sid}"}

    entry = next((e for e in entries if e["id"] == topic_id), None)
    if entry is None:
        return {"ok": False, "error": f"WORLDBOOK_TOPIC_NOT_FOUND:{topic_id}"}

    ustg = get_worldbook_unlock_stage(entry, state)
    md_path: Path = entry["_md_path"]
    raw_content = md_path.read_text(encoding="utf-8") if md_path.is_file() else ""

    if ustg == "open":
        return {
            "ok": True,
            "session_id": sid,
            "topic_id": topic_id,
            "title": entry["title"],
            "source": entry["source"],
            "resolved_from": entry["resolved_from"],
            "visibility": entry["visibility"],
            "unlock_stage": "open",
            "has_more": False,
            "status": entry["status"],
            "tags": entry["tags"],
            "content": raw_content,
        }

    if director_secret:
        resp: dict[str, Any] = {
            "ok": True,
            "session_id": sid,
            "topic_id": topic_id,
            "title": entry["title"],
            "source": entry["source"],
            "resolved_from": entry["resolved_from"],
            "visibility": entry["visibility"],
            "unlock_stage": ustg,
            "player_knowledge_stage": ustg,
            "director_secret_access": True,
            "director_access_reason": str(reason or "").strip(),
            "has_more": ustg != "revealed",
            "status": entry["status"],
            "tags": entry["tags"],
            "content": raw_content,
        }
        if ustg != "revealed":
            resp["spoiler_guard"] = (
                f"【导演暗面查阅 · 防剧透红线】玩家对本词条的当前认知阶段为 `{ustg}`。"
                "以下内容仅供裁决幕后机制、埋伏笔与核对事实真伪，**严禁在旁白或不知情角色台词中提前泄露未揭示专有名词与核心真相**！"
                "仅当剧情中已合理目睹征兆或查明真相时，方可在 commit_turn.events[] 中附带 "
                f"`{{\"type\": \"unlock_worldbook\", \"topic_id\": \"{topic_id}\", \"stage\": \"hint\" 或 \"revealed\", \"reason\": \"...\"}}` 解锁给玩家用语辞典。"
            )
        return resp

    if ustg == "locked":
        return {
            "ok": False,
            "error": "WORLDBOOK_FOG_LOCKED",
            "topic_id": topic_id,
            "unlock_stage": "locked",
            "director_trigger": entry.get("director_trigger") or "",
            "message": "该机密词条尚未向玩家解锁；若为裁决幕后机制请显式传入 director_secret=True 并严守防剧透红线。",
        }

    sliced_content, has_more = _extract_worldbook_stage_content(raw_content, ustg)
    return {
        "ok": True,
        "session_id": sid,
        "topic_id": topic_id,
        "title": entry["title"],
        "source": entry["source"],
        "resolved_from": entry["resolved_from"],
        "visibility": entry["visibility"],
        "unlock_stage": ustg,
        "has_more": has_more,
        "status": entry["status"],
        "tags": entry["tags"],
        "content": sliced_content,
    }


def get_must_read_world_lore(
    state: dict[str, Any],
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    一次性返回当前权限内全部 must_read=True 的蓝灯公理正文 + 玩家可见目录 + 导演机密轻索引（无正文），
    供开局与 resume_session 换窗第 1 拍静默注入（严格遵守三级优先级与方案 A 信息迷雾）。
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    must_read_items: list[dict[str, Any]] = []
    optional_catalog: list[dict[str, Any]] = []
    director_secret_index: list[dict[str, Any]] = []

    for e in _resolve_worldbook_entries(state, session_id=sid):
        ustg = get_worldbook_unlock_stage(e, state)
        if ustg == "locked":
            director_secret_index.append({
                "id": e["id"],
                "title": e["title"],
                "unlock_stage": "locked",
                "director_trigger": e.get("director_trigger") or "",
            })
            continue
        if e["must_read"] and ustg == "open":
            md_path: Path = e["_md_path"]
            must_read_items.append({
                "id": e["id"],
                "title": e["title"],
                "resolved_from": e["resolved_from"],
                "content": md_path.read_text(encoding="utf-8") if md_path.is_file() else "",
            })
        else:
            optional_catalog.append({
                "id": e["id"],
                "title": e["title"],
                "tags": e["tags"],
                "visibility": e["visibility"],
                "unlock_stage": ustg,
            })

    return {
        "must_read": must_read_items,
        "catalog": optional_catalog,
        "director_secret_index": director_secret_index,
    }


def load_session_timeline(session_id: str = DEFAULT_SESSION_ID) -> dict[str, Any]:
    """读取局内物化后的时间轴事件表与角色默认活动系数。"""
    tl_file = get_session_dir(session_id) / "timeline_events.json"
    if not tl_file.is_file():
        return {"scenario_id": "", "activity_weights": {}, "events": []}
    return json.loads(tl_file.read_text(encoding="utf-8"))
