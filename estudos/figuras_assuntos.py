"""Figuras técnicas originais para as páginas da biblioteca."""

from html import escape
from math import exp, pi, sqrt


def svg(conteudo, altura=260):
    return f'<svg viewBox="0 0 520 {altura}" aria-hidden="true" focusable="false">{conteudo}</svg>'


def texto(x, y, valor, classe="", ancora="middle"):
    return f'<text x="{x}" y="{y}" text-anchor="{ancora}" class="{classe}">{escape(valor)}</text>'


def linha(d, classe="fio"):
    return f'<path d="{d}" class="{classe}"/>'


def seta(d, classe="fio"):
    return f'<path d="{d}" class="{classe}" marker-end="url(#seta)"/>'


def caixa(x, y, largura, nome, descricao="", classe=""):
    nome_y = y + (24 if descricao else 32)
    detalhe = texto(x + largura / 2, y + 45, descricao, "rotulo-menor") if descricao else ""
    return (f'<rect x="{x}" y="{y}" width="{largura}" height="54" rx="5" class="bloco {classe}"/>'
            f'{texto(x + largura / 2, nome_y, nome, "rotulo-bloco")}{detalhe}')


def soma(x, y, sinal):
    return f'<circle cx="{x}" cy="{y}" r="18" class="bloco"/>{texto(x, y + 6, sinal, "operador")}'


def diagrama(conteudo, altura=260):
    marcador = ('<defs><marker id="seta" viewBox="0 0 10 10" refX="8" refY="5" '
                'markerWidth="6" markerHeight="6" orient="auto-start-reverse">'
                '<path d="M0 0L10 5L0 10Z"/></marker></defs>')
    return svg(marcador + conteudo, altura)


def cascata():
    return diagrama(
        caixa(22, 54, 128, "TIC", "temperatura")
        + caixa(194, 54, 124, "FIC", "controla vazão", "bloco-forte")
        + caixa(374, 54, 122, "Processo", "vapor → calor")
        + seta("M150 81H191") + seta("M318 81H371")
        + seta("M407 108V156H250V112", "sinal") + texto(323, 145, "vazão de vapor")
        + seta("M470 108V218H86V112") + texto(278, 207, "temperatura do produto")
        + texto(172, 67, "r₂", "rotulo-menor") + texto(345, 67, "u", "rotulo-menor"), 244)


def antecipacao():
    return diagrama(
        caixa(122, 36, 121, "Antecipação", "Gff", "bloco-forte")
        + caixa(122, 150, 121, "C", "realimentação")
        + caixa(363, 150, 119, "Processo", "Gu e Gd")
        + soma(297, 177, "+")
        + seta("M25 63H119", "sinal") + seta("M243 63H297V155", "sinal")
        + seta("M50 63V15H421V147", "sinal")
        + soma(73, 177, "±") + seta("M26 177H52") + seta("M91 177H119")
        + seta("M243 177H276") + seta("M315 177H360")
        + seta("M482 177H507V229H73V198")
        + texto(35, 51, "d") + texto(36, 164, "r") + texto(337, 163, "u") + texto(496, 164, "y"), 256)


def inferencia():
    return diagrama(
        caixa(18, 32, 136, "Termômetro", "a cada 1 min")
        + caixa(191, 32, 138, "Estimativa", "concentração ĉ", "bloco-forte")
        + caixa(367, 32, 135, "Regulador", "usa ĉ atual")
        + seta("M154 59H188") + seta("M329 59H364")
        + caixa(18, 150, 136, "Coleta", "aos 10 min")
        + caixa(191, 150, 138, "Laudo", "aos 18 min")
        + caixa(367, 150, 135, "Comparação", "ĉ aos 10 min")
        + seta("M154 177H188", "sinal") + seta("M329 177H364", "sinal")
        + seta("M260 86V113H435V147")
        + texto(345, 107, "estimativa arquivada", "rotulo-menor"), 225)


