"""Monta o ZIP público com o aplicativo e o instalador oficial do Python."""

from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from subprocess import check_output
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile


RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "docs/downloads/Toolbox-Controle-Avancado.zip"
ENTRADA = RAIZ / "estudos/distribuicao-windows"


def instalador_python(arquivo_local=None):
    manifesto = RAIZ / "toolbox-controle/instalador-python.sha256"
    esperado, nome = manifesto.read_text(encoding="ascii").split()
    versao = nome.removeprefix("python-").removesuffix("-amd64.exe")
    if arquivo_local is not None:
        dados = arquivo_local.read_bytes()
    else:
        with urlopen(f"https://www.python.org/ftp/python/{versao}/{nome}", timeout=30) as resposta:
            dados = resposta.read()
    if sha256(dados).hexdigest() != esperado:
        raise ValueError(f"O SHA-256 do instalador {nome} diverge do manifesto.")
    return nome, dados


def main(arquivo_instalador=None):
    nome_instalador, dados_instalador = instalador_python(arquivo_instalador)
    nomes = check_output(["git", "ls-files", "-z", "--", "toolbox-controle/"], cwd=RAIZ)
    arquivos = sorted(nome for nome in nomes.decode("utf-8").split("\0") if nome)

    memoria = BytesIO()
    with ZipFile(memoria, "w", ZIP_DEFLATED) as pacote:
        for arquivo in sorted(ENTRADA.iterdir()):
            if arquivo.is_file():
                pacote.writestr(arquivo.name, arquivo.read_bytes())
        for nome in arquivos:
            pacote.writestr(nome, (RAIZ / nome).read_bytes())
        pacote.writestr(f"instaladores/{nome_instalador}", dados_instalador)
    with ZipFile(memoria) as pacote:
        quebrado = pacote.testzip()
        if quebrado:
            raise ValueError(f"Falha de integridade em {quebrado}.")

    DESTINO.write_bytes(memoria.getvalue())
    print(f"{DESTINO.relative_to(RAIZ)}: {len(pacote.namelist())} arquivos.")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--instalador", type=Path,
                        help="Usa uma cópia local do instalador oficial, conferida pelo manifesto SHA-256.")
    main(parser.parse_args().instalador)
