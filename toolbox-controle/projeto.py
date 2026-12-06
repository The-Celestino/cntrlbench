"""Prepara um projeto Python com diagnóstico de cada fonte MATLAB."""

from collections import defaultdict
from dataclasses import dataclass, field
from graphlib import CycleError, TopologicalSorter
import json
from pathlib import Path, PurePosixPath
import re
from zipfile import ZIP_DEFLATED, ZipFile

from conversor import assinatura, nome_python, traduzir
from inventario import decodificar, inspecionar, tipo_arquivo

FALTA_VARIAVEL = re.compile(r"Variável sem atribuição reconhecida: ([A-Za-z]\w*)\."
                            r"|Chamada a ([A-Za-z]\w*) sem equivalente implementado.*")
AVISO_ALEATORIO = ("Ruídos e sinais aleatórios do diagrama usam o gerador do NumPy: a semente é respeitada, "
                   "mas os valores sorteados não são os mesmos do MATLAB. Compare estatísticas e parâmetros "
                   "identificados, não amostra por amostra.")


NUMERO = r"([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)"
# Pistas de canal em comentários, como "% Kp=0.4081" e "% tau_p=0.3206".
DICAS_TFDATA = {
    "ganho": re.compile(rf"(?<![\w.])(?:K|K_?p|Kproc|ganho)\s*[=:]\s*{NUMERO}", re.I),
    "tau": re.compile(rf"(?<![\w.])(?:tau|tau_?p|tau_?1|T_?p|T_?p1|constante)\s*[=:]\s*{NUMERO}", re.I),
}
TFDATA_V = re.compile(r"\btfdata\s*\([^\r\n]*,\s*'v'\s*\)")


def dicas_de_canal(texto):
    """Ganho e constante de tempo citados nos comentários de um arquivo MATLAB (valor único por grandeza)."""
    comentarios = "\n".join(linha.split("%", 1)[1] for linha in texto.splitlines() if "%" in linha)
    dicas = {}
    for chave, padrao in DICAS_TFDATA.items():
        valores = {float(valor) for valor in padrao.findall(comentarios)}
        if len(valores) == 1 and next(iter(valores)) != 0:
            dicas[chave] = valores.pop()
    return dicas


def _vetor_de_nomes(texto, variavel):
    achado = re.search(rf"(?m)^\s*{re.escape(variavel)}\s*=\s*\[([^\]]*)\]", texto)
    if not achado:
        return None
    nomes = [parte.strip() for parte in re.split(r"[;,\s]+", achado.group(1)) if parte.strip()]
    return nomes if nomes and all(re.fullmatch(r"[A-Za-z]\w*", nome) for nome in nomes) else None


def nomes_do_sistema(texto):
    """Nomes de saídas e entradas de sys = ss(A,B,C,D) numa linearização por jacobian.

    Reconhece A = ...jacobian(f, estados)..., B = ...jacobian(f, entradas)..., C = eye(n),
    com estados = [x1; x2] e entradas = [u1; u2; u3]. Devolve (saídas, entradas) ou None.
    """
    codigo = "\n".join(linha.partition("%")[0] for linha in texto.splitlines())
    sistema = re.search(r"(?m)^\s*\w+\s*=\s*ss\(\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*,\s*\w+\s*\)", codigo)
    if not sistema:
        return None
    matriz_a, matriz_b, matriz_c = sistema.groups()
    def argumento_jacobiana(matriz):
        achado = re.search(rf"(?m)^\s*{matriz_a if matriz == 'A' else matriz_b}\s*=.*jacobian\(\s*\w+\s*,\s*(\w+)\s*\)", codigo)
        return achado.group(1) if achado else None
    estados, entradas = argumento_jacobiana("A"), argumento_jacobiana("B")
    if not estados or not entradas or not re.search(rf"(?m)^\s*{matriz_c}\s*=\s*eye\(", codigo):
        return None
    nomes_estados, nomes_entradas = _vetor_de_nomes(codigo, estados), _vetor_de_nomes(codigo, entradas)
    return (nomes_estados, nomes_entradas) if nomes_estados and nomes_entradas else None


