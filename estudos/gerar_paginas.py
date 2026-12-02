"""Gera o índice e os roteiros HTML da ENGF96 para o GitHub Pages."""

import csv
import json
from html import escape
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DOCS = RAIZ / "docs"
REPO = "https://github.com/The-Celestino/ENGF96-toolbox-controle-avancado"
TREE = REPO + "/tree/main/"
BLOB = REPO + "/blob/main/"
ESCOLA = "https://eng.ufba.br/"
UFBA = "https://www.ufba.br/"
PROGRAMA = ("Componente ENGF96 no projeto pedagógico da UFBA",
            "https://www.eng.ufba.br/sites/eng.ufba.br/files/p_proj_curso_grad_controle_automacao.pdf#page=66")
LIVRO_MPC = ("Livro de MPC de Rawlings, Mayne e Diehl",
             "https://sites.engineering.ucsb.edu/~jbraw/mpc/")

REGULATORIO = ("Skogestad · Advanced control using decomposition and simple elements",
               "https://skoge.folk.ntnu.no/publications/2023/skogestad-advanced-regulatory-control_arc/README.html")
ESTADOS = ("Åström e Murray · State Feedback",
           "https://www.cds.caltech.edu/~murray/FBS/State_Feedback.html")
OBSERVACAO = ("Åström e Murray · Output Feedback e estimação",
              "https://www.cds.caltech.edu/~murray/FBS/Output_Feedback.html")
REFERENCIAS = {
    "tempo-morto": ("MathWorks · Projeto com preditor de Smith",
                   "https://www.mathworks.com/help/control/ug/control-of-processes-with-long-dead-time-the-smith-predictor.html"),
    "inferencial": OBSERVACAO,
    "adaptativo": ("MathWorks · Implementação de ganho escalonado",
                  "https://se.mathworks.com/help/slcontrol/ug/implement-gain-scheduled-pid-controllers.html"),
    "multivariavel": ("Skogestad e Postlethwaite · Multivariable Feedback Control",
                     "https://skoge.folk.ntnu.no/book/new2nd.html"),
    "alocacao-polos": ("Python Control Systems Library · Alocação com control.place",
                      "https://python-control.readthedocs.io/en/latest/generated/control.place.html"),
    "observadores": OBSERVACAO,
    "lqr": ("Tedrake · Linear Quadratic Regulators",
           "https://underactuated.mit.edu/lqr.html"),
    "mpc-lei": ("Tedrake · Trajectory Optimization",
               "https://underactuated.mit.edu/trajopt.html"),
    "mpc-economico": ("Rawlings et al. · Publicações sobre MPC econômico",
                    "https://sites.engineering.ucsb.edu/~jbraw/publications.html"),
}

