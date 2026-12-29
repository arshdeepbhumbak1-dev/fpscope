@echo off
setlocal
cd /d "%~dp0"

set "PORT=8123"
set "PYTHON_CMD="

where py >nul 2>nul
if not errorlevel 1 set "PYTHON_CMD=py -3"
if defined PYTHON_CMD goto :have_python

where python >nul 2>nul
if not errorlevel 1 set "PYTHON_CMD=python"

:have_python
if not defined PYTHON_CMD (
  echo.
  echo Python was not found on this PC.
  echo.
  echo Use VS Code instead:
  echo   1. Open this folder in VS Code.
  echo   2. Install the "Live Server" extension by Ritwick Dey.
  echo   3. Right-click index.html and choose "Open with Live Server".
  echo.
  pause
  exit /b 1
)

echo Starting a local web server for FPScope on http://localhost:%PORT%/
echo A second window titled "FPScope local server" will open.
echo Keep that window open while you use the site; close it to stop the server.
echo.
start "FPScope local server" cmd /k "%PYTHON_CMD% -m http.server %PORT% --bind 127.0.0.1"
ping -n 3 127.0.0.1 >nul
start "" "http://localhost:%PORT%/"
exit /b 0
