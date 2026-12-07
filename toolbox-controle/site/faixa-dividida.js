// Controle por faixa dividida (split-range) · Exemplo 1 do notebook estrategias/04_split_range/toolbox.ipynb.
// Reproduz `executar_exemplo1(...)` do notebook (Exemplo 1 interativo): plantas, modelos identificados, ruído e
// casos de referência vêm de faixa-dividida-dados.js (gerado por estudos/gerar_faixa_dividida.py). A página
// projeta os divisores e os PIs como o notebook e percorre a malha amostra a amostra, na mesma ordem de
// `simular_faixa_dividida`.
import {DADOS} from "./faixa-dividida-dados.js";

export const ARRANJOS = Object.keys(DADOS.arranjos);
// Faixas e passos dos controles do notebook (widgets da célula "Exemplo 1 interativo").
export const PARAMETROS = {
  referencia_alta: {nome: "Referência alta", unidade: "°C", minimo: 26, maximo: 39, passo: 1, casas: 0},
  referencia_final: {nome: "Referência final", unidade: "°C", minimo: 18, maximo: 36, passo: 1, casas: 0},
  variacao_externa: {nome: "Variação da temperatura externa", unidade: "°C", minimo: -6, maximo: 3, passo: .5, casas: 1},
  tempo_imc_agua: {nome: "IMC λ da água", unidade: "min", minimo: 4, maximo: 30, passo: 1, casas: 0},
  tempo_imc_eletrico: {nome: "IMC λ do aquecedor", unidade: "min", minimo: 4, maximo: 30, passo: 1, casas: 0},
  ruido: {nome: "Ruído (σ)", unidade: "°C", minimo: 0, maximo: .3, passo: .01, casas: 2},
  eletrico_max: {nome: "Limite de abertura do aquecedor", unidade: "%", minimo: 0, maximo: 100, passo: 5, casas: 0},
  efeito_eletrico: {nome: "Ganho real do aquecedor", unidade: "× modelo", minimo: .6, maximo: 1.4, passo: .05, casas: 2},
};
export const PADRAO = {...DADOS.padrao};
const [T_ALTA, T_FINAL] = DADOS.referencia.mudancas.map(([t]) => t);
const RECURSOS = DADOS.ordem;
const COR = {referencia: "#ff0000", agua: "#ff0000", eletrico: "#0000ff", regime: "#000000"};
const TRACO_RECURSO = {agua: null, eletrico: "6 4"};

export const PAINEIS = {
  todos: {rotulo: "Todos os painéis",
    pergunta: "Os quatro painéis do notebook, com o mesmo eixo de tempo: temperatura, comando do PI e abertura de cada recurso."},
  temperatura: {rotulo: "Temperatura",
    pergunta: "A temperatura alcançou a referência? A área entre a referência (vermelho tracejado) e cada curva é o IAE."},
  comando: {rotulo: "Comando v",
    pergunta: "As linhas pontilhadas marcam o ponto de divisão de cada arranjo. Na primeira faixa, o comando modula a água quente. Na segunda, modula o aquecedor elétrico."},
  agua: {rotulo: "Água quente",
    pergunta: "A água quente recebe o comando primeiro. Quando a válvula de água atinge o limite, a faixa seguinte permite aumentar a potência elétrica."},
  eletrico: {rotulo: "Aquecedor elétrico",
    pergunta: "O aquecedor só entra quando a água satura e sai primeiro na descida. Quanto ele é usado depende da divisão e do PI."},
  divisor: {rotulo: "Divisor",
    pergunta: "Compare como cada arranjo distribui o comando v. As curvas mostram a abertura da água em vermelho, a do aquecedor em azul tracejado e a temperatura prevista em regime permanente."},
};
const PAINEIS_TEMPO = ["temperatura", "comando", "agua", "eletrico"];

const DT = DADOS.passo;
const N = Math.round(DADOS.tempo_final / DT) + 1;
const TEMPO = Array.from({length: N}, (_, k) => k * DT);   // mesmos valores de np.arange(0, 280 + 0.05, 0.1)

// ---------------------------------------------------------------- projeto (como no notebook)
export function imc({K, tau, theta}, lambda) {
  const Kc = tau / (K * (lambda + theta));
  return {Kc, Ti: tau};
}

// projetar_divisor: trechos ∝ |K| ('ganhos') ou ∝ 1/|Kc| do PI-IMC de cada recurso ('controladores').
export function projetarDivisor(modelos, ordem, regra, lambdas) {
  const pesos = ordem.map(n => regra === "controladores" ? 1 / Math.abs(imc(modelos[n], lambdas[n]).Kc) : Math.abs(modelos[n].K));
  let total = 0, acumulado = 0;
  for (const p of pesos) total += p;
  const cortes = [0];
  for (const p of pesos) { acumulado += p; cortes.push(acumulado / total); }
  return Object.fromEntries(ordem.map((n, i) => {
    const inicio = Math.max(0, cortes[i]), fim = Math.min(1, cortes[i + 1]);
    return [n, modelos[n].K > 0 ? [inicio, fim, 0, 1] : [inicio, fim, 1, 0]];
  }));
}

// projetar_controlador: o PI enxerga, em cada faixa, o modelo efetivo α·G (α = Δu/Δv).
export function projetarControlador(modelos, faixas, lambdas, sintonia) {
  const porRecurso = {};
  for (const [n, [a, b, u0, u1]] of Object.entries(faixas)) {
    const alfa = (u1 - u0) / (b - a), m = modelos[n];
    porRecurso[n] = {...imc({K: alfa * m.K, tau: m.tau, theta: m.theta}, lambdas[n]), K: alfa * m.K, tau: m.tau, theta: m.theta};
  }
  const lista = Object.values(porRecurso);
  if (sintonia === "compromisso") {
    let somaKc = 0, somaTi = 0;
    for (const p of lista) { somaKc += p.Kc; somaTi += p.Ti; }
    const Kc = somaKc / lista.length, Ti = somaTi / lista.length;
    return {tipo: "compromisso", Kc, Ti, trechos: [[0, 1, Kc, Ti]], porRecurso};
  }
  if (sintonia === "por_faixa") {
    const trechos = Object.entries(porRecurso).map(([n, p]) => [faixas[n][0], faixas[n][1], p.Kc, p.Ti]).sort((x, y) => x[0] - y[0]);
    return {tipo: "por_faixa", trechos, porRecurso};
  }
  // 'unica': K = max|Kα| (com o sinal), τ e θ do recurso mais lento, maior λ.
  const K = Math.sign(lista[0].K) * Math.max(...lista.map(p => Math.abs(p.K)));
  const tau = Math.max(...lista.map(p => p.tau)), theta = Math.max(...lista.map(p => p.theta));
  const lambda = Math.max(...Object.keys(faixas).map(n => lambdas[n]));
  const {Kc, Ti} = imc({K, tau, theta}, lambda);
  return {tipo: "unica", Kc, Ti, trechos: [[0, 1, Kc, Ti]], porRecurso, modelo: {K, tau, theta}};
}

