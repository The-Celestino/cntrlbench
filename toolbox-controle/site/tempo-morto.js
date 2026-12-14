// Laboratório de tempo morto e preditor de Smith · notebook estrategias/06_tempo_morto_smith/toolbox.ipynb.
// Reproduz `estudo_preditor_smith(...)` do notebook: plantas da PD3, modelos identificados, PIDs da monografia,
// ruído e casos de referência vêm de tempo-morto-dados.js (gerado por estudos/gerar_tempo_morto.py). A página
// discretiza planta e modelo com segurador de ordem zero, representa os atrasos como z^-d, sintoniza o PI como
// o notebook (IMC, SIMC ou valores informados) e percorre a malha amostra a amostra, na mesma ordem de
// `montar_malha` e `simular`. Cada parâmetro da página corresponde a um argumento de `estudo_preditor_smith`.
import {DADOS} from "./tempo-morto-dados.js";

export const CASOS = ["Ideal", "Sem preditor", "Com preditor"];
export const COMBINACOES = [["Ideal"], ["Sem preditor"], ["Com preditor"], ["Ideal", "Sem preditor"],
  ["Ideal", "Com preditor"], ["Sem preditor", "Com preditor"], ["Ideal", "Sem preditor", "Com preditor"]];
export const ESTILOS = {
  Ideal: {cor: "#808080", traco: "6 4", largura: 1.6},
  "Sem preditor": {cor: "#000000", largura: 1.7},
  "Com preditor": {cor: "#0000ff", largura: 1.7},
};
const COR_REFERENCIA = "#ff0000", COR_LIMITE = "#808080", COR_CARGA = "#000000";
export const UNIDADES = {pd3: {saida: "°C", entrada: "W", rotulo: "°C e W (PD3)"},
  ua: {saida: "u.a.", entrada: "u.a.", rotulo: "u.a. (genérico)"}};
export const MODELOS = {P1D: "Identificado P1D", P2D: "Identificado P2D", P3D: "Identificado P3D",
  planta: "Igual à planta", informado: "Informado"};
export const CONTROLADORES = {imc: "IMC (Ti = τ)", simc: "SIMC (Ti = mín(τ, 4(λ+θ)))", informado: "Informado (Kc, Ti)",
  "PID A": "PID A da monografia", "PID B": "PID B da monografia"};

// Campos da página, na ordem dos argumentos de estudo_preditor_smith. `u` monta a unidade conforme `unidades`.
const S = "s";
export const PARAMETROS = {
  planta_K: {nome: "Ganho K", u: u => `${u.saida}/${u.entrada}`, minimo: 1e-9, maximo: 1e9},
  planta_tau1: {nome: "Constante τ₁", u: () => S, minimo: .01, maximo: 1e5},
  planta_tau2: {nome: "Constante τ₂ (0 = sem)", u: () => S, minimo: 0, maximo: 1e5},
  planta_tau3: {nome: "Constante τ₃ (0 = sem)", u: () => S, minimo: 0, maximo: 1e5},
  planta_theta: {nome: "Tempo morto θ", u: () => S, minimo: 0, maximo: 5000},
  modelo: {nome: "Modelo do preditor", opcoes: MODELOS},
  modelo_K: {nome: "Ganho K do modelo", u: u => `${u.saida}/${u.entrada}`, minimo: 1e-9, maximo: 1e9},
  modelo_tau1: {nome: "Constante τ₁ do modelo", u: () => S, minimo: .01, maximo: 1e5},
  modelo_tau2: {nome: "Constante τ₂ do modelo (0 = sem)", u: () => S, minimo: 0, maximo: 1e5},
  modelo_tau3: {nome: "Constante τ₃ do modelo (0 = sem)", u: () => S, minimo: 0, maximo: 1e5},
  modelo_theta: {nome: "Tempo morto θ do modelo", u: () => S, minimo: 0, maximo: 5000},
  controlador: {nome: "Sintonia", opcoes: CONTROLADORES},
  tempo_imc: {nome: "IMC λ", u: () => S, minimo: .1, maximo: 1e5},
  Kc_sem: {nome: "Kc sem preditor", u: u => `${u.entrada}/${u.saida}`, minimo: 1e-12, maximo: 1e12},
  Ti_sem: {nome: "Ti sem preditor", u: () => S, minimo: 1e-3, maximo: 1e6},
  Kc_com: {nome: "Kc com preditor e ideal", u: u => `${u.entrada}/${u.saida}`, minimo: 1e-12, maximo: 1e12},
  Ti_com: {nome: "Ti com preditor e ideal", u: () => S, minimo: 1e-3, maximo: 1e6},
  filtro: {nome: "Filtro F: constante T_F (0 = F = 1)", u: () => S, minimo: 0, maximo: 1e5},
  referencia: {nome: "Degrau da referência", u: u => u.saida, minimo: -1e9, maximo: 1e9},
  instante_referencia: {nome: "Instante da referência", u: () => S, minimo: 0, maximo: 1e6},
  inclinacao: {nome: "Inclinação da rampa (0 = degrau)", u: u => `${u.saida}/s`, minimo: 0, maximo: 1e9},
  carga_entrada: {nome: "Carga na entrada da planta", u: u => u.entrada, minimo: -1e12, maximo: 1e12},
  carga_saida: {nome: "Carga na saída", u: u => u.saida, minimo: -1e9, maximo: 1e9},
  instante_carga: {nome: "Instante da carga", u: () => S, minimo: 0, maximo: 1e6},
  ruido: {nome: "Ruído da medição σ", u: u => u.saida, minimo: 0, maximo: 1e9},
  semente: {nome: "Semente do ruído", u: () => "", minimo: 0, maximo: 4294967295, inteiro: true},
  limitar: {nome: "Limitar o comando (anti-windup)", marca: true},
  limite_min: {nome: "Comando mínimo", u: u => u.entrada, minimo: -1e12, maximo: 1e12},
  limite_max: {nome: "Comando máximo", u: u => u.entrada, minimo: -1e12, maximo: 1e12},
  duracao: {nome: "Duração", u: () => S, minimo: 1, maximo: 1e6},
  passo: {nome: "Passo de simulação", u: () => S, minimo: .01, maximo: 100},
  unidades: {nome: "Unidades", opcoes: Object.fromEntries(Object.entries(UNIDADES).map(([k, v]) => [k, v.rotulo]))},
};
export const GRUPOS = [
  ["Planta simulada", ["planta_K", "planta_tau1", "planta_tau2", "planta_tau3", "planta_theta"]],
  ["Modelo do preditor", ["modelo", "modelo_K", "modelo_tau1", "modelo_tau2", "modelo_tau3", "modelo_theta"]],
  ["Controlador PI", ["controlador", "tempo_imc", "Kc_sem", "Ti_sem", "Kc_com", "Ti_com", "filtro"]],
  ["Referência", ["referencia", "instante_referencia", "inclinacao"]],
  ["Cargas e ruído", ["carga_entrada", "carga_saida", "instante_carga", "ruido", "semente"]],
  ["Comando e simulação", ["limitar", "limite_min", "limite_max", "duracao", "passo", "unidades"]],
];
export const PADRAO = DADOS.exemplos[DADOS.padrao].parametros;
const MAXIMO_AMOSTRAS = 200001;

