"""Inventário estático de projetos MATLAB e Simulink, sem executar a entrada."""

from collections import Counter
from dataclasses import asdict, dataclass, field
from io import BytesIO
from pathlib import Path, PurePosixPath
import os
import re
import shutil
import stat
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

LIMITE_ARQUIVO = 32 * 1024**2
LIMITE_TOTAL = 128 * 1024**2
LIMITE_ITENS = 2500
LIMITE_NIVEIS = 3


@dataclass
class Item:
    caminho: str
    tipo: str
    estado: str
    motivo: str
    detalhes: dict = field(default_factory=dict)
    proximo_passo: str = ""


def decodificar(dados):
    if dados.startswith((b"\xff\xfe", b"\xfe\xff")):
        return dados.decode("utf-16", errors="replace")
    try:
        return dados.decode("utf-8-sig")
    except UnicodeDecodeError:
        return dados.decode("cp1252", errors="replace")


def tipo_arquivo(nome):
    caminho = PurePosixPath(nome.lower())
    if any(parte in {"slprj", "codegen"} or parte.endswith("_rtw") for parte in caminho.parts) or caminho.suffix == ".slxc":
        return "Cache Simulink"
    if re.search(r"\.(slx|mdl)(\.r\d{4}[ab])?$", caminho.name):
        return "Modelo Simulink"
    return {
        ".m": "Código MATLAB",
        ".mlx": "Live Script MATLAB",
        ".mat": "Dados MATLAB",
        ".mexw64": "Binário MEX",
        ".mexa64": "Binário MEX",
        ".mexmaci64": "Binário MEX",
        ".mexmaca64": "Binário MEX",
        ".p": "Código MATLAB protegido",
        ".sldd": "Dicionário de dados Simulink",
        ".csv": "Dados tabulares",
        ".xlsx": "Dados tabulares",
        ".pdf": "Documento",
        ".rar": "Arquivo RAR",
        ".zip": "Arquivo ZIP",
    }.get(caminho.suffix, "Arquivo auxiliar ou desconhecido")


def detalhes_simulink(nome, dados):
    blocos = Counter()
    referencias = set()
    eventos = {"PreLoadFcn", "PostLoadFcn", "InitFcn", "StartFcn", "StopFcn"}

    def analisar_xml(xml):
        if b"<!DOCTYPE" in xml.upper() or b"\x00" in xml:
            raise ValueError("XML usa codificação ou declaração fora da cobertura.")
        raiz = ElementTree.fromstring(xml)
        for elemento in raiz.iter():
            tag = elemento.tag.rsplit("}", 1)[-1]
            if tag == "Block":
                blocos[elemento.get("BlockType", "Não especificado")] += 1
            elif tag == "P":
                campo = elemento.get("Name")
                conteudo = (elemento.text or "").strip()
                if campo in eventos | {"FunctionName", "SourceBlock", "ModelName"} and conteudo:
                    referencias.add((campo, conteudo[:200]))

    if re.search(r"\.slx(?:\.r\d{4}[ab])?$", nome, flags=re.I):
        with ZipFile(BytesIO(dados)) as slx:
            componentes = [
                membro for membro in slx.infolist()
                if re.fullmatch(r"simulink/(?:blockdiagram|systems/system_[^/]+)\.xml", membro.filename)
            ]
            if not any(m.filename == "simulink/blockdiagram.xml" for m in componentes):
                raise ValueError("Falta simulink/blockdiagram.xml no contêiner SLX.")
            if any(m.flag_bits & 1 for m in componentes):
                raise ValueError("O XML interno do SLX está protegido por senha.")
            if sum(m.file_size for m in componentes) > LIMITE_ARQUIVO:
                raise ValueError("O XML interno do SLX excede o limite de leitura.")
            for membro in componentes:
                with slx.open(membro) as origem:
                    xml = origem.read(membro.file_size + 1)
                analisar_xml(xml)
        formato = "SLX (XML)"
    else:
        texto = dados.decode("utf-8-sig", errors="replace")
        if not re.search(r"(?m)^\s*(?:Model|Library)\s*\{", texto):
            raise ValueError("O texto não contém um cabeçalho Model ou Library MDL.")
        if "__MWOPC_PACKAGE_BEGIN__" in texto:
            partes = re.findall(
                rb"(?ms)^__MWOPC_PART_BEGIN__ /(?:simulink/blockdiagram|simulink/systems/system_[^/\r\n]+)\.xml[ \t]*\r?\n(.*?)(?=^__MWOPC_(?:PART_BEGIN|PACKAGE_END)__)",
                dados,
            )
            if not partes:
                raise ValueError("Componentes XML não encontrados no MDL OPC.")
            for xml in partes:
                analisar_xml(xml.strip())
            formato = "MDL (OPC/XML)"
        else:
            blocos.update(re.findall(r'(?m)^\s*BlockType\s+"?([\w]+)', texto))
            formato = "MDL (texto)"
            referencias.update(re.findall(
                r'(?m)^\s*(PreLoadFcn|PostLoadFcn|InitFcn|StartFcn|StopFcn|FunctionName|SourceBlock|ModelName)\s+"([^"\r\n]{1,200})"',
                texto,
            ))
    return {"formato": formato, "blocos_catalogados": sum(blocos.values()),
            "tipos_de_bloco": dict(sorted(blocos.items())),
            "referencias_declaradas": [{"campo": campo, "valor": valor}
                                       for campo, valor in sorted(referencias)[:100]]}


