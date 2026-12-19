#用户角色拼装
import json
import os

CURRENT_FILE = os.path.abspath(__file__)
SERVER_DIR = os.path.dirname(CURRENT_FILE)
ENGINE_DIR = os.path.dirname(SERVER_DIR)
ROOT_DIR = os.path.dirname(ENGINE_DIR)
DATA_DIR = os.path.join(ROOT_DIR, "data")
os.makedirs(DATA_DIR, exist_ok=True)  #似曾相识呢（其实是这学期的内容呢），复习一下啊，os.mkdir要求不存在，但是这个就是“无所谓”呢
# if not os.path.exists(DATA_DIR):
#     os.makedirs(DATA_DIR, exist_ok=True) 也可以
STATE_FILE = os.path.join(DATA_DIR, "state.json")

def load_state():
    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, "r", encoding="utf8") as f:
            return json.load(f)
    return {}

def save_state(state):
    with open(STATE_FILE, "w", encoding="utf8") as f:
        json.dump(state, f, ensure_ascii=False, indent=4)