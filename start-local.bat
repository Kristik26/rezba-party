@echo off
chcp 65001 >nul
title Řežba Party - Lokální server
cd /d "%~dp0"

echo ============================================
echo   ŘEZBA PARTY - Lokální herní server
echo ============================================
echo.
echo Na tomto PC otevři:
echo   http://localhost:8080
echo.
echo Na telefonu (stejná Wi-Fi) otevři jednu z adres:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
  for /f "tokens=*" %%b in ("%%a") do echo   http://%%b:8080
)
echo.
echo Pro zastavení stiskni Ctrl+C.
echo.

if exist "C:\Users\PC\AppData\Local\Programs\Python\Python312\python.exe" (
  "C:\Users\PC\AppData\Local\Programs\Python\Python312\python.exe" -m http.server 8080 --bind 0.0.0.0
) else (
  where py >nul 2>nul && (
    py -3 -m http.server 8080 --bind 0.0.0.0
  ) || (
    python -m http.server 8080 --bind 0.0.0.0
  )
)
pause
