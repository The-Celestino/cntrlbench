"""Prepara um projeto Python com diagnóstico de cada fonte MATLAB."""

import base64
from collections import defaultdict
from dataclasses import dataclass, field
from graphlib import CycleError, TopologicalSorter
import json
from pathlib import Path, PurePosixPath
import re
from zipfile import ZIP_DEFLATED, ZipFile
import zlib

from conversor import assinatura, nome_python, traduzir
from inventario import decodificar, inspecionar, tipo_arquivo

FALTA_VARIAVEL = re.compile(r"Variável sem atribuição reconhecida: ([A-Za-z]\w*)\."
                            r"|Chamada a ([A-Za-z]\w*) sem equivalente implementado.*")
AVISO_ALEATORIO = ("Ruídos e sinais aleatórios do diagrama usam o gerador do NumPy: a semente é respeitada, "
                   "mas os valores sorteados não são os mesmos do MATLAB. Compare estatísticas e parâmetros "
                   "identificados, não amostra por amostra.")


@dataclass
class Fonte:
    caminho: str
    texto: str
    modulo: str
    funcao: tuple | None
    codigo: str | None = None
    pendencias: list = field(default_factory=list)
    dependencias: set = field(default_factory=set)
    externas: dict = field(default_factory=dict)   # variável -> caminho do diagrama que a produz
    diagrama: object = None                         # modelo Simulink, quando a fonte é um ensaio
    avisos: list = field(default_factory=list)


def _atribuidas(texto):
    """Nomes que um script MATLAB atribui no nível das instruções (aproximação estática)."""
    nomes = set()
    for linha in texto.splitlines():
        codigo = linha.partition("%")[0]
        for instrucao in re.split(r"[;,]", codigo):
            achado = re.match(r"\s*([A-Za-z]\w*)\s*(?:\([^)]*\))?\s*=(?!=)", instrucao)
            if achado:
                nomes.add(achado.group(1))
            multiplo = re.match(r"\s*\[([^\]]+)\]\s*=(?!=)", instrucao)
            if multiplo:
                nomes.update(re.findall(r"[A-Za-z]\w*", multiplo.group(1)))
    return nomes


def _modelos_do_projeto(brutos):
    """Lê os diagramas Simulink. Ignora cópias de versão (.mdl.r2014a) quando o original existe."""
    import _simulink

    escolhidos = {}
    for caminho in brutos:
        chave = re.sub(r"\.r\d{4}[ab]$", "", caminho, flags=re.I)
        if chave not in escolhidos or caminho == chave:
            escolhidos[chave] = caminho
    modelos, falhas = {}, {}
    for caminho in escolhidos.values():
        try:
            modelos[caminho] = _simulink.carregar(brutos[caminho], PurePosixPath(caminho).name)
        except Exception as erro:  # noqa: BLE001 - o inventário já reporta o arquivo
            falhas[caminho] = str(erro)[:300]
    return modelos, falhas