def observador():
    return diagrama(
        caixa(58, 30, 124, "Planta", "x, y")
        + caixa(58, 151, 124, "Modelo", "x̂, ŷ", "bloco-forte")
        + soma(254, 122, "−")
        + caixa(343, 96, 132, "Correção", "L(y − ŷ)")
        + seta("M18 102H35V57H55") + seta("M35 102V178H55")
        + seta("M182 57H254V100") + seta("M182 178H254V144", "sinal")
        + seta("M272 122H340", "sinal") + seta("M409 150V220H120V208", "sinal")
        + texto(205, 48, "y") + texto(205, 168, "ŷ") + texto(24, 88, "u"), 246)


def lancar():
    return diagrama(
        caixa(26, 39, 151, "Medir", "estado em k")
        + caixa(343, 39, 151, "Prever", "saídas até k + N")
        + caixa(343, 151, 151, "Otimizar", "sequência viável")
        + caixa(26, 151, 151, "Atuar", "só u(k)", "bloco-forte")
        + seta("M177 66H339") + seta("M419 93V147") + seta("M343 178H181", "sinal")
        + seta("M101 151V97") + texto(260, 162, "u₀, u₁, …, uₙ", "rotulo-menor")
        + texto(44, 126, "k ← k + 1", "rotulo-menor"), 230)


def grafico(series, *, xmax, ymax, xnome, ynome, xticks, yticks, ymin=0, fundo=()):
    esquerda, direita, topo, base = 58, 480, 33, 205

    def x(valor):
        return esquerda + (direita - esquerda) * valor / xmax

    def y(valor):
        return base - (base - topo) * (valor - ymin) / (ymax - ymin)

    partes = []
    for inicio, fim in fundo:
        partes.append(f'<rect class="janela" x="{x(inicio):.2f}" y="{topo}" '
                      f'width="{x(fim)-x(inicio):.2f}" height="{base-topo}"/>')
    for valor, rotulo in yticks:
        partes.append(linha(f"M{esquerda} {y(valor):.2f}H{direita}", "grade"))
        partes.append(texto(esquerda - 9, y(valor) + 5, rotulo, "rotulo-menor", "end"))
    for valor, rotulo in xticks:
        partes.append(linha(f"M{x(valor):.2f} {topo}V{base}", "grade"))
        partes.append(texto(x(valor), base + 19, rotulo, "rotulo-menor"))
    partes.extend((linha(f"M{esquerda} {topo}V{base}H{direita}", "eixo"),
                   texto(esquerda, 19, ynome, "rotulo-eixo", "start"),
                   texto(direita, 249, xnome, "rotulo-eixo", "end")))
    for classe, pontos in series:
        d = "M" + "L".join(f"{x(a):.2f} {y(b):.2f}" for a, b in pontos)
        partes.append(linha(d, classe))
    return svg("".join(partes))


def resposta_atraso():
    # PD3 a 400 l/h com PI-IMC e preditor: malha interna 1/(25s+1) e temperatura atrasada de θ = 25 s.
    amostras = [i for i in range(151)]
    return grafico(
        [("referencia", [(0, 1), (150, 1)]),
         ("sinal", [(t, 1 - exp(-t / 25)) for t in amostras]),
         ("curva", [(t, 1 - exp(-max(0, t - 25) / 25)) for t in amostras])],
        xmax=150, ymax=1.1, xnome="Tempo (s)", ynome="Temperatura normalizada",
        xticks=[(0, "0"), (25, "25"), (50, "50"), (100, "100"), (150, "150")],
        yticks=[(0, "0"), (.5, "0,5"), (1, "1")], fundo=[(0, 25)])


def faixa():
    # A coordenada horizontal começa em 4 mA, não em zero.
    return grafico(
        [("curva", [(0, 100), (8, 0), (16, 0)]), ("sinal", [(0, 0), (8, 0), (16, 100)])],
        xmax=16, ymax=105, xnome="Sinal do controlador (mA)", ynome="Abertura da válvula (%)",
        xticks=[(0, "4"), (4, "8"), (8, "12"), (12, "16"), (16, "20")],
        yticks=[(0, "0"), (50, "50"), (100, "100")])


