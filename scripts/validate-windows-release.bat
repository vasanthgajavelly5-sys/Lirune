@echo off
setlocal EnableExtensions EnableDelayedExpansion

rem Resolve repository root from script location
for %%I in ("%~dp0..") do set "REPO_ROOT=%%~fI"
pushd "%REPO_ROOT%" || exit /b 1

set "WITH_PACKAGE=0"
for %%A in (%*) do (
  if /I "%%~A"=="--with-package" set "WITH_PACKAGE=1"
)

set "LOG_DIR=%REPO_ROOT%\.local-private\campaign-reports\validation"
if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"

for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%T"
if "%STAMP%"=="" set "STAMP=manual"
set "LOG_FILE=%LOG_DIR%\windows-bat-%STAMP%.log"
set "SUMMARY_FILE=%LOG_DIR%\windows-bat-%STAMP%.summary.tmp"
if exist "%SUMMARY_FILE%" del /f /q "%SUMMARY_FILE%"

set /a TOTAL_STEPS=0
set /a FAIL_COUNT=0

> "%LOG_FILE%" echo ==================================================================
>> "%LOG_FILE%" echo Lirune Windows Release Validation (%STAMP%)
>> "%LOG_FILE%" echo Root: %REPO_ROOT%
>> "%LOG_FILE%" echo ==================================================================
echo Lirune Windows Release Validation started. Log: %LOG_FILE%

call :run_step "Lint and syntax checks" "npm run lint"
call :run_step "Desktop TypeScript check" "npm run check:types"
call :run_step "Modernization check" "npm run check:modernization"
call :run_step "i18n parity check" "node scripts/check-i18n.js"
call :run_step "Format catalogue parity" "npm run validate:formats"
call :run_step "Dependency cruiser boundaries" "npx --no-install depcruise --config .dependency-cruiser.cjs main.js preload.js js shared"
call :run_step "Production dependency audit" "npm run audit:prod"
call :run_step "Desktop unit and integration tests" "npm test"
call :run_step "Windows launcher dry-run check" "%REPO_ROOT%\Launch-Lirune.bat --test-dry-run"
call :run_step "Windows launcher validation check" "%REPO_ROOT%\Launch-Lirune.bat --validate-only"
call :run_step "Windows Electron CDP E2E tests" "npm run test:e2e"
call :run_step "Release configuration check" "npm run validate:release:config"

if "%WITH_PACKAGE%"=="1" (
  call :run_step "Packaged NSIS EXE validation" "npm run validate:release"
  call :run_step "Packaged APPX Store validation" "npm run validate:release:store"
)

>> "%LOG_FILE%" echo.
>> "%LOG_FILE%" echo ==================== VALIDATION SUMMARY ====================
type "%SUMMARY_FILE%" >> "%LOG_FILE%"
>> "%LOG_FILE%" echo Total Steps: !TOTAL_STEPS!, Failures: !FAIL_COUNT!

echo.
echo ==================== VALIDATION SUMMARY ====================
type "%SUMMARY_FILE%"
echo Total Steps: !TOTAL_STEPS!, Failures: !FAIL_COUNT!
echo Log file: %LOG_FILE%

if exist "%SUMMARY_FILE%" del /f /q "%SUMMARY_FILE%"
popd
if !FAIL_COUNT! GTR 0 exit /b 1
exit /b 0

:run_step
set /a TOTAL_STEPS+=1
set "STEP_NAME=%~1"
set "STEP_CMD=%~2"
>> "%LOG_FILE%" echo.
>> "%LOG_FILE%" echo --- [%TOTAL_STEPS%] %STEP_NAME% : %STEP_CMD% ---
echo [%TOTAL_STEPS%] Running: %STEP_NAME%...
cmd /c "%STEP_CMD%" >> "%LOG_FILE%" 2>&1
set "STEP_RC=!ERRORLEVEL!"
if "!STEP_RC!"=="0" (
  echo   [PASS] %STEP_NAME% ^(exit 0^)
  >> "%LOG_FILE%" echo [PASS] %STEP_NAME% ^(exit 0^)
  >> "%SUMMARY_FILE%" echo [PASS] %STEP_NAME% ^(exit 0^)
) else (
  set /a FAIL_COUNT+=1
  echo   [FAIL] %STEP_NAME% ^(exit !STEP_RC!^)
  >> "%LOG_FILE%" echo [FAIL] %STEP_NAME% ^(exit !STEP_RC!^)
  >> "%SUMMARY_FILE%" echo [FAIL] %STEP_NAME% ^(exit !STEP_RC!^)
)
exit /b 0
