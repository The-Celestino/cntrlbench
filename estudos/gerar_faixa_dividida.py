"""Gera os dados da página do Exemplo 1 de controle por faixa dividida (split-range) a partir do notebook.

O notebook ``estrategias/04_split_range/toolbox.ipynb`` é a fonte: este script executa as células de
modelagem, identificação, sintonia e simulação até o Exemplo 1 interativo (``executar_exemplo1``) e grava
``toolbox-controle/site/faixa-dividida-dados.js`` com:

- as plantas usadas na simulação, o canal da perturbação e os modelos identificados (K, τ, θ);
- os arranjos comparados e as combinações do menu "Comparar" do notebook;
- a sequência normal do ruído de medição (mesma semente de ``simular_faixa_dividida``);
- o resultado do Exemplo 1 (divisores, PIs, métricas e séries amostradas), para conferir a simulação
  da página (``faixa-dividida.js``), que percorre a mesma malha amostra a amostra;
- os valores iniciais dos parâmetros do Exemplo 1 interativo (``EXEMPLO_1``) e casos de referência
  calculados por ``executar_exemplo1`` com outros parâmetros, para conferir a página fora do padrão.

Uso: python estudos/gerar_faixa_dividida.py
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
NOTEBOOK = RAIZ / "estrategias/04_split_range/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/faixa-dividida-dados.js"

AMOSTRAGEM_REFERENCIA = 50   # séries de referência a cada 5 min
FINAL = "def executar_exemplo1("   # célula do Exemplo 1 interativo

# Parâmetros alterados em relação a EXEMPLO_1 em cada caso de referência ({} = valores iniciais).
CASOS_REFERENCIA = [
    {},
    {"referencia_alta": 39.0, "ruido": 0.0},
    {"tempo_imc_agua": 25.0, "tempo_imc_eletrico": 4.0},
    {"eletrico_max": 50.0, "variacao_externa": -6.0},
    {"efeito_eletrico": 1.4, "referencia_final": 30.0},
    {"efeito_eletrico": 0.6, "variacao_externa": 3.0, "ruido": 0.3},
    {"eletrico_max": 0.0},
]


def celulas_de_codigo():
    """Células até o Exemplo 1 interativo, sem a instalação de pacotes."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        linhas = [linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")]
        celulas.append("\n".join(linhas))
        if FINAL in codigo:
            break
    return celulas


