@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto instalar
where py >nul 2>nul
if errorlevel 1 goto usar_python
py -3 -m venv ".venv"
if errorlevel 1 goto falha
goto instalar

:usar_python
python -m venv ".venv"
if errorlevel 1 goto falha

:instalar
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 goto falha
".venv\Scripts\python.exe" servidor.py
if errorlevel 1 goto falha
exit /b 0

:falha
echo Nao foi possivel iniciar a Toolbox. Verifique a instalacao do Python e as mensagens acima.
pause
exit /b 1
