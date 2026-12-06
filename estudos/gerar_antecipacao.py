"""Gera os dados do laboratório de antecipação (feedforward) a partir do notebook.

O notebook ``estrategias/02_antecipacao/toolbox.ipynb`` é a fonte: este script executa
as células de modelagem, identificação, sintonia e projeto, discretiza os blocos da malha
como em ``simular_malha`` e grava ``toolbox-controle/site/antecipacao-dados.js``.

O laboratório em JavaScript (``antecipacao.js``) usa esses blocos para simular no
navegador. As respostas de referência gravadas aqui são calculadas pelo próprio
``simular_malha`` do notebook e servem para conferir o laboratório.

Uso: python estudos/gerar_antecipacao.py
"""

from contextlib import chdir
import json
from pathlib import Path
import tempfile

import matplotlib

matplotlib.use("Agg")
import numpy as np  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
NOTEBOOK = RAIZ / "estrategias/02_antecipacao/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/antecipacao-dados.js"

PASSO = 0.05
TEMPO_FINAL = 60.0
RUIDO_MEDIDA = 0.003
SEMENTE = 7
# Combinações conferidas entre o notebook e o laboratório (queda, atraso, efeito, compensador, λ).
CASOS_REFERENCIA = [
    (0.20, 0.0, 1.0, "Dinâmico (identificado)", 4.0),
    (0.40, 3.5, 1.3, "Avanço-atraso (identificado)", 8.0),
    (0.10, 8.0, 0.7, "Estático (identificado)", 1.0),
    (0.25, 1.5, 1.1, "Ideal (modelo publicado)", 12.0),
]


def celulas_de_codigo():
    """Células do notebook necessárias para projetar e simular, sem widgets."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        if "widgets.interact" in codigo or "interactive_output" in codigo:
            continue
        if "def comparar(" in codigo or "executar_antecipacao(" in codigo and "def " not in codigo:
            continue
        linhas = [linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")]
        celulas.append("\n".join(linhas))
        if "def tabela_metricas" in codigo:
            break
    return celulas


def executar_notebook():
    contexto = {"__name__": "antecipacao_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta):
        for codigo in celulas_de_codigo():
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
    matplotlib.pyplot.close("all")
    return contexto


def lista(matriz):
    return np.asarray(matriz, float).tolist()


def bloco(controle, canal, metodo):
    """Bloco discreto como em ``bloco_discreto``: (A, B, C, D) e atraso em amostras."""
    if len(controle.poles(canal.G)) == 0:
        A, B, C, D = np.zeros((0, 0)), np.zeros((0, 1)), np.zeros((1, 0)), [[canal.ganho]]
    else:
        discreto = controle.ss(controle.sample_system(canal.G, PASSO, method=metodo))
        A, B, C, D = discreto.A, discreto.B, discreto.C, discreto.D
    return {"A": lista(A), "B": lista(B), "C": lista(C), "D": lista(D),
            "atraso": int(round(canal.atraso / PASSO))}


def montar_dados():
    nb = executar_notebook()
    controle = nb["controle"]
    tempo = np.arange(0, TEMPO_FINAL + 1e-9, PASSO)
    ruido = np.random.default_rng(SEMENTE).normal(0, RUIDO_MEDIDA, tempo.size)

    modelo_acao = nb["identificacao"]["acao"]
    K, tau, theta = nb["primeira_ordem_equivalente"](modelo_acao["modelo"])
    compensadores = {}
    for rotulo, canal in nb["compensadores"].items():
        compensadores[rotulo] = {
            **bloco(controle, canal, "tustin"),
            "F0": canal.ganho,
            "Finf": float(nb["ganho_alta_frequencia"](canal)),
            "atraso_ut": canal.atraso,
            "avisos": nb["avisos_projeto"][rotulo],
        }

    referencias = []
    for queda, atraso, fator, rotulo, lam in CASOS_REFERENCIA:
        pi = nb["sintonizar_imc"](modelo_acao["modelo"], lam)
        F = nb["compensadores"][rotulo]
        arranjos = {"Só PI": (pi, None), "Só antecipação": (None, F), "PI + antecipação": (pi, F)}
        caso = {"parametros": {"queda": queda, "atraso_medida": atraso, "fator_ganho": fator,
                               "compensador": rotulo, "tempo_imc": lam}, "cenarios": {}}
        for nome, (controlador, antecipacao) in arranjos.items():
            r = nb["simular_malha"](nb["canal_acao"], nb["canal_perturbacao"], controlador, antecipacao,
                                    tempo=tempo, perturbacao=nb["degrau_janela"](-queda, 10, 35),
                                    atraso_medida=atraso, ruido_medida=RUIDO_MEDIDA, fator_ganho=fator)
            caso["cenarios"][nome] = {
                "metricas": nb["avaliar_desempenho"](r),
                "y": [round(float(v), 10) for v in r["y"][::40]],
                "u": [round(float(v), 10) for v in r["u_sat"][::40]],
            }
        referencias.append(caso)

    candidatos = {nome: {"ganho": m["ganho"], "constantes": list(map(float, m["constantes"])),
                         "atraso": float(m["atraso"])}
                  for nome, m in modelo_acao["candidatos"].items()}
    dados = {
        "origem": "estrategias/02_antecipacao/toolbox.ipynb",
        "passo": PASSO, "tempo_final": TEMPO_FINAL, "ruido_medida": RUIDO_MEDIDA, "semente": SEMENTE,
        "ruido_d": [round(float(v), 12) for v in ruido],
        "planta": {"acao": bloco(controle, nb["canal_acao"], "zoh"),
                   "perturbacao": bloco(controle, nb["canal_perturbacao"], "zoh")},
        "identificacao": {
            "escolhido": modelo_acao["escolhido"], "candidatos": candidatos,
            "fit_validacao": float(modelo_acao["fit_validacao"]),
            "perturbacao": nb["identificacao"]["perturbacao"]["escolhido"],
            "fit_validacao_perturbacao": float(nb["identificacao"]["perturbacao"]["fit_validacao"]),
        },
        "modelo_reduzido": {"K": K, "tau": tau, "theta": theta},
        "compensadores": compensadores,
        "referencias": referencias,
    }
    return dados


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    compensadores, referencias = dados["compensadores"], dados["referencias"]
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    SAIDA.write_text(
        "// Gerado por estudos/gerar_antecipacao.py a partir do notebook de antecipação. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)} "
          f"({len(compensadores)} compensadores, {len(referencias)} casos de referência).")
    for caso in referencias:
        p = caso["parametros"]
        print(" ", p, {n: round(c["metricas"]["IAE"], 4) for n, c in caso["cenarios"].items()})


if __name__ == "__main__":
    main()
