"""Executa diagramas Simulink simples em Python, sem MATLAB.

Lê modelos .mdl (texto) e .slx (XML), avalia os parâmetros no workspace gerado
pelos scripts convertidos e simula o diagrama com passo fixo para os blocos
discretos e integrador de passo variável (LSODA) para os estados contínuos.

Blocos cobertos: Constant, Step, Clock, Sum, Gain, Product (elemento a elemento),
Switch, Saturate, Mux, Demux, Integrator, Transfer Fcn, Zero-Order Hold,
Random Number, Uniform Random Number, S-Function (nível 1, estados contínuos),
To Workspace, Ground, e os sumidouros Scope, Display e Terminator.

Diferenças conhecidas em relação ao Simulink:
- os geradores aleatórios usam o NumPy: a semente é respeitada (mesma semente,
  mesma sequência), mas os números sorteados não são os mesmos do MATLAB;
- os sinais contínuos são registrados nos instantes de amostragem do diagrama.
"""

from __future__ import annotations

from collections import ChainMap
from dataclasses import dataclass, field
from fractions import Fraction
from io import BytesIO
import math
from pathlib import Path
import re
from xml.etree import ElementTree
from zipfile import ZipFile

import numpy as np

__all__ = ["ErroModelo", "Modelo", "carregar", "simular", "verificar"]

SUMIDOUROS = {"Scope", "Display", "Terminator", "Floating Scope"}
COBERTOS = {"Constant", "Step", "Clock", "Sum", "Gain", "Product", "Switch", "Saturate", "Mux", "Demux",
            "Integrator", "TransferFcn", "ZeroOrderHold", "RandomNumber", "UniformRandomNumber",
            "S-Function", "ToWorkspace", "Ground"} | SUMIDOUROS


class ErroModelo(ValueError):
    """Erro com mensagem pronta para o usuário."""


# ======================================================================== leitura
@dataclass
class Bloco:
    nome: str
    tipo: str
    sid: str = ""
    parametros: dict = field(default_factory=dict)
    mascara: dict = field(default_factory=dict)

    def p(self, nome, padrao=None):
        return self.parametros.get(nome, padrao)


@dataclass
class Modelo:
    nome: str
    blocos: dict
    ligacoes: list            # (bloco_origem, porta_origem, bloco_destino, porta_destino)
    configuracao: dict
    callbacks: dict

    @property
    def variaveis_de_saida(self):
        return [b.p("VariableName") for b in self.blocos.values()
                if b.tipo == "ToWorkspace" and b.p("VariableName")]

    @property
    def funcoes_s(self):
        return sorted({b.p("FunctionName") for b in self.blocos.values()
                       if b.tipo == "S-Function" and b.p("FunctionName")})


class _No:
    __slots__ = ("tipo", "props", "filhos")

    def __init__(self, tipo):
        self.tipo, self.props, self.filhos = tipo, {}, []


_TOKEN_MDL = re.compile(r'"(?:[^"\\]|\\.)*"|\[[^\]]*\]|\{|\}|[^\s{}"\[\]]+')


def _desescapar(texto):
    trocas = {"n": "\n", "t": "\t", '"': '"', "\\": "\\", "'": "'"}
    return re.sub(r"\\(.)", lambda m: trocas.get(m.group(1), m.group(0)), texto)


def _arvore_mdl(texto):
    pilha = [_No("raiz")]
    ultima_chave = None
    for linha in texto.splitlines():
        tokens = _TOKEN_MDL.findall(linha)
        if not tokens:
            continue
        if tokens[-1] == "{":
            no = _No(tokens[0] if len(tokens) > 1 else "?")
            pilha[-1].filhos.append(no)
            pilha.append(no)
            ultima_chave = None
            continue
        if tokens[0] == "}":
            if len(pilha) > 1:
                pilha.pop()
            ultima_chave = None
            continue
        if len(tokens) == 1 and tokens[0].startswith('"') and ultima_chave:
            pilha[-1].props[ultima_chave] += _desescapar(tokens[0][1:-1])
            continue
        chave, valores = tokens[0], tokens[1:]
        if valores and all(v.startswith('"') for v in valores):
            valor = "".join(_desescapar(v[1:-1]) for v in valores)
        else:
            valor = " ".join(valores)
        pilha[-1].props[chave] = valor
        ultima_chave = chave
    return pilha[0]


def _filhos(no, tipo):
    return [f for f in no.filhos if f.tipo == tipo]


def _busca(no, tipo):
    for filho in no.filhos:
        if filho.tipo == tipo:
            yield filho
        yield from _busca(filho, tipo)


def _mascara_mdl(no_bloco):
    mascara = {}
    nomes = no_bloco.props.get("MaskNames")
    valores = no_bloco.props.get("MaskValueString")
    if nomes and valores is not None:
        mascara.update(zip(nomes.split("|"), valores.split("|")))
    for lista in _busca(no_bloco, "Array"):
        if lista.props.get("Type") == "Simulink.MaskParameter":
            for objeto in _filhos(lista, "Object"):
                if "Name" in objeto.props:
                    mascara[objeto.props["Name"]] = objeto.props.get("Value", "")
    for objeto in _busca(no_bloco, "Object"):
        if objeto.props.get("$ClassName") == "Simulink.MaskParameter" and "Name" in objeto.props:
            mascara[objeto.props["Name"]] = objeto.props.get("Value", "")
    return mascara


