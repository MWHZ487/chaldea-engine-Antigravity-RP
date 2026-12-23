"""
Chaldea Engine · 参考版 FastMCP 工具层（stdio）

设计原则：
- 所有 SSE 广播队列、clash_id 账本与 _pending_seal_confirms 均驻留在 FastAPI 主服务进程内存中，
  本模块仅作为薄转发层，通过 loopback HTTP 调用 http://127.0.0.1:8765（可通过 CHALDEA_ENGINE_URL 覆盖）。
- 对外暴露 20 个职责单一的 MCP 工具（覆盖创世、世界书、暗箱、交锋、回合落账、令咒确认、记忆库、背景/地点索引）。
- 运行方式：python engine/server/MCP_tool.py
"""

from __future__ import annotations

import atexit
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from fastmcp import FastMCP
from fastmcp.tools import ToolResult

BASE_URL = os.environ.get("CHALDEA_ENGINE_URL", "http://127.0.0.1:8765").rstrip("/")
DEFAULT_TIMEOUT = float(os.environ.get("CHALDEA_ENGINE_TIMEOUT", "30.0"))
AUTO_START_ENABLED = os.environ.get("CHALDEA_AUTO_START_SERVER", "1").strip().lower() not in ("0", "false", "no")
APP_SCRIPT_PATH = Path(__file__).resolve().parent / "app.py"
ROOT_DIR = APP_SCRIPT_PATH.parent.parent.parent
SERVER_LOG_PATH = ROOT_DIR / "data" / "saves" / "_stage_server.log"
STAGE_APP_URI = "ui://chaldea/stage.html"
STAGE_SHELL_PATH = Path(os.environ.get("CHALDEA_STAGE_SHELL_HTML") or (Path(__file__).resolve().parent / "stage_shell.html"))

_server_lock = threading.Lock()
_owned_server_proc: subprocess.Popen | None = None
_owned_log_handle = None


def _is_auto_start_target() -> bool:
    if not AUTO_START_ENABLED or not APP_SCRIPT_PATH.is_file():
        return False
    parsed = urlparse(BASE_URL)
    return parsed.hostname in ("127.0.0.1", "localhost", "::1") and (parsed.port in (None, 8765))


def _ping_state(timeout: float = 0.6) -> bool:
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.get(f"{BASE_URL}/api/state")
        return resp.status_code < 400
    except Exception:
        return False


def _stop_owned_server() -> None:
    global _owned_server_proc, _owned_log_handle
    proc = _owned_server_proc
    _owned_server_proc = None
    if proc is not None and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=3.0)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
    if _owned_log_handle is not None:
        try:
            _owned_log_handle.close()
        except Exception:
            pass
        _owned_log_handle = None


atexit.register(_stop_owned_server)


def _ensure_local_server(wait_seconds: float = 8.0) -> bool:
    """
    若本地舞台服务未启动，自动在后台无窗口拉起 engine/server/app.py（严禁污染 MCP stdout）。
    若已有外部服务在运行，直接复用且退出时不接管/不终止它。
    """
    global _owned_server_proc, _owned_log_handle
    if _ping_state(timeout=0.5):
        return True
    if not _is_auto_start_target():
        return False

    with _server_lock:
        if _ping_state(timeout=0.5):
            return True
        if _owned_server_proc is None or _owned_server_proc.poll() is not None:
            SERVER_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
            if _owned_log_handle is not None:
                try:
                    _owned_log_handle.close()
                except Exception:
                    pass
            _owned_log_handle = open(SERVER_LOG_PATH, "a", encoding="utf-8")
            creationflags = 0
            if os.name == "nt":
                creationflags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
            _owned_server_proc = subprocess.Popen(
                [sys.executable, str(APP_SCRIPT_PATH)],
                cwd=str(ROOT_DIR),
                stdin=subprocess.DEVNULL,
                stdout=_owned_log_handle,
                stderr=_owned_log_handle,
                creationflags=creationflags,
                close_fds=False,
            )

    deadline = time.monotonic() + max(1.0, wait_seconds)
    while time.monotonic() < deadline:
        if _ping_state(timeout=0.4):
            return True
        if _owned_server_proc is not None and _owned_server_proc.poll() is not None:
            break
        time.sleep(0.2)
    return _ping_state(timeout=0.4)

