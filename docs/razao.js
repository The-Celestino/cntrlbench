// Controle de razão · Exemplo 1 do notebook estrategias/03_razao_limites_cruzados/toolbox.ipynb.
// Reproduz `executar_exemplo1(...)` do notebook: plantas, modelos identificados, ruído e casos de
// referência vêm de razao-dados.js (gerado por estudos/gerar_razao.py) e a malha é percorrida
// amostra a amostra, na mesma ordem de `simular_razao`.
import {DADOS} from "./razao-dados.js";

export const ORDEM = Object.keys(DADOS.estrategias);
// Faixas e passos dos controles do notebook (widgets da célula "Exemplo 1 interativo").
export const PARAMETROS = {
  demanda_final: {nome: "Demanda final", unidade: "mil Nm³/h", minimo: 11, maximo: 20, passo: 1, casas: 0},
  razao: {nome: "Razão-alvo R", minimo: 1.8, maximo: 2.6, passo: .1, casas: 1},
  tempo_imc_combustivel: {nome: "IMC λ do gás", unidade: "s", minimo: 2, maximo: 20, passo: 1, casas: 0},
  tempo_imc_ar: {nome: "IMC λ do ar", unidade: "s", minimo: 4, maximo: 20, passo: 1, casas: 0},
  damper_ar: {nome: "Constante de tempo do atuador de ar", unidade: "s", minimo: 0, maximo: 4, passo: .5, casas: 1},
  ruido: {nome: "Ruído (σ)", unidade: "mil Nm³/h", minimo: 0, maximo: .2, passo: .01, casas: 2},
  abertura_max_ar: {nome: "Abertura máx. do ar", unidade: "%", minimo: 60, maximo: 100, passo: 5, casas: 0},
  efeito_ar: {nome: "Efeito real do ar", unidade: "× modelo", minimo: .8, maximo: 1.2, passo: .05, casas: 2},
  folga: {nome: "Folga do duplo limite", unidade: "k2 = k3", minimo: .02, maximo: .3, passo: .02, casas: 2},
};
export const PADRAO = {...DADOS.padrao};
const COR = {referencia: "#ff0000", estrategia: "#0000ff", combustivel: "#ff0000", ar: "#0000ff",
  rc: "#00ff00", preto: "#000000", falta: "#e0e0e0", faltaSequencia: "#d1d1d1"};

export const PAINEIS = {
  razao: {rotulo: "Razão ar/combustível", eixo: "Ar / combustível",
    pergunta: "A faixa cinza indica valores abaixo da razão-alvo R. A métrica de tempo com déficit conta apenas os instantes em que o desvio ultrapassa a tolerância do ensaio.",
    legenda: [["faixa", COR.falta, "Razão abaixo de R"], ["tracejado", COR.referencia, "Razão-alvo R"], ["linha", COR.estrategia, "Estratégia"]]},
  combustivel: {rotulo: "Combustível", eixo: "Gás (mil Nm³/h)",
    pergunta: "O forno recebeu o gás que o controle de temperatura pediu, e com que rapidez? A área entre D e a curva azul é o IAE. A faixa cinza marca os instantes com falta de ar.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["tracejado", COR.referencia, "Demanda D"], ["linha", COR.estrategia, "F_c"]]},
  ar: {rotulo: "Ar", eixo: "Ar (mil Nm³/h)",
    pergunta: "O ar chegou antes do gás na subida e saiu depois do gás na descida? Vermelho é o ar necessário para a demanda, R·D.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["tracejado", COR.referencia, "R · D"], ["linha", COR.estrategia, "F_a"]]},
  aberturas: {rotulo: "Válvulas", eixo: "Abertura (%)",
    pergunta: "Como as aberturas se comportam durante o degrau? As oscilações rápidas refletem o ruído de medição que chega aos controladores PI.",
    legenda: [["faixa", COR.falta, "Falta de ar"], ["linha", COR.combustivel, "Gás (u_c)"], ["linha", COR.ar, "Ar (u_a)"]]},
  sequencia: {rotulo: "Quem avança primeiro", eixo: "Combustível equivalente (mil Nm³/h)",
    pergunta: "O ar aparece como combustível equivalente (F_a/R): preto acima do azul é ar sobrando; a área cinza é falta de ar. Nos limites cruzados o ar lidera na subida e o gás lidera na descida.",
    legenda: [["faixa", COR.faltaSequencia, "Falta de ar"], ["tracejado", COR.referencia, "Demanda D"],
      ["tracejado", COR.rc, "r_c"], ["linha", COR.estrategia, "F_c (combustível)"], ["linha", COR.preto, "F_a / R (ar equivalente)"]]},
};

const DT = DADOS.passo;
const N = Math.round(DADOS.tempo_final / DT) + 1;
const TEMPO = Array.from({length: N}, (_, k) => k * DT);   // mesmos valores de np.arange(0, 200 + 0.05, 0.1)
const CANAIS = ["combustivel", "ar"];

// ---------------------------------------------------------------- simulação (simular_razao)
function referencias(estrategia, D, Fc, Fa, R, folga) {
  if (estrategia === "paralelo") return [D, R * D];
  if (estrategia === "razao_simples") return [D, R * Fc];
  if (estrategia === "limites_cruzados") return [Math.min(D, Fa / R), Math.max(R * D, R * Fc)];
  const [k1, k2, k3, k4] = [0, folga, folga, 0];
  return [Math.min(Math.max(D, (1 - k2) * Fa / R), (1 + k1) * Fa / R),
    Math.min(Math.max(R * D, (1 - k4) * R * Fc), (1 + k3) * R * Fc)];
}

// Primeira ordem com atraso, discretizada por segurador de ordem zero, com o atraso como z^-n.
class Primeira {
  constructor({K, tau, theta}) {
    this.a = Math.exp(-DT / tau); this.b = (1 - this.a) * K;
    this.fila = new Array(Math.round(theta / DT)).fill(0); this.x = 0;
  }
  saida() { return this.x; }
  avancar(u) {
    this.fila.push(u);
    this.x = this.a * this.x + this.b * this.fila.shift();
  }
}

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    const v = p[id];
    if (!Number.isFinite(v) || v < f.minimo - 1e-9 || v > f.maximo + 1e-9)
      throw new RangeError(`${f.nome}: use um valor entre ${f.minimo} e ${f.maximo}.`);
  }
}

