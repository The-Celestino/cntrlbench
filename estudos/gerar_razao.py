"""Gera os dados da página do Exemplo 1 de controle de razão a partir do notebook.

O notebook ``estrategias/03_razao_limites_cruzados/toolbox.ipynb`` é a fonte: este script
executa as células de modelagem, identificação, sintonia e simulação até ``executar_exemplo1``
e grava ``toolbox-controle/site/razao-dados.js`` com:

- as plantas usadas na simulação e os modelos identificados (reduzidos a K, τ, θ);
- as sequências normais do ruído (mesma semente de ``simular_razao``);
- os valores iniciais do Exemplo 1 (``EXEMPLO_1``);
- casos de referência calculados por ``executar_exemplo1``, para conferir a simulação
  da página (``razao.js``), que percorre a mesma malha amostra a amostra.

Uso: python estudos/gerar_razao.py
"""

from contextlib import chdir, redirect_stdout
import io
import json
from pathlib import Path
import tempfile

import matplotlib

matplotlib.use("Agg")
import numpy as np  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
NOTEBOOK = RAIZ / "estrategias/03_razao_limites_cruzados/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/razao-dados.js"

AMOSTRAGEM_REFERENCIA = 50   # séries de referência a cada 5 s
# Combinações conferidas entre o notebook e a página (além dos valores iniciais).
CASOS_REFERENCIA = [
    {},
    {"damper_ar": 0.0, "ruido": 0.0},
    {"demanda_final": 18.0, "razao": 2.4, "tempo_imc_combustivel": 4.0, "tempo_imc_ar": 12.0, "damper_ar": 3.0,
     "ruido": 0.1, "abertura_max_ar": 70.0, "efeito_ar": 0.9, "folga": 0.2},
    {"demanda_final": 12.0, "razao": 1.9, "tempo_imc_combustivel": 12.0, "tempo_imc_ar": 5.0, "damper_ar": 0.5,
     "ruido": 0.0, "abertura_max_ar": 100.0, "efeito_ar": 1.15, "folga": 0.04},
    {"demanda_final": 20.0, "razao": 2.6, "abertura_max_ar": 60.0, "efeito_ar": 0.8},
]


def celulas_de_codigo():
    """Células necessárias até executar_exemplo1, sem widgets nem gráficos avulsos."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        final = "def executar_exemplo1" in codigo
        if final:                       # só as funções e a verificação, sem os widgets
            codigo = codigo.split("\nlargo = ")[0]
        elif "widgets.interact" in codigo or "interactive_output" in codigo:
            continue
        if codigo.lstrip().startswith(("mostrar_painel(", "mostrar_sequencia(")) or "resultados_limite =" in codigo:
            continue
        linhas = [linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")]
        celulas.append("\n".join(linhas))
        if final:
            break
    return celulas


def executar_notebook():
    contexto = {"__name__": "razao_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas_de_codigo():
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            matplotlib.pyplot.close("all")
    if "executar_exemplo1" not in contexto:
        raise RuntimeError("O notebook não definiu executar_exemplo1.")
    return contexto


def reduzido(nb, canal):
    K, tau, theta = nb["primeira_ordem_equivalente"](canal)
    return {"K": float(K), "tau": float(tau), "theta": float(theta)}


def montar_dados():
    nb = executar_notebook()
    padrao = {nome: float(valor) for nome, valor in nb["EXEMPLO_1"].items()}
    forno = nb["resultado_forno"]
    tempo = next(iter(forno["resultados"].values()))["tempo"]

    # simular_razao: gerador.normal(0, σ, n) para o gás e depois para o ar = σ·(normal padrão).
    gerador = np.random.default_rng(7)
    normais = [gerador.standard_normal(tempo.size) for _ in range(2)]
    verificacao = np.random.default_rng(7)
    for z in normais:
        if not np.array_equal(verificacao.normal(0, 0.05, tempo.size), 0.05 * z):
            raise RuntimeError("O ruído do notebook não segue a sequência normal esperada.")

    referencias = []
    for alteracoes in CASOS_REFERENCIA:
        parametros = {**padrao, **alteracoes}
        r = nb["executar_exemplo1"](**parametros)
        referencias.append({
            "parametros": parametros,
            "avisos": r["avisos"],
            "estrategias": {
                chave: {"metricas": {n: float(v) for n, v in r["metricas"][chave].items()},
                        **{s: [round(float(v), 9) for v in res[s][::AMOSTRAGEM_REFERENCIA]]
                           for s in ("F_c", "F_a", "u_c", "u_a")}}
                for chave, res in r["resultados"].items()},
        })

    return {
        "origem": "estrategias/03_razao_limites_cruzados/toolbox.ipynb",
        "exemplo": "Exemplo 1 — forno, projetado a partir dos ensaios",
        "passo": float(tempo[1] - tempo[0]),
        "tempo_final": float(tempo[-1]),
        "marcas": [20, 110],
        "tolerancia_falta": 0.002,
        "semente": 7,
        "estrategias": dict(nb["ESTRATEGIAS"]),
        "padrao": padrao,
        "limite_u_combustivel": [0.0, 100.0],
        "plantas": {"combustivel": reduzido(nb, nb["canal_combustivel"]), "ar": reduzido(nb, nb["canal_ar"])},
        "modelos": {canal: reduzido(nb, modelo) for canal, modelo in forno["modelos"].items()},
        "identificacao": {canal: {"escolhido": d["escolhido"], "fit_validacao": float(d["fit_validacao"]),
                                  "rmse_validacao": float(d["rmse_validacao"])}
                          for canal, d in forno["identificacao"].items()},
        "ruido_normal": {"combustivel": [round(float(v), 12) for v in normais[0]],
                         "ar": [round(float(v), 12) for v in normais[1]]},
        "amostragem_referencia": AMOSTRAGEM_REFERENCIA,
        "referencias": referencias,
    }


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    SAIDA.write_text(
        "// Gerado por estudos/gerar_razao.py a partir do notebook de controle de razão. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do Exemplo 1 gravados em {SAIDA.relative_to(RAIZ)} "
          f"({len(dados['referencias'])} casos de referência).")
    for caso in dados["referencias"]:
        print(" ", {n: v for n, v in caso["parametros"].items() if v != dados["padrao"][n]} or "valores iniciais",
              {c: round(e["metricas"]["IAE_combustivel"], 2) for c, e in caso["estrategias"].items()}, caso["avisos"])


if __name__ == "__main__":
    main()
