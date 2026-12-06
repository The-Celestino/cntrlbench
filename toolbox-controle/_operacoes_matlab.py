"""Equivalências de forma e indexação usadas pelo conversor."""

import numpy as np


def inteiro(valor, minimo=0):
    if np.ndim(valor) or not np.isfinite(valor) or valor != int(valor) or valor < minimo:
        raise ValueError(f"Esperava inteiro maior ou igual a {minimo}, obtive {valor}.")
    return int(valor)


def zeros(n, m=None):
    n = inteiro(n)
    return np.zeros((n, n if m is None else inteiro(m)))


def ones(n, m=None):
    n = inteiro(n)
    return np.ones((n, n if m is None else inteiro(m)))


def eye(n, m=None):
    n = inteiro(n)
    return np.eye(n, n if m is None else inteiro(m))


def size(valor, eixo):
    forma = np.atleast_2d(valor).shape
    eixo = inteiro(eixo, 1)
    return forma[eixo - 1] if eixo <= len(forma) else 1


def length(valor):
    array = np.atleast_2d(valor)
    return max(array.shape) if array.size else 0


def diag(valor):
    array = np.atleast_2d(valor)
    if 1 in array.shape:
        return np.diag(array.ravel())
    return np.diag(array).reshape(-1, 1)


def transpor(valor, conjugar):
    array = np.atleast_2d(valor) if np.ndim(valor) else np.asarray(valor)
    return array.conj().T if conjugar else array.T


def multiplicar(a, b):
    # MATLAB usa produto escalar quando pelo menos um operando tem um elemento.
    if not (isinstance(a, (list, np.ndarray)) or np.isscalar(a)):
        return a * b
    if not (isinstance(b, (list, np.ndarray)) or np.isscalar(b)):
        return a * b
    a, b = np.asarray(a), np.asarray(b)
    if a.size == 1:
        return a.item() * b
    if b.size == 1:
        return a * b.item()
    return np.atleast_2d(a) @ np.atleast_2d(b)


def dividir_por_escalar(a, b):
    if np.size(b) == 1:
        return a / np.asarray(b).item()
    a, b = np.atleast_2d(a), np.atleast_2d(b)
    if a.shape[1] != b.shape[1] or b.shape[0] != b.shape[1]:
        raise ValueError("Divisão matricial à direita cobre divisores quadrados compatíveis.")
    return np.linalg.solve(b.T, a.T).T


def potencia(a, b):
    if np.size(a) == np.size(b) == 1:
        return np.asarray(a) ** np.asarray(b)
    if np.size(b) != 1 or not np.issubdtype(np.asarray(b).dtype, np.number):
        raise ValueError("Expoente matricial ainda não é suportado.")
    expoente = np.asarray(b).item()
    if not np.isfinite(expoente) or expoente != int(expoente):
        raise ValueError("Potência matricial requer expoente inteiro.")
    return np.linalg.matrix_power(a, int(expoente))


def ss(a, b, c, d, *periodo):
    import control

    d = 0 if np.size(d) == 0 else d
    return control.ss(a, b, c, d, *periodo)


def tf(numerador, denominador, *periodo):
    import control

    if isinstance(numerador, _CoeficientesTF) and isinstance(denominador, _CoeficientesTF):
        return control.tf(numerador.valores, denominador.valores, *periodo)
    coeficientes = [np.atleast_2d(valor) for valor in (numerador, denominador)]
    if any(vetor.ndim != 2 or 1 not in vetor.shape for vetor in coeficientes):
        raise ValueError("A conversão de tf cobre apenas função de transferência SISO.")
    return control.tf(*(vetor.ravel() for vetor in coeficientes), *periodo)


class UltimoIndice:
    def __init__(self, deslocamento=0):
        self.deslocamento = deslocamento

    def __add__(self, valor):
        return UltimoIndice(self.deslocamento + _escalar(valor))

    __radd__ = __add__

    def __sub__(self, valor):
        return self + -_escalar(valor)


FIM = UltimoIndice()
_INDEFINIDO = object()


def _escalar(valor):
    array = np.asarray(valor)
    if array.size != 1:
        raise ValueError("Esperava um escalar MATLAB.")
    return array.item()


