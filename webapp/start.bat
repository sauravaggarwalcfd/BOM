@echo off
title Dyeing BOM Manager

echo ============================================
echo   DYEING BOM MANAGER - Starting Application
echo ============================================
echo.

:: Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://www.python.org/downloads/
    pause
    exit /b 1
)

:: Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js 18+ from https://nodejs.org/
    pause
    exit /b 1
)

:: Navigate to backend directory
cd /d "%~dp0backend"

:: Create virtual environment if it doesn't exist
if not exist "venv" (
    echo Creating Python virtual environment...
    python -m venv venv
)

:: Activate virtual environment and install dependencies
echo Installing Python dependencies...
call venv\Scripts\activate.bat
pip install -r requirements.txt -q

:: Check if .env file exists
if not exist ".env" (
    echo.
    echo WARNING: .env file not found!
    echo Creating from template. Please edit backend\.env with your settings.
    copy .env.example .env
)

:: Start backend in background
echo Starting FastAPI backend on http://127.0.0.1:8000...
start /b cmd /c "call venv\Scripts\activate.bat && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

:: Navigate to frontend directory
cd /d "%~dp0frontend"

:: Install npm dependencies if node_modules doesn't exist
if not exist "node_modules" (
    echo Installing npm dependencies...
    call npm install
)

:: Wait a moment for backend to start
timeout /t 3 /nobreak >nul

:: Start frontend
echo Starting React frontend on http://localhost:5173...
echo.
echo ============================================
echo   Application is starting!
echo   - Frontend: http://localhost:5173
echo   - Backend API: http://127.0.0.1:8000/docs
echo ============================================
echo.
echo Press Ctrl+C to stop both servers.
echo.

call npm run dev

:: When frontend stops, also stop backend
taskkill /f /im python.exe >nul 2>&1
