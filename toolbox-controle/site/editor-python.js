const EXEMPLO = [
  "# Resposta ao degrau de uma planta de primeira ordem.",
  "from control import tf, step_response",
  "import matplotlib.pyplot as plt",
  "",
  "planta = tf([2], [3, 1])",
  "tempo, resposta = step_response(planta)",
  "print(f'A resposta aos {tempo[-1]:.1f} s vale {resposta[-1]:.3f}.')",
  "plt.plot(tempo, resposta)",
  "plt.xlabel('Tempo (s)')",
  "plt.ylabel('Resposta')",
  "plt.tight_layout()",
  "",
].join("\n");

let rascunho = null;

export function montarEditor(pai, {projeto, elemento, botao, status, baixar, enviar}) {
  const controle = new AbortController();
  const salvo = rascunho?.projeto === projeto ? rascunho : null;
  let arquivos = salvo?.arquivos || {"exemplo.py": EXEMPLO};
  let atual = salvo?.atual || "exemplo.py";
  let outros = salvo?.outros || 0;
  let dadosProjeto = salvo?.dadosProjeto || {};
  let notas = salvo?.notas || {};
  let carregou = Boolean(salvo) || !projeto?.pacote || !projeto.gerados;
  let ocupado = false;
  const editor = elemento("section", "", "editor-python");
  editor.setAttribute("aria-label", "Bancada Python");

  const barra = elemento("div", "", "editor-barra");
  const abrir = elemento("label", "Abrir .py ou ZIP", "botao neutro editor-abrir");
  const arquivo = elemento("input");
  arquivo.type = "file";
  arquivo.accept = ".py,.zip";
  abrir.append(arquivo);
  const seletor = elemento("select");
  const lista = elemento("label", "Arquivo em edição", "campo editor-seletor");
  lista.append(seletor);
  const exportar = botao("Baixar arquivo");
  barra.append(lista, abrir, exportar);

  const grade = elemento("div", "", "editor-grade");
  const bloco = elemento("div", "", "editor-codigo");
  const nome = elemento("h2");
  const cabecalhoCodigo = elemento("header", "", "editor-cabecalho");
  const contagem = elemento("span", "", "editor-contagem");
  cabecalhoCodigo.append(nome, contagem);
  const texto = elemento("textarea");
  texto.setAttribute("aria-label", "Código Python");
  texto.spellcheck = false;
  texto.autocapitalize = "off";
  texto.autocomplete = "off";
  texto.wrap = "off";
  bloco.append(cabecalhoCodigo, texto);

  const consolePython = elemento("section", "", "editor-console");
  consolePython.append(elemento("h2", "Console"));
  const notasConversao = elemento("details", "", "editor-notas");
  notasConversao.hidden = true;
  consolePython.append(notasConversao);
  const resultado = elemento("div", "", "editor-saida");
  const informacao = elemento("p", "A saída de print, os erros e as figuras do Matplotlib aparecem aqui.");
  resultado.append(informacao);
  consolePython.append(resultado);
  grade.append(bloco, consolePython);

  const rodape = elemento("div", "", "editor-rodape");
  const termo = elemento("label", "", "editor-termo");
  const aceite = elemento("input");
  aceite.type = "checkbox";
  termo.append(aceite, document.createTextNode("Confio neste código. Ele roda com acesso aos arquivos do meu usuário."));
  const executar = botao("Executar arquivo", "botao");
  executar.setAttribute("aria-keyshortcuts", "Control+Enter");
  const mensagem = elemento("p", "", "status");
  mensagem.setAttribute("role", "status");
  rodape.append(termo, executar);
  editor.append(barra, grade, rodape, mensagem);
  pai.append(editor);

  function habilitar() {
    executar.disabled = ocupado || !aceite.checked;
    seletor.disabled = ocupado;
    arquivo.disabled = ocupado;
    exportar.disabled = ocupado;
    texto.readOnly = ocupado;
  }

  function refletirEdicao() {
    arquivos[atual] = texto.value;
    const linhas = texto.value.split("\n").length;
    contagem.textContent = linhas === 1 ? "1 linha" : linhas + " linhas";
  }

  function irParaLinha(numero) {
    const linhas = texto.value.split("\n");
    const inicio = linhas.slice(0, numero - 1).reduce((total, linha) => total + linha.length + 1, 0);
    const fim = inicio + (linhas[numero - 1] || "").length;
    texto.focus();
    texto.setSelectionRange(inicio, fim);
    const altura = parseFloat(getComputedStyle(texto).lineHeight) || 20;
    texto.scrollTop = Math.max(0, (numero - 4) * altura);
  }

  function mostrarNotas() {
    const nota = notas[atual];
    const total = nota ? nota.acoes.length + nota.pendencias.length + nota.avisos.length : 0;
    notasConversao.hidden = !total;
    if (!total) return;
    const pedidos = nota.acoes.length + nota.pendencias.length;
    const resumo = elemento("summary", pedidos
      ? `Notas da conversão · ${pedidos} ${pedidos === 1 ? "ponto para conferir" : "pontos para conferir"}`
      : "Notas da conversão");
    const conteudo = [resumo, elemento("p", "Origem: " + nota.origens.join("; "), "editor-notas-origem")];
    if (pedidos) {
      const lista = elemento("ol", "", "editor-acoes");
      for (const acao of nota.acoes) {
        const item = elemento("li");
        const cabecalho = elemento("div", "", "editor-acao-cabecalho");
        cabecalho.append(elemento("strong", `Linha ${acao.linha}`));
        const ir = botao("Ir para a linha", "botao neutro compacto");
        ir.addEventListener("click", () => irParaLinha(acao.linha));
        cabecalho.append(ir);
        item.append(cabecalho, elemento("p", acao.descricao));
        if (acao.codigo) item.append(elemento("pre", acao.codigo));
        lista.append(item);
      }
      for (const pendencia of nota.pendencias) lista.append(elemento("li", pendencia, "pendencia"));
      conteudo.push(lista);
    }
    if (nota.avisos.length) {
      const extras = elemento("details", "", "editor-informacoes");
      extras.append(elemento("summary", `Outras informações (${nota.avisos.length})`));
      const lista = elemento("ul");
      for (const aviso of nota.avisos) lista.append(elemento("li", aviso));
      extras.append(lista);
      conteudo.push(extras);
    }
    notasConversao.replaceChildren(...conteudo);
    notasConversao.open = pedidos > 0;
  }

  function abrirCodigo() {
    nome.textContent = atual;
    texto.value = arquivos[atual];
    refletirEdicao();
    mostrarNotas();
  }

  function carregarArquivos(dados, preferido) {
    arquivos = Object.assign(Object.create(null), dados.arquivos);
    outros = dados.outros || 0;
    dadosProjeto = dados.dados || {};
    notas = dados.notas || {};
    const nomes = Object.keys(arquivos);
    atual = nomes.includes(preferido) ? preferido : nomes.find(caminho => !caminho.startsWith("_")) || nomes[0];
    // As bibliotecas de apoio (_operacoes_matlab.py...) ficam num grupo à parte: o código do projeto vem primeiro.
    const opcao = caminho => {
      const item = elemento("option", caminho);
      item.value = caminho;
      return item;
    };
    const apoio = nomes.filter(caminho => caminho.split("/").pop().startsWith("_"));
    const proprios = nomes.filter(caminho => !apoio.includes(caminho));
    const grupos = [];
    if (proprios.length) grupos.push(...proprios.map(opcao));
    if (apoio.length) {
      const grupo = elemento("optgroup");
      grupo.label = "Bibliotecas de apoio (equivalentes das funções MATLAB)";
      grupo.append(...apoio.map(opcao));
      grupos.push(grupo);
    }
    seletor.replaceChildren(...grupos);
    seletor.value = atual;
    aceite.checked = false;
    resultado.replaceChildren(informacao);
    abrirCodigo();
    const total = proprios.length === 1
      ? `${proprios[0]} aberto${apoio.length ? `, com ${apoio.length} biblioteca(s) de apoio` : ""}.`
      : `${proprios.length} fontes Python abertas${apoio.length ? `, com ${apoio.length} biblioteca(s) de apoio` : ""}.`;
    const extras = Object.keys(dadosProjeto);
    const textoExtras = extras.length
      ? ` ${extras.length === 1 ? "O arquivo" : "Os arquivos"} ${extras.join(", ")} ${extras.length === 1 ? "vai" : "vão"} junto na execução.`
      : "";
    status(mensagem, total + textoExtras + (dados.outros
      ? ` ${dados.outros} arquivo(s) ficaram de fora por tamanho ou nome. Use o projeto extraído no seu computador se o código depender deles.`
      : ""));
  }

  async function importar(conteudo, rotulo, preferido) {
    ocupado = true;
    habilitar();
    status(mensagem, "Abrindo as fontes Python…");
    try {
      const dados = await enviar("/api/editor/abrir", {
        method: "POST",
        body: conteudo,
        signal: controle.signal,
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Nome-Arquivo": encodeURIComponent(rotulo),
          "X-CntrlBench-Editor": "1",
        },
      });
      if (editor.isConnected) {
        carregarArquivos(dados, preferido);
        carregou = true;
      }
    } catch (erro) {
      if (erro.name !== "AbortError") status(mensagem, erro.message, true);
    } finally {
      ocupado = false;
      habilitar();
    }
  }

  async function rodar() {
    if (ocupado || !aceite.checked) return;
    ocupado = true;
    habilitar();
    resultado.replaceChildren(elemento("p", "Aguardando o processo receber e executar a fonte…"));
    status(mensagem, "Executando " + atual + "…");
    try {
      const dados = await enviar("/api/editor/executar", {
        method: "POST",
        body: JSON.stringify({principal: atual, arquivos, dados: dadosProjeto, confirmado: aceite.checked}),
        signal: controle.signal,
        headers: {"Content-Type": "application/json", "X-CntrlBench-Editor": "1"},
      });
      if (!editor.isConnected) return;
      resultado.replaceChildren();
      for (const [rotulo, conteudo] of [["Saída", dados.stdout], ["Mensagens do Python", dados.stderr]]) {
        if (conteudo) resultado.append(elemento("h3", rotulo), elemento("pre", conteudo));
      }
      for (const [indice, conteudo] of dados.figuras.entries()) {
        const figura = elemento("img");
        figura.src = "data:image/png;base64," + conteudo;
        figura.alt = "Gráfico " + (indice + 1) + " produzido pelo script";
        resultado.append(figura);
      }
      if (!resultado.childElementCount && dados.codigo_saida === 0) {
        resultado.append(elemento("p", "O arquivo terminou sem saída. Use print() para conferir um valor ou chame a função que deseja testar."));
      }
      const aviso = dados.expirou ? "Execução interrompida após 15 segundos."
        : dados.truncada ? "Execução atingiu o limite de saída do console."
        : dados.codigo_saida === 0 ? "Execução concluída."
        : "O Python encerrou com código " + dados.codigo_saida + ". Consulte o console.";
      status(mensagem, aviso, dados.codigo_saida !== 0 || dados.expirou || dados.truncada);
    } catch (erro) {
      if (erro.name !== "AbortError") {
        resultado.replaceChildren(informacao);
        status(mensagem, erro.message, true);
      }
    } finally {
      ocupado = false;
      habilitar();
    }
  }

  function guardarArquivo() {
    baixar(atual.split("/").pop(), new Blob([texto.value], {type: "text/x-python;charset=utf-8"}));
  }

  arquivo.addEventListener("change", () => {
    const item = arquivo.files[0];
    if (item) importar(item, item.name);
    arquivo.value = "";
  });
  seletor.addEventListener("change", () => {
    atual = seletor.value;
    abrirCodigo();
    resultado.replaceChildren(informacao);
    status(mensagem, "");
  });
  texto.addEventListener("input", refletirEdicao);
  aceite.addEventListener("change", habilitar);
  exportar.addEventListener("click", guardarArquivo);
  executar.addEventListener("click", rodar);
  texto.addEventListener("keydown", evento => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key === "Enter") {
      evento.preventDefault();
      rodar();
    }
  });
  carregarArquivos({arquivos, outros, dados: dadosProjeto, notas}, atual);
  habilitar();
  if (!carregou) {
    const bytes = Uint8Array.from(atob(projeto.pacote), c => c.charCodeAt(0));
    const principal = projeto.conversao.find(item => item.tipo === "script" && item.python)?.python;
    importar(bytes, "projeto-python.zip", principal);
  }
  return () => {
    if (carregou) rascunho = {projeto, arquivos, atual, outros, dadosProjeto, notas};
    controle.abort();
  };
}