def intervalo(inicio, passo, fim):
    inicio, passo, fim = map(_escalar, (inicio, passo, fim))
    if not all(np.isfinite(v) and np.isreal(v) for v in (inicio, passo, fim)) or passo == 0:
        raise ValueError("Intervalo requer extremos reais finitos e passo diferente de zero.")
    quociente = (fim - inicio) / passo
    if quociente < 0:
        return np.empty((1, 0))
    passos = int(np.floor(quociente + 2 * abs(np.spacing(quociente)))) + 1
    if passos > 1_000_000:
        raise ValueError("Intervalo acima de 1.000.000 elementos.")
    valores = inicio + passo * np.arange(passos)
    if np.isclose(valores[-1], fim, rtol=0, atol=2 * abs(np.spacing(float(fim)))):
        valores[-1] = fim
    return valores.reshape(1, -1)


def faixa(inicio, passo, fim):
    return (inicio, passo, fim)


def _resolver_indice(valor, tamanho):
    if isinstance(valor, UltimoIndice):
        return tamanho + valor.deslocamento
    return valor


def _indices(indice, tamanho):
    if indice is None:
        return np.arange(tamanho, dtype=int)
    if isinstance(indice, tuple):
        indice = intervalo(*(_resolver_indice(i, tamanho) for i in indice))
    if np.ndim(indice) == 0:
        return inteiro(_resolver_indice(indice, tamanho), 1) - 1
    itens = np.asarray(indice).ravel(order="F")
    if itens.dtype == bool:
        if itens.size > tamanho and np.any(itens[tamanho:]):
            raise IndexError("Índice lógico seleciona posição inexistente.")
        return np.flatnonzero(itens)
    return np.array([inteiro(i, 1) - 1 for i in itens], dtype=int)


def indice(valor, primeiro, segundo=_INDEFINIDO):
    if hasattr(valor, "ninputs") and hasattr(valor, "noutputs") and segundo is not _INDEFINIDO:
        return select_sistema(valor, primeiro, segundo)
    if isinstance(valor, str):
        array = np.asarray(list(valor)).reshape(1, -1)
    else:
        array = np.atleast_2d(valor)
    if segundo is _INDEFINIDO:
        i = _indices(primeiro, array.size)
        numeros = array.ravel(order="F")[i]
        if np.ndim(i) == 0:
            return numeros
        if isinstance(valor, str):
            return "".join(numeros)
        coluna = primeiro is None or array.shape[0] != 1 and array.shape[1] == 1
        return numeros.reshape((-1, 1) if coluna else (1, -1))
    i, j = _indices(primeiro, array.shape[0]), _indices(segundo, array.shape[1])
    if np.ndim(i) == np.ndim(j) == 0:
        return array[i, j]
    return array[np.ix_(np.atleast_1d(i), np.atleast_1d(j))]


def escrever(origem, valor, primeiro, segundo=_INDEFINIDO):
    valor = np.atleast_2d(valor)
    if valor.size == 0:
        raise ValueError("Remoção de elementos com atribuição vazia ainda não é coberta.")
    array = np.atleast_2d(origem) if origem is not None else np.zeros((0, 0), dtype=valor.dtype)
    if array.ndim != 2:
        raise ValueError("Escrita indexada cobre apenas matrizes bidimensionais.")
    if segundo is _INDEFINIDO:
        i = np.atleast_1d(_indices(primeiro, array.size))
        if i.size and i.max() >= array.size:
            if array.shape[0] == 1 or origem is None or array.size == 0:
                forma = (1, int(i.max()) + 1)
            elif array.shape[1] == 1:
                forma = (int(i.max()) + 1, 1)
            else:
                raise IndexError("Expansão linear de matriz não vetorial sem forma explícita.")
        else:
            forma = array.shape
        if forma[0] * forma[1] > 10_000_000:
            raise ValueError("Expansão indexada acima de 10.000.000 de elementos.")
        saida = np.zeros(forma, dtype=np.result_type(array.dtype, valor.dtype), order="F")
        saida.ravel(order="F")[:array.size] = array.ravel(order="F")
        saida.ravel(order="F")[i] = valor.ravel(order="F")
        return saida

    i = np.atleast_1d(_indices(primeiro, array.shape[0] or valor.shape[0]))
    j = np.atleast_1d(_indices(segundo, array.shape[1] or valor.shape[1]))
    forma = (max(array.shape[0], int(i.max(initial=-1)) + 1),
             max(array.shape[1], int(j.max(initial=-1)) + 1))
    if forma[0] * forma[1] > 10_000_000:
        raise ValueError("Expansão indexada acima de 10.000.000 de elementos.")
    saida = np.zeros(forma, dtype=np.result_type(array.dtype, valor.dtype))
    saida[:array.shape[0], :array.shape[1]] = array
    if valor.size != 1 and valor.shape != (i.size, j.size):
        raise ValueError("Forma da atribuição incompatível com a seleção MATLAB.")
    saida[np.ix_(i, j)] = valor
    return saida


