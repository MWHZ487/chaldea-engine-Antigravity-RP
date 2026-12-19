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
SCENARIOS_DIR = LORE_DIR / "scenarios"
LOCATIONS_FILE = LORE_DIR / "locations.json"

STAGE_HEADERS = ("阶段一", "阶段二", "阶段三", "阶段四", "阶段五")
OVERRIDE_HEADER = "特殊覆写：高背叛风险"


def load_locations(scenario_id: str | None = None) -> dict[str, dict[str, Any]]:
    """读取地点注册表，返回 {location_id: info}。"""
    if not LOCATIONS_FILE.is_file():
        return {}
    raw = json.loads(LOCATIONS_FILE.read_text(encoding="utf-8"))
    scenarios = raw.get("scenarios", {})
    sid = scenario_id or raw.get("default_scenario", "fsn_fuyuki")
    items = scenarios.get(sid, [])
    return {item["id"]: item for item in items}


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


def list_summon_candidates(
    class_name: str | None = None,
    exclude_char_ids: set[str] | None = None,
    exclude_hero_roots: set[str] | None = None,
    require_ready: bool = False,
) -> list[dict[str, Any]]:
    """从全局 characters/ 筛选可用于常规召唤/顶替召唤的候补从者（过滤 summonable: false）。"""
    exclude_ids = exclude_char_ids or set()
    exclude_roots = exclude_hero_roots or set()
    target_cls = class_name.strip().lower() if class_name else None
    results: list[dict[str, Any]] = []

    if not GLOBAL_CHARS_DIR.is_dir():
        return results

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
        if target_cls and p_cls != target_cls:
            continue
        results.append({
            "id": prof.get("id", p.name),
            "hero_root": prof.get("hero_root", p.name),
            "true_name": prof.get("true_name", p.name),
            "class_name": prof.get("class_name"),
            "tier": prof.get("tier", 3),
            "status": prof.get("status", "ready"),
        })
    return results


def pick_random_replacement_servant(
    class_name: str,
    exclude_char_ids: set[str] | None = None,
    exclude_hero_roots: set[str] | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any] | None:
    """随机抽取一名可召唤且不撞灵基的顶替从者。"""
    candidates = list_summon_candidates(
        class_name=class_name,
        exclude_char_ids=exclude_char_ids,
        exclude_hero_roots=exclude_hero_roots,
    )
    if not candidates:
        return None
    picker = rng or random
    return picker.choice(candidates)


# ==================== 局内独立档案物化（Session Materialization） ====================

