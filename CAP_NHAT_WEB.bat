@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
python --version >nul 2>&1
if errorlevel 1 (
  py -3 publish.py
) else (
  python publish.py
)
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" echo Cap nhat chua thanh cong. Kiem tra thong bao phia tren.
pause
exit /b %RC%