def bloco(linhas):
    linhas = [[v for v in linha if np.size(v)] for linha in linhas]
    linhas = [linha for linha in linhas if linha]
    if not linhas:
        return np.empty((0, 0))
    if all(isinstance(v, str) for linha in linhas for v in linha):
        if len(linhas) != 1:
            raise ValueError("Matriz de caracteres com várias linhas ainda não está coberta.")
        return "".join(linhas[0])
    if any(isinstance(v, str) for linha in linhas for v in linha):
        raise ValueError("Combinação de caracteres e números em matriz ainda não está coberta.")
    return np.block(linhas)


def colunas(valor):
    array = np.atleast_2d(valor)
    for j in range(array.shape[1]):
        coluna = array[:, j:j + 1]
        yield coluna.item() if coluna.size == 1 else coluna


def logico(valor):
    array = np.asarray(valor)
    return array.size > 0 and bool(np.all(array))


def propriedade(valor, atributo):
    from collections.abc import Mapping

    if isinstance(valor, Mapping):
        return valor[atributo]
    campo = atributo.lower()
    if campo in {"a", "b", "c", "d", "ts"} and hasattr(valor, "nstates"):
        return getattr(valor, "dt" if campo == "ts" else atributo.upper())
    raise ValueError(f"Propriedade MATLAB sem equivalente neste valor: {atributo}.")


def select_sistema(sistema, y, u):
    return sistema[inteiro(y, 1) - 1, inteiro(u, 1) - 1]


def c2d(sistema, periodo):
    import control

    if isinstance(sistema, control.TransferFunction) and not sistema.issiso():
        canais = [[control.c2d(sistema[y, u], periodo) for u in range(sistema.ninputs)]
                  for y in range(sistema.noutputs)]
        return control.combine_tf(canais)
    return control.c2d(sistema, periodo)


def place(a, b, polos):
    import control

    return np.atleast_2d(control.place(a, b, np.asarray(polos).ravel()))


def acker(a, b, polos):
    import control

    return np.atleast_2d(control.place_acker(a, b, np.asarray(polos).ravel()))


def _saidas(valores, quantidade):
    return valores[0] if quantidade == 1 else tuple(valores[:quantidade])


def lqr(*args, saidas=1):
    import control

    k, p, autovalores = control.lqr(*args)
    return _saidas((k, p, autovalores.reshape(-1, 1)), saidas)


def dlqr(*args, saidas=1):
    import control

    k, p, autovalores = control.dlqr(*args)
    return _saidas((k, p, autovalores.reshape(-1, 1)), saidas)


def step(sistema, tempo=None, saidas=1):
    import control

    if sistema.ninputs != 1:
        raise ValueError("Resposta ao degrau MATLAB mapeada apenas para uma entrada.")
    if tempo is None:
        timeline = None
    elif np.size(tempo) == 1:
        final = float(_escalar(tempo))
        dt = sistema.dt
        if dt:
            timeline = intervalo(0, dt, final).ravel()
        else:
            timeline = np.linspace(0, final, 101)
    else:
        timeline = np.asarray(tempo).ravel()
    resposta = control.step_response(sistema, timeline, squeeze=False)
    y = resposta.outputs[:, 0, :].T
    x = resposta.states[:, 0, :].T
    return _saidas((y, resposta.time.reshape(-1, 1), x), saidas)


def plot_step(sistema, tempo=None):
    y, t = step(sistema, tempo, saidas=2)
    return plot(t, y)


