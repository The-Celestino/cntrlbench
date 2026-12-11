"""Gera os dados do laboratório de LQR (pêndulo invertido) a partir do notebook.

O notebook ``docs/downloads/notebooks/lqr.ipynb`` é a fonte: este script executa as
células de projeto (Riccati diferencial em ``lqr_mao``, ``ct.lqr``, modelo de Lagrange,
linearização e ``simular``) e grava ``toolbox-controle/site/lqr-dados.js``.

O laboratório em JavaScript (``lqr.js``) refaz as contas no navegador para qualquer
combinação de parâmetros. Os casos de referência gravados aqui são calculados pelas
funções do próprio notebook e servem para conferir o laboratório.

Uso: python estudos/gerar_lqr.py
"""

from contextlib import chdir
import json
from pathlib import Path
import tempfile

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
NOTEBOOK = RAIZ / "docs/downloads/notebooks/lqr.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/lqr-dados.js"

# Valores das células de parâmetros do notebook (seções 3.1, 4.1, 4.3, 5.1 e 5.2).
PADRAO = {
    "M_carro": 0.618, "m_haste": 0.157, "l_cm": 0.160, "g_grav": 9.810, "I_haste": 3.496e-4, "b_atrito": 0.100,
    "Q_xc": 20.0, "Q_vxc": 0.0, "Q_theta": 9.0, "Q_vtheta": 0.0, "R": 1.0,
    "THETA0": 10.0, "tf": 8.0, "DT": 0.002,
    "angulo_1": 5.0, "angulo_2": 20.0, "angulo_3": 35.0, "angulo_4": 50.0, "tf_angulos": 6.0,
    "varredura_inicio": 1.0, "varredura_fim": 89.0, "varredura_passo": 1.0, "tf_varredura": 10.0,
}
# Combinações conferidas entre o notebook e o laboratório.
CASOS_REFERENCIA = {
    "Estudo de referência (padrão do notebook)": {},
    "Pesos maiores e ângulos maiores": {"Q_xc": 100.0, "Q_vxc": 1.0, "Q_theta": 50.0, "Q_vtheta": 2.0, "R": 0.5,
                                        "THETA0": 25.0, "angulo_1": 10.0, "angulo_2": 30.0, "angulo_3": 45.0,
                                        "angulo_4": 60.0},
    "Outra planta e passo menor": {"M_carro": 1.2, "m_haste": 0.3, "l_cm": 0.25, "I_haste": 6e-4, "b_atrito": 0.2,
                                   "Q_xc": 5.0, "Q_theta": 20.0, "R": 2.0, "THETA0": 15.0, "tf": 6.0, "DT": 0.001,
                                   "angulo_1": 5.0, "angulo_2": 15.0, "angulo_3": 25.0, "angulo_4": 40.0,
                                   "tf_angulos": 5.0, "varredura_fim": 80.0, "varredura_passo": 2.0,
                                   "tf_varredura": 8.0},
    "Sem peso na posição do carro": {"Q_xc": 0.0},
}
SALTO = 25  # uma amostra a cada 25 passos nas séries gravadas para conferência


def celulas_de_codigo():
    """Células de código do notebook, sem a instalação (%pip) e sem a célula das caixas de seleção."""
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    celulas = []
    for celula in dados["cells"]:
        if celula["cell_type"] != "code":
            continue
        codigo = "".join(celula["source"])
        if "import ipywidgets" in codigo:
            continue
        linhas = [linha for linha in codigo.splitlines() if not linha.lstrip().startswith("%")]
        celulas.append("\n".join(linhas))
    return celulas


