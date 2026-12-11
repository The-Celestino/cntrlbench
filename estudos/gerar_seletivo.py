"""Gera os dados do laboratório de controle seletivo a partir do notebook.

O notebook ``estrategias/05_controle_seletivo/toolbox.ipynb`` é a fonte: este script executa as células
de código (sem desenhar os painéis interativos) e grava ``toolbox-controle/site/seletivo-dados.js`` com:

- os modelos publicados de Silva e Jesus (2019), que fazem o papel da planta;
- o ponto de operação, o limite do comando e a sintonia IMC usada pelo notebook;
- os modelos P1D, P2D e P3D identificados para nível e vazão, com o FIT de cada ensaio;
- a sequência normal do ruído dos instrumentos na semente padrão (a mesma de ``simular``);
- os pontos de partida da página e casos de referência calculados pelo notebook, para conferir a
  simulação da página (``seletivo.js``), que percorre a mesma malha amostra a amostra.

``simular`` do notebook recebe vazão final, nível mínimo, ruído, seletor e passo e lê o restante de
variáveis globais (planta, ponto de operação, limite do comando e controladores). A referência inicial,
o instante da mudança, a duração, os desvios do ruído e a semente estão escritos no corpo da função.
Para conferir esses valores também, ``simular_geral`` é montada a partir do código da própria célula,
trocando só essas constantes por argumentos; com os valores padrão, ela repete ``simular`` exatamente.

Uso: python estudos/gerar_seletivo.py
"""

from contextlib import chdir, redirect_stdout
import io
import json
from pathlib import Path
import tempfile

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
NOTEBOOK = RAIZ / "estrategias/05_controle_seletivo/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/seletivo-dados.js"
SEMENTE = 7
AMOSTRAS_RUIDO = 6002            # nível e vazão com até 3001 amostras (1500 s com passo de 0,5 s)
AMOSTRAGEM_REFERENCIA = 40       # séries de referência a cada 40 amostras
CASOS = ("Só vazão", "Seletor MAX")
CANAIS = ("nivel", "vazao")

# Constantes escritas no corpo de simular(...) e os argumentos que as substituem em simular_geral(...).
TROCAS_SIMULAR = (
    ("def simular(vazao_final=1.8, nivel_minimo=5., ruido=1., seletor=True, passo=.5):",
     "def simular_geral(vazao_final=1.8, nivel_minimo=5., ruido=1., seletor=True, passo=.5, *,\n"
     "                  duracao=1000., vazao_referencia=2.6, instante_mudanca=400.,\n"
     "                  sigma_nivel=.04, sigma_vazao=.01, semente=7):"),
    ("np.arange(0, 1000 + passo / 2, passo)", "np.arange(0, duracao + passo / 2, passo)"),
    ("np.where(tempo < 400, 2.6, vazao_final)", "np.where(tempo < instante_mudanca, vazao_referencia, vazao_final)"),
    ("np.random.default_rng(7)", "np.random.default_rng(semente)"),
    ("gerador.normal(0, .04 * ruido, quantidade)", "gerador.normal(0, sigma_nivel * ruido, quantidade)"),
    ("gerador.normal(0, .01 * ruido, quantidade)", "gerador.normal(0, sigma_vazao * ruido, quantidade)"),
)

# Parâmetros da página: um campo para cada entrada da simulação do notebook.
BASE = {
    "nivel_K": 0.1693, "nivel_tau": 54.813, "nivel_theta": 0.0,
    "vazao_K": 0.0252, "vazao_tau": 49.756, "vazao_theta": 4.024,
    "nivel_inicial": 8.6, "vazao_inicial": 2.45, "limite_comando": 40.0,
    "sintonia_vazao": "P1D", "lambda_vazao": 0.0, "Kc_vazao": 41.46, "Ti_vazao": 51.39, "Tt_vazao": 49.38,
    "sintonia_nivel": "P1D", "lambda_nivel": 0.0, "Kc_nivel": 5.923, "Ti_nivel": 54.68, "Tt_nivel": 54.68,
    "vazao_referencia": 2.6, "vazao_final": 1.8, "instante_mudanca": 400.0, "nivel_minimo": 5.0,
    "ruido": 1.0, "sigma_nivel": 0.04, "sigma_vazao": 0.01, "semente": SEMENTE,
    "duracao": 1000.0, "passo": 0.5,
    "casos": list(CASOS),
}