STAGE_APP_META: dict[str, Any] = {
    "ui": {"resourceUri": STAGE_APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Chaldea Stage", "hideFloatingComposer": True},
            {"type": "global", "title": "Chaldea Stage"},
        ]
    },
}

mcp = FastMCP("chaldea-engine")


def _request(
    method: str,
    path: str,
    json_body: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
    timeout: float = DEFAULT_TIMEOUT,
) -> dict[str, Any]:
    url = f"{BASE_URL}{path}"
    try:
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.request(method, url, json=json_body, params=params)
        except httpx.ConnectError:
            if _ensure_local_server():
                with httpx.Client(timeout=timeout) as client:
                    resp = client.request(method, url, json=json_body, params=params)
            else:
                raise
    except httpx.ConnectError:
        return {
            "ok": False,
            "error": "SERVER_UNREACHABLE",
            "message": f"无法连接或自动启动本地舞台服务 {BASE_URL}，请查看日志 {SERVER_LOG_PATH}。",
        }
    except httpx.TimeoutException:
        return {
            "ok": False,
            "error": "SERVER_TIMEOUT",
            "message": f"请求本地舞台服务超时（>{timeout:.0f}s）：{path}",
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": "MCP_HTTP_ERROR",
            "message": f"转发请求失败（{path}）：{exc}",
        }

    try:
        data = resp.json()
    except Exception:
        data = {"raw": resp.text}

    if resp.status_code >= 400:
        if isinstance(data, dict) and data.get("ok") is False:
            return data
        detail = data.get("detail") if isinstance(data, dict) else str(data)
        return {
            "ok": False,
            "error": f"HTTP_{resp.status_code}",
            "message": str(detail),
            "path": path,
        }

    if isinstance(data, dict):
        return data
    return {"ok": True, "data": data}


def _drop_none(payload: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in payload.items() if v is not None}


def _get_ui_asset_version() -> str:
    """读取 engine/web/index.html 中 style.css 的 ?v= 版本戳，用于插件 iframe 动态破缓存。"""
    index_path = ROOT_DIR / "engine" / "web" / "index.html"
    try:
        html_text = index_path.read_text(encoding="utf-8", errors="ignore")
        m = re.search(r"style\.css\?v=([A-Za-z0-9._-]+)", html_text)
        if m:
            return m.group(1)
    except Exception:
        pass
    return ""


def _probe_stage_health() -> dict[str, Any]:
    url = f"{BASE_URL}/"
    _ensure_local_server(wait_seconds=8.0)
    try:
        with httpx.Client(timeout=2.5) as client:
            resp = client.get(f"{BASE_URL}/api/state")
        if resp.status_code < 400:
            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            return {
                "online": True,
                "stage_url": url,
                "ui_version": _get_ui_asset_version(),
                "phase": data.get("phase", ""),
                "worldline": data.get("worldline", ""),
            }
        return {
            "online": False,
            "stage_url": url,
            "message": f"本地舞台服务响应异常（HTTP {resp.status_code}）。",
        }
    except Exception:
        return {
            "online": False,
            "stage_url": url,
            "message": f"无法连接或自动启动本地舞台服务 {BASE_URL}，请查看日志 {SERVER_LOG_PATH}。",
        }


# ==================== 0. Antigravity MCP App 舞台入口（左侧栏 + 右侧栏 + 菜单） ====================