def materialize_session_cast(
    scenario_id: str,
    base_cast_ids: list[str],
    replaced_slots: dict[str, str] | None = None,
    extra_summons: list[str] | None = None,
    session_id: str = DEFAULT_SESSION_ID,
    reset_existing: bool = True,
    allow_global_fallback: bool = False,
) -> dict[str, Any]:
    """
    将本局实际出场的全部角色复制到 data/sessions/{session_id}/characters/：
    - replaced_slots: { "被顶替掉的原角色id": "新召唤顶替角色id" }
      原角色会被直接移出本局档案，绝不拷入！
    - 优先级：scenarios/{scenario_id}/characters/{cid} > characters/{cid}
    - 若存在 scenarios/{scenario_id}/overrides/{cid}.json，合并到局内副本 profile.json
    """
    replaced = replaced_slots or {}
    dropped_ids = set(replaced.keys())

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
        resolved = resolve_char_source(
            cid,
            scenario_id=scenario_id,
            allow_global=is_fgo or bool(is_summon_addition) or allow_global_fallback,
        )
        if resolved is None:
            errors.append(f"CHAR_NOT_FOUND:{cid}")
            continue

        src_dir, source_tag = resolved
        prof = json.loads((src_dir / "profile.json").read_text(encoding="utf-8"))

        # 校验从者 hero_root 与职阶唯一性（人类/非从者 class_name=None 不占槽位）
        cls = prof.get("class_name")
        hroot = prof.get("hero_root", cid)
        if cls:
            if hroot in used_hero_roots:
                errors.append(f"HERO_ROOT_COLLISION:{cid}:{hroot}")
                continue
            used_hero_roots.add(hroot)
            used_classes.add(str(cls))

        dst_dir = session_chars_dir / cid
        shutil.copytree(src_dir, dst_dir, dirs_exist_ok=True)

        # 应用剧本覆盖补丁到局内副本（绝不改动静态源文件）
        override_applied = False
        ov_file = overrides_dir / f"{cid}.json"
        if ov_file.is_file():
            ov_patch = json.loads(ov_file.read_text(encoding="utf-8"))
            prof.update(ov_patch)
            atomic_write_json(dst_dir / "profile.json", prof)
            override_applied = True

        manifest_entries[cid] = {
            "source": source_tag,
            "class_name": cls,
            "hero_root": hroot,
            "override_applied": override_applied,
        }

    manifest = {
        "session_id": session_id,
        "scenario_id": scenario_id,
        "dropped_originals": sorted(dropped_ids),
        "replaced_slots": replaced,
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
) -> dict[str, Any]:
    """
    扫描角色 facets/*.md：
    - 单侧面自动直选（auto_selected=True）
    - 多侧面仅返回 `## 人格底色与记忆范围` 前 2 行菜单
    """
    session_chars_dir = get_session_dir(session_id) / "characters"
    result: dict[str, Any] = {}

    for cid in char_ids:
        target_dir: Path | None = None
        if prefer_session and _is_valid_char_dir(session_chars_dir / cid):
            target_dir = session_chars_dir / cid
        else:
            resolved = resolve_char_source(cid, scenario_id=scenario_id, allow_global=True)
            target_dir = resolved[0] if resolved else None

        if target_dir is None:
            result[cid] = {"error": "CHAR_NOT_FOUND"}
            continue

        facets_dir = target_dir / "facets"
        md_files = sorted(facets_dir.glob("*.md")) if facets_dir.is_dir() else []
        if not md_files:
            result[cid] = {"error": "NO_FACETS"}
            continue

        if len(md_files) == 1:
            fid = md_files[0].stem
            result[cid] = {
                "auto_selected": True,
                "facet_id": fid,
                "options": [{"facet_id": fid, "preview": _extract_facet_preview(md_files[0])}],
            }
        else:
            result[cid] = {
                "auto_selected": False,
                "options": [
                    {"facet_id": f.stem, "preview": _extract_facet_preview(f)}
                    for f in md_files
                ],
            }
    return result


# ==================== get_lore 四步固定组装（只读局内物化档案） ====================

def _bond_stage_index(bond_entry: dict[str, Any] | int | None) -> int:
    """将 0-5 整数等级或 5 维感情字典映射为阶段索引 0..4（对应 阶段一..阶段五）。"""
    if isinstance(bond_entry, int):
        lvl = max(0, min(5, bond_entry))
        return 0 if lvl <= 1 else lvl - 1
    if isinstance(bond_entry, dict):
        dims = [float(bond_entry.get(k, 0)) for k in ("trust", "respect", "affection", "understanding", "awe")]
        avg = sum(dims) / len(dims)
        if avg < 20:
            return 0
        if avg < 40:
            return 1
        if avg < 60:
            return 2
        if avg < 80:
            return 3
        return 4
    return 0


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


def get_lore(
    char_id: str,
    state: dict[str, Any],
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    严格按 4 步优先级组装角色上下文（只读局内物化档案）：
    1. state.json（最高优先级）
    2. 局内激活的 facets/{facet}.md（按 bonds 切片）
    3. 局内 lore.md
    4. 局内 profile.json
    """
    sid = session_id or state.get("session_id") or DEFAULT_SESSION_ID
    char_dir = get_session_dir(sid) / "characters" / char_id
    if not _is_valid_char_dir(char_dir):
        return {"ok": False, "error": f"SESSION_CHAR_NOT_FOUND:{char_id}"}

    prof = json.loads((char_dir / "profile.json").read_text(encoding="utf-8"))
    lore_text = (char_dir / "lore.md").read_text(encoding="utf-8") if (char_dir / "lore.md").is_file() else ""

    active_facet = (state.get("active_facets") or {}).get(char_id)
    if not active_facet:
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

    return {
        "ok": True,
        "char_id": char_id,
        "session_id": sid,
        # 1. state.json（最高优先级）
        "state_facts": {
            "alive_status": alive_status,
            "active_facet": active_facet,
            "bonds": bond_entry,
            "body_status": (state.get("body_status") or {}).get(char_id, {}),
        },
        # 2. 激活侧面（按当前羁绊切片）
        "facet_slice": facet_slice,
        # 3. 通用背景
        "lore": lore_text,
        # 4. 只读硬属性
        "profile": prof,
    }
