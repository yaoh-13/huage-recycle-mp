@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\express" (
  echo [1/2] Installing dependencies...
  call npm install --no-audit --no-fund
)
echo [2/2] Starting backend on http://127.0.0.1:3000 ...
node server.js
echo.
echo Backend stopped. Press any key to close.
pause >nul
