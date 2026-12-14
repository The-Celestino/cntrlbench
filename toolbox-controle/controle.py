"""Ensaios numéricos didáticos de controle. Unidades e parâmetros aparecem nas saídas."""

from math import cos, log, pi, sin, sqrt, isfinite

import numpy as np
from scipy.linalg import solve_continuous_are
from scipy.signal import lsim, place_poles
from scipy.optimize import least_squares


def _valor(parametros, nome, padrao, minimo, maximo):
    try:
        valor = float(parametros.get(nome, padrao))
    except (TypeError, ValueError) as erro:
        raise ValueError(f"{nome} deve ser um número.") from erro
    if not np.isfinite(valor) or not minimo <= valor <= maximo:
        raise ValueError(f"{nome} deve estar entre {minimo:g} e {maximo:g}.")
    return valor


def _resultado(titulo, resumo, tempo, series, metricas, explicacao, eixo="Tempo (s)"):
    return {
        "titulo": titulo,
        "resumo": resumo,
        "tempo": np.asarray(tempo).tolist(),
        "eixo": eixo,
        "series": [
            {"nome": nome, "valores": np.asarray(valores).tolist(), "unidade": unidade}
            for nome, valores, unidade in series
        ],
        "metricas": [
            {"nome": nome, "valor": float(valor), "unidade": unidade}
            for nome, valor, unidade in metricas
        ],
        "explicacao": explicacao,
    }


def _integral(sinal, tempo):
    return np.sum(np.diff(tempo) * (sinal[:-1] + sinal[1:]) / 2)


def _integral_erro(referencia, sinal, tempo, inicio=0):
    selecao = tempo >= inicio
    return _integral(np.abs(referencia - sinal[selecao]), tempo[selecao])


def _ruido_medicao(parametros, tempo, canais=1):
    sigma = _valor(parametros, "ruido", 0, 0, 0.3)
    semente = _valor(parametros, "semente", 96, 0, 2**32 - 1)
    if not semente.is_integer():
        raise ValueError("A semente do ruído branco deve ser um número inteiro.")
    dimensao = len(tempo) if canais == 1 else (canais, len(tempo))
    ruido = np.random.default_rng(int(semente)).normal(0, sigma, dimensao)
    nota = (f" Ruído branco de medição com σ = {sigma:g} e semente {int(semente)}."
            if sigma else "")
    return ruido, nota


def _processo_tanque(referencia, carga, comparar_cascata, tau_atuador=2, parametros=None):
    """Tanque didático com estágio interno e atualização de primeira ordem."""
    tempo = np.linspace(0, 90, 901)
    passo = tempo[1] - tempo[0]
    atraso_termico = 1 - np.exp(-passo / 8)
    atraso_atuador = 1 - np.exp(-passo / tau_atuador)
    perturbacao = np.where(tempo >= 30, carga, 0.0)
    ruido, nota_ruido = _ruido_medicao(parametros or {}, tempo)
    dados = []
    for compensar in (False, True):
        temperatura = np.zeros_like(tempo)
        atuacao = np.zeros_like(tempo)
        estado_atuador = integral_externa = integral_interna = 0.0
        for i in range(tempo.size - 1):
            erro = referencia - (temperatura[i] + ruido[i])
            integral_externa += erro * passo
            if comparar_cascata:
                pedido = 1.0 * erro + 0.13 * integral_externa
                comando = pedido
                if compensar:
                    erro_interno = pedido - estado_atuador
                    integral_interna += erro_interno * passo
                    comando = 2.4 * erro_interno + 1.2 * integral_interna
                alvo_atuador = comando + perturbacao[i]
                alvo_tanque = estado_atuador
            else:
                comando = 1.15 * erro + 0.16 * integral_externa
                if compensar:
                    comando -= (0.8 / 1.2) * perturbacao[i]
                alvo_atuador = comando
                alvo_tanque = 1.2 * estado_atuador + 0.8 * perturbacao[i]
            atuacao[i] = comando
            estado_atuador += atraso_atuador * (alvo_atuador - estado_atuador)
            temperatura[i + 1] = temperatura[i] + atraso_termico * (alvo_tanque - temperatura[i])
        atuacao[-1] = atuacao[-2]
        dados.append((temperatura, atuacao))
    return tempo, perturbacao, dados, ruido, nota_ruido


