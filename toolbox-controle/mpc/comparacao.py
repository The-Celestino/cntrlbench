"""Ensaios lineares e não lineares no tanque aquecido da disciplina."""

import numpy as np
from scipy.integrate import solve_ivp
from scipy.linalg import solve_discrete_are
from scipy.optimize import lsq_linear

from .tanque_disciplina import (
    ENTRADAS_NOMINAIS, LIMITES_INFERIORES, LIMITES_SUPERIORES, PERIODO,
    balancos, modelo_discreto,
)


ESCALA_ESTADO = np.array([0.5, 5.0])
ESCALA_COMANDO = np.array([10.0, 20.0])
ESCALA_ALIMENTACAO = 5.0
COMANDO_NOMINAL = ENTRADAS_NOMINAIS[[0, 2]]
MINIMO = (LIMITES_INFERIORES - COMANDO_NOMINAL) / ESCALA_COMANDO
MAXIMO = (LIMITES_SUPERIORES - COMANDO_NOMINAL) / ESCALA_COMANDO


def _valor(parametros, nome, padrao, minimo, maximo, inteiro=False):
    try:
        valor = float(parametros.get(nome, padrao))
    except (ValueError, TypeError) as erro:
        raise ValueError(f"Informe um valor numérico para {nome}.") from erro
    if not minimo <= valor <= maximo or (inteiro and not valor.is_integer()):
        tipo = "um inteiro" if inteiro else "um valor"
        raise ValueError(f"Use {tipo} de {minimo:g} a {maximo:g} para {nome}.")
    return int(valor) if inteiro else valor


def _ganho(a, b, q, r):
    p = solve_discrete_are(a, b, q, r)
    return np.linalg.solve(r + b.T @ p @ b, b.T @ p @ a)


def _controlador_quadratico(estrategia, a, b):
    r = 0.3 * np.eye(2)
    if estrategia == "lqr":
        ganho = _ganho(a, b, np.eye(2), r)
        sensibilidade_integral = None
    else:
        aumentado = np.block([[a, np.zeros((2, 2))], [-PERIODO * np.eye(2), np.eye(2)]])
        entrada = np.vstack((b, np.zeros((2, 2))))
        ganho = _ganho(aumentado, entrada, np.diag([1., 1., .35, .35]), r)
        sensibilidade_integral = -ganho[:, 2:]

    def calcular(medicao, alvo, integral, comando_anterior, alimentacao_anterior, alimentacao):
        estado = medicao if estrategia == "lqr" else np.r_[medicao, integral]
        pedido = -ganho @ estado
        return np.clip(pedido, MINIMO, MAXIMO)

    return calcular, sensibilidade_integral


def _controlador_preditivo(a, b, d, horizonte, peso_variacao):
    """Prediz [x, u anterior, integral do erro, alimentação anterior]."""
    sistema = np.zeros((7, 7))
    sistema[:2, :2], sistema[:2, 2:4], sistema[:2, 6] = a, b, d
    sistema[2:4, 2:4] = np.eye(2)
    sistema[4:6, :2], sistema[4:6, 4:6] = -PERIODO * np.eye(2), np.eye(2)
    sistema[6, 6] = 1
    comando = np.vstack((b, np.eye(2), np.zeros((3, 2))))
    delta_d = np.r_[d, np.zeros(4), 1.]
    referencia = np.vstack((np.zeros((4, 2)), PERIODO * np.eye(2), np.zeros((1, 2))))
    # O horizonte de controle usa dois incrementos. Depois, Δu = 0.
    livre = np.empty((horizonte * 4, 7))
    efeito_incremento = np.empty((horizonte * 4, 4))
    efeito_delta_d = np.empty(horizonte * 4)
    efeito_referencia = np.empty((horizonte * 4, 2))
    selecao = [0, 1, 4, 5]
    potencia = np.eye(7)
    influencia = np.zeros((7, 4))
    passo_d = delta_d
    soma_referencia = np.zeros((7, 2))
    for k in range(horizonte):
        potencia = sistema @ potencia
        influencia = sistema @ influencia
        if k < 2:
            influencia[:, 2*k:2*k+2] += comando
        soma_referencia = sistema @ soma_referencia + referencia
        linhas = slice(4*k, 4*k+4)
        livre[linhas] = potencia[selecao]
        efeito_incremento[linhas] = influencia[selecao]
        efeito_delta_d[linhas] = passo_d[selecao]
        efeito_referencia[linhas] = soma_referencia[selecao]
        passo_d = sistema @ passo_d

    # Troca de variável apenas no otimizador: v = [u0, u1] recebe limites físicos
    # em caixa. Os incrementos no preditor e no custo são [u0 - u_anterior, u1 - u0].
    diferenca = np.block([[np.eye(2), np.zeros((2, 2))], [-np.eye(2), np.eye(2)]])
    pesos = np.tile([1., 1., .35, .35], horizonte)
    raiz_r = np.sqrt(peso_variacao)
    matriz = np.vstack((pesos[:, None] * (efeito_incremento @ diferenca), raiz_r * diferenca))
    inversa = np.linalg.pinv(matriz)
    sensibilidade_integral = -inversa[:2, :horizonte * 4] @ (pesos[:, None] * livre[:, 4:6])
    inferiores, superiores = np.tile(MINIMO, 2), np.tile(MAXIMO, 2)

    def calcular(medicao, alvo, integral, comando_anterior, alimentacao_anterior, alimentacao):
        estado = np.r_[medicao, comando_anterior, integral, alimentacao_anterior]
        base_incremento = np.r_[comando_anterior, np.zeros(2)]
        previsao = (
            livre @ estado + efeito_delta_d * (alimentacao - alimentacao_anterior)
            + efeito_referencia @ alvo - efeito_incremento @ base_incremento
        )
        objetivo = np.tile(np.r_[alvo, np.zeros(2)], horizonte)
        alvo_otimizacao = np.r_[pesos * (objetivo - previsao), raiz_r * base_incremento]
        livre_plano = inversa @ alvo_otimizacao
        if np.all((livre_plano >= inferiores) & (livre_plano <= superiores)):
            return livre_plano[:2]
        limitado = lsq_linear(matriz, alvo_otimizacao, bounds=(inferiores, superiores))
        if not limitado.success:
            raise ValueError("O MPC não encontrou um plano dentro dos limites do ensaio.")
        return limitado.x[:2]

    return calcular, sensibilidade_integral


