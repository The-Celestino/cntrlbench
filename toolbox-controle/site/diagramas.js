const NS = "http://www.w3.org/2000/svg";
const LARGURA = 800, ALTURA = 400, BLOCO_L = 130, BLOCO_A = 50;
const TIPOS = {
  referencia:"Referência", soma:"Somador", controlador:"Controlador",
  planta:"Planta", sensor:"Sensor", sinal:"Sinal"
};
const CHAVE = "toolbox-controle-diagrama-v1";
const rotulo = id => TIPOS[id] || "Bloco";
const inteiro = (valor, maximo) => Math.max(0,Math.min(maximo,Math.round(valor)));

function inicial() {
  return {
    blocos:[
      {id:"b1",tipo:"referencia",x:26,y:124,nome:"Referência r"},
      {id:"b2",tipo:"soma",x:201,y:124,nome:"Erro r − y"},
      {id:"b3",tipo:"controlador",x:375,y:124,nome:"Controlador"},
      {id:"b4",tipo:"planta",x:590,y:124,nome:"Planta G(s)"},
      {id:"b5",tipo:"sensor",x:389,y:264,nome:"Sensor"},
    ],
    conexoes:[
      {de:"b1",para:"b2",nome:"r"}, {de:"b2",para:"b3",nome:"e"}, {de:"b3",para:"b4",nome:"u"},
      {de:"b4",para:"b5",nome:"y"}, {de:"b5",para:"b2",nome:"−"}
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
    return {id:item.id,tipo:item.tipo,nome:item.nome,x:inteiro(item.x,LARGURA-BLOCO_L),y:inteiro(item.y,ALTURA-BLOCO_A)};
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
  for (const seta of dados.conexoes) {
    const a = locais.get(seta.de), b=locais.get(seta.para);
    const direita = a.x <= b.x;
    const x1=a.x+(direita?BLOCO_L:0), x2=b.x+(direita?0:BLOCO_L);
    const y1=a.y+BLOCO_A/2, y2=b.y+BLOCO_A/2;
    const meio=(x1+x2)/2;
    folha.append(svgElemento("path",{d:`M ${x1} ${y1} H ${meio} V ${y2} H ${x2}`,fill:"none",stroke:"#345572","stroke-width":2,"marker-end":"url(#ponta)"}));
    if (seta.nome) folha.append(svgElemento("text",{x:meio+5,y:y1-8,fill:"#476078","font-family":"Segoe UI,Arial,sans-serif","font-size":12},seta.nome));
  }
  for(const bloco of dados.blocos) {
    const grupo=svgElemento("g",{"data-bloco":bloco.id,transform:`translate(${bloco.x} ${bloco.y})`});
    grupo.append(svgElemento("rect",{x:0,y:0,width:BLOCO_L,height:BLOCO_A,rx:1,
      fill:selecionado===bloco.id?"#d8e8f6":"#ecf1f5",
      stroke:selecionado===bloco.id?"#0b3667":"#829bb1","stroke-width":2}));
    const texto=svgElemento("text",{x:BLOCO_L/2,y:30,"text-anchor":"middle",fill:"#26374a",
      "font-family":"Segoe UI,Arial,sans-serif","font-size":13,"font-weight":600},bloco.nome);
    const titulo=svgElemento("title",{},bloco.nome);
    grupo.append(texto,titulo);
    folha.append(grupo);
    if (texto.getComputedTextLength() > BLOCO_L-12) {
      texto.setAttribute("textLength",BLOCO_L-12);
      texto.setAttribute("lengthAdjust","spacingAndGlyphs");
    }
  }
}

export function montarMaker(pai) {
  pai.innerHTML = `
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
  let dados;
  try { dados=validar(JSON.parse(localStorage.getItem(CHAVE))); } catch { dados=inicial(); }
  let selecionado=dados.blocos[0]?.id;
  let arraste=null;

  function anunciar(texto, erro=false) {
    status.textContent=texto;
    status.classList.toggle("erro",erro);
  }

  function listar(select, itens) {
    const anterior=select.value;
    select.replaceChildren(...itens.map(([id,texto])=>new Option(texto,id)));
    if(itens.some(([id])=>id===anterior)) select.value=anterior;
  }
  listar(buscar("tipo"),Object.entries(TIPOS));
  function persistir() {
    try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
    catch { anunciar("Salve o projeto em JSON para manter uma cópia."); }
  }
  function atualizar() {
    desenho(folha,dados,selecionado);
    listar(selecao,dados.blocos.map(b=>[b.id,b.nome]));
    selecao.value=selecionado || "";
    listar(destino,dados.blocos.filter(b=>b.id!==selecionado).map(b=>[b.id,b.nome]));
    const nomes=new Map(dados.blocos.map(b=>[b.id,b.nome]));
    listar(arestas,dados.conexoes.map((aresta,i)=>[String(i),`${nomes.get(aresta.de)} → ${nomes.get(aresta.para)}`]));
    const bloco=dados.blocos.find(b=>b.id===selecionado);
    [nome,x,y].forEach(campo=>campo.disabled=!bloco);
    nome.value=bloco?.nome ?? ""; x.value=bloco?.x ?? ""; y.value=bloco?.y ?? "";
  }
  function acao(id,agir) { pai.querySelector(`[data-acao="${id}"]`).addEventListener("click",agir); }

  selecao.addEventListener("change",()=>{selecionado=selecao.value; atualizar();});
  [nome,x,y].forEach(campo=>campo.addEventListener("change",()=>{
    const bloco=dados.blocos.find(b=>b.id===selecionado);
    if(!bloco) return;
    bloco.nome=nome.value.trim() || rotulo(bloco.tipo);
    if(x.value!=="") bloco.x=inteiro(x.valueAsNumber,LARGURA-BLOCO_L);
    if(y.value!=="") bloco.y=inteiro(y.valueAsNumber,ALTURA-BLOCO_A);
    persistir(); atualizar();
  }));
  acao("adicionar",()=>{
    if(dados.blocos.length>=40) return anunciar("O limite da folha é de 40 blocos.",true);
    const numero = Array.from({length:41},(_,i)=>i+1).find(i=>!dados.blocos.some(b=>b.id===`b${i}`));
    const tipo=buscar("tipo").value;
    selecionado=`b${numero}`;
    const lugares = Array.from({length:20}, (_, i) => ({
      x:25 + (i % 4) * 180,
      y:35 + Math.floor(i / 4) * 72,
    }));
    const lugar = lugares.find(({x,y}) => dados.blocos.every(b =>
      Math.abs(b.x-x) >= BLOCO_L+8 || Math.abs(b.y-y) >= BLOCO_A+8
    )) ?? lugares[(numero-1) % lugares.length];
    dados.blocos.push({id:selecionado,tipo,nome:rotulo(tipo),...lugar});
    persistir(); atualizar(); anunciar("Bloco adicionado.");
  });
  acao("remover",()=>{
    if(!selecionado) return;
    dados.blocos=dados.blocos.filter(b=>b.id!==selecionado);
    dados.conexoes=dados.conexoes.filter(a=>a.de!==selecionado && a.para!==selecionado);
    selecionado=dados.blocos[0]?.id;
    persistir(); atualizar(); anunciar("Bloco removido com suas conexões.");
  });
  acao("conectar",()=>{
    if(!selecionado || !destino.value) return anunciar("Adicione pelo menos dois blocos.",true);
    if(dados.conexoes.length>=120) return anunciar("O limite da folha é de 120 conexões.",true);
    if(dados.conexoes.some(a=>a.de===selecionado && a.para===destino.value)) return anunciar("Essa conexão já existe.",true);
    dados.conexoes.push({de:selecionado,para:destino.value,nome:sinal.value.trim()});
    persistir(); atualizar(); anunciar("Conexão criada.");
  });
  acao("desconectar",()=>{
    if(arestas.value==="") return;
    dados.conexoes.splice(Number(arestas.value),1);
    persistir(); atualizar(); anunciar("Conexão removida.");
  });

  function posicao(evento) {
    return new DOMPoint(evento.clientX,evento.clientY).matrixTransform(folha.getScreenCTM().inverse());
  }
  folha.addEventListener("pointerdown",evento=>{
    const id=evento.target.closest("[data-bloco]")?.dataset.bloco;
    const bloco=dados.blocos.find(b=>b.id===id);
    if(!bloco) return;
    const ponto=posicao(evento);
    arraste={bloco,dx:ponto.x-bloco.x,dy:ponto.y-bloco.y};
    selecionado=id;
    folha.setPointerCapture(evento.pointerId);
    atualizar();
  });
  folha.addEventListener("pointermove",evento=>{
    if(!arraste) return;
    const ponto=posicao(evento);
    arraste.bloco.x=inteiro(ponto.x-arraste.dx,LARGURA-BLOCO_L);
    arraste.bloco.y=inteiro(ponto.y-arraste.dy,ALTURA-BLOCO_A);
    atualizar();
  });
  function finalizar() {
    if(!arraste) return;
    arraste=null; persistir();
  }
  folha.addEventListener("pointerup",finalizar);
  folha.addEventListener("pointercancel",finalizar);
  folha.addEventListener("lostpointercapture",finalizar);

  function imagemSVG() {
    const copia=folha.cloneNode(true);
    copia.removeAttribute("class");
    copia.setAttribute("width",LARGURA); copia.setAttribute("height",ALTURA);
    return new Blob([new XMLSerializer().serializeToString(copia)],{type:"image/svg+xml"});
  }
  acao("svg",()=>salvar(imagemSVG(),"diagrama.svg"));
  acao("json",()=>salvar(new Blob([JSON.stringify(dados,null,2)],{type:"application/json"}),"diagrama.json"));
  acao("png",()=>{
    const endereco=URL.createObjectURL(imagemSVG());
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
      dados=validar(JSON.parse(await arquivo.text()));
      selecionado=dados.blocos[0]?.id;
      persistir(); atualizar(); anunciar("Projeto carregado.");
    } catch(erro){ anunciar(erro.message,true); }
    evento.target.value="";
  });
  atualizar();
}
