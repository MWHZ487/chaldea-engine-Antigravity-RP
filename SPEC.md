# Chaldea Engine — 全型月硬核 TRPG 与叙事沙盒引擎设计说明书 (SPEC)

> **版本**：v2.0formal（正式版定稿）  
> **适用仓库**：`chaldea-engine-Antigravity-RP`  
> **核心定位**：基于「Antigravity Agent + 本地 Python 规则黑盒 + 双模式 Web 沉浸舞台」的前后端分离型月跑团引擎，彻底取代传统 SillyTavern 长提示词角色卡模式。

---

## 一、架构总览与设计哲学

### 1. 三层解耦架构

```text
[左栏：Antigravity Agent] ──(MCP 工具: get_scene_brief / resolve_clash / commit_turn 等)──▶ [中层：本地 Python 黑盒]
  · 按需加载 .agents/skills/run-trpg/SKILL.md 导演守则                                        · 维护明牌/暗箱状态与多世界插件规则
  · 平时仅常驻极简 AGENTS.md（入口开关与开发规则）                                            · 执行 8 阶灵格、塔科夫 7 部位、地图拦截与暗箱推进
  · 仅负责叙事演出、角色扮演与概念/词条判读                                                   · lint_engine.py 校验闸门 + 双层迷雾世界书脱敏
                                                                                                    │
                                                                                            (FastAPI + SSE 推流)
                                                                                                    ▼
                                                                                           [右栏：双模式 Web 舞台]
                                                                                             · VN / NVL 双模式无缝切换
                                                                                             · 背景 / 差分立绘 / 随机 BGM / 143 套宝具 VFX
                                                                                             · STATUS / MAP / ARCHIVE / SYSTEM / 幕间结团
```

### 2. 四条工程铁律
1. **数据主权归 Python，叙事主权归 AI**：所有数值、坐标、魔力收支、部位损毁、好感限幅、时间推进与死亡判定均在本地 Python 黑盒完成，AI 无权篡改硬结果。
2. **全程结构化 JSON 驱动**：AI 通过带枚举约束的 MCP 工具传参 → `lint_engine.py` 闸门校验 → Python 结算入库 → 前端只读渲染。绝不从散文正文里用正则“抠”状态。
3. **源头脱敏与信息迷雾**：Python 计算精确数值后仅回传定性战报与态度锚点；`worldbook` 的 `restricted` 词条强制拆分为「征兆层 / 真相层」两段，未解锁前严禁向 AI 与玩家直出真相。
4. **防 OOC 隔离与无剧透开局**：玩家输入仅代表主角言行，禁止替他方角色预设顺从结果；从者/NPC 不得在低羁绊开局直接洞悉玩家隐藏过去，暗线情报按羁绊与梦境阶段逐步揭示。

---

## 二、全型月 8 阶灵格与角色档案底座

彻底废除 FGO 抽卡稀有度（星级），所有从者、魔术师、代行者、死徒与神灵统一纳入 **8 阶型月原典灵格**，并叠加**原作六维（`STR / END / AGI / MANA / LCK / NP`）**、**量化双魔力项**（`mana_cap` 魔力容量、`mana_output` 单回合最大出力）以及**场地 TAG / 特性特攻**联动。

| 阶位代号 | 型月原典定位（中英微标） | 代表人物示例 | 基础灵格分 (`base_power`) | 魔力与现界特征 |
|---|---|---|---|---|
| **Tier 0** | `ORDINARY` / 普通人・见习 | 一般市民、初开回路的御主 | `15` | 极低容量，仅够基础强化或零魔术 |
| **Tier 1** | `MAGUS` / 正规魔术师・退魔者 | 远坂凛、时钟塔常规讲师 | `40` | 依赖魔术礼装与宝石储备，单次爆发可达 T2 |
| **Tier 2** | `APEX HUMAN` / 人类天花板・上位代行者 | 巴泽特、全盛言峰、一般死徒 | `75` | 可借概念武装或魔法与弱势从者周旋 |
| **Tier 3** | `STANDARD SERVANT` / 常规英灵・下位死徒祖 | 咒腕哈桑、美狄亚(白刃)、佐佐木小次郎 | `110` | 标准从者池，高度依赖阵地与地形 |
| **Tier 4** | `TOP SERVANT` / 一流大英灵・死徒二十七祖 | 阿尔托莉雅、库·丘林、赫拉克勒斯、武装西耶尔 | `160` | 攻防一体，自带高阶职阶技能或保命底牌 |
| **Tier 5** | `EXEMPLAR` / 破格英灵・亚神・冠位候补 | 吉尔伽美什、迦尔纳、恩奇都、异闻带摩根 | `230` | 魔力维持费极高，弱御主/低灵脉易触发掉档 (`↓`) |
| **Tier 6** | `DIVINE / GRAND` / 神灵分灵・冠位・兽(幼体) | 冠位山中老人、解放限制的神祖罗穆卢斯 | `340` | 自带独立炉心或星球级供魔，常规魔术难以破防 |
| **Tier 7** | `CHIEF GOD / BEAST` / 主神级・成熟体人类恶 | 全盛机神宙斯、提亚马特、盖提亚 | `520` | 具备权能（Authority），无概念特攻难以撼动 |
| **Tier 8** | `ULTIMATE ONE` / 终极一（TYPE）・星之触觉 | ORT、朱月、Archetype: Earth | `900+` | 脱离地球常识法则，纯数值无法击杀 |

