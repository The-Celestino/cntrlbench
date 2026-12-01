"""Portes dos três exemplos de alocação de polos da ENGF96."""

import argparse
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.linalg import expm
from scipy.signal import lsim, place_poles
import plotly.graph_objects as go
from plotly.subplots import make_subplots


def ganho_ackermann(a, b, polos):
    """Equivalente a acker para um sistema de uma entrada controlável."""
    ordem = a.shape[0]
    potencias_b = [b]
    for _ in range(1, ordem):
        potencias_b.append(a @ potencias_b[-1])
    controlabilidade = np.column_stack(potencias_b)
    if np.linalg.matrix_rank(controlabilidade) < ordem:
        raise ValueError("O par (A, B) não é controlável.")
    identidade = np.eye(ordem)
    coeficientes = np.real_if_close(np.poly(polos))
    polinomio_em_a = identidade * coeficientes[0]
    for coeficiente in coeficientes[1:]:
        polinomio_em_a = a @ polinomio_em_a + coeficiente * identidade
    ultimo = identidade[-1]
    return (np.linalg.solve(controlabilidade.T, ultimo) @ polinomio_em_a).reshape(1, -1)


def modelo_regulador():
    a = np.array([[0., 1., 0.], [0., 0., 1.], [-1., -5., -6.]])
    b = np.array([[0.], [0.], [1.]])
    c = np.array([[1., 0., 0.]])
    return a, b, c


def regulador():
    """Conversão de al_polos_regulador.m."""
    a, b, c = modelo_regulador()
    a_planta, b_planta = 1.0 * a, 1.0 * b
    polos = [-0.1, -2., -0.5]
    ganho = place_poles(a, b, polos).gain_matrix
    fechada = a - b @ ganho
    fechada_planta = a_planta - b_planta @ ganho
    tempo = np.linspace(0, 1, 101)
    x0 = np.ones(3)
    estados = np.empty((tempo.size, 3))
    saida_planta = np.empty_like(tempo)

    # O original grava x0 antes da propagação e reaproveita o estado na iteração seguinte.
    for i, instante in enumerate(tempo):
        xc = expm(fechada * instante) @ x0
        xp = expm(fechada_planta * instante) @ x0
        saida_planta[i] = (c @ xp).item()
        estados[i] = x0
        x0 = xc

    controle = (-estados @ ganho.T).ravel()
    tempo_efetivo = np.r_[0., np.cumsum(tempo[:-1])]
    _, _, estados_referencia = lsim(
        (fechada, b, np.eye(3), np.zeros((3, 1))), U=0,
        T=np.linspace(0, 1, 101), X0=np.ones(3),
    )
    # A malha física convencional usa o tempo do eixo diretamente.
    # A validação da recorrência original usa a soma das propagações anteriores.
    referencia_original = np.stack([expm(fechada * t) @ np.ones(3) for t in tempo_efetivo])
    np.testing.assert_allclose(estados, referencia_original, atol=1e-9)
    np.testing.assert_allclose(np.sort(np.linalg.eigvals(fechada)), np.sort(polos), atol=1e-9)
    return tempo, estados, controle, saida_planta, estados_referencia


def estimador():
    """Conversão de al_polos_estimador.m."""
    a, b, c = modelo_regulador()
    a_planta, b_planta = 1.1 * a, 1.2 * b
    polos = [-10., -10., -10.]
    ganho = ganho_ackermann(a, b, polos)
    ganho_estimador = ganho_ackermann(a.T, c.T, polos).T
    fechada = a - b @ ganho
    fechada_planta = a_planta - b_planta @ ganho
    dinamica_erro = a - ganho_estimador @ c
    tempo = np.linspace(0, 1, 101)
    x0 = np.ones(3)
    erro = x0 - x0.copy()
    estados = np.empty((tempo.size, 3))
    estimados = np.empty_like(estados)
    saida_planta = np.empty_like(tempo)

    for i, instante in enumerate(tempo):
        xc = expm(fechada * instante) @ x0
        xp = expm(fechada_planta * instante) @ x0
        saida_planta[i] = (c @ xp).item()
        estados[i] = x0
        erro_propagado = expm(dinamica_erro * instante) @ erro
        estimados[i] = xc - erro_propagado
        x0 = xc
        erro = xc - estimados[i]

    controle = (-estimados @ ganho.T).ravel()
    tempo_efetivo = np.cumsum(tempo)
    referencia = np.stack([expm(fechada * t) @ np.ones(3) for t in tempo_efetivo])
    np.testing.assert_allclose(estimados, referencia, atol=1e-9)
    # Polos repetidos são sensíveis à extração numérica de raízes.
    for matriz in (fechada, dinamica_erro):
        np.testing.assert_allclose(np.poly(matriz), np.poly(polos), rtol=1e-9, atol=1e-9)
    return tempo, estados, estimados, controle, saida_planta