def limite():
    return diagrama(
        caixa(32, 36, 143, "Aumentar carga", "referência ↑")
        + caixa(259, 36, 225, "Ar sobe antes", "combustível é limitado", "bloco-forte")
        + caixa(32, 145, 143, "Reduzir carga", "referência ↓")
        + caixa(259, 145, 225, "Combustível cai antes", "ar permanece disponível")
        + seta("M175 63H255", "sinal") + seta("M175 172H255")
        + texto(258, 230, "A vazão efetivamente medida governa o limite.", "rotulo-menor"), 252)


def seletor():
    return diagrama(
        texto(32, 55, "159 °C", "rotulo-eixo", "start")
        + texto(32, 115, "164 °C", "rotulo-eixo", "start")
        + texto(32, 175, "172 °C", "rotulo-eixo", "start")
        + caixa(213, 86, 106, "MAX", "seleção", "bloco-forte")
        + caixa(399, 86, 101, "TIC", "usa 172 °C")
        + seta("M92 50H154V100H209") + seta("M92 111H209")
        + seta("M92 170H154V128H209", "sinal") + seta("M319 113H395", "sinal")
        + texto(261, 223, "Três sensores, uma medição ativa.", "rotulo-menor"), 241)


def override():
    normal = [(0, 35), (5, 95), (10, 95)]
    protecao = [(0, 86), (3, 86), (5, 63), (7, 57), (10, 78)]
    t_cruzamento = 3 + (86 - 71) / (12 + 11.5)
    return grafico(
        [("referencia", normal), ("sinal", protecao),
         ("curva", [(0, 35), (t_cruzamento, 35 + 12 * t_cruzamento), *protecao[2:]])],
        xmax=10, ymax=100, xnome="Tempo (unidades arbitrárias)", ynome="Comando (%)",
        xticks=[(0, "0"), (5, "5"), (10, "10")], yticks=[(0, "0"), (50, "50"), (100, "100")])


def adaptacao():
    niveis = [passo / 20 for passo in range(60, 181)]
    constantes = [(h, 2 * sqrt(h) * pi * (h / 6)**2 / .8) for h in niveis]
    return grafico(
        [("curva", constantes)],
        xmax=9, ymax=60, xnome="Nível (m)", ynome="Constante de tempo (min)",
        xticks=[(0, "0"), (3, "3"), (6, "6"), (9, "9")],
        yticks=[(0, "0"), (20, "20"), (40, "40"), (60, "60")], fundo=[(3, 9)])


def polos():
    partes = [linha("M55 123H480M413 29V213", "eixo"),
              texto(482, 143, "Re(s)", "rotulo-eixo", "end"),
              texto(424, 28, "Im(s)", "rotulo-eixo", "start")]
    for x, rotulo in [(80, "−5"), (213, "−3"), (346, "−1")]:
        partes.extend((linha(f"M{x} 45V203", "grade"), texto(x, 224, rotulo, "rotulo-menor")))
    partes.extend((linha("M79 65H413M79 181H413", "grade"),
                   texto(422, 70, "+2", "rotulo-menor", "start"),
                   texto(422, 186, "−2", "rotulo-menor", "start"),
                   linha("M72 115L88 131M88 115L72 131M205 57L221 73M221 57L205 73M205 173L221 189M221 173L205 189", "curva"),
                   '<circle cx="380" cy="123" r="8" class="bloco"/><circle cx="346" cy="123" r="8" class="bloco"/>'))
    return svg("".join(partes), 243)


def servo():
    amostras = [i / 4 for i in range(49)]
    return grafico(
        [("referencia", [(0, 1), (12, 1)]),
         ("sinal", [(t, .8 * (1 - exp(-t / 2))) for t in amostras]),
         ("curva", [(t, 1 - (1 + t / 2) * exp(-t / 2)) for t in amostras])],
        xmax=12, ymax=1.12, xnome="Tempo (s)", ynome="Saída normalizada",
        xticks=[(0, "0"), (4, "4"), (8, "8"), (12, "12")],
        yticks=[(0, "0"), (.5, "0,5"), (1, "1")])


