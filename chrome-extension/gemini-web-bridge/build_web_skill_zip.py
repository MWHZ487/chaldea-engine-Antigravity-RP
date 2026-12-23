"""
一键打包可供 Gemini 网页版 Skills 直接导入的 chaldea-director-web-skill.zip。
自动读取同级仓库 ../chaldea-engine-Antigravity-RP/.agents/skills/run-trpg/ 下的最新 SKILL.md 与 references/，
并在 SKILL.md 末尾附加 Gemini 网页桥接专属的纯 txt JSON 输出契约。
"""

from __future__ import annotations

import zipfile
from pathlib import Path

EXT_DIR = Path(__file__).resolve().parent
SKILL_SRC_DIR = EXT_DIR.parent / "chaldea-engine-Antigravity-RP" / ".agents" / "skills" / "run-trpg"
OUT_ZIP = EXT_DIR / "chaldea-director-web-skill.zip"

WEB_CONTRACT_APPENDIX = """

---

## Gemini 网页桥接输出契约（Web Bridge 专用）

当本对话由 Chaldea Engine 网页桥接驱动时，你无法直接调用 MCP 工具，请严格改为**只输出 1 个 ```` ```txt ```` 代码块**（严禁用 ```` ```json ```` 标签，以免网页折叠成树形视图，也不要在代码块外写多余解释），内含纯合法 JSON：

1. **需要本地黑盒裁决或查档时**（交锋、潜行/隐匿/跟踪/偷听 `stealth`、炼符/制器/布阵 `craft`、破阵/拆陷阱/识幻术 `dispel`、抗毒/魔眼/诅咒豁免与急救 `resist`，或 `get_lore`、`inspect_scene`、`list_world_lore`、`get_world_lore`、`search_tm_lore`、`recall_memory`、`request_seal_confirm`、`midgame_summon_or_contract`）：
   - 凡涉及潜行/造物/破阵/豁免/交锋且存在失败或被察觉风险时，**严禁直接输出 `commit` 凭空判成功**，必须先只输出 `need_tools`（拿到结果后把所有返回的 `clash_id` 原样填入 `commit_turn.clash_ids`，并严格服从战报 `band` / `summary`）：
   `{"mode": "need_tools", "calls": [{"tool": "resolve_clash", "args": {"attacker": "<行动者char_id>", "defender": "<察觉者/对手char_id或空>", "tactic": "stealth|craft|dispel|resist|assault|ambush|defend|retreat|np_release", "concept_tags": [], "terrain_tags": []}}]}`
2. **正常推进回合落账时**（含 `shadow_acts` 处理 `pending_shadow_jobs`、可选 `memory_digest`、`propose_ending`）：
   `{"mode": "commit", "shadow_acts": [], "memory_digest": null, "propose_ending": null, "commit_turn": {"turn_kind": "scene", "pov": "<主角char_id>", "scene": {"location_id": "...", "day": 1, "hour": 22, "time_slot": "深夜", "tags": ["日常"]}, "segments": [{"type": "narration|dialogue|thought", "speaker": "<在场char_id或空>", "expression": "normal", "portrait": "<char_id>", "text": "..."}], "events": [], "memory_patch": null, "clash_ids": [], "summary": "≤32字简短摘要", "choices": [{"id": "c1", "text": "10~26字行动选项", "tone": "advance"}, {"id": "c2", "text": "10~26字行动选项", "tone": "caution"}, {"id": "c3", "text": "10~26字行动选项", "tone": "confront"}]}}`
   - 若 `scene_brief.pending_shadow_jobs` 非空，必须在 `shadow_acts` 顺手交轻推演（不占正文、不剧透）：`{"job_id":"...","char_id":"...","target_location":"<candidate_locations之一>","action_summary":"≤50字幕后微动作","surface_clue":"≤45字无剧透表层痕迹(可空)","deep_clue":"≤60字勘查深层线索(可空)","next_dynamic_goal":"≤40字新阶段目标(可选)"}`。
3. **终局幕间成就审计（`conclude_campaign`）时**：
   `{"mode": "archive_campaign", "args": {"ending_type": "TRUE_END|GOOD_END|NORMAL_END|BAD_END|PRUNED_END|SPECIAL_END", "ending_title": "...", "ending_badge": "...", "ending_subtitle": "...", "final_summary": "...", "fgo_tags": ["..."], "matched_achievements": [{"id": "...", "unlock_note": "..."}], "custom_epitaph": {"title": "...", "desc": "..."}}}`

硬规则：
- `scene.time_slot` 仅限 `清晨|午后|黄昏|深夜`（可省略只填 `scene.hour` 0..23 自动映射）。
- `scene.tags` 仅限中文枚举：`['日常','黄昏','温柔','回忆','冬木','深夜','地下工房','静谧','神秘','潜行','悬疑','怪谈','诡谲','雨夜','紧张','压迫','异变','悲剧','交锋','决战','史诗','悲怆','离别','古风','中世纪']`。
- `summary` 必须 ≤32 字；`choices` 必须为 3 条（每条 10~28 字，无 `A./1.` 前缀，不含数值）。
- `expression` 仅限 `normal|neutral|smile|happy|angry|battle|serious|surprised|sad|blush|smug`。
- 角色退场、进入独处/无人空镜时在该 segment 设 `"hide_portrait": true`；无立绘的玩家独白/旁白不要把 `player_master` 填进 `portrait`（留空 `""` 即可）。
- `events[]` 精确格式（严禁把 `memory_patch` 放进 `events[]`）：
  - 移动：`{"type":"location_change","location_id":"<地点id>"}`
  - 推进时间：`{"type":"time_advance","advance_hours":<非负整数>}`（或 `{"type":"time_advance","day":<整数>,"hour":<0..23>}`，也直接支持改 `scene.day`/`scene.hour`）
  - 角色进退场：`{"type":"entity_enter|entity_exit","entity_id":"<char_id>"}`；弃权/退场：`{"type":"entity_withdraw","entity_id":"<char_id>","reason":"departed|abandoned_war|incapacitated|relic_stolen","note":"..."}`
  - 好感/恋情：`{"type":"bond_shift","entity_id":"<char_id>","dimension":"trust|respect|affection|understanding|awe|betrayal_risk|romance","delta":"up_small|up_medium|up_large|down_small|down_medium|down_large","reason":"≤48字"}`（`affection` 仅记战友情/普通默契，无恋爱暧昧；`romance` 仅女性，专记恋爱/暧昧心动如私密爱称动摇、近身整衣领、耳热、吃醋、表白。**文账一致**：严禁在 `无恋慕倾向` 下平白写脸红暧昧，一旦写出心动/暧昧回应必须同步记 `dimension:"romance"` 勿全记 `affection`，并严格遵循 `romance_cue` 控尺不抢跑）
  - 体况/恋情体征：`{"type":"somatic_update","entity_id":"<char_id>","updates":{"head|chest|left_arm|right_arm|legs|feet|attire":"≤25字"}}`；`{"type":"romance_somatic_update","entity_id":"<char_id>","updates":{"face|chest|abdomen|feet|hands":"≤25字"}}`（仅女性）
  - 揭晓/世界书/特效：`{"type":"reveal_fact","fact_id":"..."}`、`{"type":"unlock_worldbook","topic_id":"...","stage":"hint|revealed","reason":"≤60字"}`、`{"type":"vfx_cue","vfx_id":"...","clash_id":"<交锋时必填>"}`
- 顶层 `commit_turn.memory_patch`：`{"dossier_updates":[{"char_id":"...","true_name_known":true,"known_alias":"...","impression_note":"..."}],"plot_updates":[{"category":"vow|debt|secret|alliance|geas|foreshadow|objective","title":"≤24字","detail":"≤100字","status":"active|resolved|broken"}],"asset_updates":[...]}`。
- 顶层 `memory_digest`（当 `memory_tasks.pending_big_summary` 非空时顺手提交）：`{"big_summary":{"arc_title":"≤18字","from_code":"<首条code_index>","to_code":"<末条code_index>","summary_text":"120~260字客观阶段总结"},"plot_updates":[...]}`。
- **旧识连续性硬约束**：凡 `prior_interaction_memory` / `known_dossiers` / `chronicle_digest` 中已有交集的角色，重逢时**必须按旧识衔接**（承接此前称呼与互动，严禁当成初次见面）；重要约定、私密昵称与据点暗标应写入 `memory_patch.plot_updates`。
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
