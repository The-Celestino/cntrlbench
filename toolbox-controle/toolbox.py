"""Entrada local para inventariar e converter projetos MATLAB."""

import argparse
import json
from pathlib import Path
import sys

from conversor import converter_inicializacao
from inventario import LIMITE_ARQUIVO, decodificar, inspecionar
from projeto import montar_projeto, salvar_projeto


def principal():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("acao", choices=("inventariar", "converter", "projeto"))
    parser.add_argument("arquivo", type=Path)
    parser.add_argument("--saida", type=Path, help="ZIP novo para código, dependências e diagnóstico")
    argumentos = parser.parse_args()
    try:
        with argumentos.arquivo.open("rb") as origem:
            dados = origem.read(LIMITE_ARQUIVO + 1)
    except OSError as erro:
        parser.exit(2, f"Falha ao ler o arquivo: {erro.strerror}\n")
    nome = argumentos.arquivo.name
    if argumentos.acao == "inventariar":
        print(json.dumps(inspecionar(nome, dados), ensure_ascii=False, indent=2))
        return 0
    if argumentos.acao == "projeto":
        if argumentos.saida is None:
            parser.error("A ação projeto requer --saida CAMINHO.zip.")
        relatorio, programas = montar_projeto(nome, dados)
        try:
            salvar_projeto(argumentos.saida, relatorio, programas)
        except OSError as erro:
            parser.exit(2, f"Falha ao salvar o projeto: {erro.strerror}\n")
        print(f"{len(programas)} arquivo(s) Python gerado(s). Relatório no ZIP: {argumentos.saida}")
        return 0 if programas else 1
    if argumentos.arquivo.suffix.lower() != ".m" or len(dados) > LIMITE_ARQUIVO:
        parser.exit(2, "A conversão avulsa aceita arquivos .m de até 32 MiB.\n")
    codigo, pendencias = converter_inicializacao(decodificar(dados))
    if pendencias:
        print(json.dumps(pendencias, ensure_ascii=False, indent=2))
        return 1
    print(codigo, end="")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    raise SystemExit(principal())
