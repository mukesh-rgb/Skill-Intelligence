@echo off
REM Starts the backend and frontend in two windows. Close those windows to stop them.
start "Backend - Skill Intelligence" /d "%~dp0back-end" cmd /k "call venv\Scripts\activate.bat && uvicorn main:app --reload"
start "Frontend - Skill Intelligence" /d "%~dp0front-end" cmd /k "npm run dev"
echo Waiting for the app to start...
timeout /t 20 /nobreak >nul
start "" http://localhost:3000