def _modelo_mdl(texto, nome_arquivo):
    raiz = _arvore_mdl(texto)
    modelos = _filhos(raiz, "Model")
    if not modelos:
        raise ErroModelo("O arquivo não tem a seção Model de um diagrama Simulink.")
    modelo = modelos[0]
    sistemas = _filhos(modelo, "System")
    if not sistemas:
        raise ErroModelo("O modelo não tem a seção System com os blocos.")
    sistema = sistemas[0]

    padroes = {}
    for secao in _filhos(modelo, "BlockParameterDefaults"):
        for bloco in _filhos(secao, "Block"):
            padroes[bloco.props.get("BlockType")] = {k: v for k, v in bloco.props.items() if k != "BlockType"}

    blocos = {}
    for no in _filhos(sistema, "Block"):
        tipo = no.props.get("BlockType", "?")
        parametros = dict(padroes.get(tipo, {}))
        parametros.update(no.props)
        blocos[no.props.get("Name", f"?{len(blocos)}")] = Bloco(
            no.props.get("Name", "?"), tipo, no.props.get("SID", ""), parametros, _mascara_mdl(no))

    ligacoes = []

    def ramos(no, origem):
        if "DstBlock" in no.props:
            ligacoes.append((*origem, no.props["DstBlock"], int(no.props.get("DstPort", "1"))))
        for ramo in _filhos(no, "Branch"):
            ramos(ramo, origem)

    for linha in _filhos(sistema, "Line"):
        if "SrcBlock" in linha.props:
            ramos(linha, (linha.props["SrcBlock"], int(linha.props.get("SrcPort", "1"))))

    configuracao = {}
    for solver in _busca(modelo, "Simulink.SolverCC"):
        configuracao.update(solver.props)
    for chave in ("StartTime", "StopTime", "Solver", "FixedStep", "MaxStep"):
        if chave in modelo.props:
            configuracao.setdefault(chave, modelo.props[chave])
    callbacks = {k: modelo.props[k] for k in ("PreLoadFcn", "PostLoadFcn", "InitFcn", "StartFcn")
                 if modelo.props.get(k)}
    return Modelo(modelo.props.get("Name", Path(nome_arquivo).stem), blocos, ligacoes, configuracao, callbacks)


def _parametros_xml(elemento):
    return {p.get("Name"): (p.text or "") for p in elemento.findall("P") if p.get("Name")}


def _modelo_xml(documentos, nome_arquivo):
    """documentos: dict caminho -> bytes das partes XML do SLX (ou do MDL com OPC)."""
    principal = documentos.get("simulink/blockdiagram.xml")
    if principal is None:
        raise ErroModelo("O SLX não tem simulink/blockdiagram.xml.")
    raiz = ElementTree.fromstring(principal)
    modelo = raiz.find("Model") if raiz.tag != "Model" else raiz
    if modelo is None:
        raise ErroModelo("blockdiagram.xml sem o elemento Model.")
    padroes = {}
    secoes = modelo.findall("BlockParameterDefaults")
    if padroes_xml := documentos.get("simulink/bddefaults.xml"):
        secoes.extend(ElementTree.fromstring(padroes_xml).findall("BlockParameterDefaults"))
    for secao in secoes:
        for bloco in secao.findall("Block"):
            padroes[bloco.get("BlockType")] = _parametros_xml(bloco)
    sistema = modelo.find("System")
    referencia = sistema.get("Ref") if sistema is not None else "system_root"
    if referencia:
        caminho = f"simulink/systems/{referencia}.xml"
        if caminho in documentos:
            sistema = ElementTree.fromstring(documentos[caminho])
        elif sistema is not None:
            raise ErroModelo(f"O sistema referenciado pelo diagrama não foi encontrado: {caminho}.")
    if sistema is None:
        raise ErroModelo("Não encontrei o sistema principal do SLX.")

    blocos, por_sid = {}, {}
    for elemento in sistema.findall("Block"):
        tipo = elemento.get("BlockType", "?")
        parametros = dict(padroes.get(tipo, {}))
        parametros.update(_parametros_xml(elemento))
        mascara = {}
        for parametro in elemento.iter("MaskParameter"):
            valor = parametro.find("Value")
            if parametro.get("Name") and valor is not None:
                mascara[parametro.get("Name")] = valor.text or ""
        nome = elemento.get("Name", "?")
        blocos[nome] = Bloco(nome, tipo, elemento.get("SID", ""), parametros, mascara)
        por_sid[elemento.get("SID", "")] = nome

    ligacoes = []

    def ponto(texto):
        achado = re.fullmatch(r"(\w+)#(in|out):(\d+)", (texto or "").strip())
        return (por_sid.get(achado.group(1)), int(achado.group(3))) if achado else None

    def ramos(elemento, origem):
        p = _parametros_xml(elemento)
        destino = ponto(p.get("Dst"))
        if destino and destino[0]:
            ligacoes.append((*origem, *destino))
        for ramo in elemento.findall("Branch"):
            ramos(ramo, origem)

    for linha in sistema.findall("Line"):
        origem = ponto(_parametros_xml(linha).get("Src"))
        if origem and origem[0]:
            ramos(linha, origem)

    configuracao = {}
    for nome, dados in documentos.items():
        if re.fullmatch(r"simulink/configSet\d*\.xml", nome):
            for p in ElementTree.fromstring(dados).iter("P"):
                if p.get("Name") in ("StartTime", "StopTime", "Solver", "FixedStep", "MaxStep", "RelTol"):
                    configuracao.setdefault(p.get("Name"), p.text or "")
    for objeto in modelo.iter("Object"):
        if objeto.get("ClassName") == "Simulink.SolverCC":
            for chave, valor in _parametros_xml(objeto).items():
                configuracao.setdefault(chave, valor)
    p = _parametros_xml(modelo)
    callbacks = {k: p[k] for k in ("PreLoadFcn", "PostLoadFcn", "InitFcn", "StartFcn") if p.get(k)}
    return Modelo(p.get("Name", Path(nome_arquivo).stem), blocos, ligacoes, configuracao, callbacks)


