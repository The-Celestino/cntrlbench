"""Ensaios numéricos didáticos de controle. Unidades e parâmetros aparecem nas saídas."""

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


def _processo_tanque(referencia, carga, comparar_cascata, tau_atuador=2):
    """Tanque didático com estágio interno e atualização de primeira ordem."""
    tempo = np.linspace(0, 90, 901)
    passo = tempo[1] - tempo[0]
    atraso_termico = 1 - np.exp(-passo / 8)
    atraso_atuador = 1 - np.exp(-passo / tau_atuador)
    perturbacao = np.where(tempo >= 30, carga, 0.0)
    dados = []
    for compensar in (False, True):
        temperatura = np.zeros_like(tempo)
        atuacao = np.zeros_like(tempo)
        estado_atuador = integral_externa = integral_interna = 0.0
        for i in range(tempo.size - 1):
            erro = referencia - temperatura[i]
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
    return tempo, perturbacao, dados


def _tanque(parametros, comparar_cascata):
    referencia = _valor(parametros, "referencia", 1, 0.1, 10)
    carga = _valor(parametros, "perturbacao", 0.5, -5, 5)
    tau = _valor(parametros, "tau_atuador", 2, 0.5, 8) if comparar_cascata else 2
    tempo, perturbacao, dados = _processo_tanque(referencia, carga, comparar_cascata, tau)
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
        ],
        [
            ("IAE PI após a carga", _integral_erro(referencia, saida_base, tempo, 30), "u.t.·s"),
            (f"IAE {estrategia} após a carga", _integral_erro(referencia, saida, tempo, 30), "u.t.·s"),
        ],
        explicacao + " u.t. indica unidade de temperatura; u.c., unidade de comando. A faixa do atuador é idealizada.",
    )


def _smith(parametros):
    referencia = _valor(parametros, "referencia", 1, 0.1, 10)
    atraso = _valor(parametros, "atraso", 5, 0, 12)
    tempo = np.linspace(0, 90, 901)
    passo = tempo[1] - tempo[0]
    atraso_amostras = round(atraso / passo)
    alpha = 1 - np.exp(-passo / 6)
    dados = []
    for preditor in (False, True):
        saida = np.zeros_like(tempo)
        modelo = np.zeros_like(tempo)
        comando = np.zeros_like(tempo)
        integral = 0.0
        for i in range(tempo.size - 1):
            realimentacao = saida[i]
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
        ],
        [
            ("IAE PI", _integral_erro(referencia, dados[0], tempo), "u.·s"),
            ("IAE Smith", _integral_erro(referencia, dados[1], tempo), "u.·s"),
            ("Atraso simulado", atraso_amostras * passo, "s"),
        ],
        "O preditor realimenta a saída calculada para um modelo sem atraso, corrigida pela diferença entre a planta e o modelo atrasado. Os dois casos usam o mesmo PI, sintonizado para o modelo sem atraso. O ensaio supõe modelo nominal exato.",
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


def _ganho_lqi(a, b):
    # Q e R unitários, iguais aos pesos do caso original do circuito RLC.
    riccati = solve_continuous_are(a, b, np.eye(3), np.eye(1))
    return b.T @ riccati


def _resposta_rlc(fechada, tempo, referencia):
    _, tensao, estados = lsim(
        (fechada, [[0.], [0.], [1.]], [[0., 1., 0.]], [[0.]]),
        U=np.full_like(tempo, referencia), T=tempo,
    )
    return tensao, estados


def _lqi(parametros):
    resistencia = _valor(parametros, "resistencia", 2, 0.1, 40)
    referencia = _valor(parametros, "referencia", 10, -50, 50)
    a, b = _planta_rlc(resistencia)
    ganho = _ganho_lqi(a, b)
    fechada = a - b @ ganho
    tempo = np.linspace(0, 25, 251)
    tensao, estados = _resposta_rlc(fechada, tempo, referencia)
    controle = (-estados @ ganho.T).ravel()
    return _resultado(
        "Servo LQI do circuito RLC", "Realimentação ótima e ação integral para rastrear tensão.", tempo,
        [
            ("Referência", np.full_like(tempo, referencia), "V"),
            ("Tensão no capacitor", tensao, "V"),
            ("Tensão aplicada", controle, "V"),
        ],
        [
            ("IAE", _integral_erro(referencia, tensao, tempo), "V·s"),
            ("Maior parte real dos polos", np.max(np.linalg.eigvals(fechada).real), "1/s"),
        ],
        "Modelo do exercício do circuito RLC com L = 20 H e C = 0,5 F. O terceiro estado integra o erro e o ganho vem da equação algébrica de Riccati contínua.",
    )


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
        "Mínimos quadrados ajustam os dados anteriores a 50 s. As saídas posteriores a 50 s ficam reservadas para validação. A medição é sintética, com semente fixa.",
    )