> **现场修正**：本土知名度补正、灵脉/工房供给、场地 TAG 与御主回路质量会在运行时对有效灵格施加升降档（UI 显示 `↑ / ↓`）。

### 角色档案与动机画像（`motivation_profile`）
- **全局与分剧本档案**：全局可召唤角色池存放于 `data/lore/characters/`（非 FGO 衍生/原创补充从者统一自 `No.1000` 起编，当前覆盖至 `No.1018`，避免与 FGO 官方编号冲突）；剧本本土角色存放于 `data/lore/scenarios/<id>/characters/`。
- **结构化心智字段**：所有核心角色遵循 `data/lore/characters/_schema.json`，携带 `grail_wish`（愿望与执念）、`master_stance`（契约立场与背叛红线）、`likes / dislikes`、`special_ties`（特定对象触发反应）、`bond_layers`（1–5 阶段心声面具）、`dream_tiers`（随羁绊解锁的梦境记忆层）与 `fallback_agenda`（脱轨 B 计划）。

---

## 三、TRPG 式动态战斗与塔科夫 7 部位健康系统

实现位于 `engine/server/clash_engine.py` 与 `engine/server/state_store.py`。

### 1. 触发时机与分工（非子代理）
- **平时完全休眠**：日常对话、潜行、侦察不触发战斗计算。
- **开战调用本地工具**：实质冲突时，主 AI 必须先调用 `resolve_clash`（纯本地 Python 确定性掷骰，杜绝放水或偏袒）。
- **分工边界**：
  1. **AI 判概念与词条乘区**：识别双方相性、战术算计、场地与特性词条（如 `[神性特攻]`、`[巨大]`、`[真名看破]`、`[己方工房]`），提交给 Python（单项乘区设硬上限）。
  2. **Python 判硬门槛与态势区间**：校验魔力余额与概念豁免（如 `十二试炼`），计算有效战力比 `R = ECP_A / ECP_B`，落入 5 档态势区间并结算掷骰：

| 有效战力比 `R` | 态势定性 | 实战含义与叙事边界 |
|---|---|---|
| `0.88 ~ 1.14` | `PARITY` / 不分上下 | 拉锯与心理博弈，靠微幅掷骰、破绽与魔力续航分高下 |
| `1.15 ~ 1.45` | `ADVANTAGE` / 略占上风 | 掌握节奏，迫使对方交防御技/后撤，造成部位轻伤或牵制 |
| `1.46 ~ 2.00` | `DOMINANCE` / 明显压制 | 正面硬拼必遭重创或灵核震荡，需宝具对轰、脱身或令咒逆转 |
| `> 2.00` | `OVERWHELMING` / 灵格碾压 | 本质代差，无特定概念豁免/必杀底牌强接直接溃败或撤退失败 |
| 反向对称 | `DISADVANTAGE / CRISIS / CRUSHED` | 同理映射为劣势方视角 |

### 2. 塔科夫式 7 部位躯体/灵基系统
从者与人类共用 7 部位骨架（人类基础耐久远低于从者）：