// np.interp entre (v_ini, u_ini) e (v_fim, u_fim), constante fora do trecho, limitado ao recurso.
function interpolar(v, [a, b, u0, u1]) {
  if (v <= a) return u0;
  if (v >= b) return u1;
  return (u1 - u0) / (b - a) * (v - a) + u0;
}
export function aberturas(v, faixas, limites = {}) {
  return Object.fromEntries(Object.entries(faixas).map(([n, f]) => {
    const [minimo, maximo] = limites[n] || [0, 1];
    return [n, Math.min(Math.max(interpolar(v, f), minimo), maximo)];
  }));
}
export function mapaEstatico(v, faixas, ganhos, base, limites) {
  const u = aberturas(v, faixas, limites);
  let soma = 0;
  for (const n of Object.keys(faixas)) soma += ganhos[n] * u[n];
  return base + soma;
}
function comandoDeEquilibrio(alvo, faixas, ganhos, base, limites) {
  let melhor = 0, distancia = Infinity;
  for (let i = 0; i <= 4000; i++) {
    const v = i === 4000 ? 1 : i * (1 / 4000);
    const d = Math.abs(mapaEstatico(v, faixas, ganhos, base, limites) - alvo);
    if (d < distancia) { distancia = d; melhor = v; }
  }
  return melhor;
}

