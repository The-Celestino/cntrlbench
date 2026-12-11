// Laboratório de controle por antecipação (feedforward) + PI.
// Reproduz `comparar(...)` do notebook estrategias/02_antecipacao/toolbox.ipynb:
// os blocos discretos e o ruído vêm de antecipacao-dados.js (gerado pelo notebook)
// e a malha é percorrida amostra a amostra, na mesma ordem de `simular_malha`.
import {DADOS} from "./antecipacao-dados.js";

export const CENARIOS = ["Só PI", "Só antecipação", "PI + antecipação"];
export const ESTILOS = {
  "Só PI": {cor: "#000000", traco: "", largura: 1.9},
  "Só antecipação": {cor: "#00ff02", traco: "7 4", largura: 1.5},
  "PI + antecipação": {cor: "#000cff", traco: "", largura: 1.9},
};
// Faixas e passos dos controles do notebook (widgets da célula "Comparar as ações"),
// na ordem do painel: queda, atraso, efeito real, compensador e λ. O ruído vem por último.
export const PARAMETROS = {
  queda: {nome: "Queda da alimentação", inicial: .2, minimo: .1, maximo: .4, passo: .05, casas: 2},
  atraso_medida: {nome: "Atraso da medida", unidade: "u.t.", inicial: 0, minimo: 0, maximo: 8, passo: .5, casas: 1},
  fator_ganho: {nome: "Efeito real da alimentação", unidade: "× modelo", inicial: 1, minimo: .7, maximo: 1.3, passo: .1, casas: 1},
  tempo_imc: {nome: "IMC λ", unidade: "u.t.", inicial: 4, minimo: 1, maximo: 12, passo: 1, casas: 0},
  fator_ruido: {nome: "Ruído branco da medição", unidade: "× nominal", inicial: 1, minimo: 0, maximo: 4, passo: .25, casas: 2},
};
export const COMPENSADOR_INICIAL = "Dinâmico (identificado)";
const INICIO_QUEDA = 10, FIM_QUEDA = 35;

class Bloco {
  constructor({A, B, C, D}, escala = 1) {
    this.A = A; this.B = B.map(l => l[0]); this.C = C[0].map(v => v * escala);
    this.D = D[0][0] * escala; this.x = new Array(A.length).fill(0);
  }
  saida(u) { return this.C.reduce((s, c, i) => s + c * this.x[i], this.D * u); }
  avancar(u) {
    const x = this.x;
    this.x = this.A.map((linha, i) => linha.reduce((s, a, j) => s + a * x[j], this.B[i] * u));
  }
}

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    const v = p[id];
    if (!Number.isFinite(v) || v < f.minimo - 1e-9 || v > f.maximo + 1e-9)
      throw new RangeError(`${f.nome}: use um valor entre ${f.minimo} e ${f.maximo}.`);
  }
  if (!Object.hasOwn(DADOS.compensadores, p.compensador))
    throw new RangeError("Escolha um compensador da lista.");
}

export function sintonizar(tempoImc) {
  const {K, tau, theta} = DADOS.modelo_reduzido;
  return {Kc: tau / (K * (tempoImc + theta)), Ti: tau};
}

export function simular(p) {
  p = {fator_ruido: 1, ...p};
  conferir(p);
  const dt = DADOS.passo, n = Math.round(DADOS.tempo_final / dt) + 1;
  const tempo = Array.from({length: n}, (_, k) => k * dt);
  const d = tempo.map(t => (t >= INICIO_QUEDA && t < FIM_QUEDA ? -p.queda : 0));
  const atrasoMedida = Math.round(p.atraso_medida / dt);
  const dm = tempo.map((_, k) => (k >= atrasoMedida ? d[k - atrasoMedida] : 0) + p.fator_ruido * DADOS.ruido_d[k]);
  const pi = sintonizar(p.tempo_imc);
  const compensador = DADOS.compensadores[p.compensador];
  const resultados = {};
  for (const nome of CENARIOS) {
    const usaPI = nome !== "Só antecipação", usaF = nome !== "Só PI";
    const acao = new Bloco(DADOS.planta.acao);
    const carga = new Bloco(DADOS.planta.perturbacao, p.fator_ganho);
    const F = new Bloco(compensador);
    let integral = 0;
    const y = new Array(n), u = new Array(n), uff = new Array(n), ufb = new Array(n);
    for (let k = 0; k < n; k++) {
      const entradaF = k >= compensador.atraso ? dm[k - compensador.atraso] : 0;
      uff[k] = usaF ? F.saida(entradaF) : 0;
      y[k] = acao.saida(0) + carga.saida(d[k]);
      const erro = 0 - y[k];
      ufb[k] = usaPI ? pi.Kc * erro + integral : 0;
      u[k] = ufb[k] + uff[k];
      acao.avancar(u[k]); carga.avancar(d[k]); F.avancar(entradaF);
      if (usaPI) integral += pi.Kc * dt / pi.Ti * erro;
    }
    resultados[nome] = {y, u, uff, ufb, metricas: avaliar(tempo, y, u)};
  }
  return {parametros: {...p}, tempo, d, dm, pi, compensador, resultados};
}

