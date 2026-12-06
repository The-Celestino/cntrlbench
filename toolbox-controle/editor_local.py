"""Abre fontes para edição e executa projetos Python locais de origem conhecida."""

from base64 import b64encode
from io import BytesIO
import os
from pathlib import Path, PureWindowsPath
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from tokenize import detect_encoding
from zipfile import BadZipFile, ZipFile


LIMITE_CODIGO = 256 * 1024
LIMITE_PROJETO = 4 * 1024**2
LIMITE_JSON = 8 * 1024**2
LIMITE_ARQUIVOS = 240
LIMITE_SAIDA = 64 * 1024
TEMPO_MAXIMO = 15

EXECUTOR = """
import runpy
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore", message=r"FigureCanvasAgg is non-interactive, and thus cannot be shown",
                        category=UserWarning)
alvo = Path(sys.argv[1])
artefatos = Path(sys.argv[2])
raiz = Path.cwd()
partes = alvo.relative_to(raiz).with_suffix("").parts
em_pacote = (
    len(partes) > 1 and partes[-1] != "__init__" and all(parte.isidentifier() for parte in partes)
    and all(raiz.joinpath(*partes[:i], "__init__.py").is_file() for i in range(1, len(partes)))
)
sys.path[:0] = [str(raiz), str(alvo.parent)] if em_pacote else [str(alvo.parent), str(raiz)]
sys.argv = [str(alvo)]
try:
    if em_pacote:
        runpy.run_module(".".join(partes), run_name="__main__", alter_sys=True)
    else:
        runpy.run_path(str(alvo), run_name="__main__")
finally:
    graficos = sys.modules.get("matplotlib.pyplot")
    if graficos:
        for indice, numero in enumerate(graficos.get_fignums()[:3], 1):
            graficos.figure(numero).savefig(artefatos / f"figura-{indice}.png", dpi=95)
"""


def _caminho(nome):
    if not isinstance(nome, str) or len(nome) > 256 or not nome.lower().endswith(".py"):
        raise ValueError("O projeto só pode conter nomes válidos de arquivos Python.")
    partes = nome.split("/")
    if any(
        not parte or parte in {".", ".."} or parte.endswith((".", " "))
        or PureWindowsPath(parte).is_reserved() or re.search(r'[\\:*?"<>|\x00-\x1f]', parte)
        for parte in partes
    ):
        raise ValueError("O projeto contém um caminho de arquivo inválido.")
    return partes


def _texto(dados):
    try:
        codificacao, _ = detect_encoding(BytesIO(dados).readline)
        texto = dados.decode(codificacao)
    except (LookupError, SyntaxError, UnicodeError) as erro:
        raise ValueError("Não foi possível ler a codificação de um arquivo Python.") from erro
    if "\x00" in texto:
        raise ValueError("O arquivo Python contém bytes nulos.")
    # O editor e os arquivos exportados trabalham em UTF-8.
    linhas = texto.splitlines(keepends=True)
    for indice in range(min(2, len(linhas))):
        if linhas[indice].lstrip().startswith("#"):
            linhas[indice] = re.sub(r"(coding[:=]\s*)[-\w.]+", r"\g<1>utf-8", linhas[indice], count=1)
    return "".join(linhas)


def _validar(arquivos):
    if not isinstance(arquivos, dict) or not 1 <= len(arquivos) <= LIMITE_ARQUIVOS:
        raise ValueError(f"Abra um projeto com 1 a {LIMITE_ARQUIVOS} fontes Python.")
    caminhos = set()
    pastas = set()
    total = 0
    for nome, texto in arquivos.items():
        partes = _caminho(nome)
        chave = nome.casefold()
        diretorios = {"/".join(partes[:i]).casefold() for i in range(1, len(partes))}
        if chave in caminhos or chave in pastas or diretorios & caminhos:
            raise ValueError("Há nomes de arquivo repetidos ou em conflito no projeto.")
        caminhos.add(chave)
        pastas.update(diretorios)
        if not isinstance(texto, str) or "\x00" in texto:
            raise ValueError("Uma das fontes Python contém texto inválido.")
        tamanho = len(texto.encode("utf-8"))
        total += tamanho
        if tamanho > LIMITE_CODIGO or total > LIMITE_PROJETO:
            raise ValueError("O editor suporta até 256 KiB por fonte e 4 MiB por projeto.")