// ---------------------------------------------------------------- discretização (como no notebook)
// Python arredonda empates para o par: int(round(θ/Ts)) em atraso_discreto.
export function arredondarPar(x) {
  const f = Math.floor(x), r = x - f;
  if (Math.abs(r - .5) > 1e-12) return Math.round(x);
  return f % 2 === 0 ? f : f + 1;
}

function multiplicar(A, B) {
  const n = A.length, m = B[0].length, p = B.length;
  return Array.from({length: n}, (_, i) => Array.from({length: m}, (_, j) => {
    let soma = 0;
    for (let k = 0; k < p; k++) soma += A[i][k] * B[k][j];
    return soma;
  }));
}

// exp(M) por escalonamento e quadratura com série de Taylor (matrizes até 4×4).
function expm(M) {
  const n = M.length;
  const norma = Math.max(...M.map(linha => linha.reduce((s, v) => s + Math.abs(v), 0)));
  const vezes = Math.max(0, Math.ceil(Math.log2(norma || 1)) + 2);
  const A = M.map(linha => linha.map(v => v / 2 ** vezes));
  let termo = Array.from({length: n}, (_, i) => Array.from({length: n}, (_, j) => +(i === j)));
  let soma = termo.map(linha => linha.slice());
  for (let k = 1; k <= 24; k++) {
    termo = multiplicar(termo, A).map(linha => linha.map(v => v / k));
    soma = soma.map((linha, i) => linha.map((v, j) => v + termo[i][j]));
  }
  for (let k = 0; k < vezes; k++) soma = multiplicar(soma, soma);
  return soma;
}

// G0(s) = K/[(τ1 s + 1)(τ2 s + 1)...] em espaço de estados (cadeia de primeiras ordens) e ZOH exato.
export function discretizar({K, constantes}, Ts) {
  const n = constantes.length, M = Array.from({length: n + 1}, () => new Array(n + 1).fill(0));
  constantes.forEach((tau, i) => {
    M[i][i] = -Ts / tau;
    if (i) M[i][i - 1] = Ts / tau;
  });
  M[0][n] = K * Ts / constantes[0];
  const E = expm(M);
  return {Ad: E.slice(0, n).map(linha => linha.slice(0, n)), Bd: E.slice(0, n).map(linha => linha[n]), n};
}

class Lags {
  constructor(processo, Ts) {
    Object.assign(this, discretizar(processo, Ts));
    this.x = new Float64Array(this.n);
  }
  saida() { return this.x[this.n - 1]; }
  avancar(u) {
    const x = this.x, novo = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      let soma = this.Bd[i] * u;
      for (let j = 0; j <= i; j++) soma += this.Ad[i][j] * x[j];
      novo[i] = soma;
    }
    this.x = novo;
  }
}

class Atraso {
  constructor(amostras) { this.d = amostras; this.buffer = new Float64Array(amostras); this.i = 0; }
  saida(entrada) { return this.d ? this.buffer[this.i] : entrada; }
  avancar(entrada) {
    if (!this.d) return;
    this.buffer[this.i] = entrada;
    this.i = (this.i + 1) % this.d;
  }
}

// ---------------------------------------------------------------- projeto (como no notebook)
export function modeloDoPreditor(p) {
  if (p.modelo === "planta") return processo(p, "planta");
  if (p.modelo === "informado") return processo(p, "modelo");
  const c = DADOS.identificacao.candidatos[p.modelo];
  return {K: c.K, constantes: c.constantes, theta: c.theta};
}

function processo(p, prefixo) {
  return {K: p[`${prefixo}_K`], theta: p[`${prefixo}_theta`],
    constantes: [p[`${prefixo}_tau1`], p[`${prefixo}_tau2`], p[`${prefixo}_tau3`]].filter(t => t > 0)};
}

// pi_imc: Kc = τ/[K(λ + θ visto)], Ti = τ (IMC) ou mín(τ, 4(λ + θ visto)) (SIMC); o preditor esconde θ do PI.
export function sintonizar(p, modelo, caso) {
  if (p.controlador === "imc" || p.controlador === "simc") {
    const tau = modelo.constantes.reduce((a, b) => a + b, 0);
    const visto = caso === "Sem preditor" ? modelo.theta : 0;
    const Kc = tau / (modelo.K * (p.tempo_imc + visto));
    return {Kc, Ti: p.controlador === "imc" ? tau : Math.min(tau, 4 * (p.tempo_imc + visto))};
  }
  if (p.controlador === "informado")
    return caso === "Sem preditor" ? {Kc: p.Kc_sem, Ti: p.Ti_sem} : {Kc: p.Kc_com, Ti: p.Ti_com};
  const [P, I] = DADOS.pids_monografia[p.controlador];
  return {Kc: P, Ti: P / I};
}

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    if (f.opcoes) {
      if (!Object.hasOwn(f.opcoes, p[id])) throw new RangeError(`${f.nome}: escolha uma opção da lista.`);
      continue;
    }
    if (f.marca) continue;
    const v = p[id];
    if (!Number.isFinite(v) || v < f.minimo || v > f.maximo)
      throw new RangeError(`${f.nome}: use um valor entre ${f.minimo.toLocaleString("pt-BR")} e ${f.maximo.toLocaleString("pt-BR")}.`);
    if (f.inteiro && !Number.isInteger(v)) throw new RangeError(`${f.nome}: use um número inteiro.`);
  }
  if (p.limitar && !(p.limite_max > p.limite_min)) throw new RangeError("O comando máximo deve ser maior que o mínimo.");
  if (!p.casos?.length || p.casos.some(c => !CASOS.includes(c))) throw new RangeError("Escolha pelo menos um caso para simular.");
  if (Math.ceil((p.duracao + p.passo / 2) / p.passo) > MAXIMO_AMOSTRAS)
    throw new RangeError(`Use no máximo ${(MAXIMO_AMOSTRAS - 1).toLocaleString("pt-BR")} passos: aumente o passo ou reduza a duração.`);
}

