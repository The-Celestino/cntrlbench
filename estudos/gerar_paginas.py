"""Gera o índice e os roteiros HTML da ENGF96 para o GitHub Pages."""

from base64 import b64decode
import csv
import json
from html import escape
from io import BytesIO
from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from figuras_assuntos import FIGURAS, figura_assunto

RAIZ = Path(__file__).resolve().parents[1]
DOCS = RAIZ / "docs"
REPO = "https://github.com/The-Celestino/cntrlbench"
TREE = REPO + "/tree/main/"
BLOB = REPO + "/blob/main/"
COLAB = "https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/"
PASTA_NOTEBOOKS = "downloads/notebooks"
ZIP_NOTEBOOKS = "downloads/CntrlBench-Notebooks.zip"
RAZAO = "razao"
FAIXA_DIVIDIDA = "faixa-dividida"
TEMPO_MORTO = "tempo-morto"
SELETIVO = "seletivo"
CASCATA = "cascata"
FEEDFORWARD = "feedforward"
LQR = "lqr"
MPC = "mpc-visao-geral"
LIMITE_CRUZADO = "limite-cruzado"
ESCOLA = "https://eng.ufba.br/"
UFBA = "https://www.ufba.br/"
PROGRAMA = ("Componente ENGF96 no projeto pedagógico da UFBA",
            "https://www.eng.ufba.br/sites/eng.ufba.br/files/p_proj_curso_grad_controle_automacao.pdf#page=66")
CREDITOS = ("O CntrlBench foi desenvolvido no componente <strong>ENGF96 - Controle Avançado e Multivariável</strong> por Breno Conceição, Maurício Vicente e Rafael Araújo, "
            "sob orientação de Márcio Martins e Fernando Calhau.")
LIVRO_MPC = ("Livro de MPC de Rawlings, Mayne e Diehl",
             "https://sites.engineering.ucsb.edu/~jbraw/mpc/")

REGULATORIO = ("Skogestad · Advanced control using decomposition and simple elements",
               "https://skoge.folk.ntnu.no/publications/2023/skogestad-advanced-regulatory-control_arc/README.html")
ESTADOS = ("Åström e Murray · State Feedback",
           "https://www.cds.caltech.edu/~murray/FBS/State_Feedback.html")
OBSERVACAO = ("Åström e Murray · Output Feedback e estimação",
              "https://www.cds.caltech.edu/~murray/FBS/Output_Feedback.html")
