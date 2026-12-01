"""Modelo não linear de um tanque cônico e linearização em torno do equilíbrio."""

import numpy as np
from scipy.integrate import solve_ivp


def simular_tanque_conico(parametros):
    def numero(nome, padrao, minimo, maximo):
        valor = parametros.get(nome, padrao)
        if not minimo <= valor <= maximo:
            raise ValueError(f"Use {nome} entre {minimo} e {maximo}.")
        return valor

    altura = numero("altura", 4, .2, 20)
    raio = numero("raio", 1.4, .1, 10)
    coeficiente = numero("coeficiente", 1, .01, 10)
    nivel = numero("nivel", 1.5, .05, 18)
    carga = numero("variacao", .15, -4, 4)
    if not nivel < altura:
        raise ValueError("O nível inicial deve ficar abaixo da altura do tanque.")
    vazao = coeficiente * np.sqrt(nivel)
    if not 0 < vazao + carga < coeficiente * np.sqrt(altura):
        raise ValueError("A vazão após o degrau deve produzir um nível de equilíbrio dentro do tanque.")
    fator_area = np.pi * (raio / altura) ** 2
    area = fator_area * nivel**2
    a = -coeficiente / (2 * np.sqrt(nivel) * area)
    b = 1 / area
    constante = -1 / a
    tempo = np.linspace(0, 6 * constante, 241)

    # Integra o volume para preservar o balanço dV/dt = Qin - Qout.
    volume_inicial = fator_area * nivel**3 / 3

    def balanco(_, volume):
        nivel_atual = np.cbrt(3 * max(volume[0], 0) / fator_area)
        return [vazao + carga - coeficiente * np.sqrt(nivel_atual)]

    ensaio = solve_ivp(balanco, [0, tempo[-1]], [volume_inicial],
                       t_eval=tempo, rtol=1e-8, atol=1e-10)
    if not ensaio.success:
        raise RuntimeError("O integrador não concluiu o cálculo do balanço.")
    nao_linear = np.cbrt(3 * ensaio.y[0] / fator_area)
    linear = nivel - (b * carga / a) * (-np.expm1(a * tempo))
    novo_equilibrio = ((vazao + carga) / coeficiente) ** 2
    return {
        "titulo": "Tanque cônico · balanço e modelo linear",
        "resumo": "Parametrize a geometria e compare a resposta do balanço de volume com a aproximação local.",
        "tempo": tempo.tolist(),
        "series": [
            {"nome": "Balanço não linear", "unidade": "m", "valores": nao_linear.tolist()},
            {"nome": "Modelo linear local", "unidade": "m", "valores": linear.tolist()},
        ],
        "metricas": [
            {"nome": "Constante de tempo linear", "valor": float(constante), "unidade": "s"},
            {"nome": "Novo nível de equilíbrio exato", "valor": float(novo_equilibrio), "unidade": "m"},
            {"nome": "Maior diferença entre modelos no ensaio", "valor": float(np.max(np.abs(linear - nao_linear))), "unidade": "m"},
        ],
        "explicacao": ("Balanço dV/dt = Qin − k√L e área π(RL/H)². "
                       "A linearização considera pequenas variações no entorno do nível inicial. "
                       "As entradas estão em unidades SI e os parâmetros são editáveis. "
                       "A ligação a medições e a calibração da planta real são necessárias para um gêmeo digital."),
    }