MODULOS = {
    "2": ("Estratégias clássicas", "Arquiteturas de controle de processos, da cascata à interação entre malhas.", "Parte III"),
    "3": ("Projeto em espaço de estados", "Alocação de polos, servomecanismos, observadores e controle ótimo.", "Parte IV"),
    "4": ("Controle preditivo", "Predições, otimização, sintonia e objetivos econômicos.", "Parte IV e ementa"),
}
CLASSICOS = {
    "cascata": "01_controle_cascata",
    "feedforward": "02_antecipacao",
    "razao": "03_razao_limites_cruzados",
    "limite-cruzado": "03_razao_limites_cruzados",
    "faixa-dividida": "04_split_range",
    "seletivo": "05_controle_seletivo",
    "override": "05_controle_seletivo",
}
ENSAIOS = {
    "cascata": "Na Toolbox, abra Controle em cascata. Aplique a mesma carga à malha simples e à cascata e compare o IAE.",
    "feedforward": "Na Toolbox, abra Controle feedforward. Varie a amplitude da perturbação e compare as duas trajetórias.",
    "faixa-dividida": "Na Toolbox, abra Controle de faixa dividida e observe quando cada válvula é acionada.",
    "seletivo": "Na Toolbox, abra Controle seletivo e compare a trajetória com e sem a prioridade de proteção.",
    "override": "Na Toolbox, abra Controle seletivo. Altere o limite de proteção e compare o rastreamento.",
    "tempo-morto": "Na Toolbox, abra Preditor de Smith e repita o ensaio com atrasos diferentes.",
    "inferencial": "Na Toolbox, abra Observador de estados. Varie o erro inicial e acompanhe a convergência.",
    "adaptativo": "Na Toolbox, abra Modelar tanque cônico. Gere duas linearizações em níveis iniciais diferentes.",
    "alocacao-polos": "Na Toolbox, abra Alocação de polos e varie a velocidade desejada.",
    "servomecanismo": "Na Toolbox, abra Controle LQI e compare a atuação para diferentes resistências no circuito RLC.",
    "observadores": "Na Toolbox, abra Observador de estados e compare transientes para dois erros iniciais.",
    "lqr": "Na Toolbox, abra Controle LQR discreto e altere a temperatura e o nível iniciais.",
    "mpc-visao-geral": "Na Toolbox, abra Controle preditivo MPC e compare as respostas com e sem feedforward.",
    "mpc-predicoes": "O código do tanque aquecido inclui a construção das matrizes de previsão. Compare com a propagação direta.",
    "mpc-lei": "Na Toolbox, abra Controle preditivo MPC. Compare a trajetória com os comandos limitados e observe a resposta à carga.",
    "mpc-sintonia": "Na Toolbox, abra Controle preditivo MPC. Varie o horizonte ou o peso da variação do comando e exporte o CSV.",
    "mpc-economico": "Use o ensaio MPC como referência regulatória. Proponha um custo econômico adicional e justifique suas unidades.",
}
OUTROS_MATERIAIS = {
    "otimizacao": [("Convex Optimization, de Boyd e Vandenberghe", "https://web.stanford.edu/~boyd/cvxbook/")],
    "tempo-morto": [("Ensaios de controle em Python", BLOB+"toolbox-controle/controle.py")],
    "inferencial": [("Ensaio de observação em Python", BLOB+"toolbox-controle/controle.py")],
    "adaptativo": [("Simulação e linearização do tanque cônico", BLOB+"toolbox-controle/modelagem.py")],
    "multivariavel": [("Modelo multivariável do tanque aquecido", BLOB+"toolbox-controle/mpc/tanque_disciplina.py")],
    "alocacao-polos": [("Guia dos exercícios de alocação", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")],
    "servomecanismo": [("Circuito RLC com LQI", BLOB+"toolbox-controle/piloto/circuito_rlc_lqi.py")],
    "observadores": [("Exercícios de regulador, observador e servo", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")],
    "lqr": [("LQR discreto no tanque aquecido", BLOB+"toolbox-controle/mpc/lqr_disciplina.py")],
}


def pagina(titulo, prefixo, conteudo, atual, scripts=""):
    situacao = ' aria-current="page"'
    inicio = atual == "inicio"
    estilo_inicio = ('  <link rel="stylesheet" href="inicio.css?v=planta1">\n'
                     '  <link rel="stylesheet" href="home.css?v=bancada1">\n'
                     '  <link rel="stylesheet" href="tanque.css?v=nivel1">\n'
                     '  <link rel="stylesheet" href="tanque-demo.css?v=demo1">\n') if inicio else (
                         f'  <link rel="stylesheet" href="{prefixo}internas.css?v=nivel1">\n')
    classe_pagina = "pagina-inicio" if inicio else "pagina-interna"
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b3667">
  <title>{escape(titulo)} · CntrlBench</title>
  <link rel="icon" type="image/png" href="{prefixo}marca/cntrlbench-aba.png">
  <link rel="stylesheet" href="{prefixo}estilo.css?v=inicio3">
{estilo_inicio}</head>
<body class="{classe_pagina}">
  <a class="pular" href="#conteudo">Ir ao conteúdo</a>
  <header>
    <div class="cabecalho largura">
      <a class="marca-produto" href="{prefixo}index.html"{situacao if inicio else ""}><img class="marca-sinal" src="{prefixo}marca/cntrlbench.png" width="44" height="44" alt=""><span>CntrlBench</span></a>
      <a class="vinculo-poli" href="{ESCOLA}"><img class="poli" src="{prefixo}marca/politecnica.png" alt="Escola Politécnica da UFBA"></a>
    </div>
    <nav class="menu" aria-label="Navegação principal"><div class="largura">
      <a href="{prefixo}ferramentas.html"{situacao if atual == "ferramentas" else ""}>Ferramentas</a>
      <a href="{prefixo}assuntos/"{situacao if atual == "assuntos" else ""}>Biblioteca</a>
      <a href="{prefixo}index.html#materiais">Materiais</a>
      <button type="button" class="menu-busca" data-buscar hidden>Buscar <kbd>Ctrl K</kbd></button>
    </div></nav>
  </header>
  <main id="conteudo">
{conteudo.rstrip()}
  </main>
  <footer><div class="largura rodape">
    <a href="{UFBA}"><img src="{prefixo}marca/ufba.png" alt="Universidade Federal da Bahia" width="160" height="60"></a>
    <a href="{REPO}">GitHub</a>
    <a href="{ESCOLA}">Site da Escola Politécnica</a>
  </div></footer>
  <dialog class="busca-rapida" aria-labelledby="titulo-busca" data-raiz="{prefixo}">
    <form method="dialog" class="busca-rapida-cabecalho">
      <h2 id="titulo-busca">Buscar no CntrlBench</h2>
      <button class="botao neutro compacto" type="submit">Fechar</button>
    </form>
    <label for="pesquisa-geral">Assunto ou ferramenta</label>
    <input id="pesquisa-geral" type="search" placeholder="Ex.: MPC, cascata ou converter MATLAB" autocomplete="off">
    <p class="busca-contagem" role="status"></p>
    <ul class="busca-resultados"></ul>
  </dialog>
  <script type="module" src="{prefixo}busca-rapida.js"></script>
{scripts}
</body>
</html>
"""


def links(itens):
    return "".join(f'<li><a href="{escape(url, quote=True)}">{escape(nome)}</a></li>' for nome, url in itens)


def materiais(item):
    slug = item["slug"]
    resultado = []
    if slug in CLASSICOS:
        pasta = f"estrategias/{CLASSICOS[slug]}"
        resultado.extend([("Notebook do assunto", BLOB+f"{pasta}/toolbox.ipynb"),
                          ("Guia do assunto e ensaios", TREE+pasta)])
    if item["grupo"] == "2":
        resultado.append(("Slides da Parte III disponíveis no repositório",
                          BLOB+"estrategias/04_split_range/materiais_aula/ENGF96_parte_III.pdf"))
    resultado.extend(OUTROS_MATERIAIS.get(slug, []))
    if item["grupo"] == "2":
        resultado.append(REGULATORIO)
    elif item["grupo"] == "3" and slug in {"alocacao-polos", "servomecanismo"}:
        resultado.append(ESTADOS)
    if slug in REFERENCIAS:
        resultado.append(REFERENCIAS[slug])
    if item["grupo"] == "4":
        resultado.extend([("Código e instruções do estudo MPC", TREE+"toolbox-controle/mpc"), LIVRO_MPC])
    else:
        resultado.append(PROGRAMA)
    resultado.append(("Baixar o notebook integrado da ENGF96", "../downloads/Estudos-ENGF96.ipynb"))
    return resultado


def roteiro(item, itens):
    slug, nome, grupo = item["slug"], escape(item["titulo"]), item["grupo"]
    modulo, _, origem = MODULOS[grupo]
    sequencia = [a for a in itens if a["grupo"] == grupo]
    posicao = sequencia.index(item)
    vizinhos = (
        ("Anterior", sequencia[posicao-1] if posicao else None),
        ("Próximo", sequencia[posicao+1] if posicao+1 < len(sequencia) else None),
    )
    navegacao = "".join(
        f'<a href="{vizinho["slug"]}.html"><small>{rotulo}</small>{escape(vizinho["titulo"])}</a>'
        for rotulo, vizinho in vizinhos if vizinho
    )
    irmaos = [(a["titulo"], f'{a["slug"]}.html') for a in sequencia if a != item]
    passos = "".join(f'<li>{escape(p)}</li>' for p in item["procedimento"].split(" / "))
    ensaio = ENSAIOS.get(slug)
    pratica = f'<p class="pratica">{escape(ensaio)}</p>' if ensaio else ""
    conteudo = f"""
    <header class="faixa-interna faixa-roteiro"><div class="largura largura-interna">
      <nav class="trilha" aria-label="Localização"><a href="./">Biblioteca</a><span aria-hidden="true">/</span><a href="./#modulo-{grupo}">{escape(modulo)}</a></nav>
      <h1>{nome}</h1><p>{escape(item["resumo"])}</p>
    </div></header>
    <div class="miolo-interno largura largura-interna">
    <div class="roteiro">
      <aside class="indice-fixo"><nav aria-label="Nesta página"><h2>Nesta página</h2>
        <a href="#fundamento">Fundamento</a><a href="#procedimento">Roteiro de estudo</a>
        <a href="#aplicacao">Aplicação e diagnóstico</a><a href="#exercicio">Exercício resolvido</a><a href="#fontes">Materiais e fontes</a>
      </nav></aside>
      <article>
        <section id="fundamento"><h2>Fundamento</h2><p>{escape(item["fundamento"])}</p>
          <div class="equacao"><code>{escape(item["relacao"])}</code><button type="button" class="botao neutro compacto" data-copiar hidden>Copiar equação</button><span class="visualmente-oculto" role="status"></span></div>
        </section>
        <section id="procedimento"><h2>Roteiro de estudo</h2><ol>{passos}</ol>{pratica}</section>
        <section id="aplicacao"><h2>Aplicação e diagnóstico</h2>
          <p>{escape(item["aplicacao"])}</p>
          <h3>Como interpretar</h3><p>{escape(item["criterio"])}</p>
        </section>
        <section id="exercicio"><h2>Exercício resolvido</h2><p>{escape(item["exercicio"])}</p>
          <details><summary>Ver resolução</summary><p>{escape(item["resolucao"])}</p></details>
        </section>
        <section id="fontes"><h2>Materiais e fontes</h2>
          <p>Base do roteiro: Márcio André Fernandes Martins, <cite>Controle Avançado e Multivariável (ENGF96)</cite>, {escape(origem)}. Texto de estudo e exercício elaborados para o CntrlBench.</p>
          <ul class="recursos">{links(materiais(item))}</ul>
        </section>
      </article>
    </div>
    <nav class="sequencia" aria-label="Sequência de estudo">{navegacao}</nav>
    <section class="relacionados"><h2>Mais deste módulo</h2><ul class="recursos">{links(irmaos)}</ul></section>
    </div>"""
    return pagina(item["titulo"], "../", conteudo, "assuntos", '<script src="../leitura.js" defer></script>')


def lista_modulos(itens):
    partes = []
    for grupo, (nome, descricao, _) in MODULOS.items():
        linhas = []
        for item in itens:
            if item["grupo"] != grupo:
                continue
            linhas.append(f'<li data-assunto><a href="{item["slug"]}.html">{escape(item["titulo"])}</a>'
                          f'<p>{escape(item["resumo"])}</p></li>')
        partes.append(f'<section class="modulo" id="modulo-{grupo}" data-modulo>'
                      f'<div><h2>{escape(nome)}</h2><p>{escape(descricao)}</p></div>'
                      f'<ul>{"".join(linhas)}</ul></section>')
    return "\n".join(partes)


def indice(itens):
    conteudo = f"""
    <header class="faixa-interna faixa-biblioteca"><div class="largura largura-interna destaque-interno">
      <div><h1>Biblioteca de controle</h1><p>{len(itens)} assuntos com aplicações, exercícios resolvidos e referências para aprofundar.</p></div>
      <figure class="foto-interna"><img src="../plantas/destilacao-montreal-mobile.webp" width="610" height="405" alt="Torres de destilação de uma refinaria em Montreal"><figcaption>Montreal · <a href="https://commons.wikimedia.org/wiki/File:Shell_Montreal_East_Refinery.jpg">Fredoues / Wikimedia Commons</a></figcaption></figure>
    </div></header>
    <div class="miolo-interno largura largura-interna">
    <div class="filtros-biblioteca">
    <nav class="modulos-nav" aria-label="Módulos">
      <a href="./" data-filtro="">Todos</a>
      {"".join(f'<a data-filtro="{i}" href="#modulo-{i}">{escape(dados[0])}</a>' for i, dados in MODULOS.items())}
    </nav>
    <div class="busca" hidden>
      <label for="filtrar-assuntos">Buscar assunto <kbd title="Atalho para a busca">/</kbd></label>
      <input type="search" id="filtrar-assuntos" placeholder="Ex.: cascata, Smith ou MPC">
      <p id="busca-resultado" role="status"></p>
    </div>
    </div>
    {lista_modulos(itens)}
    </div>
    """
    return pagina("Assuntos da ENGF96", "../", conteudo, "assuntos",
                  '<script src="../buscar.js?v=cntrlbench" defer></script>')


def bloco_conversao(chave, nome):
    base = "downloads/exemplos/"
    arquivos = DOCS/base
    original = escape((arquivos/f"{chave}.m").read_text(encoding="utf-8").rstrip())
    convertido = escape((arquivos/f"{chave}.txt").read_text(encoding="utf-8").rstrip())
    return f"""
          <section class="exemplo-codigo" data-amostra="{chave}">
            <h4>{nome}</h4>
            <div class="codigo-pares">
              <figure><figcaption>MATLAB</figcaption><pre tabindex="0"><code>{original}</code></pre></figure>
              <figure><figcaption>Python gerado</figcaption><pre tabindex="0"><code>{convertido}</code></pre></figure>
            </div>
            <ul class="links-demo">
              <li><a href="{base}{chave}.m" download>Baixar fonte MATLAB</a></li>
              <li><a href="{base}{chave}-python.zip" download>Baixar projeto Python e relatório</a></li>
            </ul>
          </section>"""


def vitrine():
    return f"""
    <section class="vitrine" id="ferramentas" aria-label="Demonstrações das ferramentas">
      <div class="vitrine-tabs" hidden>
        <button type="button" data-demo="converter">Converter</button>
        <button type="button" data-demo="simular">Simular</button>
        <button type="button" data-demo="diagramar">Diagramar</button>
      </div>
      <section class="vitrine-painel" id="demo-converter">
        <header><h3>MATLAB → Python</h3><p>Exemplos processados pelo conversor. Compare o código e baixe os dois lados.</p></header>
        <label class="amostra-seletor" hidden>Exemplo
          <select id="seletor-amostra"><option value="matrizes">Operações matriciais</option><option value="modelo">Função de transferência</option></select>
        </label>
{bloco_conversao("matrizes", "Operações matriciais")}{bloco_conversao("modelo", "Função de transferência")}
      </section>
      <section class="vitrine-painel" id="demo-simular">
        <header><h3>MPC com e sem feedforward</h3><p>Mesma planta e mesmos limites de atuação, sob uma mudança na temperatura de alimentação.</p></header>
        <dl class="metricas-demo">
          <div><dt>IAE sem feedforward</dt><dd>66,05 <small>°C·min</small></dd></div>
          <div><dt>IAE com feedforward</dt><dd>4,84 <small>°C·min</small></dd></div>
        </dl>
        <p>Erro térmico absoluto integrado após a perturbação, neste ensaio Python.</p>
        <ul class="links-demo">
          <li><a href="downloads/exemplos/tanque-mpc.csv" download>Baixar os sinais em CSV</a></li>
          <li><a href="assuntos/mpc-visao-geral.html">Ler o estudo completo</a></li>
        </ul>
{grafico_interativo()}
      </section>
      <section class="vitrine-painel" id="demo-diagramar">
        <header><h3>Malha de controle</h3><p>Acompanhe o trajeto do sinal medido. Baixe o projeto para editar no CntrlBench.</p></header>
        <div class="diagrama-demo" aria-label="Referência, somador, controlador e planta">
          <span>Referência</span><i aria-hidden="true">›</i><span>Somador</span><i aria-hidden="true">›</i><span>Controlador</span><i aria-hidden="true">›</i><span>Planta</span>
          <div class="diagrama-retorno">Retorno pelo sensor</div>
        </div>
        <label class="controle-retorno" hidden><input id="retorno-ensaio" type="checkbox" checked> Mostrar realimentação</label>
        <ul class="links-demo"><li><a href="downloads/exemplos/malha-fechada.json" download>Baixar malha editável em JSON</a></li></ul>
      </section>
    </section>"""


def grafico_interativo():
    return """
      <figure class="ensaio" id="ensaio-mpc">
        <div class="ensaio-cabecalho"><strong>MPC no tanque aquecido</strong><span>Temperatura (°C)</span></div>
        <canvas id="resposta" role="img" aria-label="Comparação entre MPC com e sem feedforward no tanque aquecido" hidden></canvas>
        <noscript><img class="ensaio-fallback" src="marca/previa-mpc.png" width="900" height="300" alt="A temperatura com feedforward permanece perto da referência após a perturbação, enquanto a temperatura sem feedforward sobe."></noscript>
        <div class="legenda" aria-hidden="true"><span><i></i> Sem feedforward</span><span><i class="legenda-ff"></i> Com feedforward</span><span><i class="legenda-ref"></i> Referência</span></div>
        <div class="ensaio-controles" hidden>
          <label for="tempo-ensaio">Tempo <output id="leitura-tempo" for="tempo-ensaio" aria-live="off">80,5 min</output></label>
          <input id="tempo-ensaio" type="range" min="0" max="140" value="25" step="1">
          <button id="reproduzir-ensaio" class="botao neutro compacto" type="button">Reproduzir</button>
          <div class="ensaio-leitura"><span>Sem feedforward <strong id="leitura-sem"></strong></span><span>Com feedforward <strong id="leitura-com"></strong></span></div>
        </div>
        <figcaption>Aos 80 min, a alimentação aquece 8 °C. <a href="assuntos/mpc-visao-geral.html">Ler o roteiro de MPC</a>.</figcaption>
      </figure>"""


def ferramentas():
    conteudo = f"""
    <header class="faixa-interna faixa-ferramentas"><div class="largura largura-interna destaque-interno">
      <div><h1>Ferramentas em ação</h1><p>Compare a conversão MATLAB–Python, examine um ensaio de MPC e baixe uma malha editável.</p>
      <a class="botao" href="index.html#caso">Testar o simulador de nível</a></div>
      <figure class="foto-interna"><img src="plantas/port-arthur-mobile.webp" width="720" height="490" alt="Torres e equipamentos iluminados da refinaria de Port Arthur"><figcaption>Port Arthur · <a href="https://commons.wikimedia.org/wiki/File:Industrial-720706_640.jpg">Carol M. Highsmith / Library of Congress</a></figcaption></figure>
    </div></header>
    <div class="miolo-interno largura largura-interna">
{vitrine()}
    </div>"""
    return pagina("Ferramentas em ação", "./", conteudo, "ferramentas",
                  '<script src="demonstracao.js?v=inicio3" defer></script>\n'
                  '  <script src="resposta.js?v=nivel1" defer></script>')


def fluxo_inicio():
    return """
    <section class="faixa-fluxo" id="ferramentas" aria-labelledby="titulo-fluxo">
      <div class="largura largura-inicio">
        <h2 id="titulo-fluxo">Do modelo ao diagrama</h2>
        <p>Traga um projeto existente ou comece por um dos ensaios da toolbox.</p>
        <div class="fluxo" data-fluxo>
          <div class="fluxo-etapas" aria-label="Etapas do trabalho" hidden>
            <button type="button" data-painel="fluxo-converter"><span>01</span> Converter</button>
            <button type="button" data-painel="fluxo-simular"><span>02</span> Simular</button>
            <button type="button" data-painel="fluxo-diagramar"><span>03</span> Diagramar</button>
          </div>
          <div class="fluxo-paineis">
            <section class="fluxo-painel" id="fluxo-converter" aria-label="Converter">
              <div><h3>Traga seus modelos para Python</h3><p>Importe arquivos MATLAB ou um ZIP. Leve o código gerado, as dependências e um relatório que explica o que foi convertido e o que exige revisão.</p>
                <a href="ferramentas.html#demo-converter">Comparar MATLAB e Python</a></div>
              <div class="fluxo-codigo" aria-label="Trecho de um modelo de primeira ordem">
                <div><span>MATLAB</span><pre><code>planta = tf([2], [4 1]);</code></pre></div>
                <div><span>Python</span><pre><code>planta = _matlab.tf(numerador,
                     denominador)</code></pre></div>
              </div>
            </section>
            <section class="fluxo-painel" id="fluxo-simular" aria-label="Simular">
              <div><h3>Compare estratégias na mesma planta</h3><p>Ajuste parâmetros e veja como a resposta muda. Compare estratégias clássicas, projeto em espaço de estados e MPC, e exporte os sinais para analisar os resultados.</p>
                <a href="#caso">Experimentar o ensaio de nível</a></div>
              <dl class="fluxo-comparacao"><div><dt>Controle PI</dt><dd>A abertura acompanha o erro de nível.</dd></div><div><dt>Válvula fixa</dt><dd>A abertura permanece no valor inicial.</dd></div></dl>
            </section>
            <section class="fluxo-painel" id="fluxo-diagramar" aria-label="Diagramar">
              <div><h3>Deixe a malha pronta para compartilhar</h3><p>Monte o diagrama de blocos, nomeie os sinais e exporte uma imagem para o relatório ou um JSON editável para a próxima revisão.</p>
                <a href="ferramentas.html#demo-diagramar">Abrir o exemplo de malha</a></div>
              <figure class="fluxo-malha">
                <div class="diagrama-demo" aria-label="Referência, somador, controlador e planta"><span>Referência</span><i aria-hidden="true">›</i><span>Somador</span><i aria-hidden="true">›</i><span>Controle</span><i aria-hidden="true">›</i><span>Planta</span><div class="diagrama-retorno">Medição do sensor</div></div>
                <figcaption>O sinal medido retorna ao somador e fecha a malha.</figcaption>
              </figure>
            </section>
          </div>
        </div>
      </div>
    </section>"""


OPCOES_NIVEL = ('<option value="vazao">Aumentar a vazão de saída</option>'
                '<option value="referencia">Elevar o nível desejado</option>'
                '<option value="limite">Limitar a abertura da válvula</option>')


def desenho_nivel(classe, modo=""):
    alvo = f' data-tanque-demo="{modo}"' if modo else ""
    return f"""
          <div class="bancada-modelo {classe}" data-tanque-nivel{alvo} aria-hidden="true">
            <i class="base-tanque"></i><i class="tubo-tanque tubo-entrada"></i><i class="tubo-tanque tubo-saida"></i>
            <i class="tanque-valvula valvula-entrada"></i><i class="tanque-valvula valvula-saida"></i>
            <i class="tanque-suporte tanque-suporte-esquerdo"></i><i class="tanque-suporte tanque-suporte-direito"></i>
            <i class="tanque-corpo"><i class="tanque-porta"></i><i class="tanque-indicador"></i><i class="tanque-janela"><i></i></i></i><i class="tanque-bocal"></i>
          </div>"""


def bancada_nivel():
    return f"""
    <section class="faixa-caso faixa-nivel" id="caso" aria-labelledby="titulo-caso">
      <div class="largura largura-inicio">
        <header class="nivel-cabecalho">
          <h2 id="titulo-caso">Controle de nível em ação</h2>
          <p>Dois tanques iguais começam com 50 cm de líquido. Abra uma saída extra e veja como o nível muda com uma válvula fixa e com controle automático.</p>
        </header>
        <div class="nivel-demo" data-simulador-nivel hidden>
          <div class="nivel-iniciar">
            <button class="botao" type="button" data-reproduzir-nivel>Abrir a saída extra</button>
            <p>O ensaio mostra 30 minutos em poucos segundos.</p>
          </div>
          <div class="nivel-comparativo">
            <div class="nivel-duelo" aria-label="Comparação entre os dois tanques">
              <div class="lado-tanque lado-fixa"><h3>Válvula fixa</h3>
                <div class="nivel-cena">{desenho_nivel("bancada-modelo-lab", "fixa")}</div>
                <p class="nivel-numero" data-visor-nivel="nivelFixo">50,0 cm</p><p>Abertura <span data-visor-nivel="aberturaFixa">37,6%</span></p>
              </div>
              <div class="lado-tanque lado-pi"><h3>Controle PI</h3>
                <div class="nivel-cena">{desenho_nivel("bancada-modelo-lab", "pi")}</div>
                <p class="nivel-numero" data-visor-nivel="nivelPI">50,0 cm</p><p>Abertura <span data-visor-nivel="aberturaPI">37,6%</span></p>
              </div>
            </div>
            <div class="nivel-resultados">
              <div class="nivel-graficos"><figure><figcaption>Nível ao longo do tempo <span>cm</span></figcaption><canvas data-grafico-nivel="nivel" role="img" aria-label="Nível dos tanques em centímetros ao longo do ensaio"></canvas></figure></div>
              <div class="legenda nivel-legenda"><span><i class="legenda-ff"></i> Controle PI</span><span><i></i> Válvula fixa</span><span><i class="legenda-ref"></i> Nível desejado</span></div>
              <p class="nivel-tempo">Tempo simulado <strong data-visor-nivel="tempo">0,0 min</strong></p>
            </div>
          </div>
          <p class="nivel-retorno" id="status-nivel" role="status">Pronto. Os dois tanques estão em equilíbrio.</p>
          <details class="nivel-ajustes">
            <summary>Cenários, linha do tempo e dados</summary>
            <div class="nivel-ajustes-conteudo">
              <div class="nivel-escolhas">
                <label for="cenario-nivel">Cenário</label><select id="cenario-nivel" aria-describedby="detalhe-cenario">{OPCOES_NIVEL}</select>
                <p id="detalhe-cenario">A saída drena mais 55 L/min a partir do minuto 4.</p>
                <div class="nivel-transporte"><label for="tempo-nivel">Linha do tempo <output for="tempo-nivel" data-visor-nivel="tempo" aria-live="off">0,0 min</output></label><input id="tempo-nivel" type="range" min="0" max="600" step="1" value="0"></div>
                <div class="nivel-botoes"><button class="botao neutro" type="button" id="reiniciar-nivel">Reiniciar</button><button class="nivel-download" type="button" id="exportar-nivel">Baixar dados (CSV)</button></div>
                <p class="nivel-comparacao">IAE em cm·min · PI <span data-visor-nivel="iaePI">0,0</span> · Fixa <span data-visor-nivel="iaeFixo">0,0</span></p>
              </div>
              <div class="nivel-graficos"><figure><figcaption>Abertura da válvula <span>%</span></figcaption><canvas data-grafico-nivel="abertura" role="img" aria-label="Abertura da válvula em porcentagem e limite de atuação ao longo do ensaio"></canvas></figure></div>
            </div>
          </details>
        </div>
        <noscript><p>Ative JavaScript para experimentar a simulação no navegador.</p></noscript>
        <details class="nivel-metodo"><summary>Modelo e hipóteses do ensaio</summary>
          <p>O balanço de volume é <code>A·dh/dt = Qentrada − Qsaída</code>. O tanque tem área de 1 m² e altura de 1 m. A entrada é proporcional à abertura, até 320 L/min. A saída por gravidade segue <code>0,17√h</code> em m³/min, com o nível em metros. Nos dois modos, o tanque parte de 50 cm em equilíbrio.</p>
          <p>O PI usa Kp = 2,6 m⁻¹ e Ki = 0,8 (m·min)⁻¹, com integração condicional quando o atuador satura. O modelo avança por Euler com passo de 0,05 min. O IAE soma o erro absoluto a partir da mudança no minuto 4.</p>
          <ul>{links([("APMonitor · Balanço e controle de nível em tanque", "https://apmonitor.com/apps/level/instructions.php"),
            ("MathWorks · Integração condicional em controladores PID", "https://www.mathworks.com/help/simulink/slref/anti-windup-control-using-a-pid-controller.html")])}</ul>
        </details>
      </div>
    </section>"""


def inicio(itens):
    baixar = '<a href="downloads/Toolbox-Controle-Avancado.zip" download="CntrlBench-Windows.zip"'
    conteudo = f"""
    <section class="hero-bancada" aria-labelledby="titulo-inicio">
      <picture class="hero-paisagem">
        <source media="(max-width: 620px)" srcset="plantas/izmit-mobile.webp">
        <img src="plantas/izmit.webp" width="1920" height="660" alt="Refinaria à beira da baía de İzmit, na Turquia, com torres industriais e montanhas ao fundo" fetchpriority="high">
      </picture>
      <div class="largura largura-inicio hero-corpo">
        <p class="hero-descricao">Ferramentas para Controle</p>
        <h1 id="titulo-inicio">Controle de processos<span>na prática</span></h1>
        <p class="hero-resumo">Converta projetos MATLAB para Python, teste como a planta responde e leve as curvas e a malha para o seu próximo projeto.</p>
        <div class="hero-acoes"><a class="botao acao-bancada" href="#caso">Experimentar o simulador <span aria-hidden="true">↘</span></a>{baixar} class="botao acao-download">Baixar para Windows</a></div>
      </div>
      <div class="largura largura-inicio hero-cena hero-cena-ciclo">
{desenho_nivel("bancada-modelo-hero bancada-ciclo")}
        <button class="pausar-ciclo" type="button" data-pausar-ciclo hidden>Pausar animação</button>
      </div>
      <div class="largura largura-inicio hero-credito"><a href="https://commons.wikimedia.org/wiki/File:Refinery.jpg">Refinaria na baía de İzmit · isakarakus / Wikimedia Commons</a></div>
    </section>
    <section class="largura largura-inicio proposito" id="proposito" aria-labelledby="titulo-proposito">
      <div class="proposito-texto">
        <h2 id="titulo-proposito">Entenda a malha antes de mexer no controlador</h2>
        <p>Em uma planta química, uma mudança na temperatura ou na vazão de alimentação pode afetar toda a malha. O CntrlBench reúne as ferramentas para reproduzir esse cenário, comparar estratégias e documentar o que aconteceu.</p>
      </div>
      <figure class="proposito-foto">
        <picture><source media="(max-width: 680px)" srcset="plantas/destilacao-montreal-mobile.webp"><img src="plantas/destilacao-montreal.webp" width="1220" height="810" loading="lazy" alt="Torres, tubulações e vapor na unidade de destilação de petróleo bruto da antiga refinaria Shell em Montreal"></picture>
        <figcaption>Unidade de destilação em Montreal · <a href="https://commons.wikimedia.org/wiki/File:Shell_Montreal_East_Refinery.jpg">Fredoues / Wikimedia Commons</a></figcaption>
      </figure>
    </section>
{fluxo_inicio()}
{bancada_nivel()}
    <section class="faixa-recursos" aria-labelledby="titulo-recursos">
      <div class="largura largura-inicio recursos-layout">
        <div>
          <h2 id="titulo-recursos">Use o CntrlBench no seu próximo projeto</h2>
          <p>A toolbox roda no seu computador. Instale com Python 3.11 ou 3.12 e use a interface no navegador.</p>
          {baixar} class="botao">Baixar para Windows</a>
          <details class="instalacao-inicio">
            <summary>Como instalar</summary>
            <ol id="instalacao"><li>Instale o Python 3.11 ou 3.12 e extraia o ZIP do CntrlBench.</li>
              <li>Abra <code>Abrir-Toolbox.cmd</code>.</li>
              <li>Aguarde a instalação das dependências. A toolbox abrirá no navegador.</li></ol>
          </details>
        </div>
        <div class="recursos-links" id="materiais">
          <h3>Biblioteca e materiais</h3>
          <p>{len(itens)} assuntos, das estratégias clássicas ao controle preditivo.</p>
          <ul>{links([("Explorar biblioteca", "assuntos/"), ("Notebook integrado para Jupyter ou Colab", "downloads/Estudos-ENGF96.ipynb"),
            ("Notebooks de controle clássico", TREE+"estrategias"), ("Dados e materiais de identificação", TREE+"materiais_comuns"),
            ("Manual do CntrlBench", BLOB+"toolbox-controle/LEIA-ME.md"), PROGRAMA])}</ul>
        </div>
      </div>
    </section>"""
    return pagina("Ferramentas para Controle", "./", conteudo, "inicio",
                  '<script src="inicio.js?v=nivel1" defer></script>\n'
                  '  <script src="cena.js?v=nivel1" defer></script>\n'
                  '  <script type="module" src="tanque-demo.mjs?v=demo1"></script>')


def main():
    with (RAIZ/"estudos/roteiros.txt").open(encoding="utf-8-sig", newline="") as arquivo:
        itens = [item for item in csv.DictReader(arquivo, delimiter="|")
                 if item["grupo"] in MODULOS]
    with (RAIZ/"estudos/aplicacoes.txt").open(encoding="utf-8-sig", newline="") as arquivo:
        aplicacoes = {item["slug"]: item for item in csv.DictReader(arquivo, delimiter="|")}
    if set(aplicacoes) != {item["slug"] for item in itens}:
        raise ValueError("Cada roteiro deve ter uma aplicação e um critério de análise.")
    for item in itens:
        item.update(aplicacoes[item["slug"]])
    if len({item["slug"] for item in itens}) != len(itens):
        raise ValueError("Os roteiros precisam de identificadores únicos.")
    pasta = DOCS/"assuntos"
    pasta.mkdir(exist_ok=True)
    (DOCS/"index.html").write_text(inicio(itens), encoding="utf-8", newline="\n")
    (DOCS/"ferramentas.html").write_text(ferramentas(), encoding="utf-8", newline="\n")
    (pasta/"index.html").write_text(indice(itens), encoding="utf-8", newline="\n")
    for item in itens:
        (pasta/f'{item["slug"]}.html').write_text(roteiro(item, itens), encoding="utf-8", newline="\n")
    indice_busca = [
        {"titulo": "Simulador de nível do tanque", "grupo": "Ferramentas", "url": "index.html#caso", "termos": "PI válvula tanque balanço"},
        {"titulo": "Converter MATLAB para Python", "grupo": "Ferramentas", "url": "ferramentas.html#demo-converter"},
        {"titulo": "Reproduzir ensaio MPC", "grupo": "Ferramentas", "url": "ferramentas.html#ensaio-mpc"},
        {"titulo": "Editor de diagramas", "grupo": "Ferramentas", "url": "ferramentas.html#demo-diagramar"},
        {"titulo": "Instalar o CntrlBench", "grupo": "Instalação", "url": "index.html#instalacao"},
    ]
    indice_busca.extend({
        "titulo": item["titulo"], "grupo": MODULOS[item["grupo"]][0],
        "url": f'assuntos/{item["slug"]}.html',
        "termos": item["resumo"],
    } for item in itens)
    (DOCS/"indice-busca.json").write_text(json.dumps(indice_busca, ensure_ascii=False, indent=2)+"\n",
                                       encoding="utf-8", newline="\n")
    print(f"{len(itens)} roteiros, a home e a página de ferramentas gerados.")


if __name__ == "__main__":
    main()
