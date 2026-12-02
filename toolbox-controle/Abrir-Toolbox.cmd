@echo off
setlocal
pushd "%~dp0"
if errorlevel 1 goto erro_pasta
if not exist "requirements.txt" goto erro_arquivos
if not exist "servidor.py" goto erro_arquivos
if exist ".venv\Scripts\python.exe" goto preparar

where py >nul 2>&1
if not errorlevel 1 (
    for %%V in (3.12 3.11) do (
        py -%%V --version >nul 2>&1
        if not errorlevel 1 (
            py -%%V -m venv ".venv"
            if errorlevel 1 goto erro_criar
            goto preparar
        )
    )
)

python -c "import sys; raise SystemExit(sys.version_info[:2] not in ((3, 11), (3, 12)))" >nul 2>&1
if errorlevel 1 goto erro_python
python -m venv ".venv"
if errorlevel 1 goto erro_criar

:preparar
".venv\Scripts\python.exe" -c "import sys; raise SystemExit(sys.version_info[:2] not in ((3, 11), (3, 12)))" >nul 2>&1
if errorlevel 1 goto erro_venv
".venv\Scripts\python.exe" -c "from pathlib import Path; from hashlib import sha256; from importlib.util import find_spec; p = Path('.venv/cntrlbench-requirements.sha256'); instalado = p.is_file() and p.read_text(encoding='ascii').strip() == sha256(Path('requirements.txt').read_bytes()).hexdigest(); raise SystemExit(not (instalado and all(find_spec(n) for n in ('numpy', 'scipy', 'control', 'plotly', 'rarfile', 'sympy'))))" >nul 2>&1
if not errorlevel 1 goto executar

echo Preparando as dependencias do CntrlBench...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 goto erro_dependencias
".venv\Scripts\python.exe" -c "from pathlib import Path; from hashlib import sha256; Path('.venv/cntrlbench-requirements.sha256').write_text(sha256(Path('requirements.txt').read_bytes()).hexdigest(), encoding='ascii')"
if errorlevel 1 goto erro_dependencias

:executar
".venv\Scripts\python.exe" servidor.py %*
if errorlevel 1 goto erro_servidor
popd
exit /b 0

:erro_arquivos
echo Extraia todo o ZIP para uma pasta gravavel antes de abrir o inicializador.
goto falha
:erro_python
echo Instale o Python 3.11 ou 3.12 e abra o inicializador novamente.
goto falha
:erro_criar
echo O ambiente virtual nao pode ser criado. Verifique a instalacao do Python e a permissao de escrita na pasta.
goto falha
:erro_venv
echo O ambiente .venv nao abriu com Python 3.11 ou 3.12. Renomeie essa pasta e execute novamente para recriar o ambiente.
goto falha
:erro_dependencias
echo A instalacao das dependencias falhou. Verifique a conexao e os detalhes acima.
goto falha
:erro_servidor
echo O servidor nao iniciou. Se a porta estiver ocupada, use Abrir-Toolbox.cmd --porta 8766.
:falha
popd
:erro_pasta
pause
exit /b 1
