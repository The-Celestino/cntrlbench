import {montarProjetoEstados, montarOtimizacaoEstacionaria} from "./projeto-estados.js";
import {ferramentas,grupos} from "./ferramentas.js";
import {montarGraficos,formatarMedida} from "./grafico.js";
import {montarMaker} from "./diagramas.js";
import {estudosControle,montarEstudo} from "./estudos-controle.js";
import {desenhoSinal,icone} from "./visuais.js";
import {montarEditor} from "./editor-python.js";
import {montarRestricoes} from "./restricoes.js";
import {montarAdaptativoPiloto} from "./adaptativo-piloto.js";
import {montarInferencialFlash} from "./inferencial-flash.js";
import {montarInferencial} from "./inferencial.js";
import {montarAntecipacao} from "./antecipacao.js";
import {montarLqr} from "./lqr.js";
import {montarMpc} from "./mpc.js";
import {montarRazao} from "./razao.js";
import {montarFaixaDividida} from "./faixa-dividida.js";
import {montarTempoMorto} from "./tempo-morto.js";
import {montarSeletivo} from "./seletivo.js";
import {montarCascata} from "./cascata.js";
import {montarMultivariavel} from "./multivariavel.js";
import {fundamentacao} from "./fundamentacao.js";

const area = document.querySelector("#conteudo");
const lateral = document.querySelector("#navegacao");
const menu = document.querySelector("#mostrar-menu");
const atalhos = document.querySelector("#atalhos");
const telaEstreita = matchMedia("(max-width:720px)");
const site = "https://the-celestino.github.io/cntrlbench/";
const assuntos = {
  cascata:"cascata", controle_razao:"razao", faixa_dividida:"faixa-dividida", feedforward:"feedforward",
  smith:"tempo-morto", seletivo:"seletivo", restricoes:"override", inferencial:"inferencial", adaptativo:"adaptativo",
  polos:"alocacao-polos", observador:"observadores", otimizacao_estacionaria:"otimizacao", lqr:"lqr", lqi:"servomecanismo",
  mpc:"mpc-visao-geral", multivariavel:"multivariavel",
};
const cadernosIntegrados = {
  multivariavel:"multivariavel", inferencial:"inferencial", adaptativo:"adaptativo",
  polos:"projeto-estados", observador:"projeto-estados",
  otimizacao_estacionaria:"otimizacao-estacionaria",
};
const operacoes = {
  tf:["control.tf", "Cria uma função de transferência com coeficientes em potências decrescentes. O apoio acomoda as matrizes e vetores que o MATLAB aceita."],
  ss:["control.ss", "Monta o sistema de espaço de estados a partir de A, B, C e D."],
  step:["control.step_response", "Calcula a resposta ao degrau. Quando o script omite o vetor de tempo, a biblioteca escolhe a malha temporal."],
  plot_step:["control.step_response e Matplotlib", "Calcula a resposta ao degrau e desenha as curvas quando a chamada MATLAB não captura a saída."],
  tfdata:["control.tf", "Extrai numerador e denominador. O formato de vetor requer um canal SISO. Confira a entrada e a saída indicadas no relatório."],
  ssdata:["control.ssdata", "Retorna matrizes de estado conforme as saídas pedidas no MATLAB."],
  c2d:["control.c2d", "Discretiza o modelo com retenção de ordem zero para o período informado."],
  place:["control.place", "Calcula o ganho de realimentação para os polos desejados."],
  lqr:["control.lqr", "Calcula o ganho ótimo e, quando solicitados, a solução de Riccati e os polos."],
  dlqr:["control.dlqr", "Calcula o regulador quadrático para o sistema discreto."],
  ode45:["scipy.integrate.solve_ivp", "Integra a EDO com RK45. Compare soluções nos mesmos instantes e com tolerâncias explícitas."],
  indice:["NumPy", "Converte índices MATLAB, que começam em 1, e aplica a ordem por colunas quando o índice é linear."],
  bloco:["NumPy", "Monta matrizes e concatena os blocos nas linhas e colunas do literal MATLAB."],
  multiplicar:["NumPy", "Aplica multiplicação matricial para matrizes e escala quando um operando é escalar."],
  transpor:["NumPy", "Aplica transposição simples ou conjugada conforme o operador MATLAB de origem."],
};
let ultimoProjeto = null;
let arquivoParaEditor = null;
let posicaoAntesDoMenu = 0;
let desmontar = () => {};

function elemento(tag, texto, classe) {
  const no = document.createElement(tag);
  if (texto) no.textContent = texto;
  if (classe) no.className = classe;
  return no;
}

function link(texto,endereco,classe) {
  const no = elemento("a",texto,classe);
  no.href=endereco;
  return no;
}

function botao(texto,classe="botao neutro") {
  const no=elemento("button",texto,classe);
  no.type="button";
  return no;
}

function status(no,texto,erro=false) {
  no.textContent=texto;
  no.classList.toggle("erro",erro);
}

function baixar(nome,blob) {
  const endereco=URL.createObjectURL(blob);
  const ancora=link("",endereco);
  ancora.download=nome;
  ancora.click();
  setTimeout(()=>URL.revokeObjectURL(endereco),1000);
}

