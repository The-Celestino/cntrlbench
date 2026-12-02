"""Figuras técnicas originais para as páginas da biblioteca."""

from html import escape
from math import exp, sqrt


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
        caixa(21, 34, 123, "Sensores", "T, P, vazão")
        + caixa(197, 93, 124, "Estimador", "f(T, P, vazão)", "bloco-forte")
        + caixa(373, 93, 124, "Regulador", "usa qualidade ŷ")
        + caixa(21, 156, 123, "Laboratório", "medida esparsa")
        + seta("M144 61H171V120H194") + seta("M321 120H370")
        + seta("M144 183H171V145H194", "sinal")
        + texto(265, 182, "validação e correção de viés", "rotulo-menor")
        + texto(344, 103, "ŷ"), 231)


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
    amostras = [i / 2 for i in range(73)]
    return grafico(
        [("referencia", [(0, 1), (36, 1)]),
         ("sinal", [(t, 1 - exp(-t / 5)) for t in amostras]),
         ("curva", [(t, 1 - exp(-max(0, t - 12) / 5)) for t in amostras])],
        xmax=36, ymax=1.1, xnome="Tempo (s)", ynome="Saída normalizada",
        xticks=[(0, "0"), (12, "12"), (24, "24"), (36, "36")],
        yticks=[(0, "0"), (.5, "0,5"), (1, "1")], fundo=[(0, 12)])


def faixa():
    grafico_faixa = grafico(
        [("curva", [(0, 0), (60, 100), (100, 100)]), ("sinal", [(0, 0), (60, 0), (100, 100)])],
        xmax=100, ymax=105, xnome="Comando do controlador (%)", ynome="Abertura (%)",
        xticks=[(0, "0"), (20, "20"), (40, "40"), (60, "60"), (80, "80"), (100, "100")],
        yticks=[(0, "0"), (50, "50"), (100, "100")])
    return grafico_faixa.replace("</svg>", '<path d="M395.6 33V205" class="marcador-interativo" '
                                  'data-posicao-faixa/></svg>') + (
        '<div class="assunto-interacao" data-ajuste-faixa hidden>'
        '<label for="comando-faixa">Comando total</label>'
        '<input id="comando-faixa" type="range" min="0" max="100" value="80">'
        '<output for="comando-faixa">80%</output>'
        '<p>Água quente <strong data-agua>100%</strong> · Potência elétrica <strong data-eletrica>50%</strong></p>'
        '</div>')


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
    return grafico(
        [("curva", [(0, 1.8), (25, 1.8), (75, .8), (100, .8)]),
         ("referencia", [(0, 1.34), (100, 1.34)])],
        xmax=100, ymax=2, xnome="Nível na faixa de operação (%)", ynome="Ganho proporcional",
        xticks=[(0, "0"), (25, "25"), (50, "50"), (75, "75"), (100, "100")],
        yticks=[(0, "0"), (1, "1"), (2, "2")], fundo=[(25, 75)])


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
    amostras = range(9)
    polos = (2 / (3 + sqrt(5)), 8 / (9 + sqrt(17)))
    return grafico(
        [("curva", [(t, polos[0] ** t) for t in amostras]), ("sinal", [(t, polos[1] ** t) for t in amostras])],
        xmax=8, ymax=1.1, xnome="Tempo (s)", ynome="Desvio inicial normalizado",
        xticks=[(0, "0"), (2, "2"), (4, "4"), (6, "6"), (8, "8")],
        yticks=[(0, "0"), (.5, "0,5"), (1, "1")])


def lei():
    pontos = [i / 100 for i in range(71)]
    grafico_lei = grafico(
        [("curva", [(u, (u - 1)**2 + (1.8*u - 1)**2 + .5*(u - .2)**2) for u in pontos])],
        xmax=.7, ymax=2.1, xnome="Comando u (normalizado)", ynome="Custo J",
        xticks=[(0, "0"), (.2, "0,2"), (.4, "0,4"), (.6, "0,6"), (.7, "0,7")],
        yticks=[(0, "0"), (1, "1"), (2, "2")], fundo=[(0, .4)])
    return grafico_lei.replace("</svg>", '<path d="M299.14 33V205" class="marcador-interativo" '
                                 'data-posicao-lei/></svg>').replace('class="janela"', 'class="janela" data-faixa-lei') + (
        '<div class="assunto-interacao" data-ajuste-lei hidden>'
        '<label for="limite-lei">Limite superior de comando</label>'
        '<input id="limite-lei" type="range" min="0.2" max="0.7" step="0.01" value="0.4">'
        '<output for="limite-lei">0,40</output>'
        '<p>Ótimo viável <strong data-otimo>0,400</strong> · Custo <strong data-custo>0,4584</strong></p>'
        '</div>')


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
    return ('<div class="balanco-assunto"><div><span>Corrente A</span><strong data-lider>240</strong><small>kg/h</small></div>'
            '<div class="balanco-fator"><span>× ⅓</span><b aria-hidden="true">→</b></div>'
            '<div><span>Referência de B</span><strong data-seguidora>80</strong><small>kg/h</small></div></div>'
            '<div class="assunto-interacao" data-ajuste-razao hidden><label for="vazao-razao">Vazão medida de A</label>'
            '<input id="vazao-razao" type="range" min="120" max="300" step="3" value="240">'
            '<output for="vazao-razao">240 kg/h · B acompanha com 80 kg/h</output></div>')


