@echo off
rem Opens the FF12 Ivalice Item Tracker. Needs Python 3 (python.org or the Microsoft Store); nothing else to install.
cd /d "%~dp0"
where pyw >nul 2>nul && start "" pyw -3 "app\server.py" && exit /b
where pythonw >nul 2>nul && start "" pythonw "app\server.py" && exit /b
echo Python 3 was not found. Install it from https://www.python.org/downloads/ and start this again.
pause