@mcp.resource(
    STAGE_APP_URI,
    name="Chaldea Stage",
    mime_type="text/html;profile=mcp-app",
    meta={
        "ui": {
            "prefersBorder": False,
            "csp": {
                "frameDomains": [BASE_URL],
                "connectDomains": [BASE_URL],
                "resourceDomains": [BASE_URL],
            },
        }
    },
)
def stage_app_html() -> str:
    """提供嵌入本地 Chaldea Stage 的单文件 MCP App 壳页（每次打开附加版本戳防旧缓存）。"""
    if not STAGE_SHELL_PATH.is_file():
        return (
            "<!doctype html><html lang='zh-CN'><body style='background:#070d18;color:#e4eefb;"
            "font-family:sans-serif;padding:24px'><h2>未找到 stage_shell.html</h2>"
            f"<p>预期路径：{STAGE_SHELL_PATH}</p></body></html>"
        )
    html = STAGE_SHELL_PATH.read_text(encoding="utf-8")
    # 兼容旧版静态 stage_shell.html：若未自带动态 ?_v=，注入当前时间戳防缓存
    stamp = int(time.time())
    old_expr = 'let o=Ie.endsWith("/")?Ie:`${Ie}/`;'
    new_expr = f'let o=(Ie.endsWith("/")?Ie:`${{Ie}}/`) + "?_v={stamp}";'
    if old_expr in html:
        html = html.replace(old_expr, new_expr, 1)
    # 转发内嵌舞台的创世完成 / 读档 / 玩家抉择事件到宿主对话：
    # 1) 若当前已绑定活跃对话且 sendMessage 返回 !res?.isError，直接投递到当前对话；
    # 2) 若从无对话的插件面板直接进入（detached aux_pane 或无 message capability），
    #    自动使用 Antigravity 官方 _meta["com.google.antigravity/message"] = {"target": "new"}
    #    在当前项目后台静默新建一条专属跑团对话，并引导其调用一次 open_stage() 原地绑定当前舞台（零重载）！
    # 3) 若处在脱离项目工作区的最左侧全局栏导致宿主拒绝 ui/message，则回传 ok:false 交由前端自动降级走后端 director_bridge。
    bridge_anchor = 'await Ft.connect();'
    bridge_js = (
        'let _chaldeaBgSpawned=false;'
        'function _wrapBgPrompt(evName,raw){'
        'const bindHint="（若当前后台对话尚未绑定右侧舞台视图，请先静默调用一次 open_stage() 原地绑定已打开的 Chaldea Stage，再继续下一步）";'
        'if(evName==="genesis_complete"||evName==="load_slot"||evName==="conclude_campaign"){return raw+"\\n"+bindHint;}'
        'return "继续跑团："+bindHint+"请立即静默调用 resume_session() 恢复当前战局记忆与最近五幕上下文，随后推进并结算玩家本轮行动（直接调用 commit_turn 落盘推回舞台）：\\n"+raw;'
        '}'
        'window.addEventListener("message",async ev=>{'
        'if(ev.source!==za.contentWindow)return;'
        'const d=ev.data;'
        'if(!d||d.type!=="chaldea:auto_prompt"||typeof d.text!=="string"||!d.text.trim())return;'
        'const caps=typeof Ft.getHostCapabilities==="function"?Ft.getHostCapabilities():null;'
        'let failReason="";'
        'if(caps&&caps.message&&!d.forceNewConversation){'
        'try{'
        'const r1=await Ft.sendMessage({role:"user",content:[{type:"text",text:d.text}]});'
        'if(r1&&!r1.isError){'
        'ev.source.postMessage({type:"chaldea:auto_prompt_result",ok:true,mode:"bound_thread",event:d.event},"*");'
        'return;'
        '}'
        'failReason="r1_err";'
        '}catch(_e){failReason="r1_"+String(_e&&_e.message||"throw").slice(0,60);}'
        '}else if(!caps||!caps.message){failReason="no_message_cap";}'
        'try{'
        'const bgText=_wrapBgPrompt(d.event,d.text);'
        'const r2=await Ft.sendMessage({'
        'role:"user",'
        'content:[{type:"text",text:bgText}],'
        '_meta:{"com.google.antigravity/message":{"target":"new"}}'
        '});'
        'if(r2&&!r2.isError){'
        '_chaldeaBgSpawned=true;'
        'const m2=r2._meta&&r2._meta["com.google.antigravity/message"];'
        'const cid2=(m2&&m2.conversationId)||r2.conversationId||null;'
        'ev.source.postMessage({type:"chaldea:auto_prompt_result",ok:true,mode:"antigravity_bg_new",conversationId:cid2,event:d.event},"*");'
        'return;'
        '}'
        'failReason=(failReason?failReason+"|":"")+"r2_err";'
        '}catch(_e2){failReason=(failReason?failReason+"|":"")+"r2_"+String(_e2&&_e2.message||"throw").slice(0,60);}'
        'ev.source.postMessage({type:"chaldea:auto_prompt_result",ok:false,reason:failReason||"no_conversation_surface",event:d.event,text:d.text},"*");'
        '});await Ft.connect();'
    )
    if bridge_anchor in html:
        html = html.replace(bridge_anchor, bridge_js, 1)
    return html


