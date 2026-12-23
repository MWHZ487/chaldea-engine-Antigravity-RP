"""
一键打包可供 Gemini 网页版 Skills 直接导入的 chaldea-director-web-skill.zip。
自动读取同级仓库 ../chaldea-engine-Antigravity-RP/.agents/skills/run-trpg/ 下的最新 SKILL.md 与 references/，
并在 SKILL.md 末尾附加 Gemini 网页桥接专属的纯 txt JSON 输出契约。
"""

from __future__ import annotations

import zipfile
from pathlib import Path

EXT_DIR = Path(__file__).resolve().parent
SKILL_SRC_DIR = (EXT_DIR.parents[1] / ".agents" / "skills" / "run-trpg") if (EXT_DIR.parents[1] / ".agents" / "skills" / "run-trpg" / "SKILL.md").is_file() else (EXT_DIR.parent / "chaldea-engine-Antigravity-RP" / ".agents" / "skills" / "run-trpg")
OUT_ZIP = EXT_DIR / "chaldea-director-web-skill.zip"

WEB_CONTRACT_APPENDIX = """

---

## Gemini 网页桥接输出契约（Web Bridge 专用）

当本对话由 Chaldea Engine 网页桥接驱动时，你无法直接调用 MCP 工具，请严格改为**只输出 1 个 ```` ```txt ```` 代码块**（严禁用 ```` ```json ```` 标签，以免网页折叠成树形视图，也不要在代码块外写多余解释），内含纯合法 JSON：

1. **需要本地黑盒裁决或查档时**（`resolve_clash` 含 `stealth / craft / dispel / resist`、`get_lore`、`inspect_scene`、`list_world_lore`、`get_world_lore`、`search_tm_lore`、`recall_memory`、`request_seal_confirm`、`midgame_summon_or_contract`）：
   `{"mode": "need_tools", "calls": [{"tool": "resolve_clash", "args": {...}}]}`
2. **正常推进回合落账时**（可附可选 `shadow_acts`、`memory_digest`、`propose_ending`）：
   `{"mode": "commit", "shadow_acts": [], "memory_digest": null, "propose_ending": null, "commit_turn": {"turn_kind": "scene", "pov": "<主角char_id>", "scene": {"location_id": "...", "time_slot": "...", "tags": ["日常"]}, "segments": [{"type": "narration|dialogue|thought", "speaker": "<在场char_id或空>", "expression": "normal", "portrait": "<char_id>", "text": "..."}], "events": [], "clash_ids": [], "summary": "≤32字简短摘要", "choices": [{"id": "c1", "text": "10~26字行动选项", "tone": "advance"}, {"id": "c2", "text": "10~26字行动选项", "tone": "caution"}, {"id": "c3", "text": "10~26字行动选项", "tone": "confront"}]}}`
3. **终局幕间成就审计（`conclude_campaign`）时**：
   `{"mode": "archive_campaign", "args": {"ending_type": "TRUE_END|GOOD_END|NORMAL_END|BAD_END|PRUNED_END|SPECIAL_END", "ending_title": "...", "ending_badge": "...", "ending_subtitle": "...", "final_summary": "...", "fgo_tags": ["..."], "matched_achievements": [{"id": "...", "unlock_note": "..."}], "custom_epitaph": {"title": "...", "desc": "..."}}}`

硬规则：
- `scene.tags` 仅限中文枚举：`['日常','黄昏','温柔','回忆','冬木','深夜','地下工房','静谧','神秘','潜行','悬疑','怪谈','诡谲','雨夜','紧张','压迫','异变','悲剧','交锋','决战','史诗','悲怆','离别','古风','中世纪']`。
- `summary` 必须 ≤32 字；`choices` 必须为 3 条（每条 10~28 字，无 `A./1.` 前缀，不含数值）。
- `expression` 仅限 `normal|neutral|smile|happy|angry|battle|serious|surprised|sad|blush|smug`。
- 网页桥接模式 `cg_enabled: false`，**严禁输出 `cg_request`**。
- 严格遵循上下文中的 `true_name_known` / `fog_warning`，真名未揭晓前正文与玩家台词绝不可直呼真名或历史称号。
"""


def build_zip() -> Path:
    if not (SKILL_SRC_DIR / "SKILL.md").is_file():
        raise FileNotFoundError(f"未找到源 SKILL.md: {SKILL_SRC_DIR / 'SKILL.md'}")

    skill_text = (SKILL_SRC_DIR / "SKILL.md").read_text(encoding="utf-8")
    merged = skill_text.rstrip() + "\n" + WEB_CONTRACT_APPENDIX

    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("chaldea-director/SKILL.md", merged.encode("utf-8"))
        refs_dir = SKILL_SRC_DIR / "references"
        if refs_dir.is_dir():
            for ref in sorted(refs_dir.glob("*.md")):
                zf.write(ref, arcname=f"chaldea-director/references/{ref.name}")
    return OUT_ZIP


if __name__ == "__main__":
    out = build_zip()
    print(f"BUILT: {out} ({out.stat().st_size} bytes)")
