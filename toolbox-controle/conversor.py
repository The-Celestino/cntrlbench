"""Traduz o subconjunto numérico de MATLAB coberto pelo protótipo."""

import ast
from dataclasses import asdict, dataclass
import keyword
import re


IDENTIFICADOR = r"[A-Za-z][A-Za-z0-9_]*"
NUMERO = r"(?:[0-9]+(?:\.(?![*/^'])[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?"
STRING = r"'(?:[^'\r\n]|'')*'"
TOKEN = re.compile(fr"{NUMERO}|{IDENTIFICADOR}|\.['*/^]|==|~=|<=|>=|&&|\|\||[+*/^'(),;:\[\]\n.=@|&~<>-]")
ASSINATURA = re.compile(
    fr"function\s+(?:\[\s*({IDENTIFICADOR}(?:(?:\s*,\s*|\s+){IDENTIFICADOR})*)\s*\]|({IDENTIFICADOR}))"
    fr"\s*=\s*({IDENTIFICADOR})\s*\(([^()]*)\)")
PRECEDENCIA = {"||": 1, "&&": 2, "|": 3, "&": 4, "==": 5, "~=": 5,
               "<": 5, ">": 5, "<=": 5, ">=": 5, ":": 7,
               "+": 10, "-": 10, "*": 20, "/": 20, ".*": 20,
               "./": 20, "^": 40, ".^": 40}
FUNCOES = {
    "sqrt": ("_matlab.raiz", {1}), "abs": ("np.abs", {1}),
    "exp": ("np.exp", {1}), "log": ("np.emath.log", {1}),
    "sin": ("np.sin", {1}), "cos": ("np.cos", {1}),
    "zeros": ("_matlab.zeros", {1, 2}), "ones": ("_matlab.ones", {1, 2}),
    "eye": ("_matlab.eye", {1, 2}), "size": ("_matlab.size", {2}),
    "length": ("_matlab.length", {1}), "diag": ("_matlab.diag", {1}),
    "rank": ("np.linalg.matrix_rank", {1}), "expm": ("scipy.linalg.expm", {1}),
    "ss": ("_matlab.ss", {4, 5}), "tf": ("_matlab.tf", {2, 3}),
    "ctrb": ("control.ctrb", {2}), "obsv": ("control.obsv", {2}),
    "c2d": ("_matlab.c2d", {2}), "place": ("_matlab.place", {3}),
    "acker": ("_matlab.acker", {3}), "num2str": ("_matlab.num2str", {1}),
    "lqr": ("_matlab.lqr", {3, 4}), "dlqr": ("_matlab.dlqr", {4}),
    "step": ("_matlab.step", {1, 2}), "quadprog": ("_matlab.quadprog", {6}),
    "ode45": ("_matlab.ode45", {3}), "fsolve": ("_matlab.fsolve", {2}),
    "jacobian": ("_matlab.jacobiana", {2}), "double": ("_matlab.double", {1}),
    "tfdata": ("_matlab.tfdata", {1, 2}), "ssdata": ("_matlab.ssdata", {1}),
    "eig": ("_matlab.eig", {1}), "inv": ("np.linalg.inv", {1}),
    "sum": ("_matlab.soma", {1, 2}), "fix": ("np.trunc", {1}),
    # System Identification Toolbox (modelos de processo), em _identificacao.py
    "iddata": ("_ident.iddata", {3}), "idproc": ("_ident.idproc", {1}),
    "pem": ("_ident.pem", {2}), "idsim": ("_ident.idsim", {2}),
    "compare": ("_ident.compare", {2, 3, 4}), "getpvec": ("_ident.getpvec", {1}),
}
RESERVADOS = {"np", "scipy", "control", "plt", "print", "locals"}
MULTIPLAS_SAIDAS = {"lqr": 3, "dlqr": 3, "step": 3, "ode45": 2, "fsolve": 4,
                   "tfdata": 2, "ssdata": 4, "compare": 2}
IDENTIFICACAO = {"iddata", "idproc", "pem", "idsim"}
CADEIA = re.compile(fr"({IDENTIFICADOR})\s*=\s*(iddata|idproc|pem|idsim)\s*\((.*)\)", re.S)
GRAFICOS = {"figure", "subplot", "plot", "xlabel", "ylabel", "legend", "title", "grid"}


@dataclass(frozen=True)
class Pendencia:
    linha: int
    trecho: str
    motivo: str


@dataclass(frozen=True)
class Expressao:
    codigo: str
    tipo: str = "incerto"


def nome_python(nome):
    if not re.fullmatch(IDENTIFICADOR, nome):
        raise ValueError(f"Identificador MATLAB não reconhecido: {nome!r}.")
    # O prefixo começa com sublinhado, que MATLAB não aceita em identificadores.
    return f"_m_{nome}" if keyword.iskeyword(nome) or nome in RESERVADOS else nome


