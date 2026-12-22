# NPC 幕后独立档案写作法（shadow_npc_craft）

供 `run-trpg` 在处理 `pending_shadow_jobs`（`commit_shadow_act`）及复杂暗箱多方博弈时参考。
> 平时不占常驻上下文；一旦 `get_scene_brief()` 返回暗箱工单，Python 会把精简版 `craft_protocol` 直接内嵌进每个工单。

## 1. 定位区分：正文 ADV ≠ 幕后作战卷宗
- **给玩家看的正文（`commit_turn`）**：电影化五感、情绪留白、1200–1800 字。
- **写进 `npc_chronicle/{char_id}.jsonl` 的幕后档案（`commit_shadow_act`）**：该 NPC 私下的**角色视点作战卷宗**，短促、贴身、可供后续回合与换窗 AI 直接无缝接续。

## 2. 五步独立写法

1. **严守局部信息边界（禁止上帝视角）**
   - 推演前只读取该角色自己的局内副本（`data/sessions/{session_id}/characters/{char_id}/`）、`recent_chronicle_notes`（旧行动与旧判断）及工单里明确给出的 `active_ties_triggers`、`active_coalitions` 与 `detected_player_threat`。
   - 只要工单里**没有** `detected_player_threat`，该角色就**完全不知晓**玩家方的超规格实力，绝不可未卜先知地抱团或躲避。

2. **写 `situation_assessment`（局势判断，1~2 句，强烈建议）**
   - 用贴合该角色性格、口吻与执念的视角，记下 TA 此刻对局面/对手/异常威胁的判断与私心。
   - **严禁套用模板**——遇到超规格威胁时，结盟、放风借刀、坐山观虎斗、绕开从者盯死御主、按兵不动或傲慢单挑，**全部由角色本性与眼前筹码自然推导**。

3. **写 `action_summary`（单拍克制微动作，必填）**
   - 每次只往前推一小步：踩点、传信试探、加固阵地、转移据点、盯梢敌方御主、销毁痕迹。
   - 严禁在幕后一步完成长期目标（`long_term_goal`）或擅自处决核心角色。

4. **留脱敏物证（`surface_clue` / `deep_clue`）**
   - `surface_clue` 仅写肉眼与五感可见的物理/魔术异样，**严禁泄露真名、职阶或幕后身份**。
   - `deep_clue` 留给玩家主动勘查（`inspect_scene`）后解锁。

5. **演进动态目标与可选外交落账（`next_dynamic_goal` + `diplomacy_action`）**
   - 若这一拍让该角色改变了下一步打算，更新 `next_dynamic_goal`（`long_term_goal` 严格只读不可改）。
   - 若该角色在暗箱中真的达成了临时停战/结盟、破裂解盟，或故意向第三方放风散播威胁情报，附带可选 `diplomacy_action`：
     - `{"action": "form_coalition", "target_char_id": "...", "note": "临时停战合围的简短原因"}`（**表面临时停战协议，绝非强制和平锁**；仅避免无意义的随机偶发互殴。嗜背叛、算计深或见利忘义的角色完全可以在暗箱里假意配合、趁机下绊，或随时调用 `break_coalition` 反戈一击）
     - `{"action": "break_coalition", "target_char_id": "...", "note": "解盟原因"}`
     - `{"action": "leak_threat_intel", "target_char_id": "...", "note": "向外放出的模糊风声"}`
