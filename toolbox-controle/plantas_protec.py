"""Modelos isolados das áreas 200 e 400 da PROTEC.

Equações de TROCADOR_sedo.m e CSTR_sedo.m, de Ricardo Kalid. As entradas
do diagrama integrado são substituídas por condições de contorno explícitas.
"""

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq


# Seis estados do reator: nível, concentrações A/B/C, temperatura e camisa.
AREA_REATOR = np.pi * (2 / np.pi)**(2 / 3)
DENSIDADE_MOLAR = 19.20
TROCA_CAMISA = 1.278e7 * 5.40
CALOR_ESPECIFICO_CAMISA = 4184
ENTRADAS_REATOR = (1.5, 0.12, 1.5, 65.0, 0.85, 0.03, 0.12, 108.0, 0.65)


def _cinetica(temperatura, catalisador):
    return (267.84 / 5.22547446569307) * catalisador * np.exp(-1.182e7 / (8314.39 * (temperatura + 273.15)))


def derivadas_reator(estado, entradas):
    """Mantém a ordem das nove entradas e as escalas numéricas da S-function."""
    nivel, a, b, c, temperatura, camisa = np.maximum(estado, 0)
    descarga, catalisador, carga, temp_carga, xa, xb, xc, temp_camisa, vazao_camisa = np.maximum(entradas, 0)
    concentracoes = np.array([a, b, c])
    volume = AREA_REATOR * nivel
    acumulo = carga - descarga
    molar = DENSIDADE_MOLAR
    entrada_molar = molar * carga * np.array([xa, xb, xc])
    saida_molar = molar * descarga * concentracoes / concentracoes.sum()
    taxa = _cinetica(temperatura, catalisador) * a
    calor = vazao_camisa * TROCA_CAMISA * (camisa - temperatura)
    especies = (entrada_molar - saida_molar - concentracoes * acumulo) / volume
    especies += np.array([-taxa, taxa, 0])
    d_temperatura = (carga * (temp_carga - temperatura) / volume
                     - 1.972e8 * taxa / (molar * 1.815e5)
                     + calor / (volume * molar * 1.815e5))
    d_camisa = (vazao_camisa * (temp_camisa - camisa) / 18
                - calor / (18 * 1000 * CALOR_ESPECIFICO_CAMISA))
    return np.r_[acumulo / AREA_REATOR, especies, d_temperatura, d_camisa]


# Trocador em contracorrente: oito temperaturas no tubo, no casco e no metal.
ELEMENTOS = 8
COMPRIMENTO = 18 / (ELEMENTOS + 1)
DT, DM, DS = 0.50, 0.51, 1.00
VT, VM, VS = np.pi * COMPRIMENTO / 4 * np.array([DT**2, DM**2 - DT**2, DS**2 - DM**2])
YT, YM, YS = 2 * 1500 * VT, 5000 * VM, 2 * 1000 * VS
UTM, UMS = 20 * np.pi * COMPRIMENTO * np.array([DT, DM])
ENTRADAS_TROCADOR = (0.0075, 102.0, 0.0015, 20.0)


def derivadas_trocador(estado, entradas):
    """Mantém a circulação oposta e as condições nas bordas do modelo original."""
    ft, tt0, fs, ts9 = entradas
    tubo, casco, metal = estado.reshape(3, ELEMENTOS)
    # Os estados são em kelvin e as temperaturas nas entradas são em °C.
    tt0, ts9 = tt0 + 273.15, ts9 + 273.15
    qt = UTM * (tubo - metal)
    qm = UMS * (metal - casco)
    balanco_tubo = np.r_[tt0 - 0.5*(tubo[0] + tubo[1]), tubo[:-1] - tubo[1:]]
    balanco_casco = np.r_[casco[1:] - casco[:-1], ts9 - 0.5*(casco[-2] + casco[-1])]
    return np.r_[ft / VT * balanco_tubo - qt / YT,
                 fs / VS * balanco_casco + qm / YS, (qt - qm) / YM]


def saidas_trocador(estados):
    """Em °C. O arquivo extrapola a saída do tubo e usa a célula 1 para o casco."""
    tubo = 1.5 * estados[7] - 0.5 * estados[6] - 273.15
    casco = estados[8] - 273.15
    return tubo, casco


def equilibrio_reator():
    """Fixa nível e concentração total. Resolve o equilíbrio dos demais estados."""
    _, catalisador, carga, temp_carga, xa, _, xc, temp_camisa, _ = ENTRADAS_REATOR
    diluicao = carga / AREA_REATOR
    peso_camisa = TROCA_CAMISA / (1000 * CALOR_ESPECIFICO_CAMISA)

    def estado(temperatura):
        a = DENSIDADE_MOLAR * xa * diluicao / (diluicao + _cinetica(temperatura, catalisador))
        c = DENSIDADE_MOLAR * xc
        camisa = (temp_camisa + peso_camisa * temperatura) / (1 + peso_camisa)
        return np.array([1.0, a, DENSIDADE_MOLAR - a - c, c, temperatura, camisa])

    temperatura = brentq(lambda t: derivadas_reator(estado(t), ENTRADAS_REATOR)[4],
                         1.0, max(temp_carga, temp_camisa))
    return estado(temperatura)