def montar_projeto(nome, dados):
    fontes = {}
    repetidos = set()
    brutos_simulink = {}

    def registrar(caminho, conteudo):
        if caminho in fontes:
            repetidos.add(caminho)
            return
        texto = decodificar(conteudo)
        base = re.sub(r"[^A-Za-z0-9_]", "_", PurePosixPath(caminho).stem)[:120]
        modulo = f"fonte_{len(fontes) + 1:03d}_{base}"
        fontes[caminho] = Fonte(caminho, texto, modulo, assinatura(texto))

    def guardar_item(caminho, conteudo):
        if tipo_arquivo(caminho) == "Modelo Simulink":
            brutos_simulink[caminho] = conteudo

    inventario = inspecionar(nome, dados, registrar, ao_ler_item=guardar_item)
    modelos, _ = _modelos_do_projeto(brutos_simulink) if brutos_simulink else ({}, {})
    saidas_por_pasta = defaultdict(dict)  # pasta -> {variável To Workspace: caminho do diagrama}
    for caminho, modelo in modelos.items():
        for variavel in modelo.variaveis_de_saida:
            saidas_por_pasta[PurePosixPath(caminho).parent].setdefault(variavel, caminho)

    por_funcao = defaultdict(list)
    for fonte in fontes.values():
        if fonte.funcao and PurePosixPath(fonte.caminho).stem == fonte.funcao[0]:
            por_funcao[fonte.funcao[0]].append(fonte)

    def funcoes_da_pasta(pasta):
        nomes = {}
        for funcao, candidatos in por_funcao.items():
            locais = [item for item in candidatos if PurePosixPath(item.caminho).parent == pasta]
            # Neste protótipo, a pasta da fonte representa o caminho de busca.
            if len(locais) == 1:
                nomes[funcao] = locais[0]
        return nomes

    for fonte in fontes.values():
        if fonte.caminho in repetidos:
            fonte.pendencias.append({
                "linha": 0, "trecho": "", "motivo": "O ZIP repete este mesmo caminho."
            })
            continue
        pasta = PurePosixPath(fonte.caminho).parent
        nomes = funcoes_da_pasta(pasta)
        aridades = {funcao: (len(item.funcao[1]), len(item.funcao[2])) for funcao, item in nomes.items()}
        disponiveis = saidas_por_pasta.get(pasta, {}) if not fonte.funcao else {}
        externas = set()
        for _ in range(5):
            fonte.codigo, fonte.pendencias, dependencias = traduzir(fonte.texto, aridades, externas)
            faltando = {achado.group(1) or achado.group(2) for pendencia in fonte.pendencias
                        if (achado := FALTA_VARIAVEL.fullmatch(pendencia["motivo"]))}
            novas = (faltando & set(disponiveis)) - externas
            if not novas:
                break
            externas |= novas
        fonte.externas = {variavel: disponiveis[variavel] for variavel in externas}
        fonte.dependencias = {nomes[funcao].caminho for funcao in dependencias}
        fonte.dependencias |= set(fonte.externas.values())

    # Diagramas cujas saídas alimentam algum script viram módulos de ensaio em Python.
    usados = {caminho for fonte in fontes.values() for caminho in fonte.externas.values()}
    for caminho in sorted(usados):
        fontes[caminho] = _montar_ensaio(caminho, modelos[caminho], brutos_simulink[caminho], fontes,
                                         funcoes_da_pasta(PurePosixPath(caminho).parent))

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
                    motivo = ("O diagrama Simulink que gera os dados deste script não pôde ser simulado."
                              if fontes[caminho].diagrama is not None else
                              "A função auxiliar foi localizada, mas sua conversão ficou bloqueada.")
                    fonte.pendencias.append({"linha": 0, "trecho": caminho, "motivo": motivo})
                    houve_bloqueio = True
                    break

    resultado = []
    programas = {}
    for fonte in fontes.values():
        ensaio = fonte.diagrama is not None
        caminho_py = f"{fonte.modulo}.py" if fonte.codigo is not None else None
        avisos = list(fonte.avisos)
        if fonte.funcao and "flag" in fonte.funcao[1]:
            avisos.append("Função com argumento flag. O Python gerado cobre a lógica MATLAB "
                          "quando chamada diretamente. Num diagrama, ela roda como S-function pelo ensaio.")
        if re.search(r"\btfdata\s*\([^\r\n]*,\s*'v'\s*\)", fonte.texto):
            avisos.append("tfdata(..., 'v') requer um canal SISO. Se a planta é MIMO, "
                          "selecione explicitamente a entrada e saída ou use tfdata sem 'v'.")
        if fonte.externas:
            por_diagrama = defaultdict(list)
            for variavel, origem in sorted(fonte.externas.items()):
                por_diagrama[origem].append(variavel)
            for origem, variaveis in por_diagrama.items():
                avisos.append(f"{', '.join(variaveis)} vêm do diagrama {PurePosixPath(origem).name}, "
                              f"simulado em Python por {fontes[origem].modulo}.py.")
        resultado.append({
            "origem": fonte.caminho,
            "tipo": "diagrama Simulink" if ensaio else ("função" if fonte.funcao else "script"),
            "estado": "Gerado, sem referência MATLAB" if caminho_py else "Bloqueado",
            "python": caminho_py,
            "dependencias": sorted(fonte.dependencias),
            "pendencias": fonte.pendencias,
            "avisos": avisos,
        })
        if caminho_py:
            imports = []
            if not ensaio:
                for caminho in sorted(fonte.dependencias):
                    auxiliar = fontes[caminho]
                    if auxiliar is fonte:
                        continue
                    if auxiliar.diagrama is not None:
                        variaveis = sorted(v for v, origem in fonte.externas.items() if origem == caminho)
                        imports.append(f"from {auxiliar.modulo} import "
                                       + ", ".join(nome_python(v) for v in variaveis))
                    elif auxiliar.funcao:
                        imports.append(f"from {auxiliar.modulo} import {nome_python(auxiliar.funcao[0])}")
            programas[caminho_py] = "\n".join([*imports, fonte.codigo])

    resumo = {
        "fontes_m": sum(1 for item in resultado if item["tipo"] != "diagrama Simulink"),
        "arquivos_python": len(programas),
        "fontes_bloqueadas": sum(1 for item in resultado if not item["python"]),
        "diagramas_simulados": sum(1 for item in resultado if item["tipo"] == "diagrama Simulink" and item["python"]),
        "equivalencia_matlab_validada": False,
    }
    return {"inventario": inventario, "conversao": resultado, "resumo": resumo}, programas


