import {ferramentas,grupos} from "./ferramentas.js";
import {montarGraficos,formatarMedida} from "./grafico.js";
import {montarMaker} from "./diagramas.js";
import {estudosControle,montarEstudo} from "./estudos-controle.js";
import {desenhoSinal,icone} from "./visuais.js";
import {montarEditor} from "./editor-python.js";
import {montarInferencial} from "./inferencial.js";
import {montarAntecipacao} from "./antecipacao.js";

const area = document.querySelector("#conteudo");
const lateral = document.querySelector("#navegacao");
const menu = document.querySelector("#mostrar-menu");
const atalhos = document.querySelector("#atalhos");
const sobreposicao = document.querySelector(".fechar-navegacao");
const telaEstreita = matchMedia("(max-width:720px)");
let ultimoProjeto = null;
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
    ["limite_cruzado","Coordenar vazões","Calcule a razão e avalie o limite cruzado."],
    ["maker","Desenhar um diagrama","Monte a malha e exporte o desenho."],
  ]) {
    const caminho = link("",`#${id}`,"caminho");
    caminho.append(icone(id),elemento("strong",nome),elemento("span",descricao),icone("seta"));
    caminhos.append(caminho);
  }
  tarefas.append(caminhos);
  area.append(tarefas);

  const catalogo = elemento("div", "", "catalogo");
  for (const [nome, itens] of grupos.slice(1,-1)) {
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
    : texto.toLowerCase().includes("pendente") ? " pendente" : "";
  return elemento("span",texto,`estado${classe}`);
}

function detalhes(item) {
  const partes=elemento("div");
  if(item.python) partes.append(elemento("code",item.python));
  if(item.dependencias?.length) {
    const grupo=elemento("details");
    grupo.append(elemento("summary",`${item.dependencias.length} dependência(s)`));
    const lista=elemento("ul");
    for(const caminho of item.dependencias) lista.append(elemento("li",caminho));
    grupo.append(lista); partes.append(grupo);
  }
  if(item.pendencias?.length) {
    const grupo=elemento("details");
    grupo.append(elemento("summary",`${item.pendencias.length} ocorrência(s)`));
    const lista=elemento("ul");
    for(const pendencia of item.pendencias) {
      const linha=pendencia.linha ? `Linha ${pendencia.linha}: ` : "";
      lista.append(elemento("li",linha+pendencia.motivo));
    }
    grupo.append(lista); partes.append(grupo);
  }
  if(item.avisos?.length) {
    const grupo=elemento("details");
    grupo.append(elemento("summary",`${item.avisos.length} aviso(s) de compatibilidade`));
    const lista=elemento("ul");
    for(const aviso of item.avisos) lista.append(elemento("li",aviso));
    grupo.append(lista);
    partes.append(grupo);
  }
  return partes;
}

