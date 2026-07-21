@echo off
setlocal
set "LINGUALIVE_NODE=C:\Users\gylgo\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"

if not exist "%LINGUALIVE_NODE%" (
  echo LinguaLive could not find its local runtime.
  echo Please reopen this project in Codex and ask for help.
  pause
  exit /b 1
)

start "LinguaLive server" "%LINGUALIVE_NODE%" --use-system-ca "%~dp0server.js"
timeout /t 2 /nobreak > nul
start "" "http://localhost:3000"