function tokenCSV(valor) {
  const texto=String(valor ?? "");
  return /[",\n\r]/.test(texto) ? `"${texto.replaceAll('"','""')}"` : texto;
}

function exportarCSV(dados) {
  const linhas=[[dados.eixo || `Tempo (${dados.unidade_tempo || "s"})`, ...dados.series.map(s =>
    s.unidade ? `${s.nome} (${s.unidade})` : s.nome)]];
  dados.tempo.forEach((valor,i)=>linhas.push([valor,...dados.series.map(s=>s.valores[i])]));
  const csv=linhas.map(linha=>linha.map(tokenCSV).join(",")).join("\r\n");
  baixar("simulacao.csv",new Blob(["\uFEFF",csv,"\r\n"],{type:"text/csv;charset=utf-8"}));
}

async function enviar(rota,configuracao) {
  const resposta=await fetch(rota,configuracao);
  const resultado=await resposta.json();
  if(!resposta.ok) throw new Error(resultado.erro || "A operação não foi concluída.");
  return resultado;
}

function topo(titulo,detalhe,rota) {
  const no=elemento("header","","cabecalho-pagina");
  const texto=elemento("div");
  const grupo=grupos.find(([,itens])=>itens.includes(rota));
  if(grupo) {
    const trilha=elemento("p",grupo[0],"trilha-local");
    trilha.prepend(icone(rota));
    texto.append(trilha);
  }
  texto.append(elemento("h1",titulo),elemento("p",detalhe));
  no.append(texto);
  if(ferramentas[rota]?.campos) no.append(desenhoSinal(rota));
  area.append(no);
}

function hospedarLaboratorio(montar) {
  const bancada = elemento("div");
  area.append(bancada);
  return montar(bancada);
}

function inicio() {
  const abertura = elemento("section", "", "bancada-abertura");
  const texto = elemento("div");
  texto.append(
    elemento("h1", "Bancada de controle"),
    elemento("p", "Converta um projeto MATLAB, teste o código Python ou investigue a resposta das suas malhas de controle.")
  );
  const acoes = elemento("div","","acoes");
  acoes.append(link("Converter projeto", "#conversor", "botao"), link("Abrir Python", "#editor", "botao neutro"));
  texto.append(acoes);
  abertura.append(texto, desenhoSinal("mpc"));
  area.append(abertura);

  const tarefas = elemento("section","","tarefas");
  tarefas.append(elemento("h2","Por onde começar"));
  const caminhos = elemento("div","","caminhos");
  for(const [id,nome,descricao] of [
    ["cascata","Comparar malhas","Veja como uma malha interna reage a uma perturbação."],
    ["identificacao","Estimar um modelo","Ajuste o ganho e a constante de tempo a partir das medições."],
    ["maker","Desenhar um diagrama","Monte a malha e exporte o desenho."],
  ]) {
    const caminho = link("",`#${id}`,"caminho");
    caminho.append(icone(id),elemento("strong",nome),elemento("span",descricao),icone("seta"));
    caminhos.append(caminho);
  }
  tarefas.append(caminhos);
  area.append(tarefas);

  const catalogo = elemento("div", "", "catalogo");
  for (const [nome, itens] of grupos.slice(1)) {
    const secao = elemento("section", "", "indice");
    const lista = elemento("ul");
    for (const id of itens) {
      const dados = ferramentas[id];
      const linha = elemento("li");
      const ferramenta = link(dados.nome, `#${id}`);
      ferramenta.prepend(icone(id));
      linha.append(ferramenta);
      lista.append(linha);
    }
    secao.append(elemento("h2", nome), lista);
    catalogo.append(secao);
  }
  area.append(catalogo);
  const estudo = elemento("section", "", "continuar-estudo");
  estudo.append(elemento("h2", "Biblioteca e notebooks"),
    elemento("p", "Consulte os modelos, confira de onde vêm os parâmetros e refaça os ensaios célula por célula."),
    link("Abrir a biblioteca", site + "assuntos/"), link("Ver os notebooks", site + "notebooks.html"),
    link("Ver plantas e diagramas de origem", site + "plantas.html"));
  area.append(estudo);
}

function continuarEstudo(rota) {
  const slug = assuntos[rota];
  const identificacao = rota === "identificacao";
  if (!slug && !identificacao) return;
  const secao = elemento("section", "", "continuar-estudo");
  secao.append(elemento("h2", "Continuar o estudo"));
  const paginaEstudo = identificacao ? site + "plantas.html#identificacao" : site + "assuntos/" + slug + ".html";
  const caderno = cadernosIntegrados[rota] || (rota === "mpc" ? "mpc-integrado" : slug);
  secao.append(link("Ler o estudo na biblioteca", paginaEstudo),
    link("Abrir o notebook", site + "notebooks.html#notebook-" + (identificacao ? "identificacao-sistemas" : caderno)));
  if (rota === "lqi") {
    secao.append(link("Notebook do circuito RLC e do tanque aquecido", site + "downloads/notebooks/servomecanismo.ipynb"));
  }
  if (cadernosIntegrados[rota]) {
    const arquivo = link("Baixar notebook incluído", "/notebooks/" + caderno + ".ipynb");
    arquivo.download = caderno + ".ipynb";
    secao.append(arquivo);
  }
  if (rota === "mpc") {
    const estudoCsth = link("Baixar estudo MPC do tanque piloto", "/notebooks/mpc-csth.ipynb");
    estudoCsth.download = "mpc-csth.ipynb";
    secao.append(estudoCsth);
  }
  if (!identificacao) secao.append(link("Referências do assunto", paginaEstudo + "#fontes"));
  area.append(secao);
}

function explicarOperacoes(codigo, apoio) {
  const nomes = [...new Set(Array.from(codigo.matchAll(/\b_matlab\.([a-z][a-z0-9_]*)\s*\(/gi), m => m[1]))];
  if (!nomes.length) return null;
  const painel = elemento("details", "", "conversor-operacoes");
  painel.append(elemento("summary", "Como estas operações foram convertidas"),
    elemento("p", "Escolha uma operação para ver a biblioteca usada e a função que acompanha o seu arquivo."));
  const campo = elemento("label", "Operação no Python", "campo");
  const seletor = elemento("select");
  for (const nome of nomes) seletor.add(new Option("_matlab." + nome, nome));
  campo.append(seletor);
  const descricao = elemento("p");
  const trecho = elemento("pre");
  const funcoes = new Map((apoio || "").split(/(?=^def [a-z_][a-z0-9_]*\()/m)
    .filter(texto => texto.startsWith("def "))
    .map(texto => [texto.slice(4, texto.indexOf("(")), texto.trimEnd()]));
  function mostrar() {
    const nome = seletor.value;
    const operacao = Object.hasOwn(operacoes, nome) ? operacoes[nome] : null;
    descricao.textContent = operacao ? operacao.join(" — ")
      : "Função de apoio do CntrlBench. Consulte a implementação e as chamadas no arquivo gerado.";
    trecho.textContent = funcoes.get(nome) || "";
    trecho.hidden = !trecho.textContent;
  }
  seletor.addEventListener("change", mostrar);
  painel.append(campo, descricao, trecho);
  mostrar();
  return painel;
}

function listarDados(registros,colunas) {
  const quadro=elemento("div","","tabela");
  const tabela=elemento("table");
  const cab=elemento("thead"), rotulos=elemento("tr"), corpo=elemento("tbody");
  for(const [rotulo] of colunas){
    const celula=elemento("th",rotulo);
    celula.scope="col";
    rotulos.append(celula);
  }
  cab.append(rotulos);
  for(const item of registros) {
    const linha=elemento("tr");
    for(const [,conteudo] of colunas) {
      const celula=elemento("td");
      const valor=conteudo(item);
      if(valor instanceof Node) celula.append(valor); else celula.textContent=valor;
      linha.append(celula);
    }
    corpo.append(linha);
  }
  tabela.append(cab,corpo);
  quadro.append(tabela);
  if(registros.length<10) return quadro;
  const caixa=elemento("div","","filtro");
  const campo=elemento("label","Filtrar nesta tabela","campo");
  const busca=elemento("input");
  busca.type="search";
  busca.placeholder="Arquivo, tipo, estado ou motivo";
  const exibir=elemento("p","","subtitulo");
  const linhas=Array.from(corpo.rows);
  const normalizar=(texto)=>texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");
  const textos=linhas.map(linha=>normalizar(linha.textContent));
  function filtrar() {
    const consulta=normalizar(busca.value.trim());
    let encontrados=0;
    linhas.forEach((linha,i)=>{
      linha.hidden=!(consulta==="" || textos[i].includes(consulta));
      if(!linha.hidden) encontrados++;
    });
    exibir.textContent=`${encontrados} de ${linhas.length} registros`;
  }
  busca.addEventListener("input",filtrar);
  campo.append(busca);
  caixa.append(campo,exibir,quadro);
  filtrar();
  return caixa;
}

function estado(texto) {
  const classe=texto.toLowerCase().includes("bloqueado") ? " bloqueado"
    : ["Parcial", "Vazio"].includes(texto) || texto.toLowerCase().includes("pendente") ? " pendente" : "";
  return elemento("span",texto,`estado${classe}`);
}

function diagnosticoInventario(item) {
  const no=elemento("div",item.motivo,"inventario-diagnostico");
  if(item.proximo_passo) {
    const acao=elemento("p");
    acao.append(elemento("strong","Próximo passo"), document.createTextNode(" · " + item.proximo_passo));
    no.append(acao);
  }
  if(!item.detalhes?.formato) return no;
  const dados=item.detalhes;
  const grupo=elemento("details");
  grupo.append(elemento("summary",`${dados.formato || "Modelo"} · ${dados.blocos_catalogados ?? 0} bloco(s)`));
  const lista=elemento("ul");
  for(const [tipo,quantidade] of Object.entries(dados.tipos_de_bloco || {})) {
    lista.append(elemento("li",`${tipo}: ${quantidade}`));
  }
  for(const referencia of dados.referencias_declaradas || []) {
    lista.append(elemento("li",`${referencia.campo}: ${referencia.valor}`));
  }
  grupo.append(lista);
  no.append(grupo);
  return no;
}

let conversaoRecente = null;
let arquivoDoInventario = null;

function montarConversor() {
  const codigoExemplo = "% Resposta ao degrau de uma planta de primeira ordem\nnum = [2];\nden = [3, 1];\nplanta = tf(num, den);\nstep(planta);";
  const exemplo = new File([codigoExemplo + "\n"], "resposta_degrau.m", {type: "text/plain"});
  const limite = 32 * 1024 * 1024;
  const limitePrevia = 16 * 1024;
  const controle = new AbortController();
  const bancada = elemento("div", "", "conversor-bancada");
  const titulo = elemento("header", "", "conversor-titulo");
  titulo.append(elemento("h1", "Converter MATLAB para Python"),
    elemento("p", "Importe o projeto, confira o código gerado e resolva as pendências por arquivo."));

  const painel = elemento("section", "", "conversor-entrada");
  const destino = elemento("div", "", "conversor-destino");
  const formulario = elemento("form");
  const campo = elemento("div", "", "conversor-soltar");
  const escolher = botao("Selecionar arquivo", "botao neutro");
  const arquivo = elemento("input");
  arquivo.type = "file";
  arquivo.accept = ".m,.zip,.rar,.slx,.mdl,.mlx";
  arquivo.hidden = true;
  arquivo.setAttribute("aria-label", "Arquivo MATLAB ou pacote do projeto");
  const nome = elemento("strong", "Arraste o arquivo aqui", "conversor-arquivo");
  const descricao = elemento("span", "MATLAB, Simulink, ZIP ou RAR · até 32 MiB");
  campo.append(icone("inventario"), nome, descricao, escolher, arquivo);

  const executar = botao("Converter arquivo", "botao");
  executar.type = "submit";
  executar.disabled = true;
  const mensagem = elemento("p", "", "status");
  mensagem.setAttribute("role", "status");
  formulario.append(campo, executar, mensagem);
  painel.append(elemento("h2", "Projeto de origem"), formulario);
  bancada.append(painel, destino);
  area.append(titulo, bancada);

  let selecionado = null;
  let ocupado = false;

  function painelCodigo(rotulo, trecho, cortado = false, primeiraLinha = 1) {
    const bloco = elemento("figure", "", "conversor-codigo");
    const linhas = trecho.split("\n");
    const visiveis = linhas.slice(0, 24);
    bloco.append(elemento("figcaption", rotulo),
      elemento("pre", visiveis.map((linha, i) => String(i + primeiraLinha).padStart(2) + "  " + linha).join("\n")));
    if (cortado || linhas.length > visiveis.length) {
      bloco.append(elemento("p", "Prévia do início do arquivo. Consulte o código completo no editor ou no ZIP."));
    }
    return bloco;
  }

  function mostrarExemplo() {
    const faixa = elemento("div", "", "conversor-detector");
    const cabecalho = elemento("div", "", "conversor-resultado-cabecalho");
    const texto = elemento("div");
    texto.append(elemento("h2", "Experimente com uma malha"),
      elemento("p", "Veja como o conversor traduz uma função de transferência e sua resposta ao degrau."));
    const testar = botao("Converter exemplo", "botao neutro");
    testar.addEventListener("click", () => {
      if (selecionar(exemplo)) processar(exemplo);
    });
    cabecalho.append(texto, testar);
    faixa.append(cabecalho, painelCodigo(exemplo.name, codigoExemplo));
    destino.replaceChildren(faixa);
  }

  function selecionar(item) {
    if (ocupado || !item) return false;
    if (!item.size || item.size > limite) {
      selecionado = null;
      executar.disabled = true;
      nome.textContent = "Selecione outro arquivo";
      descricao.textContent = "MATLAB, Simulink, ZIP ou RAR · até 32 MiB";
      status(mensagem, !item.size ? "O arquivo está vazio." : "O arquivo passa de 32 MiB.", true);
      return false;
    }
    selecionado = item;
    nome.textContent = item.name;
    descricao.textContent = `${new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 1}).format(item.size / 1024)} KiB • pronto para converter`;
    escolher.textContent = "Trocar arquivo";
    executar.disabled = false;
    status(mensagem, "");
    return true;
  }

  function faixaResultado(sessao) {
    const {dados, item, pacote, origem} = sessao;
    const detalhe = elemento("div", "", "conversor-detector");
    const cabecalho = elemento("header", "", "conversor-resultado-cabecalho");
    const rotulo = elemento("div");
    const h2 = elemento("h2", "Resultado da conversão");
    h2.tabIndex = -1;
    rotulo.append(h2, elemento("p", item.name));
    const opcoes = elemento("div", "", "conversor-acoes");
    const exportar = botao(dados.gerados ? "Baixar projeto ZIP" : "Baixar relatório");
    exportar.addEventListener("click", () => baixar(dados.gerados ? "projeto-python.zip" : "relatorio-conversao.zip", pacote));
    opcoes.append(exportar);
    cabecalho.append(rotulo, opcoes);
    detalhe.append(cabecalho);

    const registros = dados.conversao;
    const gerados = registros.filter(item => item.python);
    const avisos = gerados.filter(item => item.avisos?.length || item.pendencias?.length);
    const bloqueados = registros.length - gerados.length;
    const resumo = elemento("dl", "", "conversor-resumo");
    for (const [rotulo, valor] of [["Arquivos Python", dados.gerados], ["Fontes com avisos", avisos.length], ["Fontes bloqueadas", bloqueados]]) {
      const medida = elemento("div");
      medida.append(elemento("dt", rotulo), elemento("dd", String(valor)));
      resumo.append(medida);
    }
    detalhe.append(resumo);

    if (registros.length) {
      const controleArquivo = elemento("label", "Arquivo para revisar", "campo conversor-seletor");
      const seletor = elemento("select");
      seletor.setAttribute("aria-label", "Arquivo para revisar");
      registros.forEach((item, i) => seletor.add(new Option(item.origem + (item.python ? "" : " (bloqueado)"), String(i))));
      controleArquivo.append(seletor);
      const auditoria = elemento("div", "", "conversor-auditoria");
      const editor = link("Abrir no Editor Python", "#editor", "botao");
      opcoes.prepend(editor);
      let abertura = 0;

      async function mostrarArquivo() {
        const ficha = registros[Number(seletor.value)];
        const atual = ++abertura;
        sessao.atual = Number(seletor.value);
        const nomePy = ficha.python;
        editor.hidden = !nomePy;
        editor.onclick = () => { arquivoParaEditor = nomePy; };
        const barra = elemento("div", "", "conversor-arquivo-linha");
        barra.append(elemento("span", ficha.tipo), estado(ficha.estado));
        auditoria.replaceChildren(barra);
        if (ficha.avisos?.length || ficha.pendencias?.length || ficha.dependencias?.length) {
          const diagnostico = elemento("details", "", "conversor-diagnostico");
          const ocorrencias = elemento("ul");
          for (const pendencia of ficha.pendencias || []) {
            const linha = pendencia.linha ? `Linha ${pendencia.linha}. ` : "";
            ocorrencias.append(elemento("li", linha + pendencia.motivo));
          }
          for (const aviso of ficha.avisos || []) ocorrencias.append(elemento("li", aviso));
          for (const dependencia of ficha.dependencias || []) {
            const ocorrencia = elemento("li", "Dependência encontrada ");
            ocorrencia.append(elemento("code", dependencia));
            ocorrencias.append(ocorrencia);
          }
          diagnostico.append(elemento("summary", "Diagnóstico e dependências"), ocorrencias);
          diagnostico.open = !nomePy || Boolean(ficha.avisos?.length || ficha.pendencias?.length);
          auditoria.append(diagnostico);
        }
        if (!nomePy) return;
        const indicar = elemento("p", "Carregando a prévia do Python…", "subtitulo conversor-nota");
        indicar.setAttribute("role", "status");
        auditoria.append(indicar);

        if (!sessao.previa) {
          sessao.previa = enviar("/api/editor/abrir", {
            method: "POST", body: pacote, signal: controle.signal,
            headers: {"Content-Type": "application/octet-stream", "X-Nome-Arquivo": "projeto-python.zip", "X-CntrlBench-Editor": "1"},
          }).then(({arquivos}) => arquivos).catch(erro => {
            if (erro.name === "AbortError") sessao.previa = null;
            return null;
          });
        }
        const arquivos = await sessao.previa;
        if (!bancada.isConnected || atual !== abertura || !auditoria.isConnected) return;
        if (arquivos && Object.hasOwn(arquivos, nomePy)) {
          const mostrarOrigem = origem && ficha.origem === item.name;
          const codigos = elemento("div", "", "conversor-par-codigo");
          const primeiraLinha = ficha.linhas?.[0] ?? 1;
          const codigo = ficha.linhas ? arquivos[nomePy].split("\n").slice(primeiraLinha - 1, ficha.linhas[1]).join("\n") : arquivos[nomePy];
          if (mostrarOrigem) codigos.append(painelCodigo(`${ficha.origem} • MATLAB`, origem, item.size > limitePrevia));
          codigos.append(painelCodigo(nomePy + " • Python", codigo, false, primeiraLinha));
          indicar.replaceWith(codigos);
          const operacoesNoArquivo = explicarOperacoes(codigo, arquivos["_operacoes_matlab.py"]);
          if (operacoesNoArquivo) auditoria.append(operacoesNoArquivo);
          if (ficha.tipo === "diagrama Simulink") auditoria.append(elemento("p",
            "O script carrega o diagrama que acompanha o ZIP, prepara as variáveis e integra os blocos reconhecidos com SciPy. Os sinais exportados correspondem aos blocos To Workspace.",
            "subtitulo conversor-nota"));
        } else indicar.textContent = "A prévia não está disponível para este projeto. O ZIP contém os arquivos gerados.";
        const verificacao = elemento("section", "", "conversor-verificacao");
        verificacao.append(elemento("h3", "Como conferir o resultado"),
          elemento("p", "O Python gerado passou pela verificação de sintaxe. Abra no Editor Python, execute com as entradas originais e compare valores, unidades e instantes de amostragem com uma referência do MATLAB ou do Simulink. A execução no editor registra o resultado em Python."),
          link("Ver modelos e exemplos de verificação", site + "plantas.html"));
        auditoria.append(verificacao);
      }

      const principal = gerados.find(item => item.tipo === "script") || gerados[0] || registros[0];
      seletor.value = String(sessao.atual ?? registros.indexOf(principal));
      seletor.addEventListener("change", mostrarArquivo);
      detalhe.append(controleArquivo, auditoria);
      destino.replaceChildren(detalhe);
      mostrarArquivo();
    } else {
      detalhe.append(elemento("p", "Nenhuma fonte disponível para tradução. Consulte o inventário para verificar os arquivos reconhecidos.", "conversor-nota"));
      destino.replaceChildren(detalhe);
    }

    const inventario = elemento("details", "", "conversor-inventario");
    inventario.append(elemento("summary", `Inventário dos arquivos (${dados.inventario.length})`));
    inventario.addEventListener("toggle", () => {
      if (!inventario.open || inventario.childNodes.length > 1) return;
      inventario.append(dados.inventario.length ? listarDados(dados.inventario, [
        ["Arquivo", item => item.caminho], ["Tipo", item => item.tipo],
        ["Estado", item => estado(item.estado)], ["Motivo", diagnosticoInventario],
      ]) : elemento("p", "Nenhum arquivo no pacote."));
    });
    destino.append(inventario);
    return h2;
  }

  async function processar(item) {
    if (!item || ocupado) return;
    ocupado = true;
    executar.disabled = escolher.disabled = true;
    status(mensagem, "Analisando o projeto e gerando o Python…");
    destino.replaceChildren(elemento("p", "Processando " + item.name + "…", "conversor-processo"));
    try {
      const leituraOrigem = item.name.toLowerCase().endsWith(".m") ? item.slice(0, limitePrevia).text().catch(() => null) : null;
      const dados = await enviar("/api/conversor", {
        method: "POST", body: item, signal: controle.signal,
        headers: {"Content-Type": "application/octet-stream", "X-Nome-Arquivo": encodeURIComponent(item.name)},
      });
      const origem = await leituraOrigem;
      if (!bancada.isConnected) return;
      const bytes = Uint8Array.from(atob(dados.pacote), c => c.charCodeAt(0));
      const pacote = new Blob([bytes], {type: "application/zip"});
      ultimoProjeto = dados.gerados ? dados : null;
      conversaoRecente = {dados, item, pacote, origem};
      const h2 = faixaResultado(conversaoRecente);
      status(mensagem, `Conversão concluída. ${dados.gerados} ${dados.gerados === 1 ? "arquivo gerado" : "arquivos gerados"}.`);
      h2.focus();
    } catch (erro) {
      if (erro.name !== "AbortError") {
        status(mensagem, erro.message, true);
        if (conversaoRecente?.item === item) faixaResultado(conversaoRecente);
        else mostrarExemplo();
      }
    } finally {
      ocupado = false;
      executar.disabled = !selecionado;
      escolher.disabled = false;
    }
  }

  escolher.addEventListener("click", () => arquivo.click());
  arquivo.addEventListener("change", () => {
    selecionar(arquivo.files[0]);
    arquivo.value = "";
  });
  campo.addEventListener("dragover", evento => {
    if (!evento.dataTransfer.types.includes("Files")) return;
    evento.preventDefault();
    campo.classList.toggle("recebendo", !ocupado);
  });
  campo.addEventListener("dragleave", evento => {
    if (!campo.contains(evento.relatedTarget)) campo.classList.remove("recebendo");
  });
  campo.addEventListener("drop", evento => {
    evento.preventDefault();
    campo.classList.remove("recebendo");
    if (ocupado) return;
    if (evento.dataTransfer.files.length === 1) selecionar(evento.dataTransfer.files[0]);
    else status(mensagem, "Reúna os arquivos do projeto em um único ZIP.", true);
  });
  formulario.addEventListener("submit", evento => {
    evento.preventDefault();
    processar(selecionado);
  });

  if (arquivoDoInventario) {
    const item = arquivoDoInventario;
    arquivoDoInventario = null;
    selecionar(item);
    if (conversaoRecente?.item === item) faixaResultado(conversaoRecente);
    else destino.append(elemento("p", "O arquivo do inventário está selecionado. Clique em “Converter arquivo” para gerar o relatório.", "conversor-nota"));
  } else if (conversaoRecente) {
    selecionar(conversaoRecente.item);
    faixaResultado(conversaoRecente);
  } else mostrarExemplo();
  return () => controle.abort();
}

function mostrarInventario(saida, inventario, arquivo) {
  const fontes = inventario.filter(item => item.estado === "Identificado" && item.tipo.startsWith("Código MATLAB"));
  const modelos = inventario.filter(item => item.tipo === "Modelo Simulink" && item.detalhes?.formato);
  const estadosComAviso = new Set(["Bloqueado", "Parcial", "Cobertura pendente", "Vazio"]);
  const pendencias = inventario.filter(item => estadosComAviso.has(item.estado));
  const catalogados = inventario.filter(item => !estadosComAviso.has(item.estado));
  const painel = elemento("section", "", "painel inventario-resultado");
  const titulo = elemento("h2", "Resultado do inventário");
  titulo.tabIndex = -1;
  const cabecalho = elemento("header", "", "conversor-resultado-cabecalho");
  const rotulo = elemento("div");
  rotulo.append(titulo, elemento("p", arquivo.name));
  cabecalho.append(rotulo);
  if (fontes.length || modelos.length) {
    const abrir = botao("Abrir este projeto no conversor");
    abrir.addEventListener("click", () => {
      arquivoDoInventario = arquivo;
      location.hash = "conversor";
    });
    cabecalho.append(abrir);
  }
  const resumo = elemento("dl", "", "conversor-resumo");
  for (const [rotulo, total] of [
    ["Fontes .m identificadas", fontes.length], ["Modelos lidos", modelos.length], ["Avisos para revisar", pendencias.length],
  ]) {
    const medida = elemento("div");
    medida.append(elemento("dt", rotulo), elemento("dd", String(total)));
    resumo.append(medida);
  }
  painel.append(cabecalho, resumo);
  const orientacao = fontes.length || modelos.length
    ? "A conversão tenta traduzir as fontes e os modelos reconhecidos. Consulte o relatório para conferir a cobertura."
    : "Para converter, inclua uma fonte .m ou um modelo Simulink que possa ser lido.";
  painel.append(elemento("p", orientacao, "conversor-nota"));

  const colunas = [
    ["Arquivo", item => item.caminho], ["Tipo", item => item.tipo],
    ["Estado", item => estado(item.estado)], ["Diagnóstico e próximo passo", diagnosticoInventario],
  ];
  if (pendencias.length) {
    painel.append(elemento("h3", "O que precisa de atenção"), listarDados(pendencias, colunas));
  }
  if (catalogados.length) {
    const lista = elemento("details", "", "inventario-catalogados");
    lista.append(elemento("summary", `Arquivos catalogados (${catalogados.length})`));
    if (!pendencias.length) {
      lista.open = true;
      lista.append(listarDados(catalogados, colunas));
    }
    lista.addEventListener("toggle", () => {
      if (lista.open && lista.childElementCount === 1) lista.append(listarDados(catalogados, colunas));
    });
    painel.append(lista);
  }
  saida.replaceChildren(painel);
  titulo.focus();
}

function projeto(id) {
  if (id === "conversor") return montarConversor();
  const painel=elemento("section","","painel arquivo-painel");
  const form=elemento("form");
  const campo=elemento("label","","campo arquivo-campo");
  campo.append(icone("inventario"),elemento("strong", "Arquivo do projeto"));
  const arquivo=elemento("input");
  arquivo.type="file"; arquivo.required=true;
  campo.append(arquivo,elemento("small","Arquivos MATLAB, modelos Simulink ou pacotes ZIP/RAR de até 32 MiB."));
  const nomeArquivo=elemento("span","","arquivo-escolhido");
  nomeArquivo.setAttribute("role","status");
  campo.append(nomeArquivo);
  const acoes=elemento("div","","acoes");
  const executar=botao("Inventariar","botao");
  executar.type="submit";
  acoes.append(executar);
  const mensagem=elemento("p","","status");
  mensagem.setAttribute("role","status");
  form.append(campo,acoes,mensagem);
  painel.append(form);
  const saida=elemento("div");
  const entrada=elemento("div","","projeto-entrada");
  entrada.append(painel);
  const guia=elemento("aside","","projeto-guia");
  guia.append(elemento("h2","O que o inventário mostra"));
  const passos=elemento("ul");
  for(const passo of [
    "Arquivos encontrados, inclusive dentro de pacotes aninhados.",
    "Fontes MATLAB, modelos Simulink e referências declaradas nos modelos.",
    "Problemas de leitura e o próximo passo para cada aviso.",
  ]) passos.append(elemento("li",passo));
  guia.append(passos);
  entrada.append(guia);
  area.append(entrada,saida);
  const controle=new AbortController();
  function atualizarArquivo() {
    saida.replaceChildren();
    status(nomeArquivo, arquivo.files[0]?.name || "");
    status(mensagem, "");
  }
  arquivo.addEventListener("change", atualizarArquivo);
  campo.addEventListener("dragover",evento=>{
    if(!evento.dataTransfer.types.includes("Files")) return;
    evento.preventDefault();
    campo.classList.toggle("recebendo", !executar.disabled);
  });
  campo.addEventListener("dragleave",()=>campo.classList.remove("recebendo"));
  campo.addEventListener("drop",evento=>{
    evento.preventDefault();
    campo.classList.remove("recebendo");
    if (executar.disabled) return;
    if(evento.dataTransfer.files.length!==1) {
      status(mensagem,"Para enviar vários arquivos, coloque todos em um único ZIP.",true);
      return;
    }
    arquivo.files=evento.dataTransfer.files;
    atualizarArquivo();
  });

  form.addEventListener("submit",async evento=>{
    evento.preventDefault();
    const item=arquivo.files[0];
    if(!item || executar.disabled) return;
    if(!item.size) {
      status(mensagem,"O arquivo está vazio. Selecione uma cópia com conteúdo.",true);
      return;
    }
    if(item.size>32*1024*1024) {
      status(mensagem,"O arquivo excede o limite de 32 MiB.",true);
      return;
    }
    saida.replaceChildren();
    executar.disabled=arquivo.disabled=true;
    status(mensagem,"Lendo o arquivo neste computador…");
    try {
      const dados=await enviar(`/api/${id}`,{
        method:"POST",body:item,signal:controle.signal,
        headers:{"Content-Type":"application/octet-stream","X-Nome-Arquivo":encodeURIComponent(item.name)},
      });
      if(!painel.isConnected) return;
      const inventario=dados.inventario;
      mostrarInventario(saida, inventario, item);
      status(mensagem,"Leitura concluída.");
    } catch(erro) {
      if(erro.name!=="AbortError") status(mensagem,erro.message,true);
    } finally {
      executar.disabled=arquivo.disabled=false;
    }
  });
  return ()=>controle.abort();
}

function simulacao(id,dados,reproduzir=false) {
  const painel=elemento("section","","painel");
  const form=elemento("form");
  const campos=elemento("div","","linhas");
  const entradas=new Map();
  let modo = "original";
  const seletor = dados.comparacao ? elemento("select") : null;
  function prepararCampos() {
    campos.replaceChildren();
    entradas.clear();
    const grupos=new Map();
    for(const campo of modo === "comparacao" ? dados.comparacao : dados.campos){
      const label=elemento("label",campo.nome,"campo");
      const entrada=elemento("input");
      entrada.type="number"; entrada.required=true;
      entrada.min=campo.minimo; entrada.max=campo.maximo;
      entrada.step=campo.passo; entrada.value=campo.inicial;
      entradas.set(campo.id,entrada);
      label.append(entrada);
      if (id !== "lqi") { campos.append(label); continue; }
      const nome = modo === "comparacao" ? "Referências e perturbações"
        : campo.id.startsWith("peso_") ? "Pesos da sintonia"
        : campo.id.includes("resistencia") ? "Parâmetros do circuito"
        : "Referência e duração";
      if (!grupos.has(nome)) {
        const grupo=elemento("fieldset","","sl-grupo");
        grupo.append(elemento("legend",nome));
        grupos.set(nome,grupo);
        campos.append(grupo);
      }
      grupos.get(nome).append(label);
    }
  }
  prepararCampos();
  const titulo=elemento("h2","Parâmetros do ensaio");
  const acoes=elemento("div","","acoes");
  const executar=botao("Simular","botao");
  executar.type="submit";
  acoes.append(executar);
  const secundario = dados.link ? link(...dados.link,"botao neutro") : null;
  if (secundario) acoes.append(secundario);
  const mensagem=elemento("p","","status");
  mensagem.setAttribute("role","status");
  if (seletor) {
    for (const [valor, texto] of [
      ["original", "Circuito RLC"], ["comparacao", "Tanque aquecido: plantas linear e não linear"],
    ]) {
      const opcao = elemento("option", texto);
      opcao.value = valor;
      seletor.append(opcao);
    }
    const escolha = elemento("label", "Escolher ensaio", "campo");
    escolha.append(seletor);
    form.append(escolha);
  }
  if (id === "lqi") {
    const restaurar = botao("Restaurar exemplo");
    restaurar.addEventListener("click", () => {
      prepararCampos();
      form.requestSubmit(executar);
    });
    acoes.append(restaurar);
    form.append(elemento("p", "No circuito RLC, o controlador é calculado para a resistência de projeto. O fator da resistência real altera a planta simulada. A matriz Q pondera corrente, tensão e integral do erro. R pondera a tensão aplicada.", "subtitulo"));
    seletor.addEventListener("change", () => {
      form.querySelector(".subtitulo").hidden = seletor.value !== "original";
    });
  }
  form.append(campos,acoes,mensagem);
  painel.append(titulo,form);
  const saida=elemento("section","","resultado");
  saida.append(
    icone(id),
    elemento("h2","Resultados"),
    elemento("p","Execute o ensaio para visualizar curvas e métricas.","subtitulo")
  );
  painel.classList.add("parametros");
  const bancada=elemento("div","","simulacao");
  if (id === "lqi") bancada.classList.add("cb-lateral");
  bancada.append(painel,saida);
  area.append(bancada);
  let fecharGraficos=()=>{};
  const controle=new AbortController();
  seletor?.addEventListener("change", () => {
    modo = seletor.value;
    prepararCampos();
    if (secundario) secundario.hidden = modo === "comparacao";
    fecharGraficos();
    fecharGraficos = () => {};
    saida.classList.remove("calculado");
    saida.replaceChildren(elemento("h2", "Resultados"), elemento("p", "Execute o ensaio para atualizar as curvas.", "subtitulo"));
    status(mensagem, "");
  });

  form.addEventListener("submit",async evento=>{
    evento.preventDefault();
    if(executar.disabled) return;
    executar.disabled=true;
    if (seletor) seletor.disabled = true;
    status(mensagem,"Simulando…");
    try{
      const parametros=Object.fromEntries(Array.from(entradas,([id,campo])=>[id,campo.valueAsNumber]));
      const resposta=await enviar("/api/simular",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ferramenta:id,modo,parametros}),signal:controle.signal,
      });
      if(!painel.isConnected) return;
      fecharGraficos();
      saida.replaceChildren(elemento("h2",resposta.titulo),elemento("p",resposta.resumo));
      saida.classList.add("calculado");
      const metricas=elemento("div","","medidas");
      for(const metrica of resposta.metricas){
        const quadro=elemento("div","","medida");
        const valor=`${formatarMedida(metrica.valor)}${metrica.unidade ? " "+metrica.unidade : ""}`;
        quadro.append(elemento("b",valor),elemento("span",metrica.nome));
        metricas.append(quadro);
      }
      saida.append(metricas);
      const acoesSaida=elemento("div","","acoes");
      const csv=botao("Baixar CSV");
      const json=botao("Baixar ensaio JSON");
      csv.addEventListener("click",()=>exportarCSV(resposta));
      json.addEventListener("click",()=>baixar("ensaio.json",new Blob([
        JSON.stringify({ferramenta:id,modo,parametros,...resposta},null,2)
      ],{type:"application/json"})));
      acoesSaida.append(csv,json);
      saida.append(acoesSaida);
      const graficos=elemento("div");
      saida.append(graficos,elemento("p",resposta.explicacao,"subtitulo"));
      fecharGraficos=montarGraficos(graficos,resposta,reproduzir,id==="lqi");
      if (id === "lqi") saida.append(fundamentacao(id,modo,resposta.projeto_lqi));
      status(mensagem,"Simulação concluída.");
    } catch(erro) {
      if(erro.name!=="AbortError") status(mensagem,erro.message,true);
    } finally {
      executar.disabled=false;
      if (seletor) seletor.disabled = false;
    }
  });
  if (id === "lqi") form.requestSubmit(executar);
  return ()=>{controle.abort(); fecharGraficos();};
}

