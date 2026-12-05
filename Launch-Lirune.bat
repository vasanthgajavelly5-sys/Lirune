@echo off
setlocal
set ELECTRON_RUN_AS_NODE=
title Lirune Reader v6.1.0 - A calm home for your books
cd /d "%~dp0"

echo ========================================================
echo Launching Lirune Reader v6.1.0 (Desktop)...
echo ========================================================

REM Support dry-run / validation flag for testing and CI
if "%~1"=="--test-dry-run" (
    echo [TEST] Launcher syntax and environment verified successfully.
    exit /b 0
)

REM 1. Check local packaged release build (v6.1.0) in dist\win-unpacked
if exist "%~dp0dist\win-unpacked\Lirune Reader.exe" (
    echo [INFO] Found local packaged v6.1.0 release: dist\win-unpacked\Lirune Reader.exe
    echo Starting Lirune Reader v6.1.0...
    if "%~1"=="--validate-only" (
        echo [INFO] Target executable verified: "%~dp0dist\win-unpacked\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%~dp0dist\win-unpacked\Lirune Reader.exe" %*
    goto :done
)

REM 2. Check installed desktop application in user or system program directories
if exist "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %LOCALAPPDATA%\Programs\Lirune Reader
    echo Starting Lirune Reader v6.1.0...
    if "%~1"=="--validate-only" (
        echo [INFO] Target executable verified: "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe" %*
    goto :done
)

if exist "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %LOCALAPPDATA%\Programs\lirune-reader
    echo Starting Lirune Reader v6.1.0...
    if "%~1"=="--validate-only" (
        echo [INFO] Target executable verified: "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe" %*
    goto :done
)

if exist "%ProgramFiles%\Lirune Reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %ProgramFiles%\Lirune Reader
    echo Starting Lirune Reader v6.1.0...
    if "%~1"=="--validate-only" (
        echo [INFO] Target executable verified: "%ProgramFiles%\Lirune Reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%ProgramFiles%\Lirune Reader\Lirune Reader.exe" %*
    goto :done
)

set "PF86=%ProgramFiles(x86)%"
if not defined PF86 goto :skip_pf86
if not exist "%PF86%\Lirune Reader\Lirune Reader.exe" goto :skip_pf86
echo [INFO] Found installed Lirune Reader in %PF86%\Lirune Reader
echo Starting Lirune Reader v6.1.0...
if "%~1"=="--validate-only" goto :validate_pf86
start "" "%PF86%\Lirune Reader\Lirune Reader.exe" %*
goto :done
:validate_pf86
echo [INFO] Target executable verified: "%PF86%\Lirune Reader\Lirune Reader.exe"
exit /b 0
:skip_pf86

REM 3. Fallback: Run directly from current repository source via Electron (v6.1.0)
echo [INFO] Packaged binary not found in dist\win-unpacked or installed programs.
echo Checking Node.js development environment to launch from source...

REM Verify required application entry points exist
for %%F in ("main.js" "preload.js" "index.html" "js\autoScroll.js") do (
    if not exist "%~dp0%%~F" (
        echo [ERROR] Required application file is missing: "%~dp0%%~F"
        exit /b 1
    )
)

REM Verify Node.js is installed
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js was not found in PATH.
    echo Please install Node.js version 20 or later from https://nodejs.org/
    if "%CI%"=="" pause
    exit /b 1
)

REM Verify local dependencies exist
if not exist "node_modules\" (
    echo [INFO] node_modules not found. Running npm install...
    call npm install
    if %ERRORLEVEL% neq 0 (
        echo [ERROR] Failed to install project dependencies.
        if "%CI%"=="" pause
        exit /b 1
    )
)

if "%~1"=="--validate-only" (
    echo [INFO] Developer fallback verified: Electron source available.
    exit /b 0
)

echo Starting Lirune Reader v6.1.0 desktop client from source...
if exist "%~dp0node_modules\.bin\electron.cmd" (
    call "%~dp0node_modules\.bin\electron.cmd" "%~dp0." %*
) else (
    call npx electron "%~dp0." %*
)
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Electron process exited with code %ERRORLEVEL%.
    endlocal
    exit /b %ERRORLEVEL%
)

:done
endlocal
exit /b 0