def _incluir_dicas(codigo, dicas, nomes=None):
    """Acrescenta dicas=... (e nomes=...) às chamadas _matlab.tfdata(..., 'v', ...) do código gerado."""
    if not dicas and not nomes:
        return codigo
    texto = ""
    if dicas:
        texto += ", dicas={" + ", ".join(f"{chave!r}: {valor!r}" for chave, valor in dicas.items()) + "}"
    if nomes:
        texto += f", nomes=({tuple(nomes[0])!r}, {tuple(nomes[1])!r})"
    partes, inicio = [], 0
    for achado in re.finditer(r"_matlab\.tfdata\(", codigo):
        profundidade, fim = 1, achado.end()
        while fim < len(codigo) and profundidade:
            profundidade += {"(": 1, ")": -1}.get(codigo[fim], 0)
            fim += 1
        chamada = codigo[achado.start():fim]
        if re.search(r",\s*'v'\s*[,)]", chamada) and "dicas=" not in chamada:
            partes += [codigo[inicio:fim - 1], f"{texto})"]
            inicio = fim
    return "".join(partes) + codigo[inicio:]


def _comentar_tfdata(codigo, texto, origem):
    """Põe acima de cada tfdata(..., 'v') gerado o que ele faz e a troca exata para fixar o canal."""
    nomes, dicas = nomes_do_sistema(texto), dicas_de_canal(texto)
    linhas_matlab = iter(numero for numero, linha in enumerate(texto.splitlines(), 1)
                         if TFDATA_V.search(linha.partition("%")[0]))
    saida = []
    for linha in codigo.splitlines():
        achado = re.match(r"(\s*)(.*?)=\s*_matlab\.tfdata\(\s*([^,]+?)\s*,\s*'v'(.*)$", linha)
        if achado:
            recuo, destino, sistema, resto = achado.groups()
            saidas = re.search(r"saidas=(\d+)", resto)
            extra = f", saidas={saidas.group(1)}" if saidas else ""
            numero = next(linhas_matlab, None)
            onde = f"{origem}, linha {numero}" if numero else origem
            if nomes:
                dimensao = (f"{sistema} tem {len(nomes[0])} saídas ({', '.join(nomes[0])}) "
                            f"e {len(nomes[1])} entradas ({', '.join(nomes[1])})")
                legenda = [f"i = " + ", ".join(f"{i} ({n})" for i, n in enumerate(nomes[0])),
                           f"j = " + ", ".join(f"{j} ({n})" for j, n in enumerate(nomes[1]))]
                exemplo = f"Ex.: {sistema}[0, 0] é {nomes[0][0]} ← {nomes[1][0]}."
            else:
                dimensao = f"se {sistema} tiver várias entradas ou saídas"
                legenda = ["i = índice da saída e j = índice da entrada, a partir de 0"]
                exemplo = ""
            escolha = ("ao executar, esta linha usa o canal compatível com os comentários do arquivo ("
                       + ", ".join(f"{'K' if c == 'ganho' else 'τ'} = {v:g}" for c, v in dicas.items())
                       + ") e mostra no console qual foi" if dicas else
                       "ao executar, esta linha para e mostra no console a linha pronta para cada canal")
            bloco = [f"ATENÇÃO ({onde}): tfdata(..., 'v') só vale para um canal SISO, e {dimensao}.",
                     f"Sem escolha explícita, {escolha}.",
                     "Para fixar o canal, troque a linha abaixo por:",
                     f"    {destino.strip()} = _matlab.tfdata({sistema}[i, j], 'v'{extra})",
                     *(["com " + "; ".join(legenda) + ". " + exemplo] if legenda else [])]
            saida += [f"{recuo}# {item}".rstrip() for item in bloco]
        saida.append(linha)
    return "\n".join(saida)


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
    dados: dict = field(default_factory=dict)       # arquivos que acompanham o módulo (nome -> bytes)
    meta: dict = field(default_factory=dict)        # ensaio: preparo, S-functions, arquivo do diagrama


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
    modelos, falhas_modelos = _modelos_do_projeto(brutos_simulink) if brutos_simulink else ({}, {})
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
        if fonte.codigo is not None and TFDATA_V.search(fonte.texto):
            fonte.codigo = _incluir_dicas(fonte.codigo, dicas_de_canal(fonte.texto), nomes_do_sistema(fonte.texto))
            fonte.codigo = _comentar_tfdata(fonte.codigo, fonte.texto, PurePosixPath(fonte.caminho).name)
        fonte.dependencias = {nomes[funcao].caminho for funcao in dependencias}
        fonte.dependencias |= set(fonte.externas.values())

    # Analisa inclusive diagramas independentes, sem scripts que consumam as saídas.
    bases_modelos = set()
    for caminho in sorted(modelos):
        fontes[caminho] = _montar_ensaio(caminho, modelos[caminho], brutos_simulink[caminho], fontes,
                                         funcoes_da_pasta(PurePosixPath(caminho).parent), bases_modelos)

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
            programas.update(fonte.dados)

    unico = montar_arquivo_unico(nome, fontes) if programas else None
    if unico:
        arquivo, codigo, posicoes, dados = unico
        programas = {arquivo: codigo, **dados}
        for item in resultado:
            if not item["python"]:
                continue
            fonte = fontes[item["origem"]]
            secao, inicio, fim = posicoes[fonte.caminho]
            item.update(python=arquivo, secao=f"{secao}()", linhas=[inicio, fim])
            item["avisos"] = [re.sub(r"simulado em Python por \w+\.py",
                                     lambda _: f"simulado em Python por {arquivo}", aviso)
                              for aviso in item["avisos"]]
            if TFDATA_V.search(fonte.texto):
                item["acoes"] = acoes_tfdata(fonte, codigo, arquivo, inicio, fim)
    else:
        for item in resultado:
            fonte = fontes[item["origem"]]
            if item["python"] and TFDATA_V.search(fonte.texto):
                item["acoes"] = acoes_tfdata(fonte, programas[item["python"]], item["python"])

    resultado.extend({
        "origem": caminho, "tipo": "diagrama Simulink", "estado": "Bloqueado", "python": None,
        "dependencias": [], "pendencias": [{"linha": 0, "trecho": caminho,
                                            "motivo": "Falha na leitura do diagrama: " + motivo}],
        "avisos": [],
    } for caminho, motivo in sorted(falhas_modelos.items()))
    resumo = {
        "fontes_m": sum(1 for item in resultado if item["tipo"] != "diagrama Simulink"),
        "arquivos_python": sum(1 for nome in programas if nome.endswith(".py")),
        "fontes_bloqueadas": sum(1 for item in resultado if not item["python"]),
        "diagramas_simulados": sum(1 for item in resultado if item["tipo"] == "diagrama Simulink" and item["python"]),
        "equivalencia_matlab_validada": False,
    }
    return {"inventario": inventario, "conversao": resultado, "resumo": resumo}, programas