def servo():
    """Conversão de al_polo_servo.m."""
    massa_bola, massa_carro = 1., 10.
    gravidade, comprimento = 9.8, 0.5
    # Estados: posição do carro, ângulo, velocidade linear e velocidade angular.
    a = np.array([
        [0., 0., 1., 0.],
        [0., 0., 0., 1.],
        [0., -massa_bola * gravidade / massa_carro, 0., 0.],
        [0., (massa_carro + massa_bola) * gravidade / (massa_carro * comprimento), 0., 0.],
    ])
    b = np.array([[0.], [0.], [1. / massa_carro], [-1. / (massa_carro * comprimento)]])
    c = np.array([[1., 0., 0., 0.]])
    n = a.shape[0]
    a_ampliada = np.block([[a, np.zeros((n, 1))], [-c, np.zeros((1, 1))]])
    b_ampliada = np.vstack([b, [[0.]]])
    polos = [-1 + 1j * np.sqrt(3), -1 - 1j * np.sqrt(3), -5., -5., -5.]
    ganho = ganho_ackermann(a_ampliada, b_ampliada, polos)
    fechada = a_ampliada - b_ampliada @ ganho
    entrada_referencia = np.r_[np.zeros(n), 1.]
    matriz_saida = np.hstack([c, [[0.]]])
    # O MATLAB escolhe sua grade em step(sys,10). Aqui ela é explícita.
    tempo = np.linspace(0, 10, 1001)
    _, saida, estados = lsim(
        (fechada, entrada_referencia[:, None], matriz_saida, [[0.]]),
        U=np.ones_like(tempo), T=tempo,
    )
    controle = (-estados @ ganho.T).ravel()
    referencia = solve_ivp(
        lambda _, x: fechada @ x + entrada_referencia, (0, 10), np.zeros(n + 1),
        t_eval=tempo, rtol=1e-10, atol=1e-12,
    )
    if not referencia.success:
        raise RuntimeError(referencia.message)
    np.testing.assert_allclose(estados, referencia.y.T, atol=1e-8, rtol=1e-8)
    np.testing.assert_allclose(np.poly(fechada), np.real_if_close(np.poly(polos)), atol=1e-8)
    return tempo, saida, estados, controle


def gerar_relatorio(caso, destino):
    if caso == "regulador":
        tempo, estados, controle, _, referencia = regulador()
        painel = make_subplots(rows=4, cols=1, shared_xaxes=True)
        for i in range(3):
            painel.add_trace(go.Scatter(x=tempo, y=estados[:, i], name=f"x{i + 1} · porte fiel"), row=i + 1, col=1)
            painel.add_trace(go.Scatter(
                x=tempo, y=referencia[:, i], name=f"x{i + 1} · tempo físico",
                line={"dash": "dash"},
            ), row=i + 1, col=1)
        linha_controle = 4
    elif caso == "estimador":
        tempo, estados, estimados, controle, _ = estimador()
        painel = make_subplots(rows=4, cols=1, shared_xaxes=True)
        for i in range(3):
            painel.add_trace(go.Scatter(x=tempo, y=estados[:, i], name=f"x{i + 1} · antes da propagação"), row=i + 1, col=1)
            painel.add_trace(go.Scatter(
                x=tempo, y=estimados[:, i], name=f"x{i + 1} · estimado após propagação",
                line={"dash": "dash"},
            ), row=i + 1, col=1)
        linha_controle = 4
    else:
        tempo, saida, estados, controle = servo()
        painel = make_subplots(rows=3, cols=1, shared_xaxes=True)
        painel.add_trace(go.Scatter(x=tempo, y=saida, name="Posição (m)"), row=1, col=1)
        painel.add_trace(go.Scatter(
            x=tempo, y=np.ones_like(tempo), name="Referência (m)", line={"dash": "dash"},
        ), row=1, col=1)
        for i, nome in enumerate(("Posição (m)", "Ângulo (rad)", "Velocidade (m/s)", "Velocidade angular (rad/s)")):
            painel.add_trace(go.Scatter(x=tempo, y=estados[:, i], name=nome), row=2, col=1)
        linha_controle = 3
    painel.add_trace(go.Scatter(x=tempo, y=controle, name="Comando u"), row=linha_controle, col=1)
    painel.update_xaxes(title_text="Tempo do roteiro (s)", row=linha_controle, col=1)
    painel.update_layout(title=f"Alocação de polos · {caso}", template="plotly_white", height=850, hovermode="x unified")
    painel.write_html(destino, include_plotlyjs=True, auto_open=False)
    print(f"Verificações numéricas passaram. Relatório em {destino}.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("caso", choices=("regulador", "estimador", "servo"))
    cli.add_argument("--saida", type=Path)
    argumentos = cli.parse_args()
    destino = argumentos.saida or Path(__file__).with_name(f"{argumentos.caso}.html")
    gerar_relatorio(argumentos.caso, destino)