function diagnosticoInventario(item) {
  const no=elemento("div",item.motivo);
  if(!item.detalhes) return no;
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

function projeto(id) {
  const converter=id==="conversor";
  const painel=elemento("section","","painel arquivo-painel");
  const form=elemento("form");
  const campo=elemento("label","","campo arquivo-campo");
  campo.append(icone(converter?"conversor":"inventario"),elemento("strong", "Arquivo do projeto"));
  const arquivo=elemento("input");
  arquivo.type="file"; arquivo.required=true;
  if(converter) arquivo.accept=".m,.zip,.rar,.slx,.mdl,.mlx";
  campo.append(arquivo,elemento("small","Arquivos MATLAB, modelos Simulink ou pacotes ZIP/RAR de até 32 MiB."));
  const nomeArquivo=elemento("span","","arquivo-escolhido");
  nomeArquivo.setAttribute("role","status");
  campo.append(nomeArquivo);
  const acoes=elemento("div","","acoes");
  const executar=botao(converter?"Converter":"Inventariar","botao");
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
  guia.append(elemento("h2",converter ? "Do MATLAB ao teste" : "O que o inventário mostra"));
  const passos=elemento(converter ? "ol" : "ul");
  for(const passo of converter ? [
    "Envie o código ou o pacote completo para localizar as dependências.",
    "Confira as traduções e as pendências que exigem ajustes.",
    "Abra o código no Editor Python ou baixe o projeto para usar no seu ambiente.",
  ] : [
    "Arquivos encontrados, inclusive dentro de pacotes aninhados.",
    "Modelos Simulink, scripts MATLAB e dependências identificadas.",
    "Motivo de cada item ignorado ou bloqueado.",
  ]) passos.append(elemento("li",passo));
  guia.append(passos);
  entrada.append(guia);
  area.append(entrada,saida);
  const controle=new AbortController();
  arquivo.addEventListener("change",()=>status(nomeArquivo,arquivo.files[0]?.name || ""));
  campo.addEventListener("dragover",evento=>{
    if(!evento.dataTransfer.types.includes("Files")) return;
    evento.preventDefault();
    campo.classList.add("recebendo");
  });
  campo.addEventListener("dragleave",()=>campo.classList.remove("recebendo"));
  campo.addEventListener("drop",evento=>{
    evento.preventDefault();
    campo.classList.remove("recebendo");
    if(evento.dataTransfer.files.length!==1) {
      status(mensagem,"Para enviar vários arquivos, coloque todos em um único ZIP.",true);
      return;
    }
    arquivo.files=evento.dataTransfer.files;
    status(nomeArquivo,arquivo.files[0].name);
    status(mensagem,"");
  });

  form.addEventListener("submit",async evento=>{
    evento.preventDefault();
    const item=arquivo.files[0];
    if(!item || executar.disabled) return;
    if(item.size>32*1024*1024) {
      status(mensagem,"O arquivo excede o limite de 32 MiB.",true);
      return;
    }
    saida.replaceChildren();
    executar.disabled=true;
    status(mensagem,"Lendo o arquivo neste computador…");
    try {
      const dados=await enviar(`/api/${id}`,{
        method:"POST",body:item,signal:controle.signal,
        headers:{"Content-Type":"application/octet-stream","X-Nome-Arquivo":encodeURIComponent(item.name)},
      });
      if(!painel.isConnected) return;
      if(converter) {
        ultimoProjeto=dados.gerados>0 ? dados : null;
        const secao=elemento("section","","painel projeto-convertido");
        const exportar=botao("Baixar projeto ZIP");
        exportar.addEventListener("click",()=>{
          const bytes=Uint8Array.from(atob(dados.pacote),c=>c.charCodeAt(0));
          baixar("projeto-python.zip",new Blob([bytes],{type:"application/zip"}));
        });
        const cabecalho=elemento("header","","saida-cabecalho");
        const opcoes=elemento("div","","acoes");
        if(dados.gerados>0) opcoes.append(link("Abrir no Editor Python","#editor","botao"));
        opcoes.append(exportar);
        const resumo=elemento("div");
        resumo.append(elemento("h2","Resultado da conversão"),elemento("p",
          dados.gerados>0 ? "Confira o estado de cada arquivo antes de testar o código gerado. O ZIP inclui o código e o relatório." :
            "O relatório indica por que o código não pôde ser gerado."));
        cabecalho.append(resumo,opcoes);
        secao.append(cabecalho);
        if(dados.conversao.length) secao.append(listarDados(dados.conversao,[
          ["Fonte MATLAB",item=>item.origem],["Estado",item=>estado(item.estado)],["Diagnóstico",detalhes],
        ]));
        else secao.append(elemento("p","O arquivo não contém fontes MATLAB disponíveis para tradução."));
        saida.append(secao);
      }
      const secao=elemento("section","","painel");
      const inventario=dados.inventario;
      secao.append(elemento("h2","Inventário"));
      if(inventario.length) secao.append(listarDados(inventario,[
        ["Arquivo",item=>item.caminho],["Tipo",item=>item.tipo],
        ["Estado",item=>estado(item.estado)],["Motivo",diagnosticoInventario],
      ]));
      else secao.append(elemento("p","Nenhum arquivo no pacote."));
      saida.append(secao);
      status(mensagem,converter
        ? `${dados.gerados} módulo(s) Python gerado(s).`
        : `${inventario.length} registro(s) no inventário.`);
    } catch(erro) {
      if(erro.name!=="AbortError") status(mensagem,erro.message,true);
    } finally {
      executar.disabled=false;
    }
  });
  return ()=>controle.abort();
}

function simulacao(id,dados,reproduzir=false) {
  const painel=elemento("section","","painel");
  const form=elemento("form");
  const campos=elemento("div","","linhas");
  const entradas=new Map();
  for(const campo of dados.campos){
    const label=elemento("label",campo.nome,"campo");
    const entrada=elemento("input");
    entrada.type="number"; entrada.required=true;
    entrada.min=campo.minimo; entrada.max=campo.maximo;
    entrada.step=campo.passo; entrada.value=campo.inicial;
    entradas.set(campo.id,entrada);
    label.append(entrada); campos.append(label);
  }
  const titulo=elemento("h2","Parâmetros do ensaio");
  const acoes=elemento("div","","acoes");
  const executar=botao("Simular","botao");
  executar.type="submit";
  acoes.append(executar);
  if(dados.link) acoes.append(link(...dados.link,"botao neutro"));
  const mensagem=elemento("p","","status");
  mensagem.setAttribute("role","status");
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
  bancada.append(painel,saida);
  area.append(bancada);
  let fecharGraficos=()=>{};
  const controle=new AbortController();

  form.addEventListener("submit",async evento=>{
    evento.preventDefault();
    if(executar.disabled) return;
    executar.disabled=true;
    status(mensagem,"Simulando…");
    try{
      const parametros=Object.fromEntries(Array.from(entradas,([id,campo])=>[id,campo.valueAsNumber]));
      const resposta=await enviar("/api/simular",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ferramenta:id,parametros}),signal:controle.signal,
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
        JSON.stringify({ferramenta:id,parametros,...resposta},null,2)
      ],{type:"application/json"})));
      acoesSaida.append(csv,json);
      saida.append(acoesSaida);
      const graficos=elemento("div");
      saida.append(graficos,elemento("p",resposta.explicacao,"subtitulo"));
      fecharGraficos=montarGraficos(graficos,resposta,reproduzir);
      status(mensagem,"Simulação concluída.");
    } catch(erro) {
      if(erro.name!=="AbortError") status(mensagem,erro.message,true);
    } finally {
      executar.disabled=false;
    }
  });
  return ()=>{controle.abort(); fecharGraficos();};
}

