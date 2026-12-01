"""Prepara um projeto Python com diagnóstico de cada fonte MATLAB."""

from collections import defaultdict
from dataclasses import dataclass, field
from graphlib import CycleError, TopologicalSorter
import json
from pathlib import Path, PurePosixPath
import re
from zipfile import ZIP_DEFLATED, ZipFile

from conversor import assinatura, nome_python, traduzir
from inventario import inspecionar


@dataclass
class Fonte:
    caminho: str
    texto: str
    modulo: str
    funcao: tuple | None
    codigo: str | None = None
    pendencias: list = field(default_factory=list)
    dependencias: set = field(default_factory=set)


def decodificar(dados):
    if dados.startswith((bytes.fromhex("fffe"), bytes.fromhex("feff"))):
        return dados.decode("utf-16", errors="replace")
    try:
        return dados.decode("utf-8-sig")
    except UnicodeDecodeError:
        return dados.decode("cp1252", errors="replace")


def montar_projeto(nome, dados):
    fontes = {}
    repetidos = set()

    def registrar(caminho, conteudo):
        if caminho in fontes:
            repetidos.add(caminho)
            return
        texto = decodificar(conteudo)
        base = re.sub(r"[^A-Za-z0-9_]", "_", PurePosixPath(caminho).stem)
        modulo = f"fonte_{len(fontes) + 1:03d}_{base}"
        fontes[caminho] = Fonte(caminho, texto, modulo, assinatura(texto))

    inventario = inspecionar(nome, dados, registrar)
    por_funcao = defaultdict(list)
    for fonte in fontes.values():
        if fonte.funcao and PurePosixPath(fonte.caminho).stem == fonte.funcao[0]:
            por_funcao[fonte.funcao[0]].append(fonte)
    for fonte in fontes.values():
        if fonte.caminho in repetidos:
            fonte.pendencias.append({
                "linha": 0, "trecho": "", "motivo": "O ZIP repete este mesmo caminho."
            })
            continue
        pasta = PurePosixPath(fonte.caminho).parent
        nomes = {}
        for funcao, candidatos in por_funcao.items():
            locais = [item for item in candidatos
                       if PurePosixPath(item.caminho).parent == pasta]
            # Neste protótipo, a pasta da fonte representa o caminho de busca.
            if len(locais) == 1:
                nomes[funcao] = locais[0]
        aridades = {funcao: (len(item.funcao[1]), len(item.funcao[2])) for funcao, item in nomes.items()}
        fonte.codigo, fonte.pendencias, dependencias = traduzir(fonte.texto, aridades)
        fonte.dependencias = {nomes[funcao].caminho for funcao in dependencias}

    # Bloqueia ciclos de importação antes de propagar dependências inválidas.
    grafo = {fonte.caminho: fonte.dependencias for fonte in fontes.values()
             if fonte.codigo is not None}
    while True:
        try:
            TopologicalSorter(grafo).prepare()
        except CycleError as erro:
            for caminho in set(erro.args[1]):
                fontes[caminho].codigo = None
                fontes[caminho].pendencias.append({
                    "linha": 0, "trecho": caminho,
                    "motivo": "Dependência circular entre funções MATLAB.",
                })
                grafo.pop(caminho, None)
        else:
            break

    # Propaga falhas aos chamadores antes de escrever qualquer fonte.
    houve_bloqueio = True
    while houve_bloqueio:
        houve_bloqueio = False
        for fonte in fontes.values():
            if fonte.codigo is None:
                continue
            for caminho in sorted(fonte.dependencias):
                if fontes[caminho].codigo is None:
                    fonte.codigo = None
                    fonte.pendencias.append({
                        "linha": 0, "trecho": caminho,
                        "motivo": "A função auxiliar foi localizada, mas sua conversão ficou bloqueada.",
                    })
                    houve_bloqueio = True
                    break

    resultado = []
    programas = {}
    for fonte in fontes.values():
        caminho_py = f"{fonte.modulo}.py" if fonte.codigo is not None else None
        avisos = []
        if fonte.funcao and "flag" in fonte.funcao[1]:
            avisos.append("Função com argumento flag. O Python gerado cobre a lógica MATLAB "
                          "quando chamada diretamente. Portar o diagrama exige um adaptador Simulink.")
        if re.search(r"\btfdata\s*\([^\r\n]*,\s*'v'\s*\)", fonte.texto):
            avisos.append("tfdata(..., 'v') requer um canal SISO. Se a planta é MIMO, "
                          "selecione explicitamente a entrada e saída ou use tfdata sem 'v'.")
        resultado.append({
            "origem": fonte.caminho,
            "tipo": "função" if fonte.funcao else "script",
            "estado": "Gerado, sem referência MATLAB" if caminho_py else "Bloqueado",
            "python": caminho_py,
            "dependencias": sorted(fonte.dependencias),
            "pendencias": fonte.pendencias,
            "avisos": avisos,
        })
        if caminho_py:
            imports = []
            for caminho in sorted(fonte.dependencias):
                auxiliar = fontes[caminho]
                if auxiliar is not fonte:
                    imports.append(f"from {auxiliar.modulo} import {nome_python(auxiliar.funcao[0])}")
            programas[caminho_py] = "\n".join([*imports, fonte.codigo])

    resumo = {
        "fontes_m": len(resultado),
        "arquivos_python": len(programas),
        "fontes_bloqueadas": len(resultado) - len(programas),
        "equivalencia_matlab_validada": False,
    }
    return {"inventario": inventario, "conversao": resultado, "resumo": resumo}, programas


def salvar_projeto(destino, relatorio, programas):
    precisa_apoio = any("import _operacoes_matlab" in codigo for codigo in programas.values())
    codigo_total = "\n".join(programas.values())
    requisitos = {
        "numpy": precisa_apoio or "import numpy" in codigo_total,
        "scipy": bool(re.search(r"_matlab\.(?:ode45|fsolve)\(|import scipy", codigo_total)),
        "control": bool(re.search(
            r"_matlab\.(?:ss|tf|ssdata|tfdata|lqr|dlqr|acker|place|step|plot_step|c2d|propriedade)\(|import control",
            codigo_total,
        )),
        "sympy": bool(re.search(r"_matlab\.(?:simbolos|jacobiana)\(", codigo_total)),
        "matplotlib": "import matplotlib" in codigo_total,
    }
    instrucoes = (
        "Abra relatorio.json para localizar o script gerado e os motivos dos bloqueios.\n"
        "Extraia os arquivos para uma pasta única. Se houver requirements.txt, instale com\n"
        "python -m pip install -r requirements.txt. Execute apenas projetos de origem conhecida.\n"
        "A classificação Gerado indica tradução estática e validação de sintaxe. A execução,\n"
        "o comportamento numérico e a equivalência ainda precisam de verificação por caso.\n"
        "A malha de tempo automática e os diagnósticos de solvers Python podem variar.\n"
    )
    with ZipFile(destino, "x", compression=ZIP_DEFLATED) as arquivo:
        arquivo.writestr("relatorio.json", json.dumps(relatorio, ensure_ascii=False, indent=2))
        arquivo.writestr("LEIA-ME.txt", instrucoes)
        if precisa_apoio:
            apoio = Path(__file__).with_name("_operacoes_matlab.py")
            arquivo.writestr(apoio.name, apoio.read_bytes())
        if any(requisitos.values()):
            arquivo.writestr("requirements.txt", "".join(
                f"{pacote}\n" for pacote, necessario in requisitos.items() if necessario))
        for nome, codigo in programas.items():
            arquivo.writestr(nome, codigo)
