@echo off
chcp 65001 >nul
cd /d "%~dp0"
python setup_env.py || goto fail
docker compose up -d --build || goto fail
echo Dang mo SmartParking...
timeout /t 5 >nul
start "" http://localhost:8000
pause
exit /b 0
:fail
echo Kiem tra Python va Docker Desktop. Hay doc HUONG_DAN.txt.
pause
exit /b 1