function guia() {
  topo("Guia da disciplina","Use as ferramentas para documentar o método, testar hipóteses e interpretar seus resultados.");
  const corpo=elemento("div","","guia");
  const secoes=[
    ["Controle de processos","Comece comparando uma perturbação em cascata e feedforward. Depois avalie o que muda quando o processo tem tempo morto ou dois atuadores.",[
      ["Cascata","#cascata"],["Razão e limite cruzado","#limite_cruzado"],["Feedforward","#feedforward"],["Preditor de Smith","#smith"],["Faixa dividida","#faixa_dividida"],["Controle seletivo","#seletivo"]]],
    ["Controle moderno","Declare o modelo, a origem dos estados e o parâmetro de sintonia. Compare a ação de controle junto à resposta, especialmente quando houver limites.",[
      ["Alocação de polos","#polos"],["Observador","#observador"],["LQR discreto","#lqr"],["LQI","#lqi"],["MPC no tanque aquecido","#mpc"]]],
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

function fecharMenu() {
  lateral.classList.remove("aberta");
  atualizarMenu();
}

// Mantém a lateral inteira visível: primeiro compacta, depois recolhe os grupos fora de uso.
const cabe = () => lateral.scrollHeight <= lateral.clientHeight + 1;
function ajustarLateral(grupoPreferido) {
  const grupos=[...atalhos.querySelectorAll(".nav-grupo")];
  const icones=!telaEstreita.matches && document.body.classList.contains("lateral-recolhida");
  lateral.classList.remove("densa","sanfona");
  grupos.forEach(grupo=>{grupo.open=true;});
  if(cabe()) return;
  lateral.classList.add("densa");
  if(cabe() || icones) return;
  lateral.classList.add("sanfona");
  const ativo=grupoPreferido || atalhos.querySelector("[aria-current=page]")?.closest(".nav-grupo");
  grupos.forEach(grupo=>{grupo.open=grupo===ativo;});
}

function atualizarMenu() {
  const aberto = telaEstreita.matches ? lateral.classList.contains("aberta") : !document.body.classList.contains("lateral-recolhida");
  const nome = aberto ? (telaEstreita.matches ? "Fechar navegação" : "Recolher navegação") : "Abrir navegação";
  menu.setAttribute("aria-expanded",String(aberto));
  menu.setAttribute("aria-label",nome);
  menu.title=nome;
  sobreposicao.hidden = !telaEstreita.matches || !aberto;
}

function navegar() {
  desmontar();
  desmontar=()=>{};
  const pedido=location.hash.slice(1);
  const rota=pedido==="razao" ? "limite_cruzado" : Object.hasOwn(ferramentas,pedido) || pedido==="guia" ? pedido : "inicio";
  area.replaceChildren();
  area.dataset.pagina=rota;
  fecharMenu();
  document.querySelectorAll("aside a").forEach(a=>{
    if(a.hash===`#${rota}`) {
      a.setAttribute("aria-current","page");
      const grupo = a.closest("details");
      if(grupo) grupo.open=true;
    }
    else a.removeAttribute("aria-current");
  });
  ajustarLateral();
  if(rota==="inicio") inicio();
  else if(rota==="guia") guia();
  else {
    const dados=ferramentas[rota];
    topo(dados.nome,dados.detalhe,rota);
    if(dados.tipo==="arquivo") desmontar=projeto(rota);
    else if(dados.tipo==="editor") desmontar=montarEditor(area,{
      projeto:ultimoProjeto,elemento,link,botao,status,baixar,enviar,
    });
    else if(dados.tipo==="inferencial") montarInferencial(area);
    else if(dados.tipo==="antecipacao") desmontar=montarAntecipacao(area,{
      endereco_estudo:"https://the-celestino.github.io/cntrlbench/assuntos/feedforward.html",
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
    } else desmontar=simulacao(rota,dados);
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
  grupo.open=true;
  grupo.append(elemento("summary",nome));
  for(const id of itens) grupo.append(atalho(id,ferramentas[id].nome));
  atalhos.append(grupo);
}
atalhos.append(atalho("guia","Guia de uso"));
for(const grupo of atalhos.querySelectorAll(".nav-grupo")) {
  grupo.querySelector("summary").addEventListener("click",evento=>{
    if(!lateral.classList.contains("sanfona")) return;
    evento.preventDefault();
    const abrir=!grupo.open;
    atalhos.querySelectorAll(".nav-grupo").forEach(outro=>{outro.open=abrir && outro===grupo;});
    if(!abrir) return;
    // Se o grupo aberto ainda não couber, a rolagem leva até ele.
    grupo.scrollIntoView({block:"nearest"});
  });
}
let espera=0;
addEventListener("resize",()=>{cancelAnimationFrame(espera); espera=requestAnimationFrame(()=>ajustarLateral());});
menu.append(icone("menu"));
menu.addEventListener("click",()=>{
  if(telaEstreita.matches) { lateral.classList.toggle("aberta"); ajustarLateral(); }
  else {
    const recolhida=document.body.classList.toggle("lateral-recolhida");
    setTimeout(()=>ajustarLateral(),180);
    try { localStorage.setItem("cntrlbench-nav-recolhida",String(recolhida)); } catch {}
  }
  atualizarMenu();
});
try {
  document.body.classList.toggle("lateral-recolhida",localStorage.getItem("cntrlbench-nav-recolhida")==="true");
} catch {}
telaEstreita.addEventListener("change",fecharMenu);
sobreposicao.addEventListener("click",()=>{fecharMenu(); menu.focus();});
lateral.addEventListener("click", evento => {
  if (evento.target.closest("a")) fecharMenu();
});
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && lateral.classList.contains("aberta")) {
    fecharMenu();
    menu.focus();
  }
});
document.querySelector(".pular").addEventListener("click",evento=>{
  evento.preventDefault();
  area.focus();
});
window.addEventListener("hashchange",()=>{navegar(); area.focus({preventScroll:true});});
navegar();
