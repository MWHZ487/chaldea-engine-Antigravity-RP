"""
Chaldea Engine · V3.0 L3 型月纯设定考据库只读检索引擎（tm_lore_kb.py）

仅供导演 AI 在幕后按需考据（魔术、礼装、专有名词、历史渊源与设定问答），
不直接暴露给玩家前端『用语辞典』，且附带防剧透与跨版本提示。
"""
from __future__ import annotations

import json
import re
import sqlite3
import unicodedata
from pathlib import Path
from typing import Any

DEFAULT_KB_PATH = Path(__file__).resolve().parents[2] / "data" / "tm_lore_kb.sqlite"

_STRIP_RE = re.compile(
    r"[\s·・•\-—–_/'\"“”‘’『』「」《》〈〉()（）\[\]【】〔〕:：,，.。!！?？;；、]+"
)

SCENARIO_WORK_AFFINITY: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "fsn_fuyuki": (("FSN", "FHA", "FZ"), ()),
    "fz_fuyuki": (("FZ", "FSN"), ()),
    "fsr_edo": (("FSR",), ()),
    "fapo_trifas": (("FA",), ()),
    "fsf_snowfield": (("FSF",), ()),
    "fproto_fragments": (("FP",), ()),
    "fproto_1999": (("FP",), ()),
    "el_melloi_rail_zeppelin": (("二世事件簿", "二世冒险", "FSN", "FZ"), ()),
    "tsukihime_misaki": (("月姬",), ("月姬R",)),
    "tsukihime_remake": (("月姬R",), ("月姬",)),
    "knk_mifune": (("空之境界",), ()),
    "mahoyo_misaki": (("魔法使之夜",), ()),
    "fgo_chaldea": (("FGO",), ()),
}

DIRECTOR_GUARD = (
    "【仅限导演幕后考据】严禁直接向玩家泄露未解锁真名、黑幕或原作结局，"
    "也不得用原作剧情覆盖本局黑盒状态与玩家偏离；版本冲突以当前剧本档案为准。"
)


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFKC", str(text or "")).lower()
    return _STRIP_RE.sub("", s)


def _fts_phrase(token: str) -> str:
    clean = str(token or "").replace('"', '""').strip()
    return f'"{clean}"'


def _open_ro(db_path: Path) -> sqlite3.Connection:
    try:
        con = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    except sqlite3.OperationalError:
        con = sqlite3.connect(str(db_path))
    con.row_factory = sqlite3.Row
    return con


def _matches_filters(
    row: sqlite3.Row,
    *,
    work_filter: str | None,
    kind_filter: str | None,
) -> bool:
    if kind_filter and str(row["kind"] or "").lower() != kind_filter:
        return False
    if work_filter:
        rw = str(row["work"] or "").lower()
        rb = str(row["source_book"] or "").lower()
        if work_filter != rw and work_filter not in rw and work_filter not in rb:
            return False
    return True


def _expand_aliases(con: sqlite3.Connection, q_raw: str, q_norm: str) -> list[str]:
    """根据别名表扩展最多 6 个规范词条（优先精确别名命中）。"""
    expanded: list[str] = []
    seen: set[str] = {q_norm}

    def _push(val: str) -> None:
        v = str(val or "").strip()
        vn = _norm(v)
        if not v or not vn or vn in seen:
            return
        seen.add(vn)
        expanded.append(v)

    # 1) 精确命中 alias_norm -> canonical
    for r in con.execute(
        "SELECT canonical FROM aliases WHERE alias_norm = ? LIMIT 10",
        (q_norm,),
    ):
        _push(r["canonical"])
        if len(expanded) >= 6:
            return expanded

    # 2) 若输入较短但精确匹配规范词或别名包含，补充关联词
    raw_stripped = str(q_raw or "").strip()
    if len(q_norm) >= 2 and len(expanded) < 6:
        for r in con.execute(
            "SELECT canonical FROM aliases WHERE alias_raw = ? LIMIT 6",
            (raw_stripped,),
        ):
            _push(r["canonical"])
            if len(expanded) >= 6:
                return expanded

    if len(q_norm) >= 2 and len(expanded) < 4:
        for r in con.execute(
            "SELECT alias_raw FROM aliases WHERE canonical_norm = ? LIMIT 6",
            (q_norm,),
        ):
            _push(r["alias_raw"])
            if len(expanded) >= 6:
                break

    return expanded


