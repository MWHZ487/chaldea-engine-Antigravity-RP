"""
Chaldea Engine · 后台无界面导演会话桥接器（director_bridge.py）

用途：
当玩家从「未绑定任何对话的全局插件页（global entrypoint）」或「外部独立浏览器」进入舞台时，
宿主 iframe 可能无法通过 ui/message 投递消息。本模块在本地后端按需自动拉起并复用一个常驻的
Antigravity CLI（agy --input-format stream-json --output-format stream-json）后台对话进程，
实现真正的「零聊天框依赖、后台自动建会话并持续跑团」。
"""

from __future__ import annotations

import asyncio
import atexit
import json
import logging
import os
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Awaitable, Callable

from achievements import load_gameplay_config
from state_store import DATA_DIR, load_state

logger = logging.getLogger("chaldea.director_bridge")

DIAG_LOG_PATH = Path(DATA_DIR) / "saves" / "_director_bridge.log"
ProgressCallback = Callable[[int, str, str], Awaitable[None]]
_MODELS_CACHE: dict[str, Any] = {"ts": 0.0, "items": []}
_MODELS_CACHE_TTL_S = 300.0


def _resolve_director_cwd() -> Path:
    """使用独立于代码仓库的干净临时目录作为无项目跑团会话工作区。"""
    explicit = (os.environ.get("CHALDEA_AGY_CWD") or "").strip()
    target = Path(explicit) if explicit else (Path(tempfile.gettempdir()) / "chaldea_engine_trpg_session")
    target.mkdir(parents=True, exist_ok=True)
    return target


def _write_diag_log(entry: dict[str, Any]) -> None:
    try:
        DIAG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
        payload = {"ts": datetime.now(timezone.utc).isoformat(), **entry}
        with DIAG_LOG_PATH.open("a", encoding="utf-8") as fp:
            fp.write(json.dumps(payload, ensure_ascii=False) + "\n")
    except Exception:
        pass


def _resolve_configured_model() -> str:
    """优先使用玩家在环境设置中指定的模型，其次 CHALDEA_AGY_MODEL 环境变量，否则空字符串（跟随 agy 默认）。"""
    try:
        cfg_model = str(load_gameplay_config().get("director_model") or "").strip()
        if cfg_model:
            return cfg_model
    except Exception:
        pass
    return (os.environ.get("CHALDEA_AGY_MODEL") or "").strip()


