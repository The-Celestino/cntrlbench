"""Gera os dados da página do Exemplo 1 de controle de razão a partir do notebook.

O notebook ``estrategias/03_razao_limites_cruzados/toolbox.ipynb`` é a fonte: este script
executa as células de modelagem, identificação, sintonia e simulação, roda o Exemplo 1
(forno projetado a partir dos ensaios) com ``executar_razao`` e grava
``toolbox-controle/site/razao-dados.js``.

A página em JavaScript (``razao.js``) só desenha essas séries: os valores são os do
próprio notebook, com o mesmo ruído e a mesma semente.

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

DECIMACAO = 2            # uma amostra a cada 0,2 s (o notebook simula com passo de 0,1 s)
TOLERANCIA_FALTA = 0.002  # a mesma de avaliar_razao
SINAIS = {"F_c": 4, "F_a": 4, "r_c": 4, "r_a": 4, "u_c": 3, "u_a": 3}


def celulas_de_codigo():
    """Células necessárias até o Exemplo 1, sem widgets nem gráficos avulsos."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        if "widgets.interact" in codigo or "interactive_output" in codigo:
            continue
        if codigo.lstrip().startswith(("mostrar_painel(", "mostrar_sequencia(")) or "resultados_limite =" in codigo:
            continue
        linhas = [linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")]
        celulas.append("\n".join(linhas))
        if "parametros_forno = dict(" in codigo:
            break
    return celulas


def executar_notebook():
    contexto = {"__name__": "razao_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas_de_codigo():
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            matplotlib.pyplot.close("all")
    if "resultado_forno" not in contexto:
        raise RuntimeError("O notebook não executou o Exemplo 1 (resultado_forno).")
    return contexto


def intervalos_falta(resultado):
    """Intervalos [início, fim] (s) em que F_a < R·F_c, com a tolerância das métricas."""
    tempo = resultado["tempo"]
    falta = resultado["F_a"] < (1 - TOLERANCIA_FALTA) * resultado["R"] * resultado["F_c"]
    intervalos, inicio = [], None
    for k, valor in enumerate(falta):
        if valor and inicio is None:
            inicio = tempo[k]
        if not valor and inicio is not None:
            intervalos.append([round(float(inicio), 2), round(float(tempo[k - 1]), 2)])
            inicio = None
    if inicio is not None:
        intervalos.append([round(float(inicio), 2), round(float(tempo[-1]), 2)])
    return intervalos


def serie(valores, casas):
    return [round(float(v), casas) for v in np.asarray(valores)[::DECIMACAO]]


def montar_dados():
    nb = executar_notebook()
    forno = nb["resultado_forno"]
    parametros = nb["parametros_forno"]
    resultados = forno["resultados"]
    primeiro = next(iter(resultados.values()))
    tempo = primeiro["tempo"]

    estrategias = {}
    for chave, r in resultados.items():
        estrategias[chave] = {
            "nome": nb["ESTRATEGIAS"][chave],
            **{sinal: serie(r[sinal], casas) for sinal, casas in SINAIS.items()},
            "metricas": {nome: float(valor) for nome, valor in forno["metricas"][chave].items()},
            "falta_ar": intervalos_falta(r),
            "u_a_min_descida": round(float(np.min(r["u_a"][tempo >= 110])), 3),
            "u_a_max": round(float(np.max(r["u_a"])), 3),
            "u_c_final_patamar": round(float(r["u_c"][np.argmin(np.abs(tempo - 109.9))]), 3),
        }

    # Mesmo ensaio sem a dinâmica do damper e sem ruído (cenário base do notebook).
    base = {chave: {nome: float(valor) for nome, valor in nb["avaliar_razao"](r).items()}
            for chave, r in nb["resultados_base"].items()}

    identificacao = {}
    for canal, dados in forno["identificacao"].items():
        identificacao[canal] = {"escolhido": dados["escolhido"],
                                "fit_validacao": float(dados["fit_validacao"]),
                                "rmse_validacao": float(dados["rmse_validacao"])}
    controladores = {}
    for canal, pi in forno["controladores"].items():
        K, tau, theta = pi["modelo_reduzido"]
        controladores[canal] = {"Kc": float(pi["Kc"]), "Ti": float(pi["Ti"]), "tempo_imc": float(pi["tempo_imc"]),
                                "K": float(K), "tau": float(tau), "theta": float(theta)}

    return {
        "origem": "estrategias/03_razao_limites_cruzados/toolbox.ipynb",
        "exemplo": "Exemplo 1 — forno, projetado a partir dos ensaios",
        "passo": float((tempo[1] - tempo[0]) * DECIMACAO),
        "tempo_final": float(tempo[-1]),
        "razao": float(primeiro["R"][0]),
        "marcas": [20, 110],
        "tolerancia_falta": TOLERANCIA_FALTA,
        "D": serie(primeiro["D"], 4),
        "parametros": {
            "folgas": list(parametros["folgas"]),
            "limites_u": list(parametros["limites_u"]),
            "ruido_combustivel": parametros["ruido_combustivel"],
            "ruido_ar": parametros["ruido_ar"],
            "atuador_ar_tau": float(sum(-1 / np.real(nb["controle"].poles(parametros["atuador_ar"].G)))),
            "tempo_imc": parametros["tempo_imc"],
        },
        "identificacao": identificacao,
        "controladores": controladores,
        "ponto_operacao": {canal: [float(u0), float(F0)] for canal, (u0, F0) in forno["ponto_operacao"].items()},
        "estrategias": estrategias,
        "metricas_base": base,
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
    print(f"Dados do Exemplo 1 gravados em {SAIDA.relative_to(RAIZ)} ({len(dados['estrategias'])} estratégias).")
    for chave, e in dados["estrategias"].items():
        m = e["metricas"]
        print(f"  {e['nome']:<23} IAE {m['IAE_combustivel']:8.2f}  falta {m['falta_ar_max']:6.2f}%  "
              f"excesso {m['excesso_ar_max']:6.2f}%  var. {m['variacao_comandos']:7.1f}  falta em {e['falta_ar']}")


if __name__ == "__main__":
    main()