export function sintonizar(canal, tempoImc) {
  const {K, tau, theta} = DADOS.modelos[canal];
  return {Kc: tau / (K * (tempoImc + theta)), Ti: tau};
}

// Mesmas métricas de `avaliar_razao`.
export function avaliar(r, D, R) {
  let iae = 0, menor = Infinity, maior = -Infinity, contagem = 0, variacao = 0;
  for (let k = 0; k < N; k++) {
    const necessario = R * r.F_c[k];
    const relacao = Math.abs(necessario) > 1e-9 ? r.F_a[k] / necessario : 1;
    menor = Math.min(menor, relacao); maior = Math.max(maior, relacao);
    if (relacao < 1 - DADOS.tolerancia_falta) contagem++;
    if (k) {
      iae += (TEMPO[k] - TEMPO[k - 1]) * (Math.abs(D[k] - r.F_c[k]) + Math.abs(D[k - 1] - r.F_c[k - 1])) / 2;
      variacao += Math.abs(r.u_c[k] - r.u_c[k - 1]) + Math.abs(r.u_a[k] - r.u_a[k - 1]);
    }
  }
  return {IAE_combustivel: iae, falta_ar_max: 100 * Math.max(0, 1 - menor), tempo_falta_ar: DT * contagem,
    excesso_ar_max: 100 * Math.max(0, maior - 1), variacao_comandos: variacao};
}

function intervalosFalta(r, R) {
  const lista = [];
  let inicio = null;
  for (let k = 0; k < N; k++) {
    const falta = r.F_a[k] < (1 - DADOS.tolerancia_falta) * R * r.F_c[k];
    if (falta && inicio === null) inicio = TEMPO[k];
    if (!falta && inicio !== null) { lista.push([inicio, TEMPO[k - 1]]); inicio = null; }
  }
  if (inicio !== null) lista.push([inicio, TEMPO[N - 1]]);
  return lista;
}

