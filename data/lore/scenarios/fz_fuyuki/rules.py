"""
第四次圣杯战争 · 冬木（fz_fuyuki）专属规则插件

通过 engine/server/scenario_sdk.py 动态挂载，实现冬木四战完整时间锚点、冬木大圣杯过滤法则与三路径多米诺席位结算：
1. 三模式（STRICT 原著 / LOOSE 半沙盒 / SANDBOX 自由沙盒）与时间锚点：
   - STRICT（原著模式）：禁创世抽卡占槽，提供 2 个经典切入点（Day 0 开战前夕 / Day 2 深夜 港口红黄双枪初战夜）；
   - LOOSE（半沙盒 3 锚点）：
     * 锚点 1（fz_semi_s1_prep，Day -25 战前筹备期）：全七职阶开放（允许抢 Saber / 截阿瓦隆）；
     * 锚点 2（fz_semi_s2_pre_waver，Day -7 韦伯窃披风前）：锁定 Saber / Archer / Lancer，开放 Rider / Caster / Assassin / Berserker；
     * 锚点 3（fz_semi_s3_pre_ryuunosuke，Day 0 龙之介召唤前）：前六骑锁定，仅开放 Caster 末席（抢下后阻止蓝胡子惨剧）。
   - SANDBOX（自由沙盒）：全时空自由，支持 sandbox_switches 开关（Extra / FGO 池 / 重复职阶）。
2. 冬木卡池过滤（filter_candidates）：
   - 复用 sdk.filter_fuyuki_candidates：不硬禁日本/东亚英灵（无触媒随机池轻降权，有圣遗物 100% 放行）；
   - Assassin 哈桑铁律仅作用于无触媒召唤（catalyst == ""），提供明确刺客圣遗物时直接放行全刺客池。
3. 圣遗物感知三路径 + 真实多米诺挤出（settle_genesis_roster）：
   - 自动推断 STOLEN_CATALYST / OWN_CATALYST / NO_CATALYST；
   - 按四战召唤时序（切嗣 -> 时臣 -> 肯尼斯 -> 绮礼 -> 韦伯 -> 雁夜 -> 龙之介）执行多米诺链：
     * 保住圣遗物但原配职阶被占的御主，持「直连英灵白名单 + 扩展词条」跨所有剩余空席匹配；
     * 切嗣 / 时臣 / 肯尼斯若无圣遗物命中则退走无触媒相性；韦伯 / 雁夜落空则转 DISPLACED；
     * 7 席占满后自然挤出最晚动手的雨生龙之介，写入 bluebeard_absent 跳过教会悬赏与海魔讨伐。
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

if "scenario_sdk" not in sys.modules:
    _srv = Path(__file__).resolve().parents[4] / "engine" / "server"
    if _srv.is_dir() and str(_srv) not in sys.path:
        sys.path.insert(0, str(_srv))

import scenario_sdk as sdk


# ==================== 冬木四战时间锚点定义 ====================

CANON_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "fz_canon_eve",
        "short": "开战前夕",
        "sub": "1994 前夜",
        "label": "开战前夕 · 七骑集结冬木前夜（Day 0 深夜）",
        "glo_day": 0,
        "day": 0,
        "time_slot": "深夜",
        "glo_hour": 23,
        "hour": 23,
        "default_location": "fuyuki_bridge",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["saber", "archer", "lancer", "assassin", "rider", "berserker", "caster"],
        "special_contract_targets": [],
        "note": "第四次圣杯战争七骑刚刚全部现界；创世阶段不抽卡占槽，你作为局外变量切入冬木暗流。",
    },
    {
        "id": "fz_canon_port_duel",
        "short": "港口初战夜",
        "sub": "Day 2 深夜",
        "label": "初战之夜 · 港口红黄双枪遭遇战（Day 2 深夜）",
        "glo_day": 2,
        "day": 2,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "default_location": "fuyuki_warehouse",
        "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "open_classes": [],
        "allow_summon": False,
        "pre_summoned_slots": ["saber", "archer", "lancer", "assassin", "rider", "berserker", "caster"],
        "special_contract_targets": [],
        "note": "冬木仓库街正爆发剑枪对决与征服王、狂战士现身；创世不执行召唤，直接以局外人身份切入夜战。",
    },
]

SEMI_SANDBOX_ENTRY_POINTS: list[dict[str, Any]] = [
    {
        "id": "fz_semi_s1_prep",
        "short": "战前筹备期",
        "sub": "全七席开放",
        "label": "战前筹备期 · 圣遗物运抵前（开战前 25 日）",
        "glo_day": -25,
        "day": -25,
        "time_slot": "深夜",
        "glo_hour": 22,
        "hour": 22,
        "locked_classes": [],
        "open_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
        "allow_summon": True,
        "pre_summoned_slots": [],
        "special_contract_targets": [],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "各阵营尚未完成召唤，圣遗物仍在运输或保管阶段；全七职阶开放，支持截胡原作圣遗物、自有圣遗物占席或无触媒相性召唤。",
    },
    {
        "id": "fz_semi_s2_pre_waver",
        "short": "韦伯窃披风前",
        "sub": "仅锁杀阶",
        "label": "风暴前夕 · 韦伯窃取亚历山大披风前（开战前 5 日）",
        "glo_day": -5,
        "day": -5,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "locked_classes": ["Assassin"],
        "open_classes": ["Saber", "Archer", "Lancer", "Rider", "Caster", "Berserker"],
        "allow_summon": True,
        "pre_summoned_slots": ["assassin"],
        "special_contract_targets": [],
        "displaced_policy": "allow_reassign_or_displace",
        "note": "按《Fate/Zero》原作时序，言峰绮礼已率先召出 Assassin；切嗣、时臣、雁夜与韦伯将在 Day -4 同夜召唤，肯尼斯（Day -3）与龙之介（Day -2）紧随其后。选 Rider 将自动区分「截胡韦伯披风」或「自有圣遗物占 Rider」。",
    },
    {
        "id": "fz_semi_s3_pre_ryuunosuke",
        "short": "龙之介召唤前",
        "sub": "仅开 Caster",
        "label": "连环凶杀期 · 龙之介血阵成阵前夜（开战前 2 日）",
        "glo_day": -2,
        "day": -2,
        "time_slot": "黄昏",
        "glo_hour": 18,
        "hour": 18,
        "locked_classes": ["Assassin", "Saber", "Archer", "Berserker", "Rider", "Lancer"],
        "open_classes": ["Caster"],
        "allow_summon": True,
        "pre_summoned_slots": ["assassin", "saber", "archer", "berserker", "rider", "lancer"],
        "special_contract_targets": [],
        "allow_retroactive_replace": True,
        "allow_retro_replace": True,
        "displaced_policy": "displace_only",
        "note": "前六骑已按原作时序全部现界，仅余第七席 Caster 门票；抢下 Caster 后雨生龙之介自动失去召唤机会，蓝胡子惨剧与海魔事件随之改写。",
    },
]


def _resolve_loose_anchor(anchor_id: str, glo_day: int) -> dict[str, Any]:
    aid = str(anchor_id or "").strip()
    for ep in SEMI_SANDBOX_ENTRY_POINTS:
        if ep["id"] == aid:
            return ep
    if glo_day <= -10:
        return SEMI_SANDBOX_ENTRY_POINTS[0]
    if glo_day <= -3:
        return SEMI_SANDBOX_ENTRY_POINTS[1]
    return SEMI_SANDBOX_ENTRY_POINTS[2]


def _resolve_canon_anchor(anchor_id: str, glo_day: int) -> dict[str, Any]:
    aid = str(anchor_id or "").strip()
    for ep in CANON_ENTRY_POINTS:
        if ep["id"] == aid:
            return ep
    if glo_day >= 2:
        return CANON_ENTRY_POINTS[1]
    return CANON_ENTRY_POINTS[0]


# ==================== 钩子 1：三模式召唤与职阶锁 ====================

def get_summon_rules(ctx: dict[str, Any]) -> dict[str, Any]:
    mode = sdk.normalize_worldline_mode(ctx.get("worldline_mode"))
    anchor_id = str(ctx.get("time_anchor_id") or "").strip()
    glo_day = int(ctx.get("glo_day", 0))
    sw = ctx.get("sandbox_switches") or {}

    if mode == "STRICT":
        ep = _resolve_canon_anchor(anchor_id, glo_day)
        return {
            "worldline_mode": "STRICT",
            "time_anchor_id": ep["id"],
            "allow_genesis_summon": False,
            "locked_classes": list(sdk.CANONICAL_SEVEN_CLASSES),
            "open_classes": [],
            "pre_summoned_slots": list(ep["pre_summoned_slots"]),
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "special_contract_targets": [],
            "entry_points": CANON_ENTRY_POINTS,
            "notes": [
                "原著模式（STRICT）：创世阶段禁止直接抽卡占槽；四战七骑已按原作归位，玩家作为局外变量切入冬木暗战。"
            ],
        }

    if mode == "LOOSE":
        ep = _resolve_loose_anchor(anchor_id, glo_day)
        return {
            "worldline_mode": "LOOSE",
            "time_anchor_id": ep["id"],
            "allow_genesis_summon": True,
            "locked_classes": list(ep["locked_classes"]),
            "open_classes": list(ep["open_classes"]),
            "pre_summoned_slots": list(ep["pre_summoned_slots"]),
            "allow_extra_classes": False,
            "allow_fgo_pool": False,
            "allow_duplicate_class": False,
            "special_contract_targets": [],
            "allow_retroactive_replace": bool(ep.get("allow_retroactive_replace", False)),
            "displaced_policy": str(ep.get("displaced_policy") or "allow_reassign_or_displace"),
            "entry_points": SEMI_SANDBOX_ENTRY_POINTS,
            "notes": [
                f"半沙盒锚点〔{ep['label']}〕：已锁定职阶 {ep['locked_classes']}，可合法抢占召唤职阶 {ep['open_classes']}。"
            ],
        }

    # SANDBOX（自由沙盒）
    allow_extra = bool(sw.get("allow_extra_classes", False))
    allow_fgo = bool(sw.get("allow_fgo_pool", False))
    allow_dup = bool(sw.get("allow_duplicate_class", False))
    open_cls = list(sdk.CANONICAL_SEVEN_CLASSES) + (list(sdk.EXTRA_CLASSES) if allow_extra else [])
    return {
        "worldline_mode": "SANDBOX",
        "time_anchor_id": anchor_id or "custom_sandbox",
        "allow_genesis_summon": True,
        "locked_classes": [],
        "open_classes": open_cls,
        "pre_summoned_slots": [],
        "allow_extra_classes": allow_extra,
        "allow_fgo_pool": allow_fgo,
        "allow_duplicate_class": allow_dup,
        "special_contract_targets": [],
        "displaced_policy": "allow_reassign_or_displace",
        "entry_points": [*CANON_ENTRY_POINTS, *SEMI_SANDBOX_ENTRY_POINTS],
        "notes": [
            "自由沙盒模式（SANDBOX）：全时空与职阶开放，创世锁单时一次性按三路径与多米诺链固化全战场编制真值（war_roster）。"
        ],
    }


# ==================== 钩子 2：冬木大圣杯英灵座候选池法则 ====================

def filter_candidates(candidates: list[dict[str, Any]], ctx: dict[str, Any]) -> list[dict[str, Any]]:
    """
    冬木四战与五战共享同一套大圣杯过滤法则：
    - 不硬禁日本/东亚英灵（有圣遗物 100% 放行，无触媒非 FGO 随机池中软降权 0.35x）；
    - Assassin 哈桑铁律仅作用于无触媒召唤（catalyst 为空），填了明确刺客圣遗物时直接放行全刺客池。
    """
    return sdk.filter_fuyuki_candidates(candidates, ctx, eastern_no_catalyst_weight=0.35)


# ==================== 御主召唤相性表（供从者模式与英灵化受召匹配） ====================

def get_master_summon_profiles(ctx: dict[str, Any]) -> list[dict[str, Any]]:
    return [
        {
            "master_id": "kiritsugu",
            "display_name": "卫宫切嗣",
            "canon_class": "Saber",
            "canon_servant_id": "artoria_pendragon",
            "has_relic": True,
            "relic_name": "阿瓦隆",
            "summon_location": "einzbern_forest",
            "alignment": "混沌·善",
            "affinity_tags": ["阿瓦隆·圣剑", "不列颠·圆桌", "亚瑟王", "骑士", "王", "正义·守护", "暗杀·隐秘", "机械", "反英雄", "混沌·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "爱因兹贝伦阵营雇佣的魔术师杀手，持有阿瓦隆剑鞘。",
        },
        {
            "master_id": "tokiomi",
            "display_name": "远坂时臣",
            "canon_class": "Archer",
            "canon_servant_id": "gilgamesh",
            "has_relic": True,
            "relic_name": "最古的蛇蜕",
            "summon_location": "tohsaka_residence",
            "alignment": "秩序·善",
            "affinity_tags": ["美索不达米亚·乌鲁克", "最古的蛇蜕", "蛇蜕", "蛇", "王", "神性", "霸道·野望", "魔术师", "欧洲魔术·时钟塔", "探索·求知", "秩序·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "远坂家当主，持有最古的蛇蜕圣遗物。",
        },
        {
            "master_id": "kayneth",
            "display_name": "肯尼斯·艾尔梅洛伊",
            "canon_class": "Lancer",
            "canon_servant_id": "diarmuid_ua_duibhne",
            "has_relic": True,
            "relic_name": "费奥纳魔枪/凯尔特圣遗物",
            "summon_location": "fuyuki_hyatt",
            "alignment": "秩序·中庸",
            "affinity_tags": ["凯尔特·赤枝", "爱尔兰", "费奥纳", "魔枪", "骑士", "欧洲魔术·时钟塔", "魔术师", "探索·求知", "秩序·中庸"],
            "no_relic_weight": 1.0,
            "eligible_note": "时钟塔降灵科君主，携带凯尔特系圣遗物与月灵髓液。",
        },
        {
            "master_id": "waver",
            "display_name": "韦伯·维尔维特",
            "canon_class": "Rider",
            "canon_servant_id": "iskandar",
            "has_relic": True,
            "relic_name": "亚历山大披风残片",
            "summon_location": "miyama_shopping",
            "alignment": "中立·善",
            "affinity_tags": ["马其顿·征服", "希腊神话", "亚历山大", "披风", "王", "霸道·野望", "欧洲魔术·时钟塔", "探索·求知", "中立·善"],
            "no_relic_weight": 1.0,
            "eligible_note": "时钟塔学生，窃得征服王亚历山大披风残片参战。",
        },
        {
            "master_id": "kariya",
            "display_name": "间桐雁夜",
            "canon_class": "Berserker",
            "canon_servant_id": "lancelot",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "matou_residence",
            "alignment": "混沌·中庸",
            "affinity_tags": ["狂气·毁灭", "复仇·怨念", "不列颠·圆桌", "骑士", "反英雄", "魔性", "慈悲·救赎", "疯狂·杀戮"],
            "no_relic_weight": 1.0,
            "eligible_note": "无固定圣遗物，靠间桐家刻印虫与狂化咒文强行感召英灵。",
        },
        {
            "master_id": "kirei_fz",
            "display_name": "言峰绮礼",
            "canon_class": "Assassin",
            "canon_servant_id": "hassan_of_the_hundred_personas",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "kotomine_church",
            "alignment": "秩序·恶",
            "affinity_tags": ["中东·暗杀者", "暗杀·隐秘", "恶魔", "混沌", "疯狂·杀戮", "教会", "秩序·恶"],
            "no_relic_weight": 1.0,
            "eligible_note": "无实体圣遗物，靠职阶词源与自身空洞本性响应召唤。",
        },
        {
            "master_id": "ryuunosuke",
            "display_name": "雨生龙之介",
            "canon_class": "Caster",
            "canon_servant_id": "gilles_de_rais",
            "has_relic": False,
            "relic_name": "",
            "summon_location": "fuyuki_warehouse",
            "alignment": "混沌·恶",
            "affinity_tags": ["疯狂·杀戮", "混沌", "恶魔", "死灵", "魔性", "法兰西·圣女", "反英雄", "狂气·毁灭", "混沌·恶"],
            "no_relic_weight": 1.0,
            "eligible_note": "无正统圣遗物，凭血阵与古魔导书的混沌恶相性偶然召唤。",
        },
    ]


# ==================== 钩子 3：四战三路径圣遗物感知 + 多米诺挤出结算 ====================

def settle_genesis_roster(ctx: sdk.GenesisSettlementContext) -> None:
    allow_dup = bool(ctx.sandbox_switches.get("allow_duplicate_class", False))
    ep = _resolve_loose_anchor(ctx.time_anchor_id, ctx.glo_day) if ctx.worldline_mode == "LOOSE" else None
    pre_slots = set(ep.get("pre_summoned_slots") or []) if ep else (
        {"saber", "archer", "lancer", "assassin", "rider", "berserker", "caster"}
        if ctx.worldline_mode == "STRICT" or ctx.glo_day >= 1
        else set()
    )
    allow_reassign = (
        ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and (ep is None or ep.get("displaced_policy") != "displace_only")
        and bool(ctx.payload.get("reassign_displaced_masters", True))
    )

    def _on_kirei_displaced(c: sdk.GenesisSettlementContext, relic_stolen: bool, squeezed: bool) -> None:
        masters_map = c.war_roster.setdefault("masters", {})
        if "kirei_fz" in masters_map:
            masters_map["kirei_fz"]["status"] = "OVERSEER_AIDE"
            masters_map["kirei_fz"]["reason"] = (
                "Assassin 席位已被占据，言峰绮礼暂未召出百貌哈桑，以圣堂教会监督者助手身份潜伏在暗线中伺机夺取他人契约。"
            )

    def _on_kariya_displaced(c: sdk.GenesisSettlementContext, relic_stolen: bool, squeezed: bool) -> None:
        if "zouken_fz" in (c.state.get("alive_masters") or []):
            c.activity_weights["zouken_fz"] = 0.15

    # 按《Fate/Zero》原作卷一真实召唤时序排列全部 7 位正规御主（雨生龙之介最晚动手，为自然兜底候补位）
    # 绮礼(-6) -> 切嗣(-4 21:00) / 时臣(-4 22:00) / 雁夜(-4 23:00) / 韦伯(-4 23:00) -> 肯尼斯(-3) -> 龙之介(-2)
    canon_specs: list[dict[str, Any]] = [
        {
            "master_id": "kirei_fz",
            "canon_class": "Assassin",
            "canon_servant_id": "hassan_of_the_hundred_personas",
            "pre_summoned": "assassin" in pre_slots,
            "scheduled_day": -6,
            "scheduled_hour": 22,
            "summon_location": "kotomine_church",
            "relic_name": "",
            "relic_keywords": [],
            "allow_reassign": False,
            "intact_note": "言峰绮礼最先以 Assassin 职阶词源触媒召出百貌哈桑，充当教会与远坂的暗线耳目。",
            "displaced_reason": "Assassin 席位已被占据，言峰绮礼未能召出百貌哈桑，以教会监督者助手身份留在暗处等待夺契良机。",
            "displaced_hooks": [
                "八极拳刚猛寸劲与黑键迎击在毫厘间格开致命伤，顺势借夜色脱身",
                "冬木教会的庇护结界与言峰璃正的支援迅速介入，逼退袭击者",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.75,
            "displaced_flags": ["assassin_preempted", "kirei_assassin_preempted"],
            "on_displaced": _on_kirei_displaced,
        },
        {
            "master_id": "kiritsugu",
            "canon_class": "Saber",
            "canon_servant_id": "artoria_pendragon",
            "pre_summoned": "saber" in pre_slots,
            "scheduled_day": -4,
            "scheduled_hour": 21,
            "summon_location": "einzbern_forest",
            "relic_name": "阿瓦隆（遗世独立的理想乡）",
            "relic_keywords": ["阿瓦隆", "avalon", "剑鞘", "理想乡", "誓约胜利之剑", "石中剑"],
            "relic_linked_servants": [
                "artoria_pendragon_lancer",
                "artoria_pendragon_lancer_alter",
                "tristan",
                "percival",
                "gareth",
                "lancelot_berserker",
                "merlin",
                "morgan",
            ],
            "relic_catalyst_query": "亚瑟王 圆桌 阿瓦隆 不列颠 圣枪 梅林",
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "fallback_on_relic_miss": "affinity_fallback",
            "stolen_fallback": "affinity_fallback",
            "master_alignment": "混沌·善",
            "master_traits": ["魔术师杀手", "暗杀", "雇佣兵", "现代兵器"],
            "intact_note": "爱因兹贝伦阵营以阿瓦隆成功召唤阿尔托莉雅，由切嗣与爱丽丝菲尔双线协同作战。",
            "keep_relic_reassign_reason": "Saber 席位已被先行占据，切嗣仍握有阿瓦隆剑鞘，改以阿瓦隆因果从剩余空席召出其他职阶英灵（战争迷雾未揭晓）。",
            "stolen_reassign_reason": "阿瓦隆剑鞘被提前截胡，爱因兹贝伦与切嗣改用备选相性从剩余空席完成了暗箱召唤（战争迷雾未揭晓）。",
            "reassigned_flags": ["saber_preempted", "kiritsugu_reassigned_servant"],
            "stolen_flags": ["avalon_stolen"],
            "displaced_reason": "Saber 席位已占且无可用补召空席，卫宫切嗣以无从者的独行魔术师杀手姿态潜入冬木猎杀御主。",
            "displaced_hooks": [
                "固有时间制御瞬间加速侧闪，起源弹反制魔术回路并在烟雾掩护下脱离死地",
                "久宇舞弥在远处制高点的狙击火力及时压制袭击者，替切嗣撕开退路",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.90,
            "displaced_flags": ["saber_preempted", "kiritsugu_displaced"],
        },
        {
            "master_id": "tokiomi",
            "canon_class": "Archer",
            "canon_servant_id": "gilgamesh",
            "pre_summoned": "archer" in pre_slots,
            "scheduled_day": -4,
            "scheduled_hour": 22,
            "summon_location": "tohsaka_residence",
            "relic_name": "最古的蛇蜕",
            "relic_keywords": ["蛇蜕", "最古之蛇", "不老草", "吉尔伽美什", "乌鲁克", "美索不达米亚"],
            "relic_linked_servants": [
                "enkidu",
                "gilgamesh_caster",
                "ereshkigal",
                "ishtar",
            ],
            "relic_catalyst_query": "美索不达米亚 巴比伦 乌鲁克 苏美尔 恩奇都 吉尔伽美什",
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "fallback_on_relic_miss": "affinity_fallback",
            "stolen_fallback": "affinity_fallback",
            "master_alignment": "秩序·善",
            "master_traits": ["魔术名门", "火属性", "宝石魔术", "优雅"],
            "intact_note": "远坂时臣以最古蛇蜕召出英雄王吉尔伽美什。",
            "keep_relic_reassign_reason": "Archer 席位已被先行占据，远坂时臣仍保有最古的蛇蜕，改以此圣遗物从剩余空席召唤出美索不达米亚系他职英灵（战争迷雾未揭晓）。",
            "stolen_reassign_reason": "最古的蛇蜕遭提前截胡，远坂时臣动用名门备选仪轨从剩余空席完成了暗箱补召（战争迷雾未揭晓）。",
            "reassigned_flags": ["archer_preempted", "tokiomi_reassigned_servant"],
            "stolen_flags": ["snake_skin_stolen"],
            "displaced_reason": "Archer 席位已占且无可用空席，远坂时臣退守远坂邸强化地脉防御，暗中与教会谋划夺权。",
            "displaced_hooks": [
                "红宝石魔杖蓄积的火属性魔术爆发成炙热火墙，硬生生逼退致命突袭",
                "远坂邸多重警戒结界提前半拍反击，打断了偷袭者的后续杀招",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.55,
            "displaced_flags": ["archer_preempted", "tokiomi_displaced"],
        },
        {
            "master_id": "kariya",
            "canon_class": "Berserker",
            "canon_servant_id": "lancelot",
            "pre_summoned": "berserker" in pre_slots,
            "scheduled_day": -4,
            "scheduled_hour": 23,
            "summon_location": "matou_residence",
            "relic_name": "",
            "relic_keywords": [],
            "allow_reassign": False,
            "intact_note": "间桐雁夜以刻印虫与狂化咒文强行召出 Berserker 兰斯洛特。",
            "displaced_reason": "Berserker 席位已被占据，缺乏圣遗物支撑的间桐雁夜未能完成狂化召唤，间桐脏砚放弃本次正面对决席位。",
            "displaced_hooks": [
                "体内失控的翅刃虫群在宿主濒死瞬间狂乱暴走，以自残式反扑逼退袭击者",
            ],
            "displaced_tier": "major",
            "displaced_weight": 0.25,
            "displaced_flags": ["berserker_preempted", "kariya_displaced"],
            "on_displaced": _on_kariya_displaced,
        },
        {
            "master_id": "waver",
            "canon_class": "Rider",
            "canon_servant_id": "iskandar",
            "pre_summoned": "rider" in pre_slots,
            "scheduled_day": -4,
            "scheduled_hour": 23,
            "summon_location": "miyama_shopping",
            "relic_name": "亚历山大披风残片",
            "relic_keywords": ["披风", "征服王", "伊斯坎达尔", "亚历山大", "马其顿", "王之军势"],
            "relic_linked_servants": [
                "ptolemaios",
                "darius_iii",
                "cleopatra",
                "hephaestion_pretender",
                "achilles",
                "chiron",
                "asclepius",
                "circe",
            ],
            "relic_catalyst_query": "亚历山大 马其顿 托勒密 大流士 希腊 继业者",
            "allow_reassign": True,
            "allow_reassign_when_stolen": False,
            "fallback_on_relic_miss": "displace",
            "master_alignment": "中立·善",
            "master_traits": ["时钟塔学生", "学者", "魔术分析"],
            "intact_note": "韦伯窃得肯尼斯的亚历山大披风残片，成功召出征服王伊斯坎达尔。",
            "keep_relic_reassign_reason": "Rider 席位已被他人占据，但韦伯仍握有亚历山大披风残片，跨职阶响应到了与大帝时代羁绊深厚的他职英灵（战争迷雾未揭晓）。",
            "reassigned_flags": ["rider_preempted", "waver_reassigned_servant"],
            "stolen_flags": ["iskandar_cloak_stolen"],
            "stolen_displaced_reason": "亚历山大披风已被他人提前截胡，韦伯失去唯一圣遗物与召唤契机，沦为无从者的时钟塔失格学生。",
            "relic_miss_reason": "Rider 席位已被占，且剩余圣杯空席中无任何与亚历山大披风响应的英灵，韦伯成为手握披风却召不出从者的失格者。",
            "squeezed_reason": "圣杯七席已提前满员，手握披风的韦伯错失了最后召唤窗口。",
            "displaced_hooks": [
                "韦伯在察觉魔力异常的瞬间拼命向民宅人群与街道狂奔，意外避开了致命追击",
            ],
            "displaced_tier": "core",
            "displaced_weight": 0.30,
            "displaced_flags": ["rider_preempted", "waver_displaced"],
        },
        {
            "master_id": "kayneth",
            "canon_class": "Lancer",
            "canon_servant_id": "diarmuid_ua_duibhne",
            "pre_summoned": "lancer" in pre_slots,
            "scheduled_day": -3,
            "scheduled_hour": 22,
            "summon_location": "fuyuki_hyatt",
            "relic_name": "费奥纳魔枪/凯尔特圣遗物",
            "relic_keywords": ["迪卢木多", "迪尔姆德", "魔枪", "红蔷薇", "黄蔷薇", "费奥纳", "凯尔特"],
            "relic_linked_servants": [
                "diarmuid_ua_duibhne_saber",
                "fionn_mac_cumhaill",
                "cu_chulainn_caster",
                "fergus_mac_roich",
                "scathach_skadi",
                "scathach",
                "cu_chulainn",
            ],
            "relic_catalyst_query": "凯尔特 爱尔兰 费奥纳 阿尔斯特 迪卢木多 芬恩 库丘林",
            "allow_reassign": True,
            "allow_reassign_when_stolen": True,
            "fallback_on_relic_miss": "affinity_fallback",
            "stolen_fallback": "affinity_fallback",
            "master_alignment": "秩序·中庸",
            "master_traits": ["时钟塔君主", "降灵科", "名门", "月灵髓液"],
            "intact_note": "时钟塔降灵科君主肯尼斯以凯尔特圣遗物召出 Lancer 迪卢木多。",
            "keep_relic_reassign_reason": "Lancer 席位已被占据，肯尼斯仍握有凯尔特系圣遗物，转而从剩余空席召唤出同体系他职英灵（战争迷雾未揭晓）。",
            "stolen_reassign_reason": "原定圣遗物遗失，时钟塔君主肯尼斯启用备用圣遗物从剩余空席完成了暗箱补召（战争迷雾未揭晓）。",
            "reassigned_flags": ["lancer_preempted", "kayneth_reassigned_servant"],
            "stolen_flags": ["kayneth_relic_stolen"],
            "displaced_reason": "Lancer 席位已占且无空席，肯尼斯凭月灵髓液礼装与大酒店魔术工房强势留在冬木追查异常。",
            "displaced_hooks": [
                "自律防御礼装「月灵髓液」瞬间展开水银护膜，硬生生弹开致命杀招",
            ],
            "displaced_tier": "major",
            "displaced_weight": 0.65,
            "displaced_flags": ["lancer_preempted", "kayneth_displaced"],
        },
        {
            "master_id": "ryuunosuke",
            "canon_class": "Caster",
            "canon_servant_id": "gilles_de_rais",
            "pre_summoned": "caster" in pre_slots,
            "scheduled_day": -2,
            "scheduled_hour": 23,
            "summon_location": "fuyuki_warehouse",
            "relic_name": "",
            "relic_keywords": [],
            "allow_reassign": True,
            "allow_chaos_evil_fallback": True,
            "master_alignment": "混沌·恶",
            "master_traits": ["杀人狂", "血阵", "混沌", "恶"],
            "intact_note": "雨生龙之介以偶然所得古魔导书与血阵召出 Caster 吉尔·德·雷。",
            "squeezed_reason": "圣杯七席已在先序召唤与连锁改召中尽数占满，最晚动手的雨生龙之介失去召唤机会，仅作为普通连环凶杀犯潜伏冬木，蓝胡子与海魔惨剧未发生。",
            "displaced_reason": "圣杯七席已在先序召唤中尽数占满，雨生龙之介未能召出吉尔·德·雷，仍只是普通凶杀犯，教会悬赏与海魔事件随之消解。",
            "displaced_hooks": [
                "连环凶手对危机与暗巷地形的病态直觉让他狼狈翻窗逃入夜色",
            ],
            "displaced_tier": "minor",
            "displaced_weight": 0.20,
            "displaced_flags": ["caster_preempted", "bluebeard_absent", "ryuunosuke_displaced"],
        },
    ]

    should_defer = (
        ctx.worldline_mode in ("LOOSE", "SANDBOX")
        and any(not s.get("pre_summoned") for s in canon_specs)
    )
    sdk.run_domino_roster_settlement(
        ctx,
        canon_specs,
        allow_reassign=allow_reassign,
        allow_dup=allow_dup,
        defer_future_summons=should_defer,
        seed=ctx.payload.get("roster_seed"),
    )


def resolve_pending_summon_spec(
    entry: dict[str, Any],
    state: dict[str, Any],
    shadow: dict[str, Any],
    session_id: str,
) -> dict[str, Any] | None:
    """
    待召唤仪式到点前动态裁决钩子（用户拍板 2-A）：
    若韦伯在窃取披风之前（Day -5 前）已退场/阵亡且披风未被他人截胡，
    肯尼斯保留亚历山大披风残片，改为优先召唤 Rider 征服王伊斯坎达尔（若 Rider 已占则顺延回魔枪 Lancer / 备选空席）。
    """
    if str(entry.get("master_id") or "") != "kayneth":
        return None
    if bool(entry.get("relic_stolen")):
        return None

    flags = set(shadow.get("world_flags") or [])
    if "iskandar_cloak_stolen" in flags:
        return None
    alive_or_dead_sv = set(state.get("alive_servants") or []) | set(state.get("dead_servants") or [])
    if "iskandar" in alive_or_dead_sv:
        return None

    dead_or_dep = set(state.get("dead_masters") or []) | set(state.get("departed_masters") or [])
    waver_q = next(
        (e for e in ((state.get("war_roster") or {}).get("pending_summons") or []) if e.get("master_id") == "waver"),
        None,
    )
    waver_cancelled_early = bool(
        isinstance(waver_q, dict)
        and waver_q.get("status") == "CANCELLED"
        and int(waver_q.get("cancel_day", 0)) <= -5
    )
    waver_prevented = ("waver_cloak_theft_prevented" in flags) or waver_cancelled_early or ("waver" in dead_or_dep)
    if not waver_prevented:
        return None

    entry["canon_class"] = "Rider"
    entry["canon_servant_id"] = "iskandar"
    entry["relic_name"] = "亚历山大披风残片"
    entry["relic_keywords"] = ["披风", "征服王", "伊斯坎达尔", "亚历山大", "马其顿", "迪卢木多", "凯尔特"]
    entry["relic_linked_servants"] = [
        "diarmuid_ua_duibhne",
        "diarmuid_ua_duibhne_saber",
        "fionn_mac_cumhaill",
        "ptolemaios",
        "cu_chulainn_caster",
        "fergus_mac_roich",
    ]
    entry["relic_catalyst_query"] = "迪卢木多 凯尔特 亚历山大 马其顿 费奥纳"
    entry["preferred_reassign_classes"] = ["Lancer", "Saber", "Archer", "Caster"]
    entry["intact_note"] = "韦伯未能窃走亚历山大披风，肯尼斯按原计划以大帝披风残片成功召出征服王伊斯坎达尔。"
    entry["keep_relic_reassign_reason"] = "Rider 席位已被占据，肯尼斯改用备选的凯尔特圣遗物完成暗箱召唤（战争迷雾未揭晓）。"
    return {
        "set_flags": ["kayneth_kept_alexander_cloak"],
        "notes": ["韦伯在窃取披风前退场，肯尼斯保留亚历山大披风，改为优先召唤 Rider 伊斯坎达尔（若 Rider 已占则顺延回魔枪 Lancer/备选空席）。"],
    }


# ==================== 钩子 4：局内动态圣杯事件 ====================

def on_turn_event(event_type: str, event_data: dict[str, Any], ctx: sdk.TurnEventContext) -> None:
    if event_type in ("entity_death", "entity_withdraw"):
        target_id = str(event_data.get("char_id") or "").strip()
        is_death = event_type == "entity_death"
        reason = str(event_data.get("reason") or ("dead" if is_death else "departed")).strip().lower()
        cur_day = int(event_data.get("day", ctx.state.get("glo_day", 0)))

        if target_id == "waver" and reason != "relic_stolen":
            if cur_day <= -5:
                ctx.add_flag("waver_cloak_theft_prevented")
                ctx.add_note("韦伯在窃取亚历山大披风之前退场，肯尼斯仍保住大帝披风残片。")
        elif target_id == "ryuunosuke" and reason != "relic_stolen":
            if "gilles_de_rais" not in (ctx.state.get("alive_servants") or []):
                ctx.add_flag("bluebeard_absent")
                ctx.add_note("雨生龙之介在完成血阵召唤前退场，吉尔·德·雷与海魔惨剧未发生。")
        elif target_id == "tokiomi" and reason != "relic_stolen" and is_death:
            ctx.add_flag("tokiomi_dead")
            ctx.add_note("远坂时臣已退场，远坂家地脉与宝石魔术阵营陷入剧烈动荡。")
        elif target_id == "kiritsugu" and reason != "relic_stolen" and is_death:
            ctx.add_flag("kiritsugu_dead")
            ctx.add_note("卫宫切嗣已倒下，爱因兹贝伦阵营失去外线战术核心。")

        if is_death:
            if target_id == "gilles_de_rais":
                ctx.add_flag("bluebeard_absent")
                ctx.add_note("Caster 吉尔·德·雷已退场，后续蓝胡子暴行与未远川海魔威胁随之解除。")
            elif target_id == "hassan_of_the_hundred_personas":
                ctx.add_flag("fz_assassin_eliminated")
                ctx.add_note("百貌哈桑全体灵基消散，第七席 Assassin 正式退场。")
            elif target_id == "kayneth":
                ctx.add_flag("kayneth_dead")
                ctx.add_note("肯尼斯已阵亡，若索拉尚存则可能强行接管残余魔力链与令咒主导权。")
            elif target_id == "irisviel":
                ctx.add_flag("irisviel_dead")
                ctx.add_note("爱因兹贝伦小圣杯容器已受损或退场，大圣杯蓄魔与降临稳定性剧烈波动。")
            elif target_id == "gilgamesh":
                ctx.add_flag("gilgamesh_dead")
                ctx.add_note("最古王者已退场，教会暗线中原本由其催化言峰绮礼觉醒的外部推力随之消散。")
            elif target_id == "kariya":
                ctx.add_flag("kariya_dead")
                ctx.add_note("间桐雁夜已倒下，蛰伏暗处的间桐脏砚或将重新评估四战捡漏契机。")

    elif event_type == "pending_summon_displaced":
        mid = str(event_data.get("char_id") or "").strip()
        masters_map = ctx.state.setdefault("war_roster", {}).setdefault("masters", {})
        if mid == "kirei_fz" and isinstance(masters_map.get("kirei_fz"), dict):
            masters_map["kirei_fz"]["status"] = "OVERSEER_AIDE"
            masters_map["kirei_fz"]["reason"] = (
                "Assassin 席位已被占据，言峰绮礼暂未召出百貌哈桑，以圣堂教会监督者助手身份潜伏在暗线中伺机夺取他人契约。"
            )
            ctx.add_note("言峰绮礼未能召出 Assassin，转为教会监督者助手潜伏暗线。")
        elif mid == "kariya":
            shadow = sdk.load_world_shadow(ctx.session_id)
            if isinstance(shadow, dict) and "zouken_fz" in (shadow.get("actors") or {}):
                shadow["actors"]["zouken_fz"]["activity_weight"] = 0.15
                sdk.save_world_shadow(shadow, ctx.session_id)
            ctx.add_note("间桐雁夜未能完成狂化召唤，间桐脏砚暂下调暗箱活跃度。")
