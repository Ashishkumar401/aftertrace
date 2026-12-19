@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
call npm.cmd ci --no-fund || (pause & exit /b 1)
call npm.cmd run local
pause