export function simular(entrada = PADRAO) {
  const p = {...PADRAO, ...entrada};
  conferir(p);
  const R = p.razao;
  const D = TEMPO.map(t => (t >= 110 ? 10 : t >= 20 ? p.demanda_final : 10));
  const plantas = {combustivel: DADOS.plantas.combustivel, ar: {...DADOS.plantas.ar, K: DADOS.plantas.ar.K * p.efeito_ar}};
  // ponto_operacao_padrao: F_c0 = D(0), F_a0 = R·D(0), u0 = F0/K do caminho válvula → vazão.
  const F0 = {combustivel: D[0], ar: R * D[0]};
  const u0 = {combustivel: F0.combustivel / plantas.combustivel.K, ar: F0.ar / plantas.ar.K};
  const limites = {combustivel: DADOS.limite_u_combustivel, ar: [0, p.abertura_max_ar]};
  const avisos = CANAIS.filter(c => u0[c] < limites[c][0] || u0[c] > limites[c][1]).map(c =>
    `${c === "ar" ? "Ar" : "Gás"}: abertura de operação ${u0[c].toLocaleString("pt-BR", {maximumFractionDigits: 1})}% fora da faixa ${limites[c][0]}–${limites[c][1]}%; o PI começa saturado.`);
  const pis = {combustivel: sintonizar("combustivel", p.tempo_imc_combustivel), ar: sintonizar("ar", p.tempo_imc_ar)};
  const sigma = p.ruido;
  const ruido = Object.fromEntries(CANAIS.map(c => [c, DADOS.ruido_normal[c].map(z => (sigma ? sigma * z : 0))]));
  const resultados = {};
  for (const estrategia of ORDEM) {
    const planta = {combustivel: new Primeira(plantas.combustivel), ar: new Primeira(plantas.ar)};
    const damper = p.damper_ar > 0 ? new Primeira({K: 1, tau: p.damper_ar, theta: 0}) : null;
    const integral = {combustivel: 0, ar: 0};
    const faixa = Object.fromEntries(CANAIS.map(c => [c, [limites[c][0] - u0[c], limites[c][1] - u0[c]]]));
    const r = {F_c: new Array(N), F_a: new Array(N), r_c: new Array(N), r_a: new Array(N), u_c: new Array(N), u_a: new Array(N)};
    for (let k = 0; k < N; k++) {
      const y = {combustivel: planta.combustivel.saida(), ar: planta.ar.saida()};
      const medida = {combustivel: y.combustivel + ruido.combustivel[k], ar: y.ar + ruido.ar[k]};
      const [rc, ra] = referencias(estrategia, D[k], F0.combustivel + medida.combustivel, F0.ar + medida.ar, R, p.folga);
      const ref = {combustivel: rc - F0.combustivel, ar: ra - F0.ar};
      const u = {};
      for (const c of CANAIS) {
        const erro = ref[c] - medida[c], {Kc, Ti} = pis[c];
        const comando = Kc * erro + integral[c];
        u[c] = Math.min(Math.max(comando, faixa[c][0]), faixa[c][1]);
        integral[c] += DT * (Kc * erro + u[c] - comando) / Ti;
      }
      const m = {combustivel: u.combustivel, ar: damper ? damper.saida() : u.ar};
      r.F_c[k] = F0.combustivel + y.combustivel; r.F_a[k] = F0.ar + y.ar;
      r.r_c[k] = rc; r.r_a[k] = ra;
      r.u_c[k] = u0.combustivel + u.combustivel; r.u_a[k] = u0.ar + u.ar;
      planta.combustivel.avancar(m.combustivel); planta.ar.avancar(m.ar);
      if (damper) damper.avancar(u.ar);
    }
    r.metricas = avaliar(r, D, R);
    r.falta_ar = intervalosFalta(r, R);
    r.relacao = r.F_a.map((a, k) => a / r.F_c[k]);
    r.equivalente = r.F_a.map(a => a / R);
    resultados[estrategia] = r;
  }
  return {parametros: p, R, D, RD: D.map(d => R * d), F0, u0, pis, avisos, resultados};
}

// ---------------------------------------------------------------- desenho
const casas = (v, n) => v.toLocaleString("pt-BR", {minimumFractionDigits: n, maximumFractionDigits: n});
const nome = ch => DADOS.estrategias[ch];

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
function series(sim, painel, ch) {
  const r = sim.resultados[ch];
  if (painel === "razao") return [
    {nome: "R", valores: TEMPO.map(() => sim.R), cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: nome(ch), valores: r.relacao, cor: COR.estrategia, largura: 1.7}];
  if (painel === "combustivel") return [
    {nome: "D", valores: sim.D, cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: "F_c", valores: r.F_c, cor: COR.estrategia, largura: 1.7}];
  if (painel === "ar") return [
    {nome: "R·D", valores: sim.RD, cor: COR.referencia, largura: 1.2, traco: "5 3"},
    {nome: "F_a", valores: r.F_a, cor: COR.estrategia, largura: 1.7}];
  if (painel === "aberturas") return [
    {nome: "u_c", valores: r.u_c, cor: COR.combustivel, largura: 1.4},
    {nome: "u_a", valores: r.u_a, cor: COR.ar, largura: 1.4}];
  return [
    {nome: "D", valores: sim.D, cor: COR.referencia, largura: 1, traco: "5 3"},
    {nome: "r_c", valores: r.r_c, cor: COR.rc, largura: 1, traco: "4 3"},
    {nome: "F_c", valores: r.F_c, cor: COR.estrategia, largura: 1.8},
    {nome: "F_a/R", valores: r.equivalente, cor: COR.preto, largura: 1.8}];
}