| 部位键名 (`enum`) | UI 中英微标 | 是否致命 | 归零（黑肢 `BLACKED_OUT`）惩罚 | 溢伤传导倍率 |
|---|---|---|---|---|
| `head` | `HEAD` / 头部（灵核·上） | **直接致死** | 斩首 / 灵核上端粉碎，**当场死亡** | — |
| `thorax` | `THORAX` / 胸腔（灵核·心） | **直接致死** | 心脏贯穿 / 灵核崩毁，**当场死亡** | — |
| `circuits` | `CIRCUITS` / 魔术回路中枢 | 非致命 | 魔力高速泄漏、供魔效率减半、禁用高耗蓝宝具 | `1.5×` |
| `left_arm` / `right_arm` | `L-ARM` / `R-ARM` / 左·右臂 | 非致命 | 无法双手持武/结印/拉弓，攻击态势强制降档 | `0.7×` |
| `left_leg` / `right_leg` | `L-LEG` / `R-LEG` / 左·右腿 | 非致命 | 无法奔跑与常规闪避，撤退检定极难，强行移动反噬 | `1.0×` |

### 3. 四条核心战损与死亡规则
1. **黑肢与溢伤传导**：非致命部位归零后不可自然再生；继续受击时伤害乘以传导倍率均摊至剩余完好部位，震碎 `head` 或 `thorax` 同样致死。
2. **型月化异常词条**：`魔力漏出`、`灵基裂纹`、`不可治愈诅咒`（永久削减 `max_hp` 上限）、`痛觉遮断 / 狂化 / 战斗续行`。
3. **三条硬核致死线（Python 铁面宣判）**：`head`/`thorax` 归零（无未消耗续行/免死/令咒锁血）；因果即死技检定失败；魔力断绝超时或御主阵亡未重签契约。
4. **衣装与立绘联动**：`somatic_status` 同步维护 `attire`（衣装破损状态，低阈值联动战损立绘差分）。

---

## 四、FHA 节点大地图、灵脉争夺与路径拦截

节点数据随剧本存放在 `data/lore/scenarios/<id>/locations_patch.json`，动态调度由 `engine/server/world_sim.py` 执行。

### 1. 节点拓扑与属性
每个剧本配置城市/据点拓扑图，节点包含：
- `neighbors`：相邻通路（形成咽喉要道）；
- `leyline_rank`：灵脉等级（影响供魔回复）；
- `concealment`：隐蔽度（低隐蔽区释放大魔术/宝具推高偏离度并触发掩盖事件）；
- `tags`：场地与地形词条（直接参与战斗特攻与环境乘区）。

### 2. 全城可达 + BFS 路径拦截 + 分兵博弈
- **时间片**：每日分为 4 个时段（清晨 / 午后 / 黄昏 / 深夜），由 Python 维护绝对日/时/时段与零 Token 暗箱推进。
- **拦截机制**：单时间片可前往全城可达节点；`neighbors` 连线用于 **BFS 最短路径拦截检定**，途经敌方警戒结界或蹲点单位将半路触发遭遇战。
- **同行 vs 单飞**：御主同行时隐蔽性下降但魔力稳定且可实时交令咒；从者单飞灵体化高隐蔽，但留守御主面临被偷家风险。
- **无主从者低敌意守点**：无主（Rogue）从者在非灵脉争夺与非防区侵犯状态下不会无端满图游荡或高敌意挑衅，保证城市生态符合型月直觉。

### 3. 三层灵脉归属与职阶特化
节点动态归属分为 **`UNCLAIMED`（无主）→ `CLAIMED`（占领）→ `FORTIFIED`（工房/神殿成型）**：

| 职阶 / 体系 | 地图与灵脉战略特色 |
|---|---|
| **Caster** (`阵地作成`) | 可构筑「神殿级大工房」拔高灵脉利用率，并在己方两座灵脉工房间消耗魔力**灵脉折跃** |
| **Assassin** (`气息遮断`) | 经过敌方占领节点与常规警戒结界自带高豁免，专精潜入斩首御主或破坏炉心 |
| **Rider** (`骑乘`) | 飞行/跨海坐骑可绕过陆路咽喉封锁；支持闪电袭击后迅速转场 |
| **Archer** (`单独行动 / 千里眼`) | 可在相邻节点隔空侦察与狙击；断供后仍可凭单独行动维持战力 |
| **Saber / Lancer** | 高对魔力与白刃硬素质，负责正面强拆工房或守住咽喉节点 |
| **Berserker** | 高维持费逼迫抢占高等级灵脉，以战养战 |
| **教会代行者** (月姬/空境线) | 可对节点施展**「灵脉圣化/净封」**，暂时封死该处灵脉 |

---