def _faixa_dividida(parametros):
    referencia = _valor(parametros, "referencia", 1, 0.1, 3)
    tempo = np.linspace(0, 80, 801)
    passo = tempo[1] - tempo[0]
    alvo = np.where((tempo >= 10) & (tempo < 45), referencia, -referencia / 2)
    y = np.zeros_like(tempo)
    calor, frio = np.zeros_like(tempo), np.zeros_like(tempo)
    integral = 0.0
    for i in range(tempo.size):
        erro = alvo[i] - y[i]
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
         ("Válvula de aquecimento", calor, "fração"), ("Válvula de resfriamento", frio, "fração")],
        [("IAE", _integral(np.abs(alvo - y), tempo), "u.t.·s"),
         ("Tempo com atuador saturado", _integral((np.maximum(calor, frio) >= 1).astype(float), tempo), "s")],
        "A parcela positiva abre o aquecimento e a negativa abre o resfriamento. Na saturação, a integral só é atualizada se o erro ajudar o comando a voltar à faixa útil.",
    )


def _limite_cruzado(parametros):
    """Compara duas malhas de vazão com e sem seletores, em unidades normalizadas."""
    degrau = _valor(parametros, "degrau", 30, 5, 60)
    tau_ar = _valor(parametros, "tau_ar", 5, 0.5, 12)
    tempo = np.linspace(0, 95, 951)
    demanda = np.select([tempo < 15, tempo < 50], [1.0, 1 + degrau / 100], default=0.75)
    alfa_ar, alfa_combustivel = -np.expm1(-0.1 / np.array([tau_ar, 1.2]))

    def calcular(limitar):
        ar = np.ones_like(tempo)
        combustivel = np.ones_like(tempo)
        for k, alvo in enumerate(demanda[:-1]):
            # Ar representado como vazão disponível dividida pela razão mínima.
            # Ao subir a carga, aguarde a medição de ar antes de liberar combustível.
            referencia_ar = max(alvo, combustivel[k]) if limitar else alvo
            referencia_combustivel = min(alvo, ar[k]) if limitar else alvo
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
         ("Combustível com limite", combustivel_limitado, "vazão normalizada")],
        [("Déficit integrado sem limite", _integral(np.maximum(-margem_livre, 0), tempo), "vazão norm.·s"),
         ("Déficit integrado com limite", _integral(np.maximum(-margem_limitada, 0), tempo), "vazão norm.·s")],
        "A margem é expressa na mesma base do combustível. Leia a margem junto com o atraso no atendimento da demanda.",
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
    for i in range(tempo.size):
        # A variável limitada segue dz/dt = (-z + u + carga) / 4.
        teto = limite - carga[i] + 1.5 * (limite - protegido[i])
        comando[i] = np.clip(min(pedido[i], teto), 0, 1.5)
        if i < tempo.size - 1:
            protegido[i + 1] = protegido[i] + passo * (-protegido[i] + comando[i] + carga[i]) / 4
            sem_selecao[i + 1] = sem_selecao[i] + passo * (-sem_selecao[i] + pedido[i] + carga[i]) / 4
    return _resultado(
        "Controle seletivo de limite", "Um seletor de mínimo arbitra entre o pedido e o limitador.", tempo,
        [("Limite", np.full_like(tempo, limite), "u."), ("Com seleção", protegido, "u."),
         ("Sem seleção", sem_selecao, "u."), ("Comando selecionado", comando, "u.c.")],
        [
            ("Maior violação sem seleção", max(0, np.max(sem_selecao) - limite), "u."),
            ("Maior violação com seleção", max(0, np.max(protegido) - limite), "u."),
        ],
        "O pedido exige aumento de atuação. O controlador de limite propõe um teto proporcional à folga, corrigido pela carga medida. O seletor aplica o menor comando.",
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