def viabilidade():
    return svg(
        linha("M58 28V207H485", "eixo")
        + '<polygon points="58,207 383,207 283,69 58,69" class="janela"/>'
        + linha("M58 69H485M383 207L273 55", "sinal")
        + linha("M171 180L435 119M159 141L423 80M149 102L413 41", "referencia")
        + '<circle cx="283" cy="69" r="8" class="ponto"/>'
        + texto(221, 119, "Região viável", "rotulo-bloco")
        + texto(295, 56, "Ótimo", "rotulo-eixo", "start")
        + texto(58, 17, "Produto B", "rotulo-eixo", "start")
        + texto(485, 234, "Produto A", "rotulo-eixo", "end"), 248)


def lqr():
    # Ganhos K(τ) da Riccati diferencial no pêndulo invertido (notebook do LQR, Q = diag(20, 0, 9, 0) e R = 1),
    # divididos pelo valor final e amostrados a cada 0,05 s de horizonte restante.
    tau = [i * .05 for i in range(61)]
    k3 = [0, 0.005, 0.022, 0.064, 0.144, 0.28, 0.429, 0.557, 0.63, 0.673, 0.698, 0.72, 0.739, 0.762, 0.786, 0.812, 0.838, 0.865, 0.889, 0.912, 0.932, 0.949, 0.961, 0.972, 0.98, 0.985, 0.989, 0.992, 0.993, 0.994, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.995, 0.996, 0.996, 0.996, 0.997, 0.997, 0.997, 0.998, 0.998, 0.998, 0.998, 0.999, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 1]
    k1 = [0, -0.009, -0.035, -0.08, -0.129, -0.165, -0.156, -0.101, -0.028, 0.056, 0.137, 0.227, 0.315, 0.413, 0.506, 0.603, 0.689, 0.771, 0.837, 0.893, 0.934, 0.965, 0.983, 0.995, 0.999, 1, 0.997, 0.993, 0.989, 0.984, 0.98, 0.977, 0.975, 0.973, 0.973, 0.973, 0.974, 0.975, 0.977, 0.979, 0.981, 0.983, 0.985, 0.987, 0.989, 0.991, 0.992, 0.994, 0.995, 0.996, 0.997, 0.998, 0.998, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1]
    return grafico(
        [("curva", list(zip(tau, k3))), ("sinal", list(zip(tau, k1)))],
        xmax=3, ymax=1.1, ymin=-.25, xnome="Horizonte restante τ (s)", ynome="K(τ) dividido pelo valor final",
        xticks=[(0, "0"), (1, "1"), (2, "2"), (3, "3")],
        yticks=[(0, "0"), (.5, "0,5"), (1, "1")])


def lei():
    pontos = [i / 100 for i in range(71)]
    return grafico(
        [("curva", [(u, (u - 1)**2 + (1.8*u - 1)**2 + .5*(u - .2)**2) for u in pontos]),
         ("sinal", [(.4, 0), (.4, 2.1)])],
        xmax=.7, ymax=2.1, xnome="Comando u (normalizado)", ynome="Custo J",
        xticks=[(0, "0"), (.2, "0,2"), (.4, "0,4"), (.6, "0,6"), (.7, "0,7")],
        yticks=[(0, "0"), (1, "1"), (2, "2")], fundo=[(0, .4)])


def sintonia():
    partes = [linha("M20 222H480", "eixo"),
              linha("M112 20V222", "sinal"), texto(119, 18, "Atraso de 2 min", "rotulo-menor", "start")]
    for y, largura, t, rotulo in [(58, 92, "2 min", "0%"), (110, 230, "5 min", "73,8%"), (162, 460, "10 min", "97,2%")]:
        partes.extend((f'<rect x="20" y="{y}" width="{largura}" height="30" class="janela"/>',
                       texto(28, y + 21, t, "rotulo-eixo", "start"),
                       texto(480, y + 21, rotulo, "rotulo-eixo", "end")))
    partes.append(texto(480, 250, "Fração do degrau prevista", "rotulo-eixo", "end"))
    return svg("".join(partes), 260)