def _tanque(parametros, comparar_cascata):
    referencia = _valor(parametros, "referencia", 1, 0.1, 10)
    carga = _valor(parametros, "perturbacao", 0.5, -5, 5)
    tau = _valor(parametros, "tau_atuador", 2, 0.5, 8) if comparar_cascata else 2
    tempo, perturbacao, dados, ruido, nota_ruido = _processo_tanque(referencia, carga, comparar_cascata, tau, parametros)
    (saida_base, atuacao_base), (saida, atuacao) = dados
    estrategia = "Cascata" if comparar_cascata else "Feedforward + PI"
    titulo = "Controle em cascata" if comparar_cascata else "Compensação feedforward"
    explicacao = (
        "O PI interno mede o estado do atuador e corrige a carga antes que seu efeito chegue à saída do tanque."
        if comparar_cascata
        else "A compensação usa uma medição da carga e a razão dos ganhos estáticos. O atraso do atuador deixa um erro transitório para o PI corrigir."
    )
    return _resultado(
        titulo, "Compare duas malhas no mesmo tanque linear didático, com carga aplicada aos 30 s.",
        tempo,
        [
            ("Referência", np.full_like(tempo, referencia), "u.t."),
            ("Carga", perturbacao, "u.c."),
            ("Saída PI", saida_base, "u.t."),
            (f"Saída {estrategia}", saida, "u.t."),
            ("Comando PI", atuacao_base, "u.c."),
            (f"Comando {estrategia}", atuacao, "u.c."),
            *([("Ruído no sensor de temperatura", ruido, "u.t.")] if nota_ruido else []),
        ],
        [
            ("IAE PI após a carga", _integral_erro(referencia, saida_base, tempo, 30), "u.t.·s"),
            (f"IAE {estrategia} após a carga", _integral_erro(referencia, saida, tempo, 30), "u.t.·s"),
        ],
        explicacao + " u.t. indica unidade de temperatura; u.c., unidade de comando. A faixa do atuador é idealizada."
        + nota_ruido,
    )


def _smith(parametros):
    referencia = _valor(parametros, "referencia", 1, 0.1, 10)
    atraso = _valor(parametros, "atraso", 5, 0, 12)
    tempo = np.linspace(0, 90, 901)
    passo = tempo[1] - tempo[0]
    atraso_amostras = round(atraso / passo)
    alpha = 1 - np.exp(-passo / 6)
    ruido, nota_ruido = _ruido_medicao(parametros, tempo)
    dados = []
    for preditor in (False, True):
        saida = np.zeros_like(tempo)
        modelo = np.zeros_like(tempo)
        comando = np.zeros_like(tempo)
        integral = 0.0
        for i in range(tempo.size - 1):
            realimentacao = saida[i] + ruido[i]
            if preditor:
                modelo_atrasado = modelo[max(0, i - atraso_amostras)]
                realimentacao += modelo[i] - modelo_atrasado
            erro = referencia - realimentacao
            integral += erro * passo
            comando[i] = 1.3 * erro + (1.3 / 6) * integral
            comando_atrasado = comando[i - atraso_amostras] if i >= atraso_amostras else 0.0
            modelo[i + 1] = modelo[i] + alpha * (comando[i] - modelo[i])
            saida[i + 1] = saida[i] + alpha * (comando_atrasado - saida[i])
        dados.append(saida)
    return _resultado(
        "Preditor de Smith", "Ensaio com um processo de primeira ordem e atraso conhecido.", tempo,
        [
            ("Referência", np.full_like(tempo, referencia), "u."),
            ("PI convencional", dados[0], "u."),
            ("PI com Smith", dados[1], "u."),
            *([("Ruído no sensor da saída", ruido, "u.")] if nota_ruido else []),
        ],
        [
            ("IAE PI", _integral_erro(referencia, dados[0], tempo), "u.·s"),
            ("IAE Smith", _integral_erro(referencia, dados[1], tempo), "u.·s"),
            ("Atraso simulado", atraso_amostras * passo, "s"),
        ],
        "O preditor estima a saída sem atraso e a corrige com a diferença entre a saída medida e o modelo atrasado. "
        "Os dois casos usam o mesmo PI, sintonizado para o modelo sem atraso. O ensaio supõe modelo nominal exato."
        + nota_ruido,
    )


