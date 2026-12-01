"""Conversão do ensaio tanque_aquecido_LQR.m da disciplina ENGF96."""
import argparse
import csv
from pathlib import Path

import numpy as np
from scipy.linalg import solve_discrete_are
from scipy.signal import cont2discrete

if __package__:
    from .tanque_disciplina import (
        AREA, CALOR_ESPECIFICO, CALOR_VAPORIZACAO, CONDICAO_INICIAL,
        DENSIDADE, ENTRADAS_NOMINAIS, PERIODO, VALVULA,
    )
else:
    from tanque_disciplina import (
        AREA, CALOR_ESPECIFICO, CALOR_VAPORIZACAO, CONDICAO_INICIAL,
        DENSIDADE, ENTRADAS_NOMINAIS, PERIODO, VALVULA,
    )


def jacobianas_lqr():
    """Calcula as derivadas no ponto arredondado especificado pelo script MATLAB."""
    nivel, temperatura = CONDICAO_INICIAL
    vazao, temperatura_entrada, vapor = ENTRADAS_NOMINAIS
    volume = AREA * nivel
    termo_calor = CALOR_VAPORIZACAO / (DENSIDADE * CALOR_ESPECIFICO)
    saldo_termico = vazao * (temperatura_entrada - temperatura) + vapor * termo_calor

    # O ponto arredondado mantém um pequeno saldo térmico, preservado na Jacobiana.
    A = np.array([
        [-VALVULA / (2 * AREA * np.sqrt(nivel)), 0],
        [-saldo_termico / (volume * nivel), -vazao / volume],
    ])
    B = np.array([
        [1 / AREA, 0, 0],
        [(temperatura_entrada - temperatura) / volume, vazao / volume, termo_calor / volume],
    ])
    return A, B


def calcular_lqr():
    """Discretiza por ZOH e calcula o regulador com os pesos do caso original."""
    A, B = jacobianas_lqr()
    Ad, Bd, _, _, _ = cont2discrete((A, B, np.eye(2), np.zeros((2, 3))), PERIODO)
    Q = np.eye(2)
    R = np.eye(3)
    P = solve_discrete_are(Ad, Bd, Q, R)
    K = np.linalg.solve(R + Bd.T @ P @ Bd, Bd.T @ P @ Ad)
    polos = np.linalg.eigvals(Ad - Bd @ K)
    return Ad, Bd, Q, R, P, K, polos


def simular_lqr_disciplina(parametros=None):
    """Apresenta o regulador LQR discreto e os sinais da simulação do script original."""
    parametros = parametros or {}
    nivel_inicial = float(parametros.get("nivel_inicial", 3))
    temperatura_inicial = float(parametros.get("temperatura_inicial", 30))
    duracao = float(parametros.get("duracao", 5))
    if not np.all(np.isfinite([nivel_inicial, temperatura_inicial, duracao])):
        raise ValueError("Informe valores iniciais e duração finitos.")
    passos = round(duracao / PERIODO)
    if nivel_inicial <= 0 or not 1 <= passos <= 4000 or not np.isclose(passos * PERIODO, duracao):
        raise ValueError("Use nível positivo e duração entre 0,1 e 400 min em múltiplos de 0,1 min.")

    Ad, Bd, Q, R, _, K, polos = calcular_lqr()
    malha_fechada = Ad - Bd @ K
    estado = np.array([nivel_inicial, temperatura_inicial]) - CONDICAO_INICIAL
    estados = np.empty((passos, 2))
    comandos = np.empty((passos, 3))
    custos = np.empty(passos)
    for passo in range(passos):
        # O MATLAB primeiro avança x. Depois registra u e V calculados no novo x.
        estado = malha_fechada @ estado
        comando = -K @ estado
        estados[passo] = estado + CONDICAO_INICIAL
        comandos[passo] = comando + ENTRADAS_NOMINAIS
        custos[passo] = estado.T @ Q @ estado + comando.T @ R @ comando

    tempo = np.arange(1, passos + 1) * PERIODO
    series = [
        {"nome": nome, "valores": sinal.tolist(), "unidade": unidade}
        for nome, sinal, unidade in (
            ("Nível", estados[:, 0], "m"), ("Temperatura do vaso", estados[:, 1], "°C"),
            ("Vazão de alimentação", comandos[:, 0], "m³/min"),
            ("Temperatura de alimentação", comandos[:, 1], "°C"),
            ("Vazão de vapor", comandos[:, 2], "kg/min"), ("Custo por amostra", custos, "—"),
        )
    ]
    return {
        "titulo": "LQR discreto no tanque aquecido da ENGF96",
        "resumo": "Regulação de nível e temperatura com a dinâmica linearizada e três entradas manipuladas.",
        "tempo": tempo.tolist(),
        "unidade_tempo": "min",
        "series": series,
        "metricas": [
            {"nome": "Maior módulo dos polos em malha fechada", "valor": float(max(abs(polos))), "unidade": "—"},
            {"nome": "Nível final", "valor": float(estados[-1, 0]), "unidade": "m"},
            {"nome": "Temperatura final", "valor": float(estados[-1, 1]), "unidade": "°C"},
            {"nome": "Soma do custo nas amostras registradas", "valor": float(custos.sum()), "unidade": "—"},
        ],
        "explicacao": (
            "Conversão de tanque_aquecido_LQR.m. Preserva Jacobianas no ponto arredondado, "
            "pesos unitários e ordem de cálculo das amostras. O custo usa desvios do ponto nominal. "
            "As três entradas são atuadas, inclusive a temperatura de alimentação. "
            "Este regulador didático atua sem limites e opera no modelo linearizado."
        ),
    }


if __name__ == "__main__":
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("--csv", type=Path, help="Exporta estados, comandos e custo por amostra.")
    opcoes = argumentos.parse_args()
    resultado = simular_lqr_disciplina()
    for metrica in resultado["metricas"]:
        print(f"{metrica['nome']}: {metrica['valor']:.6g} {metrica['unidade']}")
    if opcoes.csv:
        with opcoes.csv.open("w", encoding="utf-8", newline="") as arquivo:
            gravador = csv.writer(arquivo)
            gravador.writerow(["tempo_min"] + [s["nome"] for s in resultado["series"]])
            gravador.writerows(zip(resultado["tempo"], *(s["valores"] for s in resultado["series"])))