def _montar_ensaio(caminho, modelo, bruto, fontes, funcoes, bases_modelos):
    """Gera o módulo Python que prepara o workspace, simula o diagrama e expõe os To Workspace."""
    import _simulink

    pasta = PurePosixPath(caminho).parent
    arquivo = PurePosixPath(caminho).name
    base_original = re.sub(r"[^A-Za-z0-9_]", "_", re.sub(r"\.(mdl|slx)(\.r\d{4}[ab])?$", "", arquivo, flags=re.I))[:100]
    base = base_original or "diagrama"
    sufixo = 2
    while base.casefold() in bases_modelos:
        base = f"{base_original}_{sufixo}"
        sufixo += 1
    bases_modelos.add(base.casefold())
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
    if not modelo.variaveis_de_saida:
        ensaio.avisos.append("O modelo não tem saídas To Workspace. O ensaio devolve o vetor de tempo. "
                             "Adicione blocos To Workspace às saídas que quiser comparar.")
    ensaio.pendencias = pendencias
    if pendencias:
        return ensaio
    ensaio.meta = {"preparo": preparo, "sfuncoes": sfuncoes, "arquivo": arquivo, "base": base}

    # O diagrama vai ao lado do ensaio, como arquivo legível, e é lido na execução.
    arquivo_modelo = f"{base}{'.slx' if bruto[:2] == b'PK' else '.mdl'}"
    ensaio.dados = {arquivo_modelo: bytes(bruto)}
    ensaio.meta["arquivo_modelo"] = arquivo_modelo
    ensaio.avisos.append(f"O diagrama acompanha o projeto como {arquivo_modelo}; o ensaio o lê dessa pasta.")
    variaveis = modelo.variaveis_de_saida
    codigo = [
        f'"""Ensaio em Python do diagrama Simulink {arquivo} (gerado pela Toolbox CntrlBench).',
        "",
        "Faz o que o MATLAB faz ao simular o modelo: prepara o workspace com os scripts",
        "dos callbacks, simula o diagrama e entrega as variáveis dos blocos To Workspace.",
        '"""',
        "from pathlib import Path",
        "",
        "import _simulink",
    ]
    for nome_funcao, fonte in sfuncoes.items():
        codigo.append(f"from {fonte.modulo} import {nome_python(nome_funcao)}")
    codigo += ["", f"_MODELO = Path(__file__).with_name({arquivo_modelo!r})  # diagrama {arquivo}", "",
               "_espaco = {}"]
    for chave, fonte in preparo:
        codigo.append(f"_espaco.update(_simulink.executar_script({fonte.modulo!r}))  "
                      f"# {chave}: {PurePosixPath(fonte.caminho).stem}")
    funcoes_txt = ", ".join(f"{nome!r}: {nome_python(nome)}" for nome in sfuncoes)
    codigo += [
        "_resultado = _simulink.simular(_simulink.carregar(_MODELO), espaco=_espaco,",
        f"                               funcoes={{{funcoes_txt}}})",
        "tout = _resultado['tout']",
        *(f"{nome_python(v)} = _resultado[{v!r}]" for v in variaveis),
        "",
        "if __name__ == '__main__':",
        f"    print({arquivo!r}, len(tout), 'instantes registrados.')",
        *(f"    print({v!r}, {nome_python(v)}.shape if hasattr({nome_python(v)}, 'shape') else type({nome_python(v)}).__name__)"
          for v in variaveis),
        "",
    ]
    ensaio.codigo = "\n".join(codigo)
    return ensaio