def _montar_ensaio(caminho, modelo, bruto, fontes, funcoes):
    """Gera o módulo Python que prepara o workspace, simula o diagrama e expõe os To Workspace."""
    import _simulink

    pasta = PurePosixPath(caminho).parent
    arquivo = PurePosixPath(caminho).name
    base = re.sub(r"[^A-Za-z0-9_]", "_", re.sub(r"\.(mdl|slx)(\.r\d{4}[ab])?$", "", arquivo, flags=re.I))[:100]
    ensaio = Fonte(caminho, "", f"ensaio_{base}", None, diagrama=modelo)
    pendencias = [{"linha": 0, "trecho": arquivo, "motivo": problema}
                  for problema in _simulink.verificar(modelo)]

    # S-functions: funções .m da mesma pasta, já convertidas.
    sfuncoes = {}
    for nome_funcao in modelo.funcoes_s:
        fonte = funcoes.get(nome_funcao)
        if fonte is None:
            pendencias.append({"linha": 0, "trecho": nome_funcao,
                               "motivo": f"A S-function {nome_funcao} não está no projeto como {nome_funcao}.m."})
        else:
            sfuncoes[nome_funcao] = fonte
            ensaio.dependencias.add(fonte.caminho)

    # Workspace: scripts chamados nos callbacks e, se faltar algo, scripts da pasta que definem as variáveis.
    scripts = {PurePosixPath(f.caminho).stem: f for f in fontes.values()
               if not f.funcao and f.diagrama is None and PurePosixPath(f.caminho).parent == pasta}
    chamados, outros = _simulink.scripts_dos_callbacks(modelo)
    preparo = []
    for chave, nome_script in chamados:
        if nome_script in scripts:
            preparo.append((chave, scripts[nome_script]))
        else:
            ensaio.avisos.append(f"{chave} chama {nome_script}, que não está no projeto; ignorado.")
    for chave, comando in outros:
        ensaio.avisos.append(f"{chave} tem o comando {comando!r}, que não é reproduzido no ensaio.")
    necessarias = _simulink.variaveis_necessarias(modelo)
    definidas = set().union(*(_atribuidas(f.texto) for _, f in preparo)) if preparo else set()
    faltando = necessarias - definidas
    consumidores = {f.caminho for f in fontes.values() if caminho in f.externas.values()}
    for nome_script in sorted(scripts):
        fonte = scripts[nome_script]
        if not faltando or fonte.caminho in consumidores or any(fonte is f for _, f in preparo):
            continue
        ajuda = _atribuidas(fonte.texto) & faltando
        if ajuda:
            preparo.append(("workspace", fonte))
            faltando -= ajuda
            ensaio.avisos.append(f"{', '.join(sorted(ajuda))} vêm de {fonte.caminho.rsplit('/', 1)[-1]}, "
                                 "rodado antes da simulação.")
    if faltando:
        pendencias.append({"linha": 0, "trecho": ", ".join(sorted(faltando)),
                           "motivo": "O diagrama usa variáveis que nenhum script do projeto define: "
                                     + ", ".join(sorted(faltando)) + "."})
    for _, fonte in preparo:
        ensaio.dependencias.add(fonte.caminho)

    ensaio.avisos.append(AVISO_ALEATORIO)
    if preparo:
        nomes = ", ".join(f"{PurePosixPath(f.caminho).stem} ({chave})" for chave, f in preparo)
        ensaio.avisos.append(f"O workspace do diagrama vem de {nomes}. Instruções desses scripts que "
                             "falharem são puladas com aviso, e as variáveis já criadas continuam valendo.")
    solver = modelo.configuracao.get("Solver")
    ensaio.avisos.append(f"Solver do modelo: {solver or 'padrão'}. Em Python: LSODA (tolerância 1e-6) entre "
                         "os instantes de amostragem, que é onde os sinais são registrados.")
    ensaio.pendencias = pendencias
    if pendencias:
        return ensaio

    compactado = base64.b64encode(zlib.compress(bruto, 9)).decode("ascii")
    linhas_dados = [compactado[i:i + 100] for i in range(0, len(compactado), 100)]
    variaveis = modelo.variaveis_de_saida
    codigo = [
        f'"""Ensaio em Python do diagrama Simulink {arquivo} (gerado pela Toolbox CntrlBench).',
        "",
        "Faz o que o MATLAB faz ao simular o modelo: prepara o workspace com os scripts",
        "dos callbacks, simula o diagrama e entrega as variáveis dos blocos To Workspace.",
        '"""',
        "import base64",
        "import zlib",
        "",
        "import _simulink",
    ]
    for nome_funcao, fonte in sfuncoes.items():
        codigo.append(f"from {fonte.modulo} import {nome_python(nome_funcao)}")
    codigo += ["", "_MODELO = zlib.decompress(base64.b64decode(", *(f'    "{linha}"' for linha in linhas_dados),
               "))", "", "_espaco = {}"]
    for chave, fonte in preparo:
        codigo.append(f"_espaco.update(_simulink.executar_script({fonte.modulo!r}))  "
                      f"# {chave}: {PurePosixPath(fonte.caminho).stem}")
    funcoes_txt = ", ".join(f"{nome!r}: {nome_python(nome)}" for nome in sfuncoes)
    codigo += [
        f"_resultado = _simulink.simular(_simulink.carregar(_MODELO, {arquivo!r}), espaco=_espaco,",
        f"                               funcoes={{{funcoes_txt}}})",
        "tout = _resultado['tout']",
        *(f"{nome_python(v)} = _resultado[{v!r}]" for v in variaveis),
        "",
        "if __name__ == '__main__':",
        f"    print('Diagrama {arquivo} simulado em Python: ' + str(len(tout)) + ' instantes registrados.')",
        *(f"    print('  {v}:', {nome_python(v)}.shape if hasattr({nome_python(v)}, 'shape') else type({nome_python(v)}).__name__)"
          for v in variaveis),
        "",
    ]
    ensaio.codigo = "\n".join(codigo)
    return ensaio


