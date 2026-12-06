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

let sessao = null;
let ultimaConversao = null;

function preferirArquivo(nomes, relatorio, preferido) {
  if (nomes.includes(preferido)) return preferido;
  for (const tipo of ["script", "diagrama Simulink", "função"]) {
    const item = relatorio.find(fonte => fonte.tipo === tipo && nomes.includes(fonte.python));
    if (item) return item.python;
  }
  for (const nome of ["__main__.py", "main.py"]) {
    const caminho = nomes.find(fonte => fonte.split("/").at(-1) === nome);
    if (caminho) return caminho;
  }
  return nomes.find(caminho => !caminho.split("/").at(-1).startsWith("_")) || nomes[0];
}

export function montarEditor(pai, {projeto, preferido, elemento, botao, status, baixar, enviar}) {
  const controle = new AbortController();
  let aberto = sessao;
  let ocupado = false;
  const editor = elemento("section", "", "editor-python");
  editor.setAttribute("aria-label", "Bancada Python");

  const barra = elemento("div", "", "editor-barra");
  const info = elemento("div", "", "editor-projeto");
  const projetoNome = elemento("h2", "Projeto Python");
  const origem = elemento("p", "Abra um arquivo para começar.");
  info.append(projetoNome, origem);
  const acoes = elemento("div", "", "editor-acoes");
  const abrir = elemento("label", "Abrir .py ou ZIP", "botao neutro editor-abrir");
  const arquivo = elemento("input");
  arquivo.type = "file";
  arquivo.accept = ".py,.zip";
  abrir.append(arquivo);
  const exportar = botao("Baixar arquivo");
  const executar = botao("Executar arquivo", "botao");
  executar.title = "Executar arquivo (Ctrl+Enter)";
  executar.setAttribute("aria-keyshortcuts", "Control+Enter Meta+Enter");
  acoes.append(abrir, exportar, executar);
  barra.append(info, acoes);

  const opcoes = elemento("div", "", "editor-opcoes");
  const seletor = elemento("select");
  seletor.setAttribute("aria-label", "Arquivo em edição");
  const lista = elemento("label", "Arquivo em edição", "campo editor-seletor");
  lista.append(seletor);
  const termo = elemento("label", "", "editor-termo");
  const aceite = elemento("input");
  aceite.type = "checkbox";
  termo.append(aceite, document.createTextNode("Confio no código e autorizo a execução neste computador."));
  aceite.title = "O Python roda com as permissões do seu usuário.";
  opcoes.append(lista, termo);
  const mensagem = elemento("p", "", "status editor-mensagem");
  mensagem.setAttribute("role", "status");

  const grade = elemento("div", "", "editor-grade");
  const bloco = elemento("div", "", "editor-codigo");
  const nome = elemento("h2", "Código Python");
  const contagem = elemento("span", "", "editor-contagem");
  const cabecalhoCodigo = elemento("header", "", "editor-cabecalho");
  cabecalhoCodigo.append(nome, contagem);
  const fonte = elemento("div", "", "editor-fonte");
  const texto = elemento("textarea");
  texto.setAttribute("aria-label", "Código Python");
  texto.spellcheck = false;
  texto.autocapitalize = "off";
  texto.autocomplete = "off";
  texto.wrap = "soft";
  fonte.append(texto);
  bloco.append(cabecalhoCodigo, fonte);

  const consolePython = elemento("section", "", "editor-console");
  consolePython.setAttribute("aria-label", "Console Python");
  const cabecalhoConsole = elemento("header", "", "editor-console-topo");
  const rotuloConsole = elemento("h2", "Console");
  const estadoConsole = elemento("span", "", "editor-estado");
  estadoConsole.setAttribute("role", "status");
  cabecalhoConsole.append(rotuloConsole, estadoConsole);
  const notasConversao = elemento("details", "", "editor-notas");
  notasConversao.hidden = true;
  const resultado = elemento("div", "", "editor-saida");
  consolePython.append(cabecalhoConsole, notasConversao, resultado);
  grade.append(bloco, consolePython);
  editor.append(barra, opcoes, mensagem, grade);
  pai.append(editor);

  function habilitar() {
    executar.disabled = ocupado || !aberto || !aceite.checked;
    seletor.disabled = ocupado || !aberto;
    arquivo.disabled = ocupado;
    exportar.disabled = ocupado || !aberto;
    texto.readOnly = ocupado || !aberto;
    aceite.disabled = ocupado || !aberto;
  }

  function mostrarSaida() {
    resultado.replaceChildren();
    const ultima = aberto?.resultados.get(aberto.atual);
    if (!ultima) {
      estadoConsole.textContent = "Aguardando";
      resultado.append(elemento("p", "A saída, os erros e os gráficos deste arquivo aparecem aqui.", "editor-vazio"));
      return;
    }
    const {dados, revisao} = ultima;
    estadoConsole.textContent = dados.expirou ? "Tempo esgotado" : dados.truncada ? "Saída limitada"
      : dados.codigo_saida === 0 ? "Concluído" : "Erro de execução";
    estadoConsole.classList.toggle("erro", dados.codigo_saida !== 0 || dados.expirou || dados.truncada);
    if (revisao !== aberto.revisao) {
      resultado.append(elemento("p", "O projeto mudou desde esta execução.", "editor-anterior"));
    }
    if (dados.expirou) resultado.append(elemento("p", "A execução atingiu o limite de tempo."));
    else if (dados.truncada) resultado.append(elemento("p", "A execução atingiu o limite de saída do console."));
    if (dados.local) {
      const onde = dados.local;
      const ir = botao("Abrir " + onde.arquivo + " na linha " + onde.linha);
      ir.classList.add("editor-local");
      ir.addEventListener("click", () => mostrarLinha(onde.arquivo, onde.linha));
      resultado.append(ir);
    }
    for (const [rotulo, conteudo] of [["Saída", dados.stdout], ["Mensagens do Python", dados.stderr]]) {
      if (conteudo) resultado.append(elemento("h3", rotulo), elemento("pre", conteudo));
    }
    for (const [indice, conteudo] of dados.figuras.entries()) {
      const figura = elemento("img");
      figura.src = "data:image/png;base64," + conteudo;
      figura.alt = "Gráfico " + (indice + 1) + " produzido pelo arquivo";
      resultado.append(figura);
    }
    if (!resultado.childElementCount) {
      const modulo = aberto.relatorio.find(item => item.python === aberto.atual)?.tipo === "função";
      resultado.append(elemento("p", dados.codigo_saida !== 0 ? "O Python retornou o código " + dados.codigo_saida + "."
        : modulo ? "A função foi carregada. Chame-a com argumentos em um script para verificar o resultado."
          : "O arquivo terminou sem produzir saída. Use print() para conferir um valor.", "editor-vazio"));
    }
  }

  function atualizarFonte() {
    const codigo = texto.value;
    fonte.dataset.conteudo = codigo;
    const linhas = codigo.split("\n").length;
    contagem.textContent = linhas === 1 ? "1 linha" : linhas + " linhas";
  }

  function editarFonte() {
    if (aberto.arquivos[aberto.atual] !== texto.value) {
      const resultadoEraAtual = aberto.resultados.get(aberto.atual)?.revisao === aberto.revisao;
      aberto.arquivos[aberto.atual] = texto.value;
      aberto.revisao++;
      if (resultadoEraAtual) mostrarSaida();
    }
    atualizarFonte();
  }

  function mostrarNotas() {
    const nota = aberto.notas?.[aberto.atual];
    const total = nota ? nota.acoes.length + nota.pendencias.length + nota.avisos.length : 0;
    notasConversao.hidden = !total;
    if (!total) return;
    const pedidos = nota.acoes.length + nota.pendencias.length;
    const resumo = elemento("summary", pedidos
      ? `Notas da conversão · ${pedidos} ${pedidos === 1 ? "ponto para conferir" : "pontos para conferir"}`
      : "Notas da conversão");
    const conteudo = [resumo, elemento("p", "Origem: " + nota.origens.join(" · "), "editor-notas-origem")];
    if (pedidos) {
      const lista = elemento("ol", "", "editor-acoes-revisao");
      for (const acao of nota.acoes) {
        const item = elemento("li");
        const cabecalho = elemento("div", "", "editor-acao-cabecalho");
        cabecalho.append(elemento("strong", `Linha ${acao.linha}`));
        const ir = botao("Ir para a linha", "botao neutro compacto");
        ir.addEventListener("click", () => mostrarLinha(aberto.atual, acao.linha));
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

  function mostrarArquivo() {
    const item = aberto.relatorio.find(entrada => entrada.python === aberto.atual);
    nome.textContent = aberto.atual;
    texto.value = aberto.arquivos[aberto.atual];
    if (item) nome.title = item.origem;
    else nome.removeAttribute("title");
    seletor.value = aberto.atual;
    atualizarFonte();
    estadoConsole.classList.remove("erro");
    mostrarNotas();
    mostrarSaida();
  }

  function mostrarLinha(caminho, numero) {
    if (ocupado || !Object.hasOwn(aberto.arquivos, caminho)) return;
    aberto.atual = caminho;
    mostrarArquivo();
    const linhas = texto.value.split("\n");
    const anteriores = linhas.slice(0, numero - 1).join("\n");
    const inicio = numero > 1 ? anteriores.length + 1 : 0;
    const trecho = linhas[numero - 1] || "";
    texto.focus({preventScroll:true});
    texto.setSelectionRange(inicio, inicio + trecho.length);
    const marcador = elemento("span", "", "editor-marcador");
    marcador.setAttribute("aria-hidden", "true");
    marcador.append(document.createTextNode(texto.value.slice(0, inicio)));
    const alvo = elemento("span", trecho || " ");
    marcador.append(alvo);
    fonte.append(marcador);
    const posicao = alvo.getBoundingClientRect().top + window.scrollY - window.innerHeight * .38;
    marcador.remove();
    window.scrollTo({top:Math.max(0,posicao)});
  }

  function preencherProjeto() {
    const nomes = Object.keys(aberto.arquivos);
    projetoNome.textContent = aberto.nome;
    origem.textContent = nomes.length === 1 ? "1 arquivo Python" : nomes.length + " arquivos Python";
    const opcaoPara = caminho => {
      const opcao = elemento("option", caminho);
      opcao.value = caminho;
      return opcao;
    };
    const apoio = nomes.filter(caminho => caminho.split("/").at(-1).startsWith("_"));
    seletor.replaceChildren(...nomes.filter(caminho => !apoio.includes(caminho)).map(opcaoPara));
    if (apoio.length) {
      const grupo = elemento("optgroup");
      grupo.label = "Bibliotecas de apoio";
      grupo.append(...apoio.map(opcaoPara));
      seletor.append(grupo);
    }
    mostrarArquivo();
    const inclui = Object.keys(aberto.dados || {}).length;
    const avisos = [];
    if (inclui) avisos.push(inclui === 1 ? "1 arquivo de dados disponível na execução." : inclui + " arquivos de dados disponíveis na execução.");
    if (aberto.outros) avisos.push(aberto.outros + " arquivo(s) de dados ficaram no ZIP original por tamanho ou nome.");
    status(mensagem, avisos.join(" "));
  }

  async function importar(conteudo, rotulo, convertido = null) {
    ocupado = true;
    habilitar();
    status(mensagem, "Abrindo " + rotulo + "…");
    try {
      const dados = await enviar("/api/editor/abrir", {
        method: "POST", body: conteudo, signal: controle.signal,
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Nome-Arquivo": encodeURIComponent(rotulo),
          "X-CntrlBench-Editor": "1",
        },
      });
      if (!editor.isConnected) return;
      const arquivos = Object.assign(Object.create(null), dados.arquivos);
      const relatorio = convertido?.conversao || [];
      aberto = {
        vinculo: convertido, nome: convertido ? "Projeto convertido" : rotulo,
        arquivos, outros: dados.outros, dados: dados.dados || {}, notas: dados.notas || {}, relatorio, resultados: new Map(), revisao: 0,
        atual: preferirArquivo(Object.keys(arquivos), relatorio, convertido ? preferido : null),
      };
      sessao = aberto;
      if (convertido) ultimaConversao = convertido;
      aceite.checked = false;
      preencherProjeto();
    } catch (erro) {
      if (erro.name !== "AbortError") {
        status(mensagem, "Falha ao abrir " + rotulo + ". " + erro.message, true);
      }
    } finally {
      ocupado = false;
      habilitar();
    }
  }

  async function rodar() {
    if (ocupado || !aceite.checked || !aberto) return;
    const atual = aberto.atual;
    ocupado = true;
    habilitar();
    estadoConsole.classList.remove("erro");
    estadoConsole.textContent = "Executando";
    resultado.replaceChildren(elemento("p", "Executando " + atual + "…"));
    try {
      const dados = await enviar("/api/editor/executar", {
        method: "POST",
        body: JSON.stringify({principal: atual, arquivos: aberto.arquivos, dados: aberto.dados, confirmado: true}),
        signal: controle.signal,
        headers: {"Content-Type": "application/json", "X-CntrlBench-Editor": "1"},
      });
      if (!editor.isConnected) return;
      aberto.resultados.set(atual, {dados, revisao: aberto.revisao});
      mostrarSaida();
    } catch (erro) {
      if (erro.name !== "AbortError") {
        estadoConsole.textContent = "Falha no editor";
        estadoConsole.classList.add("erro");
        resultado.replaceChildren(elemento("p", erro.message));
      }
    } finally {
      ocupado = false;
      habilitar();
    }
  }

  arquivo.addEventListener("change", () => {
    const item = arquivo.files[0];
    if (item) importar(item, item.name);
    arquivo.value = "";
  });
  seletor.addEventListener("change", () => {
    aberto.atual = seletor.value;
    mostrarArquivo();
  });
  texto.addEventListener("input", editarFonte);
  aceite.addEventListener("change", habilitar);
  exportar.addEventListener("click", () =>
    baixar(aberto.atual.split("/").at(-1), new Blob([texto.value], {type: "text/x-python;charset=utf-8"})));
  executar.addEventListener("click", rodar);
  texto.addEventListener("keydown", evento => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key === "Enter") {
      evento.preventDefault();
      rodar();
    } else if (!texto.readOnly && evento.key === "Enter" && !evento.isComposing
      && !evento.ctrlKey && !evento.metaKey && !evento.shiftKey && !evento.altKey) {
      const trecho = texto.value.slice(0, texto.selectionStart).split("\n").at(-1);
      const recuo = trecho.match(/^[ \t]*/)[0] + (trecho.trimEnd().endsWith(":") ? "    " : "");
      if (recuo) {
        evento.preventDefault();
        texto.setRangeText("\n" + recuo, texto.selectionStart, texto.selectionEnd, "end");
        editarFonte();
      }
    }
  });

  const abrirConversao = projeto?.pacote && projeto.gerados && aberto?.vinculo !== projeto
    && (!aberto || projeto !== ultimaConversao || preferido);
  if (abrirConversao) {
    if (aberto) preencherProjeto();
    else mostrarSaida();
    importar(Uint8Array.from(atob(projeto.pacote), c => c.charCodeAt(0)), "projeto-python.zip", projeto);
  } else {
    if (!aberto) {
      aberto = {vinculo: null, nome: "Exemplo da toolbox", arquivos: {"exemplo.py": EXEMPLO},
        outros: 0, relatorio: [], resultados: new Map(), revisao: 0, atual: "exemplo.py"};
      sessao = aberto;
    }
    if (aberto.vinculo === projeto && Object.hasOwn(aberto.arquivos, preferido)) aberto.atual = preferido;
    preencherProjeto();
    habilitar();
  }
  return () => controle.abort();
}