def abrir(nome, dados):
    if nome.lower().endswith(".py"):
        if len(dados) > LIMITE_CODIGO:
            raise ValueError("O editor suporta até 256 KiB por fonte Python.")
        arquivos = {nome: _texto(dados)}
        outros = 0
    elif nome.lower().endswith(".zip"):
        arquivos = {}
        tamanho = outros = 0
        try:
            with ZipFile(BytesIO(dados)) as pacote:
                for membro in pacote.infolist():
                    if membro.is_dir():
                        continue
                    nome_interno = membro.filename
                    if not nome_interno.lower().endswith(".py"):
                        if nome_interno not in {"LEIA-ME.txt", "relatorio.json", "requirements.txt"}:
                            outros += 1
                        continue
                    _caminho(nome_interno)
                    tamanho += membro.file_size
                    if membro.file_size > LIMITE_CODIGO or tamanho > LIMITE_PROJETO or len(arquivos) >= LIMITE_ARQUIVOS:
                        raise ValueError("O ZIP excede o limite de fontes Python do editor.")
                    if nome_interno in arquivos:
                        raise ValueError("Há nomes de arquivo repetidos no ZIP.")
                    arquivos[nome_interno] = _texto(pacote.read(membro))
        except (BadZipFile, NotImplementedError, OSError, RuntimeError) as erro:
            raise ValueError("Não foi possível abrir o ZIP de fontes Python.") from erro
    else:
        raise ValueError("Selecione um arquivo .py ou um ZIP que contenha fontes Python.")
    _validar(arquivos)
    return {"arquivos": arquivos, "outros": outros}


def _ler_saida(arquivo):
    with arquivo.open("rb") as fluxo:
        return fluxo.read(LIMITE_SAIDA).decode("utf-8", errors="replace")


def _localizar_erro(mensagens, projeto, arquivos):
    quadros = re.findall(r'^\s+File "([^"\n]+)", line (\d+)', mensagens, re.MULTILINE)
    for nome, linha in reversed(quadros):
        try:
            relativo = Path(nome).relative_to(projeto).as_posix()
        except ValueError:
            continue
        if relativo in arquivos:
            return {"arquivo": relativo, "linha": int(linha)}
    return None


def executar(dados):
    if not isinstance(dados, dict) or dados.get("confirmado") is not True:
        raise ValueError("Confirme que confia no código antes de executar.")
    arquivos = dados.get("arquivos")
    _validar(arquivos)
    principal = dados.get("principal")
    if not isinstance(principal, str) or principal not in arquivos:
        raise ValueError("Selecione o arquivo Python que deseja executar.")
    ambiente = {chave: os.environ[chave] for chave in ("SYSTEMROOT", "WINDIR", "COMSPEC")
                if chave in os.environ}
    with TemporaryDirectory(prefix="cntrlbench-editor-") as temporaria:
        raiz = Path(temporaria)
        projeto = raiz / "projeto"
        artefatos = raiz / "artefatos"
        artefatos.mkdir()
        for nome, texto in arquivos.items():
            caminho = projeto.joinpath(*nome.split("/"))
            caminho.parent.mkdir(parents=True, exist_ok=True)
            caminho.write_text(texto, encoding="utf-8", newline="\n")
        ambiente.update(PATH=os.defpath, TEMP=str(raiz), TMP=str(raiz), TMPDIR=str(raiz),
                       HOME=str(raiz), USERPROFILE=str(raiz), MPLCONFIGDIR=str(raiz / "matplotlib"),
                       MPLBACKEND="Agg", OPENBLAS_NUM_THREADS="1")
        saida = raiz / "stdout.txt"
        erros = raiz / "stderr.txt"
        expirou = truncada = False
        with saida.open("wb") as stdout, erros.open("wb") as stderr:
            with subprocess.Popen(
                [sys.executable, "-I", "-u", "-X", "utf8", "-c", EXECUTOR,
                 str(projeto.joinpath(*principal.split("/"))), str(artefatos)],
                cwd=projeto, stdout=stdout, stderr=stderr, stdin=subprocess.DEVNULL,
                env=ambiente, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            ) as processo:
                inicio = monotonic()
                while processo.poll() is None:
                    expirou = monotonic() - inicio >= TEMPO_MAXIMO
                    truncada = max(saida.stat().st_size, erros.stat().st_size) > LIMITE_SAIDA
                    if expirou or truncada:
                        processo.kill()
                        break
                    sleep(.045)
                codigo = processo.wait()
        truncada = truncada or max(saida.stat().st_size, erros.stat().st_size) > LIMITE_SAIDA
        figuras = []
        for indice in range(1, 4):
            caminho = artefatos / f"figura-{indice}.png"
            if caminho.is_file() and caminho.stat().st_size <= 768 * 1024:
                figuras.append(b64encode(caminho.read_bytes()).decode("ascii"))
        mensagens = _ler_saida(erros)
        return {
            "codigo_saida": codigo,
            "stdout": _ler_saida(saida),
            "stderr": mensagens.replace(str(projeto), "[projeto]"),
            "local": _localizar_erro(mensagens, projeto, arquivos) if codigo != 0 else None,
            "expirou": expirou,
            "truncada": truncada,
            "figuras": figuras,
        }
