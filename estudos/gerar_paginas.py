"""Gera o índice e os roteiros HTML da ENGF96 para o GitHub Pages."""

import csv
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

MODULOS = {
    "1": ("Introdução", "Metas, benefícios da automação e hierarquia industrial.", "Parte II"),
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
    "automacao": "Compare os ensaios de Cascata e Feedforward na Toolbox.",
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
    "automacao": [("Material de identificação", TREE+"materiais_comuns")],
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
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b3667">
  <title>{escape(titulo)} · ENGF96</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="{prefixo}estilo.css?v=ufba">
</head>
<body>
  <a class="pular" href="#conteudo">Ir ao conteúdo</a>
  <header>
    <div class="cabecalho largura">
      <a href="{ESCOLA}"><img class="poli" src="{prefixo}marca/politecnica.png" alt="Escola Politécnica da UFBA"></a>
      <div class="assinatura">Projeto didático<strong>ENGF96</strong></div>
    </div>
    <nav class="menu" aria-label="Navegação principal"><div class="largura">
      <a href="{prefixo}index.html"{situacao if atual == "inicio" else ""}>Início</a>
      <a href="{prefixo}assuntos/"{situacao if atual == "assuntos" else ""}>Assuntos</a>
      <a href="{prefixo}index.html#instalacao">Instalação</a>
      <a href="{prefixo}index.html#materiais">Materiais</a>
      <a href="{REPO}">GitHub</a>
    </div></nav>
  </header>
  <main id="conteudo" class="largura">
{conteudo.rstrip()}
  </main>
  <footer><div class="largura rodape">
    <a href="{UFBA}"><img src="{prefixo}marca/ufba.png" alt="Universidade Federal da Bahia" width="160" height="60"></a>
    <div><strong>ENGF96 · Controle Avançado e Multivariável</strong><br>Projeto didático da disciplina</div>
    <a href="{ESCOLA}">Site da Escola Politécnica</a>
  </div></footer>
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
    if item["grupo"] == "4":
        resultado.extend([("Código e instruções do estudo MPC", TREE+"toolbox-controle/mpc"), LIVRO_MPC])
    else:
        resultado.append(PROGRAMA)
    resultado.append(("Baixar o notebook integrado da ENGF96", "../downloads/Estudos-ENGF96.ipynb"))
    return resultado


def roteiro(item, itens):
    slug, nome, grupo = item["slug"], escape(item["titulo"]), item["grupo"]
    modulo, _, origem = MODULOS[grupo]
    irmaos = [(a["titulo"], f'{a["slug"]}.html') for a in itens
              if a["grupo"] == grupo and a["slug"] != slug]
    passos = "".join(f'<li>{escape(p)}</li>' for p in item["procedimento"].split(" / "))
    ensaio = ENSAIOS.get(slug)
    pratica = f'<p class="pratica">{escape(ensaio)}</p>' if ensaio else ""
    conteudo = f"""
    <nav class="trilha" aria-label="Localização"><a href="./">Assuntos</a><span aria-hidden="true">/</span><a href="./#modulo-{grupo}">{escape(modulo)}</a></nav>
    <header class="titulo-pagina"><h1>{nome}</h1><p>{escape(item["resumo"])}</p></header>
    <div class="roteiro">
      <aside class="indice-fixo"><nav aria-label="Nesta página"><h2>Nesta página</h2>
        <a href="#fundamento">Fundamento</a><a href="#procedimento">Roteiro de estudo</a>
        <a href="#exercicio">Exercício resolvido</a><a href="#fontes">Materiais e fontes</a>
      </nav></aside>
      <article>
        <section id="fundamento"><h2>Fundamento</h2><p>{escape(item["fundamento"])}</p>
          <p class="equacao"><code>{escape(item["relacao"])}</code></p>
        </section>
        <section id="procedimento"><h2>Roteiro de estudo</h2><ol>{passos}</ol>{pratica}</section>
        <section id="exercicio"><h2>Exercício resolvido</h2><p>{escape(item["exercicio"])}</p>
          <details><summary>Ver resolução</summary><p>{escape(item["resolucao"])}</p></details>
        </section>
        <section id="fontes"><h2>Materiais e fontes</h2>
          <p>Base do roteiro: Márcio André Fernandes Martins, <cite>Controle Avançado e Multivariável (ENGF96)</cite>, {escape(origem)}. Texto de estudo e exercício elaborados para a Toolbox.</p>
          <ul class="recursos">{links(materiais(item))}</ul>
        </section>
      </article>
    </div>
    <section class="relacionados"><h2>Mais deste módulo</h2><ul class="recursos">{links(irmaos)}</ul></section>"""
    return pagina(item["titulo"], "../", conteudo, "assuntos")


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
    <header class="titulo-pagina"><h1>Assuntos da ENGF96</h1>
      <p>Roteiros de estudo organizados pela ementa e pelos slides da disciplina.</p></header>
    <nav class="modulos-nav" aria-label="Módulos">
      {"".join(f'<a href="#modulo-{i}">{escape(dados[0])}</a>' for i, dados in MODULOS.items())}
    </nav>
    <div class="busca" hidden>
      <label for="filtrar-assuntos">Buscar assunto</label>
      <input type="search" id="filtrar-assuntos" placeholder="Ex.: cascata, Smith ou MPC">
      <p id="busca-resultado" role="status"></p>
    </div>
    {lista_modulos(itens)}
    """
    return pagina("Assuntos da ENGF96", "../", conteudo, "assuntos",
                  '<script src="../buscar.js" defer></script>')


def inicio(itens):
    caminhos = []
    for grupo, (nome, descricao, _) in MODULOS.items():
        quantidade = sum(item["grupo"] == grupo for item in itens)
        caminhos.append(f'<li><a href="assuntos/#modulo-{grupo}"><strong>{escape(nome)}</strong>'
                        f'<span>{quantidade} roteiros</span></a><p>{escape(descricao)}</p></li>')
    conteudo = f"""
    <section class="abertura">
      <div>
        <h1>Controle Avançado<br>e Multivariável</h1>
        <p class="lead">Material de estudo da ENGF96 e Toolbox para conversão MATLAB, simulação de controladores e edição de diagramas.</p>
        <div class="acoes"><a class="botao" href="assuntos/">Explorar assuntos</a>
          <a class="botao neutro" href="downloads/Toolbox-Controle-Avancado.zip" download>Baixar Toolbox</a></div>
      </div>
      <figure class="ensaio">
        <div class="ensaio-cabecalho"><h2>MPC no tanque aquecido</h2><span>Temperatura (°C)</span></div>
        <canvas id="resposta" role="img" aria-label="Comparação entre MPC com e sem feedforward no tanque aquecido"></canvas>
        <div class="legenda" aria-hidden="true"><span><i></i> Sem feedforward</span><span><i class="legenda-ff"></i> Com feedforward</span><span><i class="legenda-ref"></i> Referência</span></div>
        <figcaption>Aos 80 min, a alimentação aquece 8 °C. <a href="assuntos/mpc-visao-geral.html">Ler o roteiro de MPC</a>.</figcaption>
      </figure>
    </section>
    <section class="secao"><h2>Módulos da disciplina</h2><ul class="modulos-inicio">{"".join(caminhos)}</ul></section>
    <section class="secao" id="instalacao"><h2>Instalação da Toolbox</h2>
      <ol><li>Com Python 3.11 ou 3.12 instalado, <a href="downloads/Toolbox-Controle-Avancado.zip" download>baixe e extraia o ZIP</a>.</li>
      <li>Abra <code>Abrir-Toolbox.cmd</code> e aguarde a instalação das dependências.</li>
      <li>Use a aba que abrir no navegador. Os cálculos e arquivos ficam neste computador.</li></ol>
    </section>
    <section class="secao" id="materiais"><h2>Materiais</h2><ul class="recursos">
      {links([("Notebook integrado, para Jupyter ou Colab","downloads/Estudos-ENGF96.ipynb"),
        ("Notebooks de controle clássico",TREE+"estrategias"),
        ("Dados e materiais de identificação",TREE+"materiais_comuns"),
        ("Manual da Toolbox",BLOB+"toolbox-controle/LEIA-ME.md"), PROGRAMA])}
    </ul></section>"""
    return pagina("Controle Avançado e Multivariável", "./", conteudo, "inicio",
                  '<script src="resposta.js?v=ufba" defer></script>')


def main():
    with (RAIZ/"estudos/roteiros.txt").open(encoding="utf-8-sig", newline="") as arquivo:
        itens = list(csv.DictReader(arquivo, delimiter="|"))
    if len({item["slug"] for item in itens}) != len(itens):
        raise ValueError("Os roteiros precisam de identificadores únicos.")
    pasta = DOCS/"assuntos"
    pasta.mkdir(exist_ok=True)
    (DOCS/"index.html").write_text(inicio(itens), encoding="utf-8", newline="\n")
    (pasta/"index.html").write_text(indice(itens), encoding="utf-8", newline="\n")
    for item in itens:
        (pasta/f'{item["slug"]}.html').write_text(roteiro(item, itens), encoding="utf-8", newline="\n")
    print(f"{len(itens)} roteiros e dois índices gerados.")


if __name__ == "__main__":
    main()