// ---------------------------------------------------------------- sinais
function geradorNormal(semente) {
  let estado = semente >>> 0, reserva = null;
  const uniforme = () => {   // mulberry32
    estado = (estado + 0x6D2B79F5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => {
    if (reserva !== null) { const v = reserva; reserva = null; return v; }
    const r = Math.sqrt(-2 * Math.log(1 - uniforme())), a = 2 * Math.PI * uniforme();
    reserva = r * Math.sin(a);
    return r * Math.cos(a);
  };
}

// Mesma sequência do notebook (np.random.default_rng(semente).normal) na semente padrão e até o tamanho gravado.
export function ruido(sigma, semente, n) {
  if (!sigma) return {valores: new Float64Array(n), mesma_do_notebook: true};
  if (semente === DADOS.semente && n <= DADOS.ruido_normal.length)
    return {valores: Float64Array.from({length: n}, (_, k) => sigma * DADOS.ruido_normal[k]), mesma_do_notebook: true};
  const normal = geradorNormal(semente);
  return {valores: Float64Array.from({length: n}, () => sigma * normal()), mesma_do_notebook: false};
}

export function sinais(p) {
  const n = Math.ceil((p.duracao + p.passo / 2) / p.passo);
  const tempo = Float64Array.from({length: n}, (_, k) => k * p.passo);
  const r = Float64Array.from(tempo, t => {
    if (p.inclinacao > 0 && p.referencia !== 0)
      return p.referencia * Math.min(1, Math.max(0, p.inclinacao * (t - p.instante_referencia) / Math.abs(p.referencia)));
    return t >= p.instante_referencia ? p.referencia : 0;
  });
  const degrau = Uint8Array.from(tempo, t => +(t >= p.instante_carga));
  const du = Float64Array.from(degrau, a => a * p.carga_entrada), dy = Float64Array.from(degrau, a => a * p.carga_saida);
  return {tempo, r, du, dy, degrau, ruido: ruido(p.ruido, p.semente, n)};
}

// ---------------------------------------------------------------- malha (montar_malha + simular)
function criarMalha(planta, modelo, {Kc, Ti}, opcoes, Ts) {
  const malha = {
    planta: new Lags(planta, Ts), atrasoPlanta: new Atraso(arredondarPar(planta.theta / Ts)),
    preditor: opcoes.preditor, integral: 0, Kc, Ti, Ts, limites: opcoes.limites,
  };
  if (opcoes.preditor) {
    malha.modelo = new Lags(modelo, Ts);
    malha.atrasoModelo = new Atraso(arredondarPar(modelo.theta / Ts));
    if (opcoes.filtro > 0) {       // F(s) = 1/(T_F s + 1) por Tustin, como sample_system(..., 'tustin')
      const den = 2 * opcoes.filtro + Ts;
      malha.filtro = {a: (2 * opcoes.filtro - Ts) / den, b: Ts / den, estado: 0};
    }
  }
  return malha;
}

// Uma amostra: saídas no instante k, comando do PI e atualização dos estados.
function passo(m, r, du, dy, n) {
  const yProcesso = m.planta.saida();
  const y = yProcesso + dy, medido = y + n;
  let yFb = medido, yModelo = 0, erroPredicao = 0, erroFiltrado = 0;
  if (m.preditor) {
    yModelo = m.modelo.saida();
    erroPredicao = medido - m.atrasoModelo.saida(yModelo);
    erroFiltrado = m.filtro ? m.filtro.b * erroPredicao + m.filtro.estado : erroPredicao;
    yFb = yModelo + erroFiltrado;
  }
  const e = r - yFb;
  const livre = m.Kc * (e + m.integral / m.Ti);
  let u = livre;
  if (m.limites) {
    u = Math.min(Math.max(livre, m.limites[0]), m.limites[1]);
    // Integração condicional: congela a integral enquanto o erro empurra o comando para além do limite.
    if (!(livre !== u && Math.sign(e) === Math.sign(livre - u))) m.integral += m.Ts * e;
  } else m.integral += m.Ts * e;
  const atrasado = m.atrasoPlanta.saida(u + du);
  m.atrasoPlanta.avancar(u + du);
  m.planta.avancar(atrasado);
  if (m.preditor) {
    m.atrasoModelo.avancar(yModelo);
    m.modelo.avancar(u);
    if (m.filtro) m.filtro.estado = m.filtro.a * erroFiltrado + m.filtro.b * erroPredicao;
  }
  return {y, u, yFb, yModelo, erroPredicao};
}

// Estabilidade da malha linear (o notebook usa os polos): resposta livre a partir de um estado aleatório.
export function estavel(planta, modelo, pi, opcoes, Ts) {
  const m = criarMalha(planta, modelo, pi, {...opcoes, limites: null}, Ts);
  const aleatorio = geradorNormal(20261210);
  const vetores = () => [m.planta.x, m.atrasoPlanta.buffer, ...(m.preditor ? [m.modelo.x, m.atrasoModelo.buffer] : [])];
  for (const v of vetores()) for (let i = 0; i < v.length; i++) v[i] = aleatorio();
  m.integral = aleatorio();
  if (m.filtro) m.filtro.estado = aleatorio();
  const norma = () => {
    let soma = m.integral ** 2 + (m.filtro ? m.filtro.estado ** 2 : 0);
    for (const v of vetores()) for (let i = 0; i < v.length; i++) soma += v[i] * v[i];
    return Math.sqrt(soma);
  };
  const total = 20000 + 8 * (m.atrasoPlanta.d + (m.atrasoModelo?.d || 0));
  let log = 0, meio = 0;
  for (let k = 1; k <= total; k++) {
    passo(m, 0, 0, 0, 0);
    if (k % 100 === 0 || k === total) {
      const valor = norma();
      if (!Number.isFinite(valor)) return false;
      if (valor > 1e50 || valor < 1e-50) {    // reescala para seguir o crescimento sem estourar
        const fator = 1 / valor;
        for (const v of vetores()) for (let i = 0; i < v.length; i++) v[i] *= fator;
        m.integral *= fator;
        if (m.filtro) m.filtro.estado *= fator;
        log += Math.log(valor);
      }
      if (k === Math.floor(total / 2 / 100) * 100) meio = log + Math.log(norma());
    }
  }
  const crescimento = (log + Math.log(norma()) - meio) / (total - Math.floor(total / 2 / 100) * 100);
  return crescimento < 1e-6;
}

// indicadores do notebook: IAE e |u| máximo no horizonte; sobressinal e acomodação (2 %) na janela.
export function indicadores(tempo, referencia, y, u, inicio, janela, estavelMalha) {
  if (!estavelMalha) return {IAE: Infinity, sobressinal: NaN, acomodacao: NaN, u_max: NaN};
  let iae = 0, uMax = 0;
  for (let k = 0; k < tempo.length; k++) {
    uMax = Math.max(uMax, Math.abs(u[k]));
    if (k) iae += (tempo[k] - tempo[k - 1]) * (Math.abs(referencia[k] - y[k]) + Math.abs(referencia[k - 1] - y[k - 1])) / 2;
  }
  const fim = janela ?? tempo.length;
  const alvo = referencia[fim - 1];
  let maior = -Infinity, ultimoFora = -1;
  for (let k = 0; k < fim; k++) {
    maior = Math.max(maior, y[k]);
    if (Math.abs(y[k] - alvo) > .02 * Math.abs(alvo)) ultimoFora = k;
  }
  return {IAE: iae, sobressinal: alvo > 0 ? 100 * Math.max(0, (maior - alvo) / alvo) : NaN,
    acomodacao: alvo ? (ultimoFora >= 0 ? tempo[ultimoFora] - inicio : 0) : NaN, u_max: uMax};
}

export function simular(parametros = PADRAO) {
  const p = {...PADRAO, ...parametros};
  p.casos = [...(parametros.casos || PADRAO.casos)];
  conferir(p);
  const planta = processo(p, "planta"), modelo = modeloDoPreditor(p);
  const s = sinais(p), n = s.tempo.length, Ts = p.passo;
  const limites = p.limitar ? [p.limite_min, p.limite_max] : null;
  const temCarga = (p.carga_entrada || p.carga_saida) && s.degrau.some(Boolean);
  const janela = temCarga ? s.degrau.indexOf(1) : null;
  const resultados = {};
  for (const caso of CASOS.filter(c => p.casos.includes(c))) {
    const pi = sintonizar(p, modelo, caso);
    if (!(pi.Kc > 0 && pi.Ti > 0 && Number.isFinite(pi.Kc) && Number.isFinite(pi.Ti)))
      throw new RangeError(`${caso}: a sintonia deu Kc = ${pi.Kc} e Ti = ${pi.Ti}; confira o modelo e λ.`);
    const processoCaso = caso === "Ideal" ? {...planta, theta: 0} : planta;
    const opcoes = {preditor: caso === "Com preditor", filtro: p.filtro, limites};
    const m = criarMalha(processoCaso, modelo, pi, opcoes, Ts);
    const y = new Float64Array(n), u = new Float64Array(n), yFb = new Float64Array(n);
    const erroPredicao = new Float64Array(n), yModelo = new Float64Array(n);
    let finito = true;
    for (let k = 0; k < n; k++) {
      const amostra = passo(m, s.r[k], s.du[k], s.dy[k], s.ruido.valores[k]);
      y[k] = amostra.y; u[k] = amostra.u; yFb[k] = amostra.yFb;
      erroPredicao[k] = amostra.erroPredicao; yModelo[k] = amostra.yModelo;
      if (!Number.isFinite(amostra.y)) finito = false;
    }
    const ok = limites ? finito : estavel(processoCaso, modelo, pi, opcoes, Ts);
    resultados[caso] = {...pi, y, u, yFb, erroPredicao, yModelo, estavel: ok,
      metricas: indicadores(s.tempo, s.r, y, u, p.instante_referencia, janela, ok)};
  }
  return {
    parametros: p, planta, modelo, ...s, resultados, unidades: UNIDADES[p.unidades],
    atrasos: {planta: arredondarPar(planta.theta / Ts) * Ts, modelo: arredondarPar(modelo.theta / Ts) * Ts},
  };
}

// ---------------------------------------------------------------- desenho
const casas = (v, c = 2) => Number.isFinite(v) ? v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c}) : "—";
const geral = v => {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  return v.toLocaleString("pt-BR", {maximumSignificantDigits: a >= 1000 ? 6 : 4});
};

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
function baixar(nome, conteudo, tipo) {
  const endereco = URL.createObjectURL(new Blob(conteudo, {type: tipo}));
  const ancora = criar("a", {href: endereco, download: nome});
  document.body.append(ancora); ancora.click(); ancora.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}