def _integrar_limitado(integral, erro, comando, sensibilidade):
    """Ajusta a integral apenas nas direções que empurram um atuador para fora dos limites."""
    incremento = PERIODO * erro
    efeito = sensibilidade @ incremento
    tolerancia = 1e-8
    impede = ((comando <= MINIMO + tolerancia) & (efeito < 0)
              | (comando >= MAXIMO - tolerancia) & (efeito > 0))
    if np.any(impede):
        efeito[impede] = 0.
        incremento = np.linalg.solve(sensibilidade, efeito)
    return integral + incremento


def _trajetoria(calcular, a, b, d, equilibrio, inicio, alvo, alimentacao, ruido, sensibilidade_integral, nao_linear):
    estado = inicio.copy()
    comando = np.zeros(2)
    integral = np.zeros(2)
    alimentacao_anterior = 0.
    estados, comandos, integrais = [estado.copy()], [], [integral.copy()]
    for k in range(len(alvo) - 1):
        medicao = (estado + ruido[k] - equilibrio) / ESCALA_ESTADO
        comando = calcular(
            medicao, alvo[k], integral, comando, alimentacao_anterior, alimentacao[k],
        )
        fisico = COMANDO_NOMINAL + ESCALA_COMANDO * comando
        comandos.append(fisico)
        if sensibilidade_integral is not None:
            integral = _integrar_limitado(integral, alvo[k] - medicao, comando, sensibilidade_integral)
        integrais.append(integral.copy())
        if nao_linear:
            entradas = [fisico[0], ENTRADAS_NOMINAIS[1] + ESCALA_ALIMENTACAO * alimentacao[k], fisico[1]]
            resposta = solve_ivp(lambda _, x: balancos(x, entradas), (0, PERIODO), estado,
                                 t_eval=[PERIODO], rtol=1e-8, atol=1e-10)
            if not resposta.success:
                raise ValueError("A integração da planta não linear do tanque não convergiu.")
            estado = resposta.y[:, -1]
        else:
            desvios = (estado - equilibrio) / ESCALA_ESTADO
            estado = equilibrio + ESCALA_ESTADO * (a @ desvios + b @ comando + d * alimentacao[k])
        estados.append(estado.copy())
        alimentacao_anterior = alimentacao[k]
    return np.array(estados), np.array(comandos + [comandos[-1]]), np.array(integrais)


