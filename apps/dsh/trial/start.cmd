@echo off
setlocal
chcp 65001 >nul
set "GB_MODE="
if /I "%~1"=="--live" set "GB_MODE=--live"
if not defined GITBRAIN_DSH_DIR if exist "D:\DSH\DeepSeek Harness.exe" set "GITBRAIN_DSH_DIR=D:\DSH"
if not defined GITBRAIN_DSH_DIR if exist "%LOCALAPPDATA%\Programs\DeepSeek Harness\DeepSeek Harness.exe" set "GITBRAIN_DSH_DIR=%LOCALAPPDATA%\Programs\DeepSeek Harness"
if not defined GITBRAIN_DSH_DIR if exist "%ProgramFiles%\DeepSeek Harness\DeepSeek Harness.exe" set "GITBRAIN_DSH_DIR=%ProgramFiles%\DeepSeek Harness"
if not defined GITBRAIN_DSH_DIR (
  echo 未找到 DeepSeek Harness。请查看 README.md 中的安装目录设置。
  pause
  exit /b 1
)
set "GB_NODE=%GITBRAIN_DSH_DIR%\resources\runtime\primary-runtime\dependencies\node\bin\node.exe"
if exist "%GB_NODE%" goto launch
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 找不到 dsh 自带的 Node.js。请安装 Node.js 24 或使用主插件包。
  pause
  exit /b 1
)
set "GB_NODE=node.exe"
:launch
"%GB_NODE%" "%~dp0start.mjs" %GB_MODE%
if errorlevel 1 (
  pause
  exit /b 1
)
