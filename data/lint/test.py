import json

text = "【思维链】她是我的共犯，这里有测试词。"

def check_text(text, rules):
    # Implementation for checking text
    errors = []
    warnings = []
    for word in rules["hard_checkHeaders"]: #检查COT泄露
        if word in text:
            errors.append(word)
    for rule in rules["soft_checkHeaders"]: #检查软违禁词
        for w in rule["word"]:
            if w in text:
                warnings.append((rule["code"], w, rule["message"]))
    return errors, warnings

def check_alive(text, test, states):
    alive_list = states["alive_servents"] + states["alive_masters"]
    if test["name"] not in alive_list:
        test["alive_check"] = False
        with open("data/lore/chatacters/master_test.json", "w+", encoding="utf-8") as f:
            json.dump(test, f, ensure_ascii=False, indent=4)

    if test["name"] in text:
        print("Error: Name leak detected.")
    return test["alive_check"]

with open("data/lint/rule.json", "r", encoding="utf-8") as f:
    rules = json.load(f)

errors, warnings = check_text(text, rules)
print("Errors:", errors)
print("Warnings:", warnings)

with open("data/state.json", "r", encoding="utf-8") as f:
    states = json.load(f)

with open("data/lore/chatacters/master_test.json", "r", encoding="utf-8") as f:
    test = json.load(f)

alive_check = check_alive(text, test, states)
print("Alive Check:", alive_check)