## 五、12 世界插件体系、双层世界书与暗箱推演

### 1. 多世界规则插件（`scenario_sdk.py` + `rules.py`）
当前共实装 **12 条可游玩型月世界线**（外加自由沙盒 `custom_sandbox` 与 FGO 占位目录）：
- **圣杯战争系列**：`fsn_fuyuki`（Fate/stay night）、`fz_fuyuki`（Fate/Zero）、`fsr_edo`（Fate/Samurai Remnant）、`fapo_trifas`（Fate/Apocrypha）、`fsf_snowfield`（Fate/strange Fake）、`fproto_fragments`（苍银的碎片）、`fproto_1999`（Prototype 本篇）。
- **非圣杯型月世界**：`el_melloi_rail_zeppelin`（魔眼搜集列车）、`tsukihime_misaki`（旧版月姬）、`tsukihime_remake`（月姬 Remake）、`knk_mifune`（空之境界）、`mahoyo_misaki`（魔法使之夜）。

每个剧本通过 `data/lore/scenarios/<id>/rules.py` 声明专属规则：
- **三模式与多时间锚点**：`STRICT`（原著模式）/ `LOOSE`（半沙盒，支持战前筹备/事件前夜/抢占空席等切入点）/ `SANDBOX`（自由沙盒，可放开 Extra/FGO 池与重复职阶并随时收束结团）。
- **双主角视角**：支持**御主模式**（召唤/契约从者）与**从者模式**（扮演剧本从者，或携带词条属性由对应御主相性召唤）。
- **圣遗物感知席位结算**：区分「截胡原作圣遗物」与「自有圣遗物占席」；保留原著持有者手中的圣遗物并触发多米诺挤出/替代响应；不硬禁日本/东亚本土英灵，冬木 Assassin 哈桑铁律仅作用于无触媒召唤。
- **退场连锁与 `fallback_agenda`**：角色失去原配从者或前置节点破弃后不直接躺平，改按 `fallback_agenda` 与长期目标继续在暗箱推进（如临时同盟 `coalitions` 与替代阴谋）。

### 2. 世界书三权限 × 双层信息迷雾
每条世界书遵循 `data/lore/worldbook/_schema.json`，由 `engine/server/lore_loader.py` 按状态动态注入：
- **三级权限**：`public`（表侧常识）/ `mage_common`（魔术师常识）/ `restricted`（里侧机密）。
- **双层 Markdown 结构**：`restricted` 词条标题本身严禁剧透，正文强制拆分为 `## 征兆与表层传闻` 与 `## 核心真相` 两段。
- **自动解封**：命中 `hint_on_flags` / `hint_on_inspect_locations` 开放征兆层（`hint`），命中 `reveal_on_flags` 后开放真相层（`revealed`）。

### 3. 统一时间轴、惰性显影与偏离度
- **统一时间轴（`worldbook/timeline_events.json`）**：全部收敛为单一 `events` 数组，同时承载固定原作节点（`window.day`）与偏离度驱动的浮动动态事件（`window.day_range` + `min_divergence` + `prep_hours` + `sandbox_eligible`）。
- **惰性显影（`facts_locked`）**：NPC 幕后交锋仅由 Python 写入客观物理锚点（武器、招式、诅咒、焦痕），玩家踏入现场或遭遇当事人时才由主 AI 显影为高细节描写。
- **四档偏离度（`0% ~ 100%`）**：
  - `0% ~ 30%`：`CONVERGENCE` / 收束；
  - `31% ~ 65%`：`DRIFT` / 偏离（受损势力切入自主沙盒）；
  - `66% ~ 85%`：`SINGULARITY` / 特异化（全图自主沙盒，绝望模式触发抑止力反制）；
  - `> 85%`：`PRUNING ALERT` / 剪定警戒（绝望模式独占倒计时）。

---

## 六、难度三轨与「绝望模式（DESPAIR）」

所有硬限制均在 Python 黑盒（`summon_engine.py` / `clash_engine.py` / `world_sim.py`）内强制执行，并配合绝望模式前端专属暗绯红舞台主题：