# Pontos de partida da página. "painel" é o painel "A simulação" do notebook, com os valores iniciais.
EXEMPLOS = {
    "painel": ("Painel do notebook: vazão final de 1,8 L/min", {}),
    "sem-conflito": ("Experimente 1: vazão final de 2,5 L/min, sem conflito", {"vazao_final": 2.5}),
    "limiar": ("Experimente 3: vazão final de 1,9 L/min, perto do limiar", {"vazao_final": 1.9}),
    "nivel-6": ("Experimente 4: nível mínimo de 6 cm", {"nivel_minimo": 6.0}),
    "sem-ruido": ("Robustez: instrumentos sem ruído", {"ruido": 0.0}),
    "ruido-3": ("Experimente 5: ruído 3× o dos instrumentos", {"ruido": 3.0}),
}
PADRAO = "painel"

# Casos conferidos entre o notebook e a página (exemplo de partida + alterações).
CASOS_REFERENCIA = [
    ("painel", {}),
    ("sem-conflito", {}),
    ("limiar", {}),
    ("nivel-6", {}),
    ("sem-ruido", {}),
    ("ruido-3", {}),
    ("painel", {"passo": 1.0, "casos": ["Seletor MAX"]}),
    ("painel", {"sintonia_vazao": "P3D", "sintonia_nivel": "P2D", "lambda_vazao": 30.0, "lambda_nivel": 80.0}),
    ("painel", {"sintonia_vazao": "planta", "sintonia_nivel": "planta", "nivel_K": 0.2, "nivel_tau": 70.0,
                "nivel_theta": 3.0, "vazao_K": 0.03, "vazao_tau": 40.0, "vazao_theta": 8.0}),
    ("painel", {"sintonia_vazao": "informado", "Kc_vazao": 20.0, "Ti_vazao": 30.0, "Tt_vazao": 5.0,
                "sintonia_nivel": "informado", "Kc_nivel": 8.0, "Ti_nivel": 40.0, "Tt_nivel": 1e5,
                "limite_comando": 25.0}),
    ("painel", {"vazao_referencia": 2.4, "instante_mudanca": 250.0, "duracao": 1500.0, "sigma_nivel": .08,
                "sigma_vazao": .02, "nivel_inicial": 9.0, "vazao_inicial": 2.3, "vazao_final": 1.7}),
    ("painel", {"semente": 3, "ruido": 0.0, "duracao": 700.0, "instante_mudanca": 100.0, "nivel_minimo": 7.0}),
]


def parametros_do_exemplo(nome, alteracoes=None):
    return {**BASE, **EXEMPLOS[nome][1], **(alteracoes or {})}