def _planta_aula():
    # Estrutura em espaço de estados do exercício de alocação de polos.
    return (
        np.array([[0., 1., 0.], [0., 0., 1.], [-1., -5., -6.]]),
        np.array([[0.], [0.], [1.]]),
        np.array([[1., 0., 0.]]),
    )


def _polos(parametros):
    velocidade = _valor(parametros, "velocidade", 1, 0.1, 5)
    a, b, c = _planta_aula()
    desejados = velocidade * np.array([-0.1, -0.5, -2.0])
    ganho = place_poles(a, b, desejados).gain_matrix
    fechada = a - b @ ganho
    tempo = np.linspace(0, 25 / velocidade, 501)
    _, y, x = lsim((fechada, b, c, [[0.]]), U=0, T=tempo, X0=np.ones(3))
    controle = (-x @ ganho.T).ravel()
    polos_reais = np.sort(np.linalg.eigvals(fechada).real)
    return _resultado(
        "Alocação de polos", "Regulador de estados para a estrutura usada no exercício da disciplina.", tempo,
        [("Saída y", y, "u."), ("Controle u", controle, "u.c.")],
        [
            ("Maior parte real", polos_reais[-1], "1/s"),
            ("Erro máximo na posição dos polos", np.max(np.abs(polos_reais - np.sort(desejados))), "1/s"),
            ("Pico de comando", np.max(np.abs(controle)), "u.c."),
        ],
        "O ganho K posiciona os autovalores de A − BK nos valores escolhidos. Com a entrada de referência nula, o gráfico mostra a resposta à condição inicial x = [1, 1, 1].",
    )


def _observador(parametros):
    erro_inicial = _valor(parametros, "erro_inicial", 1, 0, 10)
    a, b, c = _planta_aula()
    ganho = place_poles(a, b, [-1, -1.5, -2]).gain_matrix
    estimador = place_poles(a.T, c.T, [-3, -4, -5]).gain_matrix.T
    fechada = a - b @ ganho
    erro_dinamica = a - estimador @ c
    sistema = np.block([[fechada, b @ ganho], [np.zeros_like(a), erro_dinamica]])
    tempo = np.linspace(0, 8, 401)
    entrada = np.zeros((6, 1))
    saida = np.eye(6)
    x0 = np.r_[np.ones(3), np.full(3, erro_inicial)]
    _, estados, _ = lsim((sistema, entrada, saida, np.zeros((6, 1))), U=0, T=tempo, X0=x0)
    x, erro = estados[:, :3], estados[:, 3:]
    estimado = x - erro
    norma = np.linalg.norm(erro, axis=1)
    return _resultado(
        "Observador de estados", "Observador de Luenberger com controle baseado na estimativa.", tempo,
        [("Saída real", x[:, 0], "u."), ("Saída estimada", estimado[:, 0], "u."),
         ("Norma do erro de estado", norma, "u.")],
        [("Norma inicial", norma[0], "u."), ("Norma final", norma[-1], "u.")],
        "Simulação conjunta de x e e = x − x estimado. O erro evolui com A − LC e a lei de controle usa apenas o estado estimado.",
    )


def _planta_rlc(resistencia):
    a = np.array([[-resistencia / 20, -1 / 20], [2., 0.]])
    b = np.array([[1 / 20], [0.]])
    c = np.array([[0., 1.]])
    return np.block([[a, np.zeros((2, 1))], [-c, np.zeros((1, 1))]]), np.vstack((b, [[0.]]))


def _ganho_lqi(a, b, pesos=(1, 1, 1), peso_comando=1):
    riccati = solve_continuous_are(a, b, np.diag(pesos), [[peso_comando]])
    return (b.T @ riccati) / peso_comando


def _resposta_rlc(fechada, tempo, referencia):
    _, tensao, estados = lsim(
        (fechada, [[0.], [0.], [1.]], [[0., 1., 0.]], [[0.]]),
        U=np.full_like(tempo, referencia), T=tempo,
    )
    return tensao, estados