def economia():
    return ('<table class="economia-assunto"><thead><tr><th scope="col">Energia</th><th scope="col">1ª hora</th>'
            '<th scope="col">2ª hora</th><th scope="col">Custo</th></tr></thead>'
            '<tbody><tr><th scope="row">Tarifa / kWh</th><td>R$ 0,10</td><td>R$ 0,60</td><td>—</td></tr>'
            '<tr><th scope="row">Constante</th><td>20 kWh</td><td>20 kWh</td><td>R$ 14,00</td></tr>'
            '<tr><th scope="row">Otimizada</th><td>25 kWh</td><td>16 kWh</td><td><strong>R$ 12,10</strong></td></tr></tbody>'
            '</table>')


def matriz(colunas, linhas):
    topo = "".join(f'<th scope="col">{escape(c)}</th>' for c in colunas)
    corpo = "".join(f'<tr><th scope="row">{escape(nome)}</th>'
                    + "".join(f'<td>{escape(v)}</td>' for v in valores) + '</tr>'
                    for nome, valores in linhas)
    return f'<table class="matriz-assunto"><thead><tr><td></td>{topo}</tr></thead><tbody>{corpo}</tbody></table>'


def razao():
    return ('<div class="balanco-assunto"><div><span>Corrente A</span><strong>240</strong><small>kg/h</small></div>'
            '<div class="balanco-fator"><span>× ⅓</span><b aria-hidden="true">→</b></div>'
            '<div><span>Referência de B</span><strong>80</strong><small>kg/h</small></div></div>')


