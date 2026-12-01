"""Ensaio reproduzível de um tanque térmico linearizado em torno de 30 °C."""
import argparse
import csv
from pathlib import Path

import numpy as np

if __package__:
    from .mpc import calcular_mpc
else:
    from mpc import calcular_mpc


def simular_tanque():
    """Retorna tempo, temperatura, referência e fração de potência aplicada."""
    periodo = 1.0
    constante_tempo = 12.0
    ganho_termico = 18.0
    polo = np.exp(-periodo / constante_tempo)
    A = np.array([[polo]])
    B = np.array([ganho_termico * (1 - polo)])
    C = np.array([1.0])
    nominal = 30.0
    referencia = 40.0
    estado = np.array([0.0])
    comando = 0.0
    linhas = []
    for passo in range(60):
        plano, _ = calcular_mpc(
            A, B, C, estado, np.full(15, referencia - nominal),
            comando, (0.0, 1.0), peso_variacao=3.0,
        )
        # Aplica só o primeiro comando e repete o cálculo com a nova medição.
        comando = plano[0]
        linhas.append((passo * periodo, nominal + estado[0], referencia, comando))
        estado = A @ estado + B * comando
    return linhas


if __name__ == "__main__":
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("--csv", type=Path, help="Caminho para exportar os sinais.")
    opcoes = argumentos.parse_args()
    linhas = simular_tanque()
    print(f"Temperatura final: {linhas[-1][1]:.3f} °C")
    print(f"Pico de acionamento: {max(linha[3] for linha in linhas):.3f}")
    if opcoes.csv:
        with opcoes.csv.open("w", encoding="utf-8", newline="") as arquivo:
            gravador = csv.writer(arquivo)
            gravador.writerow(("tempo_s", "temperatura_c", "referencia_c", "fracao_potencia"))
            gravador.writerows(linhas)
