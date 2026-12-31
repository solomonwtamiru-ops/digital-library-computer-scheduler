@echo off
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "SRC_DIR=%SCRIPT_DIR%src\main\java"
set "OUT_DIR=%SCRIPT_DIR%out"
set "DATA_DIR=%SCRIPT_DIR%data"

if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%"

echo [AegisLab] Compiling pure JDK Java backend...
dir /s /b "%SRC_DIR%\*.java" > "%OUT_DIR%\sources.txt"
javac -encoding UTF-8 -d "%OUT_DIR%" @"%OUT_DIR%\sources.txt"
if errorlevel 1 (
  echo [AegisLab] Java compilation failed. Ensure JDK 17+ is installed and on PATH.
  exit /b 1
)

echo [AegisLab] Starting Java JDK HTTP server on http://localhost:8080 ...
java -cp "%OUT_DIR%" edu.sit.aegislab.server.AegisLabServer --data-dir="%DATA_DIR%" %*
