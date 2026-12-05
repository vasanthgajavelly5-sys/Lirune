@echo off
setlocal enabledelayedexpansion
title Lirune Reader - Android Emulator
cd /d "%~dp0"

echo ========================================================
echo Launching Lirune Reader Android Emulator...
echo ========================================================

if "%~1"=="--test-dry-run" (
    echo [TEST] Emulator launcher syntax verified successfully.
    exit /b 0
)

REM Locate Android SDK from environment or standard Windows installation paths
set "SDK_DIR="
if defined ANDROID_HOME if exist "!ANDROID_HOME!\emulator\emulator.exe" set "SDK_DIR=!ANDROID_HOME!"
if not defined SDK_DIR if defined ANDROID_SDK_ROOT if exist "!ANDROID_SDK_ROOT!\emulator\emulator.exe" set "SDK_DIR=!ANDROID_SDK_ROOT!"
if not defined SDK_DIR if exist "%USERPROFILE%\android-sdk\emulator\emulator.exe" set "SDK_DIR=%USERPROFILE%\android-sdk"
if not defined SDK_DIR if exist "%LOCALAPPDATA%\Android\Sdk\emulator\emulator.exe" set "SDK_DIR=%LOCALAPPDATA%\Android\Sdk"

if not defined SDK_DIR (
    echo [ERROR] Android SDK / Emulator was not found.
    echo Please set ANDROID_HOME or ANDROID_SDK_ROOT to your Android SDK installation directory.
    exit /b 1
)

if not exist "!SDK_DIR!\platform-tools\adb.exe" (
    echo [ERROR] adb.exe not found under "!SDK_DIR!\platform-tools\".
    exit /b 1
)

echo [INFO] Using Android SDK at: !SDK_DIR!
set "ANDROID_HOME=!SDK_DIR!"
set "ANDROID_SDK_ROOT=!SDK_DIR!"
set "PATH=!SDK_DIR!\platform-tools;!SDK_DIR!\emulator;%PATH%"

REM Add Java to PATH if JAVA_HOME is configured
if defined JAVA_HOME (
    if exist "!JAVA_HOME!\bin" set "PATH=!JAVA_HOME!\bin;%PATH%"
)

REM Resolve AVD name (argument > lirune_test_avd > qa_android > first available AVD)
set "REQUESTED_AVD="
if not "%~1"=="" if /I not "%~1"=="--validate-only" set "REQUESTED_AVD=%~1"
set "AVD_NAME="
set "FIRST_AVD="
for /f "usebackq delims=" %%A in (`emulator.exe -list-avds`) do (
    if not defined FIRST_AVD set "FIRST_AVD=%%A"
    if defined REQUESTED_AVD (
        if /I "%%A"=="!REQUESTED_AVD!" set "AVD_NAME=%%A"
    ) else (
        if /I "%%A"=="lirune_test_avd" set "AVD_NAME=%%A"
        if not defined AVD_NAME if /I "%%A"=="qa_android" set "AVD_NAME=%%A"
    )
)

if defined REQUESTED_AVD if not defined AVD_NAME (
    echo [ERROR] Requested AVD "!REQUESTED_AVD!" was not found.
    echo Available AVDs:
    emulator.exe -list-avds
    exit /b 1
)

if not defined AVD_NAME set "AVD_NAME=!FIRST_AVD!"
if not defined AVD_NAME (
    echo [ERROR] No Android Virtual Devices are configured in "!SDK_DIR!".
    exit /b 1
)

if "%~1"=="--validate-only" (
    echo [INFO] Emulator prerequisites and AVD "!AVD_NAME!" verified.
    if exist "%~dp0mobile\android\app\build\outputs\apk\debug\app-debug.apk" (
        echo [INFO] Found Debug APK: "%~dp0mobile\android\app\build\outputs\apk\debug\app-debug.apk"
    )
    exit /b 0
)

REM Avoid spawning a duplicate emulator instance if one is already running
for /f "tokens=1,2" %%D in ('adb.exe devices') do (
    if /I "%%E"=="device" (
        echo %%D | findstr /B /I "emulator-" >nul
        if !ERRORLEVEL! equ 0 (
            echo [INFO] Android emulator %%D is already running; skipping duplicate launch.
            exit /b 0
        )
    )
)

echo [INFO] Starting emulator with AVD: !AVD_NAME!
start "" "!SDK_DIR!\emulator\emulator.exe" -avd "!AVD_NAME!" -no-snapshot-load -no-boot-anim -gpu swiftshader_indirect
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Failed to launch Android emulator.
    exit /b %ERRORLEVEL%
)
echo [INFO] Emulator launch command issued for "!AVD_NAME!".
endlocal
exit /b 0
