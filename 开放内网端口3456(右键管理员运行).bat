@echo off
chcp 65001 >nul
title 开放内网端口 3456 (Windows 防火墙)

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [提示] 请右键此文件，选择「以管理员身份运行」。
  pause
  exit /b 1
)

echo 正在添加 Windows 防火墙入站规则：Poteto Prompt Studio (TCP 3456)...
netsh advfirewall firewall delete rule name="Poteto Prompt Studio (TCP 3456)" >nul 2>&1
netsh advfirewall firewall add rule name="Poteto Prompt Studio (TCP 3456)" dir=in action=allow protocol=TCP localport=3456 profile=private,domain,public

if %errorlevel% equ 0 (
  echo.
  echo [成功] 已放行入站 TCP 3456 端口（Private / Domain / Public）。
  echo 内网同事可在同一局域网打开启动窗口里打印的 LAN 地址（例如 http://192.168.31.65:3456）。
) else (
  echo.
  echo [失败] 添加防火墙规则失败，请检查权限或安全软件拦截。
)
pause
