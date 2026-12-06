"""Modelo não linear de um tanque cônico e linearização em torno do equilíbrio."""

import numpy as np
from scipy.integrate import solve_ivp


def simular_tanque_conico(parametros):
    def numero(nome, padrao, minimo, maximo):
        valor = parametros.get(nome, padrao)
        if not minimo <= valor <= maximo:
            raise ValueError(f"Use {nome} entre {minimo} e {maximo}.")
        return valor

    altura = numero("altura", 4, .2, 20)
    raio = numero("raio", 1.4, .1, 10)
    coeficiente = numero("coeficiente", 1, .01, 10)
    nivel = numero("nivel", 1.5, .05, 18)
    carga = numero("variacao", .15, -4, 4)
    if not nivel < altura:
        raise ValueError("O nível inicial deve ficar abaixo da altura do tanque.")
    vazao = coeficiente * np.sqrt(nivel)
    if not 0 < vazao + carga < coeficiente * np.sqrt(altura):
        raise ValueError("A vazão após o degrau deve produzir um nível de equilíbrio dentro do tanque.")
    fator_area = np.pi * (raio / altura) ** 2
    area = fator_area * nivel**2
    a = -coeficiente / (2 * np.sqrt(nivel) * area)
    b = 1 / area
    constante = -1 / a
    tempo = np.linspace(0, 6 * constante, 241)

    # Integra o volume para preservar o balanço dV/dt = Qin - Qout.
    volume_inicial = fator_area * nivel**3 / 3

    def balanco(_, volume):
        nivel_atual = np.cbrt(3 * max(volume[0], 0) / fator_area)
        return [vazao + carga - coeficiente * np.sqrt(nivel_atual)]

    ensaio = solve_ivp(balanco, [0, tempo[-1]], [volume_inicial],
                       t_eval=tempo, rtol=1e-8, atol=1e-10)
    if not ensaio.success:
        raise RuntimeError("O integrador não concluiu o cálculo do balanço.")
    nao_linear = np.cbrt(3 * ensaio.y[0] / fator_area)
    linear = nivel - (b * carga / a) * (-np.expm1(a * tempo))
    novo_equilibrio = ((vazao + carga) / coeficiente) ** 2
    return {
        "titulo": "Tanque cônico · balanço e modelo linear",
        "resumo": "Parametrize a geometria e compare a resposta do balanço de volume com a aproximação local.",
        "tempo": tempo.tolist(),
        "series": [
            {"nome": "Balanço não linear", "unidade": "m", "valores": nao_linear.tolist()},
            {"nome": "Modelo linear local", "unidade": "m", "valores": linear.tolist()},
        ],
        "metricas": [
            {"nome": "Constante de tempo linear", "valor": float(constante), "unidade": "s"},
            {"nome": "Novo nível de equilíbrio exato", "valor": float(novo_equilibrio), "unidade": "m"},
            {"nome": "Maior diferença entre modelos no ensaio", "valor": float(np.max(np.abs(linear - nao_linear))), "unidade": "m"},
        ],
        "explicacao": ("Balanço dV/dt = Qin − k√L e área π(RL/H)². "
                       "A linearização considera pequenas variações no entorno do nível inicial. "
                       "As entradas estão em unidades SI e os parâmetros são editáveis. "
                       "A ligação a medições e a calibração da planta real são necessárias para um gêmeo digital."),
    }


# Caso 10. Unidades de tempo em minutos, conforme o caderno do tanque cônico.
ADAPT_ALTURA, ADAPT_RAIO, ADAPT_K = 12.0, 2.0, 0.8
ADAPT_QMAX = 2 * 1.9596
ADAPT_NIVEIS = np.array([3., 4.5, 6., 7.5, 9.])


def adaptativo_modelo(h, lam=12.):
    """Ganho, constante de tempo e ganhos PI no equilíbrio nominal."""
    h = np.asarray(h, dtype=float)
    area = np.pi * (ADAPT_RAIO * h / ADAPT_ALTURA)**2
    ganho = 2 * np.sqrt(h) / ADAPT_K
    tau = area * ganho
    return ganho, tau, area / lam, 1 / (ganho * lam)


