"""Prepara exemplos reais para a vitrine estática do CntrlBench."""

import csv
import json
from pathlib import Path
import sys

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ/"toolbox-controle"))

from mpc.interface import simular_mpc
from projeto import montar_projeto, salvar_projeto

DESTINO = RAIZ/"docs/downloads/exemplos"
AMOSTRAS = {
    "matrizes": ("% Produto de uma matriz por um vetor\n"
                 "A = [1 2; 3 4];\nb = [2; 1];\ny = A*b;\nsaida = y(2);\n"),
    "modelo": ("% Planta de primeira ordem\n"
               "numerador = [2];\ndenominador = [4 1];\nplanta = tf(numerador, denominador);\n"),
}
DIAGRAMA = {
    "blocos": [
        {"id": "b1", "tipo": "referencia", "x": 20, "y": 120, "nome": "Referência"},
        {"id": "b2", "tipo": "soma", "x": 185, "y": 120, "nome": "Erro r − y"},
        {"id": "b3", "tipo": "controlador", "x": 365, "y": 120, "nome": "Controlador"},
        {"id": "b4", "tipo": "planta", "x": 590, "y": 120, "nome": "Planta"},
        {"id": "b5", "tipo": "sensor", "x": 365, "y": 266, "nome": "Sensor"},
    ],
    "conexoes": [
        {"de": "b1", "para": "b2", "nome": "r"},
        {"de": "b2", "para": "b3", "nome": "e"},
        {"de": "b3", "para": "b4", "nome": "u"},
        {"de": "b4", "para": "b5", "nome": "y"},
        {"de": "b5", "para": "b2", "nome": "−"},
    ],
}


def main():
    DESTINO.mkdir(parents=True, exist_ok=True)
    for nome, fonte in AMOSTRAS.items():
        arquivo = f"{nome}.m"
        dados = fonte.encode("utf-8")
        relatorio, programas = montar_projeto(arquivo, dados)
        if len(programas) != 1:
            raise RuntimeError(f"A amostra {nome} não gerou código Python.")
        (DESTINO/arquivo).write_bytes(dados)
        (DESTINO/f"{nome}.txt").write_bytes(next(iter(programas.values())).encode("utf-8"))
        pacote = DESTINO/f"{nome}-python.zip"
        pacote.unlink(missing_ok=True)
        salvar_projeto(pacote, relatorio, programas)
    ensaio = simular_mpc()
    with (DESTINO/"tanque-mpc.csv").open("w", encoding="utf-8-sig", newline="") as arquivo:
        gravar = csv.writer(arquivo)
        gravar.writerow(["Tempo (min)", *(
            f"{serie['nome']} ({serie['unidade']})" for serie in ensaio["series"]
        )])
        gravar.writerows(zip(ensaio["tempo"], *(serie["valores"] for serie in ensaio["series"])))
    (DESTINO/"malha-fechada.json").write_text(
        json.dumps(DIAGRAMA, ensure_ascii=False, indent=2)+"\n", encoding="utf-8", newline="\n",
    )


if __name__ == "__main__":
    main()
