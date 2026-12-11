"""Gera os dados do laboratório de tempo morto e preditor de Smith a partir do notebook.

O notebook ``estrategias/06_tempo_morto_smith/toolbox.ipynb`` é a fonte: este script executa as células
até a definição de ``estudo_preditor_smith`` e grava ``toolbox-controle/site/tempo-morto-dados.js`` com:

- as plantas da PD3 (Santa Clara, 2015), o tempo morto medido e a potência máxima estimada;
- os modelos P1D, P2D e P3D identificados no notebook, com o FIT de cada ensaio;
- os PIDs da monografia e os exemplos que a página oferece como ponto de partida;
- a sequência normal do ruído de medição da semente padrão (a mesma de ``estudo_preditor_smith``);
- casos de referência calculados por ``estudo_preditor_smith``, para conferir a simulação da página
  (``tempo-morto.js``), que percorre a mesma malha amostra a amostra.

Os parâmetros da página têm um nome para cada argumento de ``estudo_preditor_smith``; ``argumentos``
faz a tradução.

Uso: python estudos/gerar_tempo_morto.py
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
NOTEBOOK = RAIZ / "estrategias/06_tempo_morto_smith/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/tempo-morto-dados.js"
FINAL = "def estudo_preditor_smith("
SEMENTE = 96
AMOSTRAS_RUIDO = 10001          # cobre 5000 s com passo de 0,5 s
AMOSTRAGEM_REFERENCIA = 20      # séries de referência a cada 20 amostras
CASOS = ("Ideal", "Sem preditor", "Com preditor")

BASE = {
    "planta_K": 0.0022, "planta_tau1": 195.8, "planta_tau2": 0.0, "planta_tau3": 0.0, "planta_theta": 25.0,
    "modelo": "P1D", "modelo_K": 0.0022, "modelo_tau1": 195.8, "modelo_tau2": 0.0, "modelo_tau3": 0.0,
    "modelo_theta": 25.0,
    "controlador": "imc", "tempo_imc": 25.0, "Kc_sem": 1780.0, "Ti_sem": 195.8, "Kc_com": 3560.0, "Ti_com": 195.8,
    "filtro": 0.0,
    "referencia": 1.0, "instante_referencia": 20.0, "inclinacao": 0.0,
    "carga_entrada": 0.0, "carga_saida": 0.0, "instante_carga": 700.0,
    "ruido": 0.0, "semente": SEMENTE,
    "limitar": False, "limite_min": 0.0, "limite_max": 6000.0,
    "duracao": 1500.0, "passo": 0.5,
    "casos": ["Sem preditor", "Com preditor"], "unidades": "pd3",
}

# Pontos de partida da página. "exemplo-1" é o Exemplo 1 do notebook.
EXEMPLOS = {
    "exemplo-1": ("Exemplo 1 do notebook: PD3 a 400 l/h, atraso real de 29 s", {
        "planta_theta": 29.0, "controlador": "simc", "referencia": 5.0, "carga_entrada": -1000.0,
        "instante_carga": 700.0, "ruido": 0.05, "limitar": True}),
    "monografia-pid-b": ("Monografia: PID B a 400 l/h, modelo igual à planta", {
        "modelo": "planta", "controlador": "PID B", "referencia": 10.0, "instante_referencia": 0.0,
        "inclinacao": 1 / 30, "duracao": 2000.0, "casos": list(CASOS)}),
    "monografia-pid-a": ("Monografia: PID A a 400 l/h, modelo igual à planta", {
        "modelo": "planta", "controlador": "PID A", "referencia": 10.0, "instante_referencia": 0.0,
        "inclinacao": 1 / 30, "duracao": 2000.0, "casos": list(CASOS)}),
    "mathworks": ("Exemplo da MathWorks: 5,6·e^(−93,9s)/(40,2s+1)", {
        "planta_K": 5.6, "planta_tau1": 40.2, "planta_theta": 93.9, "modelo": "planta",
        "controlador": "informado", "Kc_sem": 0.0501, "Ti_sem": 47.3, "Kc_com": 0.574, "Ti_com": 40.2,
        "filtro": 20.0, "referencia": 1.0, "instante_referencia": 0.0, "duracao": 1000.0, "unidades": "ua"}),
}
PADRAO = "exemplo-1"

# Casos conferidos entre o notebook e a página (exemplo de partida + alterações).
CASOS_REFERENCIA = [
    ("exemplo-1", {}),
    ("monografia-pid-b", {}),
    ("monografia-pid-a", {"planta_K": 0.00485, "planta_tau1": 431.65}),
    ("mathworks", {}),
    ("exemplo-1", {"planta_K": 0.00165, "planta_tau1": 146.85, "planta_theta": 40.0, "modelo": "P3D",
                   "controlador": "imc", "inclinacao": 0.02, "carga_saida": 0.4, "ruido": 0.0,
                   "limitar": False, "casos": list(CASOS)}),
    ("exemplo-1", {"controlador": "informado", "Kc_sem": 1200.0, "Ti_sem": 150.0, "Kc_com": 2500.0,
                   "Ti_com": 120.0, "filtro": 15.0, "planta_theta": 19.0, "passo": 1.0, "duracao": 800.0,
                   "semente": 7, "ruido": 0.0}),
    ("exemplo-1", {"planta_tau2": 10.0, "modelo": "informado", "modelo_K": 0.002, "modelo_tau1": 190.0,
                   "modelo_tau2": 8.0, "modelo_theta": 27.0, "tempo_imc": 15.0, "limite_min": -500.0,
                   "limite_max": 5000.0, "ruido": 0.1, "casos": list(CASOS)}),
    # Atraso real além do que o PID B tolera com o modelo identificado (θ ≈ 25 s): malha instável.
    ("monografia-pid-b", {"planta_theta": 45.0, "modelo": "P1D", "duracao": 1500.0, "casos": ["Com preditor"]}),
]


def parametros_do_exemplo(nome, alteracoes=None):
    return {**BASE, **EXEMPLOS[nome][1], **(alteracoes or {})}


def celulas_de_codigo():
    """Células até a definição de estudo_preditor_smith, sem a instalação de pacotes."""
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
    ipywidgets.interactive_output = lambda *argumentos, **opcoes: None
    IPython.display.display = lambda *argumentos, **opcoes: None
    contexto = {"__name__": "tempo_morto_notebook", "display": IPython.display.display}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas_de_codigo():
            codigo = codigo.replace("from IPython.display import display", "")
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            matplotlib.pyplot.close("all")
    if "estudo_preditor_smith" not in contexto:
        raise RuntimeError("O notebook não definiu estudo_preditor_smith.")
    return contexto


def processo(K, constantes, theta):
    return {"ganho": float(K), "constantes": [float(c) for c in constantes if c > 0], "atraso": float(theta)}


def argumentos(nb, p):
    """Traduz os parâmetros da página para os argumentos de estudo_preditor_smith."""
    planta = processo(p["planta_K"], (p["planta_tau1"], p["planta_tau2"], p["planta_tau3"]), p["planta_theta"])
    if p["modelo"] in ("P1D", "P2D", "P3D"):
        modelo = nb["candidatos"][p["modelo"]]
    elif p["modelo"] == "planta":
        modelo = None
    else:
        modelo = processo(p["modelo_K"], (p["modelo_tau1"], p["modelo_tau2"], p["modelo_tau3"]), p["modelo_theta"])
    if p["controlador"] in ("imc", "simc"):
        controlador = p["controlador"]
    elif p["controlador"] == "informado":
        com = (p["Kc_com"], p["Ti_com"])
        controlador = {"Sem preditor": (p["Kc_sem"], p["Ti_sem"]), "Com preditor": com, "Ideal": com}
    else:
        P, I = nb["pids_monografia"][p["controlador"]]
        controlador = (P, P / I)
    s = nb["s"]
    return dict(
        planta=planta, modelo=modelo, controlador=controlador, tempo_imc=p["tempo_imc"],
        filtro=1 / (p["filtro"] * s + 1) if p["filtro"] > 0 else None,
        referencia=p["referencia"], instante_referencia=p["instante_referencia"],
        inclinacao=p["inclinacao"] or None,
        carga_entrada=p["carga_entrada"], carga_saida=p["carga_saida"], instante_carga=p["instante_carga"],
        ruido=p["ruido"], semente=int(p["semente"]),
        limites=(p["limite_min"], p["limite_max"]) if p["limitar"] else None,
        duracao=p["duracao"], passo=p["passo"], casos=tuple(p["casos"]), mostrar=False)


def numero(valor):
    valor = float(valor)
    return valor if np.isfinite(valor) else None


def resultado_do_notebook(nb, p):
    estudo = nb["estudo_preditor_smith"](**argumentos(nb, p))
    casos = {}
    for caso, sinais in estudo["respostas"].items():
        m = estudo["indicadores"][caso]
        casos[caso] = {
            "Kc": float(m["Kc"]), "Ti": float(m["Ti"]), "estavel": bool(sinais["estavel"]),
            "metricas": {chave: numero(m[chave]) for chave in ("IAE", "sobressinal", "acomodacao", "u_max")},
            "y": [round(float(v), 9) for v in sinais["y"][::AMOSTRAGEM_REFERENCIA]] if sinais["estavel"] else [],
            "u": [round(float(v), 9) for v in sinais["u"][::AMOSTRAGEM_REFERENCIA]] if sinais["estavel"] else [],
        }
    return {"parametros": p, "casos": casos}


def montar_dados():
    nb = executar_notebook()
    normal = np.random.default_rng(SEMENTE).standard_normal(AMOSTRAS_RUIDO)
    if not np.array_equal(np.random.default_rng(SEMENTE).normal(0, .05, 3001), .05 * normal[:3001]):
        raise RuntimeError("O ruído do notebook não segue a sequência normal esperada.")
    candidatos = {}
    for nome, modelo in nb["candidatos"].items():
        candidatos[nome] = {
            "K": float(modelo["ganho"]), "constantes": [float(c) for c in modelo["constantes"]],
            "theta": float(modelo["atraso"]), "parametros": int(modelo["parametros"]),
            "fit_ajuste": float(nb["avaliar_modelo"](modelo, nb["ensaio_ajuste"])[0]),
            "fit_escolha": float(nb["avaliar_modelo"](modelo, nb["ensaio_escolha"])[0]),
            "fit_validacao": float(nb["avaliar_modelo"](modelo, nb["ensaio_validacao"])[0]),
        }
    plantas = {str(v): {"K": float(p["ganho"]), "tau": float(p["constantes"][0]), "theta": float(p["atraso"])}
               for v, p in nb["plantas"].items()}
    BASE.update(planta_K=plantas["400"]["K"], planta_tau1=plantas["400"]["tau"])
    return {
        "origem": "estrategias/06_tempo_morto_smith/toolbox.ipynb",
        "monografia": {"titulo": "Santa Clara (2015), Análise de um compensador de tempo morto na malha de temperatura da PD3 da SMAR",
                       "url": "https://www3.dti.ufv.br/sig_del/consultar/download/293"},
        "plantas": plantas,
        "tempos_mortos": {str(v): list(par) for v, par in nb["tempos_mortos"].items()},
        "atraso_monografia": float(nb["atraso_monografia"]),
        "potencia_maxima": float(nb["potencia_maxima"]),
        "identificacao": {"escolhido": nb["estrutura_escolhida"], "candidatos": candidatos,
                          "rmse_validacao": float(nb["rmse_validacao"]), "ruido_ensaio": 0.15},
        "pids_monografia": {n: [float(P), float(I)] for n, (P, I) in nb["pids_monografia"].items()},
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
        "// Gerado por estudos/gerar_tempo_morto.py a partir do notebook de tempo morto. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)}.")
    for modelo, c in dados["identificacao"]["candidatos"].items():
        print(f"  {modelo}: K={c['K']:.5f} τ={c['constantes']} θ={c['theta']:.2f} FIT val. {c['fit_validacao']:.2f}%")
    for caso in dados["referencias"]:
        print("  ", {nome: ("instável" if not r["estavel"] else round(r["metricas"]["IAE"], 1))
                     for nome, r in caso["casos"].items()})


if __name__ == "__main__":
    main()
