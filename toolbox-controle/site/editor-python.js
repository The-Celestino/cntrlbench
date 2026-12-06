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

  function abrirCodigo() {
    nome.textContent = atual;
    texto.value = arquivos[atual];
    refletirEdicao();
  }

  function carregarArquivos(dados, preferido) {
    arquivos = Object.assign(Object.create(null), dados.arquivos);
    outros = dados.outros || 0;
    const nomes = Object.keys(arquivos);
    atual = nomes.includes(preferido) ? preferido : nomes.find(caminho => !caminho.startsWith("_")) || nomes[0];
    seletor.replaceChildren(...nomes.map(caminho => {
      const opcao = elemento("option", caminho);
      opcao.value = caminho;
      return opcao;
    }));
    seletor.value = atual;
    aceite.checked = false;
    resultado.replaceChildren(informacao);
    abrirCodigo();
    const total = nomes.length === 1 ? "1 fonte Python aberta." : nomes.length + " fontes Python abertas.";
    status(mensagem, total + (dados.outros
      ? " Arquivos que não são Python ficam no ZIP original. Use o projeto extraído no seu computador se o código depender deles."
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
        body: JSON.stringify({principal: atual, arquivos, confirmado: aceite.checked}),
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
  carregarArquivos({arquivos, outros}, atual);
  habilitar();
  if (!carregou) {
    const bytes = Uint8Array.from(atob(projeto.pacote), c => c.charCodeAt(0));
    const principal = projeto.conversao.find(item => item.tipo === "script" && item.python)?.python;
    importar(bytes, "projeto-python.zip", principal);
  }
  return () => {
    if (carregou) rascunho = {projeto, arquivos, atual, outros};
    controle.abort();
  };
}