FIGURAS = {
    "cascata": ("processo", "Malha de temperatura com vazão interna",
                "TIC envia a referência de vazão ao FIC. A medição de vazão fecha a malha interna e a de temperatura fecha a externa.", cascata),
    "feedforward": ("ramais", "Dois caminhos para a perturbação medida",
                    "Gff recebe d e soma sua ação à do controlador C. A mesma perturbação entra fisicamente no processo por Gd.", antecipacao),
    "razao": ("balanco", "Da vazão medida à referência",
              "Para 240 kg/h em A, o controlador de B recebe 80 kg/h. Essa proporção produz 17,5% de soluto nas condições do estudo abaixo.", razao),
    "limite-cruzado": ("operacao", "Sequência de ar e combustível",
                       "Na subida de carga, o ar sobe primeiro. Na descida, o combustível cai primeiro. O exemplo supõe proteção por excesso de ar.", limite),
    "faixa-dividida": ("plot-faixa", "Sequência dos dois aquecedores",
                       "A água (linha contínua) chega à abertura máxima em 60% do comando. Acima desse ponto, ela permanece aberta e a contribuição elétrica (tracejada) aumenta.", faixa),
    "seletivo": ("decisao", "Seleção da maior temperatura",
                 "Na primeira amostra do estudo, o seletor alto recebe 159, 164 e 172 °C e envia 172 °C ao regulador.", seletor),
    "override": ("instrumento", "Troca de autoridade sobre a válvula",
                 "Linha escura: comando aplicado. Em cada instante, ele é o menor valor entre a solicitação normal (pontilhada) e a de proteção (tracejada).", override),
    "tempo-morto": ("plot-atraso", "O que o atraso faz ao degrau",
                    "Na malha do estudo, a resposta interna (tracejada) tem constante de 5 s. A saída física (contínua) aparece 12 s depois e atinge 63,2% aos 17 s.", resposta_atraso),
    "inferencial": ("instrumento", "Medições rápidas e análise esparsa",
                    "Temperatura, pressão e vazão alimentam o estimador. A análise de laboratório ajuda a validar e corrigir o viés.", inferencia),
    "adaptativo": ("calibracao", "Ganhos em diferentes níveis",
                   "Exemplo de ganho escalonado entre 1,80 e 0,80. Os ganhos locais são interpolados na zona sombreada. A linha tracejada indica um ganho fixo.", adaptacao),
    "multivariavel": ("matriz", "Matriz de ganhos relativos de um processo 2 × 2",
                      "Da matriz de ganhos do estudo abaixo, os termos fora da diagonal da RGA são positivos e próximos de 1. Eles indicam testar o pareamento cruzado.",
                      lambda: matriz(["Atuador 1", "Atuador 2"], [("Saída 1", ["−0,2", "1,2"]), ("Saída 2", ["1,2", "−0,2"])])),
    "alocacao-polos": ("complexo", "Posições no plano complexo",
                       "Exemplo esquemático no domínio contínuo. Cruzes: polos desejados em −5 e −3 ± 2j. Círculos: posições iniciais de dois modos, em −0,5 e −1.", polos),
    "servomecanismo": ("plot-servo", "Erro permanente e ação integral",
                       "Curvas ilustrativas para referência unitária. A resposta tracejada tende a 0,8. A contínua tende a 1. As formas transitórias dependem da sintonia.", servo),
    "observadores": ("ramais", "A correção pela saída medida",
                    "Planta e modelo recebem a mesma entrada. A diferença y − ŷ é multiplicada por L e corrige a evolução do modelo.", observador),
    "otimizacao": ("regiao", "Qual ponto pode ser escolhido?",
                   "Ilustração de um problema linear. A região viável fica abaixo dos limites azulados e no primeiro quadrante. As retas pontilhadas representam valores iguais do objetivo.", viabilidade),
    "lqr": ("plot-lqr", "O efeito de penalizar a atuação",
            "Amostras do integrador discreto do estudo, unidas por linhas para facilitar a leitura. Com R = 1 (linha contínua), x cai mais rápido do que com R = 4 (tracejada).", lqr),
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


def figura_assunto(slug):
    perfil, titulo, legenda, renderizar = FIGURAS[slug]
    return perfil, (f'<figure class="assunto-figura" aria-labelledby="titulo-figura">'
                    f'<h2 id="titulo-figura">{escape(titulo)}</h2><div class="assunto-visual">{renderizar()}</div>'
                    f'<figcaption>{escape(legenda)}</figcaption></figure>')