def executar_notebook():
    import ipywidgets
    import IPython.display
    # Sem interface: os menus e painéis do notebook não são desenhados.
    ipywidgets.interact = lambda *argumentos, **opcoes: None
    ipywidgets.interactive_output = lambda *argumentos, **opcoes: None
    IPython.display.display = lambda *argumentos, **opcoes: None
    contexto = {"__name__": "faixa_dividida_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas_de_codigo():
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            matplotlib.pyplot.close("all")
    if "executar_exemplo1" not in contexto:
        raise RuntimeError("O notebook não definiu executar_exemplo1 (Exemplo 1 interativo).")
    return contexto


def reduzido(nb, canal):
    K, tau, theta = nb["primeira_ordem_equivalente"](canal)
    return {"K": float(K), "tau": float(tau), "theta": float(theta)}


def controlador(c):
    return {"tipo": c["tipo"], "trechos": [[float(x) for x in trecho] for trecho in c["trechos"]]}


def resultado(r, metricas):
    return {
        "faixas": {n: [float(x) for x in f] for n, f in r["faixas"].items()},
        "controlador": controlador(r["controlador"]),
        "v0": float(r["v0"]), "y0": float(r["y0"]),
        "capacidade": [float(x) for x in r["capacidade"]],
        "metricas": {"IAE": metricas["IAE"], "erro_final": metricas["erro_final"],
                     "variacao_comando": metricas["variacao_comando"], "trocas": metricas["trocas"],
                     "uso": metricas["uso"]},
        "y": [round(float(v), 9) for v in r["y"][::AMOSTRAGEM_REFERENCIA]],
        "v": [round(float(v), 9) for v in r["v"][::AMOSTRAGEM_REFERENCIA]],
        "u": {n: [round(float(v), 9) for v in u[::AMOSTRAGEM_REFERENCIA]] for n, u in r["u"].items()},
    }


def casos_de_referencia(nb, padrao):
    casos = []
    for alteracoes in CASOS_REFERENCIA:
        parametros = {**padrao, **alteracoes}
        saida = nb["executar_exemplo1"](**parametros)
        casos.append({"parametros": parametros,
                      "avisos": {nome: list(lista) for nome, lista in saida["avisos"].items()},
                      "resultados": {nome: resultado(r, saida["metricas"][nome])
                                     for nome, r in saida["resultados"].items()}})
    return casos


def montar_dados():
    nb = executar_notebook()
    exemplo, parametros = nb["resultado_ambiente"], nb["parametros_ambiente"]
    tempo = next(iter(exemplo["resultados"].values()))["tempo"]
    sigma = float(parametros["ruido_medida"])

    # simular_faixa_dividida: gerador.normal(0, σ, n) = σ·(normal padrão), com a semente 7.
    normal = np.random.default_rng(7).standard_normal(tempo.size)
    if not np.array_equal(np.random.default_rng(7).normal(0, sigma, tempo.size), sigma * normal):
        raise RuntimeError("O ruído do notebook não segue a sequência normal esperada.")

    padrao = {nome: float(valor) for nome, valor in nb["EXEMPLO_1"].items()}
    return {
        "origem": "estrategias/04_split_range/toolbox.ipynb",
        "exemplo": "Exemplo 1 — dois aquecedores, projetado a partir dos ensaios",
        "passo": float(tempo[1] - tempo[0]),
        "tempo_final": float(tempo[-1]),
        "marcas": [10, 120, 200],
        "semente": 7,
        "saida_base": float(parametros["saida_base"]),
        "ordem": list(parametros["ordem"]),
        "nomes": {n: nb["NOMES"][n] for n in parametros["ordem"]},
        "tempo_imc": float(parametros["tempo_imc"]),
        "ruido": sigma,
        "referencia": {"inicial": 17.0, "mudancas": [[10.0, 33.0], [200.0, 25.0]]},
        "perturbacao": {"amplitude": -3.0, "inicio": 120.0},
        "plantas": {n: reduzido(nb, c) for n, c in nb["PLANTAS_PUBLICADAS"].items()},
        "canal_perturbacao": reduzido(nb, nb["canal_externo"]),
        "modelos": {n: reduzido(nb, c) for n, c in exemplo["modelos"].items()},
        "identificacao": {n: {"escolhido": d["escolhido"], "fit_validacao": float(d["fit_validacao"]),
                              "rmse_validacao": float(d["rmse_validacao"])}
                          for n, d in exemplo["identificacao"].items()},
        "arranjos": {nome: {chave: (list(valor) if isinstance(valor, tuple) else valor)
                            for chave, valor in opcoes.items()}
                     for nome, opcoes in parametros["cenarios"].items()},
        "cores": {nome: estilo["color"] for nome, estilo in nb["ESTILOS_AMBIENTE"].items()},
        "comparacoes": [list(c) for c in nb["COMPARACOES_AMBIENTE"]],
        "comparacao_inicial": ["Divisão pelos ganhos"],
        "ruido_normal": [round(float(v), 12) for v in normal],
        "amostragem_referencia": AMOSTRAGEM_REFERENCIA,
        "exemplo_1": {nome: resultado(r, exemplo["metricas"][nome]) for nome, r in exemplo["resultados"].items()},
        "padrao": padrao,
        "referencias": casos_de_referencia(nb, padrao),
    }


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    SAIDA.write_text(
        "// Gerado por estudos/gerar_faixa_dividida.py a partir do notebook de faixa dividida. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do Exemplo 1 gravados em {SAIDA.relative_to(RAIZ)}.")
    for nome, r in dados["exemplo_1"].items():
        print(" ", nome, {chave: round(valor, 2) for chave, valor in r["metricas"].items() if chave != "uso"})
    print(f"  {len(dados['referencias'])} casos de referência do Exemplo 1 interativo.")
    for caso in dados["referencias"]:
        print("  ", {n: v for n, v in caso["parametros"].items() if v != dados["padrao"][n]} or "valores iniciais",
              {nome: round(r["metricas"]["IAE"], 1) for nome, r in caso["resultados"].items()},
              [a for lista in caso["avisos"].values() for a in lista] or "")


if __name__ == "__main__":
    main()