// verificar_divisor: avisos de zona morta, sobreposição e mapa não monotônico (ganhos dos modelos de projeto).
export function verificarDivisor(faixas, ganhos, limites) {
  const pontos = 2001, inclinacao = [];
  let anterior = mapaEstatico(0, faixas, ganhos, 0, limites);
  let uAnterior = aberturas(0, faixas, limites);
  const mudando = [];
  for (let i = 1; i < pontos; i++) {
    const v = i / (pontos - 1), y = mapaEstatico(v, faixas, ganhos, 0, limites), u = aberturas(v, faixas, limites);
    inclinacao.push(y - anterior);
    mudando.push(Object.keys(faixas).filter(n => Math.abs(u[n] - uAnterior[n]) > 1e-12).length);
    anterior = y; uAnterior = u;
  }
  const escala = Math.max(...inclinacao.map(Math.abs)) || 1;
  const avisos = [];
  if (inclinacao.some(x => x > 1e-9 * escala) && inclinacao.some(x => x < -1e-9 * escala))
    avisos.push("Mapa não monotônico: a saída sobe numa faixa e desce em outra; um PI só não opera as duas.");
  const parado = inclinacao.filter(x => Math.abs(x) < 1e-6 * escala).length / inclinacao.length;
  if (parado > 5e-3) avisos.push(`Zona morta: ${Math.round(100 * parado)}% do comando não move nenhum recurso.`);
  const juntos = mudando.filter(c => c > 1).length / mudando.length;
  if (juntos > 5e-3) avisos.push(`Sobreposição: em ${Math.round(100 * juntos)}% do comando dois recursos se movem juntos.`);
  return avisos;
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

function cortesInternos(faixas) {
  const lista = new Set();
  for (const [a, b] of Object.values(faixas)) for (const x of [a, b]) if (x > 1e-9 && x < 1 - 1e-9) lista.add(x);
  return [...lista].sort((x, y) => x - y);
}

// Mesmas métricas de `avaliar_faixa`.
function integrarTrapezio(valores) {
  let soma = 0;
  for (let k = 1; k < N; k++) soma += (TEMPO[k] - TEMPO[k - 1]) * (valores[k] + valores[k - 1]) / 2;
  return soma;
}
export function avaliar(r) {
  const erro = r.y.map((y, k) => r.r[k] - y);
  const limite = TEMPO[N - 1] - 0.05 * (TEMPO[N - 1] - TEMPO[0]);
  let soma = 0, contagem = 0, variacao = 0;
  for (let k = 0; k < N; k++) {
    if (TEMPO[k] >= limite) { soma += erro[k]; contagem++; }
    if (k) variacao += Math.abs(r.v[k] - r.v[k - 1]);
  }
  let trocas = 0;
  for (const c of cortesInternos(r.faixas))
    for (let k = 1; k < N; k++) if ((r.v[k] > c) !== (r.v[k - 1] > c)) trocas++;
  return {IAE: integrarTrapezio(erro.map(Math.abs)), erro_final: soma / contagem, variacao_comando: 100 * variacao,
    trocas, uso: Object.fromEntries(Object.entries(r.u).map(([n, u]) => [n, integrarTrapezio(u)]))};
}

function sinalReferencia(p) {
  const mudancas = [[T_ALTA, p.referencia_alta], [T_FINAL, p.referencia_final]];
  return TEMPO.map(t => {
    let valor = DADOS.referencia.inicial;
    for (const [instante, novo] of mudancas) if (t >= instante) valor = novo;
    return valor;
  });
}

// executar_exemplo1: mesmos modelos identificados; divisores e PIs reprojetados por IMC com os λ escolhidos;
// o aquecedor real tem o ganho multiplicado pelo efeito e a abertura limitada ao máximo.
export function simular(entrada = PADRAO) {
  const p = {...PADRAO, ...entrada};
  for (const [id, f] of Object.entries(PARAMETROS))
    if (!Number.isFinite(p[id]) || p[id] < f.minimo - 1e-9 || p[id] > f.maximo + 1e-9)
      throw new Error(`${f.nome} deve ficar entre ${f.minimo} e ${f.maximo}.`);
  const lambdas = {agua: p.tempo_imc_agua, eletrico: p.tempo_imc_eletrico};
  const plantas = {...DADOS.plantas, eletrico: {...DADOS.plantas.eletrico, K: p.efeito_eletrico * DADOS.plantas.eletrico.K}};
  const limites = {eletrico: [0, p.eletrico_max / 100]};
  const ganhos = Object.fromEntries(RECURSOS.map(n => [n, plantas[n].K]));
  const r = sinalReferencia(p);
  const d = TEMPO.map(t => (t >= DADOS.perturbacao.inicio ? p.variacao_externa : 0));
  const ruido = DADOS.ruido_normal.map(z => (p.ruido ? p.ruido * z : 0));
  const resultados = {}, avisos = {};
  for (const nome of ARRANJOS) {
    const opcoes = DADOS.arranjos[nome];
    const usados = RECURSOS.filter(n => !opcoes.recursos || opcoes.recursos.includes(n));
    const modelos = Object.fromEntries(usados.map(n => [n, DADOS.modelos[n]]));
    const faixas = projetarDivisor(modelos, usados, opcoes.regra || "ganhos", lambdas);
    const controlador = projetarControlador(modelos, faixas, lambdas, opcoes.sintonia || "unica");
    avisos[nome] = verificarDivisor(faixas, Object.fromEntries(usados.map(n => [n, modelos[n].K])), limites);
    const v0 = comandoDeEquilibrio(r[0], faixas, ganhos, DADOS.saida_base, limites);
    const u0 = aberturas(v0, faixas, limites);
    const y0 = mapaEstatico(v0, faixas, ganhos, DADOS.saida_base, limites);
    const recurso = Object.fromEntries(usados.map(n => [n, new Primeira(plantas[n])]));
    const externo = new Primeira(DADOS.canal_perturbacao);
    const trechos = controlador.trechos;
    const parametros = v => {
      let indice = 0, menor = Infinity;
      trechos.forEach(([a, b], i) => {
        const dist = v >= a && v <= b ? 0 : Math.min(Math.abs(v - a), Math.abs(v - b));
        if (dist < menor) { menor = dist; indice = i; }
      });
      return trechos[indice];
    };
    const [minimo, maximo] = [0 - v0, 1 - v0];
    let dvAnterior = 0, eAnterior = 0;
    const res = {r, y: new Array(N), v: new Array(N), u: Object.fromEntries(usados.map(n => [n, new Array(N)])),
      faixas, controlador, v0, y0, capacidade: [mapaEstatico(0, faixas, ganhos, DADOS.saida_base, limites), mapaEstatico(1, faixas, ganhos, DADOS.saida_base, limites)]};
    for (let k = 0; k < N; k++) {
      let y = 0;
      for (const n of usados) y += recurso[n].saida();
      y += externo.saida();
      const erro = (r[k] - y0) - (y + ruido[k]);
      const [, , Kc, Ti] = parametros(v0 + dvAnterior);
      const dv = Math.min(Math.max(dvAnterior + Kc * (erro - eAnterior) + Kc * DT * erro / Ti, minimo), maximo);
      dvAnterior = dv; eAnterior = erro;
      const u = aberturas(v0 + dv, faixas, limites);
      res.y[k] = y0 + y; res.v[k] = v0 + dv;
      for (const n of usados) {
        const du = u[n] - u0[n];
        res.u[n][k] = u0[n] + du;
        recurso[n].avancar(du);
      }
      externo.avancar(d[k]);
    }
    res.metricas = avaliar(res);
    resultados[nome] = res;
  }
  return {parametros: p, plantas, limites, ganhos, r, d, avisos, resultados};
}

// ---------------------------------------------------------------- desenho
const casas = (v, n) => v.toLocaleString("pt-BR", {minimumFractionDigits: n, maximumFractionDigits: n});
const nomeRecurso = n => DADOS.nomes[n] || n;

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
const extremos = valores => valores.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);

// Quadros de cada painel, como em mostrar_respostas / mostrar_divisor do notebook.
function quadrosTempo(sim, painel, arranjos) {
  const lista = [];
  const res = nome => sim.resultados[nome];
  if (painel === "temperatura") lista.push({titulo: "Temperatura", eixo: "Temperatura (°C)", series: [
    {nome: "r", valores: sim.r, cor: COR.referencia, largura: 1.2, traco: "5 3"},
    ...arranjos.map(n => ({nome: n, valores: res(n).y, cor: DADOS.cores[n], largura: 1.7}))]});
  if (painel === "comando") lista.push({titulo: "Comando v", eixo: "Comando v (%)", fixo: [-4, 104],
    horizontais: arranjos.flatMap(n => cortesInternos(res(n).faixas).map(c => ({valor: 100 * c, cor: DADOS.cores[n]}))),
    series: arranjos.map(n => ({nome: n, valores: res(n).v.map(v => 100 * v), cor: DADOS.cores[n], largura: 1.5}))});
  for (const recurso of RECURSOS) if (painel === recurso) lista.push({titulo: nomeRecurso(recurso), eixo: `${nomeRecurso(recurso)} (%)`, fixo: [-4, 104],
    series: arranjos.map(n => ({nome: n, valores: (res(n).u[recurso] || new Array(N).fill(0)).map(u => 100 * u), cor: DADOS.cores[n], largura: 1.5}))});
  return lista;
}

const ESQ = 62, DIR = 12, TOPO = 24, BASE = 24, VAO = 16;

