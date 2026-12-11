"""Controle preditivo de um tanque aquecido com perturbação térmica medida."""
import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import lsq_linear
from scipy.signal import cont2discrete

AREA = np.pi * 0.5**2
VALVULA = 7.0
CALOR_ESPECIFICO = 4.18
DENSIDADE = 1e3
CALOR_LATENTE_AGUA_100C = 2.257e3  # kJ/kg, referência de saturação
COEFICIENTE_TERMICO_LEGADO = 2.257e4  # kJ/kg, reprodução numérica do modelo
# Não interpretar o coeficiente legado como propriedade termodinâmica do vapor.
CALOR_VAPORIZACAO = COEFICIENTE_TERMICO_LEGADO
PERIODO = 0.1
ENTRADAS_NOMINAIS = np.array([10.0, 40.0, 10.0])
CONDICAO_INICIAL = np.array([2.0408, 45.4])
LIMITES_INFERIORES = np.array([0.0, 0.0])
LIMITES_SUPERIORES = np.array([30.0, 80.0])


def balancos(estado, entradas, *, coeficiente_termico=COEFICIENTE_TERMICO_LEGADO):
    """Variações de nível e temperatura por minuto."""
    nivel, temperatura = estado
    vazao, temperatura_entrada, vapor = entradas
    if nivel <= 0:
        raise ValueError("O nível chegou a zero. O balanço térmico deixa de ser válido.")
    d_nivel = (vazao - VALVULA * np.sqrt(nivel)) / AREA
    calor = DENSIDADE * vazao * CALOR_ESPECIFICO * (temperatura_entrada - temperatura)
    d_temperatura = (calor + vapor * coeficiente_termico) / (DENSIDADE * AREA * nivel * CALOR_ESPECIFICO)
    return np.array([d_nivel, d_temperatura])


def modelo_discreto(*, coeficiente_termico=COEFICIENTE_TERMICO_LEGADO):
    """Linearização no equilíbrio exato e discretização por retenção de ordem zero."""
    vazao, temperatura_entrada, vapor = ENTRADAS_NOMINAIS
    nivel = (vazao / VALVULA)**2
    temperatura = temperatura_entrada + vapor * coeficiente_termico / (DENSIDADE * vazao * CALOR_ESPECIFICO)
    equilibrio = np.array([nivel, temperatura])
    # No equilíbrio, o numerador do balanço de energia é zero.
    # Por isso sua derivada em relação ao nível também é zero.
    volume = AREA * nivel
    A = np.array([[-VALVULA / (2 * AREA * np.sqrt(nivel)), 0.0],
                  [0.0, -vazao / volume]])
    B = np.array([[1 / AREA, 0.0, 0.0],
                  [(temperatura_entrada - temperatura) / volume, vazao / volume,
                   coeficiente_termico / (DENSIDADE * CALOR_ESPECIFICO * volume)]])
    Ad, Bd, _, _, _ = cont2discrete((A, B, np.eye(2), np.zeros((2, 3))), PERIODO)
    return equilibrio, A, B, Ad, Bd


def montar_previsao(A, B, horizonte, horizonte_controle):
    """Matrizes de previsão com o último comando repetido após o horizonte de controle."""
    estados, entradas = B.shape
    livre = np.empty((horizonte * estados, estados))
    influencia = np.zeros((horizonte * estados, horizonte_controle * entradas))
    transicao = np.eye(estados)
    resposta = np.zeros((estados, horizonte_controle * entradas))
    for passo in range(horizonte):
        transicao = A @ transicao
        resposta = A @ resposta
        indice = min(passo, horizonte_controle - 1) * entradas
        resposta[:, indice:indice + entradas] += B
        faixa = slice(passo * estados, (passo + 1) * estados)
        livre[faixa] = transicao
        influencia[faixa] = resposta
    return livre, influencia