def assinatura(texto):
    declaracao = next((linha.partition("%")[0].strip()
                       for linha in texto.splitlines()
                       if linha.partition("%")[0].strip()), "")
    campos = ASSINATURA.fullmatch(declaracao)
    if campos is None:
        return None
    saida1, saida2, nome, entradas = campos.groups()
    argumentos = [arg.strip() for arg in entradas.split(",")] if entradas.strip() else []
    return nome, argumentos, re.split(r"[,\s]+", saida1 or saida2)


class LeitorExpressao:
    def __init__(self, texto, variaveis, auxiliares, saidas=1):
        self.tokens = []
        self.posicao = 0
        self.variaveis = variaveis
        self.auxiliares = auxiliares
        self.dependencias = set()
        self.saidas = saidas
        self.indice = 0
        anterior = 0
        while anterior < len(texto):
            inicio = anterior
            while anterior < len(texto) and texto[anterior] in " \t\r":
                anterior += 1
            if anterior == len(texto):
                break
            espaco = anterior != inicio
            previo = self.tokens[-1][0] if self.tokens else ""
            # Entre colunas, espaço + aspas inicia texto. Sem espaço após valor é transposição.
            valor_previo = (previo in {")", "]", "'", ".'"} or
                            re.fullmatch(fr"{IDENTIFICADOR}|{NUMERO}", previo))
            string = re.match(STRING, texto[anterior:]) if texto[anterior] == "'" and (espaco or not valor_previo) else None
            token = string or TOKEN.match(texto, anterior)
            if token is None:
                raise ValueError(f"Sintaxe ainda não suportada: {texto[anterior:anterior + 20]!r}.")
            self.tokens.append((token.group(), espaco))
            anterior = anterior + token.end() if string else token.end()
        self.tokens.append(("", False))

    @property
    def perto(self):
        return self.tokens[self.posicao][0]

    def tirar(self, esperado=None):
        token = self.perto
        if not token or (esperado is not None and token != esperado):
            raise ValueError(f"Esperava {esperado or 'uma expressão'}, encontrei {token or 'fim'}.")
        self.posicao += 1
        return token

    def ler(self, minimo=0, em_matriz=False):
        token = self.tirar()
        if token in {"+", "-", "~"}:
            argumento = self.ler(30)
            valor = (Expressao(f"np.logical_not({argumento.codigo})") if token == "~" else
                     Expressao(f"({token}{argumento.codigo})", argumento.tipo))
        elif re.fullmatch(STRING, token):
            valor = Expressao(repr(token[1:-1].replace("''", "'")), "texto")
        elif token == "@":
            valor = self.anonima()
        elif token == ":" and self.indice:
            valor = Expressao("None", "faixa")
        elif token == "(":
            valor = self.ler()
            self.tirar(")")
        elif token == "[":
            valor = self.matriz()
        elif re.fullmatch(NUMERO, token):
            literal = float(token)
            if not (-float("inf") < literal < float("inf")):
                raise ValueError("Literal numérico fora da faixa.")
            valor = Expressao(repr(literal), "escalar")
        elif re.fullmatch(IDENTIFICADOR, token):
            valor = self.nome(token)
        else:
            raise ValueError(f"Expressão não suportada a partir de {token!r}.")

        while self.perto:
            operador = self.perto
            if operador == "." and minimo <= 40:
                self.tirar(".")
                atributo = self.tirar()
                if not re.fullmatch(IDENTIFICADOR, atributo):
                    raise ValueError(f"Propriedade MATLAB não mapeada: {atributo}.")
                valor = Expressao(f"_matlab.propriedade({valor.codigo}, {atributo!r})")
                continue
            if operador in {"'", ".'"}:
                if minimo > 40:
                    break
                self.tirar()
                valor = Expressao(f"_matlab.transpor({valor.codigo}, {operador == chr(39)})", valor.tipo)
                continue
            if PRECEDENCIA.get(operador, -1) < minimo:
                break
            # Em [a -b], o espaço antes do sinal separa colunas.
            if (em_matriz and operador in {"+", "-"} and self.tokens[self.posicao][1]
                    and not self.tokens[self.posicao + 1][1]):
                break
            self.tirar()
            if operador == ":":
                meio = self.ler(PRECEDENCIA[operador] + 1, em_matriz)
                if self.perto == ":":
                    self.tirar(":")
                    fim = self.ler(PRECEDENCIA[operador] + 1, em_matriz)
                    args = f"{valor.codigo}, {meio.codigo}, {fim.codigo}"
                else:
                    args = f"{valor.codigo}, 1, {meio.codigo}"
                funcao_faixa = "faixa" if self.indice else "intervalo"
                valor = Expressao(f"_matlab.{funcao_faixa}({args})", "faixa")
                continue
            if operador in {"^", ".^"} and self.perto in {"+", "-"}:
                sinal = self.tirar()
                expoente = self.ler(41, em_matriz)
                if self.perto in {"^", ".^"}:
                    raise ValueError("Encadeie potências com expoente sinalizado usando parênteses explícitos.")
                direita = Expressao(f"({sinal}{expoente.codigo})", expoente.tipo)
            else:
                direita = self.ler(PRECEDENCIA[operador] + 1, em_matriz)
            valor = combinar(operador, valor, direita)
        return valor

    def anonima(self):
        self.tirar("(")
        argumentos = []
        if self.perto != ")":
            argumentos.append(self.tirar())
            while self.perto == ",":
                self.tirar(",")
                argumentos.append(self.tirar())
        self.tirar(")")
        contexto = self.variaveis
        self.variaveis = contexto | dict.fromkeys(argumentos, "incerto")
        try:
            codigo = self.ler().codigo
        finally:
            self.variaveis = contexto
        nomes = ", ".join(nome_python(nome) for nome in argumentos)
        return Expressao(f"(lambda {nomes}: {codigo})")

    def argumentos(self, indexar=False):
        self.tirar("(")
        argumentos = []
        if indexar:
            self.indice += 1
        try:
            if self.perto != ")":
                argumentos.append(self.ler())
                while self.perto == ",":
                    self.tirar(",")
                    argumentos.append(self.ler())
            self.tirar(")")
            return argumentos
        finally:
            if indexar:
                self.indice -= 1

    def nome(self, nome):
        if self.perto != "(":
            if nome in self.variaveis:
                return Expressao(nome_python(nome), self.variaveis[nome])
            constantes = {"pi": "np.pi", "i": "1j", "j": "1j", "eps": "np.finfo(float).eps",
                          "true": "True", "false": "False", "Inf": "np.inf", "inf": "np.inf", "NaN": "np.nan", "nan": "np.nan"}
            if nome in constantes:
                return Expressao(constantes[nome], "escalar")
            if nome == "end" and self.indice:
                return Expressao("_matlab.FIM", "escalar")
            raise ValueError(f"Variável sem atribuição reconhecida: {nome}.")
        # Uma chamada aninhada recebe uma saída, mesmo na atribuição de várias saídas.
        saidas = self.saidas
        self.saidas = 1
        if nome not in self.variaveis and nome not in self.auxiliares:
            sem_adaptador = {
                "mpc": "Objeto do MATLAB Model Predictive Control Toolbox. Horizontes, pesos e restrições exigem um adaptador de modelo.",
                "setmpcsignals": "Classificação de sinais de MPC depende do adaptador de modelo.",
            }
            if nome in sem_adaptador:
                raise ValueError(sem_adaptador[nome])
        argumentos = self.argumentos(nome in self.variaveis)
        valores = ", ".join(arg.codigo for arg in argumentos)
        if nome in self.variaveis:
            if len(argumentos) not in {1, 2}:
                raise ValueError("A indexação aceita um ou dois índices.")
            tipo = "incerto" if any(arg.tipo == "faixa" for arg in argumentos) else "escalar"
            return Expressao(f"_matlab.indice({nome_python(nome)}, {valores})", tipo)
        if nome in self.auxiliares:
            assinatura_aux = self.auxiliares[nome]
            aridade, retorno = (assinatura_aux, 1) if isinstance(assinatura_aux, int) else assinatura_aux
            if len(argumentos) != aridade:
                raise ValueError(f"Número de argumentos incompatível com a função auxiliar {nome}.")
            if saidas > retorno:
                raise ValueError(f"Quantidade de saídas incompatível com a função auxiliar {nome}.")
            if retorno > 1:
                valores = f"{valores}, _saidas={saidas}" if valores else f"_saidas={saidas}"
            self.dependencias.add(nome)
            return Expressao(f"{nome_python(nome)}({valores})")
        if nome == "subs" and len(argumentos) == 1 and "_simbolos" in self.variaveis:
            return Expressao(f"_matlab.substituir({valores}, _simbolos, locals())")
        if nome in FUNCOES:
            equivalente, aridades = FUNCOES[nome]
            if len(argumentos) not in aridades:
                raise ValueError(f"Forma de chamada ainda não suportada: {nome} com {len(argumentos)} argumento(s).")
            if saidas > MULTIPLAS_SAIDAS.get(nome, 1):
                raise ValueError(f"A quantidade de saídas de {nome} não está coberta.")
            if nome in MULTIPLAS_SAIDAS:
                valores += f", saidas={saidas}"
            tipo = "escalar" if nome in {"size", "length", "rank"} else "incerto"
            return Expressao(f"{equivalente}({valores})", tipo)
        reconhecidas = {
            "load": "O carregamento de dados MATLAB ainda precisa de mapeamento de arquivo e variáveis.",
            "sim": "A execução de um diagrama Simulink não tem um equivalente automático.",
            "simsizes": "Interface de S-function, dependente do motor Simulink.",
        }
        raise ValueError(reconhecidas.get(nome, f"Chamada a {nome} sem equivalente implementado ou função auxiliar única no projeto."))

    def matriz(self):
        if self.perto == "]":
            self.tirar("]")
            return Expressao("np.empty((0, 0))", "matriz")
        linhas = []
        while self.perto == "\n":
            self.tirar("\n")
        while True:
            linha = []
            while True:
                linha.append(self.ler(em_matriz=True).codigo)
                if self.perto == ",":
                    self.tirar(",")
                elif self.perto in {";", "\n", "]"}:
                    break
                elif not self.perto or not self.tokens[self.posicao][1]:
                    raise ValueError("Separador de colunas inválido na matriz.")
            linhas.append(f"[{', '.join(linha)}]")
            if self.perto == "]":
                self.tirar("]")
                return Expressao(f"_matlab.bloco([{', '.join(linhas)}])", "matriz")
            self.tirar()
            while self.perto == "\n":
                self.tirar("\n")
            if self.perto == "]":
                self.tirar("]")
                return Expressao(f"_matlab.bloco([{', '.join(linhas)}])", "matriz")


