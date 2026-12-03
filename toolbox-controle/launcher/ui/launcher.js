"use strict";

const $ = (seletor) => document.querySelector(seletor);
const reduzirMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;

let api = null;
let info = null;
let ultimaLinha = 0;
let estadoAnterior = null;
let toolboxAberta = false;
let acaoEmCurso = false;
let erroFixo = null;

const TEXTOS = {
  parado: ["Servidor parado", "A Toolbox abre depois que o servidor local responder."],
  iniciando: ["Iniciando o servidor", "Carregando as bibliotecas de cálculo. Na primeira vez pode levar alguns segundos."],
  ativo: ["Servidor ativo", ""],
  externo: ["Usando uma Toolbox já aberta", "Ela foi iniciada fora do launcher, então o console não mostra a saída dela."],
  erro: ["O servidor parou", ""],
};

function pywebviewPronto() {
  return new Promise((resolver) => {
    if (window.pywebview && window.pywebview.api) return resolver(window.pywebview.api);
    window.addEventListener("pywebviewready", () => resolver(window.pywebview.api), { once: true });
  });
}

/* ------------------------------------------------------------ navegação */
function mostrarVista(nome) {
  document.querySelectorAll(".aba").forEach((aba) => {
    if (aba.dataset.vista === nome) aba.setAttribute("aria-current", "page");
    else aba.removeAttribute("aria-current");
  });
  document.querySelectorAll(".vista").forEach((vista) => {
    vista.hidden = vista.id !== `vista-${nome}`;
  });
  if (nome === "console") {
    $("#alerta-console").hidden = true;
    rolarConsoleParaFim(true);
  }
}

document.querySelectorAll(".aba").forEach((aba) => {
  aba.addEventListener("click", () => mostrarVista(aba.dataset.vista));
});

/* ------------------------------------------- indicador de malha (degrau) */
function respostaAoDegrau() {
  const zeta = 0.32;
  const wd = Math.sqrt(1 - zeta * zeta);
  const base = 33;
  const amplitude = 22;
  const inicio = 14;
  let caminho = `M0 ${base}H${inicio}`;
  for (let i = 0; i <= 90; i += 1) {
    const t = (i / 90) * 17;
    const y = 1 - Math.exp(-zeta * t) * (Math.cos(wd * t) + (zeta / wd) * Math.sin(wd * t));
    const x = inicio + (i / 90) * (168 - inicio);
    caminho += `L${x.toFixed(1)} ${(base - amplitude * y).toFixed(1)}`;
  }
  return caminho;
}
const CAMINHO_RESPOSTA = respostaAoDegrau();
const CAMINHO_PLANO = "M0 33H168";

