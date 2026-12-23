@echo off
chcp 65001 >nul
cd /d "%~dp0..\chaldea-engine-Antigravity-RP"
echo [Chaldea Engine] 正在启动本地黑盒服务 (http://127.0.0.1:8765) ...
start "Chaldea Engine Server" python engine/server/app.py
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8765/"
