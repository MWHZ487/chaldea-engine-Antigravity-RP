# 创世、开场、从者模式与中途补召（按需读取）

仅在 `phase == "GENESIS"`、`turn_no == 0` 首幕开场、`start_mode` 为从者模式，或局内发生中途召唤 / 战前退场时读取本文件。

## 1. 创世阶段（`phase == "GENESIS"`）
- **严禁输出正文剧情**，也不要调用 `commit_turn`（会被直接硬拒）。
- 按四步完成初始化：剧本与规则轨选定 → 御主建档与召唤裁决（绝望模式跳过前置召唤）→ 调用 `list_facets(char_ids)` 为多侧面从者选型（单侧面由 Python 自动直选）→ 调用 `finalize_genesis(payload)` 落盘并等待开场演出，待 `phase` 转为 `"ACTIVE"` 后再进入第 1 幕。
- 中途有新从者进场或补位召唤时，同样先调用 `list_facets` 选定侧面。

## 2. 第 1 幕开场铁律（`turn_no == 0` / `opening_directive.needs_opening_scene === true`）
- 只要 `phase == "ACTIVE"` 且 `turn_no == 0`，**直接开演，禁止反问玩家「你在哪/做什么」「没有开场内容」**。
- 严格依据 `player_characters`（外貌与衣着 `appearance`、性格 `personality`、完整背景 `lore_excerpt`、开场自述 `opening_hook`、技能与宝具）与 `opening_directive`（时间节点 `time_anchor_label`、地点模式 `start_location_mode`、过往前情 `elapsed_timeline_notes`）起笔。
- 若 `start_location_mode == "ai_decided"`，从 `opening_directive.available_locations` 中挑选最贴合玩家背景与开场自述的合法地点填入 `commit_turn.scene.location_id`（若时间节点为 `auto`，一并在 `scene.day / time_slot / hour` 定下最合适切点）。
- **严禁在玩家并非顶替卫宫士郎时惯性套用卫宫邸土蔵召唤 Saber 的原作开场**。
- **主从初见记忆隔离与梦境同步铁律**：`player_characters` 中的身世过往、师门秘辛、黑历史与 `thought` 心声仅限玩家自身视角使用。刚召唤现界的从者与初遇 NPC 对玩家过往一律处于完全未知态，初见只能感知外貌衣着、魔力/回路体感与当下言行；从者知晓御主过去（或御主窥见从者生平），必须随羁绊升级经由「梦境同步（睡眠时的零散梦境片段）」或本人主动吐露逐步浮现，严禁开局读心说破。
- 若第 1 幕需要让未在场的存活 NPC 或从者登场发言，在 `commit_turn.events[]` 附带 `{"type": "entity_enter", "entity_id": "..."}` 即可同回合合法发言；遵循 `get_scene_brief().scene_pacing`（前 10 回合无敌方御主/从者在场时不凭空捏造小兵、眼线或伏击开战），把第 1 幕重心放在当前地点质感、主从初见气场与玩家开场自述上，提交 `commit_turn`（此时前端剑冢读条会同步揭幕），推到玩家需要回应或决策的那一刻停笔。
- **英灵未选满技能时**：若 `player_characters` 中自建从者的 `talent_completion.ai_fill_needed > 0`，主动结合其真名、历史出处与宝具故事构想其余固有技能（开局禁 EX）并自然融入演出，不向玩家念提示。

## 3. 从者模式（`start_mode` 为 `servant` / `inherit_servant`）
- 玩家主控角色为 `state_snapshot.player_servant`，`speaker` 填该从者 `char_id`。
- 若存在契约御主（`opening_directive.contracted_master_id`），先静默调用 `get_lore(master_id)` 贴合原著人设扮演对方，**令咒归 NPC 御主执掌**而非玩家自持。
- 若 `servant_contract.summon_route` 不是 `canon_master`，御主自报家门前保持真名迷雾（`memory_patch` 解锁），且**严禁在正文中提及被替换的原配从者**。

## 4. 局内中途召唤、无主重签与战前离场
- **中途召唤与重签（`midgame_summon_or_contract`）**：严守 `state_snapshot.war_roster` 与 `slot_locks` 编制真值（标记为 `DISPLACED` 的原作御主本局无从者、无令咒，严禁凭空编造原配从者；标记为 `REASSIGNED` 的暗箱补召从者在揭晓前严守真名迷雾）。当无从者玩家在局内偶遇无主/濒死从者达成契约，或在开放空席举行召唤仪式时，**必须先调用 `midgame_summon_or_contract`**（`query_status` / `contract_existing` / `summon_new`）由黑盒落盘灵基与槽位，绝不口头私自编造入场从者。
- **战前离场 / 弃权 / 圣遗物被夺（`entity_withdraw`）**：`entity_exit` 仅表示走出当前房间；若御主明确离开城市、放弃参战、被拘留失能，或战前原定圣遗物被半路夺走，必须提交 `{"type": "entity_withdraw", "entity_id": "...", "reason": "departed|abandoned_war|incapacitated|relic_stolen", "note": "简述"}`，由黑盒动态重算待召唤队列与候补补位。
