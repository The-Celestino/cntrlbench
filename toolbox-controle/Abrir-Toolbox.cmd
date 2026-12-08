@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0"
if errorlevel 1 goto erro_pasta
if not exist "requirements.txt" goto erro_arquivos
if not exist "servidor.py" goto erro_arquivos

set "ARGS=%*"
set "CLASSICO="
if not "%~1"=="" set "CLASSICO=sim"
if /i "%~1"=="/classico" call set "ARGS=%%ARGS:/classico=%%"
set "DADOS=%LOCALAPPDATA%\CntrlBench"
set "PYTHON_LOCAL=%DADOS%\Python313\python.exe"
set "POWERSHELL=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "BASE_PY="

if exist ".venv\Scripts\python.exe" (
    call :aceitar_python "%CD%\.venv\Scripts\python.exe"
    if not defined BASE_PY goto erro_venv
    goto abrir
)

call :aceitar_python "%PYTHON_LOCAL%"
if defined BASE_PY goto abrir

where.exe py.exe >nul 2>&1
if not errorlevel 1 (
    for %%V in (3.13 3.12 3.11) do (
        for /f "usebackq delims=" %%P in (
            `py -%%V -c "import sys; print(sys.executable)" 2^>nul`
        ) do (
            call :aceitar_python "%%P"
            if defined BASE_PY goto abrir
        )
    )
)

for /f "delims=" %%P in ('where.exe python.exe 2^>nul') do (
    if /i not "%%~dpP"=="%LOCALAPPDATA%\Microsoft\WindowsApps\" (
        call :aceitar_python "%%P"
        if defined BASE_PY goto abrir
    )
)

:instalar_python
if /i not "%PROCESSOR_ARCHITECTURE%"=="AMD64" if /i not "%PROCESSOR_ARCHITEW6432%"=="AMD64" goto erro_arquitetura
if not exist "instalador-python.sha256" goto erro_python
set "HASH_INSTALADOR="
set "NOME_INSTALADOR="
for /f "usebackq tokens=1,2" %%H in ("instalador-python.sha256") do (
    set "HASH_INSTALADOR=%%H"
    set "NOME_INSTALADOR=%%I"
)
if not defined NOME_INSTALADOR goto erro_python
set "INSTALADOR=%~dp0..\instaladores\%NOME_INSTALADOR%"
if not exist "%INSTALADOR%" goto erro_python
"%POWERSHELL%" -NoProfile -NonInteractive -Command "try { $sha=[Security.Cryptography.SHA256]::Create(); $hash=[BitConverter]::ToString($sha.ComputeHash([IO.File]::ReadAllBytes($env:INSTALADOR))).Replace('-',''); if ($hash -ne $env:HASH_INSTALADOR) { exit 1 } } catch { exit 1 }"
if errorlevel 1 goto erro_integridade
if not exist "%DADOS%\" mkdir "%DADOS%"
if not exist "%DADOS%\" goto erro_instalacao
echo Instalando o Python para a conta atual. Aguarde...
start "" /wait "%INSTALADOR%" /quiet /log "%DADOS%\instalador-python.log" InstallAllUsers=0 TargetDir="%DADOS%\Python313" PrependPath=0 Include_launcher=0 Include_test=0 Include_doc=0 Shortcuts=0
call :aceitar_python "%PYTHON_LOCAL%"
if not defined BASE_PY goto erro_instalacao

:abrir
if defined CLASSICO goto classico
if not exist "Abrir-Toolbox.pyw" goto classico
for %%P in ("%BASE_PY%") do set "BASE_PYW=%%~dpPpythonw.exe"
if not exist "%BASE_PYW%" goto classico
start "" "%BASE_PYW%" "%~dp0Abrir-Toolbox.pyw"
if errorlevel 1 goto classico
popd
exit /b 0

:classico
if not exist ".venv\Scripts\python.exe" (
    echo Criando o ambiente Python do CntrlBench...
    "%BASE_PY%" -m venv ".venv"
    if errorlevel 1 goto erro_criar
)
".venv\Scripts\python.exe" -c "from pathlib import Path; from hashlib import sha256; from importlib.util import find_spec; p = Path('.venv/cntrlbench-requirements.sha256'); instalado = p.is_file() and p.read_text(encoding='ascii').strip() == sha256(Path('requirements.txt').read_bytes()).hexdigest(); raise SystemExit(not (instalado and all(find_spec(n) for n in ('numpy', 'scipy', 'control', 'plotly', 'rarfile', 'sympy'))))" >nul 2>&1
if not errorlevel 1 goto executar

echo Preparando as dependencias do CntrlBench...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 goto erro_dependencias
".venv\Scripts\python.exe" -c "from pathlib import Path; from hashlib import sha256; Path('.venv/cntrlbench-requirements.sha256').write_text(sha256(Path('requirements.txt').read_bytes()).hexdigest(), encoding='ascii')"
if errorlevel 1 goto erro_dependencias

:executar
".venv\Scripts\python.exe" servidor.py %ARGS%
if errorlevel 1 goto erro_servidor
popd
exit /b 0

:aceitar_python
if not exist "%~1" exit /b 1
"%~1" -I -c "import sys, venv; raise SystemExit(sys.version_info[:2] not in ((3, 11), (3, 12), (3, 13)))" >nul 2>&1
if errorlevel 1 exit /b 1
set "BASE_PY=%~1"
exit /b 0

:erro_arquivos
echo Extraia todo o ZIP para uma pasta gravavel antes de abrir o inicializador.
goto falha
:erro_python
echo Nenhum Python compativel encontrado. Extraia o ZIP completo do CntrlBench, que inclui o instalador, ou instale Python 3.11, 3.12 ou 3.13.
goto falha
:erro_arquitetura
echo O instalador incluido e para Windows x64. Instale Python 3.11, 3.12 ou 3.13 compativel com este computador.
goto falha
:erro_integridade
echo O instalador do Python nao passou na verificacao. Obtenha e extraia uma nova copia do ZIP oficial.
goto falha
:erro_instalacao
echo O Python nao foi instalado. Confira o registro em "%DADOS%\instalador-python.log".
goto falha
:erro_criar
echo O ambiente virtual nao pode ser criado. Verifique a instalacao do Python e a permissao de escrita na pasta.
goto falha
:erro_venv
echo O ambiente .venv nao abriu. Renomeie essa pasta e execute novamente para recriar o ambiente.
goto falha
:erro_dependencias
echo A instalacao das dependencias falhou. Confira a conexao e os detalhes acima.
goto falha
:erro_servidor
echo O servidor nao iniciou. Se a porta estiver ocupada, use Abrir-Toolbox.cmd --porta 8766.
:falha
popd
:erro_pasta
if not "%~1"=="" exit /b 1
pause
exit /b 1