// Mesmas métricas de `avaliar_desempenho`: IAE (trapézios), maior desvio, erro final e variação do comando.
export function avaliar(tempo, y, u) {
  let iae = 0, maior = 0, soma = 0, contagem = 0, variacao = 0;
  const ultimo = tempo.at(-1), final = ultimo - .05 * (ultimo - tempo[0]);
  for (let k = 0; k < tempo.length; k++) {
    const erro = -y[k];
    maior = Math.max(maior, Math.abs(erro));
    if (k) {
      iae += (tempo[k] - tempo[k - 1]) * (Math.abs(erro) + Math.abs(y[k - 1])) / 2;
      variacao += Math.abs(u[k] - u[k - 1]);
    }
    if (tempo[k] >= final) { soma += erro; contagem++; }
  }
  return {IAE: iae, maior_desvio: maior, erro_final: soma / contagem, variacao_comando: variacao};
}

const formatar = (v, casas = 3) => v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas});
const sinal = v => (v > 0 ? "+" : "") + formatar(v, 3);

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

function baixar(nome, conteudo, tipo) {
  const endereco = URL.createObjectURL(new Blob(conteudo, {type: tipo}));
  const ancora = criar("a", {href: endereco, download: nome});
  document.body.append(ancora); ancora.click(); ancora.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

// Três painéis com o mesmo eixo de tempo, como em `mostrar_respostas`.
const ESQ = 58, DIR = 14, VAO = 40, TOPO = 24;
const NS = "http://www.w3.org/2000/svg";

function svg(tag, atributos = {}, texto) {
  const no = document.createElementNS(NS, tag);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function escala(valores) {
  let min = Math.min(...valores), max = Math.max(...valores);
  if (max - min < 1e-9) { min -= .05; max += .05; }
  const folga = (max - min) * .1;
  return [min - folga, max + folga];
}

function marcas(min, max) {
  const bruto = (max - min) / 4, potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
  const lista = [];
  for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-12; v += passo) lista.push(Math.abs(v) < 1e-12 ? 0 : v);
  return {lista, casas: Math.max(0, -Math.floor(Math.log10(passo) + 1e-9))};
}

function desenhar(alvo, sim, visiveis) {
  // Desenha na largura real do contêiner para manter o texto legível em telas estreitas.
  const LARGURA = Math.max(300, Math.round(alvo.clientWidth || 760));
  const ALTURAS = LARGURA < 520 ? [80, 150, 150] : [96, 168, 168];
  const X = t => ESQ + (LARGURA - ESQ - DIR) * t / DADOS.tempo_final;
  const paineis = [
    {titulo: "Alimentação (d)", series: [
      {nome: "d medida", valores: sim.dm, cor: "#9aa7b3", largura: 1},
      {nome: "d real", valores: sim.d, cor: "#000000", largura: 1.8}]},
    {titulo: "Desvio da vazão (y)", series: [
      {nome: "Setpoint (r)", valores: sim.tempo.map(() => 0), cor: "#e00000", traco: "6 4", largura: 1.6},
      ...CENARIOS.filter(n => visiveis.has(n)).map(n => ({nome: n, valores: sim.resultados[n].y, ...ESTILOS[n]}))]},
    {titulo: "Válvula (u)", series: CENARIOS.filter(n => visiveis.has(n))
      .map(n => ({nome: n, valores: sim.resultados[n].u, ...ESTILOS[n]}))},
  ];
  const altura = TOPO + ALTURAS.reduce((a, b) => a + b) + VAO * (ALTURAS.length - 1) + 34;
  const raiz = svg("svg", {viewBox: `0 0 ${LARGURA} ${altura}`, role: "img",
    "aria-label": "Alimentação, desvio da vazão e comando da válvula ao longo do tempo"});
  let topo = TOPO;
  const faixas = [];
  paineis.forEach((painel, i) => {
    const h = ALTURAS[i];
    const todos = painel.series.flatMap(s => s.valores);
    const [min, max] = todos.length ? escala(todos) : [-1, 1];
    const Y = v => topo + h - (v - min) / (max - min) * h;
    const grupo = svg("g", {class: "ff-painel"});
    grupo.append(svg("rect", {x: ESQ, y: topo, width: LARGURA - ESQ - DIR, height: h, class: "ff-area"}));
    const {lista, casas} = marcas(min, max);
    for (const v of lista) {
      grupo.append(svg("line", {x1: ESQ, x2: LARGURA - DIR, y1: Y(v), y2: Y(v), class: "ff-grade"}));
      grupo.append(svg("text", {x: ESQ - 7, y: Y(v) + 4, "text-anchor": "end", class: "ff-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas})));
    }
    for (let t = 0; t <= DADOS.tempo_final; t += 10) {
      grupo.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + h, class: "ff-grade"}));
      if (i === paineis.length - 1)
        grupo.append(svg("text", {x: X(t), y: topo + h + 17, "text-anchor": "middle", class: "ff-eixo"}, t));
    }
    for (const t of new Set([INICIO_QUEDA, INICIO_QUEDA + sim.parametros.atraso_medida]))
      grupo.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + h, class: "ff-marca"}));
    grupo.append(svg("text", {x: ESQ, y: topo - 8, class: "ff-titulo-painel"}, painel.titulo));
    for (const s of painel.series) {
      const pontos = s.valores.map((v, k) => `${X(sim.tempo[k]).toFixed(1)},${Y(v).toFixed(2)}`).join(" ");
      grupo.append(svg("polyline", {points: pontos, fill: "none", stroke: s.cor,
        "stroke-width": s.largura, "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
    }
    raiz.append(grupo);
    faixas.push({topo, h, Y, series: painel.series, titulo: painel.titulo});
    topo += h + VAO;
  });
  raiz.append(svg("text", {x: ESQ + (LARGURA - ESQ - DIR) / 2, y: altura - 3, "text-anchor": "middle", class: "ff-eixo"}, "Tempo (u.t.)"));
  const cursor = svg("line", {y1: TOPO, y2: topo - VAO, class: "ff-cursor", visibility: "hidden"});
  raiz.append(cursor);
  alvo.replaceChildren(raiz);
  return {raiz, cursor, faixas, LARGURA, X};
}

function campoDeslizante(id, f) {
  const entrada = criar("input", {type: "range", id: `ff-${id}`, min: f.minimo, max: f.maximo, step: f.passo, value: f.inicial});
  const valor = criar("output", {for: `ff-${id}`, classe: "ff-valor"});
  const rotulo = criar("label", {for: `ff-${id}`, classe: "ff-rotulo"}, criar("span", {texto: f.nome}), valor);
  const escrever = () => {
    valor.textContent = `${formatar(entrada.valueAsNumber, f.casas)}${f.unidade ? " " + f.unidade : ""}`;
  };
  escrever();
  entrada.addEventListener("input", escrever);
  const limites = criar("div", {classe: "ff-limites", "aria-hidden": "true"},
    criar("span", {texto: formatar(f.minimo, f.casas)}), criar("span", {texto: formatar(f.maximo, f.casas)}));
  return {no: criar("div", {classe: "ff-campo"}, rotulo, entrada, limites), entrada, escrever};
}

export function montarAntecipacao(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const painel = criar("section", {classe: "ff-lab", "aria-label": "Laboratório de antecipação"});
  const campos = {};
  const controles = criar("form", {classe: "ff-controles"});
  controles.append(criar("h3", {texto: "Parâmetros do ensaio"}));
  for (const id of ["queda", "atraso_medida", "fator_ganho"]) {
    campos[id] = campoDeslizante(id, PARAMETROS[id]);
    controles.append(campos[id].no);
  }
  const seletor = criar("select", {id: "ff-compensador"});
  for (const nome of Object.keys(DADOS.compensadores)) seletor.append(criar("option", {value: nome, texto: nome}));
  seletor.value = COMPENSADOR_INICIAL;
  controles.append(criar("div", {classe: "ff-campo"}, criar("label", {for: "ff-compensador", classe: "ff-rotulo"},
    criar("span", {texto: "Compensador"})), seletor));
  for (const id of ["tempo_imc", "fator_ruido"]) {
    campos[id] = campoDeslizante(id, PARAMETROS[id]);
    controles.append(campos[id].no);
  }
  const restaurar = criar("button", {type: "button", classe: "ff-botao ff-neutro", texto: "Restaurar padrão"});
  const csv = criar("button", {type: "button", classe: "ff-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "ff-botao ff-neutro", texto: "Baixar JSON"});
  controles.append(criar("div", {classe: "ff-acoes"}, restaurar, csv, json));
  const projeto = criar("dl", {classe: "ff-projeto"});
  const avisos = criar("p", {classe: "ff-aviso", hidden: ""});
  controles.append(projeto, avisos);

  const legenda = criar("fieldset", {classe: "ff-legenda"}, criar("legend", {texto: "Curvas"}));
  const visiveis = new Set(CENARIOS);
  for (const nome of CENARIOS) {
    const marca = criar("input", {type: "checkbox", value: nome});
    marca.checked = true;
    const amostra = criar("i", {"aria-hidden": "true"});
    amostra.style.borderTopColor = ESTILOS[nome].cor;
    amostra.style.borderTopStyle = ESTILOS[nome].traco ? "dashed" : "solid";
    legenda.append(criar("label", {}, marca, amostra, document.createTextNode(nome)));
    marca.addEventListener("change", () => {
      if (marca.checked) visiveis.add(nome); else visiveis.delete(nome);
      atualizar();
    });
  }
  const fixa = criar("span", {classe: "ff-fixa"}, criar("i", {"aria-hidden": "true"}), document.createTextNode("Setpoint (r)"));
  legenda.append(fixa);
  const grafico = criar("div", {classe: "ff-grafico"});
  const leitura = criar("div", {classe: "ff-leitura", hidden: "", "aria-hidden": "true"});
  const quadro = criar("figure", {classe: "ff-figura"}, legenda, criar("div", {classe: "ff-tela"}, grafico, leitura),
    criar("figcaption", {texto: "A alimentação cai em 10 u.t. e volta em 35 u.t. As linhas pontilhadas marcam a queda e a chegada da medida ao compensador. Passe o cursor sobre o gráfico para ler os valores."}));
  const tabela = criar("table", {}, criar("caption", {texto: "Desempenho de cada arranjo"}));
  tabela.append(criar("thead", {}, criar("tr", {},
    ...["Cenário", "IAE", "Maior desvio", "Erro final", "Var. comando"].map(t => criar("th", {scope: "col", texto: t})))));
  const corpo = criar("tbody");
  tabela.append(corpo);
  const estado = criar("p", {classe: "ff-estado", role: "status"});
  const resultados = criar("div", {classe: "ff-resultados"}, quadro, criar("div", {classe: "ff-tabela"}, tabela), estado);
  const experimente = criar("details", {classe: "ff-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Deixe o atraso em 0 e o efeito real em 1. Quem abre a válvula primeiro?",
    "Mude o efeito real para 1,3. O que sobra na curva só antecipação até 35 u.t.? E com o PI junto?",
    "Aumente o atraso. A partir de quanto a antecipação deixa de evitar o primeiro pico?",
    "Troque o compensador e compare o maior desvio e a variação do comando: o avanço também amplifica o ruído da medida.",
    "Mude λ. O que muda no PI e o que continua igual na antecipação?",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  resultados.append(experimente);
  const rodape = criar("p", {classe: "ff-origem"});
  rodape.append(document.createTextNode(`Modelos identificados e compensadores calculados pelo notebook de antecipação (canal da válvula: ${DADOS.identificacao.escolhido}, FIT de validação ${formatar(DADOS.identificacao.fit_validacao, 1)}%; canal da alimentação: ${DADOS.identificacao.perturbacao}, FIT ${formatar(DADOS.identificacao.fit_validacao_perturbacao, 1)}%). O campo de ruído escala a mesma sequência branca do notebook, com σ nominal ${formatar(DADOS.ruido_medida, 3)} e semente ${DADOS.semente}.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));
  painel.append(criar("div", {classe: "ff-bancada"}, controles, resultados), rodape);
  pai.append(painel);

  let atual = null, desenho = null;
  function parametros() {
    return {queda: campos.queda.entrada.valueAsNumber, atraso_medida: campos.atraso_medida.entrada.valueAsNumber,
      fator_ganho: campos.fator_ganho.entrada.valueAsNumber, compensador: seletor.value,
      tempo_imc: campos.tempo_imc.entrada.valueAsNumber, fator_ruido: campos.fator_ruido.entrada.valueAsNumber};
  }
  function atualizar() {
    try {
      atual = simular(parametros());
    } catch (erro) {
      estado.textContent = erro.message;
      return;
    }
    desenho = desenhar(grafico, atual, visiveis);
    corpo.replaceChildren(...CENARIOS.map(nome => {
      const m = atual.resultados[nome].metricas;
      const linha = criar("tr", {}, criar("th", {scope: "row"}, criar("i", {"aria-hidden": "true"}), document.createTextNode(nome)),
        ...[m.IAE, m.maior_desvio, m.erro_final, m.variacao_comando].map((v, i) => criar("td", {texto: formatar(v, i ? 4 : 3)})));
      const amostra = linha.querySelector("i");
      amostra.style.borderTopColor = ESTILOS[nome].cor;
      amostra.style.borderTopStyle = ESTILOS[nome].traco ? "dashed" : "solid";
      return linha;
    }));
    const melhor = CENARIOS.reduce((a, b) => (atual.resultados[a].metricas.IAE <= atual.resultados[b].metricas.IAE ? a : b));
    estado.textContent = `Menor IAE neste ensaio: ${melhor}.`;
    const F = atual.compensador;
    projeto.replaceChildren(...[
      ["PI (IMC)", `Kc = ${formatar(atual.pi.Kc, 3)} · Ti = ${formatar(atual.pi.Ti, 3)} u.t.`],
      ["F(0)", formatar(F.F0, 4)], ["F(∞)", formatar(F.Finf, 4)],
      ["Atraso de F", `${formatar(F.atraso_ut, 3)} u.t.`],
      ["u_ff final", sinal(F.F0 * -atual.parametros.queda)],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    avisos.textContent = F.avisos.join(" ");
    avisos.hidden = !F.avisos.length;
  }
  function ler(evento) {
    if (!desenho || !atual) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const {LARGURA, X} = desenho;
    const x = (evento.clientX - caixa.left) * LARGURA / caixa.width;
    if (x < ESQ || x > LARGURA - DIR) { soltar(); return; }
    const t = (x - ESQ) / (LARGURA - ESQ - DIR) * DADOS.tempo_final;
    const k = Math.round(t / DADOS.passo);
    desenho.cursor.setAttribute("x1", X(atual.tempo[k])); desenho.cursor.setAttribute("x2", X(atual.tempo[k]));
    desenho.cursor.setAttribute("visibility", "visible");
    const linhas = [`<b>t = ${formatar(atual.tempo[k], 2)} u.t.</b>`];
    for (const faixa of desenho.faixas) for (const s of faixa.series) {
      if (s.nome === "Setpoint (r)") continue;
      linhas.push(`<span><i style="background:${s.cor}"></i>${faixa.titulo.split(" (")[0]} · ${s.nome}: ${sinal(s.valores[k])}</span>`);
    }
    leitura.innerHTML = linhas.join("");
    leitura.hidden = false;
    const relativo = (evento.clientX - caixa.left) / caixa.width;
    leitura.classList.toggle("ff-esquerda", relativo > .55);
  }
  function soltar() {
    leitura.hidden = true;
    desenho?.cursor.setAttribute("visibility", "hidden");
  }
  let largura = 0;
  new ResizeObserver(() => {
    if (!atual || Math.abs(grafico.clientWidth - largura) < 4) return;
    largura = grafico.clientWidth;
    desenho = desenhar(grafico, atual, visiveis);
  }).observe(grafico);
  grafico.addEventListener("pointermove", ler);
  grafico.addEventListener("pointerleave", soltar);
  for (const campo of Object.values(campos)) campo.entrada.addEventListener("input", atualizar);
  seletor.addEventListener("change", atualizar);
  restaurar.addEventListener("click", () => {
    for (const [id, f] of Object.entries(PARAMETROS)) { campos[id].entrada.value = f.inicial; campos[id].escrever(); }
    seletor.value = COMPENSADOR_INICIAL;
    atualizar();
  });
  csv.addEventListener("click", () => {
    if (!atual) return;
    const cab = ["tempo (u.t.)", "d real", "d medida", ...CENARIOS.flatMap(n => [`y ${n}`, `u ${n}`, `u_fb ${n}`, `u_ff ${n}`])];
    const linhas = atual.tempo.map((t, k) => [t.toFixed(2), atual.d[k], atual.dm[k],
      ...CENARIOS.flatMap(n => ["y", "u", "ufb", "uff"].map(c => atual.resultados[n][c][k]))].join(","));
    baixar("antecipacao.csv", ["﻿", cab.map(c => `"${c}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!atual) return;
    const saida = {ensaio: "Antecipação + PI · compressor com reciclo", origem: DADOS.origem,
      parametros: atual.parametros, ruido_medida: DADOS.ruido_medida * atual.parametros.fator_ruido, semente: DADOS.semente,
      pi: atual.pi, compensador: {F0: atual.compensador.F0, Finf: atual.compensador.Finf, atraso: atual.compensador.atraso_ut},
      metricas: Object.fromEntries(CENARIOS.map(n => [n, atual.resultados[n].metricas]))};
    baixar("antecipacao.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  atualizar();
  return () => painel.remove();
}