def equilibrio_trocador():
    """Resolve o sistema afim das 24 temperaturas em regime permanente."""
    origem = np.zeros(3 * ELEMENTOS)
    carga = derivadas_trocador(origem, ENTRADAS_TROCADOR)
    matriz = np.column_stack([
        derivadas_trocador(vetor, ENTRADAS_TROCADOR) - carga for vetor in np.eye(origem.size)
    ])
    return np.linalg.solve(matriz, -carga)


def _degrau(modelo, inicial, entradas, instante, duracao):
    tempo = np.linspace(0, duracao, 401)
    estados = np.repeat(inicial[:, None], tempo.size, axis=1)
    apos = tempo >= instante
    resultado = solve_ivp(lambda _, x: modelo(x, entradas), (instante, duracao), inicial,
                          method="LSODA", t_eval=tempo[apos], rtol=1e-8, atol=1e-9)
    if not resultado.success or not np.isfinite(resultado.y).all():
        raise RuntimeError("O integrador não concluiu o ensaio da planta.")
    estados[:, apos] = resultado.y
    return tempo, estados


def ensaio_reator(variacao_pct=30.0):
    """Aplica um degrau no catalisador aos 2 min e acompanha o A, o B e o balanço térmico."""
    if not -75 <= variacao_pct <= 100:
        raise ValueError("A variação de catalisador deve ficar entre −75% e 100%.")
    entradas = list(ENTRADAS_REATOR)
    entradas[1] *= 1 + variacao_pct / 100
    return _degrau(derivadas_reator, equilibrio_reator(), entradas, 2.0, 20.0)


def ensaio_trocador(variacao_c=15.0):
    """Aplica um degrau na temperatura de entrada do tubo aos 30 s."""
    if not -30 <= variacao_c <= 35:
        raise ValueError("O degrau na entrada do tubo deve ficar entre −30 e 35 °C.")
    entradas = list(ENTRADAS_TROCADOR)
    entradas[1] += variacao_c
    return _degrau(derivadas_trocador, equilibrio_trocador(), entradas, 30.0, 500.0)


def simular(ferramenta, parametros):
    """Adapta os ensaios da planta ao formato de gráficos e exportação da toolbox."""
    if ferramenta == "reator_protec":
        tempo, estados = ensaio_reator(parametros.get("variacao_pct", 30))
        _, a, b, c, temperatura, camisa = estados
        curvas = [("Reator", "°C", temperatura), ("Camisa", "°C", camisa),
                  ("Reagente A", "kmol/m³", a), ("Produto B", "kmol/m³", b),
                  ("Inerte C", "kmol/m³", c)]
        medidas = [("Variação final do produto B", "kmol/m³", b[-1] - b[0]),
                   ("Variação final da temperatura", "°C", temperatura[-1] - temperatura[0])]
        return _resultado("Reator contínuo da PROTEC", "Degrau de catalisador aos 2 min.", "min",
                          tempo, curvas, medidas,
                          "O catalisador altera a velocidade da reação A → B. O nível fica fixo "
                          "porque a vazão de carga é igual à de descarga. O caso começa em equilíbrio calculado.")
    variacao = parametros.get("variacao_c", 15)
    tempo, estados = ensaio_trocador(variacao)
    tubo, casco = saidas_trocador(estados)
    entrada = ENTRADAS_TROCADOR[1] + np.where(tempo >= 30, variacao, 0)
    curvas = [("Entrada do tubo", "°C", entrada), ("Saída do tubo", "°C", tubo),
              ("Saída do casco", "°C", casco)]
    medidas = [("Variação final no tubo", "°C", tubo[-1] - tubo[0]),
               ("Variação final no casco", "°C", casco[-1] - casco[0])]
    return _resultado("Trocador da PROTEC", "Degrau de temperatura na entrada do tubo aos 30 s.", "s",
                      tempo, curvas, medidas,
                      "O calor atravessa a parede do tubo e chega ao casco. Vazões e temperatura "
                      "de entrada do casco ficam fixas. O caso começa em equilíbrio calculado.")


def _resultado(titulo, resumo, unidade, tempo, curvas, medidas, explicacao):
    return {
        "titulo": titulo, "resumo": resumo, "unidade_tempo": unidade, "tempo": tempo.tolist(),
        "series": [{"nome": nome, "unidade": uni, "valores": dados.tolist()} for nome, uni, dados in curvas],
        "metricas": [{"nome": nome, "unidade": uni, "valor": float(valor)} for nome, uni, valor in medidas],
        "explicacao": explicacao,
    }
