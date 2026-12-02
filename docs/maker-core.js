const NS = "http://www.w3.org/2000/svg";
const LARGURA = 800, ALTURA = 400, BLOCO_L = 130, BLOCO_A = 50;
const TIPOS = {
  referencia:"Referência", soma:"Somador", ganho:"Ganho", controlador:"Controlador",
  planta:"Planta", tf:"Função de transferência", sensor:"Sensor", sinal:"Sinal", escopo:"Escopo"
};
const TIPOS_FORMULA = new Set(["ganho", "controlador", "planta", "tf", "sensor"]);
const SIMBOLOS = { ganho:"K", controlador:"C(s)", planta:"G(s)", tf:"G(s)" };
const NIVEIS = { soma:[47,83], ganho:[34,96], referencia:[35,95], sensor:[35,95], sinal:[35,95], escopo:[35,95] };
const CHAVE = "toolbox-controle-diagrama-v1";
const rotulo = id => TIPOS[id] || "Bloco";
const inteiro = (valor, maximo) => Math.max(0,Math.min(maximo,Math.round(valor)));
const fundoBloco = "#f4f8fc";
const contornoBloco = "#829bb1";
const LIMITE_FORMULA = 320;
const formulas = new Map();
let moduloMatematica;

function formulaVetorial(latex) {
  if (!formulas.has(latex)) {
    if (formulas.size >= 140) formulas.delete(formulas.keys().next().value);
    const envoltorios=[["$$","$$"],["\\(","\\)"],["\\[","\\]"],["$","$"]];
    const par=envoltorios.find(([inicio,fim])=>latex.length>inicio.length+fim.length && latex.startsWith(inicio) && latex.endsWith(fim));
    const expressao=par ? latex.slice(par[0].length,-par[1].length).trim() : latex;
    moduloMatematica ||= import("./maker-matematica.js?v=latex1").catch(erro => { moduloMatematica=undefined; throw erro; });
    formulas.set(latex, moduloMatematica.then(({renderizarFormula})=>renderizarFormula(expressao), erro=>{
      formulas.delete(latex);
      throw erro;
    }));
  }
  return formulas.get(latex);
}

function inicial() {
  return {
    blocos:[
      {id:"b1",tipo:"referencia",x:26,y:124,nome:"Referência r"},
      {id:"b2",tipo:"soma",x:201,y:124,nome:"Erro r − y"},
      {id:"b3",tipo:"controlador",x:375,y:124,nome:"Controlador",latex:"K_p+\\frac{K_i}{s}"},
      {id:"b4",tipo:"planta",x:590,y:124,nome:"Planta G(s)",latex:"\\frac{2}{4s+1}"},
      {id:"b5",tipo:"sensor",x:389,y:264,nome:"Sensor"},
    ],
    conexoes:[
      {de:"b1",para:"b2",nome:"r"}, {de:"b2",para:"b3",nome:"e"}, {de:"b3",para:"b4",nome:"u"},
      {de:"b4",para:"b5",nome:"y"}, {de:"b5",para:"b2",nome:"Medição"}
    ],
  };
}

function validar(dados) {
  if (!dados || !Array.isArray(dados.blocos) || !Array.isArray(dados.conexoes) ||
      dados.blocos.length > 40 || dados.conexoes.length > 120) {
    throw new Error("Use um projeto do Maker com até 40 blocos e 120 conexões.");
  }
  const ids = new Set();
  const blocos = dados.blocos.map(item => {
    if (!item || !/^b[1-9][0-9]{0,6}$/.test(item.id) || ids.has(item.id) ||
        !Object.hasOwn(TIPOS,item.tipo) || !Number.isFinite(item.x) || !Number.isFinite(item.y) ||
        typeof item.nome !== "string" || !item.nome.trim() || item.nome.length > 24) {
      throw new Error("O projeto contém um bloco inválido.");
    }
    ids.add(item.id);
    const bloco={id:item.id,tipo:item.tipo,nome:item.nome,x:inteiro(item.x,LARGURA-BLOCO_L),y:inteiro(item.y,ALTURA-BLOCO_A)};
    if (item.latex!==undefined) {
      if (typeof item.latex!=="string" || item.latex.length>LIMITE_FORMULA || (item.latex.trim() && !TIPOS_FORMULA.has(item.tipo))) {
        throw new Error("O projeto contém uma fórmula LaTeX inválida.");
      }
      if (item.latex.trim()) bloco.latex=item.latex.trim();
    }
    return bloco;
  });
  const pares = new Set();
  const conexoes = dados.conexoes.map(item => {
    if (!item || !ids.has(item.de) || !ids.has(item.para) || item.de === item.para ||
        typeof item.nome !== "string" || item.nome.length > 16 || pares.has(`${item.de}:${item.para}`)) {
      throw new Error("O projeto contém uma conexão inválida ou repetida.");
    }
    pares.add(`${item.de}:${item.para}`);
    return {de:item.de,para:item.para,nome:item.nome};
  });
  return {blocos,conexoes};
}

