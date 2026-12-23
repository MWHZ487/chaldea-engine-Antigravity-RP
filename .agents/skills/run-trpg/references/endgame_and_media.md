# 终局收束、幕间审计、名场面 CG 与字段速查（按需读取）

仅在触发终局收束、幕间成就审计、生图 CG、非 Fate 王牌技能演出，或需要核对黑盒字段含义时读取本文件。

## 1. 终局收束与结团提案
- 在 `LOOSE` / `SANDBOX` 模式下顺着玩家的蝴蝶效应大胆推进原创支线，不要为了凑原作节点强行把玩家拉回老路。
- 当 `commit_turn` 返回 `ending_signal_hint`，或任何自洽的原创终局/个人线自然收束完毕时，先正常写完后日谈/终幕演出，再调用 `propose_ending(ending_type, ending_title, summary_preview, ending_badge, ending_subtitle)`——**AI 没有单方面结团的权力**，该工具只向玩家弹出「结团 · 进入幕间 / 不结团 · 继续扮演」选择，最终决定权 100% 归玩家。
- **无限原创结局**：若结局不属于常规胜负或 BE，可使用 `ending_type: "SPECIAL_END"` 并自定义 `ending_badge`（如 `ELOPEMENT END` / `BANQUET END`）与 `ending_subtitle`（如 `特异结局 · 逃离圣杯的二人世界`）。

## 2. 幕间摘要成就审计
- 仅在收到玩家确认结团的审计指令后调用 `get_interlude_audit_pack()`。
- 严格依据阶段大总结、单幕摘要与 `campaign_stats`，**仅从 `candidate_achievements` 提供的 ID 中**勾选真正达成的条目（宁缺毋滥，禁编造 ID），为每条写一句贴合本局经历的 `unlock_note`，并创作 1 枚本局专属灵基铭牌 `custom_epitaph: {"title": "...", "desc": "..."}`。
- 随后一次性调用 `archive_campaign(ending_type, ending_title, final_summary, fgo_tags, matched_achievements, custom_epitaph, ending_badge, ending_subtitle)` 落盘并切入三段式幕间界面。
- **正篇成就静默铁律**：`phase === "ACTIVE"` 期间，**严禁在正文、对白或左栏回执里提及任何成就系统、成就名称或解锁条件**。

## 3. 名场面生图（宿主原生模型生图，禁走本地 ComfyUI/Krea2）
- 一律使用当前模型宿主自带的原生生图能力（如 Antigravity 的 `image-generator` 子代理 / Nano Banana、GPT Image 等），**严禁在跑团中改调本地 ComfyUI / Krea2 / `ai-image-studio` 离线脚本**。
- **随回合触发**：任意高光/氛围/情感/宝具/战损瞬间，直接在 `commit_turn` 附带 `cg_request`（`cg_id / characters / location_id` 均可省，Python 自动补齐 4 层防穿帮提示词），拿到 `cg_job` 后左栏先输出 1 行 `receipt` 并异步调宿主生图 → `publish_cg(...)`。
- **随时按需触发**：玩家随口要求「画张 CG / 把这一幕画出来」时，无需推进回合，直接调用 `request_cg(...)` 取回 `cg_job` → 调宿主原生生图 → `publish_cg(...)`。
- **无生图能力 / 关闭开关静默跳过**：若 `state_snapshot.gameplay_config.cg_enabled === false`，不要提交 `cg_request` 或调用 `request_cg`；即使开关开启，若当前宿主或模型不具备生图能力、无额度或生图失败，**直接静默跳过 `publish_cg`**，严禁报错、输出伪造图片链接或中断跑团叙事。

## 4. 非 Fate 世界观王牌技能演出
- 《月姬 / 月姬 R / 空之境界 / 魔法使之夜》角色释放魔眼、第五魔法、童话魔术、原理血戒、空想具现等王牌技能时，同样先调用 `resolve_clash(..., tactic="np_release")` 解锁 `available_vfx` 中对应的专属特效 ID，再挂入 `events[].vfx_cue`。
- 专属 `support` 宝具（如 `artoria_avalon` / `mash_lord_camelot` / `merlin_garden_of_avalon` / `emiya_rho_aias`）可在交锋或独立守护演出时触发，且必须归属本场交锋双方或在场存活角色。

## 5. 黑盒返回字段速查
| 字段 / 概念 | 含义与导演用法 |
| :--- | :--- |
| `war_roster` / `slot_locks` | 全战场主从编制真值。`DISPLACED` 角色本局无从者无令咒，严禁私自补回；`REASSIGNED` 属暗箱改召，揭晓前严守真名迷雾；`PROXY_MASTER` 为伪臣之书代行者。 |
| `surface_facts` / `deep_facts` | `surface` 是肉眼与五感可见异样（自然写进场景并附 `reveal_fact` 转冷）；`deep` 属魔术/深层真相，**仅在玩家主动探查并调用 `inspect_scene` 后才可描写**。 |
| `prep_foreshadow` | 敌方 4~8 小时后的行动前兆线索（尚未爆发），玩家若赶去撞破或破坏阵眼即可截胡。 |
| `active_ties_triggers` | 当前同场角色命中的宿敌/旧识/雷区反应钩子，据此演出自然情绪波动或失态，不要机械复述词条。 |
| `motivation_profile` | 角色个人空间档案：`long_term_goal` 只读防 OOC，`dynamic_goal` 是当前阶段目标，`likes/dislikes/master_stance` 驱动日常交互与 `bond_shift`，高羁绊 `rewrite_hint` 由黑盒按阶段自动解锁。 |
| `divergence_band` / `counter_force_active` | 世界线偏离档位（收束 / 偏离 / 特异化 / 剪定警戒）与绝望模式抑止力状态；只体现在氛围与危机紧迫感中。 |
| `survival_intervention` / `death_verdict` | 战报带 `survival_intervention` 时必须按 `hook` 写重伤脱险（走 `somatic_update`），不写死也不写无伤；只有 `death_verdict: true` 才能写角色死亡。 |
