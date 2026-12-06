// Controle de razão · Exemplo 1 do notebook estrategias/03_razao_limites_cruzados/toolbox.ipynb.
// As séries vêm de razao-dados.js (gerado por estudos/gerar_razao.py com executar_razao):
// esta página só desenha os painéis no mesmo formato do notebook (um gráfico por estratégia).
import {DADOS} from "./razao-dados.js";

export const ORDEM = Object.keys(DADOS.estrategias);
const COR = {referencia: "#ff0000", estrategia: "#0000ff", combustivel: "#ff0000", ar: "#0000ff",
  rc: "#00ff00", preto: "#000000", falta: "#e0e0e0", faltaSequencia: "#d1d1d1", marca: "#999999"};

export const PAINEIS = {
  razao: {rotulo: "Razão ar/combustível", eixo: "Ar / combustível",
    pergunta: "A combustão esteve segura o tempo todo? A faixa cinza é a região abaixo de R: curva azul ali é falta de ar. Acima de R há excesso de ar.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["tracejado", COR.referencia, "Razão-alvo R"], ["linha", COR.estrategia, "Estratégia"]]},
  combustivel: {rotulo: "Combustível", eixo: "Gás (mil Nm³/h)",
    pergunta: "O forno recebeu o gás que o controle de temperatura pediu, e com que rapidez? A área entre D e a curva azul é o IAE. A faixa cinza marca os instantes com falta de ar.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["tracejado", COR.referencia, "Demanda D"], ["linha", COR.estrategia, "F_c"]]},
  ar: {rotulo: "Ar", eixo: "Ar (mil Nm³/h)",
    pergunta: "O ar chegou antes do gás na subida e saiu depois do gás na descida? Vermelho é o ar necessário para a demanda, R·D.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["tracejado", COR.referencia, "R · D"], ["linha", COR.estrategia, "F_a"]]},
  aberturas: {rotulo: "Válvulas", eixo: "Abertura (%)",
    pergunta: "O que os atuadores tiveram que fazer? A franja nas curvas é o ruído das medições passando pelos PIs.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["linha", COR.combustivel, "Gás (u_c)"], ["linha", COR.ar, "Ar (u_a)"]]},
  sequencia: {rotulo: "Quem avança primeiro", eixo: "Combustível equivalente (mil Nm³/h)",
    pergunta: "O ar aparece como combustível equivalente (F_a/R): preto acima do azul é ar sobrando; a área cinza é falta de ar. Nos limites cruzados o ar lidera na subida e o gás lidera na descida.",
    legenda: [["faixa", COR.faltaSequencia, "Falta de ar"], ["tracejado", COR.referencia, "Demanda D"],
      ["tracejado", COR.rc, "r_c"], ["linha", COR.estrategia, "F_c (combustível)"], ["linha", COR.preto, "F_a / R (ar equivalente)"]]},
};

const R = DADOS.razao;
const N = DADOS.D.length;
const TEMPO = Array.from({length: N}, (_, k) => +(k * DADOS.passo).toFixed(6));
const RD = DADOS.D.map(d => R * d);
const derivados = Object.fromEntries(ORDEM.map(ch => {
  const e = DADOS.estrategias[ch];
  return [ch, {relacao: e.F_a.map((a, k) => a / e.F_c[k]), equivalente: e.F_a.map(a => a / R)}];
}));

const casas = (v, n) => v.toLocaleString("pt-BR", {minimumFractionDigits: n, maximumFractionDigits: n});
const nome = ch => DADOS.estrategias[ch].nome;
const metrica = (ch, campo) => DADOS.estrategias[ch].metricas[campo];

function criar(tag, atributos = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [chave, valor] of Object.entries(atributos)) {
    if (chave === "texto") no.textContent = valor;
    else if (chave === "classe") no.className = valor;
    else no.setAttribute(chave, valor);
  }
  no.append(...filhos);
  return no;
}

const NS = "http://www.w3.org/2000/svg";
function svg(tag, atributos = {}, texto) {
  const no = document.createElementNS(NS, tag);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function baixar(arquivo, conteudo, tipo) {
  const endereco = URL.createObjectURL(new Blob(conteudo, {type: tipo}));
  const ancora = criar("a", {href: endereco, download: arquivo});
  document.body.append(ancora); ancora.click(); ancora.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

function marcas(min, max) {
  const bruto = (max - min) / 4, potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
  const lista = [];
  for (let v = Math.ceil(min / passo - 1e-9) * passo; v <= max + 1e-9; v += passo) lista.push(Math.abs(v) < 1e-12 ? 0 : v);
  return {lista, casas: Math.max(0, -Math.floor(Math.log10(passo) + 1e-9))};
}

// Séries de cada quadro, como em mostrar_painel / mostrar_sequencia do notebook.
function series(painel, ch) {
  const e = DADOS.estrategias[ch], d = derivados[ch];
  if (painel === "razao") return [
    {nome: "R", valores: TEMPO.map(() => R), cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: nome(ch), valores: d.relacao, cor: COR.estrategia, largura: 1.7}];
  if (painel === "combustivel") return [
    {nome: "D", valores: DADOS.D, cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: "F_c", valores: e.F_c, cor: COR.estrategia, largura: 1.7}];
  if (painel === "ar") return [
    {nome: "R·D", valores: RD, cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: "F_a", valores: e.F_a, cor: COR.estrategia, largura: 1.7}];
  if (painel === "aberturas") return [
    {nome: "u_c", valores: e.u_c, cor: COR.combustivel, largura: 1.5},
    {nome: "u_a", valores: e.u_a, cor: COR.ar, largura: 1.5}];
  return [
    {nome: "D", valores: DADOS.D, cor: COR.referencia, largura: 1, traco: "5 3"},
    {nome: "r_c", valores: e.r_c, cor: COR.rc, largura: 1, traco: "4 3"},
    {nome: "F_c", valores: e.F_c, cor: COR.estrategia, largura: 1.8},
    {nome: "F_a/R", valores: d.equivalente, cor: COR.preto, largura: 1.8}];
}

function limites(painel, quadros) {
  if (painel === "razao") {
    // Mesma escala de mostrar_painel: entre 0,5R e 1,6R, com 8% de folga.
    const todos = quadros.flatMap(ch => derivados[ch].relacao);
    let inferior = Math.max(Math.min(...todos), .5 * R), superior = Math.min(Math.max(...todos), 1.6 * R);
    const folga = .08 * (superior - inferior);
    return [Math.min(inferior, R) - folga, Math.max(superior, R) + folga];
  }
  const todos = quadros.flatMap(ch => series(painel, ch).flatMap(s => s.valores));
  let min = Math.min(...todos), max = Math.max(...todos);
  const folga = (max - min) * .06 || .5;
  return [min - folga, max + folga];
}

const ESQ = 62, ESQ_DIREITA = 10, DIR = 10, TOPO = 24, BASE = 24, VAO_H = 22, VAO_V = 18;

function desenhar(alvo, painel, quadros) {
  const largura = Math.max(300, Math.round(alvo.clientWidth || 760));
  const colunas = painel !== "sequencia" && quadros.length > 1 && largura >= 640 ? 2 : 1;
  const linhas = Math.ceil(quadros.length / colunas);
  // A coluna da direita compartilha o eixo y da esquerda, como no notebook (sharey).
  const util = largura - VAO_H * (colunas - 1) - (colunas - 1) * (ESQ - ESQ_DIREITA);
  const pw = util / colunas - ESQ - DIR;
  const hp = painel === "sequencia" ? (largura < 520 ? 230 : 300) : (largura < 520 ? 150 : 170);
  const hq = TOPO + hp + BASE;
  const altura = linhas * hq + (linhas - 1) * VAO_V + 18;
  const raiz = svg("svg", {viewBox: `0 0 ${largura} ${altura}`, role: "img",
    "aria-label": `${PAINEIS[painel].rotulo} ao longo do tempo, ${quadros.map(nome).join(", ")}`});
  const [min, max] = limites(painel, quadros);
  const {lista, casas: c} = marcas(min, max);
  const molduras = [];
  quadros.forEach((ch, i) => {
    const coluna = i % colunas, linha = Math.floor(i / colunas);
    const esq = coluna === 0 ? ESQ : ESQ + pw + DIR + VAO_H + ESQ_DIREITA;
    const y0 = linha * (hq + VAO_V), topo = y0 + TOPO;
    const X = t => esq + pw * t / DADOS.tempo_final;
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const grupo = svg("g", {class: "rz-quadro"});
    const recorte = `rz-recorte-${painel}-${i}`;
    const defs = svg("defs");
    const clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: esq, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: esq, y: topo, width: pw, height: hp, class: "rz-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    // Faixa cinza: região abaixo de R (painel 1) ou instantes com falta de ar (demais painéis).
    if (painel === "razao") dentro.append(svg("rect", {x: esq, y: Y(R), width: pw, height: topo + hp - Y(R), fill: COR.falta}));
    else if (painel === "sequencia") {
      const d = derivados[ch], e = DADOS.estrategias[ch];
      let trecho = [];
      const fechar = () => {
        if (trecho.length > 1) {
          const ida = trecho.map(k => `${X(TEMPO[k]).toFixed(1)},${Y(e.F_c[k]).toFixed(1)}`);
          const volta = trecho.slice().reverse().map(k => `${X(TEMPO[k]).toFixed(1)},${Y(d.equivalente[k]).toFixed(1)}`);
          dentro.append(svg("polygon", {points: [...ida, ...volta].join(" "), fill: COR.faltaSequencia}));
        }
        trecho = [];
      };
      for (let k = 0; k < N; k++) { if (d.equivalente[k] < e.F_c[k]) trecho.push(k); else fechar(); }
      fechar();
    } else for (const [a, b] of DADOS.estrategias[ch].falta_ar)
      dentro.append(svg("rect", {x: X(a), y: topo, width: Math.max(X(b) - X(a), 1), height: hp, fill: COR.falta}));
    for (const v of lista) {
      dentro.append(svg("line", {x1: esq, x2: esq + pw, y1: Y(v), y2: Y(v), class: "rz-grade"}));
      if (coluna === 0) grupo.append(svg("text", {x: esq - 6, y: Y(v) + 4, "text-anchor": "end", class: "rz-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c})));
    }
    for (let t = 0; t <= DADOS.tempo_final; t += 25) {
      dentro.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + hp, class: "rz-grade"}));
      if (linha === linhas - 1 || i + colunas >= quadros.length)
        grupo.append(svg("text", {x: X(t), y: topo + hp + 16, "text-anchor": "middle", class: "rz-eixo"}, t));
    }
    for (const t of DADOS.marcas) dentro.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + hp, class: "rz-marca"}));
    const lista_series = series(painel, ch);
    for (const s of lista_series) {
      const pontos = s.valores.map((v, k) => `${X(TEMPO[k]).toFixed(1)},${Y(v).toFixed(2)}`).join(" ");
      dentro.append(svg("polyline", {points: pontos, fill: "none", stroke: s.cor, "stroke-width": s.largura,
        "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
    }
    grupo.append(dentro, svg("rect", {x: esq, y: topo, width: pw, height: hp, class: "rz-moldura"}));
    if (coluna === 0) grupo.append(svg("text", {x: 12, y: topo + hp / 2, "text-anchor": "middle", class: "rz-eixo-nome",
      transform: `rotate(-90 12 ${topo + hp / 2})`}, PAINEIS[painel].eixo));
    grupo.append(svg("text", {x: esq + pw / 2, y: topo - 8, "text-anchor": "middle", class: "rz-titulo-quadro"},
      painel === "sequencia" ? `Quem avança primeiro · ${nome(ch)}` : nome(ch)));
    const cursor = svg("line", {y1: topo, y2: topo + hp, class: "rz-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    molduras.push({ch, esq, pw, topo, hp, X, cursor, series: lista_series});
  });
  raiz.append(svg("text", {x: largura / 2, y: altura - 2, "text-anchor": "middle", class: "rz-eixo"}, "Tempo (s)"));
  alvo.replaceChildren(raiz);
  return {raiz, largura, molduras};
}

function insights() {
  const c = DADOS.controladores, p = DADOS.parametros, base = DADOS.metricas_base;
  const par = "paralelo", rs = "razao_simples", lc = "limites_cruzados", dl = "duplo_limite";
  const variacoes = ORDEM.map(ch => metrica(ch, "variacao_comandos"));
  const segunda = DADOS.estrategias[par].falta_ar.find(([a]) => a > DADOS.marcas[1]);
  const itens = [
    ["O ar é a malha lenta, e no forno é ainda mais lenta",
      `O ensaio identificou o ar com θ ≈ ${casas(c.ar.theta, 1)} s e τ ≈ ${casas(c.ar.tau, 1)} s, contra θ ≈ ${casas(c.combustivel.theta, 1)} s e τ ≈ ${casas(c.combustivel.tau, 1)} s no gás. No Exemplo 1, o damper de ar ainda tem ${casas(p.atuador_ar_tau, 1)} s de dinâmica que o ensaio não mostrou. Sempre que gás e ar recebem o pedido ao mesmo tempo, o gás chega primeiro: nos pedidos em paralelo a falta de ar chega a ${casas(metrica(par, "falta_ar_max"), 1)}% (eram ${casas(base[par].falta_ar_max, 1)}% sem o damper e sem ruído).`],
    ["Razão simples: os dois atrasos em série",
      `Com r_a = R·F_c medido, o ar só começa a subir depois que o gás já subiu, e o atraso da malha de gás se soma ao da malha de ar. É o pior caso: ${casas(metrica(rs, "falta_ar_max"), 1)}% de falta de ar por ${casas(metrica(rs, "tempo_falta_ar"), 1)} s. Na descida acontece o inverso: o ar demora a cair e sobra ${casas(metrica(rs, "excesso_ar_max"), 1)}% de ar.`],
    ["Limites cruzados: a proteção vem da medição, não do modelo",
      `r_c = min(D, F_a/R) faz o gás esperar o ar medido na subida, e r_a = max(R·D, R·F_c) faz o ar esperar o gás na descida. O damper fora do modelo não quebra essa ordem, porque os seletores usam vazões medidas. A falta máxima de ${casas(metrica(lc, "falta_ar_max"), 2)}% fica abaixo da tolerância de ${casas(100 * DADOS.tolerancia_falta, 1)}%: é só o ruído de medição (σ = ${casas(p.ruido_ar, 2)} mil Nm³/h), e o tempo com falta é zero.`],
    ["O preço da segurança: gás mais lento e excesso de ar",
      `O IAE do combustível sobe de ${casas(metrica(par, "IAE_combustivel"), 1)} para ${casas(metrica(lc, "IAE_combustivel"), 1)} (+${casas(100 * (metrica(lc, "IAE_combustivel") / metrica(par, "IAE_combustivel") - 1), 0)}%): é o tempo em que o gás espera o ar. O excesso transitório chega a ${casas(metrica(lc, "excesso_ar_max"), 1)}%. Ar a mais é aquecido e sai pela chaminé: custa eficiência e aumenta NOx, mas não é perigoso como a falta de ar.`],
    ["Duplo limite: menos excesso, muito mais lento",
      `As folgas k2 = ${casas(100 * p.folgas[1], 0)}% e k3 = ${casas(100 * p.folgas[2], 0)}% prendem gás e ar um ao outro: o excesso cai para ${casas(metrica(dl, "excesso_ar_max"), 1)}%, mas as vazões sobem em rampa e o IAE vai a ${casas(metrica(dl, "IAE_combustivel"), 1)} (${casas(metrica(dl, "IAE_combustivel") / metrica(par, "IAE_combustivel"), 1)}× o dos pedidos em paralelo). O gás mal chega à demanda antes de ela voltar a 10. Folgas maiores ou malhas mais rápidas aceleram.`],
    ...(segunda ? [["Por que falta ar de novo depois da descida (pedidos em paralelo)",
      `Entre ${casas(segunda[0], 0)} s e ${casas(segunda[1], 0)} s a razão dos pedidos em paralelo volta a ficar abaixo de R. O PI do ar foi sintonizado sem o damper: ao reduzir, ele fecha demais a válvula (${casas(DADOS.estrategias[par].u_a_min_descida, 1)}% contra ${casas(DADOS.ponto_operacao.ar[0], 1)}% de regime) e o ar fica abaixo do gás por alguns segundos. Nos limites cruzados essa janela não aparece, porque a referência do ar acompanha o gás medido enquanto ele ainda está caindo.`]] : []),
    ["Ruído: por que as válvulas se mexem tanto",
      `Com σ = ${casas(p.ruido_combustivel, 2)} mil Nm³/h nas duas medições, a variação das aberturas passa de ~${casas(base[par].variacao_comandos, 0)}% no cenário sem ruído para ${casas(Math.min(...variacoes), 0)}–${casas(Math.max(...variacoes), 0)}%. A razão simples é a que mais mexe (${casas(metrica(rs, "variacao_comandos"), 0)}%): r_a = R·F_c medido multiplica o ruído do gás por R = ${casas(R, 1)} antes de entrar na malha de ar.`],
  ];
  const lista = criar("div", {classe: "rz-insights-lista"});
  for (const [titulo, texto] of itens) lista.append(criar("article", {}, criar("h4", {texto: titulo}), criar("p", {texto})));
  return criar("section", {classe: "rz-insights", "aria-label": "Por que esses resultados"},
    criar("h3", {texto: "Por que esses resultados?"}), lista);
}

function amostra(tipo, cor) {
  const i = criar("i", {"aria-hidden": "true", classe: `rz-amostra rz-${tipo}`});
  if (tipo === "faixa") i.style.background = cor; else i.style.borderTopColor = cor;
  return i;
}

export function montarRazao(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "rz-lab", "aria-label": "Controle de razão, Exemplo 1"});
  const estado = {painel: "razao", visiveis: new Set(ORDEM), sequencia: "limites_cruzados"};

  // Coluna lateral: estratégias, painel da sequência, exportação e projeto.
  const lateral = criar("div", {classe: "rz-controles"});
  lateral.append(criar("h3", {texto: "Exemplo 1 · forno"}));
  const grupo = criar("fieldset", {classe: "rz-estrategias"}, criar("legend", {texto: "Estratégias nos painéis"}));
  for (const ch of ORDEM) {
    const marca = criar("input", {type: "checkbox", value: ch});
    marca.checked = true;
    marca.addEventListener("change", () => {
      if (marca.checked) estado.visiveis.add(ch); else estado.visiveis.delete(ch);
      if (!estado.visiveis.size) { estado.visiveis.add(ch); marca.checked = true; }
      redesenhar();
    });
    grupo.append(criar("label", {}, marca, document.createTextNode(nome(ch))));
  }
  const seletor = criar("select", {id: "rz-sequencia"});
  for (const ch of ORDEM) seletor.append(criar("option", {value: ch, texto: nome(ch)}));
  seletor.value = estado.sequencia;
  seletor.addEventListener("change", () => { estado.sequencia = seletor.value; redesenhar(); });
  const campoSequencia = criar("div", {classe: "rz-campo", hidden: ""},
    criar("label", {for: "rz-sequencia", texto: "Estratégia em “quem avança primeiro”"}), seletor);
  const csv = criar("button", {type: "button", classe: "rz-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "rz-botao rz-neutro", texto: "Baixar JSON"});
  const c = DADOS.controladores, id = DADOS.identificacao, p = DADOS.parametros;
  const projeto = criar("dl", {classe: "rz-projeto"});
  for (const [t, v] of [
    ["Modelo do gás", `${id.combustivel.escolhido} · FIT ${casas(id.combustivel.fit_validacao, 1)}%`],
    ["Modelo do ar", `${id.ar.escolhido} · FIT ${casas(id.ar.fit_validacao, 1)}%`],
    ["PI do gás", `Kc ${casas(c.combustivel.Kc, 3)} · Ti ${casas(c.combustivel.Ti, 2)} s`],
    ["PI do ar", `Kc ${casas(c.ar.Kc, 3)} · Ti ${casas(c.ar.Ti, 2)} s`],
    ["IMC λ", `${casas(p.tempo_imc, 0)} s nas duas malhas`],
    ["Razão-alvo R", casas(R, 1)],
    ["Demanda D", "10 → 15 (20 s) → 10 (110 s)"],
    ["Damper de ar", `${casas(p.atuador_ar_tau, 1)} s, não visto no ensaio`],
    ["Ruído das medições", `σ = ${casas(p.ruido_ar, 2)} mil Nm³/h`],
    ["Folgas k1…k4", p.folgas.map(f => casas(f, 2)).join(" · ")],
  ]) projeto.append(criar("dt", {texto: t}), criar("dd", {texto: v}));
  lateral.append(grupo, campoSequencia, criar("div", {classe: "rz-acoes"}, csv, json),
    criar("h4", {texto: "Projeto do notebook"}), projeto);

  // Coluna principal: abas dos painéis, figura, tabela e leitura dos resultados.
  const abas = criar("div", {classe: "rz-abas", role: "tablist", "aria-label": "Painéis"});
  const botoes = {};
  for (const [chave, info] of Object.entries(PAINEIS)) {
    const b = criar("button", {type: "button", role: "tab", id: `rz-aba-${chave}`, "aria-controls": "rz-figura", texto: info.rotulo});
    b.addEventListener("click", () => { estado.painel = chave; redesenhar(); });
    b.addEventListener("keydown", evento => {
      const chaves = Object.keys(PAINEIS), atual = chaves.indexOf(chave);
      const passo = {ArrowRight: 1, ArrowLeft: -1}[evento.key];
      if (!passo) return;
      evento.preventDefault();
      const proxima = chaves[(atual + passo + chaves.length) % chaves.length];
      estado.painel = proxima; redesenhar(); botoes[proxima].focus();
    });
    botoes[chave] = b; abas.append(b);
  }
  const pergunta = criar("p", {classe: "rz-pergunta"});
  const legenda = criar("div", {classe: "rz-legenda"});
  const grafico = criar("div", {classe: "rz-grafico"});
  const leitura = criar("div", {classe: "rz-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "rz-figura", id: "rz-figura", role: "tabpanel"},
    pergunta, legenda, criar("div", {classe: "rz-tela"}, grafico, leitura),
    nota);

  const tabela = criar("table", {}, criar("caption", {texto: "Métricas do Exemplo 1 (tabela_metricas do notebook)"}));
  const colunas = [["IAE_combustivel", "IAE comb.", "vazão·s", 2], ["falta_ar_max", "Falta de ar máx.", "%", 2],
    ["tempo_falta_ar", "Tempo c/ falta", "s", 1], ["excesso_ar_max", "Excesso de ar máx.", "%", 2],
    ["variacao_comandos", "Var. aberturas", "%", 1]];
  tabela.append(criar("thead", {}, criar("tr", {}, criar("th", {scope: "col", texto: "Estratégia"}),
    ...colunas.map(([, t, u]) => criar("th", {scope: "col"}, document.createTextNode(t), criar("small", {texto: u}))))));
  const corpo = criar("tbody");
  const melhores = Object.fromEntries(colunas.map(([campo]) => [campo, Math.min(...ORDEM.map(ch => metrica(ch, campo)))]));
  for (const ch of ORDEM) corpo.append(criar("tr", {}, criar("th", {scope: "row", texto: nome(ch)}),
    ...colunas.map(([campo, , , n]) => {
      const v = metrica(ch, campo);
      return criar("td", {classe: Math.abs(v - melhores[campo]) < 1e-9 ? "rz-melhor" : "", texto: casas(v, n)});
    })));
  tabela.append(corpo);
  const semFalta = ORDEM.filter(ch => metrica(ch, "tempo_falta_ar") === 0).map(nome);
  const resumo = criar("p", {classe: "rz-estado", role: "status",
    texto: `Sem tempo com falta de ar: ${semFalta.join(" e ") || "nenhuma estratégia"}. Destaque = melhor valor de cada coluna. A falta de ar e o excesso são relativos ao ar necessário R·F_c.`});

  const rodape = criar("p", {classe: "rz-origem"});
  rodape.append(document.createTextNode(`Séries calculadas pelo próprio notebook (${DADOS.exemplo}), com o mesmo ruído e a mesma semente. Amostras a cada ${casas(DADOS.passo, 1)} s.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Abrir na toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));

  const principal = criar("div", {classe: "rz-resultados"}, abas, figura,
    criar("div", {classe: "rz-tabela"}, tabela), resumo, insights());
  raiz.append(criar("div", {classe: "rz-bancada"}, lateral, principal), rodape);
  pai.append(raiz);

  let desenho = null;
  function quadros() {
    return estado.painel === "sequencia" ? [estado.sequencia] : ORDEM.filter(ch => estado.visiveis.has(ch));
  }
  function redesenhar() {
    const info = PAINEIS[estado.painel];
    for (const [chave, b] of Object.entries(botoes)) {
      b.setAttribute("aria-selected", String(chave === estado.painel));
      b.tabIndex = chave === estado.painel ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", `rz-aba-${estado.painel}`);
    campoSequencia.hidden = estado.painel !== "sequencia";
    grupo.disabled = estado.painel === "sequencia";
    pergunta.textContent = info.pergunta;
    nota.textContent = "A demanda de gás sobe de 10 para 15 mil Nm³/h em 20 s e volta a 10 em 110 s (linhas pontilhadas). "
      + (estado.painel === "sequencia" ? "Escolha a estratégia na coluna ao lado. " : "Mesma escala em todos os quadros. ")
      + "Passe o cursor sobre o gráfico para ler os valores.";
    legenda.replaceChildren(...info.legenda.map(([tipo, cor, texto]) =>
      criar("span", {}, amostra(tipo, cor), document.createTextNode(texto))));
    desenho = desenhar(grafico, estado.painel, quadros());
    soltar();
  }
  function ler(evento) {
    if (!desenho) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) * desenho.largura / caixa.width;
    const quadro = desenho.molduras.find(m => x >= m.esq && x <= m.esq + m.pw);
    if (!quadro) { soltar(); return; }
    const k = Math.min(N - 1, Math.max(0, Math.round((x - quadro.esq) / quadro.pw * DADOS.tempo_final / DADOS.passo)));
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", m.X(TEMPO[k])); m.cursor.setAttribute("x2", m.X(TEMPO[k]));
      m.cursor.setAttribute("visibility", "visible");
    }
    const linhas = [criar("b", {texto: `t = ${casas(TEMPO[k], 1)} s`})];
    for (const m of desenho.molduras) {
      const e = DADOS.estrategias[m.ch];
      const falta = e.falta_ar.some(([a, b]) => TEMPO[k] >= a && TEMPO[k] <= b);
      const valores = m.series.map(s => `${s.nome} ${casas(s.valores[k], estado.painel === "razao" ? 3 : 2)}`).join(" · ");
      const linha = criar("span", {}, criar("strong", {texto: `${nome(m.ch)}: `}), document.createTextNode(valores));
      if (falta) linha.append(criar("em", {texto: " falta de ar"}));
      linhas.push(linha);
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("rz-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
  }
  function soltar() {
    leitura.hidden = true;
    desenho?.molduras.forEach(m => m.cursor.setAttribute("visibility", "hidden"));
  }
  let largura = 0;
  const observador = new ResizeObserver(() => {
    if (Math.abs(grafico.clientWidth - largura) < 4) return;
    largura = grafico.clientWidth;
    redesenhar();
  });
  observador.observe(grafico);
  grafico.addEventListener("pointermove", ler);
  grafico.addEventListener("pointerleave", soltar);
  csv.addEventListener("click", () => {
    const sinais = ["F_c", "F_a", "r_c", "r_a", "u_c", "u_a"];
    const cab = ["tempo (s)", "D", "R", ...ORDEM.flatMap(ch => sinais.map(s => `${s} ${nome(ch)}`))];
    const linhas = TEMPO.map((t, k) => [casas(t, 1).replace(",", "."), DADOS.D[k], R,
      ...ORDEM.flatMap(ch => sinais.map(s => DADOS.estrategias[ch][s][k]))].join(","));
    baixar("razao-exemplo-1.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    const saida = {ensaio: DADOS.exemplo, origem: DADOS.origem, razao: R, parametros: DADOS.parametros,
      identificacao: DADOS.identificacao, controladores: DADOS.controladores, ponto_operacao: DADOS.ponto_operacao,
      metricas: Object.fromEntries(ORDEM.map(ch => [ch, DADOS.estrategias[ch].metricas])),
      falta_de_ar_s: Object.fromEntries(ORDEM.map(ch => [ch, DADOS.estrategias[ch].falta_ar])),
      metricas_sem_damper_e_sem_ruido: DADOS.metricas_base};
    baixar("razao-exemplo-1.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  redesenhar();
  return () => { observador.disconnect(); raiz.remove(); };
}
