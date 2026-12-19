import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RULE_PATH = ROOT / "data" / "lint" / "rule.json"
STATE_PATH = ROOT / "data" / "state.json"

# H4 模块编号规则：行首或带括号的 M00–M09
MODULE_HEADER_RE = re.compile(r"(?:^|\n)M0[0-9](?![A-Za-z0-9])|[【\[\(（]M0[0-9][】\]\)）]")


def check_text(text: str, rules: dict, seg_type: str = "narration") -> tuple[list[str], list[tuple[str, str, str]]]:
    """按 rule.json 检查单段文本，返回 (硬拒错误列表, 软警告列表)。"""
    errors: list[str] = []
    warnings: list[tuple[str, str, str]] = []

    # H4：严格按【词】匹配具名标题，避免误杀正常对白里的裸词
    for word in rules.get("hard_checkHeaders", []):
        token = f"【{word}】"
        if token in text:
            errors.append(token)

    for m in MODULE_HEADER_RE.finditer(text):
        errors.append(m.group(0).strip())

    # 软警告（对白段豁免第二人称视角检查）
    for rule in rules.get("soft_checkHeaders", []):
        if rule["code"] == "g_POV_second" and seg_type == "dialogue":
            continue
        for w in rule.get("word", []):
            if w in text:
                warnings.append((rule["code"], w, rule["message"]))

    return errors, warnings


def check_speaker_alive(speaker: str, states: dict, is_flashback: bool = False) -> bool:
    """只读校验发言者是否在场存活（严禁回写静态角色档案）；回忆段豁免在场校验。"""
    if is_flashback:
        return True
    alive_list = set(states.get("alive_servants", [])) | set(states.get("alive_masters", []))
    return speaker in alive_list


if __name__ == "__main__":
    rules = json.loads(RULE_PATH.read_text(encoding="utf-8"))
    states = json.loads(STATE_PATH.read_text(encoding="utf-8"))

    # 1. 硬拒命中 + 软警告命中
    sample_bad = "【思维链】【吐槽】她是我的共犯，四肢百骸极其冰冷。"
    errs, warns = check_text(sample_bad, rules, seg_type="narration")
    assert "【思维链】" in errs and "【吐槽】" in errs
    assert any(w[1] == "共犯" for w in warns)
    assert any(w[1] == "极其" for w in warns)
    assert any(w[1] == "四肢百骸" for w in warns)

    # 2. 裸词不误杀（无方括号）
    sample_clean = "她的好感度这个词只是角色开玩笑提了一句，并非系统面板。"
    errs_clean, _ = check_text(sample_clean, rules, seg_type="dialogue")
    assert errs_clean == []

    # 3. 只读在场校验（含回忆豁免）
    mock_states = {**states, "alive_servants": ["artoria_saber"], "alive_masters": ["master"]}
    assert check_speaker_alive("artoria_saber", mock_states) is True
    assert check_speaker_alive("dead_char", mock_states) is False
    assert check_speaker_alive("dead_char", mock_states, is_flashback=True) is True

    print("Errors (sample_bad):", errs)
    print("Warnings (sample_bad):", warns)
    print("All lint prototype checks passed.")
