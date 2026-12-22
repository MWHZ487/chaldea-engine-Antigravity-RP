# Chaldea Engine（V2.1）

基于 **Type-Moon（型月）** 世界观构建的 **AI 叙事 × Python 黑盒裁决 × 双模式视觉小说舞台** 跑团引擎。

- **12 条可游玩型月世界线**：Fate/stay night、Fate/Zero、Fate/Samurai Remnant、Fate/Apocrypha、Fate/strange Fake、Fate/Prototype（苍银的碎片 / 本篇）、君主·埃尔梅罗二世事件簿（魔眼搜集列车）、月姬（旧版 / Remake）、空之境界、魔法使之夜（外加自由沙盒 `custom_sandbox` 与 FGO 占位目录）。
- **143 套宝具 / 异能演出 VFX**：5 套通用模板 + 121 套 Fate 宝具 + 17 套非 Fate 异能（SVG + Canvas 2D 混合渲染，内置离线快照与筛选预览器）。
- **61 项声明式成就与跨周目继承**：正剧 30 项 + 玩梗 31 项（含彩色隐藏成就 `怎么每一次都有你`），搭配本局专属灵基铭牌与跨世界线继承档案。
- **V2.1 质量与资源收口**：修复 `catalyst_exact` 剧本本土从者召唤拦截与时间轴兼容兜底，全 12 世界线统一为 V2 时间轴结构；依据型月设定库完成全项目灵格、跨版本术语与 `restricted` 标题防剧透校对；补齐全部 152/152 张 16:9 实景背景图（0 占位图）并同步补全本地角色立绘与头像索引。

---

## 一、系统是如何运作的（双层黑盒架构）

Chaldea Engine 的核心设计原则是 **「叙事归 AI，裁决与状态归 Python」**——AI 导演负责演出与文字张力，一切硬规则、掷骰概率、信息迷雾、时间推进与世界线偏离都由纯 Python 后端在黑盒中确定性执行。

```mermaid
flowchart LR
    U["玩家操作 (舞台 UI)"] -->|"选项 / 自由输入 / 令咒"| API["FastAPI 舞台服务 (engine/server/app.py)"]
    API --> AI["AI 导演 (.agents/skills/run-trpg)"]
    AI -->|"1. get_scene_brief / get_world_lore"| LL["世界书与迷雾加载器 (lore_loader.py)"]
    AI -->|"2. resolve_clash (冲突必走)"| CE["确定性裁决引擎 (clash_engine.py)"]
    AI -->|"3. commit_turn 落盘"| LE["回合质检网关 (lint_engine.py)"]
    LE --> DB["状态与 SQLite 记忆库 (state_store.py / memory_db.py)"]
    DB --> WS["零 Token 暗箱推演 (world_sim.py)"]
    WS -->|"SSE 实时推流"| UI["双模式纯净舞台 (engine/web/)"]
```

### 三层职责分工

1. **Python 权威黑盒后端（`engine/server/`）**
   - `app.py`：FastAPI + SSE 实时舞台服务，托管 `/` 前端、`/asset` 本地素材、`/api/*` 创世/存档/设置/图鉴/预览接口（`/asset/vfx/` 下代码与注册表强制 `no-store` 防缓存）。
   - `MCP_tool.py`：向 AI 导演暴露受控跑团工具（`resume_session`、`get_scene_brief`、`inspect_scene`、`resolve_clash`、`commit_turn`、`request_seal_confirm`、`archive_campaign` 等）。
   - `scenario_sdk.py` + `data/lore/scenarios/<id>/rules.py`：多世界规则插件机制。每个剧本独立定义三模式时间锚点、召唤过滤规则、圣遗物感知席位结算与死亡连锁标记。
   - `clash_engine.py`：对抗检定、参数修正、场地/特性判定、伤势与死亡结算的纯黑盒掷骰模块，杜绝 AI 凭感觉偏袒或放水。
   - `world_sim.py`：时间推进时零 Token 执行暗箱调度——维护绝对日/时/时段、NPC 锚点巡逻、偏离度计算、固定节点与浮动动态事件触发、临时同盟（coalitions）以及终局信号判定。
   - `memory_db.py`：每局独立的 SQLite 记忆库（`chronicle` / 阶段大总结 `arcs` / NPC 暗箱日记 / 持有物资产），支持长线跑团按需检索与归并。
   - `lint_engine.py`：在 `commit_turn` 落盘前执行硬校验（立绘 ID 与差分、宝具归属防越权、冲突是否先走 `resolve_clash`、数据结构合法性等）。
   - `achievements.py`：纯声明式成就审计引擎，读取 `data/achievements_registry.json`，按当前世界线过滤未解锁条目喂给结团审计，并严格拦截伪造 ID。