def salvar_projeto(destino, relatorio, programas):
    dados = {nome: conteudo for nome, conteudo in programas.items() if isinstance(conteudo, bytes)}
    programas = {nome: codigo for nome, codigo in programas.items() if isinstance(codigo, str)}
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
            "O diagrama (.mdl ou .slx) fica na mesma pasta e é lido pelo ensaio: mantenha os dois juntos.\n"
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
        for nome, conteudo in dados.items():
            arquivo.writestr(nome, conteudo)


# ============================================================ projeto num arquivo só
CABECALHO_GERADO = "# Conversão automática. Confira os resultados com a referência MATLAB."
RESERVADOS_ARQUIVO = {"np", "plt", "Path", "cache", "control", "_matlab", "_ident", "_simulink"}


def _partes_do_codigo(codigo, modulos_do_projeto):
    """Separa os imports de nível superior do corpo e descarta o bloco final if __name__."""
    linhas = codigo.splitlines()
    for indice, linha in enumerate(linhas):
        if linha.startswith("if __name__ =="):
            linhas = linhas[:indice]
            break
    imports, corpo = [], []
    for linha in linhas:
        if linha.strip() == CABECALHO_GERADO:
            continue
        importacao = re.match(r"(?:import (\w+)|from (\w+) import )", linha)
        if importacao:
            modulo = importacao.group(1) or importacao.group(2)
            if modulo not in modulos_do_projeto:
                imports.append(linha)
            continue
        corpo.append(linha)
    while corpo and not corpo[0].strip():
        corpo.pop(0)
    while corpo and not corpo[-1].strip():
        corpo.pop()
    return imports, corpo