def salvar_projeto(destino, relatorio, programas):
    precisa_apoio = any("import _operacoes_matlab" in codigo for codigo in programas.values())
    precisa_identificacao = any("import _identificacao" in codigo for codigo in programas.values())
    precisa_simulink = any("import _simulink" in codigo for codigo in programas.values())
    codigo_total = "\n".join(programas.values())
    requisitos = {
        "numpy": precisa_apoio or precisa_identificacao or precisa_simulink or "import numpy" in codigo_total,
        "scipy": (precisa_identificacao or precisa_simulink
                  or bool(re.search(r"_matlab\.(?:ode45|fsolve)\(|import scipy", codigo_total))),
        "control": bool(re.search(
            r"_matlab\.(?:ss|tf|ssdata|tfdata|lqr|dlqr|acker|place|step|plot_step|c2d|propriedade)\(|import control",
            codigo_total,
        )),
        "sympy": bool(re.search(r"_matlab\.(?:simbolos|jacobiana)\(", codigo_total)),
        "matplotlib": bool(re.search(
            r"_matlab\.(?:plot|subplot|plot_step|legenda)\(|_ident\.compare\(|import matplotlib", codigo_total)),
    }
    instrucoes = (
        "Abra relatorio.json para localizar o script gerado e os motivos dos bloqueios.\n"
        "Extraia os arquivos para uma pasta única. Se houver requirements.txt, instale com\n"
        "python -m pip install -r requirements.txt. Execute apenas projetos de origem conhecida.\n"
        "A classificação Gerado indica tradução estática e validação de sintaxe. A execução,\n"
        "o comportamento numérico e a equivalência ainda precisam de verificação por caso.\n"
        "A malha de tempo automática e os diagnósticos de solvers Python podem variar.\n"
    )
    if precisa_simulink:
        instrucoes += (
            "Os módulos ensaio_*.py simulam diagramas Simulink em Python: rodam os scripts dos\n"
            "callbacks (como o InitFcn), simulam o diagrama e entregam as variáveis To Workspace.\n"
            "Os scripts que usam essas variáveis importam o ensaio automaticamente.\n"
        )
    if precisa_identificacao:
        instrucoes += (
            "_identificacao.py traz iddata, idproc, pem, idsim, compare e a função única\n"
            "identificar(), que faz a identificação inteira numa chamada.\n"
        )
    with ZipFile(destino, "x", compression=ZIP_DEFLATED) as arquivo:
        arquivo.writestr("relatorio.json", json.dumps(relatorio, ensure_ascii=False, indent=2))
        arquivo.writestr("LEIA-ME.txt", instrucoes)
        for necessario, nome in ((precisa_apoio, "_operacoes_matlab.py"),
                                 (precisa_identificacao, "_identificacao.py"),
                                 (precisa_simulink, "_simulink.py")):
            if necessario:
                apoio = Path(__file__).with_name(nome)
                arquivo.writestr(apoio.name, apoio.read_bytes())
        if any(requisitos.values()):
            arquivo.writestr("requirements.txt", "".join(
                f"{pacote}\n" for pacote, necessario in requisitos.items() if necessario))
        for nome, codigo in programas.items():
            arquivo.writestr(nome, codigo)