function guia() {
  topo("Guia da disciplina","Use as ferramentas para documentar o método, testar hipóteses e interpretar seus resultados.");
  const corpo=elemento("div","","guia");
  const secoes=[
    ["Controle de processos","Comece comparando uma perturbação em cascata e feedforward. Depois avalie o que muda quando o processo tem tempo morto ou dois atuadores.",[
      ["Cascata","#cascata"],["Controle de razão","#controle_razao"],["Feedforward","#feedforward"],["Preditor de Smith","#smith"],["Faixa dividida","#faixa_dividida"],["Controle seletivo","#seletivo"]]],
    ["Controle moderno","Declare o modelo, a origem dos estados e o parâmetro de sintonia. Compare a ação de controle junto à resposta, especialmente quando houver limites.",[
      ["Alocação de polos","#polos"],["Observador","#observador"],["LQR","#lqr"],["LQI","#lqi"],["MPC no tanque aquecido","#mpc"]]],
    ["Reprodutibilidade","Registre equações, unidades, parâmetros e condições iniciais. Exporte o CSV e o JSON do ensaio. Nos casos traduzidos, cite o arquivo original e associe as tolerâncias a sinais de referência que possam ser conferidos.",[
      ["Roteiros da ENGF96","https://the-celestino.github.io/cntrlbench/assuntos/"],["Guia de instalação e cobertura","/guia.txt"],["Maker de diagramas","#maker"]]],
  ];
  for(const [titulo,texto,links] of secoes){
    const painel=elemento("section","","painel");
    const lista=elemento("ul");
    for(const [rotulo,route] of links){
      const li=elemento("li"); li.append(link(rotulo,route)); lista.append(li);
    }
    painel.append(elemento("h2",titulo),elemento("p",texto),lista);
    corpo.append(painel);
  }
  area.append(corpo);
}

