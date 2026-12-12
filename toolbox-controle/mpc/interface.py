"""Adapta o tanque da ENGF96 à interface local da Toolbox."""
import numpy as np

from .tanque_disciplina import CONDICAO_INICIAL, PERIODO, simular_caso


def simular_mpc(parametros=None):
    """Executa ensaio com os degraus do caso original e devolve sinais e métricas."""
    parametros = parametros or {}
    horizonte = int(parametros.get("horizonte", 15))
    passos = int(parametros.get("passos", 1001))
    if not 2 <= passos <= 4001:
        raise ValueError("Use de 2 a 4001 amostras.")
    tempo = np.arange(passos) * PERIODO
    nivel = np.where(tempo >= 10, 1.2 * CONDICAO_INICIAL[0], CONDICAO_INICIAL[0])
    alvo_temperatura = float(parametros.get("referencia_c", 1.3 * CONDICAO_INICIAL[1]))
    temperatura = np.where(tempo >= 50, alvo_temperatura, CONDICAO_INICIAL[1])
    variacao = float(parametros.get("perturbacao_c", 8))
    passo_perturbacao = int(parametros.get("passo_perturbacao", 800))
    if not 0 <= passo_perturbacao < passos - 1:
        raise ValueError(f"O passo de perturbação deve estar entre 0 e {passos - 2} para ocorrer durante o ensaio.")
    perturbacao = 40.0 + variacao * (np.arange(passos) >= passo_perturbacao)
    referencia = np.column_stack((nivel, temperatura))
    resultados = simular_caso(referencia, perturbacao, horizonte,
                              float(parametros.get("peso_variacao", 1.0)))

    series = [
        {"nome": "Referência de temperatura", "valores": temperatura.tolist(), "unidade": "°C"},
        {"nome": "Temperatura de alimentação", "valores": perturbacao.tolist(), "unidade": "°C"},
        {"nome": "Referência de nível", "valores": nivel.tolist(), "unidade": "m"},
    ]
    metricas = []
    for modo, (estados, comandos) in resultados.items():
        rotulo = "MPC com feedforward" if modo == "antecipativo" else "MPC sem feedforward"
        for nome, valores, unidade in (
            ("Temperatura", estados[:, 1], "°C"), ("Nível", estados[:, 0], "m"),
            ("Vazão de alimentação", comandos[:, 0], "m³/min"), ("Vazão de vapor", comandos[:, 1], "kg/min"),
        ):
            series.append({"nome": f"{nome} · {rotulo}", "valores": valores.tolist(), "unidade": unidade})
        erro = np.abs(estados[passo_perturbacao:, 1] - temperatura[passo_perturbacao:])
        iae = np.sum(erro[:-1] + erro[1:]) * PERIODO / 2
        metricas.append({"nome": f"Erro absoluto integrado após perturbação · {rotulo}",
                         "valor": float(iae), "unidade": "°C·min"})
        metricas.append({"nome": f"Pico de vazão de vapor · {rotulo}",
                         "valor": float(np.max(comandos[:, 1])), "unidade": "kg/min"})

    return {
        "titulo": "MPC no tanque aquecido da ENGF96",
        "resumo": "Dois controladores atuam sobre o mesmo modelo não linear. Só o MPC com feedforward recebe a temperatura de alimentação.",
        "tempo": tempo.tolist(),
        "unidade_tempo": "min",
        "series": series,
        "metricas": metricas,
        "explicacao": (
            "Reconstrução dos balanços, parâmetros nominais e cenário dos arquivos da disciplina. "
            "Este ensaio preserva o coeficiente térmico legado de 22.570 kJ/kg para reproduzir o modelo; "
            "ele não representa uma propriedade termodinâmica validada do vapor. "
            "O preditor usa linearização com retenção de ordem zero. Os dois estados são conhecidos, "
            "e o ensaio usa limites didáticos de 0 a 30 m³/min na alimentação e 0 a 80 kg/min no vapor. "
            "A comparação com os traços do Simulink ainda é pendente."
        ),
    }