function desenhar(alvo, quadros, eixoX) {
  const largura = Math.max(300, Math.round(alvo.clientWidth || 760));
  const pw = largura - ESQ - DIR;
  const unico = quadros.length === 1;
  const hp = unico ? (largura < 520 ? 230 : 290) : (largura < 520 ? 130 : 150);
  const altura = quadros.length * (TOPO + hp) + (quadros.length - 1) * VAO + BASE + 18;
  const raiz = svg("svg", {viewBox: `0 0 ${largura} ${altura}`, role: "img",
    "aria-label": `${quadros.map(q => q.titulo).join(", ")} em função de ${eixoX.nome}`});
  const X = x => ESQ + pw * (x - eixoX.min) / (eixoX.max - eixoX.min);
  const passoDesenho = Math.max(1, Math.round(eixoX.xs.length / Math.max(pw * 2, 300)));
  const molduras = [];
  quadros.forEach((q, i) => {
    const topo = i * (TOPO + hp + VAO) + TOPO;
    const [min, max] = q.fixo || (() => {
      const [a, b] = extremos(q.series.flatMap(s => s.valores));
      const folga = (b - a) * .06 || .5;
      return [a - folga, b + folga];
    })();
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const {lista, casas: c} = marcas(min, max);
    const grupo = svg("g");
    const recorte = `fd-recorte-${i}-${Math.round(Math.random() * 1e9)}`;
    const defs = svg("defs"), clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: ESQ, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "fd-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    for (const v of lista) {
      dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(v), y2: Y(v), class: "fd-grade"}));
      grupo.append(svg("text", {x: ESQ - 6, y: Y(v) + 4, "text-anchor": "end", class: "fd-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c})));
    }
    for (let x = eixoX.min; x <= eixoX.max + 1e-9; x += eixoX.grade) {
      dentro.append(svg("line", {x1: X(x), x2: X(x), y1: topo, y2: topo + hp, class: "fd-grade"}));
      if (i === quadros.length - 1) grupo.append(svg("text", {x: X(x), y: topo + hp + 16, "text-anchor": "middle", class: "fd-eixo"}, x));
    }
    for (const x of eixoX.marcas || []) dentro.append(svg("line", {x1: X(x), x2: X(x), y1: topo, y2: topo + hp, class: "fd-marca"}));
    for (const h of q.horizontais || []) dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(h.valor), y2: Y(h.valor),
      stroke: h.cor, "stroke-width": 1, "stroke-dasharray": "1.5 2.5", opacity: .8}));
    for (const s of q.series) {
      const pontos = [];
      const n = eixoX.xs.length;
      for (let k = 0; k < n; k += passoDesenho) pontos.push(`${X(eixoX.xs[k]).toFixed(1)},${Y(s.valores[k]).toFixed(2)}`);
      if ((n - 1) % passoDesenho) pontos.push(`${X(eixoX.xs[n - 1]).toFixed(1)},${Y(s.valores[n - 1]).toFixed(2)}`);
      dentro.append(svg("polyline", {points: pontos.join(" "), fill: "none", stroke: s.cor, "stroke-width": s.largura,
        "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
    }
    for (const rotulo of q.rotulos || []) dentro.append(svg("text", {x: X(rotulo.x), y: Y(rotulo.y) - 6, "text-anchor": "middle",
      class: "fd-rotulo", fill: rotulo.cor}, rotulo.texto));
    grupo.append(dentro, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "fd-moldura"}));
    grupo.append(svg("text", {x: 12, y: topo + hp / 2, "text-anchor": "middle", class: "fd-eixo-nome",
      transform: `rotate(-90 12 ${topo + hp / 2})`}, q.eixo));
    grupo.append(svg("text", {x: ESQ + pw / 2, y: topo - 8, "text-anchor": "middle", class: "fd-titulo-quadro"}, q.titulo));
    const cursor = svg("line", {y1: topo, y2: topo + hp, class: "fd-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    molduras.push({cursor, quadro: q});
  });
  raiz.append(svg("text", {x: ESQ + pw / 2, y: altura - 2, "text-anchor": "middle", class: "fd-eixo"}, eixoX.nome));
  alvo.replaceChildren(raiz);
  return {raiz, largura, pw, X, molduras, eixoX};
}

// ---------------------------------------------------------------- leitura dos resultados
function janela(valores, t0, t1) {
  return valores.filter((_, k) => TEMPO[k] >= t0 - 1e-9 && TEMPO[k] <= t1 + 1e-9);
}
const media = lista => lista.reduce((s, v) => s + v, 0) / lista.length;
function instante(condicao, t0, t1 = DADOS.tempo_final) {
  for (let k = 0; k < N; k++) if (TEMPO[k] >= t0 - 1e-9 && TEMPO[k] <= t1 + 1e-9 && condicao(k)) return TEMPO[k];
  return null;
}
function minimoEm(valores, t0, t1) {
  let menor = Infinity, quando = t0;
  for (let k = 0; k < N; k++) if (TEMPO[k] >= t0 && TEMPO[k] < t1 && valores[k] < menor) { menor = valores[k]; quando = TEMPO[k]; }
  return [menor, quando];
}