def classificar(nome, dados=None):
    tipo = tipo_arquivo(nome)
    if tipo == "Código MATLAB":
        texto = decodificar(dados or b"")
        linha = next((linha.strip() for linha in texto.splitlines()
                      if linha.strip() and not linha.lstrip().startswith("%")), "")
        if not linha:
            return Item(nome, tipo, "Vazio", "Não há instruções no arquivo.",
                        proximo_passo="Inclua o script ou a função .m com o código da versão original.")
        variante = "classe" if re.match(r"classdef\b", linha) else (
            "função" if re.match(r"function\b", linha) else "script")
        return Item(nome, f"{tipo} ({variante})", "Identificado",
                    "Fonte MATLAB em texto. O conversor pode tentar traduzir o código.")
    if tipo == "Modelo Simulink":
        try:
            detalhes = detalhes_simulink(nome, dados)
        except (BadZipFile, ElementTree.ParseError, RuntimeError, OSError, ValueError) as erro:
            motivo = ("O contêiner SLX está inválido ou incompleto." if isinstance(erro, BadZipFile)
                      else f"Não foi possível ler a estrutura do modelo: {erro}")
            return Item(nome, tipo, "Parcial", motivo,
                        proximo_passo="Abra o modelo no Simulink, salve uma nova cópia e envie o arquivo novamente.")
        return Item(nome, tipo, "Cobertura pendente",
                    "Blocos catalogados. A conversão depende das conexões, dos parâmetros e da cobertura de cada bloco.",
                    detalhes, "Inclua as funções e os arquivos de inicialização. Confira o relatório após a conversão.")
    motivos = {
        "Live Script MATLAB": ("Cobertura pendente", "O conversor precisa de código MATLAB em texto.",
                               "Exporte o Live Script como arquivo .m no MATLAB e envie esse arquivo."),
        "Binário MEX": ("Bloqueado", "O projeto inclui uma dependência compilada.",
                        "Obtenha o código-fonte da dependência ou identifique uma alternativa em Python."),
        "Código MATLAB protegido": ("Bloqueado", "O arquivo .p contém P-Code compilado.",
                                   "Inclua a fonte .m original, se estiver disponível."),
        "Dicionário de dados Simulink": ("Cobertura pendente", "O arquivo .sldd armazena parâmetros do modelo.",
                                       "Exporte os dados do dicionário e inclua-os no projeto."),
        "Cache Simulink": ("Ignorado", "Artefato auxiliar de compilação do Simulink.", ""),
    }
    estado, motivo, proximo_passo = motivos.get(tipo, ("Catalogado", "Registrado como possível material auxiliar.", ""))
    return Item(nome, tipo, estado, motivo, proximo_passo=proximo_passo)


def abrir_rar(conteudo):
    try:
        import rarfile
    except ImportError as erro:
        raise RuntimeError("Instale rarfile e um leitor RAR local ou envie um ZIP.") from erro
    if os.name == "nt" and not shutil.which(rarfile.UNRAR_TOOL):
        unrar = Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "WinRAR" / "UnRAR.exe"
        if unrar.is_file():
            rarfile.UNRAR_TOOL = str(unrar)
    return rarfile.RarFile(BytesIO(conteudo), crc_check=True, errors="strict")


