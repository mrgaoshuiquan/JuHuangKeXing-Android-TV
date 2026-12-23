@echo off
chcp 65001 >nul
where node >nul 2>nul || (echo 请先安装 Node.js LTS: https://nodejs.org & pause & exit /b 1)
node "%~dp0desktop\cli.mjs" install
pause