function insights(sim) {
  const [nAgua, nGanhos, nControl] = ARRANJOS;
  const ag = sim.resultados[nAgua], ga = sim.resultados[nGanhos], co = sim.resultados[nControl];
  const [, t1] = DADOS.referencia.mudancas[0], [t2, rFinal] = DADOS.referencia.mudancas[1];
  const [tAlto, rAlto] = DADOS.referencia.mudancas[0], r0 = DADOS.referencia.inicial;
  const tP = DADOS.perturbacao.inicio, queda = DADOS.perturbacao.amplitude;
  const ideal = n => imc(DADOS.modelos[n], DADOS.tempo_imc).Kc;
  const naValvula = (res, n) => res.controlador.Kc / (res.faixas[n][1] - res.faixas[n][0]);
  const t90 = res => instante(k => res.y[k] >= r0 + .9 * (rAlto - r0), tAlto, tP) - tAlto;
  const t90d = res => instante(k => res.y[k] <= rAlto - .9 * (rAlto - rFinal), t2) - t2;
  const logo = (res, valores) => media(janela(valores, t2 + .2, t2 + .6));
  const zera = res => instante(k => res.u.eletrico[k] < .002, t2) - t2;
  const [minGa, tMinGa] = minimoEm(ga.y, tP, t2), [minCo, tMinCo] = minimoEm(co.y, tP, t2);
  const [minAgua, tMinAgua] = minimoEm(ag.y, t2, DADOS.tempo_final + 1);
  const [aguaMin] = minimoEm(ag.u.agua, t2, DADOS.tempo_final + 1);
  const aguaFinal = media(janela(ga.u.agua, DADOS.tempo_final - 5, DADOS.tempo_final));
  const vFinal = media(janela(ga.v, DADOS.tempo_final - 10, DADOS.tempo_final));
  const corte = nome => cortesInternos(sim.resultados[nome].faixas)[0];
  const itens = [
    ["Um recurso só não dá conta",
      `A água sozinha leva o ambiente no máximo a ${casas(ag.capacidade[1], 0)} °C (${casas(DADOS.saida_base, 0)} + ${casas(DADOS.plantas.agua.K, 0)}). Com a referência em ${casas(rAlto, 0)} °C, a válvula satura em 100% e sobra um erro de ${casas(rAlto - ag.capacidade[1], 0)} °C. Quando a temperatura externa cai ${casas(-queda, 0)} °C em ${casas(tP, 0)} min, ela não tem como compensar: a temperatura vai para ${casas(media(janela(ag.y, t2 - 5, t2)), 1)} °C. Nenhuma sintonia resolve falta de capacidade; a faixa dividida resolve, porque o aquecedor completa o que falta.`],
    ["O caminho do projeto: o ganho que chega a cada válvula",
      `Pelos ganhos, a divisão fica em ${casas(100 * corte(nGanhos), 0)}% (trechos ∝ |K|); pelos controladores, em ${casas(100 * corte(nControl), 0)}% (trechos ∝ 1/Kc de cada recurso). O Kc que chega à válvula é Kc/Δv da faixa. A água recebe ${casas(naValvula(ga, "agua"), 3)} nas duas divisões, o seu valor ideal (${casas(ideal("agua"), 3)}). O aquecedor recebe ${casas(naValvula(ga, "eletrico"), 3)} pelos ganhos, quase o dobro do ideal (${casas(ideal("eletrico"), 3)}), e exatamente ${casas(naValvula(co, "eletrico"), 3)} pelos controladores.`],
    ["Subida: a integral decide",
      `O PI único usa a dinâmica da água (Ti = ${casas(ga.controlador.Ti, 1)} min) em toda a faixa; o de compromisso usa a média das duas faixas (Ti = ${casas(co.controlador.Ti, 1)} min). Com a integral mais rápida, a divisão pelos controladores chega a 90% do degrau em ${casas(t90(co), 1)} min, contra ${casas(t90(ga), 1)} min pelos ganhos. Nenhum dos dois passa da referência.`],
    ["Perturbação: Kc maior reage mais forte",
      `A queda de ${casas(-queda, 0)} °C na temperatura externa chega com atraso de ${casas(DADOS.canal_perturbacao.theta, 0)} min. O aquecedor, que estava em ${casas(100 * media(janela(ga.u.eletrico, tP - 5, tP)), 0)}%, sobe para ${casas(100 * media(janela(ga.u.eletrico, t2 - 3, t2)), 0)}% pelos ganhos. Com Kc = ${casas(ga.controlador.Kc, 4)}, a temperatura cai só até ${casas(minGa, 1)} °C (${casas(tMinGa, 0)} min); com o Kc menor dos controladores (${casas(co.controlador.Kc, 4)}), até ${casas(minCo, 1)} °C (${casas(tMinCo, 0)} min).`],
    ["Descida: o tamanho do salto define quem sai primeiro",
      `Quando a referência cai para ${casas(rFinal, 0)} °C, a ação proporcional dá um salto de Kc × ${casas(rAlto - rFinal, 0)} °C no comando. Pelos ganhos, v vai para ${casas(100 * logo(ga, ga.v), 0)}% e o aquecedor cai para ${casas(100 * logo(ga, ga.u.eletrico), 0)}%; ele zera ${casas(zera(ga), 0)} min depois. Pelos controladores, o salto é menor: v vai para ${casas(100 * logo(co, co.v), 0)}%, ainda no meio da faixa do aquecedor (${casas(100 * logo(co, co.u.eletrico), 0)}%), que só zera ${casas(zera(co), 0)} min depois. Por isso a descida leva ${casas(t90d(co), 0)} min (90%), contra ${casas(t90d(ga), 0)} min pelos ganhos.`],
    ["Só água na descida: salto grande demais",
      `O PI da água sozinha tem Kc = ${casas(ag.controlador.Kc, 3)}: o salto fecha a válvula para ${casas(100 * aguaMin, 0)}%, bem abaixo dos ${casas(100 * aguaFinal, 0)}% necessários com a temperatura externa mais baixa. A temperatura passa da referência e chega a ${casas(minAgua, 1)} °C (${casas(tMinAgua, 0)} min) antes de voltar.`],
    ["Ruído e trocas de faixa",
      `Com σ = ${casas(DADOS.ruido, 2)} °C na medição, o comando treme (variação de ${casas(ga.metricas.variacao_comando, 0)}% pelos ganhos, ${casas(co.metricas.variacao_comando, 0)}% pelos controladores, que têm Kc menor). No fim, pelos ganhos, v fica em ${casas(100 * vFinal, 0)}%, perto da divisão de ${casas(100 * corte(nGanhos), 0)}%: o ruído o faz cruzar a divisão ${ga.metricas.trocas} vezes, ligando e desligando o aquecedor por instantes.`],
  ];
  const lista = criar("div", {classe: "fd-insights-lista"});
  for (const [titulo, texto] of itens) lista.append(criar("article", {}, criar("h4", {texto: titulo}), criar("p", {texto})));
  const aviso = criar("p", {classe: "fd-aviso", hidden: "",
    texto: "Os números desta seção são do Exemplo 1 com os valores iniciais. Os painéis e a tabela acima mostram o ensaio com os parâmetros atuais."});
  return {no: criar("section", {classe: "fd-insights", "aria-label": "Por que esses resultados"},
    criar("h3", {texto: "Por que esses resultados?"}), aviso, lista), aviso};
}

