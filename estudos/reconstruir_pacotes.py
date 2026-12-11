"""Reconstrói as distribuições sem modificar os notebooks publicados."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
from tempfile import TemporaryDirectory
from empacotar_toolbox import main as empacotar_windows
import argparse

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "docs/downloads/notebooks"
LOCAL = ROOT / "toolbox-controle/notebooks"
DEST = ROOT / "docs/downloads"

def gerar_notebooks():
    arquivos = sorted(WEB.glob("*.ipynb"))
    if not arquivos:
        raise RuntimeError("Nenhum notebook encontrado.")
    with TemporaryDirectory(dir=DEST) as pasta:
        tmp = Path(pasta) / "CntrlBench-Notebooks.zip"
        with ZipFile(tmp, "w", compression=ZIP_DEFLATED) as z:
            for arq in arquivos:
                z.writestr(ZipInfo(arq.name), arq.read_bytes(), compress_type=ZIP_DEFLATED)
            z.writestr(ZipInfo("requirements.txt"), (ROOT / "requirements.txt").read_bytes(), compress_type=ZIP_DEFLATED)
        with ZipFile(tmp) as z:
            assert z.testzip() is None
            for arq in arquivos:
                assert z.read(arq.name) == arq.read_bytes()
        tmp.replace(DEST / tmp.name)
    print(f"ZIP de notebooks: {len(arquivos)} cadernos conferidos.")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--instalador", type=Path)
    parser.add_argument("--somente-notebooks", action="store_true")
    args = parser.parse_args()
    # Não sobrescreve o trabalho dos autores: divergências bloqueiam a distribuição.
    for arq in LOCAL.glob("*.ipynb"):
        fonte = WEB / arq.name
        if not fonte.is_file() or fonte.read_bytes() != arq.read_bytes():
            raise RuntimeError(f"Cópia divergente: {arq.name}")
    gerar_notebooks()
    if not args.somente_notebooks:
        empacotar_windows(args.instalador)

if __name__ == "__main__":
    main()
