@echo off
setlocal
set ELECTRON_RUN_AS_NODE=
set OPD_TEST=
cd /d "%~dp0.."
if exist "%LOCALAPPDATA%\Programs\PolyVault\PolyVault.exe" (
  start "" "%LOCALAPPDATA%\Programs\PolyVault\PolyVault.exe"
  exit /b
)
start "" "out\PolyVault-win32-x64\PolyVault.exe"
