# Chaldea Engine · Gemini 网页版桥接插件 (v2.0.0)

零切屏将本地 Chaldea Engine (`http://127.0.0.1:8765/`) 桥接到后台 `https://gemini.google.com/` 网页端标签页：复用网页版会员额度，完整保留本机黑盒（`state.json` / `world_shadow.json` / `memory.db`）、真名迷雾、立绘差分、BGM 与宝具动画。

## 快速开始（3 步）
1. 在 Chrome 打开 `chrome://extensions/` → 打开右上角 **开发者模式** → **加载已解压的扩展程序** → 选择本目录 `chrome-extension/gemini-web-bridge/`。
2. 双击本目录下的 `start_chaldea_web.bat`（或自行运行 `python engine/server/app.py`），在 Chrome 打开 `http://127.0.0.1:8765/`。
3. *（可选）* 运行 `python build_web_skill_zip.py` 生成 `chaldea-director-web-skill.zip`，导入 Gemini 网页版 Skills 并在对话中触发一次，可永久免发 `SKILL.md` 全文；若未导入，请在扩展弹窗里取消勾选「已手动加载网页版 Skill」。

## 核心特性
- **按 `char_id` 指纹缓存**：新角色入场 / 换侧面 / 真名揭晓 / 阶段跃迁才发完整档案，日常回合仅发轻量增量动态包。
- **全生命周期打通**：开场（`genesis_complete`）、常规回合、`need_tools`（战斗/隐匿/造物/破解/豁免/查档/考据/中途召唤）、记忆压缩与终局成就审计（`conclude_campaign` → `archive_campaign`）；跳过 CG 生图以保持纯 JSON 稳定。
- **防风控护栏与容错**：硬冷却间隔 `≥ 4s`、绝不对报错循环重发、`need_tools` 封顶 1 轮、异常/验证/掉登录早停；支持全/半自动切换；舞台右上角悬浮状态胶囊提供「抓最新回复重提交 / 切去 Gemini / 换新对话续团」。
- **与本地 Harness 100% 互通**：与 Antigravity / Codex 共享同一份本地存档目录，可随时无缝切换。