def tfdata(sistema, formato=None, saidas=1, canal=None, dicas=None, nomes=None):
    """[num, den] = tfdata(sys) e tfdata(sys, 'v').

    Com 'v', o MATLAB documenta o formato vetor só para modelos SISO. Num sistema com
    várias entradas ou saídas, o canal vem de ``canal=(saída, entrada)`` (contagem do
    MATLAB, a partir de 1) ou das ``dicas`` de ganho e constante de tempo que o conversor
    encontrou nos comentários do arquivo. Sem uma escolha única, a execução para e mostra
    a linha pronta para cada canal. ``nomes`` = (saídas, entradas) só melhora as mensagens.
    """
    import control

    tf_sys = control.tf(sistema)
    if formato == "v":
        if not tf_sys.issiso():
            tf_sys = _canal_siso(tf_sys, canal, dicas, nomes)
        return _saidas((tf_sys.num[0][0], tf_sys.den[0][0]), saidas)
    if formato is not None:
        raise ValueError("Formato de tfdata ainda não coberto.")
    return _saidas((_CoeficientesTF(tf_sys.num), _CoeficientesTF(tf_sys.den)), saidas)


_TOLERANCIA_DICAS = 0.05


def _caracteristicas_canal(canal):
    """Ganho estático e constante de tempo dominante de um canal SISO."""
    import control

    reduzido = control.minreal(canal, verbose=False)
    numerador = np.ravel(reduzido.num[0][0])
    if not np.any(np.abs(numerador) > 1e-12):
        return 0.0, None
    with np.errstate(divide="ignore", invalid="ignore"):
        ganho = float(np.real(control.dcgain(reduzido)))
    polos = np.atleast_1d(reduzido.poles())
    if any(polo.real >= -1e-12 for polo in polos):
        return ganho, None
    return ganho, max((-1 / polo.real for polo in polos), default=0.0)


def _formatar(valor):
    return "—" if valor is None or not np.isfinite(valor) else f"{valor:.4g}"


def _chamada_atual():
    """Arquivo, linha e texto da instrução que chamou tfdata (para mostrar a troca exata)."""
    import linecache
    import os
    import sys

    quadro = sys._getframe(3)
    texto = linecache.getline(quadro.f_code.co_filename, quadro.f_lineno).rstrip()
    return os.path.basename(quadro.f_code.co_filename), quadro.f_lineno, texto


def _linha_com_canal(texto, saida, entrada, rotulo):
    """Reescreve a chamada tfdata(sys, 'v', ...) para usar sys[saída, entrada] explicitamente."""
    import re

    recuo = texto[:len(texto) - len(texto.lstrip())]
    achado = re.match(r"\s*(.*?)=\s*_matlab\.tfdata\(\s*([^,]+?)\s*,\s*'v'(.*)$", texto)
    if not achado:
        return f"{recuo}... = _matlab.tfdata(sistema[{saida}, {entrada}], 'v', ...)  # {rotulo}"
    destino, sistema, resto = achado.groups()
    saidas = re.search(r"saidas=(\d+)", resto)
    extra = f", saidas={saidas.group(1)}" if saidas else ""
    return f"{recuo}{destino.strip()} = _matlab.tfdata({sistema}[{saida}, {entrada}], 'v'{extra})  # {rotulo}"