LIVRO_PROCESSOS = "https://www.wiley.com/en-us/process-dynamics-and-control-4th-edition-p-9781119285953"
LIVRO_REALIMENTACAO = "https://press.princeton.edu/books/hardcover/9780691193984/feedback-systems"
FONTES_VISUAIS = {
    "feedforward": ("Diagrama do CntrlBench com base nos slides da Parte III", "#slides"),
    "razao": ("Balanço do misturador no estudo de caso", "#caso"),
    "limite-cruzado": ("Esquema do CntrlBench com base no ensaio do forno", "#caso-limite-cruzado"),
    "faixa-dividida": ("Partição do sinal nos slides da Parte III, pp. 35–36", "#slides"),
    "seletivo": ("Valores do exercício do CntrlBench", "#caso"),
    "override": ("Esquema do seletor do estudo de nível", "#caso"),
    "tempo-morto": ("Degrau calculado com o PI-IMC da PD3 e λ = 25 s", "#caso"),
    "inferencial": ("Linha do tempo do ensaio de concentração", "#laboratorio-inferencial"),
    "adaptativo": ("Linearização do tanque cônico no notebook", "#resultado-notebook"),
    "multivariavel": ("Ganhos identificados no notebook de controle multivariável", "#caso"),
    "alocacao-polos": ("Ilustração do CntrlBench no plano complexo", "#fundamento"),
    "servomecanismo": ("Curvas ilustrativas do erro em regime", "#fundamento"),
    "observadores": ("Diagrama do observador de Luenberger", "#fundamento"),
    "otimizacao": ("Ilustração do CntrlBench para um problema linear", "#fundamento"),
    "lqr": ("Ganhos K(τ) calculados no notebook do LQR", "#laboratorio-lqr"),
    "mpc-visao-geral": ("Sequência de horizonte móvel descrita por Rawlings, Mayne e Diehl", LIVRO_MPC[1]),
    "mpc-predicoes": ("Exemplo escalar calculado a partir da recorrência", "#fundamento"),
    "mpc-lei": ("Custo calculado para o exemplo com limite de atuação", "#caso"),
    "mpc-sintonia": ("Resposta ao degrau calculada no estudo de sintonia", "#caso"),
    "mpc-economico": ("Consumo e custo calculados para as duas tarifas", "#caso"),
}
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
    "override": "08_controle_restricoes",
    "inferencial": "09_controle_inferencial",
    "adaptativo": "10_controle_adaptativo",
    "tempo-morto": "06_tempo_morto_smith",
    "multivariavel": "07_controle_multivariavel",
}
NOTEBOOKS_EXISTENTES = ("cascata", "feedforward", "razao", "faixa-dividida", "seletivo", "tempo-morto", "multivariavel", "override", "inferencial", "adaptativo")
NOTEBOOKS_COMPLEMENTARES = {
    "identificacao-sistemas": ("Identificação de sistemas", "Estime um modelo P1 do tanque aquecido e meça o erro em dados reservados."),
    "planta-protec": ("Tanque de carga da planta PROTEC", "Simule como o tanque filtra mudanças de temperatura e composição no reciclo."),
    "protec-reator-trocador": ("Reator e trocador da PROTEC", "Simule a reação e a troca térmica em Python e confira os balanços das duas unidades."),
}
REFERENCIAS_NOTEBOOKS = {
    "alocacao-polos": (ESTADOS, ("Exercícios e scripts de alocação do acervo", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")),
    "identificacao-sistemas": (("Tanque e procedimento de identificação", BLOB+"toolbox-controle/ensaios/identificacao/LEIA-ME.md"),
                             ("MathWorks · Modelos de processo", "https://www.mathworks.com/help/ident/ref/idproc.html")),
    "inferencial": (OBSERVACAO, ("Ensaio de concentração e fonte do circuito RC", "https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html#fontes")),
    "lqr": (REFERENCIAS["lqr"], ("Tanque aquecido e LQR discreto em Python", BLOB+"toolbox-controle/mpc/lqr_disciplina.py")),
    "mpc-economico": (LIVRO_MPC, REFERENCIAS["mpc-economico"]),
    "mpc-lei": (LIVRO_MPC, REFERENCIAS["mpc-lei"]),
    "mpc-predicoes": (LIVRO_MPC, ("Balanços e matrizes do tanque aquecido", BLOB+"toolbox-controle/mpc/tanque_disciplina.py")),
    "mpc-sintonia": (LIVRO_MPC, ("Parâmetros dos ensaios de MPC", BLOB+"toolbox-controle/mpc/interface.py")),
    "mpc-visao-geral": (LIVRO_MPC, ("Código do tanque e do ensaio de MPC", BLOB+"toolbox-controle/mpc/tanque_disciplina.py")),
    "multivariavel": (("Chuong et al. (2019) · Modelo da coluna, artigo aberto, equação 54", "https://www.mdpi.com/2076-3417/9/12/2487"), REFERENCIAS["multivariavel"], ("Balanços do tanque aquecido", BLOB+"toolbox-controle/mpc/tanque_disciplina.py")),
    "observadores": (OBSERVACAO, ("Exercícios de observação do acervo", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")),
    "otimizacao": (("Boyd e Vandenberghe · Convex Optimization", "https://web.stanford.edu/~boyd/cvxbook/"),),
    "override": (("Modelo de partida do misturador", BLOB+"estrategias/05_controle_seletivo/materiais_aula/arquivos_originais/Override/tank_mixer.m"),
                 ("Seborg et al. · Process Dynamics and Control, seção 16.4", LIVRO_PROCESSOS)),
    "planta-protec": (("Mapa dos arquivos e modelos da PROTEC", BLOB+"estudos/origem-notebooks.md"),
                     ("Plantas da PROTEC e verificação em Python", "https://the-celestino.github.io/cntrlbench/plantas.html")),
    "servomecanismo": (ESTADOS, ("Modelo e código do circuito RLC", BLOB+"toolbox-controle/piloto/circuito_rlc_lqi.py")),
}
ENSAIOS = {
    "cascata": "Na Toolbox, abra Controle em cascata. Aplique a mesma carga à malha simples e à cascata e compare o IAE.",
    "feedforward": "Na Toolbox, abra Controle feedforward. Varie a queda, o atraso da medida, o efeito real, o compensador e λ e compare os três arranjos.",
    "faixa-dividida": "Na Toolbox, abra Controle de faixa dividida e observe quando cada válvula é acionada.",
    "seletivo": "Para praticar a seleção antes do controlador, compare as três medições do exercício. Na Toolbox, abra Controle seletivo: o laboratório repete o notebook, com o seletor MAX entre os comandos de vazão e de nível.",
    "override": "Na Toolbox, abra Controle seletivo. Altere o limite de proteção e compare o rastreamento.",
    "tempo-morto": "Na Toolbox, abra Preditor de Smith. Comece pelo Exemplo 1 e varie o tempo morto da planta, o modelo do preditor e a sintonia.",
    "inferencial": "Na Toolbox, abra Controle inferencial. Varie o atraso do laudo e o desvio do termômetro para medir o efeito sobre a estimativa e a malha.",
    "adaptativo": "Na Toolbox local, abra Controle adaptativo para comparar os PIs no modelo de bancada em centímetros. Use Modelar tanque cônico para explorar a linearização em malha aberta no outro modelo didático.",
    "alocacao-polos": "Na Toolbox, abra Alocação de polos e varie a velocidade desejada.",
    "servomecanismo": "Na Toolbox, abra Controle LQI e compare a atuação para diferentes resistências no circuito RLC.",
    "observadores": "Na Toolbox, abra Observador de estados e compare transientes para dois erros iniciais.",
    "lqr": "Na Toolbox, abra Controle LQR. Varie a planta, os pesos Q e R e os ângulos iniciais, compare o ganho da Riccati diferencial com o de control.lqr e a planta não linear com o modelo linear.",
    "mpc-visao-geral": "Na Toolbox, abra Controle preditivo MPC. Varie a planta, os pesos Q e R, os horizontes, o cenário e os limites do QP e compare MPC, IMPC e MPC-FF na planta não linear ou no modelo linearizado.",
    "mpc-predicoes": "O código do tanque aquecido inclui a construção das matrizes de previsão. Compare com a propagação direta.",
    "mpc-lei": "Na Toolbox, abra Controle preditivo MPC. Compare a trajetória com os comandos limitados e observe a resposta à carga.",
    "mpc-sintonia": "Na Toolbox, abra Controle preditivo MPC. Varie o horizonte ou o peso da variação do comando e exporte o CSV.",
    "mpc-economico": "Use o ensaio MPC como referência regulatória. Proponha um custo econômico adicional e justifique suas unidades.",
}
OUTROS_MATERIAIS = {
    "cascata": [("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/cascata.js")],
    "feedforward": [("Compressor e válvula de reciclo, Fig. 2 de Yang et al. (2018)",
                     BLOB+"estrategias/02_antecipacao/assets/processo.png"),
                    ("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/antecipacao.js")],
    "razao": [("Forno de reaquecimento, Fig. 2 de Teixeira, Jota e Teixeira (2007)",
               BLOB+"estrategias/03_razao_limites_cruzados/assets/processo.png")],
    "faixa-dividida": [("Recursos de aquecimento, Fig. 1 de Luna et al. (2024)",
                       BLOB+"estrategias/04_split_range/assets/divisor.png"),
                      ("Reyes-Lúa et al. · Systematic Design of Split Range Controllers",
                       "https://skoge.folk.ntnu.no/publications/2019/reyes-lua_dycops2019_split_range/DYCOPS19_0024_FI.PDF")],
    "seletivo": [("Módulo de vazão e nível, Fig. 2 de Silva e Jesus (2019)",
                  BLOB+"estrategias/05_controle_seletivo/imagens/processo.png"),
                 ("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/seletivo.js")],
    "override": [("Módulo de vazão e nível, Fig. 2 de Silva e Jesus (2019)",
                  BLOB+"estrategias/05_controle_seletivo/imagens/processo.png")],
    "otimizacao": [("Convex Optimization, de Boyd e Vandenberghe", "https://web.stanford.edu/~boyd/cvxbook/")],
    "tempo-morto": [("Santa Clara (2015) · Compensador de tempo morto na malha de temperatura da PD3",
                     BLOB+"estrategias/06_tempo_morto_smith/materiais_aula/Santa_Clara_2015_preditor_Smith_PD3.pdf"),
                    ("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/tempo-morto.js")],
    "inferencial": [("Núcleo do ensaio de concentração em Python", BLOB+"toolbox-controle/controle.py"), ("Welch e Bishop · An Introduction to the Kalman Filter", "https://homepages.inf.ed.ac.uk/rbf/CVonline/LOCAL_COPIES/WELCH/kalman.html")],
    "adaptativo": [("Simulação e linearização do tanque cônico", BLOB+"toolbox-controle/modelagem.py")],
    "multivariavel": [("Chuong et al. (2019). An Analytical Design of Simplified Decoupling Smith Predictors for Multivariable Processes. Acesso aberto, eq. 54.", "https://www.mdpi.com/2076-3417/9/12/2487"), ("Dossiê do estudo", TREE+"estrategias/07_controle_multivariavel"), ("Modelo multivariável do tanque aquecido", BLOB+"toolbox-controle/mpc/tanque_disciplina.py")],
    "alocacao-polos": [("Guia dos exercícios de alocação", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")],
    "servomecanismo": [("Circuito RLC com LQI", BLOB+"toolbox-controle/piloto/circuito_rlc_lqi.py")],
    "observadores": [("Exercícios de regulador, observador e servo", BLOB+"toolbox-controle/piloto/polos/LEIA-ME.md")],
    "lqr": [("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/lqr.js"),
            ("Boyd · EE363, LQR em tempo contínuo e equação diferencial de Riccati",
             "https://web.stanford.edu/class/ee363/lectures/clqr.pdf"),
            ("Python Control Systems Library · control.lqr",
             "https://python-control.readthedocs.io/en/stable/generated/control.lqr.html")],
    "mpc-visao-geral": [("Código do laboratório em JavaScript", BLOB+"toolbox-controle/site/mpc.js")],
}


def pagina(titulo, prefixo, conteudo, atual, scripts="", estilo_extra=""):
    situacao = ' aria-current="page"'
    inicio = atual == "inicio"
    estilo_inicio = ('  <link rel="stylesheet" href="inicio.css?v=planta1">\n'
                     '  <link rel="stylesheet" href="home.css?v=bancada1">\n'
                     '  <link rel="stylesheet" href="ciclo.css?v=maker1">\n') if inicio else (
                         f'  <link rel="stylesheet" href="{prefixo}internas.css?v=nivel1">\n')
    estilo_maker = (f'  <link rel="stylesheet" href="{prefixo}maker.css?v=maker2">\n'
                    if inicio or atual == "maker" else "")
    refinamentos = f'  <link rel="stylesheet" href="{prefixo}revisao.css?v=notebooks1">\n'
    classe_pagina = "pagina-inicio" if inicio else "pagina-interna"
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0b3667">
  <title>{escape(titulo)} · CntrlBench</title>
  <link rel="icon" type="image/png" href="{prefixo}marca/cntrlbench-aba.png">
  <link rel="stylesheet" href="{prefixo}estilo.css?v=maker1">
{estilo_inicio}{estilo_maker}{refinamentos}{estilo_extra}</head>
<body class="{classe_pagina}">
  <a class="pular" href="#conteudo">Ir ao conteúdo</a>
  <header>
    <div class="cabecalho largura">
      <a class="marca-produto" href="{prefixo}index.html"{situacao if inicio else ""}><img class="marca-sinal" src="{prefixo}marca/cntrlbench.png" width="44" height="44" alt=""><span>CntrlBench</span></a>
      <a class="vinculo-poli" href="{ESCOLA}"><img class="poli" src="{prefixo}marca/politecnica.png" alt="Escola Politécnica da UFBA"></a>
    </div>
    <nav class="menu menu-maker" aria-label="Navegação principal"><div class="largura">
      <a href="{prefixo}ferramentas.html"{situacao if atual == "ferramentas" else ""}>Ferramentas</a>
      <a href="{prefixo}maker.html"{situacao if atual == "maker" else ""}>Maker</a>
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
    <a href="{prefixo}guia-zip.html">Guia do ZIP</a>
    <a href="{REPO}">GitHub</a>
    <a href="{ESCOLA}">Site da Escola Politécnica</a>
  </div>
  <div class="largura rodape rodape-creditos"><p>{CREDITOS}</p></div></footer>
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


ARQUIVOS_PARA_BAIXAR = (".ipynb", ".zip", ".csv", ".json", ".m", ".py")


def links(itens):
    def atributos(url):
        # Arquivos do próprio site baixam ao clicar, em vez de abrir em outra aba.
        local = not url.startswith(("http://", "https://", "#"))
        return " download" if local and url.split("#")[0].lower().endswith(ARQUIVOS_PARA_BAIXAR) else ""
    return "".join(f'<li><a href="{escape(url, quote=True)}"{atributos(url)}>{escape(nome)}</a></li>'
                   for nome, url in itens)


NOTEBOOKS_ESTADOS = {"projeto-estados": "11_projeto_espaco_estados", "otimizacao-estacionaria": "12_otimizacao_estacionaria"}
NOTEBOOKS_ALIAS_ESTADOS = {"alocacao-polos": "projeto-estados", "observadores": "projeto-estados", "servomecanismo": "projeto-estados", "otimizacao": "otimizacao-estacionaria"}


def acoes_notebook(slug, prefixo):
    slug = NOTEBOOKS_ALIAS_ESTADOS.get(slug, slug)
    arquivo = f"{PASTA_NOTEBOOKS}/{slug}.ipynb"
    rotulo = "Baixar estudo integrado" if slug == "mpc-integrado" else "Baixar notebook"
    colab = "Estudo integrado no Colab" if slug == "mpc-integrado" else "Abrir no Colab"
    return (f'<div class="notebook-acoes"><a href="{prefixo}{arquivo}" download>{rotulo}</a>'
            f'<a href="{COLAB}docs/{arquivo}">{colab}</a></div>')


def acrescentar_referencias(caderno, fontes):
    """Acrescenta links faltantes sem apagar notas técnicas ou referências revisadas."""
    id_celula = "cntrlbench-referencias"
    def texto(celula):
        fonte = celula.get("source", "")
        return "".join(fonte) if isinstance(fonte, list) else fonte
    conteudo = "\n".join(texto(c) for c in caderno["cells"] if c["cell_type"] == "markdown")
    faltantes = [(nome, url) for nome, url in fontes if url not in conteudo]
    if not faltantes:
        return
    celula = next((c for c in caderno["cells"] if c.get("id") == id_celula), None)
    if celula is None:
        celula = {"cell_type": "markdown", "id": id_celula, "metadata": {},
                  "source": ["## Referências e origem do modelo\n"]}
        caderno["cells"].append(celula)
    fonte = texto(celula).rstrip() + "\n\n" + "\n".join(f"- [{nome}]({url})" for nome, url in faltantes) + "\n"
    celula["source"] = fonte.splitlines(keepends=True)


def publicar_notebooks(slugs):
    pasta = DOCS / PASTA_NOTEBOOKS
    pasta.mkdir(parents=True, exist_ok=True)
    for slug in NOTEBOOKS_EXISTENTES:
        origem = RAIZ / "estrategias" / CLASSICOS[slug] / "toolbox.ipynb"
        (pasta / f"{slug}.ipynb").write_bytes(origem.read_bytes().replace(b"\r\n", b"\n"))
        if slug in {"multivariavel", "override", "inferencial", "adaptativo"}:
            local = RAIZ / "toolbox-controle" / "notebooks" / f"{slug}.ipynb"
            local.parent.mkdir(parents=True, exist_ok=True)
            copyfile(pasta / f"{slug}.ipynb", local)
    for slug, pasta_estudo in NOTEBOOKS_ESTADOS.items():
        origem = RAIZ / "estrategias" / pasta_estudo / "toolbox.ipynb"
        copyfile(origem, pasta / f"{slug}.ipynb")
        local = RAIZ / "toolbox-controle" / "notebooks" / f"{slug}.ipynb"
        local.parent.mkdir(parents=True, exist_ok=True)
        copyfile(origem, local)
    local_mpc = RAIZ / "toolbox-controle" / "notebooks"
    local_mpc.mkdir(parents=True, exist_ok=True)
    for slug in ("mpc-integrado", "mpc-csth"):
        copyfile(pasta / f"{slug}.ipynb", local_mpc / f"{slug}.ipynb")
    # Mantém downloads antigos operacionais. O catálogo e o ZIP usam o caderno canônico.
    copyfile(pasta / f"{RAZAO}.ipynb", pasta / f"{LIMITE_CRUZADO}.ipynb")
    arquivos = [pasta / f"{slug}.ipynb" for slug in sorted(slugs | NOTEBOOKS_COMPLEMENTARES.keys() | NOTEBOOKS_ESTADOS.keys() | {"mpc-integrado", "mpc-csth"})]
    faltam = [arquivo.name for arquivo in arquivos if not arquivo.is_file()]
    if faltam:
        raise ValueError(f"Faltam cadernos para publicar: {', '.join(faltam)}")
    for arquivo in arquivos:
        # O notebook do MPC (mpc-visao-geral) já traz as próprias referências, como o do LQR.
        if arquivo.stem not in {"override", "inferencial", "adaptativo", "lqr", "lqi", MPC} and (fontes := REFERENCIAS_NOTEBOOKS.get(arquivo.stem)):
            caderno = json.loads(arquivo.read_text(encoding="utf-8"))
            acrescentar_referencias(caderno, fontes)
            arquivo.write_text(json.dumps(caderno, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    # A cópia offline deve ser feita após a composição final das referências.
    # LQR/LQI são mantidos sob responsabilidade de seus autores.
    for arquivo in arquivos:
        if arquivo.stem not in {"lqr", "lqi", "alocacao-polos", "observadores", "servomecanismo", "otimizacao", "limite-cruzado"}:
            copyfile(arquivo, local_mpc / arquivo.name)
    dados = BytesIO()
    with ZipFile(dados, "w") as pacote:
        for arquivo in arquivos:
            pacote.writestr(ZipInfo(arquivo.name), arquivo.read_bytes(), compress_type=ZIP_DEFLATED)
        pacote.writestr(ZipInfo("requirements.txt"), (RAIZ / "requirements.txt").read_bytes(),
                         compress_type=ZIP_DEFLATED)
    (DOCS / ZIP_NOTEBOOKS).write_bytes(dados.getvalue())


def materiais(item):
    slug = item["slug"]
    resultado = list(item.get("itens", ()))
    if slug in CLASSICOS:
        pasta = f"estrategias/{CLASSICOS[slug]}"
        resultado.append(("Guia do assunto e ensaios", TREE+pasta))
    if item["grupo"] == "2":
        resultado.append(("Slides da Parte III disponíveis no repositório",
                          BLOB+"estrategias/04_split_range/materiais_aula/ENGF96_parte_III.pdf"))
    resultado.extend(OUTROS_MATERIAIS.get(slug, []))
    if item["grupo"] == "2":
        resultado.append(REGULATORIO)
        if slug != "cascata":
            resultado.append(("Seborg et al. · Process Dynamics and Control, 4ª ed.", LIVRO_PROCESSOS))
    elif item["grupo"] == "3" and slug in {"alocacao-polos", "servomecanismo"}:
        resultado.append(ESTADOS)
    if item["grupo"] == "3" and slug != "otimizacao":
        resultado.append(("Åström e Murray · Feedback Systems, 2ª ed.", LIVRO_REALIMENTACAO))
    if slug in REFERENCIAS:
        resultado.append(REFERENCIAS[slug])
    if item["grupo"] == "4":
        resultado.extend([("Código e instruções do estudo MPC", TREE+"toolbox-controle/mpc"), LIVRO_MPC])
    else:
        resultado.append(PROGRAMA)
    if slug in {"inferencial", "adaptativo", "multivariavel", LIMITE_CRUZADO} or item.get("limite"):
        resultado.append(("Notebooks de identificação e PROTEC", "../notebooks.html#complementos"))
    resultado.append(("Baixar o notebook integrado da ENGF96", "../downloads/Estudos-ENGF96.ipynb"))
    return list({url: (nome, url) for nome, url in resultado}.values())


def base_nos_slides(item):
    partes = []
    for bloco in item.get("blocos", ()):
        equacao = f'<code>{escape(bloco["equacao"])}</code>' if bloco.get("equacao") else ""
        partes.append(f'<div class="bloco-slide"><h3>{escape(bloco["titulo"])}</h3>'
                      f'<p>{escape(bloco["texto"])}</p>{equacao}</div>')
    return (f'<section id="slides" class="base-slides"><h2>Fundamentos complementares</h2>'
            f'<p>Relações matemáticas e condições de aplicação do método.</p><details><summary>Explorar os fundamentos</summary>'
            f'{"".join(partes)}</details></section>')


def aprofundamento(dados, ancora="projeto"):
    secoes = "".join(
        f'<div><h3>{escape(titulo)}</h3><p>{escape(texto)}</p></div>'
        for titulo, texto in dados["secoes"]
    )
    return (f'<section id="{ancora}" class="assunto-projeto"><h2>{escape(dados["titulo"])}</h2>'
            f'<div class="assunto-conceitos">{secoes}</div></section>')


def formula(latex, alternativa=None):
    rotulo = alternativa or latex
    return (f'<div class="formula-assunto" data-tex="{escape(latex, quote=True)}" '
            f'role="math" aria-label="{escape(rotulo, quote=True)}">'
            f'<code aria-hidden="true">{escape(rotulo)}</code></div>')


def tabela_caso(dados, titulo):
    titulo = dados.get("titulo", titulo)
    colunas = "".join(f'<th scope="col">{escape(c)}</th>' for c in dados["colunas"])
    linhas = []
    for nome, *valores in dados["linhas"]:
        celulas = "".join(f'<td>{escape(v)}</td>' for v in valores)
        linhas.append(f'<tr><th scope="row">{escape(nome)}</th>{celulas}</tr>')
    return (f'<div class="tabela-caso" data-regiao-tabela aria-label="{escape(titulo, quote=True)}">'
            f'<table><caption>{escape(titulo)}</caption><thead><tr>{colunas}</tr></thead>'
            f'<tbody>{"".join(linhas)}</tbody></table></div>')


# Representação HTML estática das seis contas do ensaio inferencial.
# A chave é a fonte exata: nenhuma substituição genérica de comandos LaTeX.
CONTAS_INFERENCIAIS = {
    r"\hat y^{-}=20+2(10)=40\,^\circ\mathrm{C}":
        ("Temperatura prevista: 40 graus Celsius", "ŷ<sup>−</sup> = 20 + 2(10) = 40 °C"),
    r"\nu=42-40=2\,^\circ\mathrm{C}":
        ("Inovação: 2 graus Celsius", "ν = 42 − 40 = 2 °C"),
    r"S=2^2(4)+9=25\,^\circ\mathrm{C}^2":
        ("Variância da inovação: 25 graus Celsius ao quadrado", "S = 2<sup>2</sup>(4) + 9 = 25 °C<sup>2</sup>"),
    r"K=\frac{4(2)}{25}=0{,}32\,\mathrm{pp}/^\circ\mathrm{C}":
        ("Ganho: quatro vezes dois dividido por vinte e cinco, igual a 0,32 ponto percentual por grau Celsius",
         'K = <span class="inf-fracao"><span>4(2)</span><span>25</span></span> = 0,32 pp/°C'),
    r"\hat x^+=10+0{,}32(2)=10{,}64\%":
        ("Concentração corrigida: 10,64 por cento", "x̂<sup>+</sup> = 10 + 0,32(2) = 10,64%"),
    r"P^+=(1-0{,}32\cdot2)4=1{,}44\,\mathrm{pp}^2":
        ("Variância corrigida: 1,44 ponto percentual ao quadrado",
         "P<sup>+</sup> = (1 − 0,32 · 2)4 = 1,44 pp<sup>2</sup>"),
}


def formula_inferencial(conta):
    rotulo, corpo = CONTAS_INFERENCIAIS[conta]
    return (f'<div class="formula-assunto inf-equacao" role="math" aria-label="{escape(rotulo)}">'
            f'<span aria-hidden="true">{corpo}</span></div>')


# Fórmulas do caso adaptativo em HTML estático, com as frações já usadas na biblioteca.
# Assim elas também são legíveis sem JavaScript ou se o renderizador LaTeX falhar.
CONTAS_ADAPTATIVAS = {
    'K_k=K(\\rho_k)\\quad\\text{(escalonamento)}':
        'K<sub>k</sub> = K(ρ<sub>k</sub>) &nbsp; (escalonamento)',
    '\\hat\\theta_k\\longmapsto K_k\\quad\\text{(autoajuste)}':
        'θ̂<sub>k</sub> ↦ K<sub>k</sub> &nbsp; (autoajuste)',
    'A(h)=\\pi(Rh/H)^2,\\quad V(h)=\\frac{\\pi R^2h^3}{3H^2}':
        'A(h) = π(Rh/H)<sup>2</sup>, &nbsp; V(h) = <span class="inf-fracao"><span>πR<sup>2</sup>h<sup>3</sup></span><span>3H<sup>2</sup></span></span>',
    '\\frac{dV}{dt}=q_e+d-k\\sqrt h,\\quad \\frac{dh}{dt}=\\frac{q_e+d-k\\sqrt h}{A(h)}':
        '<span class="inf-fracao"><span>dV</span><span>dt</span></span> = q<sub>e</sub> + d − k√h, &nbsp; <span class="inf-fracao"><span>dh</span><span>dt</span></span> = <span class="inf-fracao"><span>q<sub>e</sub> + d − k√h</span><span>A(h)</span></span>',
    'q_{e0}=k\\sqrt{h_0}':
        'q<sub>e0</sub> = k√h<sub>0</sub>',
    'a=-\\frac{k}{2\\sqrt{h_0}A(h_0)},\\quad b=\\frac{1}{A(h_0)}':
        'a = −<span class="inf-fracao"><span>k</span><span>2√h<sub>0</sub> A(h<sub>0</sub>)</span></span>, &nbsp; b = <span class="inf-fracao"><span>1</span><span>A(h<sub>0</sub>)</span></span>',
    '\\Delta\\dot h=a\\Delta h+b\\Delta q_e':
        'Δḣ = aΔh + bΔq<sub>e</sub>',
    'G(s)=\\frac{b}{s-a}=\\frac{K}{\\tau s+1},\\quad K=\\frac{2\\sqrt{h_0}}{k},\\quad \\tau=A(h_0)K':
        'G(s) = <span class="inf-fracao"><span>b</span><span>s − a</span></span> = <span class="inf-fracao"><span>K</span><span>τs + 1</span></span>, &nbsp; K = <span class="inf-fracao"><span>2√h<sub>0</sub></span><span>k</span></span>, &nbsp; τ = A(h<sub>0</sub>)K',
    'C(s)=K_c+\\frac{K_i}{s},\\quad T_i=\\tau':
        'C(s) = K<sub>c</sub> + <span class="inf-fracao"><span>K<sub>i</sub></span><span>s</span></span>, &nbsp; T<sub>i</sub> = τ',
    'K_c=\\frac{\\tau}{K\\lambda}=\\frac{A(h_0)}{\\lambda},\\quad K_i=\\frac{K_c}{\\tau}':
        'K<sub>c</sub> = <span class="inf-fracao"><span>τ</span><span>Kλ</span></span> = <span class="inf-fracao"><span>A(h<sub>0</sub>)</span><span>λ</span></span>, &nbsp; K<sub>i</sub> = <span class="inf-fracao"><span>K<sub>c</sub></span><span>τ</span></span>',
    'C(s)G(s)=\\frac{1}{\\lambda s},\\quad T(s)=\\frac{1}{\\lambda s+1}':
        'C(s)G(s) = <span class="inf-fracao"><span>1</span><span>λs</span></span>, &nbsp; T(s) = <span class="inf-fracao"><span>1</span><span>λs + 1</span></span>',
    'w=\\frac{h_m-h_i}{h_{i+1}-h_i}':
        'w = <span class="inf-fracao"><span>h<sub>m</sub> − h<sub>i</sub></span><span>h<sub>i+1</sub> − h<sub>i</sub></span></span>',
    'K_c(h_m)=(1-w)K_{c,i}+wK_{c,i+1}':
        'K<sub>c</sub>(h<sub>m</sub>) = (1 − w)K<sub>c,i</sub> + wK<sub>c,i+1</sub>',
    'K_i(h_m)=(1-w)K_{i,i}+wK_{i,i+1}':
        'K<sub>i</sub>(h<sub>m</sub>) = (1 − w)K<sub>i,i</sub> + wK<sub>i,i+1</sub>',
    'e=r-h_m,\\quad q^{*}=q_{e0}+K_c(h_m)e+I':
        'e = r − h<sub>m</sub>, &nbsp; q<sup>*</sup> = q<sub>e0</sub> + K<sub>c</sub>(h<sub>m</sub>)e + I',
    'q_e=\\operatorname{sat}(q^{*},0,q_{max})':
        'q<sub>e</sub> = sat(q<sup>*</sup>, 0, q<sub>max</sub>)',
    'I_{j+1}=I_j+\\Delta t K_i(h_m)e_j':
        'I<sub>j+1</sub> = I<sub>j</sub> + Δt K<sub>i</sub>(h<sub>m</sub>)e<sub>j</sub>',
}


def formula_adaptativo(conta, alternativa=None):
    corpo = CONTAS_ADAPTATIVAS[conta]
    return f'<div class="formula-assunto inf-equacao" role="math">{corpo}</div>'


def estudo_de_caso(dados, formatar=formula, ancora="caso", notebook=None):
    caso = dados["caso"]
    passos = []
    for passo in caso["passos"]:
        explicacao = f'<p>{escape(passo["texto"])}</p>' if passo.get("texto") else ""
        contas = "".join(formatar(conta) for conta in passo.get("contas", []))
        passos.append(f'<div><h3>{escape(passo["titulo"])}</h3>{explicacao}{contas}</div>')
    entrada = tabela_caso(caso["parametros"], "Parâmetros do ensaio") if caso.get("parametros") else ""
    saida = tabela_caso(caso["comparacao"], "Resultados") if caso.get("comparacao") else ""
    fontes = []
    if caso.get("fonte") and caso.get("caminho_repo"):
        fontes.append((caso["fonte"], BLOB + caso["caminho_repo"]))
    elif notebook:
        fontes.append(("Base do modelo e experimentos no notebook", f"../notebooks.html#notebook-{notebook}"))
    if dados.get("csv"):
        fontes.append(("Dados do ensaio (CSV)", "../downloads/exemplos/tanque-mpc.csv"))
    nota = f'<ul class="fontes-caso">{links(fontes)}</ul>' if fontes else ""
    return (f'<section id="{ancora}" class="assunto-caso"><h2>{escape(caso["titulo"])}</h2>'
            f'<p>{escape(caso["dados"])}</p>{entrada}'
            f'<div class="assunto-calculos">{"".join(passos)}</div>{saida}'
            f'<p class="assunto-resultado">{escape(caso["resultado"])}</p>{nota}</section>')


def sessoes_limite_cruzado(limite):
    _, figura = figura_assunto(LIMITE_CRUZADO, "figura-limite-cruzado", FONTES_VISUAIS[LIMITE_CRUZADO])
    relacoes = "".join(formula(conta, rotulo) for conta, rotulo in zip(
        limite["latex"], ("Referência de ar: máximo entre R vezes a demanda e R vezes o combustível medido",
                          "Referência de combustível: mínimo entre a demanda e o ar medido dividido por R")
    ))
    passos = "".join(f"<li>{escape(passo)}</li>" for passo in limite["procedimento"].split(" / "))
    dados = limite["conteudo"]
    return [
        (LIMITE_CRUZADO, "Limite cruzado", f"""
        <section id="{LIMITE_CRUZADO}">
          <h2>Limite cruzado de ar e combustível</h2>
          <p>No misturador, a razão traduz a composição desejada em referência de vazão.
            No forno, a mesma ideia de proporção define o ar mínimo necessário para a vazão
            de combustível, e os seletores coordenam a transição entre cargas.</p>
          <p>{escape(limite["fundamento"])}</p>
          {figura}
          <div class="assunto-modelo">{relacoes}</div>
        </section>"""),
        ("projeto-limite-cruzado", "Seleção das referências", aprofundamento(dados, "projeto-limite-cruzado")),
        ("caso-limite-cruzado", "Dois degraus de demanda", estudo_de_caso(dados, ancora="caso-limite-cruzado")),
        ("verificacao-limite-cruzado", "Verificação no forno", f"""
        <section id="verificacao-limite-cruzado">
          <h2>Verificação no forno</h2><p>{escape(dados["checagem"])}</p>
          <details id="procedimento-limite-cruzado"><summary>Ver ensaio complementar</summary>
            <p>{escape(limite["aplicacao"])}</p><ol>{passos}</ol><p>{escape(limite["criterio"])}</p>
          </details>
          <details id="exercicio-limite-cruzado"><summary>Ver exercício resolvido</summary>
            <p>{escape(limite["exercicio"])}</p><p>{escape(limite["resolucao"])}</p>
          </details>
        </section>"""),
    ]


REDIRECIONAMENTO_LIMITE = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Controle de razão e limite cruzado · CntrlBench</title>
  <link rel="canonical" href="https://the-celestino.github.io/cntrlbench/assuntos/razao.html">
  <script>
    const secoes = new Map([
      ["#fundamento", "#limite-cruzado"], ["#projeto", "#projeto-limite-cruzado"],
      ["#caso", "#caso-limite-cruzado"], ["#aplicacao", "#verificacao-limite-cruzado"],
      ["#exercicio", "#exercicio-limite-cruzado"], ["#procedimento", "#procedimento-limite-cruzado"],
      ["#slides", "#slides"], ["#fontes", "#fontes"]
    ]);
    location.replace("razao.html" + (secoes.get(location.hash) || "#limite-cruzado"));
  </script>
  <noscript><meta http-equiv="refresh" content="0; url=razao.html#limite-cruzado"></noscript>
</head>
<body>
  <p><a href="razao.html#limite-cruzado">Abrir Controle de razão e limite cruzado</a></p>
</body>
</html>
"""


def combinar_razao_e_limite(itens):
    limite = next(item for item in itens if item["slug"] == LIMITE_CRUZADO)
    return [
        {**item,
         "titulo": "Controle de razão e limite cruzado",
         "resumo": "Use a vazão líder para determinar a referência da seguidora e veja como o limite cruzado coordena ar e combustível quando a carga do forno muda.",
         "slide": "Márcio André Fernandes Martins, Controle Avançado e Multivariável (ENGF96), UFBA, 2026. Parte III, páginas 18–29 do PDF. Razão nas páginas 18–27 e limite cruzado nas páginas 28–29.",
         "blocos": [*item["blocos"], *limite["blocos"]],
         "itens": [*item.get("itens", ()),
                   ("Universidade de Brasília · Controle de razão em mistura e combustão",
                    "https://www.ene.unb.br/estognetti/files/controle_razao_tca_2012_2.pdf"),
                   *limite.get("itens", ())],
         "limite": limite}
        if item["slug"] == RAZAO else item
        for item in itens if item["slug"] != LIMITE_CRUZADO
    ]


RESULTADOS_INFERENCIAIS = """<section id="laboratorio-inferencial">
  <h2>Efeito do atraso e do desvio do termômetro</h2>
  <p>O IAE mede o desvio absoluto acumulado ao longo de 120 min. As três estratégias usam a mesma carga, ganho e limites. Resultados calculados no notebook, sem dados industriais.</p>
  <div class="tabela-caso" data-regiao-tabela><table><caption>Tabela 1. IAE da concentração (pp·min)</caption>
  <thead><tr><th>Condição</th><th>Laudo</th><th>Temperatura direta</th><th>Inferencial</th></tr></thead>
  <tbody><tr><th>Atraso de 8 min e viés de +2 °C</th><td>72,19</td><td>70,66</td><td>50,72</td></tr>
  <tr><th>Laudo imediato e viés de +6 °C</th><td>39,03</td><td>129,17</td><td>79,66</td></tr></tbody></table></div>
  <p>Com atraso de 8 min e desvio de 2 °C, o IAE do controle inferencial é 29,74% menor que o do controle por laudo. Quando o laudo chega sem atraso e o desvio aumenta para 6 °C, o controle por laudo apresenta menor erro acumulado.</p>
  <div class="tabela-caso" data-regiao-tabela><table><caption>Tabela 2. Outros indicadores nominais</caption><thead><tr><th>Indicador</th><th>Laudo</th><th>Temperatura direta</th><th>Inferencial</th></tr></thead><tbody>
  <tr><th>ISE (pp²·min)</th><td>81,17</td><td>64,86</td><td>37,77</td></tr>
  <tr><th>ITAE (pp·min²)</th><td>4.662,90</td><td>5.465,95</td><td>3.346,07</td></tr>
  <tr><th>RMSE (pp)</th><td>0,822</td><td>0,735</td><td>0,561</td></tr>
  <tr><th>Pico de desvio (pp)</th><td>1,704</td><td>1,217</td><td>1,266</td></tr>
  <tr><th>Variação total do comando (pp)</th><td>4,393</td><td>3,329</td><td>3,026</td></tr>
  <tr><th>Saturação (min)</th><td>0</td><td>0</td><td>0</td></tr></tbody></table></div>
  <p>Em 18 das 30 combinações de atraso e desvio testadas, o controle inferencial apresenta menor IAE que o controle por laudo. Com o comando limitado a ±1 pp, o controlador inferencial permanece saturado por 72 min. O notebook também permite testar ruído, erro do laboratório, mudanças na dinâmica e na sensibilidade do sensor, sintonia do filtro e correção de viés.</p>
  <p>O notebook mostra os gráficos de inovação e covariância do filtro, além da comparação das estimativas com os laudos reservados para validação.</p>
  <p>Abra Controle inferencial na <a href="../guia-zip.html">toolbox local</a> para variar parâmetros, comparar as estratégias e exportar séries e laudos em CSV. <a href="../downloads/notebooks/inferencial.ipynb" download>Baixar notebook completo</a>.</p>
</section>"""

LABORATORIO_ANTECIPACAO = """<section id="laboratorio-antecipacao" class="laboratorio-antecipacao">
  <h2>Laboratório: antecipação contra PI no compressor</h2>
  <p>O laboratório repete o painel “Comparar as ações” do <a href="../notebooks.html#notebook-feedforward">notebook de controle por antecipação</a>. A planta é o modelo linear do compressor com reciclo de Yang et al. (2018): G<sub>u</sub> leva a válvula à vazão e G<sub>d</sub> leva a alimentação à vazão. O projeto não enxerga a planta: usa os modelos identificados nos ensaios dos dois canais (P2D na válvula, FIT de validação de 92,8%; P1D na alimentação, FIT de 84,7%), sintoniza o PI por IMC e calcula F = −G<sub>d</sub>/G<sub>u</sub> na versão estática, de avanço-atraso ou dinâmica. O compensador ideal, com o modelo publicado, serve de referência.</p>
  <p>Cada campo corresponde a uma entrada do painel do notebook: queda da alimentação, atraso da medida, efeito real da alimentação, compensador e λ do IMC. O ruído branco da medição da carga escala a mesma sequência do notebook. O ponto de partida é o do notebook: a alimentação cai 0,2 em 10 u.t. e volta em 35 u.t., sem atraso, com efeito real igual ao modelo, compensador dinâmico identificado e λ = 4 u.t. (K<sub>c</sub> = 0,503 e T<sub>i</sub> = 2,443 u.t.). Nesse ensaio, o IAE cai de 0,800 só com o PI para 0,147 com PI + antecipação.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Preto</strong>: só PI. <strong>Verde tracejado</strong>: só antecipação. <strong>Azul</strong>: PI + antecipação.</li>
    <li><strong>Vermelho tracejado</strong>: setpoint da vazão (r = 0, em desvio).</li>
    <li>No painel da alimentação, <strong>preto</strong>: d real; <strong>cinza</strong>: d medida. Os pontilhados verticais marcam a queda e a chegada da medida ao compensador.</li>
  </ul>
  <div data-laboratorio-antecipacao></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
SCRIPT_ANTECIPACAO = """<script type="module">
  import {montarAntecipacao} from "../antecipacao.js?v=laboratorio1";
  montarAntecipacao(document.querySelector("[data-laboratorio-antecipacao]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-feedforward"});
</script>"""

LABORATORIO_LQR = """<section id="laboratorio-lqr" class="laboratorio-lqr">
  <h2>Laboratório: LQR no pêndulo invertido</h2>
  <p>O laboratório repete o <a href="../notebooks.html#notebook-lqr">notebook do LQR</a>. A planta é o pêndulo invertido de Abati (2020): um carro sobre uma guia linear, empurrado por uma força f, com uma haste livre no pivô. O modelo não linear vem de Lagrange, e o LQR é projetado no modelo linearizado em torno da haste em pé. O ganho é calculado de duas formas: integrando a equação diferencial de Riccati no tempo reverso até P parar de mudar (K LQR Calculado) e resolvendo a equação algébrica de Riccati, a mesma de <code>control.lqr</code> (K LQR Control). Os dois ganhos são aplicados à planta não linear, e o modelo linear é comparado a ela para ângulos iniciais crescentes, até a haste cair.</p>
  <p>Cada campo corresponde a uma entrada das células de parâmetros do notebook: massas, comprimento, inércia, atrito e gravidade da Tabela 1 do estudo; os quatro pesos de Q e o peso R; o ângulo inicial, a duração e o passo de integração; os quatro ângulos da comparação com o modelo linear; e o intervalo da varredura. O ponto de partida é o do notebook: Q = diag(20, 0, 9, 0) e R = 1 dão K = [−4,472, −3,886, −23,312, −2,882] e polos −8,473 ± 1,615j e −1,664 ± 1,615j. Com a haste a 10°, o carro se acomoda em 3,1 s, e a planta não linear recupera a haste até 62°.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Azul</strong>: K LQR Calculado (Riccati diferencial). <strong>Vermelho tracejado</strong>: K LQR Control.</li>
    <li>Ângulos crescentes: <strong>vermelho tracejado</strong>, modelo linear; <strong>azul</strong>, <strong>preto</strong>, <strong>verde-limão</strong> e <strong>ciano</strong>, planta não linear do primeiro ao quarto ângulo.</li>
    <li>Riccati: <strong>azul</strong>, <strong>vermelho</strong>, <strong>preto</strong> e <strong>verde-limão</strong> para K<sub>1</sub> a K<sub>4</sub>, com o valor final em cinza pontilhado. Varredura: <strong>azul</strong>, planta não linear; <strong>preto</strong>, modelo linear; <strong>vermelho tracejado</strong>, limite da região de atração.</li>
  </ul>
  <div data-laboratorio-lqr></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
SCRIPT_LQR = """<script type="module">
  import {montarLqr} from "../lqr.js?v=laboratorio1";
  montarLqr(document.querySelector("[data-laboratorio-lqr]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-lqr"});
</script>"""

LABORATORIO_MPC = """<section id="laboratorio-mpc" class="laboratorio-mpc">
  <h2>Laboratório: MPC, IMPC e MPC-FF no tanque aquecido</h2>
  <p>O laboratório repete o <a href="../notebooks.html#notebook-mpc-visao-geral">notebook do MPC</a>. A planta é o tanque aquecido de <code>tanque.m</code>: a vazão de alimentação F<sub>i</sub> e a de vapor F<sub>v</sub> controlam o nível L e a temperatura T, e a temperatura de alimentação T<sub>i</sub> é a perturbação. O modelo é linearizado no ponto de operação e discretizado com segurador de ordem zero. Cada versão monta as matrizes de predição e calcula a sequência ótima: sem restrições, U* = H⁻¹g; com restrições, o QP da seção 2.4. O MPC posicional decide u, o IMPC decide Δu e tem ação integral, e o MPC-FF também recebe T<sub>i</sub> medida no modelo de predição. Só o primeiro movimento é aplicado, e a planta não linear é integrada por RK4.</p>
  <p>Cada campo corresponde a uma entrada das células de parâmetros do notebook: planta e ponto de operação, período de amostragem, pesos de Q e R, horizontes N<sub>p</sub> e N<sub>c</sub>, cenário do estudo, planta simulada e os limites de u, Δu e y do QP. O ponto de partida é o do notebook: Q = diag(100², 100²), R = diag(1, 1), N<sub>p</sub> = 15 e N<sub>c</sub> = 2, sem restrições, com degraus nas referências de L aos 10 min e de T aos 50 min e T<sub>i</sub> de 40 para 48 °C aos 80 min. Nesse ensaio, o IAE de T entre 80 e 100 min é de 66,24 °C·min no MPC posicional, 0,462 no IMPC e 0,042 °C·min no MPC-FF. Com os limites da seção 7.1, o IMPC e o MPC-FF ficam em 0,734 e 0,172 °C·min.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Azul</strong>: MPC posicional. <strong>Verde-limão</strong>: IMPC. <strong>Preto</strong>: MPC-FF.</li>
    <li><strong>Vermelho tracejado</strong>: referências de L e de T. <strong>Preto tracejado</strong>: limites do QP próximos das curvas, com as restrições ligadas.</li>
    <li>No painel de T<sub>i</sub>, <strong>preto</strong>: temperatura de alimentação. Os pontilhados verticais marcam os três degraus.</li>
  </ul>
  <div data-laboratorio-mpc></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
SCRIPT_MPC = """<script type="module">
  import {montarMpc} from "../mpc.js?v=laboratorio1";
  montarMpc(document.querySelector("[data-laboratorio-mpc]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-mpc-visao-geral"});
</script>"""

LABORATORIO_RAZAO = """<section id="laboratorio-razao" class="laboratorio-razao">
  <h2>Exemplo 1: forno de reaquecimento</h2>
  <p>Os ensaios de identificação fornecem os modelos das malhas de ar e gás. Cada PI é sintonizado pelo método IMC. As quatro estratégias recebem a mesma demanda de gás: 10 mil Nm³/h no início, 15 mil Nm³/h aos 20 s e 10 mil Nm³/h novamente aos 110 s. A razão-alvo é 2,2. No cenário inicial, o atuador do ar tem uma constante de tempo adicional de 1,5 s e ambas as medições têm ruído.</p>
  <p>Ajuste a demanda, a razão-alvo, a sintonia e os parâmetros do atuador para comparar as estratégias. Os valores iniciais reproduzem a célula “Exemplo 1 interativo” do <a href="../notebooks.html#notebook-razao">notebook de razão e limite cruzado</a>.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Vermelho tracejado</strong>: a referência do painel, R, D ou R·D.</li>
    <li><strong>Azul</strong>: a resposta da estratégia. No painel das válvulas, vermelho é o gás e azul é o ar.</li>
    <li><strong>Faixa cinza</strong>: falta de ar, quando F<sub>a</sub> &lt; R·F<sub>c</sub>.</li>
  </ul>
  <div data-laboratorio-razao></div>
  <noscript><p>Ative JavaScript para ver os painéis do Exemplo 1.</p></noscript>
</section>"""
SCRIPT_RAZAO = """<script type="module">
  import {montarRazao} from "../razao.js?v=resultados2";
  montarRazao(document.querySelector("[data-laboratorio-razao]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-razao"});
</script>"""
LABORATORIO_FAIXA_DIVIDIDA = """<section id="laboratorio-faixa-dividida" class="laboratorio-faixa-dividida">
  <h2>Exemplo 1 de faixa dividida com dois aquecedores</h2>
  <p>A água quente é o recurso prioritário. O aquecedor elétrico complementa o aquecimento quando a água atinge o limite. O ensaio compara o uso exclusivo de água quente com dois critérios de divisão: pelos ganhos dos modelos e pelos ganhos dos controladores.</p>
  <p>No cenário inicial, a referência passa de 17 para 33 °C aos 10 min e cai para 25 °C aos 200 min. A temperatura externa cai 3 °C aos 120 min. Os modelos identificados são os do <a href="../notebooks.html#notebook-faixa-dividida">notebook de faixa dividida</a> e a sintonia IMC inicial usa λ = 12 min para os dois recursos.</p>
  <p>Ajuste as referências, a sintonia ou o limite do aquecedor e compare as curvas. Use <strong>Restaurar Exemplo 1</strong> para voltar ao caso nominal.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Vermelho tracejado</strong>: a referência de temperatura.</li>
    <li><strong>Verde-claro</strong>: só água quente. <strong>Azul</strong>: divisão pelos ganhos. <strong>Preto</strong>: divisão pelos controladores.</li>
    <li><strong>Linhas pontilhadas no comando</strong>: a divisão entre água e aquecedor de cada arranjo.</li>
  </ul>
  <div data-laboratorio-faixa-dividida></div>
  <noscript><p>Ative JavaScript para ver os painéis do Exemplo 1.</p></noscript>
</section>"""
SCRIPT_FAIXA_DIVIDIDA = """<script type="module">
  import {montarFaixaDividida} from "../faixa-dividida.js?v=resultados2";
  montarFaixaDividida(document.querySelector("[data-laboratorio-faixa-dividida]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-faixa-dividida"});
</script>"""
LABORATORIO_TEMPO_MORTO = """<section id="laboratorio-tempo-morto" class="laboratorio-tempo-morto">
  <h2>Laboratório: preditor de Smith na PD3</h2>
  <p>O laboratório repete a função <code>estudo_preditor_smith</code> do notebook. Cada campo corresponde a um argumento: planta simulada, modelo do preditor, sintonia do PI, filtro F(s), referência, cargas, ruído, limites do comando, duração e passo.</p>
  <p>O ponto de partida é o Exemplo 1 do <a href="../notebooks.html#notebook-tempo-morto">notebook de tempo morto</a>. A planta a 400 l/h tem atraso real de 29 s e o modelo identificado, de 25 s. O PI segue a regra SIMC com λ = 25 s. A referência sobe 5 °C aos 20 s, a potência útil cai 1 kW aos 700 s e o aquecedor fica entre 0 e 6 kW. Os outros pontos de partida reproduzem os PIDs da monografia e o exemplo da MathWorks.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Vermelho tracejado</strong>: a referência.</li>
    <li><strong>Preto</strong>: PI sem preditor. <strong>Azul</strong>: PI com preditor. <strong>Cinza tracejado</strong>: caso ideal, sem atraso.</li>
    <li><strong>Cinza tracejado no comando</strong>: limites do atuador. <strong>Preto tracejado vertical</strong>: instante da carga.</li>
  </ul>
  <div data-laboratorio-tempo-morto></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
SCRIPT_TEMPO_MORTO = """<script type="module">
  import {montarTempoMorto} from "../tempo-morto.js?v=laboratorio1";
  montarTempoMorto(document.querySelector("[data-laboratorio-tempo-morto]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-tempo-morto"});
</script>"""
LABORATORIO_SELETIVO = """<section id="laboratorio-seletivo" class="laboratorio-seletivo">
  <h2>Laboratório: seletor MAX no módulo de vazão e nível</h2>
  <p>O estudo de caso acima seleciona medições. O laboratório aplica o seletor a comandos, como no <a href="../notebooks.html#notebook-seletivo">notebook de controle seletivo</a>: no módulo didático de Silva e Jesus (2019), o PI de vazão e o PI de nível disputam a mesma bomba, e o seletor MAX aplica o maior comando. Aumentar o comando eleva a vazão e o nível; por isso, o PI de nível vence quando o nível se aproxima do mínimo.</p>
  <p>O laboratório repete a função <code>simular</code> do notebook. Cada campo corresponde a uma entrada da simulação: planta, ponto de operação, limite do comando, sintonia e rastreamento de cada PI, referências, nível mínimo, ruído, duração e passo. O ponto de partida é o painel do notebook: a referência de vazão cai de 2,6 para 1,8 L/min aos 400 s, o nível mínimo é 5 cm, o ruído dos instrumentos tem σ de 0,04 cm e 0,01 L/min, e os PI seguem o IMC com os modelos P1D identificados e λ = τeq.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Azul</strong>: só o PI de vazão. <strong>Verde-limão tracejado</strong>: seletor MAX.</li>
    <li><strong>Vermelho</strong>: trechos em que o PI de nível assumiu a bomba. <strong>Pontilhados no comando</strong>: propostas dos PI de vazão (cinza) e de nível (vermelho).</li>
    <li><strong>Preto pontilhado</strong>: nível mínimo. <strong>Preto tracejado</strong>: referência de vazão. <strong>Cinza tracejado</strong>: limites do comando.</li>
  </ul>
  <div data-laboratorio-seletivo></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
LABORATORIO_CASCATA = """<section id="laboratorio-cascata" class="laboratorio-cascata">
  <h2>Laboratório: cascata contra malha simples</h2>
  <p>O laboratório repete o painel do <a href="../notebooks.html#notebook-cascata">notebook de controle em cascata</a>. A planta é o caso numérico de Franklin, Santos e Araújo (2020): a etapa rápida G<sub>p2</sub> leva o comando P à variável secundária x, e a etapa lenta G<sub>p1</sub>, com resposta inversa, leva x à primária y. O projeto não enxerga a planta: usa os modelos identificados nos ensaios dos dois canais, sintoniza G<sub>c2</sub> e depois G<sub>c1</sub> com a malha secundária fechada e confere se a secundária é mais rápida.</p>
  <p>Cada campo corresponde a uma entrada do notebook: blocos do diagrama (G<sub>p2</sub>, G<sub>p1</sub>, G<sub>v</sub>, G<sub>m2</sub>, G<sub>m1</sub>, K<sub>m1</sub>, G<sub>d2</sub> e G<sub>d1</sub>), modelo de projeto de cada canal, tipo e λ de cada controlador, filtro da derivada, ordem de Padé, forma e tempo da referência e dos distúrbios, duração, passo e critérios do teste de velocidade. O ponto de partida é o painel do notebook: degrau de 0,1 em Y<sub>sp1</sub> aos 100 s, PI nas duas malhas, λ secundário de 10 s e λ primário de 120 s.</p>
  <ul class="laboratorio-legenda">
    <li><strong>Preto</strong>: malha simples. <strong>Azul</strong>: cascata.</li>
    <li><strong>Vermelho tracejado</strong>: Y<sub>sp1</sub>. <strong>Vermelho pontilhado</strong>: Y<sub>sp2</sub>, a referência que G<sub>c1</sub> calcula para a malha secundária.</li>
    <li><strong>Vermelho</strong> e <strong>roxo</strong> no painel de distúrbios: D2 e D1.</li>
  </ul>
  <div data-laboratorio-cascata></div>
  <noscript><p>Ative JavaScript para usar o laboratório.</p></noscript>
</section>"""
SCRIPT_CASCATA = """<script type="module">
  import {montarCascata} from "../cascata.js?v=laboratorio1";
  montarCascata(document.querySelector("[data-laboratorio-cascata]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-cascata"});
</script>"""
SCRIPT_SELETIVO = """<script type="module">
  import {montarSeletivo} from "../seletivo.js?v=laboratorio1";
  montarSeletivo(document.querySelector("[data-laboratorio-seletivo]"),
    {endereco_toolbox: "../guia-zip.html", endereco_notebook: "../notebooks.html#notebook-seletivo"});
</script>"""


CELULAS_DAS_FIGURAS = {
    "override": "restricoes-retomada-ensaio",
    "tempo-morto": "smith-monografia-ensaio",
    "adaptativo": "adaptativo-medicao-ensaio",
    "multivariavel": "d63dc564",
    "inferencial": "concentracao-ensaio",
}


def fonte_figura_de_ensaio(slug):
    complementares = {
        "inferencial": "09_controle_inferencial",
        "adaptativo": "10_controle_adaptativo",
    }
    pasta_estrategia = complementares.get(slug)
    return (RAIZ / "estrategias" / pasta_estrategia / "estudo_complementar.ipynb"
            if pasta_estrategia else DOCS / PASTA_NOTEBOOKS / f"{slug}.ipynb")


def publicar_figura_de_ensaio(slug, imagem, celula_id):
    caderno = json.loads(fonte_figura_de_ensaio(slug).read_text(encoding="utf-8"))
    celula = next(c for c in caderno["cells"] if c.get("id") == celula_id)
    png = next(o["data"]["image/png"] for o in celula.get("outputs", []) if "image/png" in o.get("data", {}))
    pasta = DOCS / "assuntos/figuras"
    pasta.mkdir(exist_ok=True)
    (pasta / imagem).write_bytes(b64decode("".join(png)))


def mostrar_ensaio(slug, ensaio):
    imagem, alt, legenda = (escape(ensaio[chave]) for chave in ("imagem", "alt", "legenda"))
    fonte_href = escape(ensaio.get("fonte_href", f"../notebooks.html#notebook-{slug}"), quote=True)
    fonte_rotulo = escape(ensaio.get("fonte_rotulo", "Notebook de origem"))
    return f"""<section id="resultado-notebook" class="estudo-ampliado" data-formato="{escape(ensaio['formato'])}">
        <div><h2>{escape(ensaio['titulo'])}</h2><p>{escape(ensaio['descricao'])}</p></div>
        <figure><img src="figuras/{imagem}" alt="{alt}" loading="lazy">
          <figcaption>{legenda} <a href="{fonte_href}">{fonte_rotulo}</a> ·
            <a href="figuras/{imagem}">Ampliar gráfico</a></figcaption>
        </figure>
    </section>"""


def roteiro(item, itens):
    slug, nome, grupo = item["slug"], escape(item["titulo"]), item["grupo"]
    modulo = MODULOS[grupo][0]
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
    dados = item["conteudo"]
    perfil, figura = figura_assunto(slug, fonte=FONTES_VISUAIS.get(slug))
    formatar = formula_adaptativo if slug == "adaptativo" else formula
    equacoes = "".join(
        formatar(eq, item["relacao"] if len(item["latex"]) == 1 else None)
        for eq in item["latex"]
    )
    tex_copia = escape("\n".join(item["latex"]))
    secoes = [
        ("fundamento", "Modelo", f"""
        <section id="fundamento"><h2>{escape(item["modelo"])}</h2><p>{escape(item["fundamento"])}</p>
          <div class="assunto-modelo">
            {equacoes}
            <div class="acoes-equacao"><code data-fonte-equacao hidden>{tex_copia}</code><button type="button" data-copiar hidden>Copiar LaTeX</button><span class="visualmente-oculto" role="status"></span></div>
          </div>
        </section>"""),
        ("projeto", "Projeto", aprofundamento(dados)),
        ("caso", "Estudo de caso", estudo_de_caso(dados, formula_inferencial if slug == "inferencial" else formatar,
                                               notebook=None if slug == "cascata" else slug)),
        ("aplicacao", "Verificação", f"""
        <section id="aplicacao"><h2>Verificação em ensaio</h2>
          <p>{escape(dados["checagem"])}</p>
          <details id="procedimento"><summary>Ver ensaio complementar</summary>
            <p>{escape(item["aplicacao"])}</p><ol>{passos}</ol><p>{escape(item["criterio"])}</p>{pratica}
          </details>
          <details id="exercicio"><summary>Ver exercício resolvido</summary>
            <p>{escape(item["exercicio"])}</p><p>{escape(item["resolucao"])}</p>
          </details>
        </section>"""),
        ("slides", "Slides", base_nos_slides(item)),
        ("fontes", "Referências",
         f'<section id="fontes"><h2>Referências e arquivos</h2><ul class="recursos">{links(materiais(item))}</ul></section>'),
    ]
    if slug == "mpc-visao-geral":
        secoes.insert(2, ("mpc-integrado", "MPC incremental", (RAIZ / "estudos/mpc-integrado.html").read_text(encoding="utf-8")))
    chamada = '<a class="assunto-caso-link" href="#caso">Estudo de caso</a>'
    leitor = '<script type="module" src="../leitura.js?v=referencia1"></script>'
    versao_css = "figuras1"
    if limite := item.get("limite"):
        secoes[4:4] = sessoes_limite_cruzado(limite)
    if ensaio_notebook := dados.get("ensaio_publico"):
        secoes.insert(3, ("resultado-notebook", "Resultados do notebook", mostrar_ensaio(slug, ensaio_notebook)))
        versao_css = "ensaios2"
    if slug in NOTEBOOKS_ALIAS_ESTADOS:
        secao = (RAIZ / "estudos" / f"{slug}-integrado.html").read_text(encoding="utf-8")
        ancora = "laboratorio-otimizacao-estacionaria" if slug == "otimizacao" else "laboratorio-estados"
        if slug in {"alocacao-polos", "observadores"}:
            indice_slides = next(i for i, (a, _, _) in enumerate(secoes) if a == "slides")
            secoes.insert(indice_slides, (ancora, "Laboratório integrado", secao))
            chamada += '<a class="assunto-caso-link" href="#laboratorio-estados">Ver laboratório</a>'
        else:
            secoes.insert(0, (ancora, "Laboratório integrado", secao))
        if slug == "otimizacao":
            leitor += '\n<script type="module">import {montarOtimizacaoEstacionaria} from "../projeto-estados.js"; montarOtimizacaoEstacionaria(document.querySelector("[data-otimizacao-estacionaria]"));</script>'
        else:
            leitor += '\n<script type="module">import {montarProjetoEstados} from "../projeto-estados.js"; const el=document.querySelector("[data-projeto-estados]"); montarProjetoEstados(el,el.dataset.projetoEstados);</script>'
    if slug == "adaptativo":
        secao = (RAIZ/"estudos"/"adaptativo-piloto-secao.html").read_text(encoding="utf-8")
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-adaptativo-piloto", "Laboratório do tanque cônico", secao))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle adaptativo">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-adaptativo-piloto">Ver laboratório</a></nav>')
        leitor += '\n<script type="module">import {montarAdaptativoPiloto} from "../adaptativo-piloto.js"; montarAdaptativoPiloto(document.querySelector("[data-laboratorio-adaptativo-piloto]"));</script>'
    if slug == "override":
        secao = (RAIZ/"estudos"/"restricoes-secao.html").read_text(encoding="utf-8")
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-restricoes", "Laboratório", secao))
        chamada += '<a class="assunto-caso-link" href="#laboratorio-restricoes">Ver laboratório</a>'
        leitor += '\n<script type="module">import {montarRestricoes} from "../restricoes.js"; montarRestricoes(document.querySelector("[data-laboratorio-restricoes]"));</script>'
    if slug == "multivariavel":
        secoes.insert(-1, ("leitura-aberta", "Leitura gratuita", "<section id=\"leitura-aberta\" class=\"estudo-ampliado\"><h2>Leitura científica gratuita</h2><p><a href=\"https://www.mdpi.com/2076-3417/9/12/2487\">Chuong et al. (2019), equação 54</a>; <a href=\"https://www.mdpi.com/2227-9717/11/12/3320\">artigo aberto de 2023, matriz e RGA</a>; <a href=\"https://lqta.iqm.unicamp.br/portugues/downloads/SPC_2.pdf#page=6\">PDF Unicamp, canal de perturbação</a>. Wood e Berry (1973), DOI 10.1016/0009-2509(73)80025-9, é referência histórica opcional; acesso gratuito integral não confirmado.</p></section>"))
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-multivariavel", "Ensaios", "<section id=\"laboratorio-multivariavel\" class=\"estudo-ampliado\"><h2>Ensaios da coluna piloto de destilação binária</h2><p>Compare os dois projetos do notebook para referências individuais e carga, com ou sem mismatch, saturação e ruído. Altere os parâmetros no laboratório ou execute o notebook para repetir os ensaios e a identificação.</p><figure><img src=\"figuras/multivariavel-fig-a1-original.webp\" alt=\"Figura A.1 do artigo: coluna piloto de destilação, instrumentação, condensador, refluxo, refervedor, alimentação, produtos e computador IBM 1800\" loading=\"lazy\"><figcaption>Figura A.1 — Diagrama original da coluna piloto de destilação binária e sua instrumentação (Wood e Berry, 1973, p. 1715). <a href=\"https://www.mdpi.com/2076-3417/9/12/2487\">Consultar o modelo em artigo aberto (Chuong et al., 2019)</a>. O diagrama inclui as malhas auxiliares e o computador IBM 1800. Figura fornecida pelo usuário, convertida para WebP monocromático sem redesenho.</figcaption></figure><div data-laboratorio-multivariavel></div><figure><img src=\"figuras/multivariavel-validacao.png\" alt=\"Validação independente dos quatro canais identificados\" loading=\"lazy\"><figcaption>Identificação P1D/P2D: dados sintéticos de validação.</figcaption></figure><figure><img src=\"figuras/multivariavel-resposta-fundo.png\" alt=\"Resposta ao degrau da referência do fundo\" loading=\"lazy\"><figcaption>Degrau de fundo.</figcaption></figure><figure><img src=\"figuras/multivariavel-resposta-carga.png\" alt=\"Resposta a uma perturbação na alimentação\" loading=\"lazy\"><figcaption>Degrau de carga.</figcaption></figure><figure><img src=\"figuras/multivariavel-robustez.png\" alt=\"Comparação com saturação dos atuadores\" loading=\"lazy\"><figcaption>Limite de ±0,12 lb/min: o desacoplamento pode piorar o IAE.</figcaption></figure></section><section id=\"tanque-aquecido\" class=\"estudo-ampliado\"><h2>Exemplo complementar — tanque aquecido ENGF96</h2><p>O modelo triangular tem RGA igual à identidade, mas ainda apresenta acoplamento térmico. A mudança do ponto de operação exige recalcular a compensação. O exemplo original e os balanços não lineares permanecem no notebook.</p><figure><img src=\"figuras/multivariavel-regimes.png\" alt=\"Compensação nominal e recalculada no tanque aquecido\" loading=\"lazy\"><figcaption>Ensaio não linear do tanque: compensação nominal e recalculada.</figcaption></figure></section>"))
        chamada += '<a class="assunto-caso-link" href="#laboratorio-multivariavel">Ver laboratório</a>'
        leitor += "\n<script type=\"module\">import {montarMultivariavel} from \"../multivariavel.js\"; montarMultivariavel(document.querySelector(\"[data-laboratorio-multivariavel]\"));</script>"
    if slug == "inferencial":
        secao = (RAIZ/"estudos"/"inferencial-flash-secao.html").read_text(encoding="utf-8")
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-flash", "Laboratório principal", secao))
        secoes.insert(indice_slides + 1, ("laboratorio-inferencial", "Atraso e viés (complementar)", RESULTADOS_INFERENCIAIS))
        leitor += '\n<script type="module">import {montarInferencialFlash} from "../inferencial-flash.js"; montarInferencialFlash(document.querySelector("[data-laboratorio-flash]"));</script>'
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle inferencial">'
                   + chamada + '<a class="assunto-caso-link" href="#laboratorio-flash">Ver laboratório</a>'
                   '<a class="assunto-caso-link" href="#laboratorio-inferencial">Ver resultados complementares</a></nav>')
    if slug == FEEDFORWARD:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-antecipacao", "Laboratório", LABORATORIO_ANTECIPACAO))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle por antecipação">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-antecipacao">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_ANTECIPACAO
    if slug == LQR:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-lqr", "Laboratório", LABORATORIO_LQR))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do regulador linear quadrático">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-lqr">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_LQR
    if slug == MPC:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-mpc", "Laboratório", LABORATORIO_MPC))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do MPC e horizonte móvel">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-mpc">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_MPC
    if slug == RAZAO:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-razao", "Exemplo 1", LABORATORIO_RAZAO))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle de razão">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-razao">Ver Exemplo 1</a></nav>')
        leitor += "\n" + SCRIPT_RAZAO
    if slug == FAIXA_DIVIDIDA:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-faixa-dividida", "Exemplo 1", LABORATORIO_FAIXA_DIVIDIDA))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle por faixa dividida">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-faixa-dividida">Ver Exemplo 1</a></nav>')
        leitor += "\n" + SCRIPT_FAIXA_DIVIDIDA
    if slug == TEMPO_MORTO:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-tempo-morto", "Laboratório", LABORATORIO_TEMPO_MORTO))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do tempo morto e preditor de Smith">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-tempo-morto">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_TEMPO_MORTO
    if slug == SELETIVO:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-seletivo", "Laboratório", LABORATORIO_SELETIVO))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle seletivo">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-seletivo">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_SELETIVO
    if slug == CASCATA:
        indice_slides = next(i for i, (ancora, _, _) in enumerate(secoes) if ancora == "slides")
        secoes.insert(indice_slides, ("laboratorio-cascata", "Laboratório", LABORATORIO_CASCATA))
        chamada = ('<nav class="inf-atalhos" aria-label="Atalhos do controle em cascata">' + chamada
                   + '<a class="assunto-caso-link" href="#laboratorio-cascata">Ver laboratório</a></nav>')
        leitor += "\n" + SCRIPT_CASCATA
    if slug != "cascata":
        versao_css = "impressao2" if slug in {RAZAO, FAIXA_DIVIDIDA} else "editorial1"
        pratica_local = '<a href="../guia-zip.html">Usar a toolbox local</a>' if ensaio else ""
        destino_notebook = {"alocacao-polos": "projeto-estados", "observadores": "projeto-estados", "servomecanismo": "projeto-estados", "otimizacao": "otimizacao-estacionaria"}.get(slug, slug)
        chamada += f'<div class="assunto-acoes-leitura">{pratica_local}<a href="../notebooks.html#notebook-{destino_notebook}">Ver notebook</a></div>'
    atalhos = "".join(f'<a href="#{ancora}">{escape(rotulo)}</a>' for ancora, rotulo, _ in secoes)
    secoes_html = "".join(html for _, _, html in secoes)
    conteudo = f"""
    <div class="pagina-assunto" data-perfil="{perfil}" data-assunto="{slug}">
    <header class="assunto-abertura">
      <div class="largura largura-interna">
        <nav class="trilha" aria-label="Localização"><a href="./">Biblioteca</a><span aria-hidden="true">/</span><a href="./#modulo-{grupo}">{escape(modulo)}</a></nav>
        <div class="assunto-composicao">
          <div class="assunto-chamada">
            <h1>{nome}</h1><p>{escape(item["resumo"])}</p>
            {chamada}
          </div>
          {figura}
        </div>
      </div>
    </header>
    <div class="assunto-miolo largura largura-interna">
      <div class="assunto-leitura">
        <aside class="indice-fixo assunto-indice"><nav aria-label="Nesta página"><h2>Nesta página</h2>{atalhos}</nav></aside>
        <article><aside class="notebook-do-assunto" aria-label="Notebook do assunto">{acoes_notebook(slug, "../")}{acoes_notebook("mpc-integrado", "../") if slug == "mpc-visao-geral" else ""}</aside>{secoes_html}</article>
      </div>
      <nav class="sequencia" aria-label="Sequência de estudo">{navegacao}</nav>
      <section class="relacionados"><h2>Mais deste módulo</h2><ul class="recursos">{links(irmaos)}</ul></section>
    </div>
    </div>"""
    estilo = f'  <link rel="stylesheet" href="../assuntos.css?v={versao_css}">\n'
    if slug == RAZAO:
        estilo += '  <link rel="stylesheet" href="../razao.css?v=resultados2">\n'
    if slug == FAIXA_DIVIDIDA:
        estilo += '  <link rel="stylesheet" href="../faixa-dividida.css?v=resultados2">\n'
    if slug == TEMPO_MORTO:
        estilo += '  <link rel="stylesheet" href="../tempo-morto.css?v=laboratorio1">\n'
    if slug in {SELETIVO, "adaptativo", "inferencial", "override", "multivariavel", "alocacao-polos", "observadores", "servomecanismo"}:
        estilo += '  <link rel="stylesheet" href="../seletivo.css?v=laboratorio1">\n'
    if slug == CASCATA:
        estilo += '  <link rel="stylesheet" href="../cascata.css?v=laboratorio1">\n'
    if slug == FEEDFORWARD:
        estilo += '  <link rel="stylesheet" href="../antecipacao.css?v=laboratorio1">\n'
    if slug == LQR:
        estilo += '  <link rel="stylesheet" href="../lqr.css?v=laboratorio1">\n'
    if slug == MPC:
        estilo += '  <link rel="stylesheet" href="../mpc.css?v=laboratorio1">\n'
    return pagina(item["titulo"], "../", conteudo, "assuntos", leitor, estilo)


def lista_modulos(itens):
    partes = []
    for grupo, (nome, descricao, _) in MODULOS.items():
        linhas = []
        for item in itens:
            if item["grupo"] != grupo:
                continue
            if item["slug"] in {"observadores", "servomecanismo"}:
                continue
            if item["slug"] == "alocacao-polos":
                linhas.append('<li data-assunto><a href="alocacao-polos.html">Projeto em espaço de estados</a><p>Regulador, observador e servomecanismo: alocação de polos, realimentação e ação integral em um único estudo.</p><p><a href="observadores.html">Observadores</a> · <a href="servomecanismo.html">Servomecanismo</a></p></li>')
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
      <div><h1>Biblioteca de controle</h1><p>{len(itens)} assuntos com aplicações, exercícios resolvidos e referências para aprofundar.</p>
        <div class="guia-download-acoes"><a class="botao" href="../notebooks.html">Ver notebooks de controle</a>
        <a href="../plantas.html">Plantas do Simulink em Python</a></div></div>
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


def catalogo_notebooks(itens):
    def linha(slug, titulo, resumo, assunto=None):
        nome = escape(titulo)
        cabecalho = f'<a href="{assunto}">{nome}</a>' if assunto else f'<strong>{nome}</strong>'
        legado = '<span id="notebook-limite-cruzado"></span>' if slug == RAZAO else ""
        if slug == "projeto-estados":
            legado = '<span id="notebook-alocacao-polos"></span><span id="notebook-observadores"></span><span id="notebook-servomecanismo"></span>'
        elif slug == "otimizacao-estacionaria":
            legado = '<span id="notebook-otimizacao"></span>'
        return (f'<li id="notebook-{slug}">{legado}{cabecalho}<p>{escape(resumo)}</p>'
                f'{acoes_notebook(slug, "./")}</li>')

    secoes = []
    for grupo, (nome, descricao, _) in MODULOS.items():
        entradas = []
        if grupo == "4":
            entradas.append(linha("mpc-integrado", "MPC — estudo integrado", "Do balanço físico e da previsão matricial à otimização explícita, sintonia, mismatch e custo de vapor.", "assuntos/mpc-visao-geral.html"))
            entradas.append(linha("mpc-csth", "MPC MIMO no tanque piloto CSTH", "Experimento em Python com atrasos, nível, temperatura e limites de movimento das válvulas.", "assuntos/mpc-visao-geral.html#trilha-mpc"))
        consultas = []
        for item in itens:
            if item["grupo"] != grupo or item["slug"] in {"observadores", "servomecanismo"}:
                continue
            slug = item["slug"]
            if slug == "alocacao-polos":
                entradas.append(linha("projeto-estados", "Projeto em espaço de estados", "Projete o regulador e o observador, depois acompanhe uma referência de posição no pêndulo.", "assuntos/alocacao-polos.html"))
            elif slug == "otimizacao":
                entradas.append(linha("otimizacao-estacionaria", "Otimização de processos e estados estacionários", "Identifique as restrições ativas e calcule a mistura de menor custo com teores variáveis.", "assuntos/otimizacao.html"))
            else:
                destino = consultas if slug in {"mpc-visao-geral", "mpc-predicoes", "mpc-lei", "mpc-sintonia"} else entradas
                destino.append(linha(slug, item["titulo"], item["resumo"], f'assuntos/{slug}.html'))
        if consultas:
            entradas.append('<li><details><summary>Consultar os cadernos de fundamentos e sintonia</summary><ul>'
                            + "".join(consultas) + "</ul></details></li>")
        linhas = "".join(entradas)
        secoes.append(f'<section class="modulo" id="modulo-{grupo}"><div>'
                      f'<h2>{escape(nome)}</h2><p>{escape(descricao)}</p></div><ul>{linhas}</ul></section>')
    destinos = {"identificacao-sistemas": "plantas.html#identificacao",
                "planta-protec": "plantas.html#cobertura", "protec-reator-trocador": "plantas.html#reator"}
    extras = "".join(linha(slug, titulo, resumo, destinos[slug])
                     for slug, (titulo, resumo) in NOTEBOOKS_COMPLEMENTARES.items())
    navegacao = "".join(f'<a href="#modulo-{i}">{escape(dados[0])}</a>' for i, dados in MODULOS.items())
    conteudo = f"""
    <header class="faixa-interna faixa-guia"><div class="largura largura-interna">
      <nav class="trilha" aria-label="Localização"><a href="assuntos/">Biblioteca</a></nav>
      <h1>Notebooks de controle</h1>
      <p>Cadernos integrados por conteúdo, com estudos de planta adicionais; alocação, observação e ação integral compartilham um único roteiro.</p>
      <div class="guia-download-acoes"><a class="botao" href="{ZIP_NOTEBOOKS}" download>Baixar coleção em ZIP</a>
        <a href="{TREE}docs/{PASTA_NOTEBOOKS}">Ver arquivos no GitHub</a></div>
    </div></header>
    <div class="miolo-interno largura largura-interna catalogo-notebooks">
      <p>Abra no Colab ou baixe o arquivo para o Jupyter. Execute as células em ordem. O ZIP inclui <code>requirements.txt</code> para preparar o ambiente local.</p>
      <nav class="modulos-nav" aria-label="Módulos de notebooks">{navegacao}<a href="#complementos">Complementos</a></nav>
      {"".join(secoes)}
      <section class="modulo" id="complementos">
        <div><h2>Identificação e PROTEC</h2><p>Ensaios baseados nos modelos e dados do acervo.</p></div>
        <ul>{extras}</ul>
      </section>
      <p><a href="{BLOB}estudos/origem-notebooks.md">Arquivos de origem e cobertura dos notebooks</a></p>
    </div>"""
    return pagina("Notebooks de controle", "./", conteudo, "assuntos")


def plantas_em_python():
    cobertura = [
        ("tanque_cascata.mdl", "Cascata", "assuntos/cascata.html", "Estudo da estratégia com modelo próprio. O diagrama do acervo permanece como referência."),
        ("tanque_feedforward.mdl", "Antecipação", "assuntos/feedforward.html", "Estudo da estratégia com o compressor. Para o tanque aquecido, veja a comparação MPC com e sem carga medida."),
        ("Preditor_Smith.mdl", "Tempo morto", "assuntos/tempo-morto.html", "Estrutura do preditor reimplementada em Python e no laboratório da página. O estudo usa a planta de temperatura da PD3, não os parâmetros do diagrama."),
        ("tanque.slx", "Controle por restrições", "assuntos/override.html", "Reimplementação do misturador e dos seletores no estudo de nível."),
        ("conico.slx", "Tanque cônico", "assuntos/adaptativo.html", "Equação hidráulica, linearização local e ensaio de ganho escalonado."),
        ("FK_circuitoRC.slx", "Circuito RC", "assuntos/inferencial.html", "Circuito RC e filtro de Kalman no notebook. O aplicativo inclui um ensaio de estimativa de concentração."),
        ("sim_tanque.mdl (duas cópias no acervo)", "Tanque aquecido multivariável", "assuntos/multivariavel.html", "Balanços do tanque, modelo em espaço de estados e comparação de regimes em Python."),
        ("sim_tanque_MPC.mdl", "MPC do tanque aquecido", "assuntos/mpc-visao-geral.html", "Planta não linear e controle com horizonte móvel. O bloco proprietário de MPC é representado por um controlador em Python."),
        ("sim_tanque_teste.mdl", "Tanque de identificação", "#identificacao", "Conversão do diagrama e da função do tanque. O projeto inclui regressões com dados de referência."),
        ("planta_PROTEC_fornalha_LC.mdl", "Fornalha e limite cruzado", "assuntos/razao.html", "Modelo reduzido da lógica de seleção de ar e combustível."),
        ("planta_PROTEC.mdl", "PROTEC", "#reator", "Tanque de carga no notebook, reator e trocador em Python na toolbox e no notebook. A rede acoplada e os demais subsistemas ainda estão em aberto."),
    ]
    linhas = "".join(
        f'<tr><th scope="row"><code>{escape(arquivo)}</code></th>'
        f'<td><a href="{url}">{escape(titulo)}</a></td><td>{escape(situacao)}</td></tr>'
        for arquivo, titulo, url, situacao in cobertura
    )
    notebook = acoes_notebook("protec-reator-trocador", "./")
    conteudo = f"""
    <header class="faixa-interna faixa-guia faixa-plantas"><div class="largura largura-interna">
      <nav class="trilha" aria-label="Localização"><a href="assuntos/">Biblioteca</a></nav>
      <h1>Plantas do Simulink em Python</h1>
      <p>Abra o notebook para refazer os balanços ou instale a toolbox para variar as entradas e exportar as curvas do ensaio.</p>
      <div class="guia-download-acoes">
        <a class="botao" href="guia-zip.html">Instalar a toolbox</a><a href="#cobertura">Consultar cobertura</a>
        <button class="botao neutro" type="button" data-imprimir hidden>Imprimir ou salvar em PDF</button>
      </div>
    </div></header>
    <div class="miolo-interno largura largura-interna plantas-leitura">
      <section class="planta-caso" id="reator">
        <div><h2>Reator contínuo da PROTEC</h2>
          <p>Suba ou reduza a dosagem de catalisador. O modelo acompanha nível, concentrações de reagente, produto e inerte e temperaturas do reator e da camisa. Vazões iguais mantêm o nível em 1 m.</p>
          <p>Um aumento de 30% no catalisador elevou B em 0,200 kmol/m³ e reduziu a temperatura do reator em 6,81 °C ao fim de 20 min. O sinal do termo de reação no balanço de energia produz esse resfriamento.</p>
          <p>Na toolbox, abra <strong>Modelos e análise → Reator contínuo da PROTEC</strong>.</p>
        </div>
        <figure><img src="assuntos/figuras/protec-reator.png" width="1276" height="485" alt="Com degrau positivo de catalisador, B aumenta e a temperatura cai. Com degrau negativo, os sentidos se invertem.">
          <figcaption>Curvas do notebook. Equações de <code>CSTR_sedo.m</code>, área 400 da planta PROTEC, de Ricardo de Araujo Kalid. <a href="assuntos/figuras/protec-reator.png">Ampliar gráfico</a></figcaption></figure>
      </section>
      <section class="planta-caso" id="trocador">
        <div><h2>Trocador em contracorrente</h2>
          <p>São 24 estados: oito temperaturas no tubo, oito no casco e oito na parede do tubo. O modelo acompanha o calor que sai do fluido no tubo, passa pela parede e chega ao casco.</p>
          <p>Com o degrau de +15 °C na entrada do tubo, aos 500 s a saída do tubo subiu 0,378 °C e a do casco, 14,104 °C. O casco tem menor taxa de capacidade térmica e sua saída fica próxima à entrada quente.</p>
          <p>Na toolbox, abra <strong>Modelos e análise → Trocador de calor da PROTEC</strong>.</p>
        </div>
        <figure><img src="assuntos/figuras/protec-trocador.png" width="1276" height="485" alt="Variações opostas nas saídas do tubo e do casco para degraus de mais e menos 15 graus.">
          <figcaption>Curvas do notebook. Equações de <code>TROCADOR_sedo.m</code>, área 200 da planta PROTEC, de Ricardo de Araujo Kalid. <a href="assuntos/figuras/protec-trocador.png">Ampliar gráfico</a></figcaption></figure>
      </section>
      <section class="planta-validacao" id="verificacao"><h2>Como os ensaios foram conferidos</h2>
        <p>Os equilíbrios foram conferidos pelas derivadas. O ensaio do reator verifica o balanço de espécies. O do trocador testa a conservação de energia entre tubo, metal e casco sem escoamento e a simetria dos degraus para vazões fixas.</p>
        <p>Também comparamos as derivadas das versões nativas com as duas S-functions traduzidas automaticamente, no estado de equilíbrio e com o vetor de estado em ±5%. A maior diferença numérica entre os dois cálculos em Python foi inferior a 2 × 10⁻¹⁵. O notebook registra as condições de contorno. A comparação das trajetórias com o Simulink depende de repetir as mesmas entradas e estados iniciais no ambiente original.</p>
        {notebook}<p><a href="{BLOB}toolbox-controle/plantas_protec.py">Ver a implementação em Python</a>
        · <a href="{BLOB}estudos/conferir_protec.py">Ver o código de comparação das derivadas</a></p>
      </section>
      <section id="identificacao"><h2>Exemplo de conversão de um diagrama</h2>
        <p>O ensaio de identificação usa <code>sim_tanque_teste.mdl</code> e o balanço do tanque do arquivo <code>tanque.m</code>. O material inclui a tradução da S-function, o registro das saídas e o procedimento de comparação com curvas MATLAB.</p>
        <p><a href="{BLOB}toolbox-controle/ensaios/identificacao/LEIA-ME.md">Ver o procedimento e o material de origem</a></p>
      </section>
      <section id="cobertura"><h2>Cobertura do acervo Simulink</h2>
        <p>O pacote contém 12 arquivos principais <code>.mdl</code> ou <code>.slx</code>, agrupados abaixo por nome. A tabela indica qual caso cada arquivo originou e o que já roda em Python. Arquivos de compatibilidade e cache ficam fora dessa contagem.</p>
        <div class="planta-tabela" data-regiao-tabela aria-label="Cobertura dos diagramas do acervo"><table>
        <thead><tr><th>Arquivo de origem</th><th>Estudo</th><th>Cobertura em Python</th></tr></thead>
        <tbody>{linhas}</tbody></table></div>
        <p><a href="{BLOB}estudos/origem-notebooks.md">Ver também a relação dos scripts MATLAB com os notebooks</a>.</p>
      </section>
    </div>"""
    return pagina("Plantas do Simulink em Python", "./", conteudo, "assuntos",
                  '<script type="module" src="leitura.js?v=plantas1"></script>',
                  '  <link rel="stylesheet" href="assuntos.css?v=plantas1">\n')


def exemplo_alocacao():
    base = "downloads/exemplos/"
    arquivos = DOCS/base
    original = escape((arquivos/"alocacao-polos-matlab.m").read_text(encoding="utf-8").rstrip())
    convertido = escape((arquivos/"alocacao-polos-python.py").read_text(encoding="utf-8").rstrip())
    return f"""
        <header><h3>Alocação de polos em MATLAB e Python</h3><p>O recorte vem de <code>al_polos_regulador.m</code>, do ZIP de materiais da ENGF96. Em Python, a matriz de controlabilidade e o ganho usam <code>control.ctrb</code> e <code>control.place</code>.</p></header>
        <div class="codigo-pares exemplo-real">
          <figure><figcaption>MATLAB · trecho do material</figcaption><pre tabindex="0"><code>{original}</code></pre></figure>
          <figure><figcaption>Python · tradução direta</figcaption><pre tabindex="0"><code>{convertido}</code></pre></figure>
        </div>
        <p class="resultado-exemplo"><strong>Resultado conferido em Python</strong> · posto 3, <code>K = [−0,90, −3,75, −3,40]</code> e polos de <code>A − BK</code> em −2, −0,5 e −0,1.</p>
        <ul class="links-demo">
          <li><a href="{base}alocacao-polos-matlab.m" download>Baixar recorte MATLAB</a></li>
          <li><a href="{base}alocacao-polos-python.py" download>Baixar versão Python</a></li>
          <li><a href="assuntos/alocacao-polos.html">Ler o assunto</a></li>
          <li><a href="{TREE}toolbox-controle/piloto/polos">Ver o estudo completo no GitHub</a></li>
        </ul>
        <ul class="links-demo referencias-exemplo">{links([("MathWorks · place", "https://www.mathworks.com/help/control/ref/place.html"),
          ("Python Control · place", "https://python-control.readthedocs.io/en/stable/generated/control.place.html"),
          ("Python Control · ctrb", "https://python-control.readthedocs.io/en/stable/generated/control.ctrb.html")])}</ul>"""


def vitrine():
    return f"""
    <section class="vitrine" id="ferramentas" aria-label="Demonstrações das ferramentas">
      <div class="vitrine-tabs" hidden>
        <button type="button" data-demo="converter">Converter</button>
        <button type="button" data-demo="simular">Exemplo de MPC</button>
      </div>
      <section class="vitrine-painel" id="demo-converter">
{exemplo_alocacao()}
      </section>
      <section class="vitrine-painel" id="demo-simular">
        <header><h3>MPC com e sem feedforward</h3><p>Mesma planta e mesmos limites de atuação, sob uma mudança na temperatura de alimentação.</p></header>
        <dl class="metricas-demo">
          <div><dt>IAE sem feedforward</dt><dd>66,05 <small>°C·min</small></dd></div>
          <div><dt>IAE com feedforward</dt><dd>4,85 <small>°C·min</small></dd></div>
        </dl>
        <p>Erro térmico absoluto integrado após a perturbação, neste ensaio Python.</p>
        <ul class="links-demo">
          <li><a href="downloads/exemplos/tanque-mpc.csv" download>Baixar os sinais em CSV</a></li>
          <li><a href="downloads/notebooks/mpc-visao-geral.ipynb" download>Baixar o notebook do ensaio</a></li>
          <li><a href="assuntos/mpc-visao-geral.html">Ler o estudo completo</a></li>
        </ul>
{figura_mpc()}
      </section>
    </section>"""


def figura_mpc():
    return """
      <figure class="ensaio" id="ensaio-mpc">
        <div class="ensaio-cabecalho"><strong>MPC no tanque aquecido</strong><span>Temperatura (°C)</span></div>
        <img class="ensaio-fallback" src="marca/previa-mpc.png" width="900" height="300" loading="lazy" alt="A temperatura com feedforward permanece perto da referência após a perturbação, enquanto a temperatura sem feedforward sobe.">
        <div class="legenda"><span><i></i> Sem feedforward</span><span><i class="legenda-ff"></i> Com feedforward</span><span><i class="legenda-ref"></i> Referência</span></div>
        <figcaption>A temperatura da alimentação sobe 8 °C aos 80 min.</figcaption>
      </figure>"""


def ferramentas():
    conteudo = f"""
    <header class="faixa-interna faixa-ferramentas"><div class="largura largura-interna destaque-interno">
      <div><h1>Ferramentas em ação</h1><p>Compare o código de alocação de polos em MATLAB e Python e veja os resultados do ensaio de controle preditivo.</p>
      <div class="guia-download-acoes"><a class="botao" href="guia-zip.html">Abrir o guia do ZIP</a>
      <a href="plantas.html">Ver plantas em Python</a></div></div>
      <figure class="foto-interna"><img src="plantas/port-arthur-mobile.webp" width="720" height="490" alt="Torres e equipamentos iluminados da refinaria de Port Arthur"><figcaption>Port Arthur · <a href="https://commons.wikimedia.org/wiki/File:Industrial-720706_640.jpg">Carol M. Highsmith / Library of Congress</a></figcaption></figure>
    </div></header>
    <div class="miolo-interno largura largura-interna">
{vitrine()}
    </div>"""
    return pagina("Ferramentas em ação", "./", conteudo, "ferramentas",
                  '<script src="demonstracao.js?v=guia1" defer></script>')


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
              <div class="fluxo-codigo" aria-label="Alocação de polos com a função place">
                <div><span>MATLAB</span><pre><code>K = place(A,B,J);</code></pre></div>
                <div><span>Python</span><pre><code>K = control.place(A, B, J)</code></pre></div>
              </div>
            </section>
            <section class="fluxo-painel" id="fluxo-simular" aria-label="Simular">
              <div><h3>Compare estratégias na mesma planta</h3><p>Na toolbox local, ajuste os parâmetros, compare as respostas e baixe os dados. O exemplo ao lado mostra o efeito da antecipação no MPC.</p>
                <a href="ferramentas.html#demo-simular">Ver o exemplo e os dados de MPC</a>
                <a href="plantas.html">Ver plantas Simulink implementadas em Python</a></div>
              <figure class="fluxo-curva"><img src="marca/previa-mpc.png" width="900" height="300" loading="lazy" alt="Curvas de temperatura com e sem feedforward no ensaio de MPC"><figcaption>Temperatura (°C) ao longo do tempo (min).</figcaption></figure>
            </section>
            <section class="fluxo-painel" id="fluxo-diagramar" aria-label="Diagramar">
              <div><h3>Deixe a malha pronta para compartilhar</h3><p>Monte o diagrama de blocos, nomeie os sinais e exporte uma imagem para o relatório ou um JSON editável para a próxima revisão.</p>
                <a href="maker.html">Montar um diagrama no Maker</a></div>
              <figure class="fluxo-malha">
                <div class="diagrama-demo" aria-label="Referência, somador, controlador e planta"><span>Referência</span><i aria-hidden="true">›</i><span>Somador</span><i aria-hidden="true">›</i><span>Controle</span><i aria-hidden="true">›</i><span>Planta</span><div class="diagrama-retorno">Medição do sensor</div></div>
                <figcaption>O sinal medido retorna ao somador e fecha a malha.</figcaption>
              </figure>
            </section>
          </div>
        </div>
      </div>
    </section>"""


def desenho_nivel(classe):
    return f"""
          <div class="bancada-modelo {classe}" data-tanque-nivel aria-hidden="true">
            <i class="base-tanque"></i><i class="tubo-tanque tubo-entrada"></i><i class="tubo-tanque tubo-saida"></i>
            <i class="tanque-valvula valvula-entrada"></i><i class="tanque-valvula valvula-saida"></i>
            <i class="tanque-suporte tanque-suporte-esquerdo"></i><i class="tanque-suporte tanque-suporte-direito"></i>
            <i class="tanque-corpo"><i class="tanque-porta"></i><i class="tanque-indicador"></i><i class="tanque-janela"><i></i></i></i><i class="tanque-bocal"></i>
          </div>"""


def chamada_maker():
    return """
    <section class="faixa-maker" id="maker" aria-labelledby="titulo-maker">
      <span id="caso" aria-hidden="true"></span>
      <div class="largura largura-inicio chamada-maker">
        <div class="chamada-maker-texto">
          <h2 id="titulo-maker">Desenhe a arquitetura do seu controle</h2>
          <p>Do somador à planta, documente como cada sinal percorre a malha. Use o Maker para editar equações e exportar a figura para o relatório.</p>
          <div class="maker-acoes-inicio"><a class="botao" href="maker.html">Abrir o Maker de diagramas</a><a href="downloads/exemplos/malha-fechada.json" download>Baixar exemplo editável</a></div>
        </div>
        <figure class="maker-previa maker-ilustracao">
          <div class="maker-diagrama" role="img" aria-label="Uma referência entra no somador, que envia o erro ao controlador. O controlador atua na planta e a saída volta ao somador pelo sensor.">
            <div class="maker-trajeto"><span><var>r</var></span><i aria-hidden="true">→</i><span class="maker-soma">Σ</span><i aria-hidden="true">→</i><span><var>C(s)</var></span><i aria-hidden="true">→</i><span><var>G(s)</var></span></div>
            <div class="maker-retorno"><i aria-hidden="true">↑</i><span><var>H(s)</var></span></div>
          </div>
          <figcaption>Exemplo de malha com realimentação negativa.</figcaption>
        </figure>
      </div>
    </section>"""


def maker():
    conteudo = """
    <header class="faixa-interna faixa-editor"><div class="largura largura-interna">
      <h1>Maker de diagramas</h1>
      <p>Comece com a malha de exemplo ou com uma folha vazia. Conecte os sinais e use LaTeX nas equações dos blocos.</p>
    </div></header>
    <section class="largura largura-interna area-maker" aria-label="Editor de diagramas">
      <p class="maker-armazenamento">O rascunho fica salvo neste navegador. Salve um JSON para abrir o projeto em outro computador.</p>
      <div id="editor-maker"></div>
      <noscript><p>Ative o JavaScript para usar o editor. <a href="downloads/exemplos/malha-fechada.json" download>Baixar malha de exemplo em JSON</a>.</p></noscript>
      <p class="maker-referencia">Referências de notação · <a href="https://www.mathworks.com/help/simulink/slref/sum.html">Somador</a> e <a href="https://www.mathworks.com/help/simulink/slref/transferfcn.html">Função de transferência</a> no Simulink.</p>
    </section>"""
    return pagina("Maker de diagramas", "./", conteudo, "maker",
                  '<script type="module" src="maker-editor.js?v=maker2"></script>')


def guia_zip():
    conteudo = f"""
    <header class="faixa-interna faixa-guia"><div class="largura largura-interna">
      <h1>Guia do ZIP</h1>
      <p>Instale o CntrlBench no Windows, converta um projeto e confira o que o relatório diz sobre cada arquivo.</p>
      <a class="botao" href="downloads/Toolbox-Controle-Avancado.zip" download="CntrlBench-Windows.zip">Baixar CntrlBench para Windows</a>
    </div></header>
    <div class="largura largura-interna guia-zip">
      <nav class="guia-indice" aria-label="Nesta página"><a href="#instalar">Instalação</a><a href="#converter">Primeira conversão</a><a href="#cobertura">Cobertura</a><a href="#problemas">Solução de problemas</a><a href="#conferencia">Conferência</a></nav>
      <article>
        <section id="instalar"><h2>Instalar e abrir</h2>
          <ol><li>Extraia <strong>todo</strong> o ZIP para uma pasta gravável. Na pasta extraída, abra <code>1 - Abrir CntrlBench.cmd</code>.</li>
          <li>O iniciador reutiliza o Python <strong>3.11, 3.12 ou 3.13</strong> que encontrar no computador. No Windows x64, se não houver uma versão compatível, ele instala para a conta atual o Python 3.13 incluído no ZIP, sem alterar o PATH, depois de conferir o SHA-256 do instalador.</li>
          <li>O iniciador abre uma janela própria e prepara <code>.venv</code> e as dependências na primeira execução. Essa etapa precisa de internet.</li>
          <li>Para usar o navegador, execute <code>"1 - Abrir CntrlBench.cmd" /classico</code> e acesse o endereço exibido no console. Nesse modo, pressione <kbd>Ctrl</kbd> + <kbd>C</kbd> no console para encerrar.</li></ol>
        </section>
        <section id="converter"><h2>Fazer a primeira conversão</h2>
          <ol><li>Abra <strong>Inventariar projeto</strong> e selecione uma fonte MATLAB ou um arquivo compactado. Confira os tipos detectados e as mensagens de leitura.</li>
          <li>Em <strong>Converter MATLAB</strong>, escolha o arquivo que deseja converter e baixe o projeto em Python. Extraia o ZIP antes de abrir os arquivos.</li>
          <li>Leia <code>relatorio.json</code> para encontrar o arquivo de origem, o módulo Python, as dependências e as pendências por linha. O <code>requirements.txt</code> do resultado informa as bibliotecas usadas.</li>
          <li>Compare os resultados em Python com os do MATLAB ou Simulink, usando as mesmas entradas, condições iniciais e tolerâncias. O estado <strong>Gerado</strong> indica que o conversor produziu código Python e verificou sua sintaxe.</li></ol>
          <p>Para testar com um arquivo curto, <a href="downloads/exemplos/alocacao-polos-matlab.m" download>baixe o exemplo MATLAB de alocação de polos</a> e compare com a <a href="ferramentas.html#demo-converter">versão em Python</a>.</p>
        </section>
        <section id="cobertura"><h2>Entradas e saídas</h2>
          <dl class="guia-formatos">
            <div><dt>MATLAB <code>.m</code></dt><dd>As construções reconhecidas geram fontes Python. Dependências e operações fora da cobertura aparecem no relatório de conversão.</dd></div>
            <div><dt>Simulink <code>.slx</code> e <code>.mdl</code></dt><dd>O inventário lê e classifica os blocos. Diagramas com estrutura reconhecida podem gerar um ensaio Python. Veja a <a href="{BLOB}toolbox-controle/ensaios/identificacao/LEIA-ME.md">conversão do tanque para identificação</a>.</dd></div>
            <div><dt>Live Script <code>.mlx</code>, dados <code>.mat</code> e arquivos auxiliares</dt><dd>Aparecem no inventário para ajudar a identificar dados e dependências do projeto.</dd></div>
            <div><dt>ZIP e RAR</dt><dd>O inventário procura componentes em arquivos aninhados, dentro dos limites de leitura. Para RAR, instale WinRAR/UnRAR ou outro leitor compatível com a ferramenta.</dd></div>
            <div><dt>Ensaios e diagramas</dt><dd>As ferramentas de controle exportam os dados das simulações disponíveis. Use o <a href="maker.html">Maker</a> para criar imagens PNG/SVG e reabrir diagramas em JSON.</dd></div>
          </dl>
          <p>O inventário aplica limites de 32 MiB por arquivo, 128 MiB de leitura acumulada, 2.500 itens e três níveis de aninhamento.</p>
        </section>
        <section id="problemas"><h2>Resolver problemas</h2>
          <dl class="guia-formatos"><div><dt>A interface não abriu</dt><dd>Tente <code>"1 - Abrir CntrlBench.cmd" /classico</code> e abra o endereço exibido no console. Se a porta padrão estiver ocupada, rode <code>"1 - Abrir CntrlBench.cmd" --porta 8766</code> na pasta extraída.</dd></div>
          <div><dt>O Python não foi instalado</dt><dd>Confira o registro <code>%LOCALAPPDATA%\\CntrlBench\\instalador-python.log</code>. Se o iniciador acusar falha na verificação do instalador, baixe e extraia de novo o ZIP oficial. Em Windows ARM ou 32 bits, instale manualmente o Python 3.11, 3.12 ou 3.13.</dd></div>
          <div><dt>Erro ao preparar o ambiente</dt><dd>Confira a versão do Python, a conexão e a permissão de escrita. Se o lançador informar que o ambiente é incompatível, renomeie a pasta <code>.venv</code> e execute o inicializador novamente.</dd></div>
          <div><dt>Arquivo bloqueado</dt><dd>Veja o caminho, a linha e o motivo no relatório. Quando o relatório indicar função auxiliar ausente, envie também a dependência no mesmo pacote. Se o arquivo exceder um limite, divida o conjunto em lotes menores.</dd></div></dl>
        </section>
        <section id="conferencia"><h2>O que foi testado</h2>
          <p>Em Windows com Python 3.11, conferimos a instalação limpa em uma pasta com espaços e acento, a abertura em outra porta e os 13 ensaios padrão. Para o conversor, verificamos ZIP aninhado, fonte MATLAB em UTF-16, inventário SLX/MDL/MLX, diagnóstico de operação especializada e uma resposta ao degrau comparada com a solução analítica.</p>
          <p>Na auditoria inicial dos materiais da ENGF96, foram inventariados 120 registros, incluindo 27 modelos Simulink e 36 fontes MATLAB. Dessas fontes, 32 geraram Python com sintaxe validada. As outras quatro receberam diagnóstico no relatório. A ampliação posterior da cobertura para identificação está documentada no estudo do tanque.</p>
          <p>Para testar seu projeto, comece com um arquivo conhecido e depois inclua as dependências. Confira se todos aparecem no inventário e veja no relatório quais puderam ser convertidos. Para verificar a equivalência, execute o original no MATLAB ou Simulink e compare os resultados.</p>
          <p><a href="{BLOB}toolbox-controle/LEIA-ME.md">Consultar o manual e o histórico de cobertura</a></p>
        </section>
      </article>
    </div>"""
    return pagina("Guia do ZIP", "./", conteudo, "guia")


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
        <div class="hero-acoes"><a class="botao acao-bancada" href="maker.html">Abrir o Maker <span aria-hidden="true">↗</span></a>{baixar} class="botao acao-download">Baixar para Windows</a></div>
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
{chamada_maker()}
    <section class="faixa-recursos" aria-labelledby="titulo-recursos">
      <div class="largura largura-inicio recursos-layout">
        <div>
          <h2 id="titulo-recursos">Instale o CntrlBench</h2>
          <p>Use o conversor, os ensaios e o Maker no seu computador. O ZIP inclui o instalador do Python para Windows x64.</p>
          <div class="guia-download-acoes">{baixar} class="botao">Baixar para Windows</a><a href="guia-zip.html">Ler o guia do ZIP</a></div>
          <details class="instalacao-inicio">
            <summary>Como instalar</summary>
            <ol id="instalacao"><li>Extraia todo o ZIP do CntrlBench.</li>
              <li>Abra <code>1 - Abrir CntrlBench.cmd</code>. Sem Python 3.11, 3.12 ou 3.13, o iniciador instala o Python incluído para a conta atual.</li>
              <li>Na primeira abertura, aguarde a instalação das dependências, que precisa de internet.</li></ol>
          </details>
        </div>
        <div class="recursos-links" id="materiais">
          <h3>Biblioteca e materiais</h3>
          <p>{len(itens)} assuntos, das estratégias clássicas ao controle preditivo.</p>
          <ul>{links([("Explorar biblioteca", "assuntos/"), ("Notebooks por assunto", "notebooks.html"), ("Plantas do Simulink em Python", "plantas.html"),
            ("Notebook integrado para Jupyter ou Colab", "downloads/Estudos-ENGF96.ipynb"), ("Dados e materiais de identificação", TREE+"materiais_comuns"),
            ("Manual do CntrlBench", BLOB+"toolbox-controle/LEIA-ME.md"), PROGRAMA])}</ul>
        </div>
      </div>
    </section>"""
    return pagina("Ferramentas para Controle", "./", conteudo, "inicio",
                  '<script src="inicio.js?v=nivel1" defer></script>\n'
                  '  <script src="cena.js?v=maker1" defer></script>')


def main():
    with (RAIZ/"estudos/roteiros.txt").open(encoding="utf-8-sig", newline="") as arquivo:
        itens = [item for item in csv.DictReader(arquivo, delimiter="|")
                 if item["grupo"] in MODULOS]
    with (RAIZ/"estudos/aplicacoes.txt").open(encoding="utf-8-sig", newline="") as arquivo:
        aplicacoes = {item["slug"]: item for item in csv.DictReader(arquivo, delimiter="|")}
    if set(aplicacoes) != {item["slug"] for item in itens}:
        raise ValueError("Cada roteiro deve ter uma aplicação e um critério de análise.")
    arquivo_fontes = RAIZ/"estudos/fontes_aulas.json"
    fontes_aulas = json.loads(arquivo_fontes.read_text(encoding="utf-8"))
    if set(fontes_aulas) != {item["slug"] for item in itens} or any(
        not fonte.get("slide") or len(fonte.get("blocos", ())) < 2 for fonte in fontes_aulas.values()
    ):
        raise ValueError("Cada roteiro deve indicar os slides e as referências aplicáveis.")
    conteudo = {}
    for nome in ("casos_regulatorios.json", "casos_estados_mpc.json"):
        casos = json.loads((RAIZ/"estudos"/nome).read_text(encoding="utf-8"))
        if set(conteudo) & set(casos):
            raise ValueError("Um dos assuntos foi definido em dois arquivos de estudos de caso.")
        conteudo.update(casos)
    slugs = {item["slug"] for item in itens}
    if set(conteudo) != slugs or set(FIGURAS) != slugs:
        raise ValueError("Cada assunto precisa de um estudo de caso e de uma figura técnica.")
    for item in itens:
        item["latex"] = [item["latex"], item["latex_cont"]] if item["latex_cont"] else [item["latex"]]
        item.update(aplicacoes[item["slug"]])
        item.update(fontes_aulas[item["slug"]])
        item["conteudo"] = conteudo[item["slug"]]
    if len({item["slug"] for item in itens}) != len(itens):
        raise ValueError("Os roteiros precisam de identificadores únicos.")
    itens_legados = itens
    itens = combinar_razao_e_limite(itens)
    publicar_notebooks({item["slug"] for item in itens})
    pasta = DOCS/"assuntos"
    pasta.mkdir(exist_ok=True)
    (DOCS/"index.html").write_text(inicio(itens), encoding="utf-8", newline="\n")
    (DOCS/"ferramentas.html").write_text(ferramentas(), encoding="utf-8", newline="\n")
    (DOCS/"maker.html").write_text(maker(), encoding="utf-8", newline="\n")
    (DOCS/"guia-zip.html").write_text(guia_zip(), encoding="utf-8", newline="\n")
    (DOCS/"notebooks.html").write_text(catalogo_notebooks(itens), encoding="utf-8", newline="\n")
    (DOCS/"plantas.html").write_text(plantas_em_python(), encoding="utf-8", newline="\n")
    for unidade in ("reator", "trocador"):
        publicar_figura_de_ensaio("protec-reator-trocador", f"protec-{unidade}.png", f"protec-{unidade}-figura")
    publicar_figura_de_ensaio("otimizacao-estacionaria", "otimizacao-mistura.png", "432005c8")
    copyfile(RAIZ/"toolbox-controle/site/diagramas.js", DOCS/"maker-core.js")
    for nome in ("maker-matematica.js", "maker-matematica.LICENSE.txt",
                 "antecipacao.js", "antecipacao-dados.js", "antecipacao.css",
                 "lqr.js", "lqr-dados.js", "lqr.css",
                 "mpc.js", "mpc-dados.js", "mpc.css",
                 "razao.js", "razao-dados.js", "razao.css",
                 "faixa-dividida.js", "faixa-dividida-dados.js", "faixa-dividida.css",
                 "tempo-morto.js", "tempo-morto-dados.js", "tempo-morto.css",
                 "seletivo.js", "seletivo-dados.js", "seletivo.css",
                 "cascata.js", "cascata-dados.js", "cascata.css", "multivariavel.js", "multivariavel-fig-a1-original.webp", "restricoes.js", "inferencial-flash.js", "adaptativo-piloto.js", "laboratorio-comparativo.js", "projeto-estados.js"):
        copyfile(RAIZ/"toolbox-controle/site"/nome, DOCS/nome)
    (pasta/"index.html").write_text(indice(itens), encoding="utf-8", newline="\n")
    for nome in ("nominal.svg",):
        copyfile(RAIZ/"estrategias/08_controle_restricoes/assets"/nome, pasta/"figuras"/f"restricoes-{nome}")
    for origem, destino in (("nominal.svg", "inferencial-flash-nominal.svg"),):
        copyfile(RAIZ/"estrategias/09_controle_inferencial/assets"/origem, pasta/"figuras"/destino)
    for origem, destino in (("nominal.svg", "adaptativo-piloto-nominal.svg"),):
        copyfile(RAIZ/"estrategias/10_controle_adaptativo/assets"/origem, pasta/"figuras"/destino)
    # Figuras adicionais do dossiê multivariável são versionadas junto ao estudo.
    for nome in ("fig-a1-original.webp", "validacao.png", "resposta-fundo.png", "resposta-carga.png", "robustez.png"):
        copyfile(RAIZ/"estrategias/07_controle_multivariavel/assets"/nome, pasta/"figuras"/f"multivariavel-{nome}")
    publicar_figura_de_ensaio("multivariavel", "multivariavel-regimes.png", "ec986fd0")
    for item in itens:
        if ensaio := item["conteudo"].get("ensaio_publico"):
            publicar_figura_de_ensaio(item["slug"], ensaio["imagem"], CELULAS_DAS_FIGURAS[item["slug"]])
        # Preserva conteúdo e navegação da página de cascata.
        vizinhanca = itens_legados if item["slug"] == "cascata" else itens
        (pasta/f'{item["slug"]}.html').write_text(roteiro(item, vizinhanca), encoding="utf-8", newline="\n")
    (pasta/f"{LIMITE_CRUZADO}.html").write_text(REDIRECIONAMENTO_LIMITE, encoding="utf-8", newline="\n")
    indice_busca = [
        {"titulo": "Converter MATLAB para Python", "grupo": "Ferramentas", "url": "ferramentas.html#demo-converter"},
        {"titulo": "Resultados do ensaio MPC", "grupo": "Ferramentas", "url": "ferramentas.html#ensaio-mpc"},
        {"titulo": "Maker de diagramas de blocos", "grupo": "Ferramentas", "url": "maker.html", "termos": "editor malha exportar svg png json"},
        {"titulo": "Instalar o CntrlBench", "grupo": "Instalação", "url": "index.html#instalacao"},
        {"titulo": "Guia do ZIP do CntrlBench", "grupo": "Instalação", "url": "guia-zip.html", "termos": "manual abrir extrair conversor diagnóstico cobertura"},
        {"titulo": "Notebooks de controle", "grupo": "Biblioteca", "url": "notebooks.html", "termos": "jupyter colab matlab python simulação baixar"},
        {"titulo": "Plantas do Simulink em Python", "grupo": "Biblioteca", "url": "plantas.html", "termos": "PROTEC reator CSTR trocador modelos diagramas mdl slx"},
    ]
    indice_busca.extend({
        "titulo": item["titulo"], "grupo": MODULOS[item["grupo"]][0],
        "url": f'assuntos/{item["slug"]}.html',
        "termos": item["resumo"],
    } for item in itens)
    (DOCS/"indice-busca.json").write_text(json.dumps(indice_busca, ensure_ascii=False, indent=2)+"\n",
                                       encoding="utf-8", newline="\n")
    print(f"{len(itens)} roteiros e as páginas de entrada, ferramentas, Maker e guia gerados.")


if __name__ == "__main__":
    main()