def dividir_argumentos(texto):
    """Separa os argumentos de uma chamada no nível de topo. None se os parênteses não fecham."""
    partes, nivel, atual, aspas = [], 0, "", False
    for caractere in texto:
        if caractere == "'" and (aspas or not atual.rstrip()[-1:].isalnum()):
            aspas = not aspas
        elif not aspas and caractere in "([{":
            nivel += 1
        elif not aspas and caractere in ")]}":
            nivel -= 1
            if nivel < 0:
                return None
        if caractere == "," and nivel == 0 and not aspas:
            partes.append(atual.strip())
            atual = ""
        else:
            atual += caractere
    if nivel != 0 or aspas:
        return None
    partes.append(atual.strip())
    return partes


def cadeia_identificacao(lista, inicio, auxiliares):
    """Reconhece iddata → idproc → pem (→ idsim) em instruções seguidas.

    Devolve (próximo índice, passos) ou None. Cada passo é (linha, destino, função, argumentos).
    """
    passos, j = [], inicio
    while j < len(lista):
        numero, trecho, _ = lista[j]
        if not trecho:
            j += 1
            continue
        achado = CADEIA.fullmatch(trecho.strip())
        argumentos = dividir_argumentos(achado.group(3)) if achado else None
        if not achado or argumentos is None:
            break
        passos.append((numero, achado.group(1), achado.group(2), argumentos))
        j += 1
    while passos and not lista[j - 1][1]:
        j -= 1
    funcoes = [passo[2] for passo in passos]
    if (funcoes.count("idproc") != 1 or funcoes.count("pem") != 1 or not 1 <= funcoes.count("iddata") <= 2
            or funcoes.count("idsim") > 1):
        return None
    destinos = [passo[1] for passo in passos]
    if len(set(destinos)) != len(destinos) or any(d in auxiliares for d in destinos):
        return None
    por_funcao = {}
    for passo in passos:
        por_funcao.setdefault(passo[2], []).append(passo)
    estrutura, pem = por_funcao["idproc"][0], por_funcao["pem"][0]
    if len(estrutura[3]) != 1 or len(pem[3]) != 2 or pem[3][1] != estrutura[1]:
        return None
    dados = {passo[1]: passo for passo in por_funcao["iddata"]}
    if pem[3][0] not in dados or any(len(passo[3]) != 3 for passo in dados.values()):
        return None
    simulacao = por_funcao.get("idsim", [None])[0]
    if simulacao and (len(simulacao[3]) != 2 or simulacao[3][1] != pem[1]):
        return None
    # Os argumentos não podem depender de outros destinos da cadeia (tudo vira uma chamada só).
    permitidos = {pem[3][0], pem[3][1], pem[1]}
    for passo in passos:
        for argumento in passo[3]:
            usados = set(re.findall(IDENTIFICADOR, re.sub(STRING, "", argumento)))
            if usados & (set(destinos) - permitidos):
                return None
    return j, passos