def executar_notebook():
    contexto = {"__name__": "lqr_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta):
        for codigo in celulas_de_codigo():
            exec(compile(codigo, str(NOTEBOOK), "exec"), contexto)
            plt.close("all")
    return contexto


def numero(v, casas=12):
    v = float(v)
    if np.isnan(v):
        return None
    if np.isinf(v):
        return "inf" if v > 0 else "-inf"
    return round(v, casas)


def lista(valores, casas=12):
    return [numero(v, casas) for v in np.ravel(valores)]


def complexos(valores):
    return [[numero(z.real), numero(z.imag)] for z in np.sort_complex(np.asarray(valores, complex))]


def calcular_caso(nb, ajustes):
    """Repete, para um conjunto de parâmetros, as contas das seções 3 a 5 do notebook."""
    sp, ct = nb["sp"], nb["ct"]
    p = {**PADRAO, **ajustes}
    valores = {nb["M_"]: p["M_carro"], nb["m_"]: p["m_haste"], nb["l_"]: p["l_cm"], nb["g_"]: p["g_grav"],
               nb["I_"]: p["I_haste"], nb["b_"]: p["b_atrito"]}
    estado = (nb["xps"], nb["ths"], nb["thps"], nb["f_"])
    xpp = sp.lambdify(estado, nb["xpp_expr"].subs(valores), "numpy")
    thpp = sp.lambdify(estado, nb["thpp_expr"].subs(valores), "numpy")

    def f_nl(x, u):
        xp, th, thp, f = x[..., 1], x[..., 2], x[..., 3], u[..., 0]
        return np.stack([xp, xpp(xp, th, thp, f), thp, thpp(xp, th, thp, f)], axis=-1)

    A = np.array(nb["A_sym"].subs(valores), dtype=float)
    B = np.array(nb["B_sym"].subs(valores), dtype=float)
    f_lin = lambda x, u: x @ A.T + u @ B.T  # noqa: E731
    Q = np.diag([p["Q_xc"], p["Q_vxc"], p["Q_theta"], p["Q_vtheta"]])
    R = np.array([[p["R"]]])
    caso = {"parametros": p, "A": lista(A), "B": lista(B), "polos_malha_aberta": complexos(np.linalg.eigvals(A)),
            "posto_controlabilidade": int(np.linalg.matrix_rank(nb["matriz_controlabilidade"](A, B))),
            "posto_observabilidade_sensores": int(np.linalg.matrix_rank(
                nb["matriz_observabilidade"](A, nb["C_sensores"])))}
    try:
        res = nb["lqr_mao"](A, B, Q, R)
    except ValueError as erro:
        caso["erro"] = str(erro)
        return caso
    K_mao = res["K"]
    K_ct, P_ct, polos_ct = ct.lqr(A, B, Q, R)
    K_ct, P_ct = np.asarray(K_ct), np.asarray(P_ct)
    K_estudo = nb["K_estudo"]
    caso["riccati"] = {"K": lista(K_mao), "P": lista(res["P"]), "polos": complexos(res["polos"]),
                       "passos": int(res["passos"]), "tau": numero(res["tau"]), "residuo": numero(res["residuo"], 20),
                       "posto_c": int(res["posto_c"]), "posto_o": int(res["posto_o"])}
    caso["control"] = {"K": lista(K_ct), "P": lista(P_ct), "polos": complexos(polos_ct)}

    simular, acomodacao, caiu = nb["simular"], nb["tempo_acomodacao"], nb["caiu"]
    x0 = [0, 0, np.deg2rad(p["THETA0"]), 0]
    t, X_mao, U_mao, _ = simular(f_nl, K_mao, x0, tf=p["tf"], dt=p["DT"], parar=caiu)
    _, X_ct, U_ct, _ = simular(f_nl, K_ct, x0, tf=p["tf"], dt=p["DT"], parar=caiu)
    _, X_est, _, _ = simular(f_nl, K_estudo, x0, tf=p["tf"], dt=p["DT"], parar=caiu)
    series = {"x": 100*X_mao[:, 0, 0], "xp": 100*X_mao[:, 0, 1], "th": np.rad2deg(X_mao[:, 0, 2]),
              "thp": np.rad2deg(X_mao[:, 0, 3]), "f": U_mao[:, 0, 0]}
    series_ct = {"x": 100*X_ct[:, 0, 0], "xp": 100*X_ct[:, 0, 1], "th": np.rad2deg(X_ct[:, 0, 2]),
                 "thp": np.rad2deg(X_ct[:, 0, 3]), "f": U_ct[:, 0, 0]}
    caso["planta_nao_linear"] = {
        "salto": SALTO,
        "series": {k: lista(v[::SALTO], 10) for k, v in series.items()},
        "resumo": {k: {"maximo": numero(v.max()), "t_maximo": numero(t[np.argmax(v)]), "minimo": numero(v.min()),
                       "t_minimo": numero(t[np.argmin(v)]), "acomodacao": numero(acomodacao(t, v)),
                       "diferenca": numero(np.max(np.abs(v - series_ct[k])), 20)}
                   for k, v in series.items()},
        "acomodacao_K_estudo": [numero(acomodacao(t, X_est[:, 0, 0])), numero(acomodacao(t, X_est[:, 0, 2]))],
    }
    polos_estudo = np.linalg.eigvals(A - B @ K_estudo)
    caso["polos_K_estudo"] = complexos(polos_estudo)

    angulos = [p["angulo_1"], p["angulo_2"], p["angulo_3"], p["angulo_4"]]
    x0s = np.array([[0, 0, np.deg2rad(a), 0] for a in angulos])
    t_ang, Xn, Un, caiu_n = simular(f_nl, K_mao, x0s, tf=p["tf_angulos"], dt=p["DT"], parar=caiu)
    _, Xl, Ul, _ = simular(f_lin, K_mao, x0s, tf=p["tf_angulos"], dt=p["DT"])
    linhas = []
    for i, a in enumerate(angulos):
        ok = ~np.isnan(Xn[:, i, 2])
        linhas.append({"angulo": a, "caiu": bool(caiu_n[i]),
                       "erro_theta": numero(np.rad2deg(np.max(np.abs(Xn[ok, i, 2] - Xl[ok, i, 2])))),
                       "erro_pct": numero(100*np.max(np.abs(Xn[ok, i, 2] - Xl[ok, i, 2]))/np.deg2rad(a)),
                       "menor_theta_nl": numero(np.rad2deg(np.nanmin(Xn[:, i, 2]))),
                       "menor_theta_lin": numero(np.rad2deg(np.min(Xl[:, i, 2]))),
                       "pico_x_nl": numero(100*np.nanmax(Xn[:, i, 0])), "pico_x_lin": numero(100*np.max(Xl[:, i, 0])),
                       "pico_v_nl": numero(100*np.nanmax(np.abs(Xn[:, i, 1]))),
                       "pico_v_lin": numero(100*np.max(np.abs(Xl[:, i, 1]))),
                       "theta_nl": lista(np.rad2deg(Xn[::SALTO, i, 2]), 10)})
    caso["angulos"] = linhas

    varredura = np.arange(p["varredura_inicio"], p["varredura_fim"] + p["varredura_passo"]/2, p["varredura_passo"])
    x0v = np.zeros((len(varredura), 4))
    x0v[:, 2] = np.deg2rad(varredura)
    t_v, Xvn, _, caiu_v = simular(f_nl, K_mao, x0v, tf=p["tf_varredura"], dt=p["DT"], parar=caiu)
    _, Xvl, _, _ = simular(f_lin, K_mao, x0v, tf=p["tf_varredura"], dt=p["DT"])
    recupera = (~caiu_v) & (np.abs(Xvn[-1, :, 2]) < np.deg2rad(1))
    falhas = np.flatnonzero(~recupera)
    limite = varredura[falhas[0] - 1] if len(falhas) else varredura[-1]
    erro = np.full(len(varredura), np.nan)
    erro[recupera] = 100*np.nanmax(np.abs(Xvn[:, recupera, 2] - Xvl[:, recupera, 2]), axis=0)/np.deg2rad(varredura[recupera])
    caso["varredura"] = {
        "angulos": lista(varredura), "recupera": [bool(v) for v in recupera], "limite": numero(limite),
        "erro": lista(erro, 8),
        "pico_x_nl": lista(np.where(recupera, 100*np.nanmax(np.abs(Xvn[:, :, 0]), axis=0), np.nan), 8),
        "pico_x_lin": lista(100*np.max(np.abs(Xvl[:, :, 0]), axis=0), 8),
        "pico_v_nl": lista(np.where(recupera, 100*np.nanmax(np.abs(Xvn[:, :, 1]), axis=0), np.nan), 8),
        "pico_v_lin": lista(100*np.max(np.abs(Xvl[:, :, 1]), axis=0), 8),
        "acomodacao_nl": lista([acomodacao(t_v, Xvn[:, i, 2]) if recupera[i] else np.nan
                                for i in range(len(varredura))], 8),
        "acomodacao_lin": lista([acomodacao(t_v, Xvl[:, i, 2]) for i in range(len(varredura))], 8),
    }
    return caso


def montar_dados():
    nb = executar_notebook()
    ct, sp = nb["ct"], nb["sp"]
    # Conferência: o caso padrão reconstruído aqui repete as variáveis do próprio notebook.
    padrao = calcular_caso(nb, {})
    assert np.allclose(padrao["riccati"]["K"], np.ravel(nb["K_mao"]), rtol=0, atol=1e-12)
    assert np.allclose(padrao["control"]["K"], np.ravel(nb["K_ct"]), rtol=0, atol=1e-12)
    assert padrao["varredura"]["limite"] == float(nb["limite"])
    referencias = []
    for nome, ajustes in CASOS_REFERENCIA.items():
        caso = padrao if not ajustes else calcular_caso(nb, ajustes)
        referencias.append({"nome": nome, **caso})
    return {
        "origem": "docs/downloads/notebooks/lqr.ipynb",
        "versoes": {"python-control": ct.__version__, "numpy": np.__version__, "sympy": sp.__version__},
        "estudo": {
            "referencia": "G. F. Abati, orientado por M. A. Meggiolaro: Simulação e Validação Experimental de Controle "
                          "PID e LQR em um Sistema Sub-Atuado com Pêndulo Invertido. Projeto de Graduação, PUC-Rio, 2020.",
            "url": "https://www.maxwell.vrac.puc-rio.br/51176/51176.PDF",
            "A": lista(nb["A_estudo"]), "B": lista(nb["B_estudo"]),
            "polos_malha_aberta": [8.3095, 0.0, -0.12908, -8.339],
            "K": lista(nb["K_estudo"]),
            "acomodacao_experimento": 4.0,
        },
        "sensores": nb["C_sensores"].tolist(),
        "padrao": PADRAO,
        "referencias": referencias,
    }


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    SAIDA.write_text(
        "// Gerado por estudos/gerar_lqr.py a partir do notebook do LQR no pêndulo invertido. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)} "
          f"({len(dados['referencias'])} casos de referência, {SAIDA.stat().st_size/1024:.0f} kB).")
    for caso in dados["referencias"]:
        if "erro" in caso:
            print(f"  {caso['nome']}: {caso['erro']}")
        else:
            print(f"  {caso['nome']}: K = {caso['riccati']['K']}, passos = {caso['riccati']['passos']}, "
                  f"limite = {caso['varredura']['limite']}°")


if __name__ == "__main__":
    main()