def _lqi(parametros):
    resistencia = _valor(parametros, "resistencia", 2, 0.1, 40)
    referencia = _valor(parametros, "referencia", 10, -50, 50)
    fator = _valor(parametros, "fator_resistencia", 1, .5, 2)
    duracao = _valor(parametros, "duracao", 25, 5, 120)
    pesos = [_valor(parametros, chave, 1, .01, 100)
             for chave in ("peso_corrente", "peso_tensao", "peso_integral")]
    peso_comando = _valor(parametros, "peso_comando", 1, .01, 100)
    a_nominal, b = _planta_rlc(resistencia)
    ganho = _ganho_lqi(a_nominal, b, pesos, peso_comando)
    a_real, _ = _planta_rlc(resistencia * fator)
    fechada = a_real - b @ ganho
    tempo = np.linspace(0, duracao, round(duracao * 10) + 1)
    tensao, estados = _resposta_rlc(fechada, tempo, referencia)
    controle = (-estados @ ganho.T).ravel()
    erro = referencia - tensao
    polos = np.linalg.eigvals(fechada)
    metricas = [
        ("IAE", _integral(np.abs(erro), tempo), "V·s"),
        ("ISE", _integral(erro**2, tempo), "V²·s"),
        ("Maior parte real dos polos", np.max(polos.real), "1/s"),
        ("Erro ao final", erro[-1], "V"),
        ("Pico absoluto da tensão aplicada", np.max(np.abs(controle)), "V"),
        ("Resistência simulada", resistencia * fator, "Ω"),
    ]
    acomodacao = None
    if referencia != 0:
        pico_relativo = np.max(tensao / referencia)
        metricas.append(("Sobressinal", 100 * max(0., pico_relativo - 1.), "%"))
        fora = np.flatnonzero(np.abs(erro) > .02 * abs(referencia))
        inicio_faixa = fora[-1] + 1 if fora.size else 0
        if inicio_faixa < len(tempo) - 1:
            acomodacao = float(tempo[inicio_faixa])
            metricas.append(("Acomodação observada a 2%", acomodacao, "s"))
    resultado = _resultado(
        "Servo LQI do circuito RLC", "Realimentação ótima e ação integral para rastrear tensão.", tempo,
        [
            ("Referência", np.full_like(tempo, referencia), "V"),
            ("Tensão no capacitor", tensao, "V"),
            ("Tensão aplicada", controle, "V"),
            ("Erro de rastreamento", erro, "V"),
        ],
        metricas,
        "Modelo do exercício do circuito RLC com L = 20 H e C = 0,5 F. O terceiro estado integra o erro e o ganho vem da equação algébrica de Riccati contínua.",
    )
    for serie, painel in zip(resultado["series"],
                             ("Rastreamento", "Rastreamento", "Comando", "Erro de rastreamento")):
        serie["painel"] = painel
    resultado["projeto_lqi"] = {
        "referencia": referencia,
        "acomodacao": acomodacao,
        "matrizes": {
            "Aₐ de projeto": a_nominal.tolist(),
            "Aₐ simulada": a_real.tolist(),
            "Bₐ": b.tolist(),
            "Bᵣ": [[0.], [0.], [1.]],
            "Cₐ": [[0., 1., 0.]],
            "Q": np.diag(pesos).tolist(),
            "R": [[peso_comando]],
            "K": ganho.tolist(),
        },
        "polos": [[float(p.real), float(p.imag)] for p in polos],
    }
    return resultado


def _robustez(parametros):
    referencia = _valor(parametros, "referencia", 10, -50, 50)
    minimo = _valor(parametros, "resistencia_minima", 1, 0.1, 40)
    maximo = _valor(parametros, "resistencia_maxima", 3, 0.1, 40)
    if maximo <= minimo:
        raise ValueError("A resistência máxima deve superar a resistência mínima.")
    tempo = np.linspace(0, 25, 126)
    resistencias = np.linspace(minimo, maximo, 17)
    a_nominal, b_nominal = _planta_rlc(2)
    ganho = _ganho_lqi(a_nominal, b_nominal)
    erros, polos = [], []
    for resistencia in resistencias:
        a, b = _planta_rlc(resistencia)
        fechada = a - b @ ganho
        tensao, _ = _resposta_rlc(fechada, tempo, referencia)
        erros.append(_integral_erro(referencia, tensao, tempo))
        polos.append(np.max(np.linalg.eigvals(fechada).real))
    pior_caso = np.argmax(erros)
    return _resultado(
        "Varredura de robustez do servo LQI", "Análise paramétrica com ganho nominal fixo.", resistencias,
        [("Erro integrado", erros, "V·s"), ("Maior parte real dos polos", polos, "1/s")],
        [
            ("Maior IAE", erros[pior_caso], "V·s"),
            ("Resistência com maior IAE", resistencias[pior_caso], "Ω"),
            ("Cenários instáveis ou marginais", np.count_nonzero(np.array(polos) >= 0), "casos"),
        ],
        "A resistência varia somente na planta. O ganho nominal calculado em 2 Ω fica fixo. Esta varredura amostral avalia os pontos simulados e apoia a investigação de sensibilidade.",
        eixo="Resistência (Ω)",
    )