def combinar(operador, esquerda, direita):
    a, b = esquerda.codigo, direita.codigo
    escalares = esquerda.tipo == direita.tipo == "escalar"
    if operador in {"&&", "||"}:
        convertido = "and" if operador == "&&" else "or"
        return Expressao(f"(_matlab.logico({a}) {convertido} _matlab.logico({b}))", "escalar")
    if operador in {"&", "|"}:
        convertido = "logical_and" if operador == "&" else "logical_or"
        return Expressao(f"np.{convertido}({a}, {b})")
    if operador in {"==", "~=", "<", ">", "<=", ">="}:
        return Expressao(f"({a} {'!=' if operador == '~=' else operador} {b})")
    if operador == "^" and escalares:
        return Expressao(f"({a} ** {b})", "escalar")
    if operador == "*" and not escalares:
        if "escalar" not in (esquerda.tipo, direita.tipo):
            return Expressao(f"_matlab.multiplicar({a}, {b})")
    if operador == "/" and direita.tipo != "escalar":
        return Expressao(f"_matlab.dividir_por_escalar({a}, {b})")
    if operador == "^" and not escalares:
        return Expressao(f"_matlab.potencia({a}, {b})")
    traduzido = {".*": "*", "./": "/", ".^": "**", "^": "**"}.get(operador, operador)
    return Expressao(f"({a} {traduzido} {b})", "escalar" if escalares else "incerto")