def carregar(fonte, nome_arquivo=None):
    """Lê um modelo .mdl ou .slx (caminho ou bytes)."""
    if isinstance(fonte, (str, Path)):
        nome_arquivo = nome_arquivo or Path(fonte).name
        dados = Path(fonte).read_bytes()
    else:
        dados = bytes(fonte)
        nome_arquivo = nome_arquivo or "modelo.mdl"
    if dados[:2] == b"PK":
        with ZipFile(BytesIO(dados)) as slx:
            membros = [m for m in slx.infolist() if re.fullmatch(
                r"simulink/(?:blockdiagram|bddefaults|configSet\d*|systems/system_[^/]+)\.xml", m.filename
            )]
            if sum(m.file_size for m in membros) > 32 * 1024**2:
                raise ErroModelo("O XML interno do SLX excede o limite de 32 MiB.")
            partes = {m.filename: slx.read(m) for m in membros}
        return _modelo_xml(partes, nome_arquivo)
    try:
        texto = dados.decode("utf-8-sig")
    except UnicodeDecodeError:
        texto = dados.decode("cp1252", errors="replace")
    if "__MWOPC_PACKAGE_BEGIN__" in texto:
        partes = {}
        for nome, conteudo in re.findall(
                r"(?ms)^__MWOPC_PART_BEGIN__ /(simulink/[^\r\n]+?\.xml)[ \t]*\r?\n(.*?)(?=^__MWOPC_(?:PART_BEGIN|PACKAGE_END)__)",
                texto):
            partes[nome] = conteudo.strip().encode("utf-8")
        return _modelo_xml(partes, nome_arquivo)
    return _modelo_mdl(texto, nome_arquivo)


def executar_script(modulo):
    """Roda um script convertido como callback do modelo (InitFcn, PreLoadFcn...).

    Cada instrução de primeiro nível roda separadamente: se uma falhar, as
    variáveis já criadas continuam valendo e o restante segue, com um aviso.
    Devolve o workspace (dicionário de variáveis).
    """
    import ast
    import importlib.util
    import warnings

    especificacao = importlib.util.find_spec(modulo)
    if especificacao is None or especificacao.origin is None:
        raise ErroModelo(f"O script {modulo} não foi encontrado ao lado do ensaio.")
    caminho = Path(especificacao.origin)
    arvore = ast.parse(caminho.read_text(encoding="utf-8"), filename=str(caminho))
    espaco = {"__name__": f"{modulo}__callback", "__file__": str(caminho)}
    falhas = []
    for instrucao in arvore.body:
        trecho = ast.Module(body=[instrucao], type_ignores=[])
        try:
            exec(compile(trecho, str(caminho), "exec"), espaco)
        except Exception as erro:  # noqa: BLE001 - o MATLAB também segue com o que já foi definido
            falhas.append(f"linha {instrucao.lineno} ({type(erro).__name__}: {erro})")
    if falhas:
        warnings.warn(f"{modulo}: {len(falhas)} instrução(ões) falharam e foram puladas ao preparar o "
                      f"workspace do diagrama: " + "; ".join(falhas[:5]), RuntimeWarning, stacklevel=2)
    return {k: v for k, v in espaco.items() if not k.startswith("__")}


# ================================================================ expressões MATLAB
_TOKEN_EXPR = re.compile(r"\s+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|'[^']*'|\.\*|\./|\.\^|"
                         r"==|~=|<=|>=|&&|\|\||[-+*/^()\[\],;<>~']")
_CONSTANTES = {"pi": np.pi, "inf": np.inf, "Inf": np.inf, "nan": np.nan, "NaN": np.nan,
               "eps": np.finfo(float).eps, "true": 1.0, "false": 0.0}
_FUNCOES = {"sqrt": np.sqrt, "exp": np.exp, "log": np.log, "log10": np.log10, "sin": np.sin,
            "cos": np.cos, "tan": np.tan, "abs": np.abs, "floor": np.floor, "ceil": np.ceil,
            "round": np.round, "fix": np.trunc, "max": np.maximum, "min": np.minimum,
            "zeros": lambda *n: np.zeros(tuple(int(v) for v in n) if len(n) > 1 else (int(n[0]), int(n[0]))),
            "ones": lambda *n: np.ones(tuple(int(v) for v in n) if len(n) > 1 else (int(n[0]), int(n[0]))),
            "eye": lambda n, m=None: np.eye(int(n), int(m) if m is not None else None)}


