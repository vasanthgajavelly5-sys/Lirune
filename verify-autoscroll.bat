@echo off
setlocal
title Lirune Reader - Auto-Scroll Verification
cd /d "%~dp0"

echo ========================================================
echo Lirune Reader - Auto-Scroll Cross-Platform Verification
echo ========================================================

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [FAIL] Node.js was not found in PATH.
    exit /b 1
)

for %%F in ("test\unit\auto-scroll.test.js" "mobile\tests\autoScroll.test.ts" "js\autoScroll.js" "mobile\services\reader\autoScroll.ts") do (
    if not exist "%~dp0%%~F" (
        echo [FAIL] Required Auto-Scroll file missing: "%~dp0%%~F"
        exit /b 1
    )
)

if "%~1"=="--test-dry-run" (
    echo [PASS] Auto-Scroll verification launcher syntax and files verified.
    exit /b 0
)

echo [1/6] Running desktop lint...
call npm run lint
if %ERRORLEVEL% neq 0 goto :failed

echo [2/6] Running modernization gate...
call npm run check:modernization
if %ERRORLEVEL% neq 0 goto :failed

echo [3/6] Running desktop Auto-Scroll unit tests...
call node --test "%~dp0test\unit\auto-scroll.test.js"
if %ERRORLEVEL% neq 0 goto :failed

echo [4/6] Running mobile Auto-Scroll unit and WebView script tests...
pushd "%~dp0mobile"
call node --test tests\autoScroll.test.ts
set "MOB_ERR=%ERRORLEVEL%"
popd
if %MOB_ERR% neq 0 goto :failed

echo [5/6] Running mobile TypeScript check...
call npm --prefix "%~dp0mobile" run typecheck
if %ERRORLEVEL% neq 0 goto :failed

echo [6/6] Running PDF.js integrity check...
call npm --prefix "%~dp0mobile" run check:pdfjs
if %ERRORLEVEL% neq 0 goto :failed

echo ========================================================
echo PASS: All Auto-Scroll verification checks succeeded!
echo ========================================================
endlocal
exit /b 0

:failed
echo ========================================================
echo FAIL: Auto-Scroll verification failed!
echo ========================================================
endlocal
exit /b 1
