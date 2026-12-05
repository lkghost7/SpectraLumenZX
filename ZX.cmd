@echo off
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul && (py -3 run.py %* && goto :eof)
where python >nul 2>nul && (python run.py %* && goto :eof)
echo Python не найден или не запустился - открываю ZX.html в Edge.
start "" msedge --app="%~dp0ZX.html" --window-size=1100,900
