#后台分发给NANO3
import json
import os
from state_store import ROOT_DIR, ENGINE_DIR, load_state, save_state

WEB_DIR = os.path.join(ENGINE_DIR, "web")
INDEX_FILE = os.path.join(WEB_DIR, "index.html")
ASSETS_DIR = os.path.join(ROOT_DIR, "asset")