def simular_caso(referencias, perturbacao, horizonte=15, peso_variacao=1.0, *,
                 coeficiente_termico=COEFICIENTE_TERMICO_LEGADO,
                 coeficiente_planta=None, estado_inicial=None):
    """Compara MPC reativo e antecipativo em uma planta não linear.

    O coeficiente de projeto e o da planta podem diferir para estudar mismatch.
    Quando se seleciona outro coeficiente, o estado inicial padrão é o equilíbrio
    da planta; o ensaio legado mantém a condição inicial histórica.
    """
    if coeficiente_planta is None:
        coeficiente_planta = coeficiente_termico
    for coef in (coeficiente_termico, coeficiente_planta):
        if not np.isfinite(coef) or coef <= 0:
            raise ValueError("O coeficiente térmico deve ser positivo e finito.")
    if estado_inicial is None:
        estado_inicial = (CONDICAO_INICIAL if coeficiente_planta == COEFICIENTE_TERMICO_LEGADO
                          else modelo_discreto(coeficiente_termico=coeficiente_planta)[0])
    estado_inicial = np.asarray(estado_inicial, dtype=float)
    if estado_inicial.shape != (2,) or not np.all(np.isfinite(estado_inicial)) or estado_inicial[0] <= 0:
        raise ValueError("Informe nível positivo e temperatura inicial finita.")
    referencias = np.asarray(referencias, dtype=float)
    perturbacao = np.asarray(perturbacao, dtype=float)
    if referencias.ndim != 2 or referencias.shape[1] != 2 or len(referencias) < 2:
        raise ValueError("Informe referências de nível e temperatura para pelo menos dois instantes.")
    if perturbacao.shape != (len(referencias),):
        raise ValueError("Informe uma temperatura de entrada para cada instante.")
    if not all(np.all(np.isfinite(sinal)) for sinal in (referencias, perturbacao, peso_variacao)):
        raise ValueError("Os parâmetros e sinais precisam ter valores finitos.")
    if not 2 <= horizonte <= 100 or peso_variacao <= 0:
        raise ValueError("Use horizonte de 2 a 100 amostras e peso de variação positivo.")

    equilibrio, _, _, A, B = modelo_discreto(coeficiente_termico=coeficiente_termico)
    U_nominal = ENTRADAS_NOMINAIS[[0, 2]]
    livre, efeito_controle = montar_previsao(A, B[:, [0, 2]], horizonte, 2)
    _, efeito_perturbacao = montar_previsao(A, B[:, [1]], horizonte, 1)
    efeito_perturbacao = efeito_perturbacao[:, 0]
    # A primeira linha penaliza u[0] - u anterior. A segunda penaliza u[1] - u[0].
    variacao = np.eye(4)
    variacao[2:, :2] = -np.eye(2)
    peso_saida = 100.0
    escala_variacao = np.sqrt(peso_variacao)
    matriz = np.vstack((peso_saida * efeito_controle, escala_variacao * variacao))
    inversa = np.linalg.pinv(matriz)
    inferiores = np.tile(LIMITES_INFERIORES - U_nominal, 2)
    superiores = np.tile(LIMITES_SUPERIORES - U_nominal, 2)

    resultados = {}
    for modo in ("reativo", "antecipativo"):
        estado = estado_inicial.copy()
        comando = U_nominal.copy()
        estados = [estado.copy()]
        comandos = []
        for alvo, temperatura_entrada in zip(referencias[:-1], perturbacao[:-1]):
            # Só o MPC antecipativo conhece a medição corrente de Ti.
            # Sua previsão mantém essa medição constante no horizonte.
            desvio = temperatura_entrada - ENTRADAS_NOMINAIS[1] if modo == "antecipativo" else 0.0
            previsao_livre = livre @ (estado - equilibrio) + efeito_perturbacao * desvio
            alvo_comando = np.r_[comando - U_nominal, np.zeros(2)]
            alvo_otimizacao = np.r_[peso_saida * (np.tile(alvo - equilibrio, horizonte) - previsao_livre),
                                  escala_variacao * alvo_comando]
            plano = inversa @ alvo_otimizacao
            if np.any(plano < inferiores) or np.any(plano > superiores):
                ajuste = lsq_linear(matriz, alvo_otimizacao, bounds=(inferiores, superiores))
                if not ajuste.success:
                    raise RuntimeError(f"A otimização do MPC falhou no modo {modo}: {ajuste.message}")
                plano = ajuste.x
            comando = plano[:2] + U_nominal
            comandos.append(comando.copy())
            entradas = np.array([comando[0], temperatura_entrada, comando[1]])
            resposta = solve_ivp(lambda tempo, x: balancos(x, entradas, coeficiente_termico=coeficiente_planta), (0, PERIODO),
                                 estado, t_eval=[PERIODO], rtol=1e-9, atol=1e-10)
            if not resposta.success:
                raise RuntimeError(f"A integração do tanque falhou no modo {modo}: {resposta.message}")
            estado = resposta.y[:, -1]
            estados.append(estado)
        # O comando final é repetido para exibir uma série de mesma dimensão que o tempo.
        resultados[modo] = (np.asarray(estados), np.asarray(comandos + [comandos[-1]]))
    return resultados


def viabilidade_estacionaria(nivel, temperatura, temperatura_entrada, *,
                            coeficiente_termico=CALOR_LATENTE_AGUA_100C):
    """Calcula comandos estacionários e verifica os limites dos atuadores.

    Nível em m, temperaturas em °C, alimentação em m³/min, vapor em kg/min.
    A análise é estacionária: não garante viabilidade dinâmica nem estabilidade.
    """
    if not np.all(np.isfinite([nivel, temperatura, temperatura_entrada, coeficiente_termico])):
        raise ValueError("Os parâmetros devem ser finitos.")
    if nivel <= 0 or coeficiente_termico <= 0:
        raise ValueError("Nível e coeficiente térmico devem ser positivos.")
    vazao = VALVULA * np.sqrt(nivel)
    vapor = DENSIDADE * vazao * CALOR_ESPECIFICO * (temperatura - temperatura_entrada) / coeficiente_termico
    comandos = np.array([vazao, vapor])
    viavel = bool(np.all(comandos >= LIMITES_INFERIORES) and np.all(comandos <= LIMITES_SUPERIORES))
    return comandos, viavel
