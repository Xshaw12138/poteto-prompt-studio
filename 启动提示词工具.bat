@echo off
chcp 65001 >nul
title Poteto Prompt Studio

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [Error] 未检测到 Node.js，请先安装 Node.js 20 或以上版本: https://nodejs.org/
  pause
  exit /b 1
)

echo 正在启动 Poteto Prompt Studio（已开放局域网监听 0.0.0.0，请把下方打印的 LAN 地址发给内网同事）...
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:3456"
node "%~dp0app\server.mjs"
pause
