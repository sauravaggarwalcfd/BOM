@echo off
title Dyeing BOM Manager - Installation

echo ============================================
echo   DYEING BOM MANAGER - First Time Setup
echo ============================================
echo.

:: Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation!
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

echo Python and Node.js found!
echo.

:: Navigate to backend directory
cd /d "%~dp0backend"

:: Create virtual environment
echo [1/4] Creating Python virtual environment...
python -m venv venv

:: Activate and install dependencies
echo [2/4] Installing Python dependencies...
call venv\Scripts\activate.bat
pip install -r requirements.txt

:: Navigate to frontend directory
cd /d "%~dp0frontend"

:: Install npm dependencies
echo [3/4] Installing npm dependencies...
call npm install

echo.
echo [4/4] Setup complete!
echo.
echo ============================================
echo   NEXT STEPS:
echo ============================================
echo.
echo 1. Set up Google Sheets API:
echo    - Go to: https://console.cloud.google.com/
echo    - Enable "Google Sheets API"
echo    - Create a Service Account
echo    - Download the JSON key file
echo    - Rename it to "credentials.json"
echo    - Place it in the "backend" folder
echo.
echo 2. Configure the application:
echo    - Open "backend\.env" in a text editor
echo    - Replace "your_spreadsheet_id_here" with your actual Spreadsheet ID
echo    - (The ID is in the URL: docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit)
echo.
echo 3. Share your spreadsheet:
echo    - Open your Google Spreadsheet
echo    - Click "Share"
echo    - Add the service account email (from credentials.json)
echo    - Give it "Editor" access
echo.
echo 4. Run the application:
echo    - Double-click "start.bat"
echo    - Or run: start.bat
echo.
echo ============================================
pause
