@echo off
REM One-time setup: installs the backend packages, including Sentence Transformers.
cd /d "%~dp0back-end"
call venv\Scripts\activate.bat
pip install -r requirements-ml.txt
echo.
echo Done. Now double-click start-app.bat
pause