2. **AI 导演层（`.agents/skills/run-trpg/`）**
   - 严守「信息迷雾」与「不泄露未揭示真相」守则（仅在幕后查阅 `restricted` 词条，未解锁前只描写表层异常与外貌特征）。
   - 专注型月 ADV 叙事、角色性格演绎（`motivation_profile` / `bond_layers` / `dream_tiers`）、日常互动与玩家选择分支承接。

3. **双模式纯净舞台前端（`engine/web/`）**
   - **VN 视觉小说模式 / NVL 电子小说模式** 无缝切换。
   - **创世三折工坊（`genesis_entry.js`）**：世界轮播封面、御主模式 / 从者模式、回路测定、10 选 3 天赋洗牌、令咒圣痕选择与多世界时间锚点切入。
   - **演出层**：立绘与表情差分自动索引、标签内随机 BGM/SFX 播放器（`audio_player.js`）、143 套 SVG + Canvas 2D 宝具/技能演出（`asset/vfx/`）、无框令咒与回合内阻塞确认弹窗。
   - **STATUS / EXTRA / 幕间结团（`interlude.js`）**：状态/地图/世界书辞典、CG 回想、音乐室、历代继承档案与成就图鉴。

---

## 二、单回合运转闭环（Per-Turn Loop）

1. 玩家在舞台界面点击选项或提交自由行动（必要时触发令咒阻塞确认 `request_seal_confirm`）。
2. AI 导演先调用 `get_scene_brief` 读取当前地点、在场人员、世界书触发提示（`matched_worldbook`）与可勘查线索；如涉及深挖调查则调用 `inspect_scene`。
3. 一旦发生战斗、伏击、偷袭、交涉对抗等有失败风险的行为，必须先调用 `resolve_clash` 由 Python 黑盒裁决胜负、伤势与战果。
4. 调用 `commit_turn` 提交本幕分段文本（`narration` / `dialogue`）、立绘差分、BGM 标签、宝具/技能 `vfx_cue` 与 3 项玩家选项；`lint_engine.py` 校验通过后写入 `memory.db` 与 `state.json`。
5. `world_sim.py` 在后台零 Token 推进时间刻度、NPC 巡逻/暗线事件与偏离度，并通过 SSE 实时推流至前端舞台播放。
6. 达成终局条件（胜利、败北、剪定、时间轴耗尽、或沙盒主动收束）后，进入幕间审计：AI 读取客观统计与未解锁成就池，调用 `archive_campaign` 解锁成就、生成专属灵基铭牌并归档至 `data/legacy_archives/`。

---

## 三、五大核心子系统

### 1. 三模式 × 多世界规则插件
- **STRICT（原著模式）**：锁定原作席位与时间入口，适合原汁原味体验或介入原著人物命运。
- **LOOSE（半沙盒模式）**：提供多时间锚点切入（战前筹备 / 关键事件前夜 / 抢占空席）；采用 **圣遗物感知席位结算**（区分「截胡原作圣遗物」与「自有圣遗物占席」）及 **多米诺挤出机制**，并允许角色凭 `fallback_agenda` 在脱轨后继续行动。
- **SANDBOX（自由沙盒模式）**：按开关自由放开 Extra 职阶、FGO 英灵池与重复职阶；支持在任意节点主动结团归档。
- **御主模式 & 从者模式**：既可作为御主召唤英灵，也可扮演剧本从者或携带词条属性由对应御主相性召唤。
- **召唤细节**：不硬禁日本/东亚本土英灵（有圣遗物直接放行）；冬木系统下 Assassin 哈桑铁律仅作用于无触媒召唤。

### 2. 世界书三权限 × 双层信息迷雾
每条世界书遵循 `data/lore/worldbook/_schema.json`：
- **三级权限**：`public`（表侧常识）/ `mage_common`（魔术师常识）/ `restricted`（里侧机密）。
- **双层 Markdown 结构**：`restricted` 词条严格拆分为 `## 征兆与表层传闻` 与 `## 核心真相` 两段（标题本身防剧透）。
- **自动解封**：通过 `hint_on_flags`、`hint_on_inspect_locations` 推进至征兆层（`hint`），命中 `reveal_on_flags` 后推进至真相层（`revealed`），从机制上避免导演提前剧透。

### 3. 统一时间轴与暗箱推演
- 各世界线的 `worldbook/timeline_events.json` 统一采用 `events` 数组：同时承载固定原作节点（`window.day`）与偏离度驱动的浮动动态事件（`window.day_range` + `min_divergence` + `prep_hours` + `sandbox_eligible`）。
- 每个角色档案携带 `motivation_profile`（长期目标、动态目标、圣杯愿望、主从立场、喜恶、特殊羁绊、1–5 阶段梦境层 `dream_tiers` 与脱轨 B 计划 `fallback_agenda`）。