const extremos = valores => valores.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);

function limites(sim, painel, quadros) {
  if (painel === "razao") {
    // Mesma escala de mostrar_painel: entre 0,5R e 1,6R, com 8% de folga.
    const R = sim.R;
    const [a, b] = extremos(quadros.flatMap(ch => sim.resultados[ch].relacao));
    const inferior = Math.max(a, .5 * R), superior = Math.min(b, 1.6 * R);
    const folga = .08 * (superior - inferior);
    return [Math.min(inferior, R) - folga, Math.max(superior, R) + folga];
  }
  const [min, max] = extremos(quadros.flatMap(ch => series(sim, painel, ch).flatMap(s => s.valores)));
  const folga = (max - min) * .06 || .5;
  return [min - folga, max + folga];
}

const ESQ = 62, ESQ_DIREITA = 10, DIR = 10, TOPO = 24, BASE = 24, VAO_H = 22, VAO_V = 18;

function desenhar(alvo, sim, painel, quadros) {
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
  const [min, max] = limites(sim, painel, quadros);
  const {lista, casas: c} = marcas(min, max);
  const passoDesenho = Math.max(1, Math.round(N / Math.max(pw * 2, 300)));
  const molduras = [];
  quadros.forEach((ch, i) => {
    const coluna = i % colunas, linha = Math.floor(i / colunas);
    const esq = coluna === 0 ? ESQ : ESQ + pw + DIR + VAO_H + ESQ_DIREITA;
    const topo = linha * (hq + VAO_V) + TOPO;
    const X = t => esq + pw * t / DADOS.tempo_final;
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const grupo = svg("g", {class: "rz-quadro"});
    const recorte = `rz-recorte-${painel}-${i}`;
    const defs = svg("defs"), clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: esq, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: esq, y: topo, width: pw, height: hp, class: "rz-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    const r = sim.resultados[ch];
    // Faixa cinza: região abaixo de R (painel 1) ou instantes com falta de ar (demais painéis).
    if (painel === "razao") dentro.append(svg("rect", {x: esq, y: Y(sim.R), width: pw, height: topo + hp - Y(sim.R), fill: COR.falta}));
    else if (painel === "sequencia") {
      let trecho = [];
      const fechar = () => {
        if (trecho.length > 1) {
          const ida = trecho.map(k => `${X(TEMPO[k]).toFixed(1)},${Y(r.F_c[k]).toFixed(1)}`);
          const volta = trecho.slice().reverse().map(k => `${X(TEMPO[k]).toFixed(1)},${Y(r.equivalente[k]).toFixed(1)}`);
          dentro.append(svg("polygon", {points: [...ida, ...volta].join(" "), fill: COR.faltaSequencia}));
        }
        trecho = [];
      };
      for (let k = 0; k < N; k++) { if (r.equivalente[k] < r.F_c[k]) trecho.push(k); else fechar(); }
      fechar();
    } else for (const [a, b] of r.falta_ar)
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
    const lista_series = series(sim, painel, ch);
    for (const s of lista_series) {
      const pontos = [];
      for (let k = 0; k < N; k += passoDesenho) pontos.push(`${X(TEMPO[k]).toFixed(1)},${Y(s.valores[k]).toFixed(2)}`);
      if ((N - 1) % passoDesenho) pontos.push(`${X(TEMPO[N - 1]).toFixed(1)},${Y(s.valores[N - 1]).toFixed(2)}`);
      dentro.append(svg("polyline", {points: pontos.join(" "), fill: "none", stroke: s.cor, "stroke-width": s.largura,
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
    molduras.push({ch, esq, pw, X, cursor, series: lista_series});
  });
  raiz.append(svg("text", {x: largura / 2, y: altura - 2, "text-anchor": "middle", class: "rz-eixo"}, "Tempo (s)"));
  alvo.replaceChildren(raiz);
  return {raiz, largura, molduras};
}

// ---------------------------------------------------------------- leitura dos resultados
// Os textos usam o Exemplo 1 com os valores iniciais (e, para comparar, sem damper e sem ruído).
function insights() {
  const original = simular(PADRAO), base = simular({...PADRAO, damper_ar: 0, ruido: 0});
  const m = (ch, campo) => original.resultados[ch].metricas[campo];
  const mb = (ch, campo) => base.resultados[ch].metricas[campo];
  const p = original.parametros, c = DADOS.modelos, R = original.R;
  const par = "paralelo", rs = "razao_simples", lc = "limites_cruzados", dl = "duplo_limite";
  const variacoes = ORDEM.map(ch => m(ch, "variacao_comandos"));
  const segunda = original.resultados[par].falta_ar.find(([a]) => a > DADOS.marcas[1]);
  const uaMin = Math.min(...original.resultados[par].u_a.filter((_, k) => TEMPO[k] >= DADOS.marcas[1]));
  const itens = [
    ["O ar é a malha lenta, e no forno é ainda mais lenta",
      `O ensaio identificou o ar com θ ≈ ${casas(c.ar.theta, 1)} s e τ ≈ ${casas(c.ar.tau, 1)} s, contra θ ≈ ${casas(c.combustivel.theta, 1)} s e τ ≈ ${casas(c.combustivel.tau, 1)} s no gás. No Exemplo 1, o damper de ar ainda tem ${casas(p.damper_ar, 1)} s de dinâmica que o ensaio não mostrou. Sempre que gás e ar recebem o pedido ao mesmo tempo, o gás chega primeiro: nos pedidos em paralelo a falta de ar chega a ${casas(m(par, "falta_ar_max"), 1)}% (são ${casas(mb(par, "falta_ar_max"), 1)}% sem o damper e sem ruído).`],
    ["Razão simples: os dois atrasos em série",
      `Com r_a = R·F_c medido, o ar só começa a subir depois que o gás já subiu, e o atraso da malha de gás se soma ao da malha de ar. É o pior caso: ${casas(m(rs, "falta_ar_max"), 1)}% de falta de ar por ${casas(m(rs, "tempo_falta_ar"), 1)} s. Na descida acontece o inverso: o ar demora a cair e sobra ${casas(m(rs, "excesso_ar_max"), 1)}% de ar.`],
    ["Limites cruzados: a proteção vem da medição, não do modelo",
      `r_c = min(D, F_a/R) faz o gás esperar o ar medido na subida, e r_a = max(R·D, R·F_c) faz o ar esperar o gás na descida. Neste cenário, os seletores preservam a sequência apesar da dinâmica adicional do atuador de ar, pois usam as vazões medidas. A falta máxima de ${casas(m(lc, "falta_ar_max"), 2)}% fica abaixo da tolerância de ${casas(100 * DADOS.tolerancia_falta, 1)}%. Com ruído de medição de σ = ${casas(p.ruido, 2)} mil Nm³/h, o tempo acumulado acima da tolerância de déficit é zero.`],
    ["Gás mais lento e maior excesso de ar",
      `O IAE do combustível sobe de ${casas(m(par, "IAE_combustivel"), 1)} para ${casas(m(lc, "IAE_combustivel"), 1)} (+${casas(100 * (m(lc, "IAE_combustivel") / m(par, "IAE_combustivel") - 1), 0)}%): é o tempo em que o gás espera o ar. O excesso transitório chega a ${casas(m(lc, "excesso_ar_max"), 1)}%. Ar a mais é aquecido e sai pela chaminé: custa eficiência e aumenta NOx, mas não é perigoso como a falta de ar.`],
    ["Duplo limite: menos excesso, muito mais lento",
      `As folgas k2 = k3 = ${casas(100 * p.folga, 0)}% prendem gás e ar um ao outro: o excesso cai para ${casas(m(dl, "excesso_ar_max"), 1)}%, mas as vazões sobem em rampa e o IAE vai a ${casas(m(dl, "IAE_combustivel"), 1)} (${casas(m(dl, "IAE_combustivel") / m(par, "IAE_combustivel"), 1)}× o dos pedidos em paralelo). O gás mal chega à demanda antes de ela voltar a 10. Folgas maiores ou malhas mais rápidas aceleram.`],
    ...(segunda ? [["Por que falta ar de novo depois da descida (pedidos em paralelo)",
      `Entre ${casas(segunda[0], 0)} s e ${casas(segunda[1], 0)} s a razão dos pedidos em paralelo volta a ficar abaixo de R. O PI do ar foi sintonizado sem o damper: ao reduzir, ele fecha demais a válvula (${casas(uaMin, 1)}% contra ${casas(original.u0.ar, 1)}% de regime) e o ar fica abaixo do gás por alguns segundos. Nos limites cruzados essa janela não aparece, porque a referência do ar acompanha o gás medido enquanto ele ainda está caindo.`]] : []),
    ["Ruído: por que as válvulas se mexem tanto",
      `Com σ = ${casas(p.ruido, 2)} mil Nm³/h nas duas medições, a variação das aberturas passa de ~${casas(mb(par, "variacao_comandos"), 0)}% no cenário sem ruído para ${casas(Math.min(...variacoes), 0)}–${casas(Math.max(...variacoes), 0)}%. A razão simples é a que mais mexe (${casas(m(rs, "variacao_comandos"), 0)}%): r_a = R·F_c medido multiplica o ruído do gás por R = ${casas(R, 1)} antes de entrar na malha de ar.`],
  ];
  const lista = criar("div", {classe: "rz-insights-lista"});
  for (const [titulo, texto] of itens) lista.append(criar("article", {}, criar("h4", {texto: titulo}), criar("p", {texto})));
  const aviso = criar("p", {classe: "rz-aviso", hidden: "",
    texto: "Os números desta seção são do Exemplo 1 com os valores iniciais. Os painéis e a tabela acima mostram o ensaio com os parâmetros atuais."});
  return {no: criar("section", {classe: "rz-insights", "aria-label": "Por que esses resultados"},
    criar("h3", {texto: "Por que esses resultados?"}), aviso, lista), aviso};
}

function amostra(tipo, cor) {
  const i = criar("i", {"aria-hidden": "true", classe: `rz-amostra rz-${tipo}`});
  if (tipo === "faixa") i.style.background = cor; else i.style.borderTopColor = cor;
  return i;
}

function campoDeslizante(id, f) {
  const entrada = criar("input", {type: "range", id: `rz-${id}`, min: f.minimo, max: f.maximo, step: f.passo, value: PADRAO[id]});
  const valor = criar("output", {for: `rz-${id}`, classe: "rz-valor"});
  const rotulo = criar("label", {for: `rz-${id}`, classe: "rz-rotulo"}, criar("span", {texto: f.nome}), valor);
  const escrever = () => {
    valor.textContent = `${casas(entrada.valueAsNumber, f.casas)}${f.unidade ? " " + f.unidade : ""}`;
  };
  escrever();
  entrada.addEventListener("input", escrever);
  return {no: criar("div", {classe: "rz-campo"}, rotulo, entrada), entrada, escrever};
}

export function montarRazao(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "rz-lab", "aria-label": "Controle de razão, Exemplo 1"});
  const estado = {painel: "razao", visiveis: new Set(ORDEM), sequencia: "limites_cruzados"};

  // Coluna lateral: parâmetros, estratégias, exportação e projeto.
  const lateral = criar("form", {classe: "rz-controles"});
  lateral.addEventListener("submit", evento => evento.preventDefault());
  lateral.append(criar("h3", {texto: "Parâmetros do ensaio"}));
  const campos = {};
  const grade = criar("div", {classe: "rz-parametros"});
  for (const [id, f] of Object.entries(PARAMETROS)) { campos[id] = campoDeslizante(id, f); grade.append(campos[id].no); }
  const restaurar = criar("button", {type: "button", classe: "rz-botao rz-neutro", texto: "Restaurar Exemplo 1"});
  const avisos = criar("p", {classe: "rz-aviso", hidden: ""});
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
    criar("label", {for: "rz-sequencia", classe: "rz-rotulo", texto: "Estratégia em “quem avança primeiro”"}), seletor);
  const csv = criar("button", {type: "button", classe: "rz-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "rz-botao rz-neutro", texto: "Baixar JSON"});
  const projeto = criar("dl", {classe: "rz-projeto"});
  lateral.append(grade, restaurar, avisos, grupo, campoSequencia, criar("div", {classe: "rz-acoes"}, csv, json),
    criar("h4", {texto: "Projeto"}), projeto);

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
    pergunta, legenda, criar("div", {classe: "rz-tela"}, grafico, leitura), nota);

  const tabela = criar("table", {}, criar("caption", {texto: "Métricas do ensaio atual"}));
  const colunas = [["IAE_combustivel", "IAE do gás", "(mil Nm³/h)·s", 2], ["falta_ar_max", "Déficit máximo", "%", 2],
    ["tempo_falta_ar", "Tempo com déficit", "s", 1], ["excesso_ar_max", "Excesso máximo", "%", 2],
    ["variacao_comandos", "Var. aberturas", "%", 1]];
  tabela.append(criar("thead", {}, criar("tr", {}, criar("th", {scope: "col", texto: "Estratégia"}),
    ...colunas.map(([, t, u]) => criar("th", {scope: "col"}, document.createTextNode(t), criar("small", {texto: u}))))));
  const corpo = criar("tbody");
  tabela.append(corpo);
  const resumo = criar("p", {classe: "rz-estado", role: "status"});
  const leituraResultados = insights();
  const experimente = criar("details", {classe: "rz-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Zere a constante de tempo adicional do atuador de ar e o ruído. Quanto diminui o déficit de ar no controle em paralelo?",
    "Aumente a constante de tempo adicional do atuador de ar para 3 s. Compare o déficit de ar com limite cruzado e com controle em paralelo.",
    "Baixe o λ do ar para 4 s. O que muda na razão simples e no IAE dos limites cruzados?",
    "Reduza a abertura máxima do ar para 65% e suba a demanda final. Até onde o gás chega em cada estratégia?",
    "Reduza o ganho real do canal de ar a 0,8 do ganho identificado. Compare a razão mínima e verifique o efeito de os seletores usarem vazões medidas.",
    "Aumente a folga do duplo limite. O que acontece com o IAE e com o excesso de ar?",
    "Aumente o ruído para 0,2 e compare a variação das aberturas.",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);

  const rodape = criar("p", {classe: "rz-origem"});
  rodape.append(document.createTextNode(`Plantas, modelos identificados (gás ${DADOS.identificacao.combustivel.escolhido}, FIT ${casas(DADOS.identificacao.combustivel.fit_validacao, 1)}%; ar ${DADOS.identificacao.ar.escolhido}, FIT ${casas(DADOS.identificacao.ar.fit_validacao, 1)}%) e ruído vêm do notebook (${DADOS.exemplo}). A simulação percorre a mesma malha de executar_exemplo1, com passo de ${casas(DADOS.passo, 1)} s.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));

  const principal = criar("div", {classe: "rz-resultados"}, abas, figura,
    criar("div", {classe: "rz-tabela", role: "region", tabindex: "0", "aria-label": "Métricas por estratégia"}, tabela),
    resumo, experimente, leituraResultados.no);
  raiz.append(criar("div", {classe: "rz-bancada"}, lateral, principal), rodape);
  pai.append(raiz);

  let atual = null, desenho = null;
  function parametros() {
    return Object.fromEntries(Object.keys(PARAMETROS).map(id => [id, campos[id].entrada.valueAsNumber]));
  }
  function quadros() {
    return estado.painel === "sequencia" ? [estado.sequencia] : ORDEM.filter(ch => estado.visiveis.has(ch));
  }
  function atualizar() {
    try {
      atual = simular(parametros());
    } catch (erro) {
      resumo.textContent = erro.message;
      return;
    }
    const alterado = Object.keys(PARAMETROS).some(id => Math.abs(atual.parametros[id] - PADRAO[id]) > 1e-9);
    leituraResultados.aviso.hidden = !alterado;
    avisos.textContent = atual.avisos.join(" ");
    avisos.hidden = !atual.avisos.length;
    const melhores = Object.fromEntries(colunas.map(([campo]) =>
      [campo, Math.min(...ORDEM.map(ch => atual.resultados[ch].metricas[campo]))]));
    corpo.replaceChildren(...ORDEM.map(ch => criar("tr", {}, criar("th", {scope: "row", texto: nome(ch)}),
      ...colunas.map(([campo, , , n]) => {
        const v = atual.resultados[ch].metricas[campo];
        return criar("td", {classe: Math.abs(v - melhores[campo]) < 1e-9 ? "rz-melhor" : "", texto: casas(v, n)});
      }))));
    const semFalta = ORDEM.filter(ch => atual.resultados[ch].metricas.tempo_falta_ar === 0).map(nome);
    resumo.textContent = `Sem tempo com falta de ar: ${semFalta.join(", ") || "nenhuma estratégia"}. `
      + "As células destacadas mostram o menor valor de cada métrica. O déficit e o excesso de ar são calculados em relação ao ar necessário R·F_c.";
    const {pis, u0} = atual;
    projeto.replaceChildren(...[
      ["Modelo do gás", `K ${casas(DADOS.modelos.combustivel.K, 3)} · τ ${casas(DADOS.modelos.combustivel.tau, 2)} s · θ ${casas(DADOS.modelos.combustivel.theta, 2)} s`],
      ["Modelo do ar", `K ${casas(DADOS.modelos.ar.K, 3)} · τ ${casas(DADOS.modelos.ar.tau, 2)} s · θ ${casas(DADOS.modelos.ar.theta, 2)} s`],
      ["PI do gás (IMC)", `Kc ${casas(pis.combustivel.Kc, 3)} · Ti ${casas(pis.combustivel.Ti, 2)} s`],
      ["PI do ar (IMC)", `Kc ${casas(pis.ar.Kc, 3)} · Ti ${casas(pis.ar.Ti, 2)} s`],
      ["Ponto de operação", `gás ${casas(u0.combustivel, 1)}% · ar ${casas(u0.ar, 1)}%`],
      ["Demanda D", `10 → ${casas(atual.parametros.demanda_final, 0)} (20 s) → 10 (110 s)`],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    redesenhar();
  }
  function redesenhar() {
    if (!atual) return;
    const info = PAINEIS[estado.painel];
    for (const [chave, b] of Object.entries(botoes)) {
      b.setAttribute("aria-selected", String(chave === estado.painel));
      b.tabIndex = chave === estado.painel ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", `rz-aba-${estado.painel}`);
    campoSequencia.hidden = estado.painel !== "sequencia";
    grupo.disabled = estado.painel === "sequencia";
    pergunta.textContent = info.pergunta;
    nota.textContent = `A demanda de gás sobe de 10 para ${casas(atual.parametros.demanda_final, 0)} mil Nm³/h em 20 s e volta a 10 em 110 s (linhas pontilhadas). `
      + (estado.painel === "sequencia" ? "Escolha a estratégia na coluna ao lado. " : "Mesma escala em todos os quadros. ")
      + "Toque no gráfico ou passe o cursor sobre ele para ler os valores.";
    legenda.replaceChildren(...info.legenda.map(([tipo, cor, texto]) =>
      criar("span", {}, amostra(tipo, cor), document.createTextNode(texto))));
    desenho = desenhar(grafico, atual, estado.painel, quadros());
    soltar();
  }
  function ler(evento) {
    if (!desenho || !atual) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) * desenho.largura / caixa.width;
    const quadro = desenho.molduras.find(m => x >= m.esq && x <= m.esq + m.pw);
    if (!quadro) { soltar(); return; }
    const k = Math.min(N - 1, Math.max(0, Math.round((x - quadro.esq) / quadro.pw * DADOS.tempo_final / DT)));
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", m.X(TEMPO[k])); m.cursor.setAttribute("x2", m.X(TEMPO[k]));
      m.cursor.setAttribute("visibility", "visible");
    }
    const linhas = [criar("b", {texto: `t = ${casas(TEMPO[k], 1)} s`})];
    for (const m of desenho.molduras) {
      const falta = atual.resultados[m.ch].falta_ar.some(([a, b]) => TEMPO[k] >= a && TEMPO[k] <= b);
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
  grafico.addEventListener("pointerdown", ler);
  grafico.addEventListener("pointermove", ler);
  grafico.addEventListener("pointerleave", evento => { if (evento.pointerType !== "touch") soltar(); });
  for (const campo of Object.values(campos)) campo.entrada.addEventListener("input", atualizar);
  restaurar.addEventListener("click", () => {
    for (const [id, campo] of Object.entries(campos)) { campo.entrada.value = PADRAO[id]; campo.escrever(); }
    atualizar();
  });
  csv.addEventListener("click", () => {
    if (!atual) return;
    const sinais = ["F_c", "F_a", "r_c", "r_a", "u_c", "u_a"];
    const cab = ["tempo (s)", "D", "R", ...ORDEM.flatMap(ch => sinais.map(s => `${s} ${nome(ch)}`))];
    const linhas = TEMPO.map((t, k) => [t.toFixed(1), atual.D[k], atual.R,
      ...ORDEM.flatMap(ch => sinais.map(s => atual.resultados[ch][s][k]))].join(","));
    baixar("razao-exemplo-1.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!atual) return;
    const saida = {ensaio: DADOS.exemplo, origem: DADOS.origem, parametros: atual.parametros,
      semente: DADOS.semente, modelos: DADOS.modelos, identificacao: DADOS.identificacao, controladores: atual.pis,
      ponto_operacao: {abertura: atual.u0, vazao: atual.F0}, avisos: atual.avisos,
      metricas: Object.fromEntries(ORDEM.map(ch => [ch, atual.resultados[ch].metricas])),
      falta_de_ar_s: Object.fromEntries(ORDEM.map(ch => [ch, atual.resultados[ch].falta_ar]))};
    baixar("razao-exemplo-1.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  atualizar();
  return () => { observador.disconnect(); raiz.remove(); };
}