def _nome_de_script(caminho, ocupados):
    base = re.sub(r"\W", "_", PurePosixPath(caminho).stem, flags=re.ASCII).strip("_") or "script"
    nome = base if re.fullmatch(r"[A-Za-z]\w*", base) else f"script_{base}"
    try:
        nome = nome_python(nome)
    except ValueError:
        nome = f"script_{base}"
    while nome in ocupados:
        nome = f"script_{nome}"
    ocupados.add(nome)
    return nome


def _ordenar_imports(imports):
    vistos = list(dict.fromkeys(imports))
    terceiros = [linha for linha in vistos if not re.match(r"(?:import|from) _", linha)]
    apoio = [linha for linha in vistos if re.match(r"(?:import|from) _", linha)]
    return terceiros, apoio


def montar_arquivo_unico(nome_projeto, fontes):
    """Junta as fontes geradas num único módulo Python, na ordem em que o MATLAB as executa.

    Funções viram def de nível superior; scripts viram funções que devolvem o workspace;
    cada diagrama vira simular_<nome>(), que roda os callbacks e o diagrama. O bloco final
    executa os scripts principais. Devolve None se houver nomes de função repetidos.
    """
    geradas = [f for f in fontes.values() if f.codigo is not None]
    funcoes = [f for f in geradas if f.funcao and f.diagrama is None]
    nomes_funcoes = [nome_python(f.funcao[0]) for f in funcoes]
    if len(set(nomes_funcoes)) != len(nomes_funcoes):
        return None
    ensaios = [f for f in geradas if f.diagrama is not None]
    scripts = [f for f in geradas if not f.funcao and f.diagrama is None]
    modulos = {f.modulo for f in fontes.values()}
    ocupados = set(nomes_funcoes) | RESERVADOS_ARQUIVO
    nomes = {f.caminho: nome_python(f.funcao[0]) for f in funcoes}
    for ensaio in ensaios:
        nome = f"simular_{ensaio.meta['base']}"
        while nome in ocupados:
            nome = f"_{nome}"
        ocupados.add(nome)
        nomes[ensaio.caminho] = nome
    for script in scripts:
        nomes[script.caminho] = _nome_de_script(script.caminho, ocupados)
    preparam = {f.caminho for e in ensaios for _, f in e.meta["preparo"]}
    principais = [s for s in scripts if s.caminho not in preparam]

    imports, secoes = [], []   # secoes: (fonte, titulo, linhas)
    for fonte in funcoes:
        novos, corpo = _partes_do_codigo(fonte.codigo, modulos)
        imports += novos
        papel = "S-function do diagrama" if fonte.funcao and "flag" in fonte.funcao[1] else "função"
        secoes.append((fonte, f"{PurePosixPath(fonte.caminho).name} · {papel}", corpo))
    # Ordem do MATLAB: funções, scripts que preparam o workspace, diagramas e, por fim, os scripts principais.
    secoes_scripts = []
    for fonte in sorted(scripts, key=lambda s: s.caminho not in preparam):
        novos, corpo = _partes_do_codigo(fonte.codigo, modulos)
        imports += novos
        nome = nomes[fonte.caminho]
        usos = [f"{chave} de {e.meta['arquivo']}" for e in ensaios for chave, f in e.meta["preparo"]
                if f is fonte]
        papel = f"prepara o workspace ({', '.join(usos)})" if usos else "script principal"
        linhas = [f"def {nome}():",
                  f'    """{PurePosixPath(fonte.caminho).name}: {papel}. Devolve as variáveis criadas."""']
        por_diagrama = defaultdict(list)
        for variavel, origem in sorted(fonte.externas.items()):
            por_diagrama[origem].append(variavel)
        for origem, variaveis in por_diagrama.items():
            linhas.append(f"    _sinais = {nomes[origem]}()  # {PurePosixPath(origem).name} simulado em Python")
            for variavel in variaveis:
                linhas.append(f"    {nome_python(variavel)} = _sinais[{variavel!r}]")
        linhas += [("    " + linha) if linha.strip() else "" for linha in corpo]
        linhas += ["    _espaco = dict(locals())",
                   "    return {nome: valor for nome, valor in _espaco.items() if not nome.startswith('_')}"]
        secoes_scripts.append((fonte, f"{PurePosixPath(fonte.caminho).name} · {papel}", linhas))
    secoes += [secao for secao in secoes_scripts if secao[0].caminho in preparam]
    for ensaio in ensaios:
        meta = ensaio.meta
        variaveis = ", ".join(ensaio.diagrama.variaveis_de_saida)
        descricao = (f"Prepara o workspace e simula {meta['arquivo']}. "
                     f"O resultado contém tout e as variáveis To Workspace: {variaveis or 'nenhuma'}. "
                     f"Mantenha {meta['arquivo_modelo']} na mesma pasta.")
        linhas = ["@cache", f"def {nomes[ensaio.caminho]}():", f"    {descricao!r}",
                  "    espaco = {}"]
        for chave, fonte in meta["preparo"]:
            linhas.append(f"    espaco.update({nomes[fonte.caminho]}())  # {chave}")
        funcoes_txt = ", ".join(f"{nome!r}: {nome_python(nome)}" for nome in meta["sfuncoes"])
        linhas += [f"    modelo = _simulink.carregar(Path(__file__).with_name({meta['arquivo_modelo']!r}))",
                   f"    return _simulink.simular(modelo, espaco=espaco, funcoes={{{funcoes_txt}}})"]
        imports += ["from functools import cache", "from pathlib import Path", "import _simulink"]
        secoes.append((ensaio, f"{meta['arquivo']} · diagrama Simulink", linhas))
    secoes += [secao for secao in secoes_scripts if secao[0].caminho not in preparam]

    terceiros, apoio = _ordenar_imports(imports)
    ordem = [f"{nomes[s.caminho]}()" for s in principais]
    chamados_por_scripts = {caminho for s in scripts for caminho in s.externas.values()}
    independentes = [e for e in ensaios if e.caminho not in chamados_por_scripts]
    ordem += [f"{nomes[e.caminho]}()" for e in independentes]
    fontes_txt = ", ".join(PurePosixPath(f.caminho).name for f, _, _ in secoes)
    cabecalho = [f'"""{nome_projeto}: projeto MATLAB convertido para Python pela CntrlBench.', "",
                 f"Fontes: {fontes_txt}.",
                 "Ao executar este arquivo: " + (", ".join(ordem) if ordem else "nada; ele só define funções") + ".",
                 "Confira os resultados com a referência MATLAB.", '"""',
                 *terceiros, "", *apoio]
    texto = list(cabecalho)
    posicoes = {}
    for fonte, titulo, linhas in secoes:
        texto += ["", "", f"# {'=' * 8} {titulo} {'=' * max(4, 70 - len(titulo))}"]
        posicoes[fonte.caminho] = (nomes.get(fonte.caminho), len(texto) + 1, len(texto) + len(linhas))
        texto += linhas
    final = ["", "", "if __name__ == '__main__':"]
    final += [f"    {nomes[s.caminho]}()" for s in principais]
    for e in independentes:
        final += [f"    _sinais = {nomes[e.caminho]}()",
                  f"    print({e.meta['arquivo']!r}, len(_sinais['tout']), 'instantes registrados.')"]
    if not ordem:
        final.append("    print('Este arquivo define funções; importe-o e chame a que precisar.')")
    if "import matplotlib.pyplot as plt" in terceiros:
        final.extend(["    if plt.get_backend().lower() != 'agg':", "        plt.show()"])
    texto += final + [""]
    base = re.sub(r"\W", "_", PurePosixPath(nome_projeto).stem, flags=re.ASCII).strip("_") or "projeto"
    identificador = re.fullmatch(r"[A-Za-z]\w*", base) is not None
    arquivo = f"{base}.py" if identificador else f"projeto_{base}.py"
    if arquivo.startswith("_") or arquivo in {"_operacoes_matlab.py", "_identificacao.py", "_simulink.py"}:
        arquivo = "projeto.py"
    dados = {nome: conteudo for f in ensaios for nome, conteudo in f.dados.items()}
    return arquivo, "\n".join(texto), posicoes, dados