def adaptativo_ensaio(escalonado, *, nivel=6., referencia=6.6, retorno=None,
                     lam=12., limite=ADAPT_QMAX, vies=0., ruido=0.,
                     descarga=1., carga=0., antiwindup=True, passo=.01,
                     duracao=180., semente=10):
    """PI fixo em 6 m ou escalonado. Integra volume com Euler explícito.

    A carga é uma vazão adicional, a partir de 80 min; a descarga real muda
    pelo fator descarga nesse mesmo instante. Se retorno for informado,
    a referência muda novamente aos 160 min. O modelo nominal não é reajustado.
    """
    tempo = np.linspace(0, duracao, round(duracao / passo) + 1)
    dt = tempo[1] - tempo[0]
    alvo = np.where(tempo >= 10., referencia, nivel)
    if retorno is not None:
        alvo[tempo >= 160.] = retorno
    perturbacao = np.where(tempo >= 80., carga, 0.)
    fator_k = np.where(tempo >= 80., descarga, 1.)
    erros_sensor = np.random.default_rng(semente).normal(0., ruido, tempo.size)
    _, _, kc_tab, ki_tab = adaptativo_modelo(ADAPT_NIVEIS, lam)
    fator = np.pi * (ADAPT_RAIO / ADAPT_ALTURA)**2 / 3
    vmax = fator * ADAPT_ALTURA**3
    volume = fator * nivel**3
    volume0 = volume
    base = ADAPT_K * np.sqrt(nivel)
    integral = 0.
    acumulado = 0.
    overflow = falta = 0.
    h, hm, q, kc, ki, bruto, v, saida = (np.empty(tempo.size) for _ in range(8))
    for i, r in enumerate(alvo):
        h[i] = (volume / fator)**(1/3)
        v[i] = volume
        hm[i] = h[i] + vies + erros_sensor[i]
        if escalonado:
            kc[i] = np.interp(hm[i], ADAPT_NIVEIS, kc_tab)
            ki[i] = np.interp(hm[i], ADAPT_NIVEIS, ki_tab)
        else:
            kc[i], ki[i] = kc_tab[2], ki_tab[2]
        erro = r - hm[i]
        bruto[i] = base + kc[i] * erro + integral
        q[i] = min(max(bruto[i], 0.), limite)
        if not antiwindup or bruto[i] == q[i] or (bruto[i] > q[i] and erro < 0) or (bruto[i] < q[i] and erro > 0):
            integral += dt * ki[i] * erro
        saida[i] = ADAPT_K * fator_k[i] * np.sqrt(h[i])
        if i + 1 < tempo.size:
            delta = dt * (q[i] + perturbacao[i] - saida[i])
            volume_bruto = volume + delta
            # Fronteiras físicas idealizadas. Registra o volume descartado ou
            # o déficit que teria produzido volume negativo, sem ocultá-los.
            overflow += max(0., volume_bruto - vmax)
            falta += max(0., -volume_bruto)
            volume = min(max(volume_bruto, 0.), vmax)
            acumulado += delta
    return dict(tempo=tempo, referencia=alvo, nivel=h, medido=hm, vazao=q,
                bruto=bruto, kc=kc, ki=ki, volume=v, saida=saida,
                carga=perturbacao, overflow=overflow, falta=falta,
                residuo_volume=volume-volume0-acumulado+overflow-falta)


def adaptativo_metricas(s):
    """Indicadores de nível real e comando. Saturação conta amostras de atuação."""
    t = s['tempo']; dt = t[1]-t[0]
    e = s['referencia'] - s['nivel']
    # Integração trapezoidal sem depender da versão de NumPy.
    integrar = lambda x: float(dt * (np.sum(x) - (x[0] + x[-1])/2))
    q = s['vazao']
    return dict(iae=integrar(abs(e)), ise=integrar(e**2),
                itae=integrar((t-t[0])*abs(e)), erro_final=float(e[-1]),
                pico=float(np.max(abs(e))), vazao_max=float(np.max(q)),
                tv=float(np.sum(abs(np.diff(q)))),
                saturacao=float(dt*np.count_nonzero(abs(s['bruto'][:-1]-q[:-1]) > 1e-10)),
                overflow=float(s['overflow']), falta=float(s['falta']))


