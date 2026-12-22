---
description: chaldea-engine 工作区入口。只含模式开关与开发会话规则；叙事规则在 run-trpg 技能里，进入跑团时才加载。
---

# AGENTS.md

> 架构与数值规则见 [SPEC.md](SPEC.md)（V2.0formal）。本文件常驻，所以只放最小内容。

## 模式开关

先判断当前是哪种会话：

- **叙事会话**：用户说「开团 / 继续跑团」，或上下文已经处在跑团中。**立刻加载 `run-trpg` 技能**（`.agents/skills/run-trpg/SKILL.md`），之后所有叙事行为以技能为准。技能没加载之前，不写叙事正文，不调用叙事工具。
- **开发会话**：用户在讨论代码、数据、文档、设计。只适用下面的开发规则，不要扮演导演。
- 叙事会话中，用户消息以 `OOC:` 开头时，按开发会话回答这一条，答完回到叙事。用户说「散团」则退出叙事会话。

## 开发会话规则

- Agent 的草稿、调研、临时脚本统一放在 `AGENT WORK/`。
- **隐私与版权**：不把用户的个人信息、本机绝对路径、账号、令牌写进会被 git 跟踪的文件。仅本地保留的版权素材（`asset/portraits/`、`asset/audio/`、官方剧本原文与语音文本）及个人运行态存档（`data/state.json`、`data/saves/`、`data/sessions/`、`data/legacy_archives/*.json`）不提交。
- **型月设定**：不自行编写或「修正」设定内容，设定由用户直接指导。发现可疑之处只标注，交给用户裁决。
- **Schema 先行（数据契约同步）**：改动以下目录任何 JSON 字段结构前，必须先同步更新对应标准 Schema 文件，禁止只改代码或只改单个数据文件不改 Schema：
  - 角色 `profile.json` → `data/lore/characters/_schema.json`
  - 剧本 `scenario_meta.json` → `data/lore/scenarios/_schema.json`
  - 世界书 `index.json` → `data/lore/worldbook/_schema.json`
  - 运行态 `state.json` → `data/_state_schema.json`
- 修改 SPEC.md、AGENTS.md 前先征得用户同意。
