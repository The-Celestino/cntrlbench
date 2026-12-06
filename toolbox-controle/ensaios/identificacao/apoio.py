"""Apoio aos testes: converte o material de identificação e roda o Python gerado."""

from __future__ import annotations

import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

PASTA = Path(__file__).resolve().parent
MATERIAL = PASTA / "material"
RAIZ = PASTA.parents[1]


def zip_do_material():
    """O material como o aluno enviaria à Toolbox: um ZIP com a pasta identificação_sistemas."""
    memoria = io.BytesIO()
    with ZipFile(memoria, "w") as arquivo:
        for caminho in sorted(MATERIAL.iterdir()):
            arquivo.write(caminho, f"identificação_sistemas/{caminho.name}")
    return memoria.getvalue()


def converter_material(destino: Path):
    """Converte o material pela Toolbox e extrai o projeto Python em destino. Devolve o relatório."""
    if str(RAIZ) not in sys.path:
        sys.path.insert(0, str(RAIZ))
    from projeto import montar_projeto, salvar_projeto

    relatorio, programas = montar_projeto("identificacao_sistemas.zip", zip_do_material())
    pacote = destino / "projeto-python.zip"
    salvar_projeto(pacote, relatorio, programas)
    with ZipFile(pacote) as arquivo:
        arquivo.extractall(destino)
    return relatorio


def modulo_gerado(relatorio, nome_m):
    return next(item["python"] for item in relatorio["conversao"] if item["origem"].endswith("/" + nome_m))


def rodar_script(destino: Path, arquivo_py: str, tempo_limite=300):
    """Roda um script gerado sem abrir janelas de gráfico. Devolve a saída de texto."""
    ambiente = {**os.environ, "MPLBACKEND": "Agg", "PYTHONIOENCODING": "utf-8"}
    resultado = subprocess.run([sys.executable, arquivo_py], cwd=destino, capture_output=True, text=True,
                               encoding="utf-8", env=ambiente, timeout=tempo_limite)
    if resultado.returncode != 0:
        raise AssertionError(f"{arquivo_py} falhou:\n{resultado.stdout}\n{resultado.stderr}")
    return resultado.stdout


def parametros_impressos(saida):
    """Lê Kp, Tp1... e os ajustes do resumo impresso por identificar()."""
    valores = {nome: float(valor) for nome, valor in re.findall(r"^\s*(\w+) = ([-+0-9.eE]+)\s*$", saida, re.M)}
    for rotulo, chave in (("estimação", "ajuste_estimacao"), ("validação", "ajuste_validacao")):
        achado = re.search(rf"Ajuste aos dados de {rotulo}: ([-0-9.]+) %", saida)
        if achado:
            valores[chave] = float(achado.group(1))
    return valores


def ensaio_python(destino: Path):
    """Simula o diagrama pelo arquivo único gerado e devolve os sinais como atributos (tout, L_med...)."""
    from types import SimpleNamespace

    sys.path.insert(0, str(destino))
    try:
        import importlib

        sys.modules.pop("identificacao_sistemas", None)
        projeto = importlib.import_module("identificacao_sistemas")
        return SimpleNamespace(**projeto.simular_sim_tanque_teste())
    finally:
        sys.path.remove(str(destino))


def resumo_json(relatorio):
    return json.dumps({item["origem"].rsplit("/", 1)[-1]: item["estado"] for item in relatorio["conversao"]},
                      ensure_ascii=False)