def _canal_siso(tf_sys, canal, dicas, nomes):
    import sys

    ny, nu = tf_sys.noutputs, tf_sys.ninputs
    nomes_saida, nomes_entrada = (list(nomes[0]), list(nomes[1])) if nomes else ([], [])
    if len(nomes_saida) != ny or len(nomes_entrada) != nu:
        nomes_saida = [f"saída {y + 1}" for y in range(ny)]
        nomes_entrada = [f"entrada {u + 1}" for u in range(nu)]
    rotulo = lambda y, u: f"{nomes_saida[y]} ← {nomes_entrada[u]}"  # noqa: E731
    if canal is not None:
        saida, entrada = (inteiro(valor, 1) for valor in canal)
        if saida > ny or entrada > nu:
            raise ValueError(f"canal=({saida}, {entrada}) não existe: o sistema tem {ny} saída(s) e {nu} entrada(s).")
        return tf_sys[saida - 1, entrada - 1]

    arquivo, linha, texto = _chamada_atual()
    canais = {(y, u): _caracteristicas_canal(tf_sys[y, u]) for y in range(ny) for u in range(nu)}
    cabecalho = (f"Linha {linha} de {arquivo}: tfdata(..., 'v') recebeu um sistema com {ny} saída(s) "
                 f"({', '.join(nomes_saida)}) e {nu} entrada(s) ({', '.join(nomes_entrada)}). "
                 "No MATLAB, o formato 'v' é documentado só para um canal SISO.")
    dicas = {chave: float(valor) for chave, valor in (dicas or {}).items() if valor}
    texto_dicas = ", ".join(f"{'K' if chave == 'ganho' else 'τ'} = {valor:g}" for chave, valor in dicas.items())

    def bate(caracteristicas):
        ganho, tau = caracteristicas
        for chave, alvo in dicas.items():
            valor = ganho if chave == "ganho" else tau
            if valor is None or not np.isfinite(valor) or abs(valor - alvo) > _TOLERANCIA_DICAS * abs(alvo):
                return False
        return True

    candidatos = [chave for chave, caracteristicas in canais.items() if bate(caracteristicas)] if dicas else []
    if len(candidatos) == 1:
        y, u = candidatos[0]
        ganho, tau = canais[(y, u)]
        print(f"{cabecalho}\nOs comentários do arquivo ({texto_dicas}) correspondem a um único canal, "
              f"{rotulo(y, u)} (K = {_formatar(ganho)}, τ = {_formatar(tau)}), e ele foi usado.\n"
              f"Para deixar a escolha explícita no código, troque a linha {linha} por:\n"
              f"{_linha_com_canal(texto, y, u, rotulo(y, u)).strip()}", file=sys.stderr)
        return tf_sys[y, u]
    motivo = ("" if not dicas else
              f" Os comentários do arquivo ({texto_dicas}) batem com {len(candidatos)} canais, então não dá para "
              "escolher sozinho." if candidatos else
              f" Nenhum canal bate com os comentários do arquivo ({texto_dicas}).")
    opcoes = "\n".join(
        f"  {_linha_com_canal(texto, y, u, rotulo(y, u)).strip()}: K = {_formatar(k)}, τ = {_formatar(tau)}"
        for (y, u), (k, tau) in canais.items())
    raise ValueError(f"{cabecalho}{motivo}\nTroque a linha {linha} por uma destas, conforme o canal desejado:\n{opcoes}")


class _CoeficientesTF:
    def __init__(self, valores):
        self.valores = valores


def ssdata(sistema, saidas=1):
    import control

    return _saidas(control.ssdata(control.ss(sistema)), saidas)


def eig(matriz):
    return np.linalg.eigvals(matriz).reshape(-1, 1)


def num2str(valor):
    return f"{_escalar(valor):g}"


def subplot(linhas, colunas, indice):
    import matplotlib.pyplot as plt

    return plt.subplot(inteiro(linhas, 1), inteiro(colunas, 1), inteiro(indice, 1))


def plot(*argumentos):
    import matplotlib.pyplot as plt

    dados = []
    for valor in argumentos:
        if isinstance(valor, str):
            dados.append(valor)
            continue
        array = np.asarray(valor)
        dados.append(array.ravel() if array.ndim <= 2 and 1 in array.shape else array)
    return plt.plot(*dados)


def legenda(*rotulos):
    """legend('a', 'b', ...) do MATLAB; pares como 'Location','best' viram opções."""
    import matplotlib.pyplot as plt

    opcoes = {"location": "loc", "fontsize": "fontsize"}
    nomes, extras, i = [], {}, 0
    while i < len(rotulos):
        rotulo = rotulos[i]
        if isinstance(rotulo, str) and rotulo.lower() in opcoes and i + 1 < len(rotulos):
            valor = rotulos[i + 1]
            extras[opcoes[rotulo.lower()]] = valor.lower() if isinstance(valor, str) else valor
            i += 2
            continue
        if isinstance(rotulo, (list, tuple)):
            nomes.extend(rotulo)
        else:
            nomes.append(rotulo)
        i += 1
    if extras.get("loc") in {"northeast", "northwest", "southeast", "southwest", "north", "south", "east", "west"}:
        extras["loc"] = {"northeast": "upper right", "northwest": "upper left", "southeast": "lower right",
                         "southwest": "lower left", "north": "upper center", "south": "lower center",
                         "east": "center right", "west": "center left"}[extras["loc"]]
    return plt.legend(nomes, **extras)


