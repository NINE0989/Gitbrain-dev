@echo off
setlocal
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 24 or later first.
  pause
  exit /b 1
)
node "%~dp0start.mjs" --live
if errorlevel 1 pause