def inspecionar(nome, dados, ao_ler_codigo=None, *, ao_ler_item=None):
    """Enumera membros dos arquivos compactados e identifica entradas sem executá-las."""
    itens = []
    bytes_lidos = 0

    def rejeitar(caminho, motivo, proximo_passo):
        itens.append(Item(caminho, tipo_arquivo(caminho), "Bloqueado", motivo,
                          proximo_passo=proximo_passo))

    def visitar(caminho, conteudo, nivel):
        nonlocal bytes_lidos
        tipo = tipo_arquivo(caminho)
        if len(conteudo) > LIMITE_ARQUIVO:
            rejeitar(caminho, "Arquivo maior que 32 MiB.", "Reduza o arquivo ou envie somente a parte necessária.")
            return
        if tipo not in {"Arquivo ZIP", "Arquivo RAR"}:
            if ao_ler_item is not None:
                ao_ler_item(caminho, conteudo)
            itens.append(classificar(caminho, conteudo))
            if tipo == "Código MATLAB" and ao_ler_codigo is not None:
                ao_ler_codigo(caminho, conteudo)
            return
        if nivel > LIMITE_NIVEIS:
            rejeitar(caminho, "Profundidade máxima de arquivos compactados atingida.",
                     "Extraia os pacotes internos e reúna as pastas necessárias em um único ZIP.")
            return
        total, problemas = 0, 0
        limite_itens = False
        zipado = tipo == "Arquivo ZIP"
        try:
            with (ZipFile(BytesIO(conteudo)) if zipado else abrir_rar(conteudo)) as arquivo:
                membros = arquivo.infolist()
                contagem = {}
                for membro in membros:
                    normalizado = membro.filename.replace(chr(92), "/").casefold()
                    contagem[normalizado] = contagem.get(normalizado, 0) + 1
                for membro in membros:
                    if total >= LIMITE_ITENS or len(itens) >= LIMITE_ITENS:
                        problemas += 1
                        limite_itens = True
                        break
                    total += 1
                    if membro.is_dir():
                        continue
                    nome_interno = membro.filename.replace(chr(92), "/")
                    alvo = f"{caminho}!/{nome_interno}"
                    partes = nome_interno.split("/")
                    link = (stat.S_ISLNK(membro.external_attr >> 16) if zipado else
                            membro.is_symlink() or bool(membro.file_redir) or not membro.is_file())
                    if (link or not nome_interno or any(parte in {"", ".", ".."}
                            or ":" in parte or any(ord(c) < 32 for c in parte)
                            for parte in partes)):
                        rejeitar(alvo, "Caminho inseguro, link ou entrada especial no arquivo.",
                                 "Crie um ZIP com cópias dos arquivos nas pastas do projeto.")
                    elif contagem[nome_interno.casefold()] > 1:
                        rejeitar(alvo, "Mais de uma entrada usa este caminho, inclusive diferenças de maiúsculas.",
                                 "Remova a cópia duplicada ou renomeie um dos arquivos e atualize as referências.")
                    elif (membro.flag_bits & 1 if zipado else membro.needs_password()):
                        rejeitar(alvo, "Item protegido por senha.",
                                 "Com a senha autorizada, extraia o conteúdo e envie um novo ZIP sem senha.")
                    elif membro.file_size < 0 or membro.file_size > LIMITE_ARQUIVO or bytes_lidos + membro.file_size > LIMITE_TOTAL:
                        rejeitar(alvo, "Limite de leitura do arquivo compactado excedido.",
                                 "Separe o pacote em partes e mantenha juntas as fontes e as dependências de cada parte.")
                    elif not zipado and (nome_interno.startswith("-") or any(c in nome_interno for c in "*?[]")):
                        rejeitar(alvo, "Nome ambíguo para seleção exata pelo leitor RAR.",
                                 "Recrie o pacote como ZIP ou use um nome simples para essa entrada.")
                    else:
                        try:
                            with arquivo.open(membro) as origem:
                                interno = origem.read(membro.file_size + 1)
                            if len(interno) != membro.file_size:
                                raise ValueError("O tamanho real diverge do tamanho declarado.")
                        except Exception as erro:
                            rejeitar(alvo, f"Falha de leitura ({type(erro).__name__}): {erro}",
                                     "Confira se consegue abrir esse arquivo e recrie o pacote a partir de uma cópia íntegra.")
                        else:
                            bytes_lidos += len(interno)
                            visitar(alvo, interno, nivel + 1)
                            continue
                    problemas += 1
        except (BadZipFile, OSError, EOFError, RuntimeError, ValueError) as erro:
            motivo = ("O pacote ZIP está inválido ou incompleto." if isinstance(erro, BadZipFile)
                      else f"Falha ao abrir o arquivo: {erro}")
            rejeitar(caminho, motivo,
                     "Confira se consegue extrair o pacote. Peça uma nova cópia ou recrie o arquivo como ZIP.")
            return
        except Exception as erro:
            if zipado or not type(erro).__module__.startswith("rarfile"):
                raise
            rejeitar(caminho, f"RAR inválido ou ilegível ({type(erro).__name__}): {erro}",
                     "Abra o RAR com um leitor compatível e compacte os arquivos novamente como ZIP.")
            return
        if not problemas and not any(not membro.is_dir() for membro in membros):
            itens.append(Item(caminho, tipo, "Vazio", "O pacote não contém arquivos.",
                              proximo_passo="Inclua as fontes .m ou os modelos .slx e .mdl com suas dependências."))
            return
        itens.append(Item(caminho, tipo, "Parcial" if problemas else "Inspecionado",
                          f"{total} entrada(s) visitada(s) de {len(membros)}; {problemas} falha(s) ou limite(s) direto(s).",
                          proximo_passo=("Divida o pacote em ZIPs menores para ler as entradas restantes." if limite_itens
                                         else "Veja o diagnóstico de cada entrada abaixo." if problemas else "")))

    visitar(nome, dados, 0)
    return [asdict(item) for item in itens]