function marcas(min, max) {
  const bruto = (max - min) / 4, potencia = 10 ** Math.floor(Math.log10(bruto));
  const passoMarca = [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
  const lista = [];
  for (let v = Math.ceil(min / passoMarca - 1e-9) * passoMarca; v <= max + 1e-9; v += passoMarca) lista.push(Math.abs(v) < 1e-12 ? 0 : v);
  return {lista, casas: Math.max(0, -Math.floor(Math.log10(passoMarca) + 1e-9))};
}
function passoGrade(maximo, divisoes = 8) {
  const bruto = maximo / divisoes, potencia = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
}

export const PAINEIS = {
  todos: {rotulo: "Todos os painéis", pergunta: "Saída, comando e erro de predição com o mesmo eixo de tempo."},
  saida: {rotulo: "Saída", pergunta: "A saída alcançou a referência? A área entre a referência (vermelho tracejado) e cada curva é o IAE."},
  comando: {rotulo: "Comando", pergunta: "Quanto comando cada malha pede? Com limites, as linhas cinza tracejadas marcam a faixa do atuador."},
  predicao: {rotulo: "Erro de predição", pergunta: "O erro de predição y − ŷθ é nulo com modelo exato e sem cargas. Quando não é, ele entra na realimentação como uma carga."},
};
const ESQ = 70, DIR = 12, TOPO = 24, BASE = 24, VAO = 16;

function quadros(sim, painel, nomes) {
  const u = sim.unidades, lista = [], estaveis = nomes.filter(n => sim.resultados[n].estavel);
  const ver = p => painel === "todos" || painel === p;
  if (ver("saida")) lista.push({titulo: "Saída", eixo: `Saída (${u.saida})`, series: [
    ...estaveis.map(n => ({nome: n, valores: sim.resultados[n].y, ...ESTILOS[n]})),
    {nome: "Referência", valores: sim.r, cor: COR_REFERENCIA, largura: 1.2, traco: "5 3"}]});
  if (ver("comando")) lista.push({titulo: "Comando", eixo: `Comando (${u.entrada})`,
    horizontais: sim.parametros.limitar ? [sim.parametros.limite_min, sim.parametros.limite_max] : [],
    series: estaveis.map(n => ({nome: n, valores: sim.resultados[n].u, ...ESTILOS[n]}))});
  if (ver("predicao") && estaveis.includes("Com preditor")) lista.push({titulo: "Erro de predição (com preditor)",
    eixo: `y − ŷθ (${u.saida})`, horizontais: [0], corHorizontal: "#9aa7b3",
    series: [{nome: "Com preditor", valores: sim.resultados["Com preditor"].erroPredicao, ...ESTILOS["Com preditor"]}]});
  return lista;
}

function desenhar(alvo, lista, sim) {
  const largura = Math.max(300, Math.round(alvo.clientWidth || 760));
  const pw = largura - ESQ - DIR;
  const hp = lista.length === 1 ? (largura < 520 ? 230 : 300) : (largura < 520 ? 140 : 170);
  const altura = Math.max(1, lista.length) * (TOPO + hp) + Math.max(0, lista.length - 1) * VAO + BASE + 18;
  const raiz = svg("svg", {viewBox: `0 0 ${largura} ${altura}`, role: "img",
    "aria-label": `${lista.map(q => q.titulo).join(", ")} em função do tempo`});
  const tMax = sim.tempo[sim.tempo.length - 1];
  const X = t => ESQ + pw * t / tMax;
  const n = sim.tempo.length, salto = Math.max(1, Math.round(n / Math.max(pw * 2, 300)));
  const grade = passoGrade(tMax, Math.max(3, Math.min(8, Math.floor(pw / 85))));
  const temCarga = (sim.parametros.carga_entrada || sim.parametros.carga_saida) && sim.parametros.instante_carga <= tMax;
  const molduras = [];
  lista.forEach((q, i) => {
    const topo = i * (TOPO + hp + VAO) + TOPO;
    let [min, max] = [Infinity, -Infinity];
    for (const s of q.series) for (const v of s.valores) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
    for (const h of q.horizontais || []) { min = Math.min(min, h); max = Math.max(max, h); }
    if (!Number.isFinite(min)) [min, max] = [-1, 1];
    const folga = (max - min) * .06 || Math.max(Math.abs(max) * .1, .5);
    min -= folga; max += folga;
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const grupo = svg("g");
    const recorte = `tm-recorte-${i}-${Math.round(Math.random() * 1e9)}`;
    const defs = svg("defs"), clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: ESQ, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "tm-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    const {lista: valores, casas: c} = marcas(min, max);
    for (const v of valores) {
      dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(v), y2: Y(v), class: "tm-grade"}));
      grupo.append(svg("text", {x: ESQ - 6, y: Y(v) + 4, "text-anchor": "end", class: "tm-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c})));
    }
    for (let t = 0; t <= tMax + 1e-9; t += grade) {
      dentro.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + hp, class: "tm-grade"}));
      if (i === lista.length - 1) grupo.append(svg("text", {x: X(t), y: topo + hp + 16, "text-anchor": "middle", class: "tm-eixo"},
        t.toLocaleString("pt-BR", {maximumFractionDigits: 2})));
    }
    if (temCarga) dentro.append(svg("line", {x1: X(sim.parametros.instante_carga), x2: X(sim.parametros.instante_carga),
      y1: topo, y2: topo + hp, stroke: COR_CARGA, "stroke-width": 1, "stroke-dasharray": "5 3"}));
    for (const h of q.horizontais || []) dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(h), y2: Y(h),
      stroke: q.corHorizontal || COR_LIMITE, "stroke-width": 1, "stroke-dasharray": q.corHorizontal ? "none" : "5 3"}));
    for (const s of q.series) {
      const pontos = [];
      for (let k = 0; k < n; k += salto) pontos.push(`${X(sim.tempo[k]).toFixed(1)},${Y(s.valores[k]).toFixed(2)}`);
      if ((n - 1) % salto) pontos.push(`${X(sim.tempo[n - 1]).toFixed(1)},${Y(s.valores[n - 1]).toFixed(2)}`);
      dentro.append(svg("polyline", {points: pontos.join(" "), fill: "none", stroke: s.cor, "stroke-width": s.largura,
        "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
    }
    grupo.append(dentro, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "tm-moldura"}));
    grupo.append(svg("text", {x: 12, y: topo + hp / 2, "text-anchor": "middle", class: "tm-eixo-nome",
      transform: `rotate(-90 12 ${topo + hp / 2})`}, q.eixo));
    grupo.append(svg("text", {x: ESQ + pw / 2, y: topo - 8, "text-anchor": "middle", class: "tm-titulo-quadro"}, q.titulo));
    const cursor = svg("line", {y1: topo, y2: topo + hp, class: "tm-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    molduras.push({cursor, quadro: q});
  });
  raiz.append(svg("text", {x: ESQ + pw / 2, y: altura - 2, "text-anchor": "middle", class: "tm-eixo"}, "Tempo (s)"));
  alvo.replaceChildren(raiz);
  return {raiz, largura, pw, X, molduras, tMax};
}

