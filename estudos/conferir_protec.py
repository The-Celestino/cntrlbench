"""Confere os portes da PROTEC contra a tradução automática das duas fontes de aula."""

import argparse
from hashlib import sha256
from pathlib import Path, PurePosixPath
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "toolbox-controle"))
from conversor import traduzir
from inventario import decodificar, inspecionar
from plantas_protec import (
    ENTRADAS_REATOR, ENTRADAS_TROCADOR, derivadas_reator, derivadas_trocador,
    equilibrio_reator, equilibrio_trocador,
)


FONTES = {
    "CSTR_sedo.m": ("c5fb98bc7e09512925f8b44c81855a40337d7630875b47071bc54baf87158138",
                   derivadas_reator, equilibrio_reator, ENTRADAS_REATOR),
    "TROCADOR_sedo.m": ("e80eb0da041facaebbc0d33526f0f48756f694df6d60d8e34859f3d54d152d78",
                       derivadas_trocador, equilibrio_trocador, ENTRADAS_TROCADOR),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("acervo", type=Path, help="ZIP original que contém os arquivos da PROTEC")
    args = parser.parse_args()
    encontrados = {}

    def localizar(caminho, conteudo):
        nome = PurePosixPath(caminho).name
        if nome in FONTES and sha256(conteudo).hexdigest() == FONTES[nome][0]:
            encontrados[nome] = decodificar(conteudo)

    inspecionar(args.acervo.name, args.acervo.read_bytes(), ao_ler_item=localizar)
    faltantes = set(FONTES) - set(encontrados)
    if faltantes:
        parser.exit(1, "Fontes originais não localizadas. Confira o arquivo e o leitor RAR: "
                    + ", ".join(sorted(faltantes)) + "\n")

    for nome, (_, derivadas, equilibrio, entradas) in FONTES.items():
        codigo, pendencias, _ = traduzir(encontrados[nome])
        if codigo is None:
            parser.exit(1, f"A tradução de {nome} não foi gerada: {pendencias}\n")
        escopo = {}
        exec(compile(codigo, nome + ".py", "exec"), escopo)
        referencia = escopo[PurePosixPath(nome).stem]
        maior = 0.0
        for fator in (0.95, 1.0, 1.05):
            estado = fator * equilibrio()
            esperado = derivadas(estado, entradas)
            obtido = referencia(0, estado[:, None], np.asarray(entradas)[:, None], 1, np.zeros((190, 1)))
            np.testing.assert_allclose(np.ravel(obtido), esperado, rtol=1e-12, atol=1e-12)
            maior = max(maior, np.max(np.abs(np.ravel(obtido) - esperado)))
        print(f"{nome}: {len(estado)} derivadas × 3 estados. Maior diferença absoluta: {maior:.3e}")


if __name__ == "__main__":
    main()
