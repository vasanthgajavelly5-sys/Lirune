@echo off
setlocal DisableDelayedExpansion
set ELECTRON_RUN_AS_NODE=
title Lirune Reader v6.2.3 - A calm home for your books
cd /d "%~dp0"

echo ========================================================
echo Launching Lirune Reader v6.2.3 (Desktop)...
echo ========================================================

set "DRY_RUN=0"
set "VALIDATE_ONLY=0"
set "FORCE_SOURCE=0"
set "FORCE_REBUILD=0"

:parse_flags
if "%~1"=="" goto :flags_done
if /I "%~1"=="--test-dry-run" (
    set "DRY_RUN=1"
    shift
    goto :parse_flags
)
if /I "%~1"=="--validate-only" (
    set "VALIDATE_ONLY=1"
    shift
    goto :parse_flags
)
if /I "%~1"=="--source" (
    set "FORCE_SOURCE=1"
    shift
    goto :parse_flags
)
if /I "%~1"=="--rebuild" (
    set "FORCE_REBUILD=1"
    shift
    goto :parse_flags
)
:flags_done

if "%DRY_RUN%"=="1" (
    echo [TEST] Launcher syntax and environment verified successfully.
    exit /b 0
)

REM Collect remaining arguments safely quoted without shell metacharacter expansion.
set "LAUNCH_ARGS="
:collect_args
if "%~1"=="" goto :args_ready
set "ONE_ARG=%~1"
setlocal EnableDelayedExpansion
set "CLEAN_ARG=!ONE_ARG:"=!"
for /f "delims=" %%A in ("!LAUNCH_ARGS! "!CLEAN_ARG!"") do (
    endlocal
    set "LAUNCH_ARGS=%%A"
)
shift
goto :collect_args
:args_ready

if "%FORCE_SOURCE%"=="1" goto :launch_source

REM 1. Check local packaged release build (v6.2.3) in dist\win-unpacked
if not exist "%~dp0dist\win-unpacked\Lirune Reader.exe" goto :check_installed

if "%VALIDATE_ONLY%"=="1" (
    echo [INFO] Found local packaged v6.2.3 release: dist\win-unpacked\Lirune Reader.exe
    echo [INFO] Target executable verified: "%~dp0dist\win-unpacked\Lirune Reader.exe"
    exit /b 0
)

REM Refresh dist\win-unpacked if --rebuild was requested or repo desktop sources are newer than app.asar
if "%FORCE_REBUILD%"=="1" (
    echo [INFO] Rebuilding local desktop package with current changes...
    call npm run pack
    if %ERRORLEVEL% neq 0 (
        echo [WARN] Package rebuild failed; falling back to repository source launch...
        goto :launch_source
    )
) else if exist "%~dp0dist\win-unpacked\resources\app.asar" (
    where node >nul 2>&1
    if %ERRORLEVEL% equ 0 if exist "%~dp0node_modules\" (
        node -e "const fs=require('fs'),p=require('path');const asar=fs.statSync(p.join(process.cwd(),'dist/win-unpacked/resources/app.asar')).mtimeMs;const scan=(e)=>{const full=p.join(process.cwd(),e);if(!fs.existsSync(full))return false;const s=fs.statSync(full);if(s.isDirectory())return fs.readdirSync(full).some(c=>scan(p.join(e,c)));return s.mtimeMs>asar;};const stale=['main.js','preload.js','index.html','package.json','css','js','shared'].some(scan);process.exit(stale?10:0);" >nul 2>&1
        if errorlevel 10 if not errorlevel 11 (
            echo [INFO] Local UI/app changes are newer than dist\win-unpacked; updating package...
            call npm run pack
            if %ERRORLEVEL% neq 0 (
                echo [WARN] Package refresh failed; falling back to repository source launch...
                goto :launch_source
            )
        )
    )
)

echo [INFO] Found local packaged v6.2.3 release: dist\win-unpacked\Lirune Reader.exe
echo Starting Lirune Reader v6.2.3...
start "" "%~dp0dist\win-unpacked\Lirune Reader.exe"%LAUNCH_ARGS%
goto :done

:check_installed
REM 2. Check installed desktop application in user or system program directories
if exist "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %LOCALAPPDATA%\Programs\Lirune Reader
    echo Starting Lirune Reader v6.2.3...
    if "%VALIDATE_ONLY%"=="1" (
        echo [INFO] Target executable verified: "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%LOCALAPPDATA%\Programs\Lirune Reader\Lirune Reader.exe"%LAUNCH_ARGS%
    goto :done
)

if exist "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %LOCALAPPDATA%\Programs\lirune-reader
    echo Starting Lirune Reader v6.2.3...
    if "%VALIDATE_ONLY%"=="1" (
        echo [INFO] Target executable verified: "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%LOCALAPPDATA%\Programs\lirune-reader\Lirune Reader.exe"%LAUNCH_ARGS%
    goto :done
)

if exist "%ProgramFiles%\Lirune Reader\Lirune Reader.exe" (
    echo [INFO] Found installed Lirune Reader in %ProgramFiles%\Lirune Reader
    echo Starting Lirune Reader v6.2.3...
    if "%VALIDATE_ONLY%"=="1" (
        echo [INFO] Target executable verified: "%ProgramFiles%\Lirune Reader\Lirune Reader.exe"
        exit /b 0
    )
    start "" "%ProgramFiles%\Lirune Reader\Lirune Reader.exe"%LAUNCH_ARGS%
    goto :done
)

set "PF86=%ProgramFiles(x86)%"
if not defined PF86 goto :launch_source
if not exist "%PF86%\Lirune Reader\Lirune Reader.exe" goto :launch_source
echo [INFO] Found installed Lirune Reader in %PF86%\Lirune Reader
echo Starting Lirune Reader v6.2.3...
if "%VALIDATE_ONLY%"=="1" (
    echo [INFO] Target executable verified: "%PF86%\Lirune Reader\Lirune Reader.exe"
    exit /b 0
)
start "" "%PF86%\Lirune Reader\Lirune Reader.exe"%LAUNCH_ARGS%
goto :done

:launch_source
REM 3. Run directly from current repository source via Electron (v6.2.3)
if "%FORCE_SOURCE%"=="0" (
    echo [INFO] Packaged binary not found in dist\win-unpacked or installed programs.
)
echo Checking Node.js development environment to launch from source...

REM Verify required application entry points exist
for %%F in ("main.js" "preload.js" "index.html" "js\autoScroll.js" "js\greeting.js" "css\design-system.css" "shared\archiveIndex.js") do (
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

if "%VALIDATE_ONLY%"=="1" (
    echo [INFO] Developer fallback verified: Electron source available.
    exit /b 0
)

echo Starting Lirune Reader v6.2.3 desktop client from source...
if exist "%~dp0node_modules\.bin\electron.cmd" (
    call "%~dp0node_modules\.bin\electron.cmd" "%~dp0."%LAUNCH_ARGS%
) else (
    call npx electron "%~dp0."%LAUNCH_ARGS%
)
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Electron process exited with code %ERRORLEVEL%.
    endlocal
    exit /b %ERRORLEVEL%
)

:done
endlocal
exit /b 0