@mcp.tool(name="open_stage", title="Chaldea Stage", meta=STAGE_APP_META)
def open_stage() -> ToolResult:
    """打开 Chaldea Engine · Stage 可视化舞台（支持左侧栏全屏与右侧栏 + 菜单）。"""
    health = _probe_stage_health()
    summary = (
        f"Chaldea Stage 已就绪：{health['stage_url']}"
        if health["online"]
        else health.get("message", "本地舞台服务未启动。")
    )
    return ToolResult(content=summary, structured_content=health)


@mcp.tool(name="get_stage_health", meta={"ui": {"visibility": ["app"]}})
def get_stage_health() -> ToolResult:
    """仅限 MCP App 前端调用：探测本地舞台服务是否在线。"""
    health = _probe_stage_health()
    return ToolResult(
        content="online" if health["online"] else "offline",
        structured_content=health,
    )


# ==================== 1. 创世与召唤 ====================

@mcp.tool()
def list_facets(
    char_ids: list[str],
    session_id: str | None = None,
    prefer_session: bool = True,
    include_non_default: bool = False,
) -> dict[str, Any]:
    """查询指定角色的可用侧面菜单（单侧面自动直选，多侧面由导演拍板）。"""
    return _request(
        "POST",
        "/api/mcp/list_facets",
        _drop_none({
            "char_ids": char_ids,
            "session_id": session_id,
            "prefer_session": prefer_session,
            "include_non_default": include_non_default,
        }),
    )


@mcp.tool()
def roll_talents(
    role: str = "master",
    draft_id: str | None = None,
    is_reroll: bool = False,
    count: int | None = None,
    pick_count: int | None = None,
    seed: int | None = None,
) -> dict[str, Any]:
    """抽取初始天赋候选项：role=master 从规则书天赋池 10 选 3；role=servant 从非 EX 技能池 0~3 项可选；每档案最多重抽 1 次。"""
    return _request(
        "POST",
        "/api/mcp/roll_talents",
        _drop_none({
            "role": role,
            "draft_id": draft_id,
            "is_reroll": is_reroll,
            "count": count,
            "pick_count": pick_count,
            "seed": seed,
        }),
    )


@mcp.tool()
def summon_servant(
    scenario_id: str | None = None,
    class_name: str | None = None,
    catalyst: str = "",
    catalyst_char_id: str | None = None,
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    exclude_char_ids: list[str] | None = None,
    exclude_hero_roots: list[str] | None = None,
    exclude_classes: list[str] | None = None,
    allow_fgo: bool | None = None,
    allow_extra_classes: bool = False,
    allow_unsummonable: bool = False,
    include_non_default: bool = False,
    seed: int | None = None,
) -> dict[str, Any]:
    """执行三级漏斗随机/圣遗物召唤，严格过滤职阶、hero_root 撞车与非 FGO 侧面。"""
    return _request(
        "POST",
        "/api/mcp/summon_servant",
        _drop_none({
            "scenario_id": scenario_id,
            "class_name": class_name,
            "catalyst": catalyst,
            "catalyst_char_id": catalyst_char_id,
            "master_alignment": master_alignment,
            "master_traits": master_traits,
            "exclude_char_ids": exclude_char_ids,
            "exclude_hero_roots": exclude_hero_roots,
            "exclude_classes": exclude_classes,
            "allow_fgo": allow_fgo,
            "allow_extra_classes": allow_extra_classes,
            "allow_unsummonable": allow_unsummonable,
            "include_non_default": include_non_default,
            "seed": seed,
        }),
    )


@mcp.tool()
def finalize_genesis(payload: dict[str, Any]) -> dict[str, Any]:
    """创世锁单并物化本局独立档案（角色/世界书/时间轴/暗箱/记忆库），完成后 phase 转为 ACTIVE。"""
    return _request("POST", "/api/mcp/finalize_genesis", payload, timeout=60.0)