def quadprog(h, f, a, b, aeq, beq):
    # A forma coberta é quadrática convexa com igualdades. Resolve as condições KKT.
    h, aeq = np.asarray(h), np.atleast_2d(aeq)
    f, beq = np.asarray(f).ravel(), np.asarray(beq).ravel()
    if np.size(a) or np.size(b):
        raise ValueError("quadprog cobre apenas restrições de igualdade nesta versão.")
    if (not np.allclose(h, h.T) or np.min(np.linalg.eigvalsh(h)) < -1e-10):
        raise ValueError("quadprog requer uma matriz Hessiana simétrica e semidefinida positiva.")
    kkt = np.block([[h, aeq.T], [aeq, np.zeros((beq.size, beq.size))]])
    alvo = np.concatenate((-f, beq))
    solucao = np.linalg.lstsq(kkt, alvo, rcond=None)[0]
    if not np.allclose(kkt @ solucao, alvo, atol=1e-8, rtol=1e-8):
        raise ValueError("Condições de otimalidade incompatíveis; confira as igualdades.")
    return solucao[:f.size].reshape(-1, 1)


def ode45(funcao, intervalo_tempo, estado_inicial, saidas=1):
    from scipy.integrate import solve_ivp

    t = np.asarray(intervalo_tempo).ravel()
    if t.size < 2:
        raise ValueError("ode45 requer pelo menos dois tempos.")
    x = np.asarray(estado_inicial).ravel()
    resultado = solve_ivp(
        lambda instante, estado: np.asarray(funcao(instante, estado.reshape(-1, 1))).ravel(),
        (t[0], t[-1]), x, t_eval=t if t.size > 2 else None,
        method="RK45", rtol=1e-3, atol=1e-6,
    )
    if not resultado.success:
        raise ValueError(resultado.message)
    return _saidas((resultado.t.reshape(-1, 1), resultado.y.T), saidas)


def fsolve(funcao, estado_inicial, saidas=1):
    from scipy.optimize import root

    x = np.asarray(estado_inicial)
    resultado = root(lambda estado: np.asarray(funcao(estado.reshape(x.shape))).ravel(), x.ravel())
    # O código de encerramento e o objeto de diagnóstico são específicos do backend SciPy.
    info = {"nfev": resultado.nfev, "mensagem": resultado.message, "estado_scipy": resultado.status}
    return _saidas((resultado.x.reshape(x.shape), resultado.fun.reshape(x.shape),
                    1 if resultado.success else 0, info), saidas)


def simbolos(nomes):
    import sympy

    return {nome: sympy.Symbol(nome) for nome in nomes}


def raiz(valor):
    if type(valor).__module__.startswith("sympy"):
        import sympy

        return sympy.sqrt(valor)
    return np.emath.sqrt(valor)


def jacobiana(f, x):
    import sympy

    return sympy.Matrix(np.asarray(f).ravel().tolist()).jacobian(np.asarray(x).ravel().tolist())


def substituir(valor, nomes, contexto):
    from keyword import iskeyword

    substituicoes = {simbolo: contexto.get("_m_" + nome if iskeyword(nome) or nome in
                                            {"np", "scipy", "control", "plt", "print", "locals"} else nome, simbolo)
                     for nome, simbolo in nomes.items()}
    return valor.subs(substituicoes, simultaneous=True)


def double(valor):
    array = np.asarray(valor)
    try:
        return array.astype(float) if not np.iscomplexobj(array) else array.astype(complex)
    except (TypeError, ValueError) as erro:
        raise ValueError("Conversão double requer valores numéricos sem símbolos livres.") from erro


def retorno(nomes, contexto, quantidade):
    quantidade = inteiro(quantidade, 1)
    if quantidade > len(nomes):
        raise ValueError("Mais saídas solicitadas que as declaradas.")
    faltantes = [nome for nome in nomes[:quantidade] if nome not in contexto]
    if faltantes:
        raise ValueError("Saída sem atribuição neste caminho: " + ", ".join(faltantes))
    return _saidas(tuple(contexto[nome] for nome in nomes[:quantidade]), quantidade)


def soma(valor, dimensao=None):
    matriz = np.atleast_2d(valor)
    eixo = next((i for i, largura in enumerate(matriz.shape) if largura != 1), 0)
    if dimensao is not None:
        eixo = inteiro(dimensao, 1) - 1
    if eixo >= matriz.ndim:
        return matriz
    saida = np.sum(matriz, axis=eixo, keepdims=True)
    return saida.item() if saida.size == 1 else saida
