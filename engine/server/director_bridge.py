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
from pathlib import Path
from typing import Any, Awaitable, Callable

from state_store import ENGINE_DIR

logger = logging.getLogger("chaldea.director_bridge")

ROOT_DIR = Path(ENGINE_DIR).resolve().parent
ProgressCallback = Callable[[int, str, str], Awaitable[None]]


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
    """确保后台会话首轮或无上下文轮次必定加载 run-trpg 技能并静默调用 resume_session()。"""
    clean = str(raw_text or "").strip()
    if not clean:
        return ""
    if event_name in ("genesis_complete", "load_slot"):
        return clean
    if is_first_turn_in_proc:
        return (
            "继续跑团：请先静默加载 run-trpg 技能并调用 resume_session() 恢复当前战局状态与最近五幕记忆，"
            f"随后推进并结算玩家本轮行动（直接调用 commit_turn 落盘推回舞台）：\n{clean}"
        )
    return clean


class BackgroundDirectorManager:
    """管理单局常驻的 agy stream-json 后台会话进程（每局仅启动一次，跨回合零冷启动复用）。"""

    def __init__(self) -> None:
        self._proc: subprocess.Popen[str] | None = None
        self._conversation_id: str | None = None
        self._turns_sent: int = 0
        self._busy: bool = False
        self._last_error: str | None = None
        self._lock = asyncio.Lock()

    def status(self) -> dict[str, Any]:
        agy_bin = find_agy_binary()
        alive = self._proc is not None and self._proc.poll() is None
        return {
            "available": bool(agy_bin),
            "agy_found": bool(agy_bin),
            "session_alive": alive,
            "conversation_id": self._conversation_id if alive else None,
            "turns_sent": self._turns_sent if alive else 0,
            "busy": self._busy,
            "last_error": self._last_error,
        }

    def stop(self) -> None:
        proc = self._proc
        self._proc = None
        self._conversation_id = None
        self._turns_sent = 0
        self._busy = False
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
        if self._proc is not None and self._proc.poll() is None:
            return self._proc

        cmd = [agy_bin, "--input-format", "stream-json", "--output-format", "stream-json"]
        model_slug = (os.environ.get("CHALDEA_AGY_MODEL") or "").strip()
        if model_slug:
            cmd.extend(["--model", model_slug])
        effort = (os.environ.get("CHALDEA_AGY_EFFORT") or "").strip()
        if effort:
            cmd.extend(["--effort", effort])
        if (os.environ.get("CHALDEA_AGY_SKIP_PERMISSIONS") or "").strip().lower() in ("1", "true", "yes"):
            cmd.append("--dangerously-skip-permissions")

        creationflags = 0
        if os.name == "nt":
            creationflags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP

        self._proc = subprocess.Popen(
            cmd,
            cwd=str(ROOT_DIR),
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
                if on_progress is not None:
                    asyncio.run_coroutine_threadsafe(
                        on_progress(68, "后台导演会话已建立 · 正在读取世界线记忆……", f"[AGY] 会话已就绪 ({str(cid or '')[:8]})"),
                        loop,
                    )
            elif etype == "step_update":
                su = evt.get("step_update") or {}
                cid = su.get("conversation_id")
                if cid and not self._conversation_id:
                    self._conversation_id = str(cid)
                if su.get("step_type") == "tool" and on_progress is not None:
                    tname = str(su.get("tool_name") or "tool")
                    asyncio.run_coroutine_threadsafe(
                        on_progress(82, "导演正在推演暗箱与编织当前幕……", f"[DIRECTOR] 调用工具 {tname}"),
                        loop,
                    )
            elif etype == "result":
                res = evt.get("result") or {}
                cid = res.get("conversation_id")
                if cid:
                    self._conversation_id = str(cid)
                status = str(res.get("status") or "UNKNOWN")
                if status != "SUCCESS":
                    err_msg = str(res.get("error") or f"后台回合状态异常：{status}")
                    self._last_error = err_msg
                    return {"ok": False, "status": status, "error": err_msg, "conversation_id": self._conversation_id}
                self._last_error = None
                return {
                    "ok": True,
                    "status": status,
                    "conversation_id": self._conversation_id,
                    "response": str(res.get("response") or ""),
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

        if reset_first:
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
                    out = await asyncio.to_thread(self._run_turn_blocking, agy_bin, prompt, loop, on_progress)
                    if not out.get("ok") and on_error_broadcast is not None:
                        await on_error_broadcast({
                            "ok": False,
                            "event": event_name,
                            "error": out.get("error") or "DIRECTOR_TURN_FAILED",
                        })
                except Exception as exc:
                    self._last_error = str(exc)
                    logger.warning("[DirectorBridge] 后台导演回合执行异常: %s", exc)
                    if on_error_broadcast is not None:
                        await on_error_broadcast({
                            "ok": False,
                            "event": event_name,
                            "error": str(exc),
                        })
                finally:
                    self._busy = False

        asyncio.create_task(_runner())
        return {
            "ok": True,
            "mode": "backend_agy_stream",
            "dispatched": True,
            "conversation_id": self._conversation_id,
        }


director_manager = BackgroundDirectorManager()
atexit.register(director_manager.stop)
