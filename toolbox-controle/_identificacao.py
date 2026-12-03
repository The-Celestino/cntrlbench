"""Identificação de sistemas com modelos de processo, no estilo da System Identification Toolbox.

Equivalentes cobertos:
    iddata(y, u, Ts)          -> iddata(y, u, Ts)           dados de entrada e saída
    idproc('P1D')             -> idproc('P1D')              estrutura do modelo de processo
    pem(dados, estrutura)     -> pem(dados, estrutura)      estimação por erro de predição
    idsim(u, modelo)          -> idsim(u, modelo)           simulação livre (infinitos passos)
    compare(dados, modelo)    -> compare(dados, modelo)     gráfico e ajuste (fit) em %

Função única:
    identificar(estimacao, estrutura="P1", validacao=None, ...)
    faz tudo de uma vez: monta os dados, estima, simula e calcula o ajuste.
    Aceita também uma lista de estruturas e devolve a de melhor ajuste.

Modelo de processo (contínuo), com entrada segurada entre amostras (ZOH):

            Kp (1 + Tz s)
    G(s) = ------------------------------------  e^(-Td s)
            s^I (1 + Tp1 s)(1 + Tp2 s)(1 + Tp3 s)

Com 'U', os dois primeiros polos viram o par 1 + 2 Zeta Tw s + (Tw s)^2.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import itertools
import re

import numpy as np
from scipy import linalg, optimize, signal

__all__ = ["DadosIdent", "ModeloProcesso", "ResultadoIdentificacao", "iddata", "idproc", "pem",
           "idsim", "compare", "getpvec", "ajuste", "identificar"]

_ESTRUTURA = re.compile(r"P([0-3])([DIZU]*)", re.IGNORECASE)
_ORDEM_PARAMETROS = ("Kp", "Tp1", "Tp2", "Tp3", "Tw", "Zeta", "Td", "Tz")


# --------------------------------------------------------------------------- dados
def _coluna(valor, nome):
    array = np.asarray(valor, dtype=float)
    if array.ndim > 2 or (array.ndim == 2 and 1 not in array.shape):
        raise ValueError(f"{nome} deve ser um vetor (um único canal).")
    array = array.reshape(-1)
    if array.size < 4:
        raise ValueError(f"{nome} precisa de pelo menos 4 amostras.")
    if not np.all(np.isfinite(array)):
        raise ValueError(f"{nome} contém NaN ou infinito.")
    return array


class DadosIdent:
    """Equivalente ao objeto iddata: saída y, entrada u e intervalo de amostragem Ts."""

    def __init__(self, y, u, Ts):
        self.y = _coluna(y, "A saída")
        self.u = _coluna(u, "A entrada")
        if self.y.size != self.u.size:
            raise ValueError(f"Saída ({self.y.size}) e entrada ({self.u.size}) têm tamanhos diferentes.")
        Ts = float(np.asarray(Ts).reshape(-1)[0])
        if not np.isfinite(Ts) or Ts <= 0:
            raise ValueError("O intervalo de amostragem Ts deve ser positivo.")
        self.Ts = Ts

    # Nomes usados pelo MATLAB
    @property
    def OutputData(self):
        return self.y.reshape(-1, 1)

    @property
    def InputData(self):
        return self.u.reshape(-1, 1)

    @property
    def SamplingInstants(self):
        return self.tempo.reshape(-1, 1)

    @property
    def N(self):
        return self.y.size

    @property
    def tempo(self):
        return np.arange(self.N) * self.Ts

    def __len__(self):
        return self.N

    def __repr__(self):
        return f"Dados de identificação: {self.N} amostras, Ts = {self.Ts:g}, 1 saída e 1 entrada"


def iddata(y, u, Ts):
    """Cria os dados de identificação (equivalente ao iddata do MATLAB)."""
    return DadosIdent(y, u, Ts)


def _como_dados(valor, nome="dados"):
    if isinstance(valor, DadosIdent):
        return valor
    if isinstance(valor, (tuple, list)) and len(valor) == 3:
        return DadosIdent(*valor)
    raise TypeError(f"{nome} deve ser um iddata ou uma tupla (y, u, Ts).")


# ------------------------------------------------------------------------ estrutura
class ModeloProcesso:
    """Equivalente ao idproc: estrutura e, depois da estimação, parâmetros do modelo."""

    def __init__(self, tipo="P1", **valores):
        achado = _ESTRUTURA.fullmatch(str(tipo).strip())
        if not achado:
            raise ValueError(f"Estrutura {tipo!r} inválida. Use P0 a P3 seguido de D, I, Z e U, como 'P1D'.")
        letras = achado.group(2).upper()
        if len(set(letras)) != len(letras):
            raise ValueError(f"Estrutura {tipo!r} repete uma letra.")
        self.polos = int(achado.group(1))
        self.atraso = "D" in letras
        self.integrador = "I" in letras
        self.zero = "Z" in letras
        self.subamortecido = "U" in letras
        if self.subamortecido and self.polos < 2:
            raise ValueError("A letra U (polos complexos) exige P2 ou P3.")
        if self.zero and self.polos == 0 and not self.integrador:
            raise ValueError("Um zero (Z) exige pelo menos um polo ou um integrador.")
        self.tipo = f"P{self.polos}" + "".join(l for l in "DIZU" if l in letras)
        self.parametros = {nome: np.nan for nome in self.nomes_parametros}
        for nome, valor in valores.items():
            if nome not in self.parametros:
                raise ValueError(f"{self.tipo} não tem o parâmetro {nome}.")
            self.parametros[nome] = float(valor)
        self.Ts = None
        self.estimado = False
        self.ajuste_estimacao = None
        self.custo = None
        self.amostras = None

    @property
    def nomes_parametros(self):
        nomes = ["Kp"]
        if self.subamortecido:
            nomes += ["Tw", "Zeta"]
            if self.polos == 3:
                nomes.append("Tp3")
        else:
            nomes += [f"Tp{i}" for i in range(1, self.polos + 1)]
        if self.atraso:
            nomes.append("Td")
        if self.zero:
            nomes.append("Tz")
        return nomes

    def __getattr__(self, nome):
        parametros = self.__dict__.get("parametros", {})
        if nome in parametros:
            return parametros[nome]
        raise AttributeError(nome)

    def copia(self):
        novo = ModeloProcesso(self.tipo)
        novo.parametros = dict(self.parametros)
        novo.Ts, novo.estimado = self.Ts, self.estimado
        novo.ajuste_estimacao, novo.custo, novo.amostras = self.ajuste_estimacao, self.custo, self.amostras
        return novo

    def getpvec(self):
        return np.array([self.parametros[n] for n in self.nomes_parametros]).reshape(-1, 1)

    # --- polinômios contínuos, sem o atraso
    def polinomios(self, parametros=None):
        p = self.parametros if parametros is None else parametros
        numerador = np.array([p["Kp"]])
        if self.zero:
            numerador = np.polymul(numerador, [p["Tz"], 1.0])
        denominador = np.array([1.0])
        if self.subamortecido:
            denominador = np.polymul(denominador, [p["Tw"] ** 2, 2 * p["Zeta"] * p["Tw"], 1.0])
            if self.polos == 3:
                denominador = np.polymul(denominador, [p["Tp3"], 1.0])
        else:
            for i in range(1, self.polos + 1):
                denominador = np.polymul(denominador, [p[f"Tp{i}"], 1.0])
        if self.integrador:
            denominador = np.polymul(denominador, [1.0, 0.0])
        return numerador, denominador

    def funcao_transferencia(self):
        """Função de transferência do python-control (sem o atraso) e o atraso Td."""
        import control

        numerador, denominador = self.polinomios()
        return control.tf(numerador, denominador), float(self.parametros.get("Td", 0.0) or 0.0)

    def texto_formula(self):
        numerador = "Kp*(1 + Tz*s)" if self.zero else "Kp"
        fatores = []
        if self.integrador:
            fatores.append("s")
        if self.subamortecido:
            fatores.append("(1 + 2*Zeta*Tw*s + (Tw*s)^2)")
            if self.polos == 3:
                fatores.append("(1 + Tp3*s)")
        else:
            fatores += [f"(1 + Tp{i}*s)" for i in range(1, self.polos + 1)]
        denominador = "*".join(fatores) if fatores else "1"
        atraso = " * exp(-Td*s)" if self.atraso else ""
        largura = max(len(numerador), len(denominador)) + 2
        if denominador == "1":
            return f"G(s) = {numerador}{atraso}"
        return (f"       {numerador.center(largura).rstrip()}\n"
                f"G(s) = {'-' * largura}{atraso}\n"
                f"       {denominador.center(largura).rstrip()}")

    def __repr__(self):
        cabecalho = f"Modelo de processo {self.tipo}" + (" estimado por pem" if self.estimado else " (estrutura)")
        linhas = [cabecalho, "", *("  " + l for l in self.texto_formula().splitlines()), ""]
        for nome in self.nomes_parametros:
            valor = self.parametros[nome]
            linhas.append(f"  {nome:>4} = {'(a estimar)' if np.isnan(valor) else f'{valor:.6g}'}")
        if self.Ts:
            linhas.append(f"\n  Ts dos dados = {self.Ts:g}")
        if self.ajuste_estimacao is not None:
            linhas.append(f"  Ajuste aos dados de estimação: {self.ajuste_estimacao:.2f} %")
        return "\n".join(linhas)


def idproc(tipo="P1", **valores):
    """Cria a estrutura do modelo de processo (equivalente ao idproc do MATLAB)."""
    return ModeloProcesso(tipo, **valores)


# ----------------------------------------------------------------------- simulação
@dataclass
class _Discreto:
    """Modelo discreto exato (ZOH) com atraso fracionário, pronto para lfilter."""
    numerador: np.ndarray
    denominador: np.ndarray
    numerador_livre: list = field(default_factory=list)  # resposta ao estado inicial, por estado
    atraso_inteiro: int = 0


def _integral_zoh(A, B, duracao):
    n = A.shape[0]
    bloco = np.zeros((n + 1, n + 1))
    bloco[:n, :n] = A
    bloco[:n, n:] = B
    exponencial = linalg.expm(bloco * duracao)
    return exponencial[:n, :n], exponencial[:n, n:]


def _discretizar(numerador, denominador, Ts, Td):
    """Discretiza G(s) e^(-Td s) com segurador de ordem zero, de forma exata.

    O atraso Td = (d + f) Ts vira d amostras inteiras mais uma fração f tratada
    pela integral exata entre as amostras (equivalente ao c2d com atraso fracionário).
    """
    Td = max(float(Td), 0.0)
    d = int(np.floor(Td / Ts + 1e-9))
    f = Td / Ts - d
    if f < 1e-9:
        f = 0.0
    denominador = np.trim_zeros(np.asarray(denominador, float), "f")
    numerador = np.asarray(numerador, float)
    if len(denominador) == 1:  # ganho puro
        ganho = numerador[-1] / denominador[0]
        num = np.array([0.0, ganho]) if f > 0 else np.array([ganho])
        return _Discreto(num, np.array([1.0]), [], d)

    A, B, C, D = signal.tf2ss(numerador, denominador)
    n = A.shape[0]
    tau = f * Ts
    Phi = linalg.expm(A * Ts)
    Phi_b, Gb = _integral_zoh(A, B, Ts - tau)
    if tau > 0:
        _, Ga0 = _integral_zoh(A, B, tau)
        Ga = Phi_b @ Ga0
    else:
        Ga = np.zeros((n, 1))
    # Estado aumentado X = [x; z], z[k] = v[k-1], onde v[k] = u[k-d].
    Aa = np.zeros((n + 1, n + 1))
    Aa[:n, :n], Aa[:n, n:] = Phi, Ga
    Ba = np.vstack([Gb, [[1.0]]])
    if f > 0:
        Ca = np.hstack([C, D])
        Da = np.zeros((1, 1))
    else:
        Ca = np.hstack([C, np.zeros((1, 1))])
        Da = D.reshape(1, 1)
    num, den = signal.ss2tf(Aa, Ba, Ca, Da)
    livres = []
    for i in range(n):  # resposta livre a cada estado inicial: y[k] = Ca Aa^k e_i
        e = np.zeros((n + 1, 1))
        e[i] = 1.0
        num_i, _ = signal.ss2tf(Aa, Aa @ e, Ca, Ca @ e)
        livres.append(num_i[0])
    return _Discreto(num[0], den, livres, d)


def _deslocar(u, d):
    if d <= 0:
        return u
    return np.concatenate([np.zeros(min(d, u.size)), u[:max(u.size - d, 0)]])


def _resposta_forcada(discreto, u):
    return signal.lfilter(discreto.numerador, discreto.denominador, _deslocar(u, discreto.atraso_inteiro))


def _respostas_livres(discreto, n):
    impulso = np.zeros(n)
    impulso[0] = 1.0
    return [signal.lfilter(num, discreto.denominador, impulso) for num in discreto.numerador_livre]


# ------------------------------------------------------------------- estimação
def ajuste(y, y_modelo):
    """Ajuste NRMSE em %, como o compare do MATLAB: 100 (1 - |y - ŷ| / |y - média(y)|)."""
    y = np.asarray(y, float).reshape(-1)
    y_modelo = np.asarray(y_modelo, float).reshape(-1)
    referencia = np.linalg.norm(y - y.mean())
    if referencia == 0:
        return float("nan")
    return float(100.0 * (1.0 - np.linalg.norm(y - y_modelo) / referencia))


def _regressores(estrutura, nao_lineares, dados, estimar_x0):
    """Monta as colunas lineares em Kp, Kp*Tz e no estado inicial para um vetor não linear."""
    p = dict(nao_lineares)
    p["Kp"] = 1.0
    if estrutura.zero:
        p["Tz"] = 0.0
    numerador, denominador = estrutura.polinomios(p)
    discreto = _discretizar(numerador, denominador, dados.Ts, p.get("Td", 0.0))
    colunas = [_resposta_forcada(discreto, dados.u)]
    if estrutura.zero:  # parte proporcional a Kp*Tz: numerador s
        derivada = _discretizar([1.0, 0.0], denominador, dados.Ts, p.get("Td", 0.0))
        colunas.append(_resposta_forcada(derivada, dados.u))
    if estimar_x0:
        colunas += _respostas_livres(discreto, dados.N)
    return np.column_stack(colunas)


def _resolver_lineares(matriz, y):
    coeficientes, *_ = np.linalg.lstsq(matriz, y, rcond=None)
    return coeficientes, y - matriz @ coeficientes


class _Parametrizacao:
    """Converte os parâmetros não lineares para um espaço sem limites ruins (log de tempos)."""

    def __init__(self, estrutura, dados):
        self.estrutura = estrutura
        self.nomes = [n for n in estrutura.nomes_parametros if n not in {"Kp", "Tz"}]
        duracao = dados.N * dados.Ts
        self.tempo_min = dados.Ts * 1e-3
        self.tempo_max = duracao * 50
        self.atraso_max = duracao / 2

    def limites(self):
        inferior, superior = [], []
        for nome in self.nomes:
            if nome == "Td":
                inferior.append(0.0)
                superior.append(self.atraso_max)
            elif nome == "Zeta":
                inferior.append(0.0)
                superior.append(10.0)
            else:
                inferior.append(np.log(self.tempo_min))
                superior.append(np.log(self.tempo_max))
        return np.array(inferior), np.array(superior)

    def para_vetor(self, valores):
        return np.array([valores[n] if n in {"Td", "Zeta"} else np.log(valores[n]) for n in self.nomes])

    def de_vetor(self, vetor):
        return {n: (float(v) if n in {"Td", "Zeta"} else float(np.exp(v))) for n, v in zip(self.nomes, vetor)}


def _candidatos_iniciais(estrutura, dados, parametrizacao):
    Ts, duracao = dados.Ts, dados.N * dados.Ts
    tempos = [t for t in Ts * np.array([0.3, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512])
              if t <= duracao / 2] or [Ts]
    if estrutura.polos == 3:
        tempos = tempos[::2]
    atrasos = [0.0]
    if estrutura.atraso:
        atrasos += [a for a in Ts * np.array([0.5, 1, 2, 4, 8, 16, 32, 64]) if a <= duracao / 4]
    zetas = [0.2, 0.5, 0.8] if estrutura.subamortecido else [None]
    n_tempos = (1 if estrutura.subamortecido else 0) + (
        estrutura.polos - (2 if estrutura.subamortecido else 0))
    for combinacao in itertools.combinations_with_replacement(sorted(tempos, reverse=True), n_tempos):
        for atraso in atrasos:
            for zeta in zetas:
                valores, fila = {}, list(combinacao)
                for nome in parametrizacao.nomes:
                    if nome == "Td":
                        valores[nome] = atraso
                    elif nome == "Zeta":
                        valores[nome] = zeta
                    else:
                        valores[nome] = fila.pop(0)
                yield valores


def pem(dados, estrutura, condicao_inicial="estimar"):
    """Estima os parâmetros do modelo de processo (equivalente ao pem/procest do MATLAB).

    Critério: erro de simulação (sem modelo de ruído), o mesmo que o pem usa para
    modelos de processo. Kp, Tz e o estado inicial entram por mínimos quadrados;
    tempos e atraso, por otimização não linear partindo de uma busca em grade.
    """
    dados = _como_dados(dados)
    if isinstance(estrutura, str):
        estrutura = idproc(estrutura)
    if not isinstance(estrutura, ModeloProcesso):
        raise TypeError("A estrutura deve vir do idproc, como idproc('P1').")
    if condicao_inicial not in {"estimar", "zero"}:
        raise ValueError("condicao_inicial deve ser 'estimar' ou 'zero'.")
    estimar_x0 = condicao_inicial == "estimar"
    y = dados.y
    param = _Parametrizacao(estrutura, dados)

    def residuo(vetor):
        try:
            matriz = _regressores(estrutura, param.de_vetor(vetor), dados, estimar_x0)
            return _resolver_lineares(matriz, y)[1]
        except (np.linalg.LinAlgError, ValueError, linalg.LinAlgError):
            return np.full_like(y, 1e6)

    if param.nomes:
        inferior, superior = param.limites()
        resultados = []
        for valores in _candidatos_iniciais(estrutura, dados, param):
            vetor = np.clip(param.para_vetor(valores), inferior, superior)
            resultados.append((float(np.sum(residuo(vetor) ** 2)), tuple(vetor)))
        resultados.sort(key=lambda item: item[0])
        melhor = None
        vistos = set()
        for _, inicio in resultados:
            chave = tuple(np.round(inicio, 3))
            if chave in vistos:
                continue
            vistos.add(chave)
            solucao = optimize.least_squares(residuo, np.array(inicio), bounds=(inferior, superior),
                                             x_scale="jac", xtol=1e-10, ftol=1e-12, gtol=1e-10,
                                             max_nfev=400)
            if melhor is None or solucao.cost < melhor.cost:
                melhor = solucao
            if len(vistos) >= 4:
                break
        nao_lineares = param.de_vetor(melhor.x)
    else:
        nao_lineares = {}

    # Polos reais são intercambiáveis: apresenta Tp1 >= Tp2 >= Tp3 (o modelo é o mesmo).
    reais = [n for n in ("Tp1", "Tp2", "Tp3") if n in nao_lineares and not estrutura.subamortecido]
    for nome, valor in zip(reais, sorted((nao_lineares[n] for n in reais), reverse=True)):
        nao_lineares[nome] = valor

    matriz = _regressores(estrutura, nao_lineares, dados, estimar_x0)
    coeficientes, resto = _resolver_lineares(matriz, y)
    modelo = estrutura.copia()
    modelo.parametros.update(nao_lineares)
    modelo.parametros["Kp"] = float(coeficientes[0])
    if estrutura.zero:
        modelo.parametros["Tz"] = float(coeficientes[1] / coeficientes[0]) if coeficientes[0] else np.nan
    modelo.Ts = dados.Ts
    modelo.estimado = True
    modelo.custo = float(np.sum(resto ** 2) / dados.N)
    modelo.ajuste_estimacao = ajuste(y, y - resto)
    modelo.amostras = dados.N
    return modelo


def _simular(modelo, u, Ts, x0_de=None):
    """Simula o modelo; com x0_de=y, estima o estado inicial como o compare do MATLAB."""
    if not modelo.estimado and any(np.isnan(v) for v in modelo.parametros.values()):
        raise ValueError("O modelo ainda não tem parâmetros. Estime com pem antes de simular.")
    numerador, denominador = modelo.polinomios()
    discreto = _discretizar(numerador, denominador, Ts, modelo.parametros.get("Td", 0.0))
    y = _resposta_forcada(discreto, u)
    if x0_de is not None and discreto.numerador_livre:
        livres = np.column_stack(_respostas_livres(discreto, u.size))
        coeficientes, *_ = np.linalg.lstsq(livres, x0_de - y, rcond=None)
        y = y + livres @ coeficientes
    return y


def idsim(entrada, modelo):
    """Simulação livre a partir do repouso (equivalente ao idsim do MATLAB). Devolve coluna."""
    if isinstance(entrada, ModeloProcesso) and not isinstance(modelo, ModeloProcesso):
        entrada, modelo = modelo, entrada
    if isinstance(entrada, DadosIdent):
        u, Ts = entrada.u, entrada.Ts
    else:
        u = _coluna(entrada, "A entrada")
        Ts = modelo.Ts
    if not Ts:
        raise ValueError("Informe Ts: estime o modelo com pem ou passe um iddata.")
    return _simular(modelo, u, Ts).reshape(-1, 1)


def compare(dados, *modelos, nomes=None, grafico=None, condicao_inicial="estimar", saidas=None):
    """Compara a saída medida com a simulação de cada modelo (equivalente ao compare).

    Como comando (sem saídas), desenha medida e simulação na figura atual.
    Com saídas, como [y, fit] = compare(...), só calcula: saidas=1 devolve y,
    saidas=2 devolve (y, ajuste em %). Sem informar saidas, devolve (y, ajuste).
    """
    if grafico is None:
        grafico = saidas is None
    if saidas is not None and int(saidas) not in {1, 2}:
        raise ValueError("compare cobre até duas saídas: [y, fit] = compare(...).")
    dados = _como_dados(dados)
    if not modelos:
        raise ValueError("Informe pelo menos um modelo para comparar.")
    nomes = list(nomes or [])
    resultados = []
    for i, modelo in enumerate(modelos):
        x0 = dados.y if condicao_inicial == "estimar" else None
        y_modelo = _simular(modelo, dados.u, dados.Ts, x0_de=x0)
        nome = nomes[i] if i < len(nomes) else f"{modelo.tipo}"
        resultados.append((nome, y_modelo, ajuste(dados.y, y_modelo)))
    if grafico:
        import matplotlib.pyplot as plt

        eixo = plt.gca()
        eixo.plot(dados.tempo, dados.y, color="0.55", linewidth=1.2, label="Dados medidos")
        for nome, y_modelo, valor in resultados:
            eixo.plot(dados.tempo, y_modelo, linewidth=1.4, label=f"{nome}: {valor:.2f} %")
        eixo.set_xlabel("Tempo")
        eixo.set_ylabel("Saída")
        eixo.set_title("Comparação da resposta simulada")
        eixo.legend(loc="best")
        eixo.grid(True, alpha=0.3)
    nome, y_modelo, valor = resultados[0]
    if saidas is not None and int(saidas) == 1:
        return y_modelo.reshape(-1, 1)
    return y_modelo.reshape(-1, 1), valor


def getpvec(modelo):
    """Vetor coluna com os parâmetros do modelo, na ordem de nomes_parametros."""
    return modelo.getpvec()


# ---------------------------------------------------------------- função única
@dataclass
class ResultadoIdentificacao:
    """Tudo o que a identificação produziu, com os nomes usados no script MATLAB."""
    estimacao: DadosIdent
    estrutura: ModeloProcesso
    modelo: ModeloProcesso
    validacao: DadosIdent | None = None
    simulacao: np.ndarray | None = None
    ajuste_estimacao: float | None = None
    ajuste_validacao: float | None = None
    ranking: list = field(default_factory=list)

    def compare(self, dados=None, nome="Modelo estimado"):
        alvo = dados if dados is not None else (self.validacao or self.estimacao)
        return compare(alvo, self.modelo, nomes=[nome])

    def __repr__(self):
        linhas = [repr(self.modelo)]
        if self.ajuste_validacao is not None:
            linhas.append(f"  Ajuste aos dados de validação: {self.ajuste_validacao:.2f} %")
        if len(self.ranking) > 1:
            linhas += ["", "  Estruturas testadas (ajuste de validação):"]
            linhas += [f"    {tipo:<5} {valor:7.2f} %" for tipo, valor in self.ranking]
        return "\n".join(linhas)


def identificar(estimacao, estrutura="P1", validacao=None, entrada_simulacao=None,
                condicao_inicial="estimar", grafico=False):
    """Identificação completa numa chamada: iddata → idproc → pem → idsim → compare.

    estimacao, validacao: iddata ou tupla (y, u, Ts).
    estrutura: texto do idproc ('P1', 'P1D', 'P2U'...), um idproc, ou uma lista deles;
        com lista, devolve a estrutura de melhor ajuste (na validação, se houver).
    entrada_simulacao: entrada para a simulação livre (idsim); padrão: a de estimação.
    """
    dados_est = _como_dados(estimacao, "estimacao")
    dados_val = _como_dados(validacao, "validacao") if validacao is not None else None
    estruturas = estrutura if isinstance(estrutura, (list, tuple)) else [estrutura]
    estruturas = [idproc(e) if isinstance(e, str) else e for e in estruturas]
    if not estruturas:
        raise ValueError("Informe pelo menos uma estrutura.")

    candidatos = []
    for atual in estruturas:
        modelo = pem(dados_est, atual, condicao_inicial)
        alvo = dados_val or dados_est
        _, valor = compare(alvo, modelo, grafico=False, condicao_inicial=condicao_inicial)
        candidatos.append((valor, atual, modelo))
    candidatos.sort(key=lambda item: -item[0] if np.isfinite(item[0]) else np.inf)
    valor, melhor_estrutura, modelo = candidatos[0]

    entrada = dados_est.u if entrada_simulacao is None else entrada_simulacao
    simulacao = idsim(entrada, modelo)
    resultado = ResultadoIdentificacao(
        estimacao=dados_est, estrutura=melhor_estrutura, modelo=modelo, validacao=dados_val,
        simulacao=simulacao, ajuste_estimacao=modelo.ajuste_estimacao,
        ajuste_validacao=valor if dados_val is not None else None,
        ranking=[(m.tipo, v) for v, _, m in candidatos],
    )
    if grafico:
        resultado.compare()
    return resultado
