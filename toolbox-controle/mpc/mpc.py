"""MPC linear discreto de uma entrada e uma saída, com estados medidos."""
import numpy as np
from scipy.optimize import lsq_linear


def prever(A, B, C, estado, horizonte):
    """Devolve y livre e a matriz que multiplica a sequência futura de comandos."""
    livre = np.empty(horizonte)
    ganhos = np.empty(horizonte)
    estado_livre = estado.copy()
    efeito = B.copy()
    for passo in range(horizonte):
        estado_livre = A @ estado_livre
        livre[passo] = C @ estado_livre
        ganhos[passo] = C @ efeito
        efeito = A @ efeito

    influencia = np.zeros((horizonte, horizonte))
    for passo in range(horizonte):
        influencia[passo, :passo + 1] = ganhos[passo::-1]
    return livre, influencia


def calcular_mpc(A, B, C, estado, referencia, comando_anterior, limites, peso_variacao):
    """Minimiza erro de seguimento e variação do comando ao longo do horizonte."""
    A = np.asarray(A, dtype=float)
    B = np.asarray(B, dtype=float).reshape(-1)
    C = np.asarray(C, dtype=float).reshape(-1)
    estado = np.asarray(estado, dtype=float).reshape(-1)
    referencia = np.asarray(referencia, dtype=float)
    inferior, superior = limites
    if not estado.size or A.shape != (estado.size, estado.size) or B.shape != estado.shape or C.shape != estado.shape:
        raise ValueError("Use A quadrada e vetores B, C e estado de dimensão compatível.")
    if referencia.ndim != 1 or not referencia.size:
        raise ValueError("Informe um valor de referência para cada passo futuro.")
    if not all(np.all(np.isfinite(dados)) for dados in (A, B, C, estado, referencia, limites, comando_anterior, peso_variacao)):
        raise ValueError("Os parâmetros do MPC devem ser finitos.")
    if inferior >= superior or peso_variacao < 0:
        raise ValueError("Use limites em ordem crescente e peso de variação não negativo.")

    horizonte = referencia.size
    livre, influencia = prever(A, B, C, estado, horizonte)

    # Δu[0] = u[0] - u anterior; Δu[k] = u[k] - u[k-1].
    diferencas = np.eye(horizonte)
    diferencas[1:, :-1] -= np.eye(horizonte - 1)
    alvo_variacao = np.zeros(horizonte)
    alvo_variacao[0] = comando_anterior

    escala = np.sqrt(peso_variacao)
    matriz = np.vstack((influencia, escala * diferencas))
    alvo = np.concatenate((referencia - livre, escala * alvo_variacao))
    ajuste = lsq_linear(matriz, alvo, bounds=(inferior, superior))
    if not ajuste.success:
        raise RuntimeError(f"Não foi possível resolver o MPC: {ajuste.message}")
    return ajuste.x, livre + influencia @ ajuste.x