def celulas_de_codigo():
    """Células de código do notebook, sem a instalação de pacotes nem comandos mágicos."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        celulas.append("\n".join(linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")))
    return celulas


def executar_notebook():
    import ipywidgets
    import IPython.display
    # Sem interface: os painéis interativos não são desenhados.
    ipywidgets.interact = lambda *argumentos, **opcoes: None
    IPython.display.display = lambda *argumentos, **opcoes: None
    contexto = {"__name__": "seletivo_notebook"}
    celulas = celulas_de_codigo()
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas:
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            plt.close("all")
    celula = next(c for c in celulas if "def simular(" in c)
    for antigo, novo in TROCAS_SIMULAR:
        if celula.count(antigo) != 1:
            raise RuntimeError(f"Trecho esperado não encontrado em simular: {antigo}")
        celula = celula.replace(antigo, novo)
    exec(compile(celula, str(NOTEBOOK), "exec"), contexto)
    for argumentos in ({}, {"vazao_final": 2.5, "ruido": 0.}, {"nivel_minimo": 6., "passo": 1.}):
        a, b = contexto["simular"](**argumentos), contexto["simular_geral"](**argumentos)
        if not all(np.array_equal(a[chave], b[chave]) for chave in a):
            raise RuntimeError("simular_geral não repete simular com os valores padrão.")
    return contexto


def sintonia(nb, p, canal):
    """Controlador de um canal como no notebook: sintonia_imc sobre o modelo reduzido ou valores informados."""
    escolha = p[f"sintonia_{canal}"]
    if escolha == "informado":
        return {"proporcional": p[f"Kc_{canal}"], "integral": p[f"Ti_{canal}"], "rastreamento": p[f"Tt_{canal}"]}
    if escolha == "planta":
        reduzido = [p[f"{canal}_K"], p[f"{canal}_tau"], p[f"{canal}_theta"]]
    else:
        reduzido = nb["reduzir_modelo"](nb["candidatos_modelo"][canal][escolha])
    modelo = dict(zip(["ganho", "tempo", "atraso"], (float(v) for v in reduzido)))
    return nb["sintonia_imc"](modelo, p[f"lambda_{canal}"] or None)


def metricas(resultado, nivel_minimo, passo):
    tempo, nivel, vazao = resultado["tempo"], resultado["nivel"], resultado["vazao"]
    referencia, selecionado = resultado["referencia"], resultado["nivel_selecionado"]
    erro = np.abs(referencia - vazao)
    return {
        "nivel_min": float(nivel.min()),
        "violacao": float(max(0., nivel_minimo - nivel.min())),
        "tempo_abaixo": float(passo * np.count_nonzero(nivel < nivel_minimo)),
        "vazao_final": float(vazao[-1]),
        "erro_final": float(vazao[-1] - referencia[-1]),
        "iae_vazao": float(np.sum((erro[1:] + erro[:-1]) * np.diff(tempo)) / 2),
        "trocas": int(np.count_nonzero(np.diff(selecionado))),
        "tempo_nivel": float(passo * np.count_nonzero(selecionado)),
        "comando_min": float(resultado["comando"].min()),
        "comando_max": float(resultado["comando"].max()),
    }


def resultado_do_notebook(nb, p):
    globais = {nome: nb[nome] for nome in ("modelos", "nivel_inicial", "vazao_inicial", "limite_comando", "controladores")}
    controladores = {canal: sintonia(nb, p, canal) for canal in CANAIS}
    try:
        nb["modelos"] = {canal: {"ganho": p[f"{canal}_K"], "tempo": p[f"{canal}_tau"], "atraso": p[f"{canal}_theta"]}
                         for canal in CANAIS}
        nb["nivel_inicial"], nb["vazao_inicial"] = p["nivel_inicial"], p["vazao_inicial"]
        nb["limite_comando"] = p["limite_comando"]
        nb["controladores"] = controladores
        casos = {}
        for caso in p["casos"]:
            r = nb["simular_geral"](
                p["vazao_final"], p["nivel_minimo"], p["ruido"], caso == "Seletor MAX", p["passo"],
                duracao=p["duracao"], vazao_referencia=p["vazao_referencia"], instante_mudanca=p["instante_mudanca"],
                sigma_nivel=p["sigma_nivel"], sigma_vazao=p["sigma_vazao"], semente=int(p["semente"]))
            amostra = slice(None, None, AMOSTRAGEM_REFERENCIA)
            casos[caso] = {
                "metricas": metricas(r, p["nivel_minimo"], p["passo"]),
                **{chave: [round(float(v), 9) for v in r[chave][amostra]] for chave in ("nivel", "vazao", "comando")},
                "proposta_nivel": [round(float(v), 9) for v in r["candidatos"][amostra, 1]],
            }
    finally:
        nb.update(globais)
    return {"parametros": p, "controladores": {c: {k: float(v) for k, v in controladores[c].items()} for c in CANAIS},
            "casos": casos}


def montar_dados():
    nb = executar_notebook()
    normal = np.random.default_rng(SEMENTE).standard_normal(AMOSTRAS_RUIDO)
    gerador = np.random.default_rng(SEMENTE)
    if not (np.array_equal(gerador.normal(0, .04, 2001), .04 * normal[:2001])
            and np.array_equal(gerador.normal(0, .01, 2001), .01 * normal[2001:4002])):
        raise RuntimeError("O ruído do notebook não segue a sequência normal esperada.")
    identificacao = {}
    for canal in CANAIS:
        candidatos = {}
        for nome, modelo in nb["candidatos_modelo"][canal].items():
            ensaios = nb["ensaios"][canal]
            candidatos[nome] = {
                "K": float(modelo["ganho"]), "constantes": [float(c) for c in modelo["constantes"]],
                "theta": float(modelo["atraso"]), "parametros": int(modelo["parametros"]),
                "reduzido": [float(v) for v in nb["reduzir_modelo"](modelo)],
                **{f"fit_{etapa}": float(nb["avaliar_modelo"](modelo, ensaios[etapa])[0])
                   for etapa in ("ajuste", "escolha", "validacao")},
            }
        identificacao[canal] = {"escolhido": nb["selecionados"][canal], "candidatos": candidatos,
                                "rmse_validacao": float(nb["erros_validacao"][canal])}
    controladores = {canal: {k: float(v) for k, v in nb["controladores"][canal].items()} for canal in CANAIS}
    publicados = nb["modelos"]
    BASE.update(
        nivel_K=publicados["nivel"]["ganho"], nivel_tau=publicados["nivel"]["tempo"], nivel_theta=publicados["nivel"]["atraso"],
        vazao_K=publicados["vazao"]["ganho"], vazao_tau=publicados["vazao"]["tempo"], vazao_theta=publicados["vazao"]["atraso"],
        nivel_inicial=float(nb["nivel_inicial"]), vazao_inicial=float(nb["vazao_inicial"]),
        limite_comando=float(nb["limite_comando"]),
        **{f"{chave}_{canal}": round(controladores[canal][nome], 4) for canal in CANAIS
           for chave, nome in (("Kc", "proporcional"), ("Ti", "integral"), ("Tt", "rastreamento"))})
    return {
        "origem": "estrategias/05_controle_seletivo/toolbox.ipynb",
        "artigo": {"titulo": "Silva e Jesus (2019), Avaliação de estratégia de controle override em um módulo didático de vazão e nível",
                   "url": "https://www.confea.org.br/midias/uploads-imce/Contecc2019/Experi%C3%AAncia%20Profissional/"
                          "AVALIA%C3%87%C3%83O%20DE%20ESTRATEGIA%20DE%20CONTROLE%20OVERRIDE%20EM%20UM%20MODULO%20DIDATICO"
                          "%20DE%20VAZ%C3%83O%20E%20NIVEL.pdf"},
        "publicados": {canal: {"K": float(m["ganho"]), "tau": float(m["tempo"]), "theta": float(m["atraso"])}
                       for canal, m in publicados.items()},
        "identificacao": identificacao,
        "controladores": controladores,
        "semente": SEMENTE,
        "ruido_normal": [round(float(v), 10) for v in normal],
        "base": BASE,
        "exemplos": {nome: {"titulo": titulo, "parametros": parametros_do_exemplo(nome)}
                     for nome, (titulo, _) in EXEMPLOS.items()},
        "padrao": PADRAO,
        "amostragem_referencia": AMOSTRAGEM_REFERENCIA,
        "referencias": [resultado_do_notebook(nb, parametros_do_exemplo(nome, alteracoes))
                        for nome, alteracoes in CASOS_REFERENCIA],
    }


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    SAIDA.write_text(
        "// Gerado por estudos/gerar_seletivo.py a partir do notebook de controle seletivo. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)}.")
    for canal, ident in dados["identificacao"].items():
        c = ident["candidatos"][ident["escolhido"]]
        pi = dados["controladores"][canal]
        print(f"  {canal}: {ident['escolhido']} K={c['K']:.4f} τeq={c['reduzido'][1]:.2f} θ={c['theta']:.2f} "
              f"FIT val. {c['fit_validacao']:.1f}% · Kc={pi['proporcional']:.3f} Ti={pi['integral']:.2f} Tt={pi['rastreamento']:.2f}")
    for caso in dados["referencias"]:
        print("  ", {nome: (round(r["metricas"]["nivel_min"], 3), round(r["metricas"]["vazao_final"], 3), r["metricas"]["trocas"])
                     for nome, r in caso["casos"].items()})


if __name__ == "__main__":
    main()
