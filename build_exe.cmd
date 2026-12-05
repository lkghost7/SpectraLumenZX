@echo off
chcp 65001 >nul
cd /d "%~dp0"
py -3 dev\build_exe.py 1 || python dev\build_exe.py 1
echo.
pause