def get_kb_stats(db_path: Path | None = None) -> dict[str, Any]:
    p = Path(db_path) if db_path else DEFAULT_KB_PATH
    if not p.is_file():
        return {"ok": False, "error": "TM_LORE_KB_NOT_FOUND"}
    con = _open_ro(p)
    try:
        meta = {r["key"]: r["value"] for r in con.execute("SELECT key, value FROM kb_meta")}
        return {
            "ok": True,
            "path": str(p.name),
            "size_mb": round(p.stat().st_size / 1048576, 2),
            "schema_version": meta.get("schema_version", "1"),
            "entry_count": int(meta.get("entry_count", 0)),
            "alias_count": int(meta.get("alias_count", 0)),
            "kind_counts": json.loads(meta.get("kind_counts") or "{}"),
            "work_counts": json.loads(meta.get("work_counts") or "{}"),
        }
    finally:
        con.close()


def search_tm_lore(
    query: str,
    *,
    scenario_id: str | None = None,
    work: str | None = None,
    kind: str | None = None,
    limit: int = 3,
    max_chars: int = 1200,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """
    混合检索型月纯设定考据库（精确词条 > 子串 > FTS5 trigram > 短词正文回退）。
    返回受限条数与截断长度，并按当前世界线版本加权与标注差异提醒。
    """
    q_raw = str(query or "").strip()
    if not q_raw:
        return {
            "ok": False,
            "error": "EMPTY_QUERY",
            "results": [],
            "director_guard": DIRECTOR_GUARD,
        }

    p = Path(db_path) if db_path else DEFAULT_KB_PATH
    if not p.is_file():
        return {
            "ok": False,
            "error": "TM_LORE_KB_NOT_FOUND",
            "results": [],
            "director_guard": DIRECTOR_GUARD,
        }

    lim = max(1, min(8, int(limit)))
    mchars = max(200, min(3000, int(max_chars)))
    work_filter = str(work or "").strip().lower() or None
    kind_filter = str(kind or "").strip().lower() or None
    preferred_works, demoted_works = SCENARIO_WORK_AFFINITY.get(
        str(scenario_id or "").strip(), ((), ())
    )

    q_norm = _norm(q_raw)
    raw_parts = [x.strip() for x in re.split(r"\s+", q_raw) if x.strip()]
    sub_norms = [_norm(x) for x in raw_parts if len(_norm(x)) >= 2]
    if not q_norm:
        return {
            "ok": True,
            "query": q_raw,
            "expanded_terms": [],
            "results": [],
            "director_guard": DIRECTOR_GUARD,
        }

    con = _open_ro(p)
    try:
        expanded_terms = _expand_aliases(con, q_raw, q_norm)
        # 候选项：entry_id -> (score, row, match_source)
        candidates: dict[int, tuple[float, sqlite3.Row, str]] = {}

        def _consider(row: sqlite3.Row, score: float, src: str) -> None:
            if not _matches_filters(row, work_filter=work_filter, kind_filter=kind_filter):
                return
            eid = int(row["id"])
            prev = candidates.get(eid)
            if prev is None or score > prev[0]:
                candidates[eid] = (score, row, src)

        # Tier 1: 精确词条命中（原词 +100，别名扩展 +85）
        for r in con.execute(
            "SELECT * FROM entries WHERE term_norm = ? LIMIT 40",
            (q_norm,),
        ):
            _consider(r, 100.0, "exact")
        for exp in expanded_terms:
            en = _norm(exp)
            if not en:
                continue
            for r in con.execute(
                "SELECT * FROM entries WHERE term_norm = ? LIMIT 25",
                (en,),
            ):
                _consider(r, 85.0, "alias_exact")

        # Tier 2: 词条前缀/子串命中（len >= 2）
        like_tokens: list[tuple[str, float]] = [(q_norm, 1.0)]
        for sn in sub_norms:
            if sn != q_norm:
                like_tokens.append((sn, 0.85))
        for exp in expanded_terms:
            en = _norm(exp)
            if en and len(en) >= 2 and en != q_norm:
                like_tokens.append((en, 0.8))

        for tok, wgt in like_tokens[:8]:
            if len(tok) < 2:
                continue
            for r in con.execute(
                "SELECT * FROM entries WHERE term_norm LIKE ? LIMIT 40",
                (f"%{tok}%",),
            ):
                tn = str(r["term_norm"] or "")
                base = 65.0 if tn.startswith(tok) else 48.0
                _consider(r, base * wgt, "term_substr")

        # Tier 3: FTS5 trigram 全文检索（每个长度 >= 3 的原始词/扩展词）
        fts_probes: list[tuple[str, float]] = []
        if len(q_raw) >= 3:
            fts_probes.append((q_raw, 1.0))
        for part in raw_parts:
            if len(part) >= 3 and part != q_raw:
                fts_probes.append((part, 0.9))
        for exp in expanded_terms:
            if len(exp) >= 3:
                fts_probes.append((exp, 0.85))

        seen_fts: set[str] = set()
        for probe, wgt in fts_probes[:8]:
            if probe in seen_fts:
                continue
            seen_fts.add(probe)
            try:
                rows = con.execute(
                    """
                    SELECT e.*, bm25(entries_fts, 5.0, 2.0, 1.0, 1.0) AS rank_score
                    FROM entries_fts
                    JOIN entries e ON e.id = entries_fts.rowid
                    WHERE entries_fts MATCH ?
                    ORDER BY rank_score
                    LIMIT 40
                    """,
                    (_fts_phrase(probe),),
                ).fetchall()
            except sqlite3.OperationalError:
                rows = []
            for r in rows:
                bm = float(r["rank_score"] or 0.0)
                # bm25 越小越相关（通常为负数）
                score = (35.0 + min(20.0, max(0.0, -bm))) * wgt
                _consider(r, score, "fts_trigram")

        # Tier 4: 短词（len < 3）候选不足时回退正文 LIKE
        if len(candidates) < lim * 3:
            short_probes = [q_raw] + [p_txt for p_txt in raw_parts if p_txt != q_raw]
            for sp in short_probes[:3]:
                if len(sp) < 2:
                    continue
                for r in con.execute(
                    "SELECT * FROM entries WHERE body LIKE ? LIMIT 40",
                    (f"%{sp}%",),
                ):
                    _consider(r, 22.0, "body_like")

        # 重排：基础分 + 权威度加成 + 剧本作品/版本加权
        ranked: list[tuple[float, sqlite3.Row, str]] = []
        for score, row, src in candidates.values():
            rw = str(row["work"] or "")
            auth = int(row["authority"] or 2)
            adj = score + auth * 4.0
            if rw in preferred_works:
                adj += 18.0
            if rw in demoted_works:
                adj -= 28.0
            ranked.append((adj, row, src))

        ranked.sort(key=lambda x: (-x[0], -int(x[1]["authority"] or 0), len(str(x[1]["body"] or ""))))

        results: list[dict[str, Any]] = []
        seen_uids: set[str] = set()
        for adj, row, src in ranked:
            uid = str(row["entry_uid"])
            if uid in seen_uids:
                continue
            seen_uids.add(uid)
            body = str(row["body"] or "")
            truncated = len(body) > mchars
            out_body = body[:mchars].rstrip() + "…" if truncated else body
            rw = str(row["work"] or "")
            item: dict[str, Any] = {
                "entry_id": uid,
                "term": str(row["term"]),
                "kind": str(row["kind"]),
                "work": rw,
                "source_book": str(row["source_book"]),
                "category": str(row["category"]),
                "match_source": src,
                "score": round(adj, 2),
                "body": out_body,
                "truncated": truncated,
            }
            if row["reading"]:
                item["reading"] = str(row["reading"])
            if rw in demoted_works:
                item["version_note"] = (
                    f"注意：该词条出自「{rw}」，与当前剧本版本可能存在设定差异，请以当前世界线档案为准。"
                )
            results.append(item)
            if len(results) >= lim:
                break

        return {
            "ok": True,
            "query": q_raw,
            "scenario_id": scenario_id or "",
            "expanded_terms": expanded_terms,
            "count": len(results),
            "results": results,
            "director_guard": DIRECTOR_GUARD,
        }
    finally:
        con.close()
