"""Gera os dados do laboratório de controle em cascata a partir do notebook.

O notebook ``estrategias/01_controle_cascata/toolbox.ipynb`` é a fonte: este script executa as células de
código (sem desenhar os painéis interativos) e grava ``toolbox-controle/site/cascata-dados.js`` com:

- os modelos P1D, P2D, P3D e P2ZD identificados nos canais secundário (P → x) e primário (x → y), com o
  FIT de cada ensaio e a escolha por parcimônia;
- a planta do artigo (Franklin, Santos e Araújo, 2020) e os pontos de partida da página, entre eles o
  painel do notebook e os Exemplos 2 (reator encamisado) e 3 (variáveis trocadas);
- casos de referência calculados pelas funções do notebook (``projetar_cascata``,
  ``verificar_velocidade_malhas`` e ``simular_malhas``), para conferir a página (``cascata.js``).

Cada parâmetro da página corresponde a uma entrada dessas funções ou de ``SistemaCascata``; ``montar``
faz a tradução. O filtro da derivada (N) é o argumento ``n_filtro`` de ``controlador_pid``.

Uso: python estudos/gerar_cascata.py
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
NOTEBOOK = RAIZ / "estrategias/01_controle_cascata/toolbox.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/cascata-dados.js"
AMOSTRAGEM_REFERENCIA = 20      # séries de referência a cada 20 amostras
MALHAS = ("Malha simples", "Cascata")
SINAIS = ("ysp1", "d2", "d1")
# K(Tz s + 1)e^(−θs)/[(τa s + 1)^na (τb s + 1)^nb], com mais polos que zeros: com Gp2 ou Gp1 biprópria ou
# estática, interconnect pode acusar "algebraic loop detected" no notebook.
BLOCOS_COMPLETOS = ("gp2", "gp1")
BLOCOS_SIMPLES = ("gv", "gm2", "gm1", "gd2", "gd1")       # K e^(−θs)/(τ s + 1); τ = 0 é ganho puro

# Parâmetros da página: um campo para cada entrada do notebook.
BASE = {
    "gp2_K": 3.0, "gp2_Tz": 0.0, "gp2_tau_a": 13.3, "gp2_n_a": 1, "gp2_tau_b": 0.0, "gp2_n_b": 0, "gp2_theta": 3.0,
    "gp1_K": 10.0, "gp1_Tz": -5.0, "gp1_tau_a": 30.0, "gp1_n_a": 3, "gp1_tau_b": 10.0, "gp1_n_b": 2, "gp1_theta": 5.0,
    **{f"{b}_{c}": v for b in BLOCOS_SIMPLES for c, v in (("K", 1.0), ("tau", 0.0), ("theta", 0.0))},
    "km1": 0.0, "unidade": "s",
    "modelo_secundaria": "P1D", "modelo_primaria": "P1D",
    "tipo_sec": "PI", "lambda_sec": 10.0, "tipo_pri": "PI", "lambda_pri": 120.0, "lambda_simples": 0.0,
    "n_filtro": 10.0, "ordem_pade": 3,
    **{f"{s}_{c}": v for s in SINAIS for c, v in (("forma", "nenhum"), ("amplitude", 0.1), ("inicio", 100.0),
                                                      ("duracao", 200.0), ("periodo", 200.0))},
    "ysp1_forma": "degrau",
    "duracao": 1600.0, "passo": 1.0, "limiar": 0.02, "razao_minima": 3.0,
    "malhas": list(MALHAS),
}

REATOR = {
    "gv_K": 1.0, "gv_tau": .5, "gp2_K": 2.0, "gp2_tau_a": 4.0, "gp2_theta": .5,
    "gp1_K": .8, "gp1_Tz": 0.0, "gp1_tau_a": 15.0, "gp1_n_a": 1, "gp1_tau_b": 6.0, "gp1_n_b": 1, "gp1_theta": 2.0,
    "gd2_K": 1.5, "gd2_tau": 4.0, "gd1_K": .5, "gd1_tau": 12.0, "gm2_tau": .3, "gm1_tau": 1.0,
    "unidade": "min", "modelo_secundaria": "planta", "modelo_primaria": "planta",
    "tipo_sec": "P", "tipo_pri": "PID", "lambda_sec": 0.0, "lambda_pri": 0.0,
    "ysp1_forma": "nenhum", "d2_forma": "degrau", "d2_amplitude": 1.0, "d2_inicio": 10.0,
    "duracao": 150.0, "passo": .1,
}
TROCADO = {
    "gp2_K": 1.0, "gp2_tau_a": 50.0, "gp2_theta": 5.0,
    "gp1_K": 2.0, "gp1_Tz": 0.0, "gp1_tau_a": 5.0, "gp1_n_a": 1, "gp1_tau_b": 0.0, "gp1_n_b": 0, "gp1_theta": 1.0,
    "modelo_secundaria": "planta", "modelo_primaria": "planta", "lambda_sec": 0.0, "lambda_pri": 0.0,
    "ysp1_amplitude": 1.0, "ysp1_inicio": 20.0, "duracao": 600.0, "passo": .5,
}
# Pontos de partida da página. "painel" é o painel do notebook com os valores iniciais.
EXEMPLOS = {
    "painel": ("Painel do notebook: degrau de 0,1 em Ysp1 aos 100 s", {}),
    "d2": ("Painel: perturbação D2 (secundária), degrau de 0,1", {"ysp1_forma": "nenhum", "d2_forma": "degrau"}),
    "d1": ("Painel: perturbação D1 (primária), degrau de 0,1", {"ysp1_forma": "nenhum", "d1_forma": "degrau"}),
    "disturbios": ("Inserir distúrbios: D2 senoidal e pulso em D1", {
        "ysp1_forma": "nenhum", "d2_forma": "senoide", "d2_amplitude": .05, "d2_periodo": 300.0,
        "d1_forma": "pulso", "d1_amplitude": .1, "d1_inicio": 900.0, "d1_duracao": 200.0}),
    "lambda-300": ("Experimente 3: λ secundário de 300 s, perturbação D2", {
        "ysp1_forma": "nenhum", "d2_forma": "degrau", "lambda_sec": 300.0}),
    "secundario-p": ("Experimente 4: secundário P, perturbação D2", {
        "ysp1_forma": "nenhum", "d2_forma": "degrau", "tipo_sec": "P"}),
    "reator": ("Exemplo 2: reator encamisado, secundário P e primário PID (min)", REATOR),
    "trocado": ("Exemplo 3: variáveis trocadas (secundária mais lenta)", TROCADO),
}
PADRAO = "painel"

# Casos conferidos entre o notebook e a página (exemplo de partida + alterações).
CASOS_REFERENCIA = [
    *((nome, {}) for nome in EXEMPLOS),
    ("painel", {"tipo_pri": "PID", "lambda_pri": 60.0, "n_filtro": 5.0}),
    ("d2", {"modelo_secundaria": "P2ZD", "modelo_primaria": "P3D", "lambda_sec": 0.0, "lambda_simples": 200.0}),
    ("d2", {"modelo_secundaria": "planta", "modelo_primaria": "planta", "ordem_pade": 5, "passo": 2.0,
            "d2_forma": "rampa", "d2_duracao": 300.0, "malhas": ["Cascata"]}),
    ("painel", {"gv_K": 1.2, "gv_tau": 2.0, "gv_theta": 1.0, "gm2_tau": 1.0, "gm2_theta": .5, "gm1_K": 2.0,
                "gm1_tau": 5.0, "km1": 1.5, "gd2_K": 1.5, "gd2_tau": 4.0, "gd2_theta": 2.0, "gd1_K": .5,
                "gd1_tau": 12.0, "ysp1_forma": "senoide", "ysp1_periodo": 400.0, "d2_forma": "pulso",
                "d2_inicio": 500.0, "d2_amplitude": -.1, "d1_forma": "rampa", "d1_inicio": 800.0}),
    ("painel", {"gp2_tau_b": 4.0, "gp2_n_b": 2, "gp2_Tz": 2.0, "gp1_theta": 15.0, "tipo_sec": "PID",
                "tipo_pri": "P", "lambda_sec": 5.0, "lambda_pri": 300.0, "duracao": 2000.0, "limiar": .05,
                "razao_minima": 5.0, "malhas": ["Malha simples"]}),
    # PID secundário com λ muito pequeno: a malha secundária do modelo fica instável e o projeto para.
    ("d2", {"modelo_secundaria": "planta", "tipo_sec": "PID", "lambda_sec": .1}),
    # PID primário agressivo: as duas malhas fecham instáveis na planta real.
    ("painel", {"tipo_pri": "PID", "lambda_pri": 5.0}),
    # Zero lento na etapa rápida: a redução por momentos avisa que a malha é dominada por atraso.
    ("d2", {"gp2_Tz": 20.0, "gp2_tau_b": 1.0, "gp2_n_b": 1, "modelo_secundaria": "planta"}),
]


def parametros_do_exemplo(nome, alteracoes=None):
    return {**BASE, **EXEMPLOS[nome][1], **(alteracoes or {})}


def celulas_de_codigo():
    """Células de código do notebook até o painel, sem a instalação de pacotes nem os exemplos finais."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        celulas.append("\n".join(linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")))
        if "def painel_cascata(" in codigo:
            break
    return celulas