function fecharMenu(restaurar = false) {
  const estavaAberta = lateral.classList.contains("aberta");
  lateral.classList.remove("aberta");
  atualizarMenu();
  if(restaurar && estavaAberta) window.scrollTo(0,posicaoAntesDoMenu);
}

function ajustarAncoragem() {
  const alturaTopo = menu.closest("header").offsetHeight;
  const cabe = atalhos.offsetHeight + alturaTopo < window.innerHeight;
  lateral.toggleAttribute("data-ancorada",!telaEstreita.matches && cabe);
}

function ajustarGrupos() {
  const todos = !telaEstreita.matches && document.body.classList.contains("lateral-recolhida");
  const ativo = atalhos.querySelector('a[aria-current="page"]')?.closest("details") || atalhos.querySelector("details");
  for(const grupo of atalhos.querySelectorAll("details")) grupo.open = todos || grupo === ativo;
}


function atualizarMenu() {
  const aberto = telaEstreita.matches ? lateral.classList.contains("aberta") : !document.body.classList.contains("lateral-recolhida");
  const nome = aberto ? (telaEstreita.matches ? "Fechar navegação" : "Recolher navegação") : "Abrir navegação";
  menu.setAttribute("aria-expanded",String(aberto));
  menu.setAttribute("aria-label",nome);
  menu.title=nome;
}

