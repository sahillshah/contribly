@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>&1
if errorlevel 1 goto node
if not exist "server\node_modules\express\package.json" goto setup
if not exist "client\node_modules\vite\package.json" goto setup
if not exist "client\dist\index.html" goto setup
goto run
:setup
echo Installing dependencies and building Contribly...
call npm.cmd run setup
if errorlevel 1 goto problem
:run
echo Starting Contribly. Keep this window open.
node --env-file-if-exists=server/.env launch.cjs
if errorlevel 1 goto problem
exit /b 0
:node
echo Install Node.js 24 first and restart this launcher.
pause
exit /b 1
:problem
echo See the error above. If port 5000 is busy, stop the previous app with Ctrl+C.
pause
exit /b 1