// ---------------------------------------------------------------- campos
function campo(id, f, valor) {
  const ident = `tm-${id}`;
  let entrada;
  if (f.opcoes) {
    entrada = criar("select", {id: ident});
    for (const [chave, texto] of Object.entries(f.opcoes)) entrada.append(criar("option", {value: chave, texto}));
    entrada.value = valor;
  } else if (f.marca) {
    entrada = criar("input", {type: "checkbox", id: ident});
    entrada.checked = Boolean(valor);
    return {no: criar("label", {classe: "tm-campo tm-marca", for: ident}, entrada, criar("span", {texto: f.nome})), entrada,
      ler: () => entrada.checked, escrever: v => { entrada.checked = Boolean(v); }, unidade: () => {}};
  } else {
    entrada = criar("input", {type: "number", id: ident, step: "any", inputmode: "decimal"});
    if (Number.isFinite(f.minimo) && f.minimo > -1e6) entrada.min = f.minimo;
    entrada.value = valor;
  }
  const unidade = criar("span", {classe: "tm-unidade"});
  const rotulo = criar("label", {for: ident, classe: "tm-rotulo"}, criar("span", {texto: f.nome}), unidade);
  return {no: criar("div", {classe: "tm-campo"}, rotulo, entrada), entrada,
    ler: () => f.opcoes ? entrada.value : entrada.valueAsNumber,
    escrever: v => { entrada.value = v; },
    unidade: u => { unidade.textContent = f.u ? f.u(u) : ""; }};
}