def executar_notebook():
    import ipywidgets
    import IPython.display
    # Sem interface: os menus e painéis do notebook não são desenhados.
    ipywidgets.interactive_output = lambda *argumentos, **opcoes: None
    IPython.display.display = lambda *argumentos, **opcoes: None
    contexto = {"__name__": "cascata_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
        for codigo in celulas_de_codigo():
            codigo = codigo.replace("from IPython.display import HTML, display", "from IPython.display import HTML")
            contexto["display"] = IPython.display.display
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            plt.close("all")
    for nome in ("projetar_cascata", "verificar_velocidade_malhas", "simular_malhas", "candidatos"):
        if nome not in contexto:
            raise RuntimeError(f"O notebook não definiu {nome}.")
    return contexto


def polinomio(K, Tz, constantes):
    numerador = K * np.array([Tz, 1.]) if Tz else np.array([K])
    denominador = np.array([1.])
    for tau, n in constantes:
        for _ in range(int(n) if tau > 0 else 0):
            denominador = np.convolve(denominador, [tau, 1.])
    return numerador, denominador


def bloco(nb, p, nome):
    controle = nb["controle"]
    if nome in BLOCOS_COMPLETOS:
        num, den = polinomio(p[f"{nome}_K"], p[f"{nome}_Tz"],
                             ((p[f"{nome}_tau_a"], p[f"{nome}_n_a"]), (p[f"{nome}_tau_b"], p[f"{nome}_n_b"])))
    else:
        num, den = polinomio(p[f"{nome}_K"], 0., ((p[f"{nome}_tau"], 1),))
    return nb["Processo"](controle.tf(num, den), p[f"{nome}_theta"])


def montar(nb, p):
    """Planta, modelo de projeto e argumentos de projetar_cascata a partir dos parâmetros da página."""
    blocos = {nome: bloco(nb, p, nome) for nome in (*BLOCOS_COMPLETOS, *BLOCOS_SIMPLES)}
    planta = nb["SistemaCascata"](**blocos, km1=p["km1"] or None, nome_secundaria="x", nome_primaria="y",
                                  unidade_tempo=p["unidade"])
    modelo = {}
    if p["modelo_secundaria"] == "planta":
        modelo.update(gp2=planta.gp2, gv=planta.gv, gm2=planta.gm2)
    else:
        modelo["gp2"] = nb["processo_identificado"](nb["candidatos"]["secundaria"][p["modelo_secundaria"]])
    if p["modelo_primaria"] == "planta":
        modelo.update(gp1=planta.gp1, gm1=planta.gm1)
    else:
        modelo["gp1"] = nb["processo_identificado"](nb["candidatos"]["primaria"][p["modelo_primaria"]])
    modelo = nb["SistemaCascata"](**modelo, nome_secundaria="x", nome_primaria="y", unidade_tempo=p["unidade"])
    projeto = dict(tipo_secundario=p["tipo_sec"], tipo_primario=p["tipo_pri"],
                   lambda_secundario=p["lambda_sec"] or None, lambda_primario=p["lambda_pri"] or None,
                   lambda_simples=p["lambda_simples"] or None, ordem_pade=int(p["ordem_pade"]))
    return planta, modelo, projeto


def tempo_do_ensaio(p):
    return np.linspace(0, p["duracao"], int(round(p["duracao"] / p["passo"])) + 1)


def sinais(nb, p, tempo):
    return {s: (None if p[f"{s}_forma"] == "nenhum" else nb["sinal_perturbacao"](
        tempo, p[f"{s}_forma"], p[f"{s}_amplitude"], p[f"{s}_inicio"],
        duracao=p[f"{s}_duracao"], periodo=p[f"{s}_periodo"])) for s in SINAIS}


def numero(valor):
    valor = float(valor)
    return valor if np.isfinite(valor) else None


def controlador(c):
    m = c["modelo"]
    return {"tipo": c["tipo"], "lambda": float(c["lambda"]), "Kc": float(c["Kc"]),
            "Ti": numero(c["Ti"]) if c["Ti"] else None, "Td": numero(c["Td"]) if c["Td"] else None,
            "modelo": [float(m.ganho), float(m.constante), float(m.atraso)]}


def resultado_do_notebook(nb, p):
    planta, modelo, argumentos = montar(nb, p)
    pid = nb["controlador_pid"]
    padrao = pid.__defaults__
    pid.__defaults__ = (None, None, float(p["n_filtro"]))
    saida = io.StringIO()
    try:
        with redirect_stdout(saida):
            projeto = nb["projetar_cascata"](modelo, **argumentos)
    except ValueError as erro:
        return {"parametros": p, "erro": str(erro), "avisos": saida.getvalue().strip().splitlines()}
    finally:
        pid.__defaults__ = padrao
    verificacao = nb["verificar_velocidade_malhas"](planta, projeto, p["limiar"], p["razao_minima"], mostrar=False)
    tempo = tempo_do_ensaio(p)
    resultado = nb["simular_malhas"](planta, projeto, tempo, **sinais(nb, p, tempo))
    malhas = {}
    for nome in p["malhas"]:
        r = resultado["malhas"][nome]
        estavel = nb["_estavel"](nb["montar_malha"](planta, projeto, nome == "Cascata"))
        amostra = slice(None, None, AMOSTRAGEM_REFERENCIA)
        malhas[nome] = {
            "estavel": estavel,
            "IAE": float(np.trapezoid(np.abs(resultado["ysp1"] - r["y1"]), tempo)),
            **{chave: [round(float(v), 10) for v in r[chave][amostra]] for chave in r},
        }
    return {
        "parametros": p, "avisos": saida.getvalue().strip().splitlines(),
        "km1": float(planta.km1),
        "projeto": {nome: controlador(projeto[nome]) for nome in ("secundario", "primario", "simples")},
        "verificacao": {"tempos": {teste: [numero(t) for t in tempos] for teste, tempos in verificacao["tempos"].items()},
                        "razao": numero(verificacao["razao"]), "falhas": verificacao["falhas"]},
        "malhas": malhas,
    }


def montar_dados():
    nb = executar_notebook()
    # A planta parametrizada da página é a mesma planta_real do notebook.
    planta, _, _ = montar(nb, BASE)
    for nome in BLOCOS_COMPLETOS:
        a, b = getattr(planta, nome), getattr(nb["planta_real"], nome)
        num_a, den_a = (np.ravel(v[0][0]) for v in nb["controle"].tfdata(a.sem_atraso))
        num_b, den_b = (np.ravel(v[0][0]) for v in nb["controle"].tfdata(b.sem_atraso))
        if not (np.allclose(num_a, num_b) and np.allclose(den_a, den_b) and a.atraso == b.atraso):
            raise RuntimeError(f"{nome}: a planta da página difere da planta_real do notebook.")
    identificacao = {}
    for canal in ("secundaria", "primaria"):
        candidatos = {}
        for nome, m in nb["candidatos"][canal].items():
            numerador, denominador = nb["funcao_modelo"](m)
            ensaios = nb["ensaios"][canal]
            candidatos[nome] = {
                "K": float(m["ganho"]), "constantes": [float(c) for c in m["constantes"]],
                "zero": float(m["zero"]), "theta": float(m["atraso"]), "parametros": int(m["parametros"]),
                "num": [float(v) for v in numerador], "den": [float(v) for v in denominador],
                **{f"fit_{etapa}": float(nb["avaliar_modelo"](m, ensaios[etapa])[0])
                   for etapa in ("ajuste", "escolha", "validacao")},
                "rmse_validacao": float(nb["avaliar_modelo"](m, ensaios["validacao"])[1]),
            }
        identificacao[canal] = {"escolhido": nb["escolhidos"][canal], "candidatos": candidatos}
    return {
        "origem": "estrategias/01_controle_cascata/toolbox.ipynb",
        "artigo": {"titulo": "Franklin, Santos e Araújo (2020), eqs. 20–21",
                   "url": "https://ojs.sba.org.br/index.php/cba/article/view/1258"},
        "aviso_inversao": nb["AVISO_INVERSAO"],
        "identificacao": identificacao,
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
        "// Gerado por estudos/gerar_cascata.py a partir do notebook de controle em cascata. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)}.")
    for canal, ident in dados["identificacao"].items():
        c = ident["candidatos"][ident["escolhido"]]
        print(f"  {canal}: {ident['escolhido']} K={c['K']:.4g} τ={c['constantes']} θ={c['theta']:.3g} "
              f"FIT val. {c['fit_validacao']:.1f}%")
    for caso in dados["referencias"]:
        if "erro" in caso:
            print("   erro:", caso["erro"])
            continue
        print("  ", {n: round(m["IAE"], 2) for n, m in caso["malhas"].items()},
              {t: [round(v, 1) if v is not None else None for v in ts] for t, ts in caso["verificacao"]["tempos"].items()},
              caso["avisos"])


if __name__ == "__main__":
    main()