def separar_comentario(linha):
    em_texto = False
    i = 0
    while i < len(linha):
        c = linha[i]
        if c == "'":
            if em_texto and linha[i + 1:i + 2] == "'":
                i += 2
                continue
            if em_texto:
                em_texto = False
            elif i == 0 or not (linha[i - 1].isalnum() or linha[i - 1] in "_])'."):
                em_texto = True
        if c == "%" and not em_texto:
            return linha[:i], linha[i + 1:]
        i += 1
    return linha, ""


def partes_de_linha(linha):
    """Separa comandos MATLAB por vírgula ou ponto e vírgula fora dos delimitadores."""
    em_texto, pilha, inicio = False, [], 0
    i = 0
    while i < len(linha):
        c = linha[i]
        if c == "'":
            if em_texto and linha[i + 1:i + 2] == "'":
                i += 2
                continue
            if em_texto:
                em_texto = False
            elif i == 0 or not (linha[i - 1].isalnum() or linha[i - 1] in "_])'."):
                em_texto = True
        elif not em_texto:
            if c in "[({":
                pilha.append(c)
            if c in "])}" and pilha:
                pilha.pop()
            if not pilha and c in ";,":
                yield linha[inicio:i].strip()
                inicio = i + 1
        i += 1
    yield linha[inicio:].strip()


def instrucoes(texto):
    """Agrupa matrizes multilinha e mantém o número de origem e os comentários."""
    partes = []
    comentarios = []
    colchetes = 0
    bloco_comentario = None
    inicio = 1
    for numero, linha in enumerate(texto.splitlines(), 1):
        if linha.strip() == "%{" and bloco_comentario is None:
            bloco_comentario = numero
            continue
        if bloco_comentario is not None:
            if linha.strip() == "%}":
                bloco_comentario = None
            continue
        codigo, comentario = separar_comentario(linha)
        if not partes:
            inicio = numero
        codigo = codigo.strip()
        continuacao = codigo.endswith("...")
        partes.append(codigo[:-3].rstrip() + " " if continuacao else codigo + "\n")
        if comentario.strip():
            comentarios.append(comentario.strip())
        colchetes += codigo.count("[") - codigo.count("]")
        if colchetes > 0 or continuacao:
            continue
        for i, trecho in enumerate(partes_de_linha("".join(partes).strip())):
            yield inicio, trecho, comentarios if i == 0 else []
        partes, comentarios, colchetes = [], [], 0
    if partes:
        yield inicio, "".join(partes).strip(), comentarios
    if bloco_comentario is not None:
        yield bloco_comentario, "Comentário de bloco MATLAB sem fechamento", []


def explicar_instrucao(trecho):
    primeiro = trecho.split(maxsplit=1)[0]
    if primeiro in {"if", "elseif", "else", "for", "while", "switch", "end", "return"}:
        return f"O fluxo de controle com {primeiro!r} exige tradução de blocos."
    if primeiro == "classdef":
        return "Classes MATLAB requerem mapeamento de propriedades, métodos e herança."
    if primeiro in {"load", "save"}:
        return "A entrada ou saída de dados ainda precisa de um mapeamento explícito de arquivos e variáveis."
    if primeiro in {"syms", "assume"}:
        return "O ambiente simbólico MATLAB exige mapeamento para SymPy."
    if primeiro == "function":
        return "A declaração deve ser a função principal do arquivo, com argumentos explícitos e saídas nomeadas."
    if re.match(r"\[[^\]]*\]\s*=", trecho):
        return "A chamada retorna várias saídas. O formato de retorno precisa de mapeamento próprio."
    if re.match(r"(?:plot|figure|subplot|hold|xlabel|ylabel|legend|step)\b", trecho):
        return "Comando de gráfico ou resposta dinâmica ainda fora da conversão automática."
    return "Instrução fora da cobertura de atribuições e funções numéricas simples."


