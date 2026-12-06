"""Abre fontes para edição e executa projetos Python locais de origem conhecida."""

from base64 import b64decode, b64encode
import binascii
from io import BytesIO
import json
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
LIMITE_DADOS = 4 * 1024**2      # arquivos de dados (diagramas, CSV...) levados junto ao projeto
LIMITE_ARQUIVOS_DADOS = 40
LIMITE_JSON = 14 * 1024**2
NAO_EXECUTAVEIS = {"LEIA-ME.txt", "relatorio.json", "requirements.txt"}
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
except (SystemExit, KeyboardInterrupt):
    raise
except BaseException as erro:
    # Mostra só as linhas do projeto: as camadas do runpy e do executor não ajudam a achar o erro.
    import traceback
    quadros = [quadro for quadro in traceback.extract_tb(erro.__traceback__)
               if Path(quadro.filename).is_absolute() and Path(quadro.filename).resolve().is_relative_to(raiz.resolve())]
    # Módulos de apoio gerados pela toolbox (_operacoes_matlab.py...) ficam de fora quando há código do usuário.
    quadros = [quadro for quadro in quadros if not Path(quadro.filename).name.startswith("_")] or quadros
    texto = ["Traceback (most recent call last):\\n", *traceback.format_list(quadros)] if quadros else []
    sys.stderr.write("".join(texto + traceback.format_exception_only(erro)))
    sys.exit(1)
finally:
    graficos = sys.modules.get("matplotlib.pyplot")
    if graficos:
        for indice, numero in enumerate(graficos.get_fignums()[:3], 1):
            graficos.figure(numero).savefig(artefatos / f"figura-{indice}.png", dpi=95)
"""


def _caminho(nome, python=True):
    if not isinstance(nome, str) or len(nome) > 256 or (python and not nome.lower().endswith(".py")):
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


def _notas(relatorio):
    """Notas da conversão por arquivo Python: o que corrigir (com a linha) e as demais informações."""
    try:
        conversao = json.loads(relatorio.decode("utf-8")).get("conversao", [])
    except (UnicodeError, ValueError, AttributeError):
        return {}
    notas = {}
    for item in conversao if isinstance(conversao, list) else []:
        if not isinstance(item, dict) or not isinstance(item.get("python"), str):
            continue
        origem = str(item.get("origem", "")).split("!/")[-1].rsplit("/", 1)[-1]
        nota = notas.setdefault(item["python"], {"origens": [], "estado": str(item.get("estado", "")),
                                                 "acoes": [], "pendencias": [], "avisos": []})
        secao = f" · {item['secao']}" if isinstance(item.get("secao"), str) else ""
        linhas = item.get("linhas")
        if isinstance(linhas, list) and len(linhas) == 2:
            secao += f", linhas {linhas[0]}–{linhas[1]}"
        nota["origens"].append(origem + secao)
        for acao in item.get("acoes") or []:
            if isinstance(acao, dict):
                nota["acoes"].append({chave: acao.get(chave) for chave in ("linha", "descricao", "atual", "codigo")})
        for pendencia in item.get("pendencias") or []:
            if isinstance(pendencia, dict):
                linha = f"{origem}, linha {pendencia.get('linha')}: " if pendencia.get("linha") else f"{origem}: "
                nota["pendencias"].append(linha + str(pendencia.get("motivo")))
        nota["avisos"] += [f"{origem}: {aviso}" for aviso in item.get("avisos") or []]
    for nota in notas.values():
        nota["avisos"] = nota["avisos"][:20]
    return notas


def _validar_dados(dados, arquivos):
    """Arquivos de dados em base64. Devolve {nome: bytes}."""
    if dados is None:
        return {}
    if not isinstance(dados, dict) or len(dados) > LIMITE_ARQUIVOS_DADOS:
        raise ValueError(f"O editor leva até {LIMITE_ARQUIVOS_DADOS} arquivos de dados.")
    nomes_codigo = {nome.casefold() for nome in arquivos}
    decodificados, total = {}, 0
    for nome, conteudo in dados.items():
        _caminho(nome, python=False)
        if nome.lower().endswith(".py") or nome.casefold() in nomes_codigo:
            raise ValueError("Um arquivo de dados não pode ter o nome de uma fonte Python.")
        try:
            bruto = b64decode(conteudo, validate=True)
        except (binascii.Error, TypeError, ValueError) as erro:
            raise ValueError("Um arquivo de dados do projeto está corrompido.") from erro
        total += len(bruto)
        if total > LIMITE_DADOS:
            raise ValueError("Os arquivos de dados excedem 4 MiB.")
        decodificados[nome] = bruto
    return decodificados


def abrir(nome, dados):
    extras, notas = {}, {}
    if nome.lower().endswith(".py"):
        if len(dados) > LIMITE_CODIGO:
            raise ValueError("O editor suporta até 256 KiB por fonte Python.")
        arquivos = {nome: _texto(dados)}
        outros = 0
    elif nome.lower().endswith(".zip"):
        arquivos = {}
        tamanho = outros = tamanho_extras = 0
        try:
            with ZipFile(BytesIO(dados)) as pacote:
                for membro in pacote.infolist():
                    if membro.is_dir():
                        continue
                    nome_interno = membro.filename
                    if nome_interno == "relatorio.json" and membro.file_size <= LIMITE_CODIGO * 8:
                        notas = _notas(pacote.read(membro))
                    if not nome_interno.lower().endswith(".py"):
                        if nome_interno in NAO_EXECUTAVEIS:
                            continue
                        # Dados do projeto (diagramas, CSV...) vão junto para a execução, se couberem.
                        try:
                            _caminho(nome_interno, python=False)
                        except ValueError:
                            outros += 1
                            continue
                        if (len(extras) >= LIMITE_ARQUIVOS_DADOS
                                or tamanho_extras + membro.file_size > LIMITE_DADOS):
                            outros += 1
                            continue
                        tamanho_extras += membro.file_size
                        extras[nome_interno] = b64encode(pacote.read(membro)).decode("ascii")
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
    _validar_dados(extras, arquivos)
    return {"arquivos": arquivos, "dados": extras, "notas": notas, "outros": outros}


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
    extras = _validar_dados(dados.get("dados"), arquivos)
    ambiente = {chave: os.environ[chave] for chave in ("SYSTEMROOT", "WINDIR", "COMSPEC")
                if chave in os.environ}
    with TemporaryDirectory(prefix="cntrlbench-editor-") as temporaria:
        raiz = Path(temporaria)
        projeto = raiz / "projeto"
        artefatos = raiz / "artefatos"
        artefatos.mkdir()
        for nome, conteudo in extras.items():
            caminho = projeto.joinpath(*nome.split("/"))
            caminho.parent.mkdir(parents=True, exist_ok=True)
            caminho.write_bytes(conteudo)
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