def simular_comparacao(estrategia, parametros=None):
    """Compara um mesmo controlador linearizado no tanque linear e no tanque não linear."""
    if estrategia not in {"lqr", "lqi", "mpc"}:
        raise ValueError("Escolha LQR, LQI ou MPC.")
    parametros = {} if parametros is None else parametros
    if not isinstance(parametros, dict):
        raise ValueError("Informe os parâmetros da comparação em um objeto.")
    equilibrio, _, _, ad, bd = modelo_discreto()
    a = ad * ESCALA_ESTADO[None, :] / ESCALA_ESTADO[:, None]
    b = bd[:, [0, 2]] * ESCALA_COMANDO[None, :] / ESCALA_ESTADO[:, None]
    d = bd[:, 1] * ESCALA_ALIMENTACAO / ESCALA_ESTADO
    duracao = _valor(parametros, "duracao", 10., 1., 40.)
    tempo = np.arange(round(duracao / PERIODO) + 1) * PERIODO
    inicial = np.array([
        _valor(parametros, "nivel_inicial", 2.5 if estrategia == "lqr" else equilibrio[0], 0.5, 5.),
        _valor(parametros, "temperatura_inicial", 43. if estrategia == "lqr" else equilibrio[1], 20., 70.),
    ])
    alvo = np.zeros((len(tempo), 2))
    if estrategia != "lqr":
        degrau = np.array([
            _valor(parametros, "degrau_nivel", .2, -.8, 1.2),
            _valor(parametros, "degrau_temperatura", 2., -10., 25.),
        ])
        alvo[tempo >= .2 * duracao] = degrau / ESCALA_ESTADO
    perturbacao = _valor(parametros, "perturbacao_c", 3., -15., 15.)
    alimentacao = (tempo >= .5 * duracao) * perturbacao / ESCALA_ALIMENTACAO
    desvios = [_valor(parametros, "ruido_nivel", .005, 0., .2),
               _valor(parametros, "ruido_temperatura", .05, 0., 2.)]
    semente = _valor(parametros, "semente", 96, 0, 2**32-1, inteiro=True)
    ruido = np.random.default_rng(semente).normal(0, desvios, (len(tempo), 2))
    if estrategia == "mpc":
        horizonte = _valor(parametros, "horizonte", 15, 2, 60, inteiro=True)
        peso = _valor(parametros, "peso_variacao", 1., .001, 100.)
        calcular, sensibilidade_integral = _controlador_preditivo(a, b, d, horizonte, peso)
    else:
        calcular, sensibilidade_integral = _controlador_quadratico(estrategia, a, b)

    def serie(nome, unidade, valores):
        if not np.isfinite(valores).all():
            raise ValueError(f"O ensaio gerou valores não finitos em {nome}.")
        return {"nome": nome, "unidade": unidade, "valores": valores.tolist()}

    alvo_fisico = equilibrio + ESCALA_ESTADO * alvo
    series = [
        serie("Referência de nível", "m", alvo_fisico[:, 0]),
        serie("Referência de temperatura", "°C", alvo_fisico[:, 1]),
        serie("Temperatura de alimentação", "°C", ENTRADAS_NOMINAIS[1] + alimentacao * ESCALA_ALIMENTACAO),
        serie("Ruído do medidor de nível", "m", ruido[:, 0]),
        serie("Ruído do termômetro", "°C", ruido[:, 1]),
    ]
    metricas = []
    for nao_linear, rotulo in ((False, "Planta linear"), (True, "Planta não linear")):
        estados, comandos, integrais = _trajetoria(
            calcular, a, b, d, equilibrio, inicial, alvo, alimentacao, ruido, sensibilidade_integral, nao_linear,
        )
        for k, (saida, referencia) in enumerate(zip(estados.T, alvo_fisico.T)):
            nome, unidade = (("Nível", "m"), ("Temperatura", "°C"))[k]
            series.append(serie(f"{nome} · {rotulo}", unidade, saida))
            erro = np.abs(saida - referencia)
            metricas.append({"nome": f"IAE de {nome.lower()} · {rotulo}", "unidade": f"{unidade}·min",
                             "valor": float(PERIODO * np.sum((erro[:-1] + erro[1:]) / 2))})
        for k, (nome, unidade) in enumerate((("Vazão de alimentação", "m³/min"), ("Vazão de vapor", "kg/min"))):
            series.append(serie(f"{nome} · {rotulo}", unidade, comandos[:, k]))
        if estrategia != "lqr":
            series.append(serie(f"Integral do erro de nível · {rotulo}", "m·min", integrais[:, 0] * ESCALA_ESTADO[0]))
            series.append(serie(f"Integral do erro de temperatura · {rotulo}", "°C·min", integrais[:, 1] * ESCALA_ESTADO[1]))
        saturado = np.any(np.isclose(comandos[:-1], LIMITES_INFERIORES, rtol=0, atol=1e-6)
                          | np.isclose(comandos[:-1], LIMITES_SUPERIORES, rtol=0, atol=1e-6), axis=1)
        metricas.append({"nome": f"Tempo com atuação no limite · {rotulo}", "unidade": "min",
                         "valor": float(PERIODO * np.count_nonzero(saturado))})
    return {
        "titulo": f"{estrategia.upper()} no tanque aquecido: comparação de plantas",
        "resumo": "Mesmo controlador, limites, perturbação térmica e ruído branco nos sensores.",
        "tempo": tempo.tolist(), "unidade_tempo": "min", "series": series, "metricas": metricas,
        "explicacao": (
            "Os modelos partem dos balanços da ENGF96 e do mesmo equilíbrio exato. As curvas de nível e "
            "temperatura mostram o estado físico. A mesma sequência de ruído entra apenas nas medições "
            f"(semente {semente}). A alimentação e o vapor são manipulados. A temperatura de alimentação "
            "muda a meio ensaio. "
            + ("O MPC usa o incremento medido nessa temperatura e estado aumentado com a integral do erro. "
               if estrategia == "mpc" else "")
            + ("A proteção integral considera os limites do comando aplicado e retém apenas a parcela "
               "que aumentaria a saturação. "
               if estrategia != "lqr" else "")
        ),
    }