function amostra(tipo, cor) {
  const i = criar("i", {"aria-hidden": "true", classe: `fd-amostra fd-${tipo}`});
  i.style.borderTopColor = cor;
  return i;
}

function campoDeslizante(id, f) {
  const entrada = criar("input", {type: "range", id: `fd-${id}`, min: f.minimo, max: f.maximo, step: f.passo, value: PADRAO[id]});
  const valor = criar("output", {for: `fd-${id}`, classe: "fd-valor"});
  const rotulo = criar("label", {for: `fd-${id}`, classe: "fd-rotulo"}, criar("span", {texto: f.nome}), valor);
  const escrever = () => {
    valor.textContent = `${casas(entrada.valueAsNumber, f.casas)}${f.unidade ? " " + f.unidade : ""}`;
  };
  escrever();
  entrada.addEventListener("input", escrever);
  return {no: criar("div", {classe: "fd-campo"}, rotulo, entrada), entrada, escrever};
}

export function montarFaixaDividida(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "fd-lab", "aria-label": "Exemplo 1 de controle por faixa dividida"});
  const estado = {painel: "todos", comparacao: DADOS.comparacao_inicial};
  const padrao = simular();      // Exemplo 1 com os valores iniciais: base da leitura dos resultados
  let sim = padrao;

  // Coluna lateral: parâmetros, comparação, exportação e projeto.
  const lateral = criar("form", {classe: "fd-controles"});
  lateral.addEventListener("submit", evento => evento.preventDefault());
  const campos = {};
  const grade = criar("div", {classe: "fd-parametros"});
  for (const [id, f] of Object.entries(PARAMETROS)) {
    campos[id] = campoDeslizante(id, f);
    campos[id].entrada.addEventListener("change", atualizar);
    grade.append(campos[id].no);
  }
  const restaurar = criar("button", {type: "button", classe: "fd-botao fd-neutro", texto: "Restaurar Exemplo 1"});
  restaurar.addEventListener("click", () => {
    for (const [id, campo] of Object.entries(campos)) { campo.entrada.value = PADRAO[id]; campo.escrever(); }
    atualizar();
  });
  const avisos = criar("p", {classe: "fd-aviso", hidden: ""});
  const seletor = criar("select", {id: "fd-comparar"});
  DADOS.comparacoes.forEach((c, i) => seletor.append(criar("option", {value: i, texto: c.join(" + ")})));
  seletor.value = DADOS.comparacoes.findIndex(c => c.join() === estado.comparacao.join());
  seletor.addEventListener("change", () => { estado.comparacao = DADOS.comparacoes[seletor.value]; atualizar(); });
  const csv = criar("button", {type: "button", classe: "fd-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "fd-botao fd-neutro", texto: "Baixar JSON"});
  const projeto = criar("dl", {classe: "fd-projeto"});
  lateral.append(criar("h3", {texto: "Parâmetros do ensaio"}), grade, restaurar, avisos, criar("h4", {texto: "Comparar"}),
    criar("div", {classe: "fd-campo"}, criar("label", {for: "fd-comparar", classe: "fd-rotulo", texto: "Arranjos nos painéis"}), seletor),
    criar("div", {classe: "fd-acoes"}, csv, json), criar("h4", {texto: "Projeto"}), projeto);

  // Coluna principal: abas, figura, tabela e leitura dos resultados.
  const abas = criar("div", {classe: "fd-abas", role: "tablist", "aria-label": "Painéis"});
  const botoes = {};
  for (const [chave, info] of Object.entries(PAINEIS)) {
    const b = criar("button", {type: "button", role: "tab", id: `fd-aba-${chave}`, "aria-controls": "fd-figura", texto: info.rotulo});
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
  const pergunta = criar("p", {classe: "fd-pergunta"});
  const legenda = criar("div", {classe: "fd-legenda"});
  const grafico = criar("div", {classe: "fd-grafico"});
  const leitura = criar("div", {classe: "fd-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "fd-figura", id: "fd-figura", role: "tabpanel"},
    pergunta, legenda, criar("div", {classe: "fd-tela"}, grafico, leitura), nota);

  const tabela = criar("table", {}, criar("caption", {texto: "Métricas do ensaio atual"}));
  const colunas = [["IAE", "IAE", "°C·min", 1, true], ["erro_final", "Erro final", "°C", 3, true],
    ["variacao_comando", "Variação do comando", "%", 0, true], ["trocas", "Trocas de faixa", "passagens", 0, true],
    ...RECURSOS.map(n => [`uso_${n}`, `Uso ${nomeRecurso(n).toLowerCase()}`, "abertura·min", 1, false])];
  tabela.append(criar("thead", {}, criar("tr", {}, criar("th", {scope: "col", texto: "Arranjo"}),
    ...colunas.map(([, t, u]) => criar("th", {scope: "col"}, document.createTextNode(t), criar("small", {texto: u}))))));
  const corpo = criar("tbody");
  tabela.append(corpo);
  const resumo = criar("p", {classe: "fd-estado", role: "status"});
  const leituraResultados = insights(padrao);
  const experimente = criar("details", {classe: "fd-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Suba a referência alta para 39 °C. Por que nenhum arranjo chega lá? Compare com a capacidade em “Projeto”.",
    "Limite a abertura do aquecedor a 50% e compare o erro após a queda da temperatura externa. Confira o aviso de zona morta.",
    "Zere o ruído. Quantas trocas de faixa sobram em cada arranjo?",
    "Baixe o λ do aquecedor para 4 min. Por que a divisão pelos ganhos e o PI único não mudam, e a divisão pelos controladores muda?",
    "Suba o λ da água para 25 min. Por que a divisão pelos ganhos fica mais lenta também na faixa do aquecedor? Dica: o PI único usa o maior λ.",
    "Ajuste o ganho real do aquecedor para 1,4 vez o ganho do modelo e compare as trocas de faixa. Observe o comando v perto do ponto de divisão.",
    "Troque a queda da temperatura externa por um aumento de 3 °C. Qual recurso o PI fecha primeiro?",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);

  const rodape = criar("p", {classe: "fd-origem"});
  const id = DADOS.identificacao;
  rodape.append(document.createTextNode(`Plantas, modelos identificados (água ${id.agua.escolhido}, FIT ${casas(id.agua.fit_validacao, 1)}%; aquecedor ${id.eletrico.escolhido}, FIT ${casas(id.eletrico.fit_validacao, 1)}%) e ruído vêm do notebook (${DADOS.exemplo}). A página projeta os divisores e os PIs como o notebook (executar_exemplo1) e percorre a mesma malha de simular_faixa_dividida, com passo de ${casas(DADOS.passo, 1)} min.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));

  const principal = criar("div", {classe: "fd-resultados"}, abas, figura,
    criar("div", {classe: "fd-tabela", role: "region", tabindex: "0", "aria-label": "Métricas por arranjo"}, tabela),
    resumo, experimente, leituraResultados.no);
  raiz.append(criar("div", {classe: "fd-bancada"}, lateral, principal), rodape);
  pai.append(raiz);

  let desenho = null;
  const valor = (nome, campo) => {
    const m = sim.resultados[nome].metricas;
    return campo.startsWith("uso_") ? m.uso[campo.slice(4)] : m[campo];
  };
  function parametros() {
    return Object.fromEntries(Object.keys(PARAMETROS).map(id => [id, campos[id].entrada.valueAsNumber]));
  }
  function atualizar() {
    try {
      sim = simular(parametros());
    } catch (erro) {
      resumo.textContent = erro.message;
      return;
    }
    const alterado = Object.keys(PARAMETROS).some(id => Math.abs(sim.parametros[id] - PADRAO[id]) > 1e-9);
    leituraResultados.aviso.hidden = !alterado;
    const mensagens = ARRANJOS.flatMap(n => sim.avisos[n].map(a => `${n}: ${a}`));
    for (const n of ARRANJOS.slice(1)) {
      const teto = sim.resultados[n].capacidade[1] + Math.min(0, sim.parametros.variacao_externa);
      const alvo = Math.max(sim.parametros.referencia_alta, sim.parametros.referencia_final);
      if (alvo > teto + 1e-9)
        mensagens.push(`${n}: a referência de ${casas(alvo, 0)} °C passa do que os recursos alcançam (${casas(teto, 1)} °C${sim.parametros.variacao_externa < 0 ? " com a temperatura externa mais baixa" : ""}).`);
    }
    avisos.replaceChildren(...mensagens.flatMap((m, i) => i ? [criar("br"), document.createTextNode(m)] : [document.createTextNode(m)]));
    avisos.hidden = !mensagens.length;
    const nomes = estado.comparacao;
    const melhores = Object.fromEntries(colunas.filter(c => c[4]).map(([campo]) =>
      [campo, Math.min(...nomes.map(n => Math.abs(valor(n, campo))))]));
    corpo.replaceChildren(...nomes.map(n => criar("tr", {}, criar("th", {scope: "row", texto: n}),
      ...colunas.map(([campo, , , c, destacar]) => {
        const v = valor(n, campo);
        if (v === undefined) return criar("td", {texto: "—"});
        const melhor = destacar && nomes.length > 1 && Math.abs(Math.abs(v) - melhores[campo]) < 1e-9;
        return criar("td", {classe: melhor ? "fd-melhor" : "", texto: casas(v, c)});
      }))));
    resumo.textContent = nomes.length > 1
      ? "As células destacadas mostram o melhor resultado nas métricas de desempenho. Para o erro final, vale o menor valor absoluto. O uso de cada recurso é a integral da abertura no tempo."
      : "Em “Arranjos nos painéis”, selecione uma combinação para comparar os resultados. O uso de cada recurso é a integral da abertura no tempo.";
    const m = DADOS.modelos, p = sim.parametros;
    const lambda = p.tempo_imc_agua === p.tempo_imc_eletrico ? `${casas(p.tempo_imc_agua, 0)} min nos dois recursos`
      : `água ${casas(p.tempo_imc_agua, 0)} min · aquecedor ${casas(p.tempo_imc_eletrico, 0)} min`;
    projeto.replaceChildren(...[
      ["Modelo da água (identificado)", `K ${casas(m.agua.K, 2)} °C · τ ${casas(m.agua.tau, 2)} min · θ ${casas(m.agua.theta, 2)} min`],
      ["Modelo do aquecedor (identificado)", `K ${casas(m.eletrico.K, 2)} °C · τ ${casas(m.eletrico.tau, 2)} min · θ ${casas(m.eletrico.theta, 2)} min`],
      ...(p.efeito_eletrico !== 1 || p.eletrico_max !== 100 ? [["Aquecedor real",
        `K ${casas(sim.plantas.eletrico.K, 2)} °C (${casas(p.efeito_eletrico, 2)} × planta) · abertura até ${casas(p.eletrico_max, 0)}%`]] : []),
      ["IMC λ", lambda],
      ...nomes.flatMap(n => {
        const r = sim.resultados[n];
        const divisao = Object.entries(r.faixas).map(([k, [a, b]]) => `${nomeRecurso(k).split(" ")[0].toLowerCase()} ${casas(100 * a, 0)}–${casas(100 * b, 0)}%`).join(" · ");
        return [[n, `${divisao} · capacidade ${casas(r.capacidade[1], 1)} °C`], ["PI", `${r.controlador.tipo === "compromisso" ? "compromisso" : "único"} · Kc ${casas(r.controlador.Kc, 4)} · Ti ${casas(r.controlador.Ti, 2)} min`]];
      }),
      ["Referência e perturbação", `${casas(DADOS.referencia.inicial, 0)} → ${casas(p.referencia_alta, 0)} °C (${casas(T_ALTA, 0)} min) → ${casas(p.referencia_final, 0)} °C (${casas(T_FINAL, 0)} min) · externa ${p.variacao_externa > 0 ? "+" : ""}${casas(p.variacao_externa, 1)} °C em ${casas(DADOS.perturbacao.inicio, 0)} min · ruído σ ${casas(p.ruido, 2)} °C`],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    redesenhar();
  }
  function quadrosAtuais() {
    const nomes = estado.comparacao;
    if (estado.painel === "divisor") {
      const v = Array.from({length: 501}, (_, i) => i / 500);
      const quadros = nomes.map(n => {
        const f = sim.resultados[n].faixas;
        return {titulo: `Divisor · ${n}`, eixo: "Abertura (%)", fixo: [-4, 104],
          series: Object.keys(f).map(r => ({nome: nomeRecurso(r), valores: v.map(x => 100 * aberturas(x, f, sim.limites)[r]),
            cor: COR[r], largura: 1.8, traco: TRACO_RECURSO[r]}))};
      });
      quadros.push({titulo: "Temperatura em regime", eixo: "Temperatura (°C)",
        series: nomes.map(n => ({nome: n, valores: v.map(x => mapaEstatico(x, sim.resultados[n].faixas, sim.ganhos, DADOS.saida_base, sim.limites)),
          cor: DADOS.cores[n], largura: 1.8}))});
      return {quadros, eixoX: {nome: "Comando v (%)", xs: v.map(x => 100 * x), min: 0, max: 100, grade: 20}};
    }
    const paineis = estado.painel === "todos" ? PAINEIS_TEMPO : [estado.painel];
    return {quadros: paineis.flatMap(p => quadrosTempo(sim, p, nomes)),
      eixoX: {nome: "Tempo (min)", xs: TEMPO, min: 0, max: DADOS.tempo_final, grade: 50, marcas: DADOS.marcas}};
  }
  function redesenhar() {
    const info = PAINEIS[estado.painel];
    for (const [chave, b] of Object.entries(botoes)) {
      b.setAttribute("aria-selected", String(chave === estado.painel));
      b.tabIndex = chave === estado.painel ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", `fd-aba-${estado.painel}`);
    pergunta.textContent = info.pergunta;
    const itens = estado.painel === "divisor"
      ? [["linha", COR.agua, "Água quente"], ["tracejado", COR.eletrico, "Aquecedor elétrico"],
         ...estado.comparacao.map(n => ["linha", DADOS.cores[n], `${n} (regime)`])]
      : [["tracejado", COR.referencia, "Referência"], ...estado.comparacao.map(n => ["linha", DADOS.cores[n], n])];
    legenda.replaceChildren(...itens.map(([tipo, cor, texto]) => criar("span", {}, amostra(tipo, cor), document.createTextNode(texto))));
    const p = sim.parametros, externa = p.variacao_externa;
    nota.textContent = estado.painel === "divisor"
      ? "Toque no gráfico ou passe o cursor sobre ele para ler as aberturas e a temperatura em regime para cada comando."
      : `Referência: ${casas(DADOS.referencia.inicial, 0)} → ${casas(p.referencia_alta, 0)} °C em ${casas(T_ALTA, 0)} min e ${casas(p.referencia_final, 0)} °C em ${casas(T_FINAL, 0)} min; ${externa ? `a temperatura externa ${externa < 0 ? "cai" : "sobe"} ${casas(Math.abs(externa), 1)} °C` : "a temperatura externa não muda"} em ${casas(DADOS.perturbacao.inicio, 0)} min (linhas pontilhadas). Toque no gráfico ou passe o cursor sobre ele para ler os valores.`;
    const {quadros, eixoX} = quadrosAtuais();
    desenho = desenhar(grafico, quadros, eixoX);
    soltar();
  }
  function ler(evento) {
    if (!desenho) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) * desenho.largura / caixa.width;
    const {eixoX} = desenho;
    if (x < ESQ || x > ESQ + desenho.pw) { soltar(); return; }
    const alvo = eixoX.min + (x - ESQ) / desenho.pw * (eixoX.max - eixoX.min);
    const passo = eixoX.xs[1] - eixoX.xs[0];
    const k = Math.min(eixoX.xs.length - 1, Math.max(0, Math.round((alvo - eixoX.min) / passo)));
    const linhas = [criar("b", {texto: eixoX.nome.startsWith("Tempo") ? `t = ${casas(eixoX.xs[k], 1)} min` : `v = ${casas(eixoX.xs[k], 1)}%`})];
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", desenho.X(eixoX.xs[k])); m.cursor.setAttribute("x2", desenho.X(eixoX.xs[k]));
      m.cursor.setAttribute("visibility", "visible");
      const valores = m.quadro.series.map(s => `${s.nome} ${casas(s.valores[k], 2)}`).join(" · ");
      linhas.push(criar("span", {}, criar("strong", {texto: `${m.quadro.titulo}: `}), document.createTextNode(valores)));
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("fd-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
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
  csv.addEventListener("click", () => {
    const nomes = estado.comparacao;
    const cab = ["tempo (min)", "referência (°C)", ...nomes.flatMap(n => ["y (°C)", "v (%)", ...RECURSOS.map(r => `${nomeRecurso(r)} (%)`)].map(s => `${s} ${n}`))];
    const linhas = TEMPO.map((t, k) => [t.toFixed(1), sim.r[k], ...nomes.flatMap(n => {
      const r = sim.resultados[n];
      return [r.y[k], 100 * r.v[k], ...RECURSOS.map(rc => 100 * (r.u[rc] ? r.u[rc][k] : 0))];
    })].join(","));
    baixar("faixa-dividida-exemplo-1.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    const nomes = estado.comparacao;
    const saida = {ensaio: DADOS.exemplo, origem: DADOS.origem, semente: DADOS.semente, parametros: sim.parametros,
      modelos: DADOS.modelos, identificacao: DADOS.identificacao, avisos: sim.avisos,
      arranjos: Object.fromEntries(nomes.map(n => {
        const r = sim.resultados[n];
        return [n, {faixas: r.faixas, controlador: {tipo: r.controlador.tipo, Kc: r.controlador.Kc, Ti: r.controlador.Ti},
          comando_inicial: r.v0, capacidade: r.capacidade, metricas: r.metricas}];
      }))};
    baixar("faixa-dividida-exemplo-1.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  atualizar();
  return () => { observador.disconnect(); raiz.remove(); };
}