FIGURAS = {
    "cascata": ("processo", "Malha de temperatura com vazão interna",
                "TIC envia a referência de vazão ao FIC. A medição de vazão fecha a malha interna e a de temperatura fecha a externa.", cascata),
    "feedforward": ("ramais", "Dois caminhos para a perturbação medida",
                    "Gff recebe d e soma sua ação à do controlador C. A mesma perturbação entra fisicamente no processo por Gd.", antecipacao),
    "razao": ("balanco", "Da vazão medida à referência",
              "Para 240 kg/h em A, o controlador de B recebe 80 kg/h. Essa proporção produz 17,5% de soluto nas condições do estudo abaixo.", razao),
    "limite-cruzado": ("operacao", "Sequência de ar e combustível",
                       "Na subida de carga, o ar sobe primeiro. Na descida, o combustível cai primeiro. O exemplo supõe proteção por excesso de ar.", limite),
    "faixa-dividida": ("plot-faixa", "Válvulas de resfriamento e aquecimento do reator",
                       "De 4 a 12 mA, a válvula de água fria fecha (linha contínua). De 12 a 20 mA, a válvula de vapor abre (linha tracejada). Figura redesenhada a partir do esquema dos slides da Parte III.", faixa),
    "seletivo": ("decisao", "Seleção da maior temperatura",
                 "Na primeira amostra do estudo, o seletor alto recebe 159, 164 e 172 °C e envia 172 °C ao regulador.", seletor),
    "override": ("instrumento", "Qual controlador comanda a válvula",
                 "Linha escura: comando aplicado. Em cada instante, ele é o menor valor entre a solicitação normal (pontilhada) e a de proteção (tracejada).", override),
    "tempo-morto": ("plot-atraso", "O que o atraso faz ao degrau",
                    "Na PD3 a 400 l/h, com PI-IMC, preditor e λ = 25 s, a resposta interna (tracejada) tem constante de 25 s. A temperatura (contínua) começa 25 s depois e atinge 63,2% aos 50 s.", resposta_atraso),
    "inferencial": ("instrumento", "O horário da coleta importa",
                    "Com atraso de 8 min, o laudo liberado aos 18 min é comparado com a estimativa calculada na coleta, aos 10 min.", inferencia),
    "adaptativo": ("calibracao", "O mesmo tanque reage em escalas diferentes",
                   "No cone do notebook, a constante de tempo cresce de 3,40 min a 3 m para 53,01 min a 9 m. A região azul delimita a faixa usada para o escalonamento.", adaptacao),
    "multivariavel": ("matriz", "Ganhos identificados da coluna piloto de destilação",
                      "Os dois atuadores afetam ambas as composições. Ganhos em p.p. por lb/min.",
                      lambda: matriz(["Refluxo", "Vapor"], [("Topo", ["12,776", "−18,887"]), ("Fundo", ["6,600", "−19,405"])])),
    "alocacao-polos": ("complexo", "Posições no plano complexo",
                       "Exemplo esquemático no domínio contínuo. Cruzes: polos desejados em −5 e −3 ± 2j. Círculos: posições iniciais de dois modos, em −0,5 e −1.", polos),
    "servomecanismo": ("plot-servo", "Erro permanente e ação integral",
                       "Curvas ilustrativas para referência unitária. A resposta tracejada tende a 0,8. A contínua tende a 1. As formas transitórias dependem da sintonia.", servo),
    "observadores": ("ramais", "A correção pela saída medida",
                    "Planta e modelo recebem a mesma entrada. A diferença y − ŷ é multiplicada por L e corrige a evolução do modelo.", observador),
    "otimizacao": ("regiao", "Qual ponto pode ser escolhido?",
                   "Ilustração de um problema linear. A região viável fica abaixo dos limites azulados e no primeiro quadrante. As retas pontilhadas representam valores iguais do objetivo.", viabilidade),
    "lqr": ("plot-lqr", "Do horizonte finito ao ganho constante",
            "Ganhos do ângulo, K₃ (linha contínua), e da posição do carro, K₁ (tracejada), divididos pelo valor final, em função do horizonte restante τ. Com Q = diag(20, 0, 9, 0) e R = 1, os dois se estabilizam em cerca de 2 s; K₁ tem o sinal trocado no começo.", lqr),
    "mpc-visao-geral": ("ciclo", "O ciclo de um horizonte móvel",
                       "A cada amostra, o controlador mede, prevê, otimiza e aplica só o primeiro movimento. A próxima medida inicia o cálculo novamente.", lancar),
    "mpc-predicoes": ("matriz-prev", "Como cada movimento entra na previsão",
                     "Exemplo escalar x(k+1) = 0,8x(k) + 0,5u(k), com y = x. Um comando só afeta as amostras seguintes à sua aplicação.",
                     lambda: matriz(["u(k)", "u(k+1)", "u(k+2)"],
                                    [("y(k+1)", ["0,50", "0", "0"]), ("y(k+2)", ["0,40", "0,50", "0"]), ("y(k+3)", ["0,32", "0,40", "0,50"])])),
    "mpc-lei": ("plot-lei", "O mínimo sob um limite de atuação",
                "No estudo abaixo, o ótimo livre é u ≈ 0,612. Com o limite de 0,40, a faixa sombreada é viável e o menor custo nela ocorre na borda.", lei),
    "mpc-sintonia": ("janela", "Quanto da resposta cabe no horizonte?",
                    "A janela de 2 minutos termina antes da primeira saída afetada. Em 10 minutos, a previsão já inclui 97,2% da resposta ao degrau.", sintonia),
    "mpc-economico": ("economia", "Mais calor quando a energia custa menos",
                      "O plano otimizado aumenta o consumo total de 40 para 41 kWh e reduz o custo em R$ 1,90. Ambos terminam a segunda hora em 60 °C.", economia),
}


def figura_assunto(slug, identificador="titulo-figura", fonte=None):
    perfil, titulo, legenda, renderizar = FIGURAS[slug]
    credito = ""
    if fonte:
        rotulo, url = fonte
        credito = f'<small class="credito-figura"><a href="{escape(url, quote=True)}">{escape(rotulo)}</a></small>'
    return perfil, (f'<figure class="assunto-figura" aria-labelledby="{identificador}">'
                    f'<h2 id="{identificador}">{escape(titulo)}</h2><div class="assunto-visual">{renderizar()}</div>'
                    f'<figcaption>{escape(legenda)}{credito}</figcaption></figure>')