| 维度 | `STANDARD` / 普通 | `HARDCORE` / 硬核 | `DESPAIR` / 绝望 |
|---|---|---|---|
| **御主出身** | 自由捏人 | 自由捏人（严控魔力收支） | **锁死 `Tier 0` 普通人**（极低魔力，触发从者掉档 `↓`） |
| **召唤时机** | 开局前完成召唤 | 开局前完成召唤 | **禁止前置召唤**（`own_servant = null`，第 1 夜裸奔生存） |
| **召唤方式** | 圣遗物 / 相性 / 凭依 | 圣遗物 / 相性 | **仅限纯相性召唤**（禁用圣遗物与凭依，按灵魂向量暗抽） |
| **敌方隐藏修正** | 无 | 无 | **黑箱战力/伤害与掷骰加成**（UI 与战报均不显示） |
| **高偏离度反制** | 切入自主沙盒 | 敌对势力加强侦察 | **独占激活抑制力干涉 & 剪定警戒**（厄运修正、守护者/代行者空降、剪定倒计时） |

---

## 七、关系向量、梦境羁绊、双模式舞台与 61 项成就

### 1. 多维加权关系与梦境羁绊
- 每位角色独立维护 5 维感情向量（`trust / respect / affection / understanding / awe`）及 `betrayal_risk`，由 Python 硬钳制单回合涨跌并映射为 FSN 原作契约状态词。
- 结合 `bond_layers`（戒备 / 试探 / 交心）与 `dream_tiers`（1–5 阶段梦境层），严格按当前羁绊层级决定今日能揭示的心声与过去，避免开局剧透或瞬间白给。

### 2. 双模式 Web 舞台与演出管线（`engine/web/` & `asset/`）
- **创世三折工坊（`genesis_entry.js`）**：世界轮播封面、御主/从者双模式、先天回路测定、**10 选 3** 天赋洗牌、令咒圣痕选择与多世界时间锚点切入（无闪烁连贯交互）。
- **VN / NVL 双模式阅读舞台**：支持 `STATUS`、`MAP`、`ARCHIVE`、`SYSTEM`、`LOG`、`AUTO`、`SAVE`、`LOAD` 及回合内阻塞式令咒确认弹窗（`request_seal_confirm`）。
- **立绘与音频**：`asset/portraits/<char_id>/` 自动索引 `normal.png`、`avatar.png`（128×128）与表情差分；`audio_player.js` 实现标签内随机轮播，避免单曲循环。
- **143 套宝具 / 异能演出 VFX（`asset/vfx/`）**：SVG + Canvas 2D 混合渲染，注册于 `asset/vfx/registry.json`（通用 `5` + Fate 宝具 `121` + 非 Fate 异能 `17`），覆盖 `fsn / fz / fa / fsf / fsr / proto / elmelloi / fgo / non_fate / generic`。预览器 `asset/vfx/preview.html` 支持作品筛选、关键词搜索、逐帧拖动与画质控制；后端对 `/asset/vfx/` 代码与注册表强制 `no-store` 防缓存。

### 3. 幕间结团、跨周目继承与 61 项声明式成就
- 结团界面（`interlude.js`）与 `achievements.py` 读取 `data/achievements_registry.json`，当前共 **61 项**（**正剧 30 + 玩梗 31**），涵盖各世界线专属成就与跨全线彩色隐藏成就 **`怎么每一次都有你`（`meme_always_you`）**。
- 后端客观计算并暴露 `completed_worldlines`、`completed_worldlines_count`、`playable_worldlines_total` 与 `all_worldlines_completed`，并严格校验/拦截伪造 ID。
- 结案后的继承档案存入本地 `data/legacy_archives/`，支持跨周目继承、从者灵基升格与全线通关累计。

---

## 八、SQLite 持久化记忆引擎（`memory_db.py`）

每局在本地 `data/sessions/<id>/memory.db` 维护独立的 SQLite 记忆库（由 `engine/server/memory_db.py` 驱动），支持长线跑团与随时开新窗口无缝续演：
- **`chronicle`**：逐回合原文、事件与地点流水记录；
- **`arcs`**：阶段大总结（通过 MCP 工具 `commit_memory_digest` 增量归并）；
- **NPC 暗箱日记**：记录各势力行动与伏笔；
- **持有物与资产清单**：追踪礼装、圣遗物、消耗品与关键证据。

AI 导演可通过 `recall_memory` 按关键词/实体/时段精准检索过往记忆，配合世界书按需加载控制上下文体积。

---

## 九、仓库目录映射与版本演进

### 1. 实际目录结构（V2.0formal）

