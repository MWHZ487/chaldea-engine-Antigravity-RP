"""
Chaldea Engine · MCP 工具层占位文件（按用户要求留空，由用户自行编写）

后续可在此文件使用 fastmcp 包装并暴露以下 5 个标准工具（底层逻辑已就绪）：
1. list_facets(char_ids)            -> lore_loader.list_facets
2. finalize_genesis(payload)        -> app.run_finalize_genesis / lore_loader.materialize_session_cast
3. get_lore(char_id)                -> lore_loader.get_lore（严格只读局内物化档案）
4. resolve_clash(...)               -> clash_engine.resolve_clash
5. commit_turn(payload)             -> app.run_commit_turn（lint_engine + audio_selecor + cg_worker + SSE）
"""