@mcp.tool()
def midgame_summon_or_contract(
    action: str = "query_status",
    servant_id: str | None = None,
    class_name: str | None = None,
    catalyst: str = "",
    catalyst_char_id: str | None = None,
    master_id: str | None = None,
    master_alignment: str = "",
    master_traits: list[str] | None = None,
    facet_id: str | None = None,
    self_mana_tether: bool = False,
    force_takeover: bool = False,
    enter_scene: bool = True,
    session_id: str | None = None,
) -> dict[str, Any]:
    """
    正式跑团期间（phase=ACTIVE）的局内动态契约与空缺补位召唤工具：
    - action='query_status'：查询当前圣杯开放空席（open_classes）、无主可契约从者（masterless_servants）与玩家契约状态；
    - action='contract_existing'：与局内无主/断契从者（如雨夜濒死美狄亚、原御主阵亡的从者）正式缔结契约（或 self_mana_tether=True 非圣杯自供魔系留）；
    - action='summon_new'：当存在开放空席（如击杀伪 Assassin 后解锁真 Assassin 席位，或无从者开局中途举行召唤仪式）时，抽取并物化新从者入场。
    """
    return _request(
        "POST",
        "/api/mcp/midgame_summon_or_contract",
        _drop_none({
            "action": action,
            "servant_id": servant_id,
            "class_name": class_name,
            "catalyst": catalyst,
            "catalyst_char_id": catalyst_char_id,
            "master_id": master_id,
            "master_alignment": master_alignment,
            "master_traits": master_traits,
            "facet_id": facet_id,
            "self_mana_tether": self_mana_tether,
            "force_takeover": force_takeover,
            "enter_scene": enter_scene,
            "session_id": session_id,
        }),
    )


@mcp.tool()
def propose_ending(
    ending_type: str = "NORMAL_END",
    ending_title: str = "",
    summary_preview: str = "",
    ending_badge: str = "",
    ending_subtitle: str = "",
    session_id: str | None = None,
) -> dict[str, Any]:
    """终局收束后向玩家弹出「结团 · 进入幕间 / 不结团 · 继续扮演」选择，绝不绕过玩家直接归档。"""
    return _request(
        "POST",
        "/api/mcp/propose_ending",
        _drop_none({
            "ending_type": ending_type,
            "ending_title": ending_title,
            "summary_preview": summary_preview,
            "ending_badge": ending_badge,
            "ending_subtitle": ending_subtitle,
            "session_id": session_id,
        }),
    )


@mcp.tool()
def get_interlude_audit_pack(session_id: str | None = None) -> dict[str, Any]:
    """结团审计包：读取本局全部阶段大总结、单幕摘要、客观统计及按剧本过滤的未解锁成就清单。"""
    return _request(
        "POST",
        "/api/mcp/get_interlude_audit_pack",
        _drop_none({"session_id": session_id}),
    )