```text
chaldea-engine-Antigravity-RP/
├── README.md                        # 项目简介、运行说明与本地部署指南
├── SPEC.md                          # 本文档（V2.0formal 权威设计说明书）
├── AGENTS.md                        # 常驻极简工作区入口与开发规则
├── requirements.txt                 # Python 后端依赖清单（含可选 Pillow）
├── .agents/skills/run-trpg/         # AI 导演叙事技能与信息迷雾守则
├── engine/
│   ├── server/                      # Python 权威黑盒后端
│   │   ├── app.py                   # FastAPI + SSE 实时舞台与静态托管
│   │   ├── MCP_tool.py              # 暴露给 AI 导演的受控跑团工具
│   │   ├── scenario_sdk.py          # 多世界规则插件框架
│   │   ├── summon_engine.py         # 创世、回路、10 选 3 天赋与圣遗物召唤
│   │   ├── clash_engine.py          # 8 阶灵格、场地/特性与塔科夫 7 部位裁决
│   │   ├── world_sim.py             # 绝对时间推进、BFS 拦截、灵脉与暗箱沙盒
│   │   ├── lore_loader.py           # 世界书三权限与双层迷雾加载器
│   │   ├── plot_anchor.py           # 原作时间锚点与偏离度计算
│   │   ├── timeline_prep.py         # 统一时间轴事件筹备与调度
│   │   ├── lint_engine.py           # commit_turn 落盘硬校验闸门
│   │   ├── memory_db.py             # 单局 SQLite 持久化记忆库
│   │   ├── state_store.py           # 运行态原子读写与 Schema 对齐
│   │   ├── save_store.py            # 手动存档槽管理
│   │   ├── director_bridge.py       # 导演请求与前端交互桥接
│   │   ├── bg_selector.py           # 16:9 场景背景解析
│   │   ├── audio_selecor.py         # 标签内 BGM / SFX 选取
│   │   ├── cg_worker.py             # CG 归档与可选图像校验
│   │   └── achievements.py          # 幕间审计、61 项成就校验与跨周目继承
│   └── web/                         # VN / NVL 双模式舞台前端
│       ├── index.html / style.css / app.js
│       ├── genesis_entry.js         # 创世三折工坊
│       ├── interlude.js             # 幕间结团与成就翻牌
│       └── audio_player.js          # 标签内随机音频播放器
├── asset/
│   ├── vfx/                         # 143 套宝具/技能 VFX 与离线预览器（已跟踪）
│   ├── background/                  # 16:9 场景背景与 14 张创世封面（已跟踪）
│   ├── cg/                          # 局内 CG 图档目录（已跟踪）
│   ├── portraits/                   # [仅本地] 角色半身立绘、头像与表情差分
│   └── audio/                       # [仅本地] BGM / SFX 音频素材
├── data/
│   ├── achievements_registry.json   # 61 项声明式成就注册表（已跟踪）
│   ├── state.json                   # 初始 GENESIS 模板（本地运行态请勿提交）
│   ├── _state_schema.json           # 运行态 Schema
│   ├── lore/
│   │   ├── worldbook/               # 通用世界书与 Schema
│   │   ├── characters/              # 全局可召唤角色档案（含 No.1000–1018）
│   │   └── scenarios/<id>/          # 12 剧本 + custom_sandbox 插件与统一时间轴
│   ├── saves/                       # [仅本地] 玩家手动存档
│   ├── sessions/                    # [仅本地] 单局 SQLite 记忆库与暗箱日志
│   ├── profiles/                    # [仅本地] 全局成就进度与玩家设置
│   └── legacy_archives/             # [仅本地] 跨周目结案继承档案 JSON
└── AGENT WORK/                      # [仅本地] Agent 草稿、构建脚本、调研与测试
```

### 2. 版本演进
- **V0.1（MVP 闭环）**：跑通极简舞台、`commit_turn` 闭环与基础状态展示。
- **V1.1.0（规则与 Schema 固化）**：落地 4 份核心 `_schema.json`、FSN 终端 UI、塔科夫 7 部位与初版创世流程。
- **V2.0formal（当前正式版）**：完成 12 条可游玩型月世界线、御主/从者双模式、双层迷雾世界书与统一时间轴、梦境羁绊层级、无主从者低敌意守点、143 套宝具/技能 VFX 预览器、61 项成就（含全线彩色隐藏成就 `怎么每一次都有你`）及全套静态角色与背景资源同步。
- **V3.0（后续规划）**：基于外部型月知识库体系重构全量世界书与设定条目，并推进 FGO 主线世界实装。