function svgElemento(nome, atributos = {}, texto = "") {
  const no = document.createElementNS(NS,nome);
  for (const [chave,valor] of Object.entries(atributos)) no.setAttribute(chave,valor);
  if (texto) no.textContent=texto;
  return no;
}

function salvar(blob,nome) {
  const endereco = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href=endereco; link.download=nome; link.click();
  setTimeout(()=>URL.revokeObjectURL(endereco),1000);
}

function larguraIcone(tipo) { return NIVEIS[tipo] || [3,127]; }

function bordaVertical(tipo, x, inferior) {
  // As portas acompanham a borda da forma ao mudar o sentido da ligação.
  const recuo=tipo==="ganho"?(x-34)*18/62:tipo==="sinal"?Math.max(0,x-82)*18/13:0;
  return inferior ? 36-recuo : recuo;
}

function formaBloco(bloco, ativo) {
  const essencia={"data-forma":"",fill:ativo?"#dbeaf9":fundoBloco,stroke:ativo?"#0b3667":contornoBloco,"stroke-width":2};
  if (bloco.tipo==="soma") return svgElemento("circle",{cx:65,cy:18,r:18,...essencia});
  if (bloco.tipo==="ganho") return svgElemento("polygon",{points:"34,0 34,36 96,18",...essencia});
  if (bloco.tipo==="sinal") return svgElemento("polygon",{points:"35,0 82,0 95,18 82,36 35,36",...essencia});
  const [esquerda,direita]=larguraIcone(bloco.tipo);
  return svgElemento("rect",{x:esquerda,y:0,width:direita-esquerda,height:36,rx:bloco.tipo==="escopo"?5:2,...essencia});
}

const atributosTexto = {fill:"#26374a","font-family":"Segoe UI,Arial,sans-serif","text-anchor":"middle"};
const tracosIcone = {
  referencia:["M 45 29 H 61 V 9 H 85"],
  sensor:["M 48 26 A 17 17 0 0 1 82 26", "M 65 26 L 75 14"],
  escopo:["M 45 9 H 85 V 27 H 45 Z","M 48 21 L 54 21 L 58 16 L 65 24 L 72 13 L 77 19 H 82"],
};

function simboloDinamico(grupo, bloco) {
  if (bloco.tipo==="soma") {
    grupo.append(svgElemento("text",{...atributosTexto,x:55,y:20,"font-size":13},"+"),
      svgElemento("text",{...atributosTexto,x:65,y:31,"font-size":13},"−"));
    return true;
  }
  if (!bloco.latex && tracosIcone[bloco.tipo]) {
    for (const d of tracosIcone[bloco.tipo]) grupo.append(svgElemento("path",{d,fill:"none",stroke:"#335c7d","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round"}));
    return true;
  }
  const centro=bloco.tipo==="ganho"?51:65;
  const textoPadrao=bloco.tipo==="sinal"?"x":SIMBOLOS[bloco.tipo];
  if (!bloco.latex) {
    if(textoPadrao) grupo.append(svgElemento("text",{...atributosTexto,x:centro,y:23,"font-size":14},textoPadrao));
    return true;
  }
  return formulaVetorial(bloco.latex).then(modelo => {
    if (!grupo.isConnected) return true;
    const equacao=modelo.cloneNode(true);
    const limite=bloco.tipo==="ganho"?28:bloco.tipo==="sensor"?46:110;
    // O viewport preserva as dimensões do bloco e deixa o SVG independente do MathJax.
    for(const [chave,valor] of Object.entries({x:centro-limite/2,y:3,width:limite,height:bloco.tipo==="ganho"?29:30,color:"#26374a","data-formula":""})) equacao.setAttribute(chave,valor);
    equacao.removeAttribute("style");
    const bruto=equacao.querySelector("g");
    bruto?.setAttribute("fill","#26374a");
    bruto?.setAttribute("stroke","#26374a");
    grupo.append(equacao);
    return true;
  }).catch(()=>{
    if (grupo.isConnected) grupo.append(svgElemento("text",{...atributosTexto,x:centro,y:23,"font-size":10},"Revisar fórmula"));
    return false;
  });
}