def traduzir(texto, auxiliares=None, externas=None):
    """Retorna código, diagnósticos e nomes de funções do projeto referenciadas.

    externas: nomes que chegam prontos ao workspace (por exemplo, blocos To Workspace
    de um diagrama Simulink simulado antes do script).
    """
    if len(texto) > 1024 * 1024:
        limite = Pendencia(0, "", "Código-fonte acima do limite de conversão de 1 MiB.")
        return None, [asdict(limite)], set()
    auxiliares = auxiliares or {}
    funcao = assinatura(texto)
    linhas = []
    pendencias = []
    dependencias = set()
    externas = set(externas or ())
    variaveis = dict.fromkeys(externas, "incerto")
    blocos = []
    largura = ""
    terminou = False
    tem_graficos = False

    def expressao_python(expressao, saidas=1):
        if len(expressao) > 8192:
            raise ValueError("Expressão acima do limite de conversão de 8192 caracteres.")
        if saidas > 1 and not re.match(fr"^{IDENTIFICADOR}\s*\(", expressao):
            raise ValueError("As múltiplas saídas precisam vir de uma única chamada suportada.")
        leitor = LeitorExpressao(expressao, variaveis, auxiliares, saidas)
        valor = leitor.ler()
        if leitor.perto:
            raise ValueError(f"Trecho sem tradução após a expressão: {leitor.perto!r}.")
        arvore = ast.parse(valor.codigo, mode="eval")
        raiz = arvore.body
        if saidas > 1 and (not isinstance(raiz, ast.Call) or
                           not any(kw.arg in {"saidas", "_saidas"} for kw in raiz.keywords)):
            raise ValueError("As múltiplas saídas precisam vir de uma única chamada suportada.")
        python = ast.unparse(arvore)
        dependencias.update(leitor.dependencias)
        return python, valor.tipo

    def identificacao_unica(passos):
        """B3: a cadeia iddata → idproc → pem → idsim vira uma chamada a _ident.identificar."""
        por_funcao = {}
        for passo in passos:
            por_funcao.setdefault(passo[2], []).append(passo)
        estrutura, pem = por_funcao["idproc"][0], por_funcao["pem"][0]
        simulacao = por_funcao.get("idsim", [None])[0]

        def codigo(argumento):
            return expressao_python(argumento)[0]

        def tupla(passo):
            return "(" + ", ".join(codigo(a) for a in passo[3]) + ")"

        estimacao = next(p for p in por_funcao["iddata"] if p[1] == pem[3][0])
        validacao = next((p for p in por_funcao["iddata"] if p is not estimacao), None)
        argumentos = [f"estimacao={tupla(estimacao)}", f"estrutura={codigo(estrutura[3][0])}"]
        if validacao:
            argumentos.append(f"validacao={tupla(validacao)}")
        if simulacao:
            argumentos.append(f"entrada_simulacao={codigo(simulacao[3][0])}")
        primeira, ultima = passos[0][0], passos[-1][0]
        saida = [f"# Identificação numa chamada só (iddata, idproc, pem"
                 f"{', idsim' if simulacao else ''}): linhas {primeira} a {ultima} do MATLAB",
                 "_identificacao = _ident.identificar(" + ", ".join(argumentos) + ")"]
        atributos = [(estimacao[1], "estimacao"), (estrutura[1], "estrutura"), (pem[1], "modelo")]
        if validacao:
            atributos.append((validacao[1], "validacao"))
        if simulacao:
            atributos.append((simulacao[1], "simulacao"))
        for destino, atributo in atributos:
            saida.append(f"{nome_python(destino)} = _identificacao.{atributo}")
            variaveis[destino] = "incerto"
        saida.append("print(_identificacao)")
        return saida

    def alterar_tipos_apos_bloco():
        for nome in variaveis:
            if nome != "_simbolos":
                variaveis[nome] = "incerto"

    def retorno_funcao():
        saidas = funcao[2]
        nomes = tuple(nome_python(nome) for nome in saidas)
        if len(nomes) == 1:
            return nomes[0]
        return f"_matlab.retorno({nomes!r}, locals(), _saidas)"

    lista = list(instrucoes(texto))
    posicao = 0
    while posicao < len(lista):
        numero, trecho, comentarios = lista[posicao]
        posicao += 1
        linhas.extend(largura + "# " + comentario for comentario in comentarios)
        if not trecho:
            continue
        try:
            cadeia = None if blocos or terminou else cadeia_identificacao(lista, posicao - 1, auxiliares)
            if cadeia:
                fim, passos = cadeia
                for _, _, comentarios_extra in lista[posicao:fim]:
                    linhas.extend(largura + "# " + comentario for comentario in comentarios_extra)
                posicao = fim
                linhas.extend(largura + linha for linha in identificacao_unica(passos))
                continue
            if terminou:
                raise ValueError("Há código após o término da função principal.")
            if trecho.startswith("function ") and funcao and not largura:
                nome, argumentos, saidas = funcao
                for identificador in (nome, *saidas, *argumentos):
                    nome_python(identificador)
                if (len(set(argumentos)) != len(argumentos) or nome in argumentos
                        or nome in saidas or nome in auxiliares and nome in FUNCOES):
                    raise ValueError("A assinatura tem nomes repetidos ou conflitantes.")
                variaveis.update((arg, "incerto") for arg in argumentos)
                params = [nome_python(arg) for arg in argumentos]
                if len(saidas) > 1:
                    params += ["*", "_saidas=1"]
                parametros = ", ".join(params)
                linhas.append(f"def {nome_python(nome)}({parametros}):")
                largura = "    "
                continue
            if trecho == "end":
                if blocos:
                    blocos.pop()
                    largura = largura[:-4]
                    alterar_tipos_apos_bloco()
                elif funcao and largura:
                    terminou = True
                else:
                    raise ValueError("Fechamento end sem bloco aberto.")
                continue
            if trecho in {"clear all", "clear", "clc", "close all", "hold on", "hold off"}:
                if trecho.startswith("clear") and set(variaveis) - externas:
                    raise ValueError("Comando de limpeza após atribuições.")
                if trecho == "hold off":
                    raise ValueError("hold off exige regras de substituição de eixos ainda não implementadas.")
                continue
            controle = re.fullmatch(r"(if|elseif|while)\s+(.+)", trecho, flags=re.S)
            if controle or trecho == "else":
                modo, condicao = controle.groups() if controle else ("else", "")
                externo = modo in {"else", "elseif"}
                if externo:
                    if not blocos or blocos[-1] != "if":
                        raise ValueError(f"{modo} sem if aberto.")
                    largura = largura[:-4]
                    alterar_tipos_apos_bloco()
                    if modo == "else":
                        blocos[-1] = "else"
                else:
                    blocos.append(modo)
                modo_py = "elif" if modo == "elseif" else modo
                teste = f" _matlab.logico({expressao_python(condicao)[0]})" if condicao else ""
                linhas.append(f"{largura}{modo_py}{teste}:")
                largura += "    "
                linhas.append(f"{largura}pass")
                continue
            para = re.fullmatch(fr"for\s+({IDENTIFICADOR})\s*=\s*(.+)", trecho, flags=re.S)
            if para:
                nome, expressao = para.groups()
                valores, _ = expressao_python(expressao)
                linhas.append(f"{largura}for {nome_python(nome)} in _matlab.colunas({valores}):")
                variaveis[nome] = "incerto"
                largura += "    "
                linhas.append(f"{largura}pass")
                blocos.append("for")
                continue
            if trecho in {"break", "continue"}:
                if not any(bloco in {"while", "for"} for bloco in blocos):
                    raise ValueError(f"{trecho} sem laço aberto.")
                linhas.append(f"{largura}{trecho}")
                continue
            if trecho == "return" and funcao and largura:
                linhas.append(f"{largura}return {retorno_funcao()}")
                continue
            simbolico = re.fullmatch(fr"syms\s+({IDENTIFICADOR}(?:\s+{IDENTIFICADOR})*)", trecho)
            if simbolico:
                if blocos or "_simbolos" in variaveis:
                    raise ValueError("Use uma declaração syms única fora de laços e condicionais.")
                simbolos = simbolico.group(1).split()
                nomes = ", ".join(nome_python(nome) for nome in simbolos)
                if len(simbolos) == 1:
                    nomes += ","
                linhas.append(f"{largura}_simbolos = _matlab.simbolos({simbolos!r})")
                linhas.append(f"{largura}{nomes} = _simbolos.values()")
                variaveis.update(dict.fromkeys(simbolos, "incerto"))
                variaveis["_simbolos"] = "incerto"
                continue
            atribuicao = re.fullmatch(
                fr"({IDENTIFICADOR}|\[[^\[\]]+\])(?:\((.*?)\))?\s*=(?!=)\s*(.+)",
                trecho, flags=re.S)
            if atribuicao:
                alvo, indices, expressao = atribuicao.groups()
                destinos = re.split(r"[,\s]+", alvo[1:-1].strip()) if alvo.startswith("[") else [alvo]
                if any(nome in auxiliares for nome in destinos):
                    raise ValueError("O destino também identifica uma função do projeto.")
                if destinos == ["~"]:
                    raise ValueError("O destino ~ só vale entre várias saídas.")
                python, tipo = expressao_python(expressao, len(destinos))
                destino = ", ".join("_" if nome == "~" else nome_python(nome) for nome in destinos)
                if indices is not None:
                    if len(destinos) != 1 or re.search(r"\bend\b", indices):
                        raise ValueError("Escrita com índice end ou múltiplos destinos ainda fora da cobertura.")
                    leitura = LeitorExpressao(f"({indices})", variaveis, auxiliares)
                    dimensoes = leitura.argumentos(indexar=True)
                    if not 1 <= len(dimensoes) <= 2:
                        raise ValueError("Escrita indexada cobre um ou dois índices.")
                    argumentos = ", ".join(arg.codigo for arg in dimensoes)
                    dependencias.update(leitura.dependencias)
                    python = f"_matlab.escrever(locals().get({destino!r}), {python}, {argumentos})"
                    tipo = "matriz"
                for nome in destinos:
                    if nome != "~":
                        variaveis[nome] = tipo if len(destinos) == 1 else "incerto"
                linhas.append(f"{largura}{destino} = {python}")
                continue
            comando = re.match(fr"^({IDENTIFICADOR})\s*\(", trecho)
            if comando and (comando[1] in GRAFICOS or comando[1] in {"disp", "step", "compare"}):
                nome = comando[1]
                leitor = LeitorExpressao(trecho[comando.end() - 1:], variaveis, auxiliares)
                argumentos = leitor.argumentos()
                if leitor.perto:
                    raise ValueError("Texto adicional após o comando.")
                valores = ", ".join(arg.codigo for arg in argumentos)
                if nome == "disp":
                    linhas.append(f"{largura}print({valores})")
                elif nome == "compare":
                    if len(argumentos) < 2:
                        raise ValueError("compare precisa dos dados e de pelo menos um modelo.")
                    nomes = [a.codigo for a in argumentos[1:] if re.fullmatch(IDENTIFICADOR, a.codigo)]
                    extra = f", nomes={nomes!r}" if len(nomes) == len(argumentos) - 1 else ""
                    linhas.append(f"{largura}_ident.compare({valores}{extra})")
                    tem_graficos = True
                elif nome == "legend":
                    linhas.append(f"{largura}_matlab.legenda({valores})")
                    tem_graficos = True
                else:
                    metodo = {"plot": "plot", "subplot": "subplot", "step": "plot_step"}.get(nome)
                    funcao_grafico = f"_matlab.{metodo}" if metodo else f"plt.{nome}"
                    linhas.append(f"{largura}{funcao_grafico}({valores})")
                    tem_graficos = True
                dependencias.update(leitor.dependencias)
                continue
            if re.match(fr"^{IDENTIFICADOR}\.[A-Za-z_0-9.]+\s*=", trecho):
                raise ValueError("Atribuição a propriedade MATLAB não tem mapeamento automático de metadados.")
            raise ValueError(explicar_instrucao(trecho))
        except (ValueError, SyntaxError, RecursionError) as erro:
            pendencias.append(Pendencia(numero, trecho, str(erro)))

    if blocos:
        pendencias.append(Pendencia(0, "", "Controle de fluxo com blocos sem fechamento."))
    if funcao and largura:
        if funcao[2][0] in variaveis:
            linhas.append(f"    return {retorno_funcao()}")
        else:
            pendencias.append(Pendencia(0, funcao[2][0], "Primeira saída sem atribuição suportada."))
    if pendencias:
        return None, [asdict(item) for item in pendencias], dependencias

    if tem_graficos and not funcao:
        linhas.extend(["", "if __name__ == '__main__' and plt.get_backend().lower() != 'agg':", "    plt.show()"])
    corpo = "\n".join(linhas)
    try:
        arvore = ast.parse(corpo)
        compile(arvore, "<conversão MATLAB>", "exec")
    except (SyntaxError, RecursionError) as erro:
        return None, [asdict(Pendencia(0, "", f"Python gerado não passou na validação sintática: {erro}"))], dependencias
    modulos = {item.id for item in ast.walk(arvore) if isinstance(item, ast.Name)}
    imports = [linha for nome, linha in (
        ("np", "import numpy as np"), ("_matlab", "import _operacoes_matlab as _matlab"),
        ("_ident", "import _identificacao as _ident"),
        ("scipy", "import scipy.linalg"), ("control", "import control"),
        ("plt", "import matplotlib.pyplot as plt"),
    ) if nome in modulos]
    return "\n".join(["# Conversão automática. Confira os resultados com a referência MATLAB.",
                       *imports, "", corpo, ""]), [], dependencias


def converter_inicializacao(texto):
    codigo, pendencias, _ = traduzir(texto)
    return codigo, pendencias

