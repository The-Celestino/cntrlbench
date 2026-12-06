@echo off
setlocal
if exist "%~dp0toolbox-controle\Abrir-Toolbox.cmd" goto iniciar
echo Extraia todo o ZIP e abra este iniciador pela pasta extraida.
pause
exit /b 1

:iniciar
call "%~dp0toolbox-controle\Abrir-Toolbox.cmd" %*
exit /b %errorlevel%