def list_available_models(force_refresh: bool = False) -> list[dict[str, str]]:
    """调用 `agy models` 枚举可用模型（带 300s 内存缓存）。"""
    now = time.monotonic()
    if not force_refresh and _MODELS_CACHE["items"] and (now - _MODELS_CACHE["ts"]) < _MODELS_CACHE_TTL_S:
        return list(_MODELS_CACHE["items"])
    agy_bin = find_agy_binary()
    if not agy_bin:
        return []
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        proc = subprocess.run(
            [agy_bin, "models"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            creationflags=creationflags,
        )
        items: list[dict[str, str]] = []
        for raw_line in (proc.stdout or "").splitlines():
            line = raw_line.strip()
            if not line or "\t" not in line:
                continue
            slug, label = line.split("\t", 1)
            slug = slug.strip()
            label = label.strip()
            if slug and " " not in slug:
                items.append({"id": slug, "label": label or slug})
        if items:
            _MODELS_CACHE["ts"] = now
            _MODELS_CACHE["items"] = items
        return list(items)
    except Exception as exc:
        logger.warning("[DirectorBridge] 枚举 agy 模型失败: %s", exc)
        return list(_MODELS_CACHE["items"])


def resolve_model_label(model_id: str) -> str:
    clean = str(model_id or "").strip()
    if not clean:
        return "agy 默认"
    for item in _MODELS_CACHE.get("items") or []:
        if item.get("id") == clean:
            return str(item.get("label") or clean)
    return clean


def _build_agy_command(agy_bin: str, model_override: str | None = None) -> list[str]:
    """构造无界面 agy stream-json 命令，默认启用自动模式与免确认以执行 MCP 跑团工具。"""
    cmd = [agy_bin, "--input-format", "stream-json", "--output-format", "stream-json"]
    mode = (os.environ.get("CHALDEA_AGY_MODE") or "auto").strip()
    if mode:
        cmd.extend(["--mode", mode])
    skip_raw = (os.environ.get("CHALDEA_AGY_SKIP_PERMISSIONS") or "1").strip().lower()
    if skip_raw not in ("0", "false", "no"):
        cmd.append("--dangerously-skip-permissions")
    model_slug = (model_override if model_override is not None else _resolve_configured_model()).strip()
    if model_slug:
        cmd.extend(["--model", model_slug])
    effort = (os.environ.get("CHALDEA_AGY_EFFORT") or "").strip()
    if effort:
        cmd.extend(["--effort", effort])
    return cmd


def find_agy_binary() -> str | None:
    """探测本机可用的 Antigravity CLI (agy) 可执行文件路径。"""
    explicit = (os.environ.get("CHALDEA_AGY_BIN") or "").strip()
    if explicit and Path(explicit).is_file():
        return explicit

    hit = shutil.which("agy")
    if hit:
        return hit

    if os.name == "nt":
        candidates: list[Path] = []
        local_app = os.environ.get("LOCALAPPDATA")
        roaming_app = os.environ.get("APPDATA")
        user_prof = os.environ.get("USERPROFILE")
        if local_app:
            la = Path(local_app)
            candidates.extend([
                la / "Programs" / "Antigravity" / "resources" / "app" / "bin" / "agy.cmd",
                la / "Programs" / "Antigravity" / "bin" / "agy.cmd",
                la / "Programs" / "Antigravity" / "bin" / "agy.exe",
                la / "Programs" / "antigravity-cli" / "agy.exe",
            ])
        if roaming_app:
            candidates.append(Path(roaming_app) / "npm" / "agy.cmd")
        if user_prof:
            up = Path(user_prof)
            candidates.extend([
                up / ".antigravity" / "bin" / "agy.exe",
                up / ".antigravity" / "bin" / "agy.cmd",
                up / ".local" / "bin" / "agy.exe",
            ])
        for cand in candidates:
            if cand.is_file():
                return str(cand)
    return None


def wrap_background_prompt(event_name: str, raw_text: str, is_first_turn_in_proc: bool) -> str:
    """确保无项目后台会话首轮必定加载 run-trpg 技能并调用 chaldea-engine_engine 的 resume_session / commit_turn。"""
    clean = str(raw_text or "").strip()
    if not clean:
        return ""
    if event_name == "genesis_complete":
        return (
            "【无项目跑团会话 · 自动开团】请先加载 `run-trpg` 技能（遵守全部导演规则），"
            "然后立即调用 `chaldea-engine_engine` MCP 下的 `resume_session()` 读取本局档案与锚点，"
            "最后调用 `commit_turn()` 将第 1 幕落盘并推回舞台。\n"
            f"{clean}"
        )
    if event_name == "load_slot":
        return (
            "【无项目跑团会话 · 读档续团】请先加载 `run-trpg` 技能，"
            "并调用 `chaldea-engine_engine` MCP 下的 `resume_session()` 恢复当前存档。\n"
            f"{clean}"
        )
    if is_first_turn_in_proc:
        return (
            "继续跑团：请先静默加载 `run-trpg` 技能并调用 `chaldea-engine_engine` 的 `resume_session()` 恢复当前战局状态与最近五幕记忆，"
            f"随后推进并结算玩家本轮行动（必须直接调用 `commit_turn()` 落盘推回舞台）：\n{clean}"
        )
    return clean


class BackgroundDirectorManager:
    """管理单局常驻的无项目 agy stream-json 后台会话进程（每局仅启动一次，跨回合零冷启动复用）。"""

    def __init__(self) -> None:
        self._proc: subprocess.Popen[str] | None = None
        self._conversation_id: str | None = None
        self._turns_sent: int = 0
        self._busy: bool = False
        self._last_error: str | None = None
        self._last_tools: list[str] = []
        self._last_response_preview: str = ""
        self._cwd: str = str(_resolve_director_cwd())
        self._spawned_model: str = ""
        self._reported_model: str = ""
        self._pending_restart: bool = False
        self._lock = asyncio.Lock()

    def apply_model_change(self, new_model: str) -> dict[str, Any]:
        target = str(new_model or "").strip()
        alive = self._proc is not None and self._proc.poll() is None
        if alive and target != self._spawned_model:
            if not self._busy:
                self.stop()
                self._pending_restart = False
            else:
                self._pending_restart = True
        return self.status()

    def status(self) -> dict[str, Any]:
        agy_bin = find_agy_binary()
        alive = self._proc is not None and self._proc.poll() is None
        configured = _resolve_configured_model()
        active_model = (self._reported_model if alive else "") or (self._spawned_model if alive else "") or configured
        return {
            "available": bool(agy_bin),
            "agy_found": bool(agy_bin),
            "session_alive": alive,
            "conversation_id": self._conversation_id if alive else None,
            "turns_sent": self._turns_sent if alive else 0,
            "busy": self._busy,
            "cwd": self._cwd,
            "configured_model": configured,
            "active_model": active_model,
            "active_model_label": resolve_model_label(active_model),
            "last_tools": list(self._last_tools),
            "last_response_preview": self._last_response_preview,
            "last_error": self._last_error,
        }

    def stop(self) -> None:
        proc = self._proc
        self._proc = None
        self._conversation_id = None
        self._turns_sent = 0
        self._busy = False
        self._spawned_model = ""
        self._reported_model = ""
        self._pending_restart = False
        if proc is not None and proc.poll() is None:
            try:
                if proc.stdin:
                    proc.stdin.close()
            except Exception:
                pass
            try:
                proc.terminate()
                proc.wait(timeout=2.0)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass

    def _ensure_process(self, agy_bin: str) -> subprocess.Popen[str]:
        desired_model = _resolve_configured_model()
        if self._proc is not None and self._proc.poll() is None:
            if not self._pending_restart and desired_model == self._spawned_model:
                return self._proc
            self.stop()

        cmd = _build_agy_command(agy_bin, model_override=desired_model)
        cwd_path = _resolve_director_cwd()
        self._cwd = str(cwd_path)
        self._spawned_model = desired_model
        self._reported_model = ""
        self._pending_restart = False

        creationflags = 0
        if os.name == "nt":
            creationflags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP

        self._proc = subprocess.Popen(
            cmd,
            cwd=str(cwd_path),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
            creationflags=creationflags,
        )
        self._conversation_id = None
        self._turns_sent = 0
        _write_diag_log({"event": "spawn", "cmd": cmd, "cwd": self._cwd, "model": desired_model})
        return self._proc

    def _run_turn_blocking(
        self,
        agy_bin: str,
        prompt_text: str,
        loop: asyncio.AbstractEventLoop,
        on_progress: ProgressCallback | None,
    ) -> dict[str, Any]:
        proc = self._ensure_process(agy_bin)
        assert proc.stdin is not None and proc.stdout is not None

        tools_called: list[str] = []
        envelope = {"event": "user", "message": {"content": prompt_text}}
        proc.stdin.write(json.dumps(envelope, ensure_ascii=False) + "\n")
        proc.stdin.flush()
        self._turns_sent += 1

        while True:
            raw_line = proc.stdout.readline()
            if not raw_line:
                stderr_tail = ""
                try:
                    if proc.stderr:
                        stderr_tail = (proc.stderr.read() or "").strip()[-400:]
                except Exception:
                    pass
                _write_diag_log({
                    "event": "proc_exit",
                    "conversation_id": self._conversation_id,
                    "tools_called": tools_called,
                    "stderr_tail": stderr_tail,
                })
                self.stop()
                raise RuntimeError(stderr_tail or "后台 agy 会话进程意外退出")

            line = raw_line.strip()
            if not line:
                continue
            try:
                evt = json.loads(line)
            except Exception:
                continue

            etype = evt.get("event")
            if etype == "init":
                cid = evt.get("conversation_id")
                if cid:
                    self._conversation_id = str(cid)
                init_model = str(evt.get("model") or "").strip()
                if init_model:
                    self._reported_model = init_model
                active_lbl = resolve_model_label(self._reported_model or self._spawned_model)
                if on_progress is not None:
                    asyncio.run_coroutine_threadsafe(
                        on_progress(
                            26,
                            f"无项目后台导演会话已建立（{active_lbl}）· 首次开团可能需要等待约 1–2 分钟……",
                            f"[AGY] 模型 {active_lbl} · 会话已就绪 ({str(cid or '')[:8]})",
                        ),
                        loop,
                    )
            elif etype == "step_update":
                su = evt.get("step_update") or {}
                cid = su.get("conversation_id")
                if cid and not self._conversation_id:
                    self._conversation_id = str(cid)
                if su.get("step_type") == "tool":
                    tname = str(su.get("tool_name") or "tool")
                    if tname not in tools_called:
                        tools_called.append(tname)
                    if on_progress is not None:
                        prog_pct = min(85, 34 + len(tools_called) * 9)
                        asyncio.run_coroutine_threadsafe(
                            on_progress(prog_pct, "导演正在推演暗箱与编织当前幕……", f"[DIRECTOR] 调用工具 {tname}"),
                            loop,
                        )
            elif etype == "result":
                res = evt.get("result") or {}
                cid = res.get("conversation_id")
                if cid:
                    self._conversation_id = str(cid)
                res_model = str(res.get("model") or evt.get("model") or "").strip()
                if res_model:
                    self._reported_model = res_model
                status = str(res.get("status") or "UNKNOWN")
                resp_text = str(res.get("response") or "")
                self._last_tools = list(tools_called)
                self._last_response_preview = resp_text.strip()[:300]
                _write_diag_log({
                    "event": "result",
                    "conversation_id": self._conversation_id,
                    "status": status,
                    "tools_called": tools_called,
                    "response_preview": self._last_response_preview,
                    "error": res.get("error"),
                })
                if status != "SUCCESS":
                    err_msg = str(res.get("error") or f"后台回合状态异常：{status}")
                    self._last_error = err_msg
                    return {
                        "ok": False,
                        "status": status,
                        "error": err_msg,
                        "conversation_id": self._conversation_id,
                        "tools_called": tools_called,
                        "response": resp_text,
                    }
                self._last_error = None
                return {
                    "ok": True,
                    "status": status,
                    "conversation_id": self._conversation_id,
                    "tools_called": tools_called,
                    "response": resp_text,
                }

    async def dispatch(
        self,
        event_name: str,
        raw_text: str,
        reset_first: bool = False,
        on_progress: ProgressCallback | None = None,
        on_error_broadcast: Callable[[dict[str, Any]], Awaitable[None]] | None = None,
    ) -> dict[str, Any]:
        agy_bin = find_agy_binary()
        if not agy_bin:
            return {
                "ok": False,
                "error": "AGY_CLI_NOT_FOUND",
                "message": "当前视图未绑定宿主对话，且本机未检测到 Antigravity CLI (agy)。",
            }

        desired_model = _resolve_configured_model()
        if reset_first or ((self._pending_restart or desired_model != self._spawned_model) and not self._busy):
            self.stop()

        is_first = self._proc is None or self._proc.poll() is not None or self._turns_sent == 0
        prompt = wrap_background_prompt(event_name, raw_text, is_first_turn_in_proc=is_first)
        if not prompt:
            return {"ok": False, "error": "EMPTY_PROMPT", "message": "指令内容为空"}

        loop = asyncio.get_running_loop()

        async def _runner() -> None:
            async with self._lock:
                self._busy = True
                try:
                    before_turn = int((load_state() or {}).get("glo_turn") or 0)
                    out = await asyncio.to_thread(self._run_turn_blocking, agy_bin, prompt, loop, on_progress)
                    if not out.get("ok"):
                        if on_error_broadcast is not None:
                            await on_error_broadcast({
                                "ok": False,
                                "event": event_name,
                                "error": out.get("error") or "DIRECTOR_TURN_FAILED",
                            })
                    elif event_name in ("genesis_complete", "player_action"):
                        after_turn = int((load_state() or {}).get("glo_turn") or 0)
                        if after_turn <= before_turn:
                            tools_txt = ", ".join(out.get("tools_called") or []) or "无"
                            resp_snip = str(out.get("response") or "").strip().replace("\n", " ")[:160]
                            err_msg = (
                                f"后台导演未推进回合（glo_turn 仍为 {after_turn}；已调用工具：{tools_txt}）"
                                + (f" · 回复：{resp_snip}" if resp_snip else "")
                            )
                            self._last_error = err_msg
                            _write_diag_log({
                                "event": "turn_not_committed",
                                "conversation_id": self._conversation_id,
                                "before_turn": before_turn,
                                "after_turn": after_turn,
                                "tools_called": out.get("tools_called") or [],
                                "response_preview": resp_snip,
                            })
                            if on_error_broadcast is not None:
                                await on_error_broadcast({
                                    "ok": False,
                                    "event": event_name,
                                    "error": err_msg,
                                })
                except Exception as exc:
                    self._last_error = str(exc)
                    logger.warning("[DirectorBridge] 后台导演回合执行异常: %s", exc)
                    _write_diag_log({"event": "exception", "error": str(exc)})
                    if on_error_broadcast is not None:
                        await on_error_broadcast({
                            "ok": False,
                            "event": event_name,
                            "error": str(exc),
                        })
                finally:
                    self._busy = False

        asyncio.create_task(_runner())
        active_model = self._reported_model or desired_model
        return {
            "ok": True,
            "mode": "backend_agy_stream",
            "dispatched": True,
            "conversation_id": self._conversation_id,
            "model": active_model,
            "model_label": resolve_model_label(active_model),
        }


director_manager = BackgroundDirectorManager()
atexit.register(director_manager.stop)