### 4. 演出管线（VFX / 立绘 / 音频 / 背景）
- **宝具 / 异能 VFX**：`asset/vfx/registry.json` 共注册 **143 项**（通用 `5` + Fate 宝具 `121` + 非 Fate 异能 `17`），全部按 `series`（`fsn` / `fz` / `fa` / `fsf` / `fsr` / `proto` / `elmelloi` / `fgo` / `non_fate` / `generic`）与 `category` 分类。打开 `http://127.0.0.1:8765/asset/vfx/preview.html` 可按作品筛选、关键词搜索、逐帧拖动与切换画质/图层。
- **立绘与头像**：按 `asset/portraits/<char_id>/` 目录自动索引 `normal.png`、`avatar.png`（128×128）及多套表情差分，支持 `portrait_registry.json` 别名映射。
- **背景与音频**：`asset/background/` 按剧本目录组织并注册 16:9 场景与创世封面；`asset/audio/` 按情绪/场景标签进行随机轮播，避免单曲循环。

### 5. 幕间结团、61 项成就与跨周目继承
- 注册表位于 `data/achievements_registry.json`，共 **61 项**（正剧 30 + 玩梗 31），包含各剧本专属正剧/玩梗成就，以及跨全线彩色隐藏成就 **`怎么每一次都有你`（`meme_always_you`）**（后端客观计算 `completed_worldlines` 与 `all_worldlines_completed`）。
- 结案后的继承档案存入本地 `data/legacy_archives/`，可用于下一周目跨世界线继承并累积已通关世界线列表。

---

## 四、目录结构与本地素材包部署

由于立绘、音频、个人存档与草稿目录不上传至 GitHub，以下 `[仅本地]` 目录已在 `.gitignore` 中排除；克隆仓库后如需完整声画体验，请将对应本地素材包放回相同相对路径：

```text
chaldea-engine-Antigravity-RP/
├── .agents/skills/run-trpg/        # AI 导演叙事技能与守则（已跟踪）
├── engine/
│   ├── server/                     # Python 权威黑盒后端与 FastAPI 服务（已跟踪）
│   └── web/                        # 双模式纯净舞台前端（已跟踪）
├── asset/
│   ├── vfx/                        # 143 套宝具/技能 VFX 与预览器（已跟踪）
│   ├── audio/                      # [仅本地] BGM / SFX 音频素材
│   ├── background/                 # 16:9 场景背景图与 14 张创世世界封面（已跟踪）
│   ├── portraits/                  # [仅本地] 角色半身立绘、128×128 头像与表情差分
│   └── cg/                         # 局内 CG 图档（已跟踪）
├── data/
│   ├── achievements_registry.json  # 61 项成就注册表（已跟踪）
│   ├── state.json                  # 初始 GENESIS 状态模板（运行后请勿提交个人进度）
│   ├── _state_schema.json          # 运行态 Schema（已跟踪）
│   ├── lore/
│   │   ├── worldbook/              # 通用世界书与 Schema（已跟踪）
│   │   ├── characters/             # 全局可召唤角色静态档案（已跟踪）
│   │   └── scenarios/<id>/
│   │       ├── scenario_meta.json  # 剧本元数据（已跟踪）
│   │       ├── rules.py            # 剧本专属规则插件（已跟踪）
│   │       ├── locations_patch.json# 地点节点（已跟踪）
│   │       ├── worldbook/          # 分世界书与统一时间轴（已跟踪）
│   │       └── characters/         # 剧本本土角色静态档案（已跟踪）
│   ├── saves/                      # [仅本地] 玩家手动存档
│   ├── sessions/                   # [仅本地] 当前局 SQLite 记忆库与暗箱日志
│   ├── profiles/                   # [仅本地] 全局成就解锁进度与玩家设置
│   └── legacy_archives/            # [仅本地] 跨周目结案继承档案 JSON
└── AGENT WORK/                     # [仅本地] Agent 草稿、构建脚本、调研与测试套件
```

---

## 五、本地启动

1. 安装 Python 依赖（`fastapi`、`uvicorn` 等）与 Node.js（仅同步/校验 VFX 离线快照需要）。
2. 启动后端服务：
   ```bash
   python engine/server/app.py
   ```
3. 浏览器打开：
   - 主舞台：`http://127.0.0.1:8765/`
   - 宝具与技能预览器：`http://127.0.0.1:8765/asset/vfx/preview.html`
4. 如新增/修改宝具模块，运行以下命令重新同步预览器离线快照：
   ```bash
   node asset/vfx/sync-preview.mjs
   ```

---

## 六、开发与协作约束

- **Schema 先行**：修改 `profile.json`、`scenario_meta.json`、`worldbook/index.json`、`state.json` 字段前，先同步更新对应 `_schema.json`。
- **隐私与版权**：严禁将本机绝对路径、账号密钥、仅本地保留素材（立绘/音频）与个人存档提交至 Git。