function navegar() {
  desmontar();
  desmontar=()=>{};
  const pedido=location.hash.slice(1);
  const rota=pedido==="razao"||pedido==="limite_cruzado" ? "controle_razao" : pedido==="controle_faixa" ? "faixa_dividida" : Object.hasOwn(ferramentas,pedido) || pedido==="guia" ? pedido : "inicio";
  area.replaceChildren();
  area.dataset.pagina=rota;
  fecharMenu();
  atalhos.querySelectorAll("a").forEach(a=>{
    if(a.hash===`#${rota}`) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });
  ajustarGrupos();
  if(rota==="inicio") inicio();
  else if(rota==="guia") guia();
  else {
    const dados=ferramentas[rota];
    if(rota!=="conversor") topo(dados.nome,dados.detalhe,rota);
    if(dados.tipo==="arquivo") desmontar=projeto(rota);
    else if(dados.tipo==="editor") {
      desmontar=montarEditor(area,{
        projeto:ultimoProjeto,preferido:arquivoParaEditor,elemento,link,botao,status,baixar,enviar,
      });
      arquivoParaEditor=null;
    }
    else if(dados.tipo==="projeto_estados") desmontar=hospedarLaboratorio(bancada=>montarProjetoEstados(bancada,rota==="observador"?"observador":"regulador",true));
    else if(dados.tipo==="otimizacao_estacionaria") desmontar=hospedarLaboratorio(bancada=>montarOtimizacaoEstacionaria(bancada,true));
    else if(dados.tipo==="restricoes") desmontar=hospedarLaboratorio(montarRestricoes);
    else if(dados.tipo==="adaptativo_piloto") desmontar=hospedarLaboratorio(montarAdaptativoPiloto);
    else if(dados.tipo==="inferencial") desmontar=hospedarLaboratorio(montarInferencialFlash);
    else if(dados.tipo==="antecipacao") desmontar=montarAntecipacao(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/feedforward.html#laboratorio-antecipacao",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-feedforward",
    });
    else if(dados.tipo==="lqr") desmontar=montarLqr(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/lqr.html#laboratorio-lqr",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-lqr",
    });
    else if(dados.tipo==="mpc") desmontar=montarMpc(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/mpc-visao-geral.html#laboratorio-mpc",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-mpc-visao-geral",
    });
    else if(dados.tipo==="razao") desmontar=montarRazao(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/razao.html#laboratorio-razao",
    });
    else if(dados.tipo==="tempo_morto") desmontar=montarTempoMorto(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/tempo-morto.html#laboratorio-tempo-morto",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-tempo-morto",
    });
    else if(dados.tipo==="multivariavel") desmontar=montarMultivariavel(area);
    else if(dados.tipo==="cascata") desmontar=montarCascata(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/cascata.html#laboratorio-cascata",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-cascata",
    });
    else if(dados.tipo==="seletivo") desmontar=montarSeletivo(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/seletivo.html#laboratorio-seletivo",
      endereco_notebook:"https://the-celestino.github.io/cntrlbench/notebooks.html#notebook-seletivo",
    });
    else if(dados.tipo==="maker") {
      const oficina=elemento("section");
      area.append(oficina);
      montarMaker(oficina);
    }
    else if(Object.hasOwn(estudosControle,rota)) {
      desmontar=montarEstudo(area,estudosControle[rota],{
        elemento,link,simular:()=>simulacao(rota,dados,true),
      });
      if(rota==="faixa_dividida") {
        // Exemplo 1 do notebook (antes na aba "Controle split-range"), entre o ensaio de referência e a interpretação.
        const exemplo=elemento("section","","exemplo-faixa-dividida");
        exemplo.append(elemento("h2","Exemplo 1 com dois aquecedores","titulo-etapa"));
        area.insertBefore(exemplo,area.querySelector(".estudo-rodape"));
        const fecharEstudo=desmontar;
        const fecharExemplo=montarFaixaDividida(exemplo,{
          endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/faixa-dividida.html#laboratorio-faixa-dividida",
        });
        desmontar=()=>{ fecharExemplo(); if(typeof fecharEstudo==="function") fecharEstudo(); };
      }
    } else desmontar=simulacao(rota,dados,rota==="lqi");
    const teoria=rota==="lqi" ? null : fundamentacao(rota);
    if (teoria) area.append(teoria);
    continuarEstudo(rota);
  }
  document.title=rota==="inicio" ? "CntrlBench — Ferramentas para Controle"
    : `${ferramentas[rota]?.nome || "Guia da disciplina"} | CntrlBench`;
  window.scrollTo(0,0);
}

