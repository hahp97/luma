@echo off
setlocal
cd /d "%~dp0"
set "RUSTUP_HOME=%CD%\.tools\rustup"
set "CARGO_HOME=%CD%\.tools\cargo"
set "PATH=%CD%\.tools\node_modules\.bin;%CARGO_HOME%\bin;%CD%\.tools\ucrt64\bin;%RUSTUP_HOME%\toolchains\stable-x86_64-pc-windows-gnu\lib\rustlib\x86_64-pc-windows-gnu\bin\self-contained;%PATH%"
set "NODE_USE_SYSTEM_CA=1"
set "TURBO_TELEMETRY_DISABLED=1"
if "%~1"=="" (
  call pnpm.cmd start
) else (
  call pnpm.cmd %*
)
exit /b %ERRORLEVEL%
