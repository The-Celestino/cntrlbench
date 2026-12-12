"""Auditoria reprodutível de notebooks, sem gravar outputs nos originais."""
import argparse
from pathlib import Path
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import os
import sys

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "docs/downloads/notebooks"
LOCAL = ROOT / "toolbox-controle/notebooks"
CLASSICOS = ("cascata", "feedforward", "razao", "faixa-dividida", "seletivo",
             "tempo-morto", "override", "inferencial", "adaptativo", "multivariavel")
ESTADOS = ("projeto-estados", "otimizacao-estacionaria")
MPC = ("mpc-integrado", "mpc-csth", "mpc-visao-geral", "mpc-predicoes", "mpc-lei", "mpc-sintonia", "mpc-economico")
TODOS = CLASSICOS + ESTADOS + MPC

def verificar_pacotes():
    falhas = []
    for arquivo in sorted(LOCAL.glob("*.ipynb")):
        fonte = WEB / arquivo.name
        if not fonte.is_file() or fonte.read_bytes() != arquivo.read_bytes():
            falhas.append(f"Cópia local divergente: {arquivo.name}")
    for nome in MPC:
        if not (LOCAL / (nome + ".ipynb")).is_file():
            falhas.append(f"Notebook MPC ausente na toolbox: {nome}")
    for pacote, pasta, prefixo in (
        ("CntrlBench-Notebooks.zip", WEB, ""),
        ("Toolbox-Controle-Avancado.zip", LOCAL, "toolbox-controle/notebooks/"),
    ):
        with ZipFile(ROOT / "docs/downloads" / pacote) as z:
            if z.testzip():
                falhas.append(f"ZIP corrompido: {pacote}")
            fontes = ([WEB / (nome + ".ipynb") for nome in TODOS] if pasta == WEB
                      else sorted(pasta.glob("*.ipynb")))
            for fonte in fontes:
                membro = prefixo + fonte.name
                if membro not in z.namelist():
                    falhas.append(f"{pacote}: ausente {membro}")
                elif z.read(membro) != fonte.read_bytes():
                    falhas.append(f"{pacote}: desatualizado {membro}")
    return falhas

def executar(nomes):
    import nbformat
    from nbclient import NotebookClient
    # O backend Agg executa os cálculos, mas plt.show() não produz image/png.
    # A auditoria precisa reproduzir a saída visível em Jupyter/Colab.
    os.environ["MPLBACKEND"] = "module://matplotlib_inline.backend_inline"
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
    falhas = []
    for nome in nomes:
        caminho = WEB / (nome + ".ipynb")
        try:
            nb = nbformat.read(caminho, as_version=4)
            nbformat.validate(nb)
            # As dependências devem estar instaladas antes da auditoria.
            # A única alteração temporária é omitir a instalação em células
            # Colab: a fonte original em disco permanece intacta.
            for celula in nb.cells:
                if celula.cell_type == "code":
                    celula.source = "\n".join(
                        linha for linha in celula.source.split("\n")
                        if not linha.lstrip().startswith(("%pip ", "!pip "))
                    )
            # Cada caderno recebe uma pasta vazia, como uma sessão nova do Colab.
            # CSVs e outros resultados de um estudo não contaminam o seguinte.
            with TemporaryDirectory(prefix=f"cntrlbench-{nome}-") as trabalho:
                NotebookClient(nb, timeout=300, kernel_name="python3",
                               resources={"metadata": {"path": trabalho}}).execute()
            if nome in {"cascata", "tempo-morto"}:
                figuras = [celula for celula in nb.cells if celula.cell_type == "code"
                           and any("image/png" in saida.get("data", {})
                                   for saida in celula.get("outputs", []))]
                if not figuras:
                    raise RuntimeError("nenhum PNG produzido pelas células de gráficos")
                if nome == "tempo-morto" and not any(
                    celula.get("id") == "smith-monografia-ensaio" for celula in figuras
                ):
                    raise RuntimeError("a célula smith-monografia-ensaio não produziu PNG")
            print(f"OK {nome}", flush=True)
        except Exception as erro:
            falhas.append(f"{nome}: {erro}")
            print(f"FALHA {nome}: {erro}", flush=True)
    return falhas

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--notebooks", nargs="+", choices=TODOS, default=TODOS)
    parser.add_argument("--todos-publicados", action="store_true", help="Executa todos os arquivos .ipynb publicados, inclusive complementares e LQR/LQI, sem alterar os originais.")
    parser.add_argument("--pacotes", action="store_true")
    parser.add_argument("--somente-pacotes", action="store_true")
    args = parser.parse_args()
    nomes = sorted(p.stem for p in WEB.glob("*.ipynb")) if args.todos_publicados else args.notebooks
    if not nomes and not args.somente_pacotes:
        parser.error("Nenhum notebook encontrado.")
    falhas = [] if args.somente_pacotes else executar(nomes)
    if args.pacotes or args.somente_pacotes:
        falhas.extend(verificar_pacotes())
    for falha in falhas:
        print(falha, file=sys.stderr)
    return int(bool(falhas))

if __name__ == "__main__":
    raise SystemExit(main())