function atalho(id,nome) {
  const ancora=link("", `#${id}`, "atalho-local");
  ancora.title=nome;
  ancora.setAttribute("aria-label",nome);
  ancora.append(icone(id),elemento("span",nome));
  return ancora;
}

atalhos.append(atalho("inicio","Visão geral"));
for(const [nome,itens] of grupos){
  const grupo=elemento("details","","nav-grupo");
  const titulo=elemento("summary",nome);
  titulo.addEventListener("click",()=>{
    if(grupo.open) return;
    for(const outro of atalhos.querySelectorAll("details[open]")) outro.open=false;
  });
  grupo.append(titulo);
  for(const id of itens) grupo.append(atalho(id,ferramentas[id].nome));
  atalhos.append(grupo);
}
menu.append(icone("menu"));
menu.addEventListener("click",()=>{
  if(telaEstreita.matches) {
    if(lateral.classList.contains("aberta")) fecharMenu(true);
    else {
      posicaoAntesDoMenu=window.scrollY;
      lateral.classList.add("aberta");
      window.scrollTo(0,0);
    }
  } else {
    const recolhida=document.body.classList.toggle("lateral-recolhida");
    ajustarGrupos();
    try { localStorage.setItem("cntrlbench-nav-recolhida",String(recolhida)); } catch {}
  }
  atualizarMenu();
});
try {
  document.body.classList.toggle("lateral-recolhida",localStorage.getItem("cntrlbench-nav-recolhida")==="true");
} catch {}
telaEstreita.addEventListener("change",()=>{
  fecharMenu();
  ajustarGrupos();
  ajustarAncoragem();
});
new ResizeObserver(ajustarAncoragem).observe(atalhos);
window.addEventListener("resize",ajustarAncoragem);
lateral.addEventListener("click", evento => {
  const ancora = evento.target.closest("a");
  if (ancora && lateral.classList.contains("aberta")) {
    const mesmaRota = ancora.getAttribute("aria-current")==="page";
    fecharMenu(mesmaRota);
    if(mesmaRota) menu.focus();
  }
});
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && lateral.classList.contains("aberta")) {
    fecharMenu(true);
    menu.focus();
  }
});
document.querySelector(".pular").addEventListener("click",evento=>{
  evento.preventDefault();
  area.focus();
});
window.addEventListener("hashchange",()=>{navegar(); area.focus({preventScroll:true});});
navegar();
