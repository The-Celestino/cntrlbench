"""Piloto MATLAB → Python do rastreador LQI para o circuito RLC."""

import argparse
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.linalg import solve_continuous_are
from scipy.signal import StateSpace, step
from plotly.subplots import make_subplots
import plotly.graph_objects as go


def modelo_rlc(indutancia, capacitancia, resistencia):
    # Os estados são a corrente (A) e a tensão no capacitor (V).
    a = np.array([[-resistencia / indutancia, -1 / indutancia],
                  [1 / capacitancia, 0]])
    b = np.array([[1 / indutancia], [0]])
    c = np.array([[0, 1]])
    return a, b, c


def projetar_lqi(a, b, c):
    # Terceiro estado: integral do erro entre referência e tensão.
    a_ampliada = np.block([[a, np.zeros((2, 1))], [-c, np.zeros((1, 1))]])
    b_ampliada = np.vstack((b, [[0]]))
    controlabilidade = np.hstack((
        b_ampliada,
        a_ampliada @ b_ampliada,
        a_ampliada @ a_ampliada @ b_ampliada,
    ))
    if np.linalg.matrix_rank(controlabilidade) != 3:
        raise ValueError("O modelo ampliado não é controlável.")
    # Equivalente de lqr para os pesos do roteiro MATLAB Q=I e R=1.
    peso_atuacao = np.array([[1.0]])
    riccati = solve_continuous_are(a_ampliada, b_ampliada, np.eye(3), peso_atuacao)
    return np.linalg.solve(peso_atuacao, b_ampliada.T @ riccati)


def simular(a, b, c, ganho, tempo, referencia):
    a_ampliada = np.block([[a, np.zeros((2, 1))], [-c, np.zeros((1, 1))]])
    b_ampliada = np.vstack((b, [[0]]))
    malha_fechada = a_ampliada - b_ampliada @ ganho
    entrada_referencia = np.array([0.0, 0.0, 1.0])
    saida = np.hstack((c, [[0]]))

    # Equivalente de ode45 com RK45 adaptativo e saída na malha original.
    solucao = solve_ivp(
        lambda _, estado: malha_fechada @ estado + entrada_referencia * referencia,
        (tempo[0], tempo[-1]),
        np.zeros(3),
        t_eval=tempo,
        method="RK45",
        rtol=1e-9,
        atol=1e-11,
    )
    if not solucao.success:
        raise RuntimeError(solucao.message)
    tensao = (saida @ solucao.y).ravel()
    controle = (-ganho @ solucao.y).ravel()
    return tensao, controle, malha_fechada


def verificar_com_resposta_ao_degrau(malha_fechada, ganho, tempo, referencia, tensao, controle):
    # Confere RK45 por propagação de estado da resposta ao degrau.
    verificacoes = [
        (np.array([[0.0, 1.0, 0.0]]), tensao),
        (-ganho, controle),
    ]
    erros = []
    for matriz_saida, curva in verificacoes:
        modelo = StateSpace(malha_fechada, [[0.0], [0.0], [referencia]], matriz_saida, [[0.0]])
        _, resposta = step(modelo, T=tempo)
        erros.append(float(np.max(np.abs(resposta - curva))))
        np.testing.assert_allclose(curva, resposta, rtol=1e-7, atol=1e-7)
    return max(erros)


def gerar_relatorio(destino):
    indutancia, capacitancia, resistencia_nominal = 20.0, 0.5, 2.0
    referencia = 10.0
    tempo = np.linspace(0, 25, 251)
    a, b, c = modelo_rlc(indutancia, capacitancia, resistencia_nominal)
    ganho = projetar_lqi(a, b, c)
    tensao, controle, malha_fechada = simular(a, b, c, ganho, tempo, referencia)
    erro = verificar_com_resposta_ao_degrau(
        malha_fechada, ganho, tempo, referencia, tensao, controle
    )
    maximo_polo = np.max(np.linalg.eigvals(malha_fechada).real)
    if maximo_polo >= 0:
        raise RuntimeError("A malha nominal não é assintoticamente estável.")

    painel = make_subplots(
        rows=3, cols=1, shared_xaxes=True,
        subplot_titles=("Tensão no capacitor", "Tensão aplicada", "Erro de rastreamento"),
    )
    painel.add_trace(go.Scatter(
        x=tempo, y=np.full_like(tempo, referencia), name="Referência",
        line={"dash": "dash", "color": "#52616e"},
    ), row=1, col=1)

    # Mantém o controlador nominal para medir a sensibilidade à resistência.
    for resistencia, cor in zip((1.0, 2.0, 3.0), ("#1b4e86", "#965718", "#754273")):
        a_cenario, b_cenario, c_cenario = modelo_rlc(indutancia, capacitancia, resistencia)
        tensao, controle, _ = simular(a_cenario, b_cenario, c_cenario, ganho, tempo, referencia)
        for linha, sinal in enumerate((tensao, controle, referencia - tensao), 1):
            rotulo = f"R = {resistencia:g} Ω"
            painel.add_trace(go.Scatter(
                x=tempo, y=sinal, name=rotulo, legendgroup=rotulo, showlegend=linha == 1,
                line={"color": cor},
            ), row=linha, col=1)

    for linha in (1, 2, 3):
        painel.update_yaxes(title_text="Tensão (V)", row=linha, col=1)
    painel.update_xaxes(title_text="Tempo (s)", row=3, col=1)
    painel.update_xaxes(gridcolor="#d5e1eb", zerolinecolor="#b8cbdc")
    painel.update_yaxes(gridcolor="#d5e1eb", zerolinecolor="#b8cbdc")
    painel.update_layout(
        title="Rastreamento LQI no circuito RLC<br><sup>Varredura de resistência com ganho nominal fixo</sup>",
        template="plotly_white", height=815, hovermode="x unified",
        paper_bgcolor="#ffffff", plot_bgcolor="#f7fafd",
        font={"family": "Arial, sans-serif", "color": "#26374a", "size": 14},
    )
    documento = painel.to_html(include_plotlyjs=True, div_id="ensaio-rlc")
    documento = documento.replace("<html>", '<html lang="pt-BR">', 1)
    documento = documento.replace(
        "<head>", '<head><title>Rastreamento LQI no circuito RLC</title>'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<link rel="icon" href="data:,"><style>body{background:#ffffff}</style>', 1,
    )
    destino.write_text(documento, encoding="utf-8")
    print(f"Maior diferença absoluta entre RK45 e resposta ao degrau: {erro:.3g} V")
    print(f"Maior parte real dos polos em malha fechada: {maximo_polo:.4f} 1/s")
    print(f"Relatório interativo: {destino}")


if __name__ == "__main__":
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument(
        "--saida", type=Path, default=Path(__file__).with_name("relatorio_rlc.html"),
        help="Caminho do relatório HTML interativo.",
    )
    gerar_relatorio(argumentos.parse_args().saida)