def _modelo_identificacao(entrada, ganho, constante, passo):
    coeficiente = np.exp(-passo / constante)
    saida = np.zeros_like(entrada)
    for i in range(entrada.size - 1):
        saida[i + 1] = coeficiente * saida[i] + (1 - coeficiente) * ganho * entrada[i]
    return saida


def _identificacao(parametros):
    ruido = _valor(parametros, "ruido", 0.05, 0, 1)
    tempo = np.linspace(0, 80, 401)
    passo = tempo[1] - tempo[0]
    # A sequência reprodutível inclui mudanças de degrau antes e depois da divisão.
    niveis = np.array([0., 1., 0.25, 1.7, -0.3, 0.7, 1.35, 0.15, -0.8])
    entrada = niveis[np.minimum(tempo.astype(int) // 10, niveis.size - 1)]
    medicao = _modelo_identificacao(entrada, 1.6, 4.2, passo)
    medicao += np.random.default_rng(96).normal(0, ruido, size=medicao.size)
    corte = 250

    def residuo(coeficientes):
        return _modelo_identificacao(entrada[:corte], *coeficientes, passo) - medicao[:corte]

    ajuste = least_squares(residuo, x0=[1., 3.], bounds=([0.01, 0.2], [8., 30.]))
    if not ajuste.success:
        raise ValueError("O ajuste de parâmetros não convergiu.")
    previsao = _modelo_identificacao(entrada, *ajuste.x, passo)
    erro_validacao = np.sqrt(np.mean((previsao[corte:] - medicao[corte:]) ** 2))
    return _resultado(
        "Identificação de primeira ordem", "Estime ganho e constante de tempo a partir de sinais sintéticos.", tempo,
        [
            ("Entrada", entrada, "u.c."),
            ("Medição", medicao, "u."),
            ("Resposta do modelo ajustado", previsao, "u."),
        ],
        [("Ganho estimado", ajuste.x[0], "u./u.c."), ("Constante de tempo", ajuste.x[1], "s"),
         ("RMSE de validação", erro_validacao, "u.")],
        "Mínimos quadrados ajustam os dados anteriores a 50 s. As amostras a partir de 50 s ficam reservadas para validação. A medição sintética usa ganho de 1,6 u./u.c., constante de tempo de 4,2 s e semente fixa (96).",
    )


def _faixa_dividida(parametros):
    referencia = _valor(parametros, "referencia", 1, 0.1, 3)
    tempo = np.linspace(0, 80, 801)
    passo = tempo[1] - tempo[0]
    alvo = np.where((tempo >= 10) & (tempo < 45), referencia, -referencia / 2)
    y = np.zeros_like(tempo)
    calor, frio = np.zeros_like(tempo), np.zeros_like(tempo)
    ruido, nota_ruido = _ruido_medicao(parametros, tempo)
    integral = 0.0
    for i in range(tempo.size):
        erro = alvo[i] - (y[i] + ruido[i])
        calculado = 0.6 * erro + 0.2 * integral
        comando = np.clip(calculado, -1, 1)
        # Integra se há margem ou se o erro ajuda o comando a sair da saturação.
        if calculado == comando or np.sign(erro) != np.sign(calculado - comando):
            integral += erro * passo
        calor[i], frio[i] = max(comando, 0), max(-comando, 0)
        if i < tempo.size - 1:
            y[i + 1] = y[i] + passo * (-y[i] + 2.0 * calor[i] - 1.25 * frio[i]) / 5
    return _resultado(
        "Controle de faixa dividida", "Divida o comando de um PI entre aquecimento e resfriamento.", tempo,
        [("Referência", alvo, "u.t."), ("Temperatura", y, "u.t."),
         ("Válvula de aquecimento", calor, "fração"), ("Válvula de resfriamento", frio, "fração"),
         *([("Ruído no sensor de temperatura", ruido, "u.t.")] if nota_ruido else [])],
        [("IAE", _integral(np.abs(alvo - y), tempo), "u.t.·s"),
         ("Tempo com atuador saturado", _integral((np.maximum(calor, frio) >= 1).astype(float), tempo), "s")],
        "A parcela positiva abre o aquecimento e a negativa abre o resfriamento. Na saturação, a integral só é "
        "atualizada se o erro ajudar o comando a voltar à faixa útil." + nota_ruido,
    )


def _limite_cruzado(parametros):
    """Compara duas malhas de vazão com e sem seletores, em unidades normalizadas."""
    degrau = _valor(parametros, "degrau", 30, 5, 60)
    tau_ar = _valor(parametros, "tau_ar", 5, 0.5, 12)
    tempo = np.linspace(0, 95, 951)
    demanda = np.select([tempo < 15, tempo < 50], [1.0, 1 + degrau / 100], default=0.75)
    alfa_ar, alfa_combustivel = -np.expm1(-0.1 / np.array([tau_ar, 1.2]))
    (ruido_ar, ruido_combustivel), nota_ruido = _ruido_medicao(parametros, tempo, canais=2)

    def calcular(limitar):
        ar = np.ones_like(tempo)
        combustivel = np.ones_like(tempo)
        for k, alvo in enumerate(demanda[:-1]):
            # Ar representado como vazão disponível dividida pela razão mínima.
            # Ao subir a carga, aguarde a medição de ar antes de liberar combustível.
            referencia_ar = max(alvo, combustivel[k] + ruido_combustivel[k]) if limitar else alvo
            referencia_combustivel = max(0, min(alvo, ar[k] + ruido_ar[k])) if limitar else alvo
            ar[k + 1] = ar[k] + alfa_ar * (referencia_ar - ar[k])
            combustivel[k + 1] = combustivel[k] + alfa_combustivel * (referencia_combustivel - combustivel[k])
        return ar - combustivel, combustivel

    margem_livre, combustivel_livre = calcular(False)
    margem_limitada, combustivel_limitado = calcular(True)
    return _resultado(
        "Limite cruzado de ar e combustível",
        "A demanda aumenta aos 15 s e cai aos 50 s. A margem negativa indica insuficiência de ar no modelo.",
        tempo,
        [("Margem sem limite", margem_livre, "vazão normalizada"),
         ("Margem com limite", margem_limitada, "vazão normalizada"),
         ("Demanda", demanda, "vazão normalizada"),
         ("Combustível sem limite", combustivel_livre, "vazão normalizada"),
         ("Combustível com limite", combustivel_limitado, "vazão normalizada"),
         *([("Ruído da medição de ar", ruido_ar, "vazão normalizada"),
            ("Ruído da medição de combustível", ruido_combustivel, "vazão normalizada")] if nota_ruido else [])],
        [("Déficit integrado sem limite", _integral(np.maximum(-margem_livre, 0), tempo), "vazão norm.·s"),
         ("Déficit integrado com limite", _integral(np.maximum(-margem_limitada, 0), tempo), "vazão norm.·s")],
        "A margem real é expressa na mesma base do combustível. Leia a margem junto com o atraso no atendimento "
        "da demanda." + nota_ruido,
    )


def _seletivo(parametros):
    limite = _valor(parametros, "limite", 0.8, 0.2, 2.0)
    tempo = np.linspace(0, 80, 801)
    passo = tempo[1] - tempo[0]
    pedido = np.where(tempo >= 20, 1.25, 0.25)
    carga = np.where(tempo >= 45, 0.2, 0.0)
    protegido = np.zeros_like(tempo)
    sem_selecao = np.zeros_like(tempo)
    comando = np.zeros_like(tempo)
    ruido, nota_ruido = _ruido_medicao(parametros, tempo)
    for i in range(tempo.size):
        # A variável limitada segue dz/dt = (-z + u + carga) / 4.
        teto = limite - carga[i] + 1.5 * (limite - protegido[i] - ruido[i])
        comando[i] = np.clip(min(pedido[i], teto), 0, 1.5)
        if i < tempo.size - 1:
            protegido[i + 1] = protegido[i] + passo * (-protegido[i] + comando[i] + carga[i]) / 4
            sem_selecao[i + 1] = sem_selecao[i] + passo * (-sem_selecao[i] + pedido[i] + carga[i]) / 4
    return _resultado(
        "Controle seletivo de limite", "Um seletor de mínimo arbitra entre o pedido e o limitador.", tempo,
        [("Limite", np.full_like(tempo, limite), "u."), ("Com seleção", protegido, "u."),
         ("Sem seleção", sem_selecao, "u."), ("Comando selecionado", comando, "u.c."),
         *([("Ruído da medição de limite", ruido, "u.")] if nota_ruido else [])],
        [
            ("Maior violação sem seleção", max(0, np.max(sem_selecao) - limite), "u."),
            ("Maior violação com seleção", max(0, np.max(protegido) - limite), "u."),
        ],
        "O pedido exige aumento de atuação. O controlador de limite propõe um teto proporcional à folga, "
        "corrigido pela carga medida. O seletor aplica o menor comando." + nota_ruido,
    )


_FERRAMENTAS = {
    "cascata": lambda parametros: _tanque(parametros, comparar_cascata=True),
    "feedforward": lambda parametros: _tanque(parametros, comparar_cascata=False),
    "smith": _smith,
    "polos": _polos,
    "observador": _observador,
    "lqi": _lqi,
    "identificacao": _identificacao,
    "robustez": _robustez,
    "faixa_dividida": _faixa_dividida,
    "limite_cruzado": _limite_cruzado,
    "seletivo": _seletivo,
}


def simular(ferramenta: str, parametros: dict) -> dict:
    """Executa um ensaio limitado e devolve séries e métricas serializáveis em JSON."""
    if not isinstance(ferramenta, str) or ferramenta not in _FERRAMENTAS:
        raise ValueError(f"Ferramenta de controle desconhecida: {ferramenta}.")
    if not isinstance(parametros, dict):
        raise ValueError("Os parâmetros devem ser fornecidos em um objeto.")
    resultado = _FERRAMENTAS[ferramenta](parametros)
    metricas = [metrica["valor"] for metrica in resultado["metricas"]]
    series = [serie["valores"] for serie in resultado["series"]]
    if not np.isfinite(metricas).all() or not np.isfinite(series).all():
        raise ValueError("O ensaio resultou em valores não finitos.")
    return resultado


# Controle inferencial de concentração (Caso 09).
# As funções do ensaio também estão no notebook autocontido.
_INF_N, _INF_SP, _INF_SAMPLE = 121, 10., 10
_INF_DEFAULT = dict(delay=8, drift=2., adjust=True, noise_scale=1., lab_noise=0.,
               slope_scale=1., plant_rate=.15, disturbance=1.8, q=.12, r=.25,
               alpha=.5, ki=.065, limit=4., white_sigma=0., white_seed=96)


def inferencial_corrigir(t, r, prior=10., p=4.):
    """Correção escalar: concentração em pp, temperatura em °C."""
    if not all(isfinite(v) for v in (t, r, prior, p)) or r <= 0 or p < 0:
        raise ValueError('Temperatura ou covariâncias inválidas')
    s = 4*p+r
    k = 2*p/s
    nu = t-20-2*prior
    return dict(prior=prior, raw=(t-20)/2, k=k, weight=2*k, x=prior+k*nu,
                p=(1-2*k)**2*p+k*k*r, innovation=nu, s=s)


def _inferencial_ruido(sigma, semente):
    # LCG e Box–Muller com as mesmas operações de 32 bits do ensaio JavaScript.
    escala = 2**32
    estado = int(semente)
    for _ in range(_INF_N):
        estado = (1664525 * estado + 1013904223) % escala
        u1 = (estado + .5) / escala
        estado = (1664525 * estado + 1013904223) % escala
        u2 = (estado + .5) / escala
        yield sigma * sqrt(-2 * log(u1)) * cos(2 * pi * u2)


def inferencial_simular(mode, **options):
    cfg = {**_INF_DEFAULT, **options}
    if set(cfg) != set(_INF_DEFAULT) or mode not in ('aberta','laboratorio','inferencial','temperatura'):
        raise ValueError('Modo ou parâmetro desconhecido')
    ranges = dict(delay=(0,40), drift=(-6,6), noise_scale=(0,5), lab_noise=(0,1),
                  slope_scale=(.7,1.3), plant_rate=(.08,.25), disturbance=(0,4),
                  q=(.001,2), r=(.01,10), alpha=(0,1), ki=(.005,.15), limit=(.5,4),
                  white_sigma=(0,2), white_seed=(0,2**32-1))
    if (any(not isfinite(cfg[k]) or not lo <= cfg[k] <= hi for k,(lo,hi) in ranges.items())
            or any(int(cfg[k]) != cfg[k] for k in ('delay', 'white_seed'))):
        raise ValueError('Parâmetros fora das faixas didáticas')
    delay, drift, adjust = cfg['delay'], cfg['drift'], cfg['adjust']
    data, labs, queue = [], [], {}
    real = prior = last_lab = _INF_SP
    p, u, offset = 4., 0., 0.
    for t, branco in enumerate(_inferencial_ruido(cfg['white_sigma'], cfg['white_seed'])):
        noise = cfg['noise_scale']*(.35*sin(1.7*t)+.18*sin(.63*t)) + branco
        # Erro de sensibilidade em torno do ponto nominal (10%, 40 °C).
        temp = 40+2*cfg['slope_scale']*(real-_INF_SP)+noise+(drift if t>=60 else 0)
        current = inferencial_corrigir(temp, cfg['r'], prior, p)
        before = current['x']+offset
        if t % _INF_SAMPLE == 0:
            lab = real+cfg['lab_noise']*sin(.73*t+.4)
            s = dict(t=t, release=t+delay, lab=lab, pred=before, raw=current['x'],
                     direct=current['raw'], role='correção' if t%20==0 else 'validação')
            labs.append(s); queue[s['release']]=s
        s = queue.get(t)
        if s is not None:
            last_lab=s['lab']
            if adjust and s['role']=='correção':
                offset += cfg['alpha']*(s['lab']-s['raw']-offset)
        x=current['x']+offset
        y=last_lab if mode=='laboratorio' else current['raw'] if mode=='temperatura' else x
        if mode!='aberta':
            # Integrador incremental limitado: estado integral = comando limitado.
            u=max(-cfg['limit'],min(cfg['limit'],u+cfg['ki']*(_INF_SP-y)))
        data.append(dict(t=t,real=real,raw=current['x'],x=x,u=u,offset=offset,
                         lastLab=last_lab,sp=_INF_SP,direct=current['raw'],temperature=temp,
                         innovation=current['innovation'],s=current['s'],p=current['p'],k=current['k']))
        d=cfg['disturbance'] if t>=30 else 0.
        real+=cfg['plant_rate']*(_INF_SP+u+d-real)
        prior=_INF_SP+.85*(current['x']-_INF_SP)+.15*u
        p=.85**2*current['p']+cfg['q']
    return dict(data=data,labs=labs)


def inferencial_metricas(sim, key='pred'):
    """Somente laudos reservados e liberados; estimativas arquivadas na coleta."""
    held=[s for s in sim['labs'] if s['role']=='validação' and s['release']<_INF_N]
    err=[s[key]-s['lab'] for s in held]
    n=len(err)
    return dict(n=n,bias=sum(err)/n if n else None,mae=sum(map(abs,err))/n if n else None,
                rmse=sqrt(sum(e*e for e in err)/n) if n else None)


def inferencial_desempenho(sim, limit=4.):
    data=sim['data']; window=data[:-1]; e=[r['real']-_INF_SP for r in window]
    return dict(iae=sum(map(abs,e)),ise=sum(v*v for v in e),
                itae=sum(r['t']*abs(v) for r,v in zip(window,e)),
                peak=max(map(abs,e)),rmse=sqrt(sum(v*v for v in e)/len(e)),
                tv=sum(abs(b['u']-a['u']) for a,b in zip(data[:-2],data[1:-1]))+abs(data[0]['u']),
                saturation=sum(abs(r['u'])>=limit-1e-9 for r in window),
                final_error=data[-1]['real']-_INF_SP)


def inferencial_varredura(**options):
    """30 condições; ganho do regulador e sintonia do filtro permanecem fixos."""
    rows=[]
    for delay in (0,8,16,24,32,40):
        for drift in (-6,-3,0,3,6):
            cfg={**options,'delay':delay,'drift':drift}
            lab=inferencial_desempenho(inferencial_simular('laboratorio',**cfg),cfg.get('limit',4))['iae']
            inf=inferencial_desempenho(inferencial_simular('inferencial',**cfg),cfg.get('limit',4))['iae']
            rows.append(dict(delay=delay,drift=drift,lab=lab,inf=inf,delta=lab-inf))
    return rows
