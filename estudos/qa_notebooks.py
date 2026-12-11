"""Auditoria reproduzível dos notebooks do CntrlBench.

Uso na raiz do repositório:
    python estudos/qa_notebooks.py
    python estudos/qa_notebooks.py --execute --select mpc-integrado
    python estudos/qa_notebooks.py --execute

Cada execução usa um kernel e uma pasta temporária independentes.
Instale requirements.txt e nbclient antes de usar --execute.
Os arquivos versionados não são reescritos.
"""
import argparse
import json
import tempfile
from pathlib import Path

import nbformat
from IPython.core.inputtransformer2 import TransformerManager

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "docs" / "downloads" / "notebooks"
LOCAL = ROOT / "toolbox-controle" / "notebooks"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--execute", action="store_true")
    parser.add_argument("--select", nargs="+", help="Nomes dos notebooks sem extensão")
    parser.add_argument("--timeout", type=int, default=900)
    parser.add_argument("--skip-install", action="store_true",
                        help="Ignorar células de %pip install quando as dependências já estiverem instaladas")
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    paths = sorted(WEB.glob("*.ipynb"))
    if args.select:
        paths = [p for p in paths if p.stem in args.select]
        missing = set(args.select) - {p.stem for p in paths}
        if missing:
            parser.error(f"Notebooks inexistentes: {sorted(missing)}")
    if not paths:
        parser.error("Nenhum notebook encontrado.")
    transform = TransformerManager()
    rows = []
    for p in paths:
        result = {"notebook": p.name, "static": "pending", "execution": "not_requested",
                  "local_copy": "absent"}
        rows.append(result)
        try:
            notebook = nbformat.read(p, as_version=4)
            nbformat.validate(notebook)
            local = LOCAL / p.name
            if local.exists():
                result["local_copy"] = "identical" if local.read_bytes() == p.read_bytes() else "different"
                if result["local_copy"] == "different":
                    raise ValueError("Cópias web/local divergentes")
            for i, cell in enumerate(notebook.cells):
                if cell.cell_type != "code":
                    continue
                compile(transform.transform_cell(cell.source), f"{p.name}:{i+1}", "exec")
                if args.skip_install:
                    cell.source = "\n".join(
                        "# Instalação omitida pela opção --skip-install" if line.lstrip().startswith("%pip install")
                        else line for line in cell.source.splitlines()
                    )
            result["static"] = "pass"
        except Exception as exc:
            result["static"] = "fail"
            result["error"] = f"{type(exc).__name__}: {exc}"
            print(json.dumps(result, ensure_ascii=False), flush=True)
            continue
        if args.execute:
            from nbclient import NotebookClient
            try:
                with tempfile.TemporaryDirectory(prefix="cntrlbench-qa-") as work:
                    NotebookClient(notebook, timeout=args.timeout, kernel_name="python3",
                                   resources={"metadata": {"path": work}},
                                   allow_errors=False).execute()
                result["execution"] = "pass"
            except Exception as exc:
                result["execution"] = "fail"
                result["error"] = f"{type(exc).__name__}: {exc}"
        print(json.dumps(result, ensure_ascii=False), flush=True)
    if args.report:
        args.report.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    return int(any(r["static"] == "fail" or r["execution"] == "fail" for r in rows))


if __name__ == "__main__":
    raise SystemExit(main())