export function montarTempoMorto(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "tm-lab cb-lateral", "aria-label": "Laboratório de tempo morto e preditor de Smith"});
  const estado = {painel: "todos"};
  let sim = null;

  // Parâmetros: um campo por argumento de estudo_preditor_smith, em grupos.
  const formulario = criar("form", {classe: "tm-controles"});
  formulario.addEventListener("submit", evento => { evento.preventDefault(); atualizar(); });
  const campos = {};
  const partida = criar("select", {id: "tm-partida"});
  for (const [chave, exemplo] of Object.entries(DADOS.exemplos)) partida.append(criar("option", {value: chave, texto: exemplo.titulo}));
  partida.value = DADOS.padrao;
  const vazao = criar("select", {id: "tm-vazao"});
  vazao.append(criar("option", {value: "", texto: "Personalizada"}));
  for (const v of Object.keys(DADOS.plantas)) vazao.append(criar("option", {value: v, texto: `PD3 a ${v} l/h`}));
  const topo = criar("div", {classe: "tm-topo"},
    criar("div", {classe: "tm-campo"}, criar("label", {for: "tm-partida", classe: "tm-rotulo", texto: "Ponto de partida"}), partida),
    criar("div", {classe: "tm-campo"}, criar("label", {for: "tm-vazao", classe: "tm-rotulo", texto: "Planta da PD3 (K e τ₁ da Tabela 1)"}), vazao));
  const grupos = criar("div", {classe: "tm-grupos"});
  for (const [titulo, ids] of GRUPOS) {
    const caixa = criar("fieldset", {classe: "tm-grupo"}, criar("legend", {texto: titulo}));
    for (const id of ids) {
      campos[id] = campo(id, PARAMETROS[id], PADRAO[id]);
      campos[id].entrada.addEventListener("change", () => {
        if (id.startsWith("planta_")) sincronizarVazao();
        if (["modelo", "controlador", "limitar", "unidades"].includes(id)) ajustarCampos();
        atualizar();
      });
      caixa.append(campos[id].no);
    }
    grupos.append(caixa);
  }
  const comparar = criar("select", {id: "tm-casos"});
  COMBINACOES.forEach((c, i) => comparar.append(criar("option", {value: i, texto: c.join(", ")})));
  const restaurar = criar("button", {type: "button", classe: "tm-botao tm-neutro", texto: "Restaurar exemplo"});
  const simularBotao = criar("button", {type: "submit", classe: "tm-botao", texto: "Simular"});
  const csv = criar("button", {type: "button", classe: "tm-botao tm-neutro", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "tm-botao tm-neutro", texto: "Baixar JSON"});
  const avisos = criar("p", {classe: "tm-aviso", hidden: "", role: "alert"});
  formulario.append(criar("h3", {texto: "Parâmetros do ensaio"}), topo, grupos,
    criar("div", {classe: "tm-barra"},
      criar("div", {classe: "tm-campo"}, criar("label", {for: "tm-casos", classe: "tm-rotulo", texto: "Casos"}), comparar),
      criar("div", {classe: "tm-acoes"}, simularBotao, restaurar, csv, json)), avisos);

  // Resultados: abas, figura, tabela, projeto e perguntas.
  const abas = criar("div", {classe: "tm-abas", role: "tablist", "aria-label": "Painéis"});
  const botoes = {};
  for (const [chave, info] of Object.entries(PAINEIS)) {
    const b = criar("button", {type: "button", role: "tab", id: `tm-aba-${chave}`, "aria-controls": "tm-figura", texto: info.rotulo});
    b.addEventListener("click", () => { estado.painel = chave; redesenhar(); });
    b.addEventListener("keydown", evento => {
      const chaves = Object.keys(PAINEIS), atual = chaves.indexOf(chave);
      const passoAba = {ArrowRight: 1, ArrowLeft: -1}[evento.key];
      if (!passoAba) return;
      evento.preventDefault();
      const proxima = chaves[(atual + passoAba + chaves.length) % chaves.length];
      estado.painel = proxima; redesenhar(); botoes[proxima].focus();
    });
    botoes[chave] = b; abas.append(b);
  }
  const pergunta = criar("p", {classe: "tm-pergunta"});
  const legenda = criar("div", {classe: "tm-legenda"});
  const grafico = criar("div", {classe: "tm-grafico"});
  const leitura = criar("div", {classe: "tm-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "tm-figura", id: "tm-figura", role: "tabpanel"},
    pergunta, legenda, criar("div", {classe: "tm-tela"}, grafico, leitura), nota);
  const tabela = criar("table", {}, criar("caption", {texto: "Métricas do ensaio atual"}));
  const cabecalho = criar("tr", {}, criar("th", {scope: "col", texto: "Caso"}));
  tabela.append(criar("thead", {}, cabecalho));
  const corpo = criar("tbody");
  tabela.append(corpo);
  const resumo = criar("p", {classe: "tm-estado", role: "status"});
  const projeto = criar("dl", {classe: "tm-projeto"});
  const experimente = criar("details", {classe: "tm-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "No Exemplo 1, compare o IAE com e sem preditor. Depois, troque a sintonia para IMC: o que muda na carga aos 700 s?",
    "Escolha “Monografia: PID B”. Sem preditor, a malha é instável. Com o preditor, mude o modelo para “Identificado P1D” e suba o tempo morto da planta até a malha oscilar. A partir de quanto isso acontece?",
    "Ainda com o PID B, marque “Limitar o comando” com 0 a 6000 W. O seguimento da rampa continua o mesmo?",
    "Use σ = 0,15 °C no ruído e compare o comando do PID B com o do PI-IMC (λ = 25 s).",
    "Na PD3 a 200 l/h, mantenha o modelo de 400 l/h. Por que o erro de predição não volta a zero?",
    "No exemplo da MathWorks, zere o filtro F (T_F = 0) e compare o comando com preditor.",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  const principal = criar("div", {classe: "tm-resultados"}, abas, figura,
    criar("div", {classe: "tm-tabela", role: "region", tabindex: "0", "aria-label": "Métricas por caso"}, tabela),
    resumo, criar("div", {classe: "tm-projeto-caixa"}, criar("h4", {texto: "Projeto"}), projeto), experimente);
  const rodape = criar("p", {classe: "tm-origem"});
  const id = DADOS.identificacao, escolhido = id.candidatos[id.escolhido];
  rodape.append(document.createTextNode(`Plantas da PD3 e PIDs de ${DADOS.monografia.titulo}. Modelos P1D, P2D e P3D identificados no notebook (escolha por parcimônia: ${id.escolhido}, FIT de validação ${casas(escolhido.fit_validacao, 1)}%). A página repete estudo_preditor_smith: planta e modelo discretizados por segurador de ordem zero, atrasos em amostras, PI por Euler com integração condicional quando há limites e filtro por Tustin. Na semente ${DADOS.semente}, o ruído é a mesma sequência do notebook; outras sementes usam o gerador da página.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));
  raiz.append(formulario, principal, rodape);
  pai.append(raiz);

  function parametros() {
    const p = Object.fromEntries(Object.keys(PARAMETROS).map(chave => [chave, campos[chave].ler()]));
    p.casos = COMBINACOES[comparar.value];
    return p;
  }
  function escreverParametros(p) {
    for (const chave of Object.keys(PARAMETROS)) campos[chave].escrever(p[chave]);
    comparar.value = COMBINACOES.findIndex(c => c.join() === p.casos.join());
    sincronizarVazao(); ajustarCampos();
  }
  function sincronizarVazao() {
    const K = campos.planta_K.ler(), tau = campos.planta_tau1.ler();
    const v = Object.entries(DADOS.plantas).find(([, pl]) => Math.abs(pl.K - K) < 1e-12 && Math.abs(pl.tau - tau) < 1e-9
      && !campos.planta_tau2.ler() && !campos.planta_tau3.ler());
    vazao.value = v ? v[0] : "";
  }
  function ajustarCampos() {
    const modelo = campos.modelo.ler(), regra = campos.controlador.ler();
    if (modelo !== "informado") {
      const valores = modelo === "planta"
        ? {K: campos.planta_K.ler(), theta: campos.planta_theta.ler(), c: ["planta_tau1", "planta_tau2", "planta_tau3"].map(k => campos[k].ler())}
        : (() => { const c = DADOS.identificacao.candidatos[modelo]; return {K: c.K, theta: c.theta, c: [0, 1, 2].map(i => c.constantes[i] || 0)}; })();
      const curto = v => Number(v.toPrecision(6));   // só a exibição; a simulação usa os valores completos
      campos.modelo_K.escrever(curto(valores.K)); campos.modelo_theta.escrever(curto(valores.theta));
      ["modelo_tau1", "modelo_tau2", "modelo_tau3"].forEach((k, i) => campos[k].escrever(curto(valores.c[i])));
    }
    for (const k of ["modelo_K", "modelo_tau1", "modelo_tau2", "modelo_tau3", "modelo_theta"]) campos[k].entrada.disabled = modelo !== "informado";
    campos.tempo_imc.entrada.disabled = !["imc", "simc"].includes(regra);
    for (const k of ["Kc_sem", "Ti_sem", "Kc_com", "Ti_com"]) campos[k].entrada.disabled = regra !== "informado";
    for (const k of ["limite_min", "limite_max"]) campos[k].entrada.disabled = !campos.limitar.ler();
    const u = UNIDADES[campos.unidades.ler()];
    for (const c of Object.values(campos)) c.unidade(u);
  }
  vazao.addEventListener("change", () => {
    if (!vazao.value) return;
    const pl = DADOS.plantas[vazao.value];
    campos.planta_K.escrever(pl.K); campos.planta_tau1.escrever(pl.tau);
    campos.planta_tau2.escrever(0); campos.planta_tau3.escrever(0);
    ajustarCampos(); atualizar();
  });
  partida.addEventListener("change", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  restaurar.addEventListener("click", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  comparar.addEventListener("change", atualizar);

  const colunas = [["Kc", "Kc", u => `${u.entrada}/${u.saida}`], ["Ti", "Ti", () => "s"], ["IAE", "IAE", u => `${u.saida}·s`],
    ["sobressinal", "Sobressinal", () => "%"], ["acomodacao", "Acomodação (2 %)", () => "s"], ["u_max", "|u| máximo", u => u.entrada]];
  function atualizar() {
    try {
      sim = simular(parametros());
    } catch (erro) {
      avisos.textContent = erro.message;
      avisos.hidden = false;
      return;
    }
    const p = sim.parametros, u = sim.unidades, nomes = CASOS.filter(c => p.casos.includes(c));
    const mensagens = [];
    if (Math.abs(sim.atrasos.planta - p.planta_theta) > 1e-9 || Math.abs(sim.atrasos.modelo - sim.modelo.theta) > 1e-9)
      mensagens.push(`Atrasos simulados com passo de ${geral(p.passo)} s: planta ${geral(sim.atrasos.planta)} s, modelo ${geral(sim.atrasos.modelo)} s.`);
    if (p.ruido && !sim.ruido.mesma_do_notebook)
      mensagens.push(`Com semente diferente de ${DADOS.semente} (ou mais de ${(DADOS.ruido_normal.length - 1).toLocaleString("pt-BR")} passos), o ruído usa o gerador da página, e não a sequência do notebook.`);
    const instaveis = nomes.filter(n => !sim.resultados[n].estavel);
    if (instaveis.length) mensagens.push(`${instaveis.join(" e ")}: malha instável. As curvas não são desenhadas.`);
    avisos.textContent = mensagens.join(" ");
    avisos.hidden = !mensagens.length;
    cabecalho.replaceChildren(criar("th", {scope: "col", texto: "Caso"}),
      ...colunas.map(([, t, unidade]) => criar("th", {scope: "col"}, document.createTextNode(t), criar("small", {texto: unidade(u)}))));
    const melhores = Object.fromEntries(["IAE", "sobressinal", "acomodacao", "u_max"].map(chave => [chave,
      Math.min(...nomes.filter(n => sim.resultados[n].estavel).map(n => sim.resultados[n].metricas[chave]).filter(Number.isFinite))]));
    corpo.replaceChildren(...nomes.map(n => {
      const r = sim.resultados[n];
      return criar("tr", {}, criar("th", {scope: "row", texto: r.estavel ? n : `${n} (instável)`}),
        ...colunas.map(([chave]) => {
          const v = chave === "Kc" || chave === "Ti" ? r[chave] : r.metricas[chave];
          const destacar = nomes.length > 1 && r.estavel && chave in melhores && Math.abs(v - melhores[chave]) < 1e-9 * Math.max(1, Math.abs(v));
          return criar("td", {classe: destacar ? "tm-melhor" : "", texto: r.estavel || chave === "Kc" || chave === "Ti" ? geral(v) : "—"});
        }));
    }));
    const sem = sim.resultados["Sem preditor"], com = sim.resultados["Com preditor"];
    resumo.textContent = sem && com && sem.estavel && com.estavel
      ? `Com o preditor, o IAE ${com.metricas.IAE <= sem.metricas.IAE ? "cai" : "sobe"} de ${geral(sem.metricas.IAE)} para ${geral(com.metricas.IAE)} ${u.saida}·s (${casas(100 * (com.metricas.IAE / sem.metricas.IAE - 1), 1)}%). As células destacadas são o menor valor de cada métrica.`
      : sem && com && !sem.estavel && com.estavel ? "Sem o preditor, este PI desestabiliza a malha; com o preditor, ele enxerga só a parte sem atraso do modelo."
      : sem && com && !com.estavel ? "Com o preditor, a malha ficou instável: compare o tempo morto da planta com o do modelo e aumente λ."
      : "Escolha “Sem preditor, Com preditor” em Casos para comparar as duas estruturas.";
    const m = sim.modelo, tau = m.constantes.reduce((a, b) => a + b, 0);
    const piCom = sintonizar(p, m, "Com preditor");
    projeto.replaceChildren(...[
      ["Planta simulada", `K ${geral(sim.planta.K)} ${u.saida}/${u.entrada} · τ ${sim.planta.constantes.map(geral).join(" + ")} s · θ ${geral(p.planta_theta)} s`],
      [`Modelo do preditor: ${MODELOS[p.modelo]}`, `K ${geral(m.K)} · τ ${m.constantes.map(geral).join(" + ")} s · θ ${geral(m.theta)} s`],
      ["Primeira ordem equivalente", `K ${geral(m.K)} · τ_eq ${geral(tau)} s · θ ${geral(m.theta)} s`],
      ["Sintonia", `${CONTROLADORES[p.controlador]}${["imc", "simc"].includes(p.controlador) ? ` · λ ${geral(p.tempo_imc)} s` : ""}`],
      ...nomes.map(n => [`PI ${n.toLowerCase()}`, `Kc ${geral(sim.resultados[n].Kc)} · Ti ${geral(sim.resultados[n].Ti)} s`]),
      ["Malha nominal com preditor", ["imc", "simc"].includes(p.controlador) && p.modelo !== "informado" && piCom.Ti === tau
        ? `e^(−${geral(m.theta)}s)/(${geral(p.tempo_imc)}s + 1) com modelo exato` : "C·G₀/(1 + C·G₀) deslocada de θ com modelo exato"],
      ["Filtro F(s)", p.filtro > 0 ? `1/(${geral(p.filtro)}s + 1)` : "F = 1"],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    redesenhar();
  }
  let desenho = null;
  function redesenhar() {
    if (!sim) return;
    for (const [chave, b] of Object.entries(botoes)) {
      b.setAttribute("aria-selected", String(chave === estado.painel));
      b.tabIndex = chave === estado.painel ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", `tm-aba-${estado.painel}`);
    pergunta.textContent = PAINEIS[estado.painel].pergunta;
    const p = sim.parametros, nomes = CASOS.filter(c => p.casos.includes(c));
    const itens = [["tm-tracejado", COR_REFERENCIA, "Referência"],
      ...nomes.map(n => [ESTILOS[n].traco ? "tm-tracejado" : "tm-linha", ESTILOS[n].cor, sim.resultados[n].estavel ? n : `${n} (instável)`])];
    if (p.limitar) itens.push(["tm-tracejado", COR_LIMITE, "Limites do comando"]);
    if (p.carga_entrada || p.carga_saida) itens.push(["tm-tracejado", COR_CARGA, "Instante da carga"]);
    legenda.replaceChildren(...itens.map(([classe, cor, texto]) => {
      const i = criar("i", {"aria-hidden": "true", classe: `tm-amostra ${classe}`});
      i.style.borderTopColor = cor;
      return criar("span", {}, i, document.createTextNode(texto));
    }));
    const lista = quadros(sim, estado.painel, nomes);
    nota.textContent = lista.length
      ? "Toque no gráfico ou passe o cursor sobre ele para ler os valores."
      : "Nenhuma curva para este painel: o erro de predição só existe no caso com preditor estável.";
    desenho = lista.length ? desenhar(grafico, lista, sim) : (grafico.replaceChildren(), null);
    soltar();
  }
  function ler(evento) {
    if (!desenho) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) * desenho.largura / caixa.width;
    if (x < ESQ || x > ESQ + desenho.pw) { soltar(); return; }
    const t = (x - ESQ) / desenho.pw * desenho.tMax;
    const k = Math.min(sim.tempo.length - 1, Math.max(0, Math.round(t / sim.parametros.passo)));
    const linhas = [criar("b", {texto: `t = ${geral(sim.tempo[k])} s`})];
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", desenho.X(sim.tempo[k])); m.cursor.setAttribute("x2", desenho.X(sim.tempo[k]));
      m.cursor.setAttribute("visibility", "visible");
      const valores = m.quadro.series.map(s => `${s.nome} ${geral(s.valores[k])}`).join(" · ");
      linhas.push(criar("span", {}, criar("strong", {texto: `${m.quadro.titulo}: `}), document.createTextNode(valores)));
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("tm-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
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
    if (!sim) return;
    const u = sim.unidades, nomes = CASOS.filter(c => sim.parametros.casos.includes(c));
    const cab = ["tempo (s)", `referência (${u.saida})`, `carga na entrada (${u.entrada})`, `carga na saída (${u.saida})`, `ruído (${u.saida})`,
      ...nomes.flatMap(n => [`y (${u.saida})`, `u (${u.entrada})`, `y_fb (${u.saida})`, `y − ŷθ (${u.saida})`].map(t => `${t} ${n}`))];
    const linhas = Array.from(sim.tempo, (t, k) => [t, sim.r[k], sim.du[k], sim.dy[k], sim.ruido.valores[k],
      ...nomes.flatMap(n => {
        const r = sim.resultados[n];
        return [r.y[k], r.u[k], r.yFb[k], r.erroPredicao[k]];
      })].join(","));
    baixar("tempo-morto.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!sim) return;
    const saida = {ensaio: "Laboratório de tempo morto e preditor de Smith", origem: DADOS.origem, parametros: sim.parametros,
      planta: sim.planta, modelo: sim.modelo, atrasos_simulados: sim.atrasos, ruido_igual_ao_notebook: sim.ruido.mesma_do_notebook,
      casos: Object.fromEntries(Object.entries(sim.resultados).map(([n, r]) => [n, {Kc: r.Kc, Ti: r.Ti, estavel: r.estavel,
        metricas: Object.fromEntries(Object.entries(r.metricas).map(([k, v]) => [k, Number.isFinite(v) ? v : null]))}]))};
    baixar("tempo-morto.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  escreverParametros(PADRAO);
  atualizar();
  return () => { observador.disconnect(); raiz.remove(); };
}