def acoes_tfdata(fonte, codigo, arquivo, inicio=1, fim=None):
    """Para cada tfdata(..., 'v'), a linha exata no Python e o que trocar para escolher o canal."""
    linhas = codigo.splitlines()
    fim = fim or len(linhas)
    linhas_matlab = [numero for numero, linha in enumerate(fonte.texto.splitlines(), 1)
                     if TFDATA_V.search(linha.partition("%")[0])]
    chamadas = [numero for numero in range(inicio, fim + 1)
                if "_matlab.tfdata(" in linhas[numero - 1] and "'v'" in linhas[numero - 1]
                and not linhas[numero - 1].lstrip().startswith("#")]
    nomes = nomes_do_sistema(fonte.texto)
    dicas = dicas_de_canal(fonte.texto)
    acoes = []
    for indice, numero in enumerate(chamadas):
        atual = linhas[numero - 1].strip()
        achado = re.match(r"(.*?)=\s*_matlab\.tfdata\(\s*([^,]+?)\s*,\s*'v'(.*)$", atual)
        destino, sistema = (achado.group(1).strip(), achado.group(2)) if achado else ("num, den", "sys")
        saidas = re.search(r"saidas=(\d+)", atual)
        extra = f", saidas={saidas.group(1)}" if saidas else ""
        origem = PurePosixPath(fonte.caminho).name
        linha_m = f", linha {linhas_matlab[indice]}" if indice < len(linhas_matlab) else ""
        if nomes:
            dimensao = (f"{sistema} tem {len(nomes[0])} saídas ({', '.join(nomes[0])}) e "
                        f"{len(nomes[1])} entradas ({', '.join(nomes[1])})")
            legenda = (f"i = " + ", ".join(f"{i} ({n})" for i, n in enumerate(nomes[0])) + "; j = "
                       + ", ".join(f"{j} ({n})" for j, n in enumerate(nomes[1])))
        else:
            dimensao = f"se {sistema} tiver várias entradas ou saídas"
            legenda = "i = índice da saída e j = índice da entrada, contando a partir de 0"
        if dicas:
            texto_dicas = ", ".join(f"{'K' if chave == 'ganho' else 'τ'} = {valor:g}" for chave, valor in dicas.items())
            automatico = (f" Ao executar, o Python usa o canal que bate com os comentários do arquivo "
                          f"({texto_dicas}) e mostra a linha pronta para fixar essa escolha.")
        else:
            automatico = " Ao executar, o Python para e mostra a linha pronta para cada canal."
        acoes.append({
            "linha": numero,
            "descricao": (f"{origem}{linha_m}: tfdata(..., 'v') só vale para um canal SISO, e {dimensao}."
                          f"{automatico} Para escolher o canal você mesmo, troque a linha {numero} por "
                          f"esta, com {legenda}:"),
            "atual": atual,
            "codigo": f"{destino} = _matlab.tfdata({sistema}[i, j], 'v'{extra})",
        })
    return acoes