function desenharMalha(estado) {
  const traco = $("#malha-resposta");
  const subiu = ["iniciando", "ativo", "externo"].includes(estado);
  const jaSubia = ["iniciando", "ativo", "externo"].includes(estadoAnterior);
  traco.setAttribute("d", subiu ? CAMINHO_RESPOSTA : CAMINHO_PLANO);
  if (subiu && !jaSubia && !reduzirMovimento && traco.getTotalLength) {
    const comprimento = traco.getTotalLength();
    traco.style.strokeDasharray = `${comprimento}`;
    traco.animate(
      [{ strokeDashoffset: comprimento }, { strokeDashoffset: 0 }],
      { duration: estado === "iniciando" ? 1600 : 900, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" },
    );
  }
}

/* ------------------------------------------------------------- estado */
function aplicarEstado(servidor) {
  const estado = servidor.estado;
  const [titulo, detalhePadrao] = TEXTOS[estado] || TEXTOS.parado;
  let detalhe = detalhePadrao;
  if (estado === "ativo") detalhe = `Toolbox em 127.0.0.1:${servidor.porta}`;
  if (estado === "erro") detalhe = `${servidor.mensagem}. Veja o Console para os detalhes.`;

  if (estado !== estadoAnterior) {
    $(".malha").dataset.estado = estado;
    $("#lampada").dataset.estado = estado;
    desenharMalha(estado);
    estadoAnterior = estado;
  }
  if (estado === "iniciando" || estado === "ativo" || estado === "externo") erroFixo = null;
  if (erroFixo) {
    $("#estado-titulo").textContent = "Não foi possível abrir a Toolbox";
    $("#estado-detalhe").textContent = erroFixo;
    $(".malha").dataset.estado = "erro";
  } else if (!acaoEmCurso || estado !== "parado") {
    $("#estado-titulo").textContent = titulo;
    $("#estado-detalhe").textContent = detalhe;
    $(".malha").dataset.estado = estado;
  }
  $("#rodape-estado").textContent = estado === "ativo" || estado === "externo"
    ? `${titulo} em 127.0.0.1:${servidor.porta}` : titulo;

  const ativo = estado === "ativo" || estado === "externo";
  const iniciar = $("#iniciar");
  iniciar.disabled = estado === "iniciando" || acaoEmCurso;
  if (estado === "iniciando" || (acaoEmCurso && !ativo)) iniciar.textContent = "Iniciando…";
  else iniciar.textContent = ativo ? "Abrir Toolbox" : "Iniciar Toolbox";
  $("#navegador").disabled = estado === "iniciando" || acaoEmCurso;
  $("#parar").disabled = !ativo;
  $("#reiniciar").disabled = estado === "iniciando" || estado === "externo";
}

async function acompanhar() {
  try {
    const resposta = await api.estado(ultimaLinha);
    toolboxAberta = resposta.toolbox_aberta;
    aplicarEstado(resposta.servidor);
    if (resposta.linhas.length) adicionarLinhas(resposta.linhas);
  } catch (erro) {
    console.error(erro);
  }
  setTimeout(acompanhar, 450);
}

/* ------------------------------------------------------------- console */
const consoleEl = $("#console");

function pertoDoFim() {
  return consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight < 40;
}

function rolarConsoleParaFim(forcar = false) {
  if (forcar || pertoDoFim()) consoleEl.scrollTop = consoleEl.scrollHeight;
}

function adicionarLinhas(linhas) {
  const manterNoFim = pertoDoFim();
  const fragmento = document.createDocumentFragment();
  for (const linha of linhas) {
    const no = document.createElement("div");
    no.className = `linha ${linha.tipo}`;
    const hora = document.createElement("time");
    hora.textContent = linha.t;
    const texto = document.createElement("span");
    texto.textContent = linha.texto;
    no.append(hora, texto);
    fragmento.append(no);
    ultimaLinha = Math.max(ultimaLinha, linha.n);
    if (linha.tipo === "erro" && $("#vista-console").hidden) $("#alerta-console").hidden = false;
  }
  $("#console-vazio").hidden = true;
  consoleEl.append(fragmento);
  const excesso = consoleEl.querySelectorAll(".linha").length - 3000;
  for (let i = 0; i < excesso; i += 1) consoleEl.querySelector(".linha").remove();
  if (manterNoFim) rolarConsoleParaFim(true);
}

$("#mostrar-http").addEventListener("change", (evento) => {
  consoleEl.classList.toggle("com-http", evento.target.checked);
  rolarConsoleParaFim(true);
});

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = texto;
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

$("#copiar").addEventListener("click", async (evento) => {
  const comHttp = consoleEl.classList.contains("com-http");
  const linhas = [...consoleEl.querySelectorAll(".linha")]
    .filter((linha) => comHttp || !linha.classList.contains("http"))
    .map((linha) => `${linha.firstChild.textContent} ${linha.lastChild.textContent}`);
  const botao = evento.currentTarget;
  const ok = await copiarTexto(linhas.join("\n"));
  botao.textContent = ok ? "Copiado" : "Não foi possível copiar";
  setTimeout(() => { botao.textContent = "Copiar"; }, 1600);
});

$("#limpar").addEventListener("click", async () => {
  await api.limpar_console();
  consoleEl.querySelectorAll(".linha").forEach((linha) => linha.remove());
  $("#console-vazio").hidden = false;
});

$("#reiniciar").addEventListener("click", async () => {
  acaoEmCurso = true;
  erroFixo = null;
  const resultado = await api.reiniciar();
  acaoEmCurso = false;
  if (!resultado.ok) mostrarErroNoPalco(resultado.erro);
});

$("#parar").addEventListener("click", async () => {
  await api.parar();
});

/* ------------------------------------------------------- abrir a Toolbox */
function mostrarErroNoPalco(mensagem) {
  erroFixo = mensagem;
  $("#estado-titulo").textContent = "Não foi possível abrir a Toolbox";
  $("#estado-detalhe").textContent = mensagem;
  $(".malha").dataset.estado = "erro";
}

async function abrirToolbox(destino = null, noNavegador = false) {
  if (acaoEmCurso) return;
  acaoEmCurso = true;
  erroFixo = null;
  $("#iniciar").disabled = true;
  if (!["ativo", "externo"].includes(estadoAnterior)) $("#iniciar").textContent = "Iniciando…";
  $("#navegador").disabled = true;
  try {
    const resultado = noNavegador ? await api.abrir_navegador(destino) : await api.iniciar(destino);
    if (!resultado.ok) mostrarErroNoPalco(resultado.erro);
  } catch (erro) {
    mostrarErroNoPalco(String(erro));
  } finally {
    acaoEmCurso = false;
  }
}

$("#iniciar").addEventListener("click", () => abrirToolbox());
$("#navegador").addEventListener("click", () => abrirToolbox(null, true));

function montarFerramentas(grupos) {
  const area = $("#grupos");
  area.replaceChildren();
  const colunas = [];
  for (const grupo of grupos) {
    const longo = grupo.itens.length > 4;
    colunas.push(longo ? "2fr" : "1fr");
    const bloco = document.createElement("div");
    bloco.className = longo ? "grupo longo" : "grupo";
    const titulo = document.createElement("h3");
    titulo.textContent = grupo.titulo;
    const lista = document.createElement("ul");
    for (const item of grupo.itens) {
      const li = document.createElement("li");
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "ferramenta";
      botao.textContent = item.nome;
      botao.addEventListener("click", () => abrirToolbox(item.id));
      li.append(botao);
      lista.append(li);
    }
    bloco.append(titulo, lista);
    area.append(bloco);
  }
  area.style.gridTemplateColumns = colunas.map((c) => `minmax(0, ${c})`).join(" ");
}

/* ------------------------------------------------------------- links */
document.addEventListener("click", (evento) => {
  const link = evento.target.closest("a[href]");
  if (!link) return;
  evento.preventDefault();
  if (link.href.startsWith("https://")) api.abrir_link(link.href);
});

$("#notebook-local").addEventListener("click", () => api.mostrar_notebook());

/* ------------------------------------------------------------- ajustes */
function nota(texto, erro = false) {
  const el = $("#nota-ajustes");
  el.textContent = texto;
  el.classList.toggle("erro", erro);
}

async function salvar(chave, valor) {
  const resultado = await api.salvar_ajuste(chave, valor);
  if (!resultado.ok) nota(resultado.erro, true);
  else info.ajustes = resultado.ajustes;
  return resultado.ok;
}

function montarAjustes() {
  const ajustes = info.ajustes;
  document.querySelectorAll('input[name="abrir_em"]').forEach((opcao) => {
    opcao.checked = opcao.value === ajustes.abrir_em;
    opcao.addEventListener("change", () => salvar("abrir_em", opcao.value));
  });
  for (const chave of ["minimizar_launcher", "abrir_ao_iniciar"]) {
    const caixa = document.getElementById(chave);
    caixa.checked = ajustes[chave];
    caixa.addEventListener("change", () => salvar(chave, caixa.checked));
  }
  const porta = $("#porta");
  porta.value = ajustes.porta;
  porta.addEventListener("change", async () => {
    const valor = Number.parseInt(porta.value, 10);
    if (!Number.isInteger(valor) || valor < 1024 || valor > 65535) {
      nota("Use uma porta entre 1024 e 65535.", true);
      porta.value = info.ajustes.porta;
      return;
    }
    if (await salvar("porta", valor)) nota(`Porta ${valor} salva. Ela vale na próxima vez que o servidor iniciar.`);
  });

  $("#criar-atalhos").addEventListener("click", criarAtalhos);
  $("#pasta-toolbox").addEventListener("click", () => api.abrir_pasta("toolbox"));
  $("#pasta-dados").addEventListener("click", () => api.abrir_pasta("dados"));
  if (!info.windows) $("#criar-atalhos").disabled = true;

  $("#sobre-versoes").textContent = `Launcher ${info.versao}\nPython ${info.python}`;
  $("#sobre-versoes").style.whiteSpace = "pre-line";
  $("#rodape-launcher").textContent = `Launcher ${info.versao}`;
  $("#rodape-python").textContent = `Python ${info.python}`;
  if (!info.notebook) $("#notebook-local").closest("li").hidden = true;
}

async function criarAtalhos() {
  nota("Criando os atalhos…");
  const resultado = await api.criar_atalhos();
  $("#aviso-atalho").hidden = true;
  if (resultado.ok) nota("Atalhos criados na Área de Trabalho e no Menu Iniciar, com o nome CntrlBench Toolbox.");
  else nota(resultado.erro, true);
  if (!resultado.ok) mostrarVista("ajustes");
}

$("#aviso-criar").addEventListener("click", criarAtalhos);
$("#aviso-dispensar").addEventListener("click", async () => {
  $("#aviso-atalho").hidden = true;
  await api.dispensar_atalhos();
});

/* ------------------------------------------------------- janela própria */
document.querySelector(".barra-botoes").addEventListener("mousedown", (evento) => evento.stopPropagation());
$("#minimizar").addEventListener("click", () => api.minimizar());
$("#fechar").addEventListener("click", () => {
  if (toolboxAberta) {
    $("#confirmar-fechar").hidden = false;
    $("#fechar-cancelar").focus();
  } else {
    api.fechar();
  }
});
$("#fechar-tudo").addEventListener("click", () => api.fechar());
$("#fechar-cancelar").addEventListener("click", () => { $("#confirmar-fechar").hidden = true; });
document.addEventListener("keydown", (evento) => {
  if (evento.key === "Escape") $("#confirmar-fechar").hidden = true;
});

/* --------------------------------------------------------------- início */
(async function iniciarLauncher() {
  desenharMalha("parado");
  api = await pywebviewPronto();
  info = await api.info();
  montarFerramentas(info.ferramentas);
  montarAjustes();
  if (info.windows && !info.ajustes.atalhos_respondido && !info.atalhos_existem) {
    $("#aviso-atalho").hidden = false;
  }
  acompanhar();
  if (info.ajustes.abrir_ao_iniciar) abrirToolbox();
})();
