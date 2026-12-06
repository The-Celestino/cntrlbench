"""Monta o ZIP público com os arquivos versionados do aplicativo."""

from io import BytesIO
from pathlib import Path
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile


RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "docs/downloads/Toolbox-Controle-Avancado.zip"
ENTRADA = RAIZ / "estudos/distribuicao-windows"


def main():
    nomes = check_output(["git", "ls-files", "-z", "--", "toolbox-controle/"], cwd=RAIZ)
    arquivos = sorted(nome for nome in nomes.decode("utf-8").split("\0") if nome)

    memoria = BytesIO()
    with ZipFile(memoria, "w", ZIP_DEFLATED) as pacote:
        for arquivo in sorted(ENTRADA.iterdir()):
            if arquivo.is_file():
                pacote.writestr(arquivo.name, arquivo.read_bytes())
        for nome in arquivos:
            pacote.writestr(nome, (RAIZ / nome).read_bytes())
    with ZipFile(memoria) as pacote:
        quebrado = pacote.testzip()
        if quebrado:
            raise ValueError(f"Falha de integridade em {quebrado}.")

    DESTINO.write_bytes(memoria.getvalue())
    print(f"{DESTINO.relative_to(RAIZ)}: {len(pacote.namelist())} arquivos.")


if __name__ == "__main__":
    main()