function desenho(folha, dados, selecionado) {
  folha.replaceChildren();
  folha.setAttribute("viewBox",`0 0 ${LARGURA} ${ALTURA}`);
  const defs=svgElemento("defs");
  const ponta=svgElemento("marker", {id:"ponta",viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:6,markerHeight:6,orient:"auto-start-reverse"});
  ponta.append(svgElemento("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:"#345572"}));
  const grade=svgElemento("pattern",{id:"grade",width:20,height:20,patternUnits:"userSpaceOnUse"});
  grade.append(svgElemento("circle",{cx:1,cy:1,r:1,fill:"#c8d6e2"}));
  defs.append(ponta,grade);
  folha.append(defs,svgElemento("rect",{width:LARGURA,height:ALTURA,fill:"#f7fafd"}),
    svgElemento("rect",{width:LARGURA,height:ALTURA,fill:"url(#grade)"}));
  const locais = new Map(dados.blocos.map(bloco=>[bloco.id,bloco]));
  const portasInferiores=new Set(), portasSuperiores=new Set();
  const pendentes=[];
  for (const seta of dados.conexoes) {
    const a = locais.get(seta.de), b=locais.get(seta.para);
    const direita = a.x <= b.x;
    let caminho, legendaX, legendaY;
    if (Math.abs(a.y-b.y) >= BLOCO_A+24) {
      // Portas separadas de entrada e saída mantêm a realimentação legível.
      const abaixo=a.y<b.y;
      portasInferiores.add(abaixo?a.id:b.id);
      portasSuperiores.add(abaixo?b.id:a.id);
      const [aEsq,aDir]=larguraIcone(a.tipo), [bEsq,bDir]=larguraIcone(b.tipo);
      const faixaA=aDir-aEsq, faixaB=bDir-bEsq;
      const x1=a.x+(a.tipo==="soma"?65:aEsq+faixaA*(direita ? .68 : .32));
      const x2=b.x+(b.tipo==="soma"?65:bEsq+faixaB*(direita ? .32 : .68));
      const y1=a.y+bordaVertical(a.tipo,x1-a.x,abaixo), y2=b.y+bordaVertical(b.tipo,x2-b.x,!abaixo);
      const meio=(y1+y2)/2;
      caminho=`M ${x1} ${y1} V ${meio} H ${x2} V ${y2}`;
      legendaX=(x1+x2)/2; legendaY=meio-7;
    } else {
      const [aEsq,aDir]=larguraIcone(a.tipo), [bEsq,bDir]=larguraIcone(b.tipo);
      const x1=a.x+(direita?aDir:aEsq), x2=b.x+(direita?bEsq:bDir);
      const y1=a.y+18, y2=b.y+18;
      const meio=(x1+x2)/2;
      caminho=`M ${x1} ${y1} H ${meio} V ${y2} H ${x2}`;
      legendaX=meio; legendaY=Math.min(y1,y2)-7;
    }
    folha.append(svgElemento("path",{d:caminho,fill:"none",stroke:"#345572","stroke-width":2,"marker-end":"url(#ponta)"}));
    if (seta.nome) folha.append(svgElemento("text",{x:legendaX,y:legendaY,"text-anchor":"middle",fill:"#476078","font-family":"Segoe UI,Arial,sans-serif","font-size":12},seta.nome));
  }
  for(const bloco of dados.blocos) {
    const ativo=selecionado===bloco.id;
    const grupo=svgElemento("g",{"data-bloco":bloco.id,"data-ativo":String(ativo),transform:`translate(${bloco.x} ${bloco.y})`});
    grupo.append(svgElemento("rect",{x:0,y:0,width:BLOCO_L,height:BLOCO_A,fill:"transparent"}),formaBloco(bloco,ativo));
    const acima=bloco.y>=16 && portasInferiores.has(bloco.id) && !portasSuperiores.has(bloco.id);
    const texto=svgElemento("text",{...atributosTexto,x:BLOCO_L/2,y:acima?-6:49,"font-size":12,"font-weight":600,
      stroke:"#f7fafd","stroke-width":3,"stroke-linejoin":"round","paint-order":"stroke"},bloco.nome);
    const titulo=svgElemento("title",{},bloco.nome);
    grupo.append(texto,titulo);
    folha.append(grupo);
    pendentes.push(simboloDinamico(grupo,bloco));
    if (texto.getComputedTextLength() > BLOCO_L-12) {
      texto.setAttribute("textLength",BLOCO_L-12);
      texto.setAttribute("lengthAdjust","spacingAndGlyphs");
    }
  }
  return Promise.all(pendentes).then(resultados=>resultados.every(Boolean));
}

function editorFormula() {
  return String.raw`<div class="maker-formula" data-editor-formula hidden>
    <label class="campo">Fórmula LaTeX<input data-latex maxlength="${LIMITE_FORMULA}" spellcheck="false" autocomplete="off" placeholder="\frac{2}{4s+1}" aria-describedby="maker-exemplo-latex"></label>
    <p id="maker-exemplo-latex"><code>\frac{2}{4s+1}</code> cria uma fração.</p>
    <button class="botao neutro" type="button" data-acao="formula">Aplicar fórmula</button>
    <p class="maker-erro-formula" data-erro-formula role="status" hidden></p>
  </div>`;
}

function makerNaWeb() {
  const simbolos={referencia:"⌟",soma:"±",ganho:"▷",controlador:"C",planta:"G",tf:"f⁄s",sensor:"H",sinal:"›",escopo:"~"};
  const paleta=Object.entries(TIPOS).map(([id,nome])=>`<button type="button" data-adicionar-tipo="${id}"><span class="maker-simbolo" data-mini="${id}" aria-hidden="true">${simbolos[id]}</span>${nome}</button>`).join("");
  return `<div class="maker-editor">
    <header class="maker-barra">
      <div><button type="button" class="botao neutro" data-acao="nova">Nova folha</button><button type="button" class="botao neutro" data-acao="exemplo">Abrir exemplo</button><button type="button" class="botao neutro" data-acao="desfazer" disabled>Desfazer</button></div>
      <label class="maker-importar">Abrir JSON<input data-abrir type="file" accept=".json,application/json"></label>
    </header>
    <div class="maker-mesa">
      <section class="maker-folha" aria-labelledby="mesa-titulo">
        <div class="maker-mesa-cabecalho"><h2 id="mesa-titulo">Diagrama</h2><div><button type="button" class="botao neutro maker-ajustar" data-acao="ajustar">Ver folha inteira</button><button type="button" class="botao neutro" data-acao="ligar" aria-pressed="false">Ligar blocos</button></div></div>
        <div class="maker-paleta" role="group" aria-label="Adicionar blocos">${paleta}</div>
        <p class="maker-modo" data-instrucao>Arraste um bloco para mover. Use “Ligar blocos” e selecione a origem e o destino.</p>
        <div class="maker-janela" role="region" aria-label="Área de desenho" tabindex="0"><svg class="folha" role="img" aria-label="Diagrama de blocos do projeto"></svg><p class="maker-vazio" data-vazio hidden>Adicione um bloco para começar.</p></div>
        <div class="maker-exportar"><p class="status" role="status"></p><div>
          <button class="botao neutro" data-acao="svg" type="button">Baixar SVG</button>
          <button class="botao" data-acao="png" type="button">Baixar PNG</button>
          <button class="botao neutro" data-acao="json" type="button">Salvar JSON editável</button>
        </div></div>
      </section>
      <aside class="maker-inspetor" aria-label="Propriedades e ligações">
        <h2>Editar bloco</h2>
        <label class="campo">Bloco selecionado<select data-selecao></select></label>
        <label class="campo">Nome do bloco<input data-nome maxlength="24"></label>
        ${editorFormula()}
        <details class="maker-posicao"><summary>Posição do bloco</summary><div class="linhas">
          <label class="campo">Posição X<input data-x type="number" min="0" max="670" step="1"></label>
          <label class="campo">Posição Y<input data-y type="number" min="0" max="350" step="1"></label>
        </div></details>
        <button class="botao neutro" data-acao="remover" type="button">Remover bloco</button>
        <hr>
        <h2>Conexões</h2>
        <label class="campo">Conectar ao bloco<select data-destino></select></label>
        <label class="campo">Nome do sinal<input data-sinal maxlength="16" placeholder="Opcional"></label>
        <button class="botao neutro" data-acao="conectar" type="button">Criar conexão</button>
        <label class="campo maker-arestas">Conexões existentes<select data-arestas></select></label>
        <button class="botao neutro" data-acao="desconectar" type="button">Remover conexão</button>
      </aside>
    </div>
  </div>`;
}

export function montarMaker(pai, { web = false } = {}) {
  pai.innerHTML = web ? makerNaWeb() : `
    <div class="edicao">
      <div class="painel">
        <h2>Folha do diagrama</h2>
        <p class="subtitulo">Arraste um bloco na folha ou informe a posição no editor.</p>
        <svg class="folha" role="img" aria-label="Diagrama de blocos do projeto"></svg>
        <div class="acoes">
          <button class="botao neutro" data-acao="svg" type="button">Exportar SVG</button>
          <button class="botao neutro" data-acao="png" type="button">Exportar PNG</button>
          <button class="botao neutro" data-acao="json" type="button">Salvar projeto</button>
        </div>
        <details class="secao"><summary>Abrir outro projeto</summary>
          <label class="campo">Arquivo JSON do Maker<input data-abrir type="file" accept=".json,application/json"></label>
        </details>
        <p class="status" role="status"></p>
      </div>
      <div class="painel">
        <h2>Editar</h2>
        <label class="campo">Tipo de bloco<select data-tipo></select></label>
        <div class="acoes"><button class="botao" data-acao="adicionar" type="button">Adicionar bloco</button></div>
        <hr>
        <label class="campo">Bloco selecionado<select data-selecao></select></label>
        <label class="campo">Nome do bloco<input data-nome maxlength="24"></label>
        ${editorFormula()}
        <div class="linhas">
          <label class="campo">Posição X<input data-x type="number" min="0" max="670" step="1"></label>
          <label class="campo">Posição Y<input data-y type="number" min="0" max="350" step="1"></label>
        </div>
        <div class="acoes"><button class="botao neutro" data-acao="remover" type="button">Remover bloco</button></div>
        <hr>
        <label class="campo">Conectar ao bloco<select data-destino></select></label>
        <label class="campo">Nome do sinal<input data-sinal maxlength="16"></label>
        <div class="acoes"><button class="botao" data-acao="conectar" type="button">Criar conexão</button></div>
        <label class="campo">Conexões<select data-arestas></select></label>
        <div class="acoes"><button class="botao neutro" data-acao="desconectar" type="button">Remover conexão</button></div>
      </div>
    </div>`;
  const folha=pai.querySelector("svg"), buscar=(nome)=>pai.querySelector(`[data-${nome}]`);
  const status=pai.querySelector(".status");
  const selecao=buscar("selecao"), destino=buscar("destino"), arestas=buscar("arestas");
  const nome=buscar("nome"), x=buscar("x"), y=buscar("y");
  const sinal=buscar("sinal");
  const entradaLatex=buscar("latex"), editorLatex=buscar("editor-formula"), erroLatex=buscar("erro-formula");
  const chave=web ? "cntrlbench-maker-web-v1" : CHAVE;
  const historico=[];
  let dados;
  try { dados=validar(JSON.parse(localStorage.getItem(chave))); } catch { dados=inicial(); }
  let selecionado=dados.blocos[0]?.id;
  let arraste=null;
  let ligando=false;
  let origem="";
  let armazenamento=true;
  let preparoDesenho;
  let editarFormula=false;
  let blocoFormula;

  function anunciar(texto, erro=false) {
    const aviso=armazenamento ? "" : "O navegador não salvou o rascunho. Salve um JSON para guardar o projeto.";
    status.textContent=[texto,aviso].filter(Boolean).join(" ");
    status.classList.toggle("erro",erro);
  }

  function listar(select, itens) {
    const anterior=select.value;
    select.replaceChildren(...itens.map(([id,texto])=>new Option(texto,id)));
    if(itens.some(([id])=>id===anterior)) select.value=anterior;
  }
  if (!web) listar(buscar("tipo"),Object.entries(TIPOS));
  function persistir() {
    try { localStorage.setItem(chave, JSON.stringify(dados)); armazenamento=true; }
    catch { armazenamento=false; anunciar(""); }
  }
  function atualizar() {
    preparoDesenho=desenho(folha,dados,selecionado);
    listar(selecao,dados.blocos.map(b=>[b.id,b.nome]));
    selecao.value=selecionado || "";
    listar(destino,dados.blocos.filter(b=>b.id!==selecionado).map(b=>[b.id,b.nome]));
    const nomes=new Map(dados.blocos.map(b=>[b.id,b.nome]));
    listar(arestas,dados.conexoes.map((aresta,i)=>[String(i),`${nomes.get(aresta.de)} → ${nomes.get(aresta.para)}`]));
    const bloco=dados.blocos.find(b=>b.id===selecionado);
    [nome,x,y].forEach(campo=>campo.disabled=!bloco);
    nome.value=bloco?.nome ?? ""; x.value=bloco?.x ?? ""; y.value=bloco?.y ?? "";
    if (blocoFormula!==bloco) { blocoFormula=bloco; editarFormula=false; }
    if (!editarFormula) {
      entradaLatex.value=bloco?.latex || "";
      erroLatex.hidden=true;
    }
    editorLatex.hidden=!bloco || !TIPOS_FORMULA.has(bloco.tipo);
    if (web) {
      buscar("vazio").hidden=dados.blocos.length>0;
      const bloquear={remover:!bloco, conectar:!bloco||!destino.value, desconectar:!dados.conexoes.length,
        ligar:dados.blocos.length<2, desfazer:!historico.length,
        png:!dados.blocos.length, svg:!dados.blocos.length};
      for(const [id,valor] of Object.entries(bloquear)) botao(id).disabled=valor;
    }
  }
  const botao=id=>pai.querySelector(`[data-acao="${id}"]`);
  function acao(id,agir) { botao(id).addEventListener("click",agir); }
  function lembrar() {
    if (!web) return;
    historico.push(JSON.stringify(dados));
    if (historico.length>30) historico.shift();
  }

  entradaLatex.addEventListener("input",()=>{editarFormula=true; erroLatex.hidden=true;});
  async function aplicarFormula() {
    const bloco=dados.blocos.find(b=>b.id===selecionado);
    if(!bloco || !TIPOS_FORMULA.has(bloco.tipo)) return;
    const latex=entradaLatex.value.trim();
    if(latex===(bloco.latex || "")) { editarFormula=false; return; }
    try {
      if(latex.length>LIMITE_FORMULA) throw new Error("Fórmula longa demais.");
      if(latex) await formulaVetorial(latex);
      if(!dados.blocos.includes(bloco) || selecionado!==bloco.id || latex!==entradaLatex.value.trim()) return;
      lembrar();
      if(latex) bloco.latex=latex;
      else delete bloco.latex;
      editarFormula=false;
      persistir(); atualizar(); anunciar("Fórmula aplicada.");
    } catch {
      if(!dados.blocos.includes(bloco) || selecionado!==bloco.id || latex!==entradaLatex.value.trim()) return;
      erroLatex.textContent="Verifique os comandos e as chaves da fórmula.";
      erroLatex.hidden=false;
    }
  }
  acao("formula",aplicarFormula);
  entradaLatex.addEventListener("keydown",evento=>{
    if(evento.key==="Enter"){evento.preventDefault(); aplicarFormula();}
  });

  selecao.addEventListener("change",()=>{selecionado=selecao.value; atualizar();});
  [nome,x,y].forEach(campo=>campo.addEventListener("change",()=>{
    const bloco=dados.blocos.find(b=>b.id===selecionado);
    if(!bloco) return;
    lembrar();
    bloco.nome=nome.value.trim() || rotulo(bloco.tipo);
    if(Number.isFinite(x.valueAsNumber)) bloco.x=inteiro(x.valueAsNumber,LARGURA-BLOCO_L);
    if(Number.isFinite(y.valueAsNumber)) bloco.y=inteiro(y.valueAsNumber,ALTURA-BLOCO_A);
    persistir(); atualizar();
  }));
  function adicionar(tipo) {
    if(dados.blocos.length>=40) return anunciar("O limite da folha é de 40 blocos.",true);
    lembrar();
    const numero = Array.from({length:41},(_,i)=>i+1).find(i=>!dados.blocos.some(b=>b.id===`b${i}`));
    selecionado=`b${numero}`;
    const lugares = Array.from({length:20}, (_, i) => ({
      x:25 + (i % 4) * 180,
      y:35 + Math.floor(i / 4) * 72,
    }));
    const lugar = lugares.find(({x,y}) => dados.blocos.every(b =>
      Math.abs(b.x-x) >= BLOCO_L+8 || Math.abs(b.y-y) >= BLOCO_A+8
    )) ?? lugares[(numero-1) % lugares.length];
    const bloco={id:selecionado,tipo,nome:rotulo(tipo),...lugar};
    if(tipo==="tf") bloco.latex="\\frac{1}{s+1}";
    dados.blocos.push(bloco);
    persistir(); atualizar(); anunciar("Bloco adicionado.");
  }
  if (web) {
    for (const item of pai.querySelectorAll("[data-adicionar-tipo]")) {
      item.addEventListener("click",()=>{modoLigacao(false); adicionar(item.dataset.adicionarTipo);});
    }
  } else acao("adicionar",()=>adicionar(buscar("tipo").value));
  acao("remover",()=>{
    if(!selecionado) return;
    lembrar();
    modoLigacao(false);
    dados.blocos=dados.blocos.filter(b=>b.id!==selecionado);
    dados.conexoes=dados.conexoes.filter(a=>a.de!==selecionado && a.para!==selecionado);
    selecionado=dados.blocos[0]?.id;
    persistir(); atualizar(); anunciar("Bloco removido com suas conexões.");
  });
  function conectar(de,para) {
    if(!de || !para) return anunciar("Adicione pelo menos dois blocos.",true);
    if(de===para) return anunciar("Escolha um bloco diferente como destino.",true);
    if(dados.conexoes.length>=120) return anunciar("O limite da folha é de 120 conexões.",true);
    if(dados.conexoes.some(a=>a.de===de && a.para===para)) return anunciar("Essa conexão já existe.",true);
    lembrar();
    dados.conexoes.push({de,para,nome:sinal.value.trim()});
    if(web) sinal.value="";
    persistir(); atualizar(); anunciar("Conexão criada.");
  }
  acao("conectar",()=>conectar(selecionado,destino.value));
  acao("desconectar",()=>{
    if(arestas.value==="") return;
    lembrar();
    dados.conexoes.splice(Number(arestas.value),1);
    persistir(); atualizar(); anunciar("Conexão removida.");
  });

  function modoLigacao(ativo) {
    if (!web) return;
    ligando=ativo;
    origem="";
    folha.dataset.modo=ativo ? "ligar" : "mover";
    botao("ligar").setAttribute("aria-pressed",String(ativo));
    buscar("instrucao").textContent=ativo ? "Selecione o bloco de origem." : "Arraste um bloco para mover. Use “Ligar blocos” e selecione a origem e o destino.";
  }
  if (web) {
    acao("ligar",()=>modoLigacao(!ligando));
    acao("ajustar",()=>{
      const janela=folha.parentElement;
      const ajustada=janela.toggleAttribute("data-ajuste");
      if(ajustada) janela.scrollLeft=0;
      botao("ajustar").textContent=ajustada ? "Ampliar folha" : "Ver folha inteira";
    });
    pai.addEventListener("keydown",evento=>{if(evento.key==="Escape"&&ligando) modoLigacao(false);});
    function abrir(projeto, mensagem) {
      lembrar(); modoLigacao(false); dados=projeto; selecionado=dados.blocos[0]?.id;
      persistir(); atualizar(); anunciar(mensagem);
    }
    acao("nova",()=>abrir({blocos:[],conexoes:[]},"Folha vazia. Use Desfazer para voltar."));
    acao("exemplo",()=>abrir(inicial(),"Malha de exemplo aberta."));
    acao("desfazer",()=>{
      if(!historico.length) return;
      modoLigacao(false); dados=JSON.parse(historico.pop()); selecionado=dados.blocos[0]?.id;
      persistir(); atualizar(); anunciar("Última alteração desfeita.");
    });
  }

  function posicao(evento) {
    return new DOMPoint(evento.clientX,evento.clientY).matrixTransform(folha.getScreenCTM().inverse());
  }
  folha.addEventListener("pointerdown",evento=>{
    if(evento.button!==0 || arraste) return;
    const id=evento.target.closest("[data-bloco]")?.dataset.bloco;
    const bloco=dados.blocos.find(b=>b.id===id);
    if(!bloco) return;
    if(ligando) {
      if(!origem) {
        origem=id; selecionado=id; atualizar();
        buscar("instrucao").textContent=`Origem: ${bloco.nome}. Selecione o bloco de destino.`;
      } else if(origem!==id) {
        const de=origem; modoLigacao(false); conectar(de,id);
      }
      return;
    }
    const ponto=posicao(evento);
    arraste={bloco,dx:ponto.x-bloco.x,dy:ponto.y-bloco.y,moveu:false,id:evento.pointerId};
    selecionado=id;
    folha.setPointerCapture(evento.pointerId);
    atualizar();
  });
  folha.addEventListener("pointermove",evento=>{
    if(!arraste || arraste.id!==evento.pointerId) return;
    const ponto=posicao(evento);
    const novoX=inteiro(ponto.x-arraste.dx,LARGURA-BLOCO_L), novoY=inteiro(ponto.y-arraste.dy,ALTURA-BLOCO_A);
    if(arraste.bloco.x===novoX&&arraste.bloco.y===novoY) return;
    if(!arraste.moveu) { lembrar(); arraste.moveu=true; }
    arraste.bloco.x=novoX;
    arraste.bloco.y=novoY;
    atualizar();
  });
  function finalizar(evento) {
    if(!arraste || arraste.id!==evento.pointerId) return;
    const moveu=arraste.moveu;
    arraste=null;
    if(moveu) persistir();
  }
  folha.addEventListener("pointerup",finalizar);
  folha.addEventListener("pointercancel",finalizar);
  folha.addEventListener("lostpointercapture",finalizar);

  async function imagemSVG() {
    let preparo, pronto;
    do {preparo=preparoDesenho; pronto=await preparo;} while(preparo!==preparoDesenho);
    if(!pronto) throw new Error("Revise as fórmulas antes de exportar a imagem.");
    const copia=folha.cloneNode(true);
    copia.removeAttribute("class");
    copia.removeAttribute("data-modo");
    const selecao=copia.querySelector('[data-ativo="true"] [data-forma]');
    if(selecao){selecao.setAttribute("fill",fundoBloco); selecao.setAttribute("stroke",contornoBloco);}
    copia.setAttribute("width",LARGURA); copia.setAttribute("height",ALTURA);
    return new Blob([new XMLSerializer().serializeToString(copia)],{type:"image/svg+xml"});
  }
  acao("svg",async()=>{
    try { salvar(await imagemSVG(),"diagrama.svg"); }
    catch(erro){anunciar(erro.message,true);}
  });
  acao("json",()=>salvar(new Blob([JSON.stringify(dados,null,2)],{type:"application/json"}),"diagrama.json"));
  acao("png",async()=>{
    let endereco;
    try { endereco=URL.createObjectURL(await imagemSVG()); }
    catch(erro){anunciar(erro.message,true); return;}
    const imagem=new Image();
    imagem.onload=()=>{
      const quadro=document.createElement("canvas");
      quadro.width=LARGURA*2; quadro.height=ALTURA*2;
      quadro.getContext("2d").drawImage(imagem,0,0,quadro.width,quadro.height);
      URL.revokeObjectURL(endereco);
      quadro.toBlob(blob=>blob ? salvar(blob,"diagrama.png") : anunciar("Falha ao gerar PNG.",true));
    };
    imagem.onerror=()=>{URL.revokeObjectURL(endereco); anunciar("Falha ao gerar PNG.",true);};
    imagem.src=endereco;
  });
  buscar("abrir").addEventListener("change",async evento=>{
    const arquivo=evento.target.files[0];
    if(!arquivo) return;
    try {
      if(arquivo.size>100000) throw new Error("O arquivo JSON excede 100 kB.");
      const projeto=validar(JSON.parse(await arquivo.text()));
      await Promise.all(projeto.blocos.filter(bloco=>bloco.latex).map(async bloco=>{
        try { await formulaVetorial(bloco.latex); }
        catch { throw new Error(`Revise a fórmula do bloco ${bloco.nome}.`); }
      }));
      lembrar(); modoLigacao(false); dados=projeto;
      selecionado=dados.blocos[0]?.id;
      persistir(); atualizar(); anunciar("Projeto carregado.");
    } catch(erro){ anunciar(erro.message,true); }
    evento.target.value="";
  });
  atualizar();
}
