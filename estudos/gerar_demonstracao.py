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
    gerar_previa()


def gerar_previa():
    from PIL import Image, ImageDraw, ImageFont

    with (DESTINO / "tanque-mpc.csv").open(encoding="utf-8-sig", newline="") as arquivo:
        leitor = csv.reader(arquivo)
        next(leitor)
        linhas = [linha for linha in leitor if 78 <= float(linha[0]) <= 92]

    imagem = Image.new("RGBA", (900, 300))
    pincel = ImageDraw.Draw(imagem)
    fonte = ImageFont.load_default(size=23)

    def x(tempo):
        return 65 + (float(tempo) - 78) / 14 * 810

    def y(temperatura):
        return 250 - (float(temperatura) - 58) / 5 * 220

    for temperatura in (58, 60, 62):
        altura = y(temperatura)
        pincel.line([(65, altura), (875, altura)], fill="#c8d6e2", width=2)
        pincel.text((51, altura), str(temperatura), font=fonte, fill="#476078", anchor="rm")
    for tempo in (78, 80, 84, 88, 92):
        pincel.text((x(tempo), 268), str(tempo), font=fonte, fill="#476078", anchor="mt")
    altura = y(linhas[0][1])
    for esquerda in range(65, 875, 18):
        pincel.line([(esquerda, altura), (min(esquerda + 10, 875), altura)], fill="#52616e", width=3)
    for coluna, cor in ((4, "#965718"), (8, "#1b4e86")):
        pincel.line([(x(linha[0]), y(linha[coluna])) for linha in linhas], fill=cor, width=5, joint="curve")
    imagem.save(RAIZ / "docs/marca/previa-mpc.png", optimize=True)


if __name__ == "__main__":
    main()