def simular_adaptativo(parametros):
    """Interface local do mesmo ensaio apresentado no notebook."""
    def numero(nome, padrao, minimo, maximo):
        x = float(parametros.get(nome, padrao))
        if not np.isfinite(x) or not minimo <= x <= maximo:
            raise ValueError(f"Use {nome} entre {minimo:g} e {maximo:g}.")
        return x
    nivel = numero('nivel', 3, 3, 9)
    referencia = numero('referencia', 9, 3, 10)
    ret = numero('retorno', 4, 0, 10)
    if 0 < ret < 3:
        raise ValueError('Use retorno igual a zero (sem retorno) ou entre 3 e 10 m.')
    aw = numero('antiwindup', 1, 0, 1)
    if aw not in (0, 1):
        raise ValueError('Use 0 ou 1 para a proteção integral.')
    p = dict(nivel=nivel, referencia=referencia, retorno=ret or None,
             lam=numero('lambda',12,4,40), limite=numero('limite',ADAPT_QMAX,.5,ADAPT_QMAX),
             vies=numero('vies',0,-.5,.5), ruido=numero('ruido',0,0,.2),
             descarga=numero('descarga',1,.7,1.3), carga=numero('carga',0,-.3,.3),
             antiwindup=bool(aw), duracao=numero('duracao',300,100,300))
    f, a = (adaptativo_ensaio(m, **p) for m in (False, True))
    # O cálculo usa 0,01 min. A visualização usa uma amostra a cada 0,1 min.
    sel = slice(None,None,10)
    series = [('Referência', 'm', f['referencia']), ('Nível PI fixo', 'm', f['nivel']),
              ('Nível PI escalonado', 'm', a['nivel']), ('Nível medido escalonado', 'm', a['medido']),
              ('Vazão PI fixo', 'm³/min', f['vazao']), ('Vazão PI escalonado', 'm³/min', a['vazao']),
              ('Limite de vazão', 'm³/min', np.full_like(a['tempo'],p['limite'])),
              ('Kc fixo','m²/min',f['kc']), ('Kc escalonado','m²/min',a['kc']),
              ('Ki fixo','m²/min²',f['ki']), ('Ki escalonado','m²/min²',a['ki'])]
    metricas = []
    for nome, s in [('PI fixo',f),('PI escalonado',a)]:
        m = adaptativo_metricas(s)
        for chave, rotulo, unidade in [('iae','IAE','m·min'),('ise','ISE','m²·min'),
            ('itae','ITAE','m·min²'),('erro_final','Erro final','m'),('tv','Variação do comando','m³/min'),
            ('saturacao','Tempo em saturação','min'),('overflow','Volume excedente','m³'),('falta','Déficit de volume','m³')]:
            metricas.append(dict(nome=f'{rotulo} ({nome})',valor=m[chave],unidade=unidade))
    return dict(titulo='Controle adaptativo por escalonamento de ganhos',
        resumo='Compare o PI fixo em 6 m com a interpolação entre cinco sintonias no mesmo tanque.',
        tempo=f['tempo'][sel].tolist(), unidade_tempo='min',
        series=[dict(nome=n,unidade=u,valores=x[sel].tolist()) for n,u,x in series],metricas=metricas,
        explicacao='A referência muda aos 10 min e, se solicitado, aos 160 min. A carga e a descarga mudam aos 80 min. '
        'Os ganhos são limitados aos extremos da tabela de 3 a 9 m. A proteção integral é aplicada aos dois PIs. '
        'As métricas usam todas as amostras de 0,01 min; gráficos e exportação usam 0,1 min. '
        'Volume excedente ou déficit diferente de zero indica que a fronteira física idealizada foi atingida. '
        'O modelo não representa proteções industriais nem garante estabilidade global.')