@mcp.tool()
def archive_campaign(
    final_summary: str,
    fgo_tags: list[str] | None = None,
    ending_title: str = "",
    ending_type: str = "NORMAL_END",
    ending_badge: str = "",
    ending_subtitle: str = "",
    matched_achievements: list[dict[str, Any]] | None = None,
    custom_epitaph: dict[str, Any] | None = None,
    master_id: str | None = None,
    master_name: str | None = None,
    session_id: str | None = None,
    extra_fgo_profile: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """战役结案归档并切入幕间：校验入库命中的成就与专属灵基铭牌，写入历代继承档案。"""
    return _request(
        "POST",
        "/api/mcp/archive_campaign",
        _drop_none({
            "final_summary": final_summary,
            "fgo_tags": fgo_tags,
            "ending_title": ending_title,
            "ending_type": ending_type,
            "ending_badge": ending_badge,
            "ending_subtitle": ending_subtitle,
            "matched_achievements": matched_achievements,
            "custom_epitaph": custom_epitaph,
            "master_id": master_id,
            "master_name": master_name,
            "session_id": session_id,
            "extra_fgo_profile": extra_fgo_profile,
        }),
    )


# ==================== 2. 档案、世界书与场景索引（只读） ====================

@mcp.tool()
def get_lore(char_id: str, session_id: str | None = None) -> dict[str, Any]:
    """读取局内物化角色档案（严格按 state -> 激活侧面羁绊切片 -> lore.md -> profile.json 组装）。"""
    return _request("POST", "/api/mcp/get_lore", _drop_none({"char_id": char_id, "session_id": session_id}))


@mcp.tool()
def list_world_lore(session_id: str | None = None, query: str | None = None) -> dict[str, Any]:
    """列出当前局世界书词条目录（可选 query 关键词过滤；entries 含 unlock_stage；director_secret_entries 仅含 locked 机密触发提示，无正文）。"""
    return _request(
        "POST",
        "/api/mcp/list_world_lore",
        _drop_none({"session_id": session_id, "query": query}),
    )


@mcp.tool()
def search_tm_lore(
    query: str,
    work: str | None = None,
    kind: str | None = None,
    limit: int = 3,
    max_chars: int = 1200,
) -> dict[str, Any]:
    """【仅限导演幕后考据】查询本地 L3 型月纯设定考据库（辞典/人物设定集/官方问答访谈，含别名扩展与版本加权）。严禁泄露未解锁真名与黑幕，不得用原作结局覆盖本局黑盒状态。"""
    return _request(
        "POST",
        "/api/mcp/search_tm_lore",
        _drop_none({
            "query": query,
            "work": work,
            "kind": kind,
            "limit": limit,
            "max_chars": max_chars,
        }),
    )


@mcp.tool()
def get_world_lore(
    topic_id: str,
    session_id: str | None = None,
    director_secret: bool = False,
    reason: str = "",
) -> dict[str, Any]:
    """按 topic_id 读取单条世界书。默认仅返回玩家可见阶段；裁决幕后机制时可显式传 director_secret=True 暗面查阅（严守防剧透红线）。"""
    return _request(
        "POST",
        "/api/mcp/get_world_lore",
        _drop_none({
            "topic_id": topic_id,
            "session_id": session_id,
            "director_secret": director_secret if director_secret else None,
            "reason": reason or None,
        }),
    )


@mcp.tool()
def list_locations() -> dict[str, Any]:
    """获取当前世界观的全部可用地点节点与当前坐标。"""
    return _request("GET", "/api/locations")


@mcp.tool()
def list_backgrounds(location_id: str | None = None) -> dict[str, Any]:
    """获取当前世界观的本地背景档案索引（可选按 location_id 过滤），用于精确填写 scene.bg_id。"""
    return _request("GET", "/api/backgrounds", params=_drop_none({"location_id": location_id}))


# ==================== 3. 暗箱推演与两层显影 ====================

@mcp.tool()
def get_scene_brief(session_id: str | None = None, max_surface_facts: int = 2) -> dict[str, Any]:
    """获取当前回合极简简报（时钟、偏离档位、令咒待命态、Top 2 表层痕迹、待处理幕后工单与待演事件）。"""
    return _request(
        "POST",
        "/api/mcp/get_scene_brief",
        _drop_none({"session_id": session_id, "max_surface_facts": max_surface_facts}),
    )


@mcp.tool()
def commit_shadow_act(payload: dict[str, Any]) -> dict[str, Any]:
    """提交幕后角色的轻推演结果，落盘至 npc_chronicle/{char_id}.jsonl 并更新 world_shadow.json。"""
    return _request("POST", "/api/mcp/commit_shadow_act", payload)


@mcp.tool()
def inspect_scene(
    location_id: str | None = None,
    target_id: str | None = None,
    session_id: str | None = None,
    max_deep_facts: int = 3,
) -> dict[str, Any]:
    """玩家主动勘查现场或魔术探查时调用：解锁当前地点/目标关联的 deep 深层线索。"""
    return _request(
        "POST",
        "/api/mcp/inspect_scene",
        _drop_none({
            "location_id": location_id,
            "target_id": target_id,
            "session_id": session_id,
            "max_deep_facts": max_deep_facts,
        }),
    )


# ==================== 4. 交锋、回合落账、令咒与 CG ====================

@mcp.tool()
def resolve_clash(
    attacker: str,
    defender: str,
    concept_tags: list[str] | None = None,
    terrain_tags: list[str] | None = None,
    tactic: str = "assault",
    violates_servant_code: bool = False,
    exploited_intel: list[str] | None = None,
    defender_exploited_intel: list[str] | None = None,
    intel_rationale: str = "",
) -> dict[str, Any]:
    """结算实质交锋与战斗/生存风险检定并签发 clash_id：正面交锋用 assault/ambush/np_release（真名解放）；隐匿侦破用 tactic='stealth'（敌方胜出返回「未发现任何异常」防剧透）；造物布阵用 'craft'、破解结界幻术用 'dispel'、抗性豁免/急救用 'resist'。敌我主动利用已证实情报时传 exploited_intel / defender_exploited_intel。"""
    return _request(
        "POST",
        "/api/mcp/resolve_clash",
        _drop_none({
            "attacker": attacker,
            "defender": defender,
            "concept_tags": concept_tags,
            "terrain_tags": terrain_tags,
            "tactic": tactic,
            "violates_servant_code": violates_servant_code,
            "exploited_intel": exploited_intel,
            "defender_exploited_intel": defender_exploited_intel,
            "intel_rationale": intel_rationale or None,
        }),
    )


@mcp.tool()
def commit_turn(payload: dict[str, Any]) -> dict[str, Any]:
    """
    提交本回合分段正文与状态变更（通过 lint_engine 校验后推送 SSE 舞台、音频与可选 CG）。

    极简 scene 示例（time_slot 可省略，由 hour 0..23 自动推算；bg_id 可选，缺省按地点+时刻自动检索）：
    {
      "turn_kind": "scene",
      "pov": "shirou",
      "scene": {
        "location_id": "fuyuki_bridge",
        "day": 1,
        "hour": 22,
        "bg_id": "fuyuki_fuyuki_bridge_night",
        "tags": ["深夜", "神秘"]
      },
      "segments": [
        {"type": "narration", "text": "..."},
        {"type": "dialogue", "speaker": "artoria_pendragon", "expression": "serious", "portrait": "artoria_pendragon", "text": "..."}
      ],
      "events": [],
      "clash_ids": [],
      "summary": "三十字内回执摘要"
    }
    注：
    - segments[] 可选立绘/差分字段：
      * expression: normal | neutral | smile | happy | angry | battle | serious | surprised | sad | blush | smug（缺省 normal）
      * portrait: 在场角色 char_id 字符串或 {"entity": "<char_id>"}（露面但真名未知时显式指定以显示立绘，旁白特写亦可用）
      * hide_portrait: true 时收起当前舞台立绘（画外音/无人空镜）
    - events 支持 entity_withdraw（不同于仅离开当前房间的 entity_exit），用于记录御主离开战场/弃权/被拘留失能或战前圣遗物被夺：
      {"type": "entity_withdraw", "entity_id": "waver", "reason": "departed|abandoned_war|incapacitated|relic_stolen", "note": "简述"}。
    - events 支持 bond_shift 与 romance_somatic_update：
      * {"type": "bond_shift", "entity_id": "<char_id>", "dimension": "trust|respect|affection|understanding|awe|betrayal_risk|romance", "delta": "up_small|up_medium|up_large|down_small|down_medium|down_large", "reason": "≤48字"}
        affection 仅记战友情/普通默契（无恋爱暧昧）；romance 仅女性角色，专记恋爱/暧昧心动（私密爱称动摇、近身整衣领、耳热、吃醋、表白等）。
        文账一致：严禁在无恋慕倾向时平白写脸红暧昧，一旦写出心动/暧昧回应必须同步记 dimension="romance"（勿全记 affection），并严格遵循 get_lore 返回的 bond_cue / romance_cue 控尺不抢跑。
      * {"type": "romance_somatic_update", "entity_id": "<char_id>", "updates": {"face|chest|abdomen|feet|hands": "≤25字"}}（仅女性角色）。
    - vfx_cue（专属宝具与非 Fate 王牌技能动画）须在 resolve_clash(tactic="np_release") 后触发；
      专属 support 宝具未挂 clash_id 时，其 owner 须为本回合在场存活角色。
    """
    return _request("POST", "/api/mcp/commit_turn", payload, timeout=60.0)


@mcp.tool()
def request_seal_confirm(
    reason: str = "",
    intent: str | None = None,
    timeout_s: float = 60.0,
) -> dict[str, Any]:
    """当玩家在对话中喊出令咒但未点亮前端开关时，阻塞弹出右栏确认卡等待玩家点击确认或取消。"""
    return _request(
        "POST",
        "/api/mcp/request_seal_confirm",
        _drop_none({"reason": reason, "intent": intent, "timeout_s": timeout_s}),
        timeout=max(30.0, float(timeout_s) + 10.0),
    )


@mcp.tool()
def request_cg(
    title: str = "",
    composition: str = "",
    mood: str = "",
    action: str = "",
    characters: list[str] | None = None,
    aspect_ratio: str = "16:9",
    cg_id: str | None = None,
    prompt_extra: str = "",
    session_id: str | None = None,
) -> dict[str, Any]:
    """按需独立请求 CG 任务包（不推进回合），交由当前模型宿主自带生图能力（Nano Banana / GPT Image 等）出图后再调 publish_cg。"""
    return _request(
        "POST",
        "/api/mcp/request_cg",
        _drop_none({
            "title": title,
            "composition": composition,
            "mood": mood,
            "action": action,
            "characters": characters,
            "aspect_ratio": aspect_ratio,
            "cg_id": cg_id,
            "prompt_extra": prompt_extra,
            "session_id": session_id,
        }),
    )


@mcp.tool()
def publish_cg(
    cg_id: str,
    turn_no: int = 0,
    title: str = "",
    characters: list[str] | None = None,
    source_path: str | None = None,
    image_base64: str | None = None,
) -> dict[str, Any]:
    """宿主原生生图（Antigravity image-generator / Nano Banana、GPT Image 等）完成后登记进 index.json 并向舞台推送 cg_ready。"""
    return _request(
        "POST",
        "/api/mcp/publish_cg",
        _drop_none({
            "cg_id": cg_id,
            "turn_no": turn_no,
            "title": title,
            "characters": characters,
            "source_path": source_path,
            "image_base64": image_base64,
        }),
        timeout=60.0,
    )


# ==================== 5. SQLite 记忆库与换窗复原 ====================

@mcp.tool()
def commit_memory_digest(payload: dict[str, Any]) -> dict[str, Any]:
    """提交后台静默触发的 4 幕纪要补全或 15 条阶段大总结（物理永不删除旧行）。"""
    return _request("POST", "/api/mcp/commit_memory_digest", payload)


@mcp.tool()
def recall_memory(
    query: str = "",
    code_index: str = "",
    char_id: str = "",
    location_id: str = "",
    include_raw: bool = False,
    top_k: int = 5,
    session_id: str | None = None,
) -> dict[str, Any]:
    """按关键词（CJK BM25）、编号、人物或地点静默回溯已归档记忆与原文。"""
    return _request(
        "POST",
        "/api/mcp/recall_memory",
        _drop_none({
            "query": query,
            "code_index": code_index,
            "char_id": char_id,
            "location_id": location_id,
            "include_raw": include_raw,
            "top_k": top_k,
            "session_id": session_id,
        }),
    )


@mcp.tool()
def resume_session(
    recent_turns: int = 5,
    session_id: str | None = None,
    reset_rollover: bool = True,
) -> dict[str, Any]:
    """新对话续团或 /compact 截断后静默取回权威状态快照、大总结、迷雾档案与最近原文。"""
    return _request(
        "POST",
        "/api/mcp/resume_session",
        _drop_none({
            "recent_turns": recent_turns,
            "session_id": session_id,
            "reset_rollover": reset_rollover,
        }),
    )


if __name__ == "__main__":
    # 插件启动时后台预热本地舞台服务，不阻塞 MCP stdio 握手
    if _is_auto_start_target():
        threading.Thread(target=_ensure_local_server, kwargs={"wait_seconds": 8.0}, daemon=True).start()
    mcp.run(show_banner=False)