class _Expressao:
    def __init__(self, texto, escopo):
        self.tokens = [t for t in _TOKEN_EXPR.findall(texto)]
        if "".join(self.tokens) != texto:
            raise ErroModelo(f"Expressão com símbolos não reconhecidos: {texto!r}")
        self.i = 0
        self.escopo = escopo
        self.colchetes = 0

    def espiar(self, pular_espaco=True):
        j = self.i
        while pular_espaco and j < len(self.tokens) and self.tokens[j].isspace():
            j += 1
        return self.tokens[j] if j < len(self.tokens) else None

    def tirar(self, esperado=None):
        while self.i < len(self.tokens) and self.tokens[self.i].isspace():
            self.i += 1
        if self.i >= len(self.tokens):
            raise ErroModelo("Expressão terminou antes do esperado.")
        token = self.tokens[self.i]
        if esperado is not None and token != esperado:
            raise ErroModelo(f"Esperava {esperado!r} e encontrei {token!r}.")
        self.i += 1
        return token

    def avaliar(self):
        valor = self.binario(0)
        if self.espiar() is not None:
            raise ErroModelo(f"Sobra texto após a expressão: {self.espiar()!r}")
        return valor

    _PRECEDENCIA = {"||": 1, "&&": 2, "==": 3, "~=": 3, "<": 3, ">": 3, "<=": 3, ">=": 3,
                    "+": 4, "-": 4, "*": 5, "/": 5, ".*": 5, "./": 5, "^": 7, ".^": 7}

    def fim_de_elemento(self):
        """Dentro de colchetes, espaço antes de +/- sem espaço depois separa elementos: [1 -2]."""
        if not self.colchetes or self.i >= len(self.tokens) or not self.tokens[self.i].isspace():
            return False
        j = self.i + 1
        if j < len(self.tokens) and self.tokens[j] in "+-" and j + 1 < len(self.tokens):
            return not self.tokens[j + 1].isspace()
        return j < len(self.tokens) and self.tokens[j] not in self._PRECEDENCIA and self.tokens[j] not in ",;])'"

    def binario(self, minimo):
        esquerda = self.unario()
        while True:
            if self.fim_de_elemento():
                return esquerda
            operador = self.espiar()
            if operador not in self._PRECEDENCIA or self._PRECEDENCIA[operador] < minimo:
                return esquerda
            self.tirar()
            prioridade = self._PRECEDENCIA[operador]
            direita = self.binario(prioridade + (0 if operador in {"^", ".^"} else 1))
            esquerda = self.aplicar(operador, esquerda, direita)

    @staticmethod
    def aplicar(operador, a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        if operador == "+":
            return a + b
        if operador == "-":
            return a - b
        if operador in {".*"}:
            return a * b
        if operador == "*":
            return a * b if a.ndim == 0 or b.ndim == 0 else np.atleast_2d(a) @ np.atleast_2d(b)
        if operador in {"/", "./"}:
            return a / b
        if operador in {"^", ".^"}:
            return np.power(a, b)
        comparacoes = {"==": np.equal, "~=": np.not_equal, "<": np.less, ">": np.greater,
                       "<=": np.less_equal, ">=": np.greater_equal}
        if operador in comparacoes:
            return comparacoes[operador](a, b).astype(float)
        if operador == "&&":
            return float(bool(a) and bool(b))
        return float(bool(a) or bool(b))

    def unario(self):
        token = self.espiar()
        if token in {"-", "+"}:
            self.tirar()
            valor = self.binario(6)
            return -np.asarray(valor, float) if token == "-" else valor
        if token == "~":
            self.tirar()
            return float(not np.any(self.binario(6)))
        valor = self.primario()
        while self.espiar(pular_espaco=False) == "'":
            self.tirar()
            valor = np.asarray(valor).T
        return valor

    def primario(self):
        token = self.tirar()
        if token == "(":
            antes, self.colchetes = self.colchetes, 0
            valor = self.binario(0)
            self.colchetes = antes
            self.tirar(")")
            return valor
        if token == "[":
            return self.matriz()
        if token.startswith("'"):
            return token[1:-1]
        if re.fullmatch(r"(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", token):
            return float(token)
        if re.fullmatch(r"[A-Za-z_]\w*", token):
            return self.nome(token)
        raise ErroModelo(f"Símbolo inesperado: {token!r}")

    def argumentos(self):
        self.tirar("(")
        antes, self.colchetes = self.colchetes, 0
        valores = []
        if self.espiar() != ")":
            while True:
                valores.append(self.binario(0))
                if self.espiar() == ",":
                    self.tirar()
                    continue
                break
        self.tirar(")")
        self.colchetes = antes
        return valores

    def nome(self, nome):
        chamada = self.espiar(pular_espaco=False) == "("
        valor = _procurar(self.escopo, nome)
        if valor is not _AUSENTE:
            if chamada:
                indices = self.argumentos()
                array = np.asarray(valor)
                if len(indices) == 1:
                    return array.ravel(order="F")[int(indices[0]) - 1]
                return np.atleast_2d(array)[int(indices[0]) - 1, int(indices[1]) - 1]
            return valor
        if nome in _CONSTANTES and not chamada:
            return _CONSTANTES[nome]
        if nome in _FUNCOES and chamada:
            return _FUNCOES[nome](*self.argumentos())
        raise ErroModelo(f"A variável {nome} não existe no workspace.")

    def matriz(self):
        self.colchetes += 1
        linhas, linha = [], []
        while True:
            token = self.espiar()
            if token == "]":
                self.tirar()
                break
            if token in {",", None}:
                if token is None:
                    raise ErroModelo("Colchete sem fechamento.")
                self.tirar()
                continue
            if token == ";":
                self.tirar()
                linhas.append(linha)
                linha = []
                continue
            linha.append(np.atleast_2d(np.asarray(self.binario(0), float)))
        self.colchetes -= 1
        if linha or not linhas:
            linhas.append(linha)
        blocos = [np.hstack(l) for l in linhas if l]
        return np.vstack(blocos) if blocos else np.empty((0, 0))


_AUSENTE = object()


def _procurar(escopo, nome):
    for candidato in (nome, f"_m_{nome}"):
        if candidato in escopo:
            return escopo[candidato]
    return _AUSENTE


def avaliar(texto, escopo=None):
    """Avalia uma expressão de parâmetro do Simulink (subconjunto do MATLAB)."""
    texto = (texto or "").strip()
    if not texto:
        raise ErroModelo("Parâmetro vazio.")
    return _Expressao(texto, escopo or {}).avaliar()


def identificadores(texto):
    nomes = set(re.findall(r"(?<![\w.'])([A-Za-z]\w*)", re.sub(r"'[^']*'", "", texto or "")))
    return {n for n in nomes if n not in _CONSTANTES and n not in _FUNCOES}


# ===================================================================== blocos
def _vetor(valor):
    return np.atleast_1d(np.asarray(valor, float)).ravel(order="F")


class _Comportamento:
    estados = 0
    direto = True           # saída depende da entrada no mesmo instante
    periodo = None          # None: contínuo/herdado; >0: discreto (amostra e segura)
    fonte_constante = False

    def __init__(self, bloco, avaliador):
        self.bloco = bloco
        self.avaliar = avaliador
        tempo = bloco.p("SampleTime")
        if tempo not in (None, ""):
            valor = float(np.asarray(self.avaliar("SampleTime")).ravel()[0])
            if np.isfinite(valor) and valor > 0:
                self.periodo = valor
            elif np.isinf(valor):
                self.fonte_constante = True

    def estado_inicial(self):
        return np.zeros(self.estados)

    def saidas(self, t, entradas, x):
        raise NotImplementedError

    def derivadas(self, t, entradas, x):
        return np.zeros(self.estados)


class _Constante(_Comportamento):
    direto = False

    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.valor = _vetor(self.avaliar("Value"))

    def saidas(self, t, entradas, x):
        return [self.valor]


class _Terra(_Comportamento):
    direto = False

    def saidas(self, t, entradas, x):
        return [np.zeros(1)]


class _Degrau(_Comportamento):
    direto = False

    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.instante = float(_vetor(self.avaliar("Time"))[0])
        self.antes = _vetor(self.avaliar("Before"))
        self.depois = _vetor(self.avaliar("After"))

    def saidas(self, t, entradas, x):
        return [self.depois if t >= self.instante - 1e-12 else self.antes]


class _Relogio(_Comportamento):
    direto = False

    def saidas(self, t, entradas, x):
        return [np.array([t])]


class _Soma(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        sinais = (bloco.p("Inputs") or "++").strip()
        if re.fullmatch(r"\d+", sinais):
            sinais = "+" * int(sinais)
        self.sinais = [s for s in sinais if s in "+-"]

    def saidas(self, t, entradas, x):
        if len(self.sinais) == 1:  # soma dos elementos de um vetor
            return [np.array([np.sum(entradas[0]) * (1 if self.sinais[0] == "+" else -1)])]
        total = 0.0
        for sinal, valor in zip(self.sinais, entradas):
            total = total + (valor if sinal == "+" else -valor)
        return [_vetor(total)]


class _Ganho(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.ganho = np.asarray(self.avaliar("Gain"), float)
        self.matricial = "Matrix" in (bloco.p("Multiplication") or "")

    def saidas(self, t, entradas, x):
        if self.matricial and self.ganho.ndim == 2:
            return [_vetor(self.ganho @ entradas[0])]
        return [_vetor(self.ganho.ravel() * entradas[0] if self.ganho.size > 1 else self.ganho * entradas[0])]


class _Produto(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        operacoes = (bloco.p("Inputs") or "2").strip()
        self.operacoes = "*" * int(operacoes) if operacoes.isdigit() else [o for o in operacoes if o in "*/"]

    def saidas(self, t, entradas, x):
        total = 1.0
        for operacao, valor in zip(self.operacoes, entradas):
            total = total * valor if operacao == "*" else total / valor
        return [_vetor(total)]


class _Chave(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.criterio = (bloco.p("Criteria") or "u2 >= Threshold").replace(" ", "")
        self.limiar = float(_vetor(self.avaliar("Threshold"))[0]) if bloco.p("Threshold") else 0.0

    def saidas(self, t, entradas, x):
        u1, u2, u3 = entradas
        if self.criterio == "u2>=Threshold":
            passa = u2 >= self.limiar
        elif self.criterio == "u2>Threshold":
            passa = u2 > self.limiar
        else:
            passa = u2 != 0
        return [_vetor(np.where(passa, u1, u3))]


class _Saturacao(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.superior = _vetor(self.avaliar("UpperLimit"))
        self.inferior = _vetor(self.avaliar("LowerLimit"))

    def saidas(self, t, entradas, x):
        return [np.clip(entradas[0], self.inferior, self.superior)]


class _Mux(_Comportamento):
    def saidas(self, t, entradas, x):
        return [np.concatenate([_vetor(e) for e in entradas])]


class _Demux(_Comportamento):
    def __init__(self, bloco, avaliador, n_saidas):
        super().__init__(bloco, avaliador)
        larguras = _vetor(self.avaliar("Outputs")) if bloco.p("Outputs") else np.array([n_saidas])
        self.larguras = [int(v) for v in larguras] if larguras.size > 1 else None
        self.n_saidas = n_saidas

    def saidas(self, t, entradas, x):
        sinal = _vetor(entradas[0])
        if self.larguras:
            cortes = np.cumsum(self.larguras)[:-1]
            return list(np.split(sinal, cortes))
        if sinal.size % self.n_saidas:
            raise ErroModelo(f"O Demux {self.bloco.nome!r} recebeu {sinal.size} sinais para {self.n_saidas} saídas.")
        return list(np.split(sinal, self.n_saidas))


class _Integrador(_Comportamento):
    direto = False
    estados = 1

    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        self.x0 = _vetor(self.avaliar("InitialCondition")) if bloco.p("InitialCondition") else np.zeros(1)
        self.estados = self.x0.size

    def estado_inicial(self):
        return self.x0.copy()

    def saidas(self, t, entradas, x):
        return [x.copy()]

    def derivadas(self, t, entradas, x):
        return _vetor(entradas[0]) * np.ones(self.estados)


class _FuncaoTransferencia(_Comportamento):
    def __init__(self, bloco, avaliador):
        super().__init__(bloco, avaliador)
        from scipy import signal

        numerador = _vetor(self.avaliar("Numerator") if bloco.p("Numerator") else 1.0)
        denominador = _vetor(self.avaliar("Denominator") if bloco.p("Denominator") else [1.0, 1.0])
        if numerador.size > denominador.size:
            raise ErroModelo(f"A Transfer Fcn {bloco.nome!r} é imprópria.")
        self.A, self.B, self.C, self.D = signal.tf2ss(numerador, denominador)
        self.estados = self.A.shape[0]
        self.direto = bool(np.any(self.D))

    def saidas(self, t, entradas, x):
        u = _vetor(entradas[0]) if entradas else np.zeros(1)
        return [_vetor(self.C @ x + (self.D @ u if self.direto else 0.0))]

    def derivadas(self, t, entradas, x):
        return self.A @ x + self.B @ _vetor(entradas[0])


class _Segurador(_Comportamento):
    def saidas(self, t, entradas, x):
        return [_vetor(entradas[0])]


class _Aleatorio(_Comportamento):
    direto = False

    def __init__(self, bloco, avaliador, base):
        super().__init__(bloco, avaliador)
        if self.periodo is None:
            self.periodo = base  # tempo herdado (-1) numa fonte: passo base do diagrama
        semente = int(_vetor(self.avaliar("Seed"))[0]) if bloco.p("Seed") else 0
        self.gerador = np.random.default_rng(semente)

    def saidas(self, t, entradas, x):
        return [self.sortear()]


class _Normal(_Aleatorio):
    def __init__(self, bloco, avaliador, base):
        super().__init__(bloco, avaliador, base)
        self.media = _vetor(self.avaliar("Mean")) if bloco.p("Mean") else np.zeros(1)
        variancia = _vetor(self.avaliar("Variance")) if bloco.p("Variance") else np.ones(1)
        self.desvio = np.sqrt(variancia)

    def sortear(self):
        return self.media + self.desvio * self.gerador.standard_normal(self.media.size)


class _Uniforme(_Aleatorio):
    def __init__(self, bloco, avaliador, base):
        super().__init__(bloco, avaliador, base)
        self.minimo = _vetor(self.avaliar("Minimum")) if bloco.p("Minimum") else -np.ones(1)
        self.maximo = _vetor(self.avaliar("Maximum")) if bloco.p("Maximum") else np.ones(1)

    def sortear(self):
        return self.gerador.uniform(self.minimo, self.maximo)


class _FuncaoS(_Comportamento):
    """S-function de nível 1 (flags 0, 1 e 3), convertida para Python."""

    def __init__(self, bloco, avaliador, funcoes):
        super().__init__(bloco, avaliador)
        nome = bloco.p("FunctionName")
        if nome not in funcoes:
            raise ErroModelo(f"A S-function {nome!r} do bloco {bloco.nome!r} não foi convertida para Python.")
        self.funcao = funcoes[nome]
        texto = (bloco.p("Parameters") or "").strip()
        self.parametros = [self.avaliar(None, parte) for parte in _dividir_virgulas(texto)] if texto else []
        tamanhos, x0 = self.chamar(0.0, np.zeros(0), np.zeros(0), 0, saidas=2)
        tamanhos = _vetor(tamanhos)
        if tamanhos.size < 4:
            raise ErroModelo(f"A S-function {nome!r} não devolveu o vetor de tamanhos no flag 0.")
        self.estados = int(tamanhos[0])
        if int(tamanhos[1]):
            raise ErroModelo(f"A S-function {nome!r} tem estados discretos, ainda fora da cobertura.")
        self.n_saidas = int(tamanhos[2])
        self.n_entradas = int(tamanhos[3])
        self.direto = bool(tamanhos[5]) if tamanhos.size > 5 else True
        self.x0 = _vetor(x0) if self.estados else np.zeros(0)
        if self.x0.size != self.estados:
            raise ErroModelo(f"A S-function {nome!r} declarou {self.estados} estados e x0 com {self.x0.size}.")

    def chamar(self, t, x, u, flag, saidas=1):
        resultado = self.funcao(t, x.reshape(-1, 1), u.reshape(-1, 1), float(flag), *self.parametros,
                                _saidas=saidas)
        return resultado

    def estado_inicial(self):
        return self.x0.copy()

    def saidas(self, t, entradas, x):
        u = np.concatenate([_vetor(e) for e in entradas]) if entradas else np.zeros(0)
        return [_vetor(self.chamar(t, x, u, 3))]

    def derivadas(self, t, entradas, x):
        u = np.concatenate([_vetor(e) for e in entradas]) if entradas else np.zeros(0)
        return _vetor(self.chamar(t, x, u, 1))


class _ParaWorkspace(_Comportamento):
    direto = True

    def __init__(self, bloco, avaliador, base):
        super().__init__(bloco, avaliador)
        self.nome = bloco.p("VariableName") or "simout"
        self.registro_periodo = self.periodo or base
        self.periodo = None  # o registro não segura o sinal; só amostra
        valor = float(_vetor(self.avaliar("MaxDataPoints"))[0]) if bloco.p("MaxDataPoints") else np.inf
        self.maximo = None if not np.isfinite(valor) else int(valor)
        self.decimacao = int(_vetor(self.avaliar("Decimation"))[0]) if bloco.p("Decimation") else 1
        self.formato = (bloco.p("SaveFormat") or "Array").lower()
        self.tempos, self.valores, self.contagem = [], [], 0

    def registrar(self, t, valor):
        if self.contagem % max(self.decimacao, 1) == 0:
            self.tempos.append(t)
            self.valores.append(_vetor(valor).copy())
        self.contagem += 1

    def saidas(self, t, entradas, x):
        return []

    def resultado(self):
        tempos, valores = np.array(self.tempos), np.array(self.valores)
        if self.maximo is not None:
            tempos, valores = tempos[-self.maximo:], valores[-self.maximo:]
        if self.formato == "array":
            return valores
        return SerieTemporal(tempos.reshape(-1, 1), valores, self.nome)


@dataclass
class SerieTemporal:
    """Sinal salvo como Timeseries ou Structure With Time: .Time e .Data, como no MATLAB."""
    Time: np.ndarray
    Data: np.ndarray
    nome: str = ""

    @property
    def time(self):
        return self.Time

    @property
    def signals(self):
        return type("Sinais", (), {"values": self.Data})()


def _dividir_virgulas(texto):
    partes, nivel, atual = [], 0, ""
    for caractere in texto:
        if caractere in "([":
            nivel += 1
        elif caractere in ")]":
            nivel -= 1
        if caractere == "," and nivel == 0:
            partes.append(atual)
            atual = ""
        else:
            atual += caractere
    partes.append(atual)
    return [p.strip() for p in partes if p.strip()]


# ================================================================== simulação
def verificar(modelo, funcoes=None):
    """Lista o que impede a simulação em Python (blocos sem cobertura, S-functions ausentes)."""
    problemas = []
    if not modelo.blocos:
        problemas.append("O sistema principal não tem blocos legíveis para simular.")
    for bloco in modelo.blocos.values():
        if bloco.tipo not in COBERTOS:
            problemas.append(f"Bloco {bloco.nome!r} do tipo {bloco.tipo} ainda não tem equivalente Python.")
        if bloco.tipo == "S-Function" and funcoes is not None and bloco.p("FunctionName") not in funcoes:
            problemas.append(f"A S-function {bloco.p('FunctionName')!r} não está entre as fontes convertidas.")
    return problemas


PARAMETROS_AVALIADOS = {
    "Constant": ("Value", "SampleTime"), "Step": ("Time", "Before", "After", "SampleTime"),
    "Sum": ("SampleTime",), "Gain": ("Gain", "SampleTime"), "Product": ("SampleTime",),
    "Switch": ("Threshold", "SampleTime"), "Saturate": ("UpperLimit", "LowerLimit", "SampleTime"),
    "Integrator": ("InitialCondition",), "TransferFcn": ("Numerator", "Denominator"),
    "ZeroOrderHold": ("SampleTime",), "RandomNumber": ("Mean", "Variance", "Seed", "SampleTime"),
    "UniformRandomNumber": ("Minimum", "Maximum", "Seed", "SampleTime"),
    "S-Function": ("Parameters",), "ToWorkspace": ("SampleTime", "MaxDataPoints", "Decimation"),
    "Demux": ("Outputs",),
}


def variaveis_necessarias(modelo):
    """Variáveis do workspace usadas nos parâmetros do diagrama (sem as de máscara)."""
    nomes = set()
    for chave in ("StartTime", "StopTime"):
        nomes |= identificadores(modelo.configuracao.get(chave, ""))
    for bloco in modelo.blocos.values():
        locais = set(bloco.mascara)
        for texto in bloco.mascara.values():
            nomes |= identificadores(texto)
        for chave in PARAMETROS_AVALIADOS.get(bloco.tipo, ()):
            nomes |= identificadores(bloco.p(chave) or "") - locais
    return nomes


def scripts_dos_callbacks(modelo):
    """Nomes chamados nos callbacks do modelo (PreLoadFcn, PostLoadFcn, InitFcn, StartFcn), em ordem."""
    chamados, outros = [], []
    for chave in ("PreLoadFcn", "PostLoadFcn", "InitFcn", "StartFcn"):
        for comando in re.split(r"[;,\n]+", modelo.callbacks.get(chave, "")):
            comando = comando.strip()
            if not comando or comando.startswith("%"):
                continue
            if re.fullmatch(r"[A-Za-z]\w*", comando):
                chamados.append((chave, comando))
            else:
                outros.append((chave, comando))
    return chamados, outros


def _numero_de_portas(modelo):
    entradas, saidas = {}, {}
    for origem, porta_o, destino, porta_d in modelo.ligacoes:
        saidas[origem] = max(saidas.get(origem, 0), porta_o)
        entradas[destino] = max(entradas.get(destino, 0), porta_d)
    for nome, bloco in modelo.blocos.items():
        portas = re.findall(r"\d+", bloco.p("Ports") or "")
        if portas:
            entradas[nome] = max(entradas.get(nome, 0), int(portas[0]))
            if len(portas) > 1:
                saidas[nome] = max(saidas.get(nome, 0), int(portas[1]))
    return entradas, saidas


def _passo_base(periodos, inicio, fim):
    periodos = [p for p in periodos if p and np.isfinite(p) and p > 0]
    if not periodos:
        return (fim - inicio) / 1000
    fracoes = [Fraction(p).limit_denominator(10**9) for p in periodos]
    numerador = fracoes[0].numerator
    denominador = fracoes[0].denominator
    for f in fracoes[1:]:
        numerador = math.gcd(numerador * f.denominator, f.numerator * denominador)
        denominador = denominador * f.denominator
        g = math.gcd(numerador, denominador)
        numerador, denominador = numerador // g, denominador // g
    return numerador / denominador


def simular(modelo, espaco=None, funcoes=None, inicio=None, fim=None, tolerancia=1e-6):
    """Simula o diagrama e devolve um dicionário com as variáveis dos blocos To Workspace e 'tout'."""
    from scipy.integrate import solve_ivp

    if isinstance(modelo, (str, Path, bytes)):
        modelo = carregar(modelo)
    funcoes = dict(funcoes or {})
    problemas = verificar(modelo, funcoes)
    if problemas:
        raise ErroModelo("O diagrama não pode ser simulado em Python: " + " ".join(problemas))
    base_escopo = dict(espaco or {})

    def avaliador_de(bloco):
        mascara = {}
        for nome, texto in bloco.mascara.items():
            try:
                mascara[nome] = avaliar(texto, base_escopo)
            except ErroModelo as erro:
                raise ErroModelo(f"Parâmetro de máscara {nome} do bloco {bloco.nome!r}: {erro}") from None
        escopo = ChainMap(mascara, base_escopo)

        def avaliar_parametro(nome, texto=None):
            texto = bloco.p(nome) if texto is None else texto
            try:
                return avaliar(texto, escopo)
            except ErroModelo as erro:
                rotulo = nome or texto
                raise ErroModelo(f"Parâmetro {rotulo} do bloco {bloco.nome!r}: {erro}") from None
        return avaliar_parametro

    def tempo(chave, padrao):
        texto = modelo.configuracao.get(chave)
        try:
            return float(_vetor(avaliar(texto, base_escopo))[0]) if texto else padrao
        except ErroModelo:
            return padrao

    inicio = tempo("StartTime", 0.0) if inicio is None else float(inicio)
    fim = tempo("StopTime", 10.0) if fim is None else float(fim)
    if not np.isfinite(fim) or fim <= inicio:
        raise ErroModelo(f"O tempo final da simulação ({fim}) precisa ser finito e maior que o inicial. "
                         "Informe fim=... ao chamar simular.")

    entradas_n, saidas_n = _numero_de_portas(modelo)
    blocos = [b for b in modelo.blocos.values() if b.tipo not in SUMIDOUROS]

    # Passo base: períodos discretos declarados (avaliados sem criar os blocos aleatórios).
    periodos = []
    for bloco in blocos:
        if bloco.p("SampleTime") not in (None, ""):
            try:
                periodos.append(float(_vetor(avaliador_de(bloco)("SampleTime"))[0]))
            except ErroModelo:
                pass
    base = _passo_base(periodos, inicio, fim)

    comportamentos = {}
    for bloco in blocos:
        avaliador = avaliador_de(bloco)
        tipo = bloco.tipo
        if tipo == "Constant":
            c = _Constante(bloco, avaliador)
        elif tipo == "Ground":
            c = _Terra(bloco, avaliador)
        elif tipo == "Step":
            c = _Degrau(bloco, avaliador)
        elif tipo == "Clock":
            c = _Relogio(bloco, avaliador)
        elif tipo == "Sum":
            c = _Soma(bloco, avaliador)
        elif tipo == "Gain":
            c = _Ganho(bloco, avaliador)
        elif tipo == "Product":
            c = _Produto(bloco, avaliador)
        elif tipo == "Switch":
            c = _Chave(bloco, avaliador)
        elif tipo == "Saturate":
            c = _Saturacao(bloco, avaliador)
        elif tipo == "Mux":
            c = _Mux(bloco, avaliador)
        elif tipo == "Demux":
            c = _Demux(bloco, avaliador, saidas_n.get(bloco.nome, 1))
        elif tipo == "Integrator":
            c = _Integrador(bloco, avaliador)
        elif tipo == "TransferFcn":
            c = _FuncaoTransferencia(bloco, avaliador)
        elif tipo == "ZeroOrderHold":
            c = _Segurador(bloco, avaliador)
        elif tipo == "RandomNumber":
            c = _Normal(bloco, avaliador, base)
        elif tipo == "UniformRandomNumber":
            c = _Uniforme(bloco, avaliador, base)
        elif tipo == "S-Function":
            c = _FuncaoS(bloco, avaliador, funcoes)
        elif tipo == "ToWorkspace":
            c = _ParaWorkspace(bloco, avaliador, base)
        else:  # pragma: no cover - barrado por verificar()
            raise ErroModelo(f"Bloco {bloco.nome!r} sem equivalente.")
        comportamentos[bloco.nome] = c

    # Ligações de entrada de cada bloco: porta -> (origem, porta da origem)
    alimentacao = {nome: {} for nome in comportamentos}
    for origem, porta_o, destino, porta_d in modelo.ligacoes:
        if destino in alimentacao and origem in comportamentos:
            alimentacao[destino][porta_d] = (origem, porta_o)
    for nome, portas in alimentacao.items():
        faltando = [p for p in range(1, entradas_n.get(nome, 0) + 1) if p not in portas]
        if faltando:
            raise ErroModelo(f"O bloco {nome!r} tem a entrada {faltando[0]} desconectada.")

    # Ordem de cálculo: dependências só por blocos com alimentação direta.
    pendentes = {nome: {o for o, _ in alimentacao[nome].values()} if (c.direto or c.periodo) else set()
                 for nome, c in comportamentos.items()}
    ordem = []
    prontos = [n for n, d in pendentes.items() if not d]
    while prontos:
        atual = prontos.pop(0)
        ordem.append(atual)
        for nome, deps in pendentes.items():
            if atual in deps:
                deps.discard(atual)
                if not deps and nome not in ordem and nome not in prontos:
                    prontos.append(nome)
    if len(ordem) != len(comportamentos):
        laco = sorted(set(comportamentos) - set(ordem))
        raise ErroModelo("Laço algébrico entre os blocos " + ", ".join(repr(n) for n in laco[:6]) + ".")

    com_estado = [n for n in ordem if comportamentos[n].estados]
    fatias, posicao = {}, 0
    for nome in com_estado:
        fatias[nome] = slice(posicao, posicao + comportamentos[nome].estados)
        posicao += comportamentos[nome].estados
    X = np.concatenate([comportamentos[n].estado_inicial() for n in com_estado]) if com_estado else np.zeros(0)

    seguros = {}       # saídas seguradas dos blocos discretos
    passos = int(round((fim - inicio) / base))
    razoes = {nome: max(int(round(c.periodo / base)), 1) for nome, c in comportamentos.items() if c.periodo}
    registro = {nome: max(int(round(c.registro_periodo / base)), 1)
                for nome, c in comportamentos.items() if isinstance(c, _ParaWorkspace)}

    def calcular(t, X, k=None, t_degrau=None):
        valores = {}
        for nome in ordem:
            c = comportamentos[nome]
            if t_degrau is not None and isinstance(c, _Degrau):
                valores[nome] = c.saidas(t_degrau, [], None)
                continue
            fontes_bloco = [alimentacao[nome][p] for p in range(1, entradas_n.get(nome, 0) + 1)]
            if c.direto or c.periodo or all(origem in valores for origem, _ in fontes_bloco):
                entradas = [valores[origem][porta - 1] for origem, porta in fontes_bloco]
            else:
                entradas = []  # sem alimentação direta: a saída vem só do estado
            if c.periodo:
                if k is not None and k % razoes[nome] == 0:
                    seguros[nome] = c.saidas(t, entradas, None)
                valores[nome] = seguros[nome]
            else:
                x = X[fatias[nome]] if nome in fatias else None
                valores[nome] = c.saidas(t, entradas, x)
        return valores

    def derivada(t, X, t_degrau):
        valores = calcular(t, X, None, t_degrau)
        dX = np.zeros_like(X)
        for nome in com_estado:
            c = comportamentos[nome]
            entradas = [valores[alimentacao[nome][p][0]][alimentacao[nome][p][1] - 1]
                        for p in range(1, entradas_n.get(nome, 0) + 1)]
            dX[fatias[nome]] = c.derivadas(t, entradas, X[fatias[nome]])
        return dX

    degraus = sorted({c.instante for c in comportamentos.values() if isinstance(c, _Degrau)})
    tout = []
    for k in range(passos + 1):
        t = inicio + k * base
        valores = calcular(t, X, k)
        tout.append(t)
        for nome, c in comportamentos.items():
            if isinstance(c, _ParaWorkspace) and k % registro[nome] == 0:
                origem, porta = alimentacao[nome][1]
                c.registrar(t, valores[origem][porta - 1])
        if k == passos or not com_estado:
            continue
        proximo = inicio + (k + 1) * base
        folga = 1e-9 * base
        cortes = [t] + [d for d in degraus if t + folga < d < proximo - folga] + [proximo]
        for a, b in zip(cortes[:-1], cortes[1:]):
            # Degraus ficam constantes dentro de cada trecho (valem o do meio do trecho).
            meio = (a + b) / 2
            solucao = solve_ivp(lambda tau, Xi: derivada(tau, Xi, meio), (a, b), X, method="LSODA",
                                rtol=tolerancia, atol=tolerancia * 1e-3)
            if not solucao.success:
                raise ErroModelo(f"O integrador falhou em t = {a:g}: {solucao.message}")
            X = solucao.y[:, -1]

    resultado = {"tout": np.array(tout).reshape(-1, 1)}
    for c in comportamentos.values():
        if isinstance(c, _ParaWorkspace):
            resultado[c.nome] = c.resultado()
    return resultado
