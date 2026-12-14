// Laboratório de controle seletivo · notebook estrategias/05_controle_seletivo/toolbox.ipynb.
// Reproduz `simular(...)` do notebook: dois PI (vazão e nível) disputam a mesma bomba e um seletor MAX aplica
// o maior comando. Modelos publicados, modelos identificados, sintonia IMC, ruído e casos de referência vêm de
// seletivo-dados.js (gerado por estudos/gerar_seletivo.py). A página percorre a malha amostra a amostra, na
// mesma ordem do notebook: erros com as medições ruidosas, propostas dos PI, seletor e saturação, integrais com
// rastreamento do comando aplicado e atualização exata de cada primeira ordem, com o atraso por interpolação.
// Cada campo da página corresponde a uma entrada da simulação do notebook.
import {DADOS} from "./seletivo-dados.js";

export const CASOS = ["Só vazão", "Seletor MAX"];
export const COMBINACOES = [["Só vazão"], ["Seletor MAX"], ["Só vazão", "Seletor MAX"]];
// Cores do painel "A simulação" do notebook.
export const ESTILOS = {
  "Só vazão": {cor: "#0000ff", largura: 1.7},
  "Seletor MAX": {cor: "#00ff00", traco: "7 4", largura: 2},
};
const ASSUMIU = {cor: "#ff0000", largura: 3.2};
const LIMITE_NIVEL = {cor: "#000000", traco: "1.5 3", largura: 1.4};
const REFERENCIA = {cor: "#000000", traco: "6 4", largura: 1.3};
const LIMITE_COMANDO = {cor: "#808080", traco: "5 3", largura: 1};
const PROPOSTA_NIVEL = {cor: "#ff0000", traco: "2 3", largura: 1.1};
const PROPOSTA_VAZAO = {cor: "#808080", traco: "2 3", largura: 1.1};
export const CANAIS = {vazao: "vazão", nivel: "nível"};

function opcoesDeSintonia(canal) {
  const escolhido = DADOS.identificacao[canal].escolhido;
  const opcoes = {};
  for (const nome of Object.keys(DADOS.identificacao[canal].candidatos))
    opcoes[nome] = `IMC com ${nome}${nome === escolhido ? " (parcimônia)" : ""}`;
  return {...opcoes, planta: "IMC com a planta", informado: "Informado (Kc, Ti, Tt)"};
}
export const SINTONIAS = {vazao: opcoesDeSintonia("vazao"), nivel: opcoesDeSintonia("nivel")};

// Campos da página, um para cada entrada da simulação do notebook.
const S = "s", CM = "cm", LMIN = "L/min", PWM = "unid.";
const pi = canal => ({
  [`sintonia_${canal}`]: {nome: "Sintonia", opcoes: SINTONIAS[canal]},
  [`lambda_${canal}`]: {nome: "IMC λ (0 = τeq do modelo)", u: S, minimo: 0, maximo: 1e6},
  [`Kc_${canal}`]: {nome: "Ganho Kc", u: canal === "nivel" ? `${PWM}/${CM}` : `${PWM}/(${LMIN})`, minimo: 1e-9, maximo: 1e9},
  [`Ti_${canal}`]: {nome: "Tempo integral Ti", u: S, minimo: 1e-3, maximo: 1e7},
  [`Tt_${canal}`]: {nome: "Rastreamento Tt", u: S, minimo: 1e-3, maximo: 1e7},
});
export const PARAMETROS = {
  nivel_K: {nome: "Ganho do nível K_h", u: `${CM}/${PWM}`, minimo: 1e-9, maximo: 1e6},
  nivel_tau: {nome: "Constante de tempo do nível τ_h", u: S, minimo: .01, maximo: 1e6},
  nivel_theta: {nome: "Atraso do nível θ_h", u: S, minimo: 0, maximo: 1e5},
  vazao_K: {nome: "Ganho da vazão K_q", u: `${LMIN}/${PWM}`, minimo: 1e-9, maximo: 1e6},
  vazao_tau: {nome: "Constante de tempo da vazão τ_q", u: S, minimo: .01, maximo: 1e6},
  vazao_theta: {nome: "Atraso da vazão θ_q", u: S, minimo: 0, maximo: 1e5},
  nivel_inicial: {nome: "Nível inicial", u: CM, minimo: -1e6, maximo: 1e6},
  vazao_inicial: {nome: "Vazão inicial", u: LMIN, minimo: -1e6, maximo: 1e6},
  limite_comando: {nome: "Limite do comando (±)", u: PWM, minimo: 1e-6, maximo: 1e9},
  ...pi("vazao"),
  ...pi("nivel"),
  vazao_referencia: {nome: "Referência inicial de vazão", u: LMIN, minimo: -1e6, maximo: 1e6},
  vazao_final: {nome: "Vazão final", u: LMIN, minimo: -1e6, maximo: 1e6},
  instante_mudanca: {nome: "Instante da mudança", u: S, minimo: 0, maximo: 1e6},
  nivel_minimo: {nome: "Nível mínimo", u: CM, minimo: -1e6, maximo: 1e6},
  ruido: {nome: "Multiplicador do ruído", u: "×", minimo: 0, maximo: 1e3},
  sigma_nivel: {nome: "σ do nível (× 1)", u: CM, minimo: 0, maximo: 1e6},
  sigma_vazao: {nome: "σ da vazão (× 1)", u: LMIN, minimo: 0, maximo: 1e6},
  semente: {nome: "Semente do ruído", u: "", minimo: 0, maximo: 4294967295, inteiro: true},
  duracao: {nome: "Duração", u: S, minimo: 1, maximo: 1e6},
  passo: {nome: "Passo de simulação", u: S, minimo: .01, maximo: 100},
};
export const GRUPOS = [
  ["Planta simulada (modelos publicados)", ["nivel_K", "nivel_tau", "nivel_theta", "vazao_K", "vazao_tau", "vazao_theta"]],
  ["Ponto de operação e bomba", ["nivel_inicial", "vazao_inicial", "limite_comando"]],
  ["PI de vazão (principal)", ["sintonia_vazao", "lambda_vazao", "Kc_vazao", "Ti_vazao", "Tt_vazao"]],
  ["PI de nível (restrição)", ["sintonia_nivel", "lambda_nivel", "Kc_nivel", "Ti_nivel", "Tt_nivel"]],
  ["Referências e limite", ["vazao_referencia", "vazao_final", "instante_mudanca", "nivel_minimo"]],
  ["Ruído e simulação", ["ruido", "sigma_nivel", "sigma_vazao", "semente", "duracao", "passo"]],
];
export const PADRAO = DADOS.exemplos[DADOS.padrao].parametros;
const MAXIMO_AMOSTRAS = 200001;

// ---------------------------------------------------------------- projeto (sintonia_imc do notebook)
// Kc = (2τeq + θ)/(2Kλ), Ti = τeq + θ/2 e rastreamento Tt = λ; λ = τeq quando o campo vale 0.
export function sintonizar(p, canal) {
  const escolha = p[`sintonia_${canal}`];
  if (escolha === "informado")
    return {Kc: p[`Kc_${canal}`], Ti: p[`Ti_${canal}`], Tt: p[`Tt_${canal}`], modelo: null};
  const [K, tau, theta] = escolha === "planta"
    ? [p[`${canal}_K`], p[`${canal}_tau`], p[`${canal}_theta`]]
    : DADOS.identificacao[canal].candidatos[escolha].reduzido;
  const lambda = p[`lambda_${canal}`] || tau;
  return {Kc: (2 * tau + theta) / (2 * K * lambda), Ti: tau + theta / 2, Tt: lambda, modelo: {K, tau, theta, lambda}};
}

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    if (f.opcoes) {
      if (!Object.hasOwn(f.opcoes, p[id])) throw new RangeError(`${f.nome}: escolha uma opção da lista.`);
      continue;
    }
    const v = p[id];
    if (!Number.isFinite(v) || v < f.minimo || v > f.maximo)
      throw new RangeError(`${f.nome}: use um valor entre ${f.minimo.toLocaleString("pt-BR")} e ${f.maximo.toLocaleString("pt-BR")}.`);
    if (f.inteiro && !Number.isInteger(v)) throw new RangeError(`${f.nome}: use um número inteiro.`);
  }
  if (!p.casos?.length || p.casos.some(c => !CASOS.includes(c))) throw new RangeError("Escolha pelo menos um caso para simular.");
  const n = Math.ceil((p.duracao + p.passo / 2) / p.passo);
  if (n > MAXIMO_AMOSTRAS)
    throw new RangeError(`Use no máximo ${(MAXIMO_AMOSTRAS - 1).toLocaleString("pt-BR")} passos: aumente o passo ou reduza a duração.`);
  if (n < 3) throw new RangeError("A duração precisa de pelo menos três amostras: reduza o passo.");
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

// Como no notebook: gerador.normal(0, σ_h·ruído, n) para o nível e, em seguida, (0, σ_q·ruído, n) para a vazão.
// Na semente padrão (e até o tamanho gravado), é a mesma sequência de np.random.default_rng(7).
export function ruido(p, n) {
  const dn = p.sigma_nivel * p.ruido, dq = p.sigma_vazao * p.ruido;
  const z = DADOS.ruido_normal;
  if (p.semente === DADOS.semente && 2 * n <= z.length)
    return {nivel: Float64Array.from({length: n}, (_, k) => 0 + dn * z[k]),
      vazao: Float64Array.from({length: n}, (_, k) => 0 + dq * z[n + k]), mesma_do_notebook: true};
  const normal = geradorNormal(p.semente);
  const nivel = Float64Array.from({length: n}, () => 0 + dn * normal());
  const vazao = Float64Array.from({length: n}, () => 0 + dq * normal());
  return {nivel, vazao, mesma_do_notebook: !dn && !dq};
}

// np.interp(x, tempo[:i+1], comando[:i+1], left=0): o atraso é lido no histórico do comando aplicado.
function atrasado(x, tempo, comando, i) {
  if (x < tempo[0]) return 0;
  if (x >= tempo[i]) return comando[i];
  let j = Math.min(i - 1, Math.max(0, Math.floor(x / (tempo[1] - tempo[0]))));
  while (j > 0 && tempo[j] > x) j--;
  while (j < i - 1 && tempo[j + 1] <= x) j++;
  const inclinacao = (comando[j + 1] - comando[j]) / (tempo[j + 1] - tempo[j]);
  return inclinacao * (x - tempo[j]) + comando[j];
}

// ---------------------------------------------------------------- malha (simular do notebook)
function percorrer(p, seletor, controladores, tempo, referencia, medicao) {
  const n = tempo.length, L = p.limite_comando;
  const nivel = new Float64Array(n), vazao = new Float64Array(n), comando = new Float64Array(n);
  const propostaVazao = new Float64Array(n), propostaNivel = new Float64Array(n), selecionado = new Uint8Array(n);
  const cn = controladores.nivel, cq = controladores.vazao;
  const plantas = [[p.nivel_K, p.nivel_tau, p.nivel_theta, nivel], [p.vazao_K, p.vazao_tau, p.vazao_theta, vazao]];
  let integralNivel = 0, integralVazao = 0;
  for (let i = 0; i < n - 1; i++) {
    const erroNivel = p.nivel_minimo - p.nivel_inicial - nivel[i] - medicao.nivel[i];
    const erroVazao = referencia[i] - p.vazao_inicial - vazao[i] - medicao.vazao[i];
    const vn = cn.Kc * erroNivel + integralNivel, vq = cq.Kc * erroVazao + integralVazao;
    propostaVazao[i] = vq; propostaNivel[i] = vn;
    const escolhido = seletor ? (vn > vq ? vn : vq) : vq;
    comando[i] = Math.min(Math.max(escolhido, -L), L);
    selecionado[i] = +(seletor && vn > vq);
    integralNivel += p.passo * (cn.Kc * erroNivel / cn.Ti + (comando[i] - vn) / cn.Tt);
    integralVazao += p.passo * (cq.Kc * erroVazao / cq.Ti + (comando[i] - vq) / cq.Tt);
    for (const [K, tau, theta, saida] of plantas) {
      const entrada = atrasado(tempo[i] - theta, tempo, comando, i);
      const fator = Math.exp(-p.passo / tau);
      saida[i + 1] = fator * saida[i] + (1 - fator) * K * entrada;
    }
  }
  comando[n - 1] = comando[n - 2];
  propostaVazao[n - 1] = propostaVazao[n - 2]; propostaNivel[n - 1] = propostaNivel[n - 2];
  selecionado[n - 1] = selecionado[n - 2];
  return {nivel: nivel.map(v => v + p.nivel_inicial), vazao: vazao.map(v => v + p.vazao_inicial),
    comando, propostaVazao, propostaNivel, selecionado};
}

// Mesmas métricas de estudos/gerar_seletivo.py.
export function indicadores(tempo, referencia, r, p) {
  const n = tempo.length;
  let nivelMin = Infinity, abaixo = 0, iae = 0, trocas = 0, comNivel = 0, uMin = Infinity, uMax = -Infinity;
  for (let k = 0; k < n; k++) {
    nivelMin = Math.min(nivelMin, r.nivel[k]);
    if (r.nivel[k] < p.nivel_minimo) abaixo++;
    if (r.selecionado[k]) comNivel++;
    uMin = Math.min(uMin, r.comando[k]); uMax = Math.max(uMax, r.comando[k]);
    if (k) {
      iae += (Math.abs(referencia[k] - r.vazao[k]) + Math.abs(referencia[k - 1] - r.vazao[k - 1])) * (tempo[k] - tempo[k - 1]);
      if (r.selecionado[k] !== r.selecionado[k - 1]) trocas++;
    }
  }
  return {nivel_min: nivelMin, violacao: Math.max(0, p.nivel_minimo - nivelMin), tempo_abaixo: p.passo * abaixo,
    vazao_final: r.vazao[n - 1], erro_final: r.vazao[n - 1] - referencia[n - 1], iae_vazao: iae / 2,
    trocas, tempo_nivel: p.passo * comNivel, comando_min: uMin, comando_max: uMax};
}

export function simular(parametros = PADRAO) {
  const p = {...PADRAO, ...parametros};
  p.casos = [...(parametros.casos || PADRAO.casos)];
  conferir(p);
  const controladores = {vazao: sintonizar(p, "vazao"), nivel: sintonizar(p, "nivel")};
  for (const [canal, c] of Object.entries(controladores))
    if (![c.Kc, c.Ti, c.Tt].every(v => Number.isFinite(v) && v > 0))
      throw new RangeError(`PI de ${CANAIS[canal]}: a sintonia deu Kc = ${c.Kc}, Ti = ${c.Ti} e Tt = ${c.Tt}; confira o modelo e λ.`);
  const n = Math.ceil((p.duracao + p.passo / 2) / p.passo);
  const tempo = Float64Array.from({length: n}, (_, k) => k * p.passo);
  const referencia = Float64Array.from(tempo, t => t < p.instante_mudanca ? p.vazao_referencia : p.vazao_final);
  const medicao = ruido(p, n);
  const resultados = {};
  for (const caso of CASOS.filter(c => p.casos.includes(c))) {
    const r = percorrer(p, caso === "Seletor MAX", controladores, tempo, referencia, medicao);
    resultados[caso] = {...r, finito: r.nivel.every(Number.isFinite) && r.vazao.every(Number.isFinite),
      metricas: indicadores(tempo, referencia, r, p)};
  }
  return {parametros: p, controladores, tempo, referencia, ruido: medicao, resultados};
}

// Regime permanente com os modelos da planta: comando que segura o nível mínimo e vazões correspondentes.
export function regime(p) {
  const comando = (p.nivel_minimo - p.nivel_inicial) / p.nivel_K;
  return {comando, vazao: p.vazao_inicial + p.vazao_K * comando,
    nivel_so_vazao: p.nivel_inicial + p.nivel_K * (p.vazao_final - p.vazao_inicial) / p.vazao_K,
    comando_so_vazao: (p.vazao_final - p.vazao_inicial) / p.vazao_K};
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
  todos: {rotulo: "Todos os painéis", pergunta: "Nível, vazão e comando da bomba com o mesmo eixo de tempo."},
  nivel: {rotulo: "Nível", pergunta: "O nível respeitou o mínimo (preto pontilhado)? Sem seletor, nada impede a queda."},
  vazao: {rotulo: "Vazão", pergunta: "A vazão seguiu a referência (preto tracejado)? O trecho vermelho marca quando o PI de nível assumiu a bomba."},
  comando: {rotulo: "Comando", pergunta: "Com o seletor, o comando aplicado é o maior entre as duas propostas (pontilhadas). O rastreamento mantém a proposta perdedora perto do comando aplicado."},
};
const ESQ = 70, DIR = 12, TOPO = 24, BASE = 24, VAO = 16;

// Série só onde o PI de nível está selecionado (NaN no restante), como "Nível assumiu" no notebook.
const soQuandoNivel = (valores, selecionado) => Float64Array.from(valores, (v, k) => selecionado[k] ? v : NaN);

function quadros(sim, painel, nomes) {
  const lista = [], p = sim.parametros, ver = q => painel === "todos" || painel === q;
  const seletor = sim.resultados["Seletor MAX"];
  const validos = nomes.filter(n => sim.resultados[n].finito);
  const curvas = chave => validos.map(n => ({nome: n, valores: sim.resultados[n][chave], ...ESTILOS[n]}));
  const assumiu = chave => seletor?.finito ? [{nome: "Nível assumiu", valores: soQuandoNivel(seletor[chave], seletor.selecionado), ...ASSUMIU}] : [];
  if (ver("nivel")) lista.push({titulo: "Nível", eixo: `Nível (${CM})`, series: curvas("nivel"),
    horizontais: [{valor: p.nivel_minimo, nome: "Limite de nível", ...LIMITE_NIVEL}]});
  if (ver("vazao")) lista.push({titulo: "Vazão", eixo: `Vazão (${LMIN})`, series: [...curvas("vazao"),
    {nome: "Referência de vazão", valores: sim.referencia, ...REFERENCIA}, ...assumiu("vazao")]});
  if (ver("comando")) lista.push({titulo: "Comando da bomba", eixo: `Comando (${PWM})`, series: [...curvas("comando"),
    ...(seletor?.finito ? [{nome: "Proposta do PI de vazão", valores: seletor.propostaVazao, ...PROPOSTA_VAZAO},
      {nome: "Proposta do PI de nível", valores: seletor.propostaNivel, ...PROPOSTA_NIVEL}] : []),
    ...assumiu("comando")],
    horizontais: [-p.limite_comando, p.limite_comando].map(valor => ({valor, nome: "Limites do comando", ...LIMITE_COMANDO})),
    limitar: true});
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
  const molduras = [];
  let limitesForaDaEscala = false;
  lista.forEach((q, i) => {
    const topo = i * (TOPO + hp + VAO) + TOPO;
    let [min, max] = [Infinity, -Infinity];
    for (const s of q.series) for (const v of s.valores) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
    // O limite de nível sempre aparece; os limites do comando, só quando a curva chega perto deles.
    const horizontais = (q.horizontais || []).filter(h => !(q.limitar && Number.isFinite(min)
      && (h.valor < min - .25 * (max - min) || h.valor > max + .25 * (max - min))));
    if (q.limitar && horizontais.length < q.horizontais.length) limitesForaDaEscala = true;
    for (const h of horizontais) { min = Math.min(min, h.valor); max = Math.max(max, h.valor); }
    if (!Number.isFinite(min)) [min, max] = [-1, 1];
    const folga = (max - min) * .06 || Math.max(Math.abs(max) * .1, .5);
    min -= folga; max += folga;
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const grupo = svg("g");
    const recorte = `sl-recorte-${i}-${Math.round(Math.random() * 1e9)}`;
    const defs = svg("defs"), clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: ESQ, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "sl-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    const {lista: valores, casas: c} = marcas(min, max);
    for (const v of valores) {
      dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(v), y2: Y(v), class: "sl-grade"}));
      grupo.append(svg("text", {x: ESQ - 6, y: Y(v) + 4, "text-anchor": "end", class: "sl-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c})));
    }
    for (let t = 0; t <= tMax + 1e-9; t += grade) {
      dentro.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + hp, class: "sl-grade"}));
      if (i === lista.length - 1) grupo.append(svg("text", {x: X(t), y: topo + hp + 16, class: "sl-eixo",
        "text-anchor": X(t) > ESQ + pw - 18 ? "end" : "middle"},
        t.toLocaleString("pt-BR", {maximumFractionDigits: 2})));
    }
    const traco = s => ({fill: "none", stroke: s.cor, "stroke-width": s.largura, "stroke-dasharray": s.traco || "none",
      "stroke-linejoin": "round", "stroke-linecap": s.traco ? "butt" : "round"});
    const linhas = [];
    for (const s of q.series) {
      // Quebra a linha onde a série não está definida (trechos de "Nível assumiu").
      const trechos = [];
      let atual = [];
      const ponto = k => `${X(sim.tempo[k]).toFixed(1)},${Y(s.valores[k]).toFixed(2)}`;
      const indices = [];
      for (let k = 0; k < n; k += salto) indices.push(k);
      if ((n - 1) % salto) indices.push(n - 1);
      for (const k of indices) {
        if (Number.isFinite(s.valores[k])) atual.push(ponto(k));
        else if (atual.length) { trechos.push(atual); atual = []; }
      }
      if (atual.length) trechos.push(atual);
      for (const t of trechos)
        linhas.push(svg(t.length > 1 ? "polyline" : "circle", t.length > 1 ? {points: t.join(" "), ...traco(s)}
          : {cx: t[0].split(",")[0], cy: t[0].split(",")[1], r: s.largura / 2, fill: s.cor}));
    }
    for (const h of horizontais)
      dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(h.valor), y2: Y(h.valor), ...traco(h)}));
    dentro.append(...linhas);
    grupo.append(dentro, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "sl-moldura"}));
    grupo.append(svg("text", {x: 12, y: topo + hp / 2, "text-anchor": "middle", class: "sl-eixo-nome",
      transform: `rotate(-90 12 ${topo + hp / 2})`}, q.eixo));
    grupo.append(svg("text", {x: ESQ + pw / 2, y: topo - 8, "text-anchor": "middle", class: "sl-titulo-quadro"}, q.titulo));
    const cursor = svg("line", {y1: topo, y2: topo + hp, class: "sl-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    molduras.push({cursor, quadro: q});
  });
  raiz.append(svg("text", {x: ESQ + pw / 2, y: altura - 2, "text-anchor": "middle", class: "sl-eixo"}, "Tempo (s)"));
  alvo.replaceChildren(raiz);
  return {raiz, largura, pw, X, molduras, tMax, limitesForaDaEscala};
}

// ---------------------------------------------------------------- campos
function campo(id, f, valor) {
  const ident = `sl-${id}`;
  let entrada;
  if (f.opcoes) {
    entrada = criar("select", {id: ident});
    for (const [chave, texto] of Object.entries(f.opcoes)) entrada.append(criar("option", {value: chave, texto}));
    entrada.value = valor;
  } else {
    entrada = criar("input", {type: "number", id: ident, step: "any", inputmode: "decimal"});
    if (Number.isFinite(f.minimo) && f.minimo > -1e6) entrada.min = f.minimo;
    entrada.value = valor;
  }
  const unidade = criar("span", {classe: "sl-unidade", texto: f.u || ""});
  const rotulo = criar("label", {for: ident, classe: "sl-rotulo"}, criar("span", {texto: f.nome}), unidade);
  return {no: criar("div", {classe: "sl-campo"}, rotulo, entrada), entrada,
    ler: () => f.opcoes ? entrada.value : entrada.valueAsNumber,
    escrever: v => { entrada.value = v; }};
}

export function montarSeletivo(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "sl-lab cb-lateral", "aria-label": "Laboratório de controle seletivo"});
  const estado = {painel: "todos"};
  let sim = null;

  // Parâmetros: um campo por entrada da simulação, em grupos.
  const formulario = criar("form", {classe: "sl-controles"});
  formulario.addEventListener("submit", evento => { evento.preventDefault(); atualizar(); });
  const campos = {};
  const partida = criar("select", {id: "sl-partida"});
  for (const [chave, exemplo] of Object.entries(DADOS.exemplos)) partida.append(criar("option", {value: chave, texto: exemplo.titulo}));
  partida.value = DADOS.padrao;
  const topo = criar("div", {classe: "sl-topo"},
    criar("div", {classe: "sl-campo"}, criar("label", {for: "sl-partida", classe: "sl-rotulo", texto: "Ponto de partida"}), partida));
  const grupos = criar("div", {classe: "sl-grupos"});
  for (const [titulo, ids] of GRUPOS) {
    const caixa = criar("fieldset", {classe: "sl-grupo"}, criar("legend", {texto: titulo}));
    for (const id of ids) {
      campos[id] = campo(id, PARAMETROS[id], PADRAO[id]);
      campos[id].entrada.addEventListener("change", () => { ajustarCampos(); atualizar(); });
      caixa.append(campos[id].no);
    }
    grupos.append(caixa);
  }
  const comparar = criar("select", {id: "sl-casos"});
  COMBINACOES.forEach((c, i) => comparar.append(criar("option", {value: i, texto: c.join(", ")})));
  const restaurar = criar("button", {type: "button", classe: "sl-botao sl-neutro", texto: "Restaurar exemplo"});
  const simularBotao = criar("button", {type: "submit", classe: "sl-botao", texto: "Simular"});
  const csv = criar("button", {type: "button", classe: "sl-botao sl-neutro", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "sl-botao sl-neutro", texto: "Baixar JSON"});
  const avisos = criar("p", {classe: "sl-aviso", hidden: "", role: "alert"});
  formulario.append(criar("h3", {texto: "Parâmetros do ensaio"}), topo, grupos,
    criar("div", {classe: "sl-barra"},
      criar("div", {classe: "sl-campo"}, criar("label", {for: "sl-casos", classe: "sl-rotulo", texto: "Casos"}), comparar),
      criar("div", {classe: "sl-acoes"}, simularBotao, restaurar, csv, json)), avisos);

  // Resultados: abas, figura, tabela, projeto e perguntas.
  const abas = criar("div", {classe: "sl-abas", role: "tablist", "aria-label": "Painéis"});
  const botoes = {};
  for (const [chave, info] of Object.entries(PAINEIS)) {
    const b = criar("button", {type: "button", role: "tab", id: `sl-aba-${chave}`, "aria-controls": "sl-figura", texto: info.rotulo});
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
  const pergunta = criar("p", {classe: "sl-pergunta"});
  const legenda = criar("div", {classe: "sl-legenda"});
  const grafico = criar("div", {classe: "sl-grafico"});
  const leitura = criar("div", {classe: "sl-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "sl-figura", id: "sl-figura", role: "tabpanel"},
    pergunta, legenda, criar("div", {classe: "sl-tela"}, grafico, leitura), nota);
  const tabela = criar("table", {}, criar("caption", {texto: "Métricas do ensaio atual"}));
  const cabecalho = criar("tr", {}, criar("th", {scope: "col", texto: "Caso"}));
  tabela.append(criar("thead", {}, cabecalho));
  const corpo = criar("tbody");
  tabela.append(corpo);
  const resumo = criar("p", {classe: "sl-estado", role: "status"});
  const projeto = criar("dl", {classe: "sl-projeto"});
  const experimente = criar("details", {classe: "sl-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "No painel do notebook, compare o nível mínimo e o erro final de vazão nas duas configurações. Quanto de vazão o seletor cede para proteger o nível?",
    "Escolha “Experimente 1” (2,5 L/min). Por que as curvas com e sem seletor coincidem? Confira o nível em regime no quadro Projeto.",
    "Em “Experimente 3” (1,9 L/min), conte as trocas de controlador. Depois, zere o multiplicador do ruído. O que provoca o chaveamento entre os PI?",
    "Suba o nível mínimo para 6 cm e compare a vazão final com a vazão de equilíbrio do quadro Projeto.",
    "No PI de nível, escolha “Informado” e use Tt = 100000 s, quase sem rastreamento. O PI de nível ainda assume a bomba a tempo?",
    "Aumente o atraso da vazão θ_q da planta para 15 s sem mudar a sintonia. O seletor continua protegendo o nível? E a vazão, oscila?",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  const principal = criar("div", {classe: "sl-resultados"}, abas, figura,
    criar("div", {classe: "sl-tabela", role: "region", tabindex: "0", "aria-label": "Métricas por caso"}, tabela),
    resumo, criar("div", {classe: "sl-projeto-caixa"}, criar("h4", {texto: "Projeto"}), projeto), experimente);
  const rodape = criar("p", {classe: "sl-origem"});
  const ident = canal => {
    const i = DADOS.identificacao[canal], c = i.candidatos[i.escolhido];
    return `${i.escolhido} para ${CANAIS[canal]}, FIT de validação ${casas(c.fit_validacao, 1)}%`;
  };
  rodape.append(document.createTextNode(`Modelos publicados e ponto de operação de ${DADOS.artigo.titulo}. Modelos P1D, P2D e P3D identificados no notebook (escolha por parcimônia: ${ident("nivel")}; ${ident("vazao")}). A página repete simular do notebook: atualização exata de primeira ordem a cada passo, atraso por interpolação do comando aplicado, PI com rastreamento, seletor MAX e saturação do comando. Na semente ${DADOS.semente}, o ruído é a mesma sequência do notebook; outras sementes usam o gerador da página.`));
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
    ajustarCampos();
  }
  // Fora de "Informado", Kc, Ti e Tt mostram a sintonia calculada; λ só vale para o IMC.
  function ajustarCampos() {
    const p = parametros();
    for (const canal of Object.keys(CANAIS)) {
      const informado = p[`sintonia_${canal}`] === "informado";
      campos[`lambda_${canal}`].entrada.disabled = informado;
      for (const chave of ["Kc", "Ti", "Tt"]) campos[`${chave}_${canal}`].entrada.disabled = !informado;
      if (!informado) {
        const c = sintonizar(p, canal);
        const curto = v => Number.isFinite(v) ? Number(v.toPrecision(6)) : "";   // só a exibição
        campos[`Kc_${canal}`].escrever(curto(c.Kc)); campos[`Ti_${canal}`].escrever(curto(c.Ti));
        campos[`Tt_${canal}`].escrever(curto(c.Tt));
      }
    }
  }
  partida.addEventListener("change", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  restaurar.addEventListener("click", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  comparar.addEventListener("change", atualizar);

  const colunas = [["nivel_min", "Nível mínimo", CM], ["violacao", "Violação máxima", CM], ["tempo_abaixo", "Tempo abaixo do mínimo", S],
    ["vazao_final", "Vazão final", LMIN], ["erro_final", "Erro final de vazão", LMIN], ["iae_vazao", "IAE da vazão", `${LMIN}·s`],
    ["trocas", "Trocas de controlador", ""], ["tempo_nivel", "Nível no comando", S],
    ["comando_min", "Comando mínimo", PWM], ["comando_max", "Comando máximo", PWM]];
  function atualizar() {
    try {
      sim = simular(parametros());
    } catch (erro) {
      avisos.textContent = erro.message;
      avisos.hidden = false;
      return;
    }
    const p = sim.parametros, nomes = CASOS.filter(c => p.casos.includes(c));
    const mensagens = [];
    if (p.ruido && (p.sigma_nivel || p.sigma_vazao) && !sim.ruido.mesma_do_notebook)
      mensagens.push(`Com semente diferente de ${DADOS.semente} (ou mais de ${(DADOS.ruido_normal.length / 2 - 1).toLocaleString("pt-BR")} passos), o ruído usa o gerador da página, e não a sequência do notebook.`);
    const divergentes = nomes.filter(n => !sim.resultados[n].finito);
    if (divergentes.length) mensagens.push(`${divergentes.join(" e ")}: a simulação divergiu. As curvas não são desenhadas.`);
    if (!(p.nivel_K > 0 && p.vazao_K > 0)) mensagens.push("O seletor MAX supõe ganhos positivos nos dois canais.");
    avisos.textContent = mensagens.join(" ");
    avisos.hidden = !mensagens.length;
    cabecalho.replaceChildren(criar("th", {scope: "col", texto: "Caso"}),
      ...colunas.map(([, t, unidade]) => criar("th", {scope: "col"}, document.createTextNode(t), criar("small", {texto: unidade}))));
    corpo.replaceChildren(...nomes.map(n => {
      const r = sim.resultados[n];
      return criar("tr", {}, criar("th", {scope: "row", texto: n}),
        ...colunas.map(([chave]) => criar("td", {texto: chave === "trocas" ? String(r.metricas[chave]) : geral(r.metricas[chave])})));
    }));
    const so = sim.resultados["Só vazão"], max = sim.resultados["Seletor MAX"];
    const frases = [];
    if (so) frases.push(so.metricas.violacao > 0
      ? `Só com o PI de vazão, o nível chega a ${casas(so.metricas.nivel_min)} cm, ${casas(so.metricas.violacao)} cm abaixo do mínimo.`
      : `Só com o PI de vazão, o nível fica acima do mínimo (menor valor: ${casas(so.metricas.nivel_min)} cm).`);
    if (max) {
      const m = max.metricas;
      frases.push(m.tempo_nivel
        ? `Com o seletor MAX, o PI de nível assume a bomba por ${geral(m.tempo_nivel)} s (${m.trocas} ${m.trocas === 1 ? "troca" : "trocas"}); o nível mínimo atingido é ${casas(m.nivel_min, 3)} cm e a vazão termina em ${casas(m.vazao_final, 3)} L/min, ${casas(m.erro_final, 3)} L/min em relação à referência.`
        : "Com o seletor MAX, o PI de nível não chega a assumir: os objetivos não competem neste ensaio.");
      if (m.trocas > 5) frases.push("Muitas trocas indicam chaveamento entre os PI: as propostas estão próximas e o ruído decide quem vence a cada amostra.");
    }
    resumo.textContent = frases.join(" ");
    const reg = regime(p);
    const origem = canal => {
      const c = sim.controladores[canal];
      return c.modelo
        ? `${SINTONIAS[canal][p[`sintonia_${canal}`]]} · K ${geral(c.modelo.K)} · τeq ${geral(c.modelo.tau)} s · θ ${geral(c.modelo.theta)} s · λ ${geral(c.modelo.lambda)} s`
        : "Valores informados";
    };
    const pis = canal => `Kc ${geral(sim.controladores[canal].Kc)} · Ti ${geral(sim.controladores[canal].Ti)} s · Tt ${geral(sim.controladores[canal].Tt)} s`;
    const dentro = Math.abs(reg.comando) <= p.limite_comando;
    const ft = (K, theta, tau, u) => `${geral(K)}${theta ? `·e^(−${geral(theta)}s)` : ""}/(${geral(tau)}s + 1) ${u}`;
    projeto.replaceChildren(...[
      ["Planta do nível", ft(p.nivel_K, p.nivel_theta, p.nivel_tau, `${CM}/${PWM}`)],
      ["Planta da vazão", ft(p.vazao_K, p.vazao_theta, p.vazao_tau, `${LMIN}/${PWM}`)],
      ["PI de vazão", `${pis("vazao")} · ${origem("vazao")}`],
      ["PI de nível", `${pis("nivel")} · ${origem("nivel")}`],
      ["Seletor", `u = sat±${geral(p.limite_comando)}(máx(u_vazão, u_nível))`],
      ["Comando que segura o nível mínimo", `u* = (${geral(p.nivel_minimo)} − ${geral(p.nivel_inicial)})/${geral(p.nivel_K)} = ${geral(reg.comando)} ${PWM}${dentro ? "" : " (fora do limite do comando)"}`],
      ["Vazão de equilíbrio no nível mínimo", `q* = ${casas(reg.vazao, 3)} L/min: abaixo disso, o seletor precisa agir em regime`],
      ["Vazão final pedida", `${geral(p.vazao_final)} L/min → só com vazão, o nível tenderia a ${casas(reg.nivel_so_vazao, 2)} cm${p.vazao_final < reg.vazao ? " (abaixo do mínimo: há conflito)" : " (sem conflito)"}`],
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
    figura.setAttribute("aria-labelledby", `sl-aba-${estado.painel}`);
    pergunta.textContent = PAINEIS[estado.painel].pergunta;
    const p = sim.parametros, nomes = CASOS.filter(c => p.casos.includes(c));
    const ver = q => estado.painel === "todos" || estado.painel === q;
    const comSeletor = nomes.includes("Seletor MAX");
    const itens = nomes.map(n => [n, ESTILOS[n]]);
    if (comSeletor && (ver("vazao") || ver("comando"))) itens.push(["Nível assumiu", ASSUMIU]);
    if (ver("nivel")) itens.push(["Limite de nível", LIMITE_NIVEL]);
    if (ver("vazao")) itens.push(["Referência de vazão", REFERENCIA]);
    const lista = quadros(sim, estado.painel, nomes);
    nota.textContent = "Toque no gráfico ou passe o cursor sobre ele para ler os valores.";
    desenho = desenhar(grafico, lista, sim);
    if (ver("comando")) {
      if (comSeletor) itens.push(["Proposta do PI de vazão", PROPOSTA_VAZAO], ["Proposta do PI de nível", PROPOSTA_NIVEL]);
      itens.push([desenho.limitesForaDaEscala ? `Limites do comando: ±${geral(p.limite_comando)} (fora da escala)` : "Limites do comando", LIMITE_COMANDO]);
    }
    legenda.replaceChildren(...itens.map(([texto, estilo]) => {
      const i = criar("i", {"aria-hidden": "true", classe: "sl-amostra"});
      const ponto = estilo.traco && parseFloat(estilo.traco) < 3;
      i.style.borderTop = `${Math.max(2, Math.min(4, estilo.largura))}px ${ponto ? "dotted" : estilo.traco ? "dashed" : "solid"} ${estilo.cor}`;
      return criar("span", {}, i, document.createTextNode(texto));
    }));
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
    const seletor = sim.resultados["Seletor MAX"];
    if (seletor) linhas.push(criar("span", {texto: `Seletor MAX: comanda o PI de ${seletor.selecionado[k] ? "nível" : "vazão"}`}));
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", desenho.X(sim.tempo[k])); m.cursor.setAttribute("x2", desenho.X(sim.tempo[k]));
      m.cursor.setAttribute("visibility", "visible");
      const valores = m.quadro.series.filter(s => s.nome !== "Nível assumiu").map(s => `${s.nome} ${geral(s.valores[k])}`).join(" · ");
      linhas.push(criar("span", {}, criar("strong", {texto: `${m.quadro.titulo}: `}), document.createTextNode(valores)));
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("sl-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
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
    const nomes = CASOS.filter(c => sim.parametros.casos.includes(c));
    const cab = ["tempo (s)", `referência de vazão (${LMIN})`, `ruído do nível (${CM})`, `ruído da vazão (${LMIN})`,
      ...nomes.flatMap(n => [`nível (${CM})`, `vazão (${LMIN})`, `comando (${PWM})`, `proposta do PI de vazão (${PWM})`,
        `proposta do PI de nível (${PWM})`, "PI de nível selecionado"].map(t => `${t} ${n}`))];
    const linhas = Array.from(sim.tempo, (t, k) => [t, sim.referencia[k], sim.ruido.nivel[k], sim.ruido.vazao[k],
      ...nomes.flatMap(n => {
        const r = sim.resultados[n];
        return [r.nivel[k], r.vazao[k], r.comando[k], r.propostaVazao[k], r.propostaNivel[k], r.selecionado[k]];
      })].join(","));
    baixar("controle-seletivo.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!sim) return;
    const saida = {ensaio: "Laboratório de controle seletivo", origem: DADOS.origem, parametros: sim.parametros,
      controladores: Object.fromEntries(Object.entries(sim.controladores).map(([c, v]) => [c, {Kc: v.Kc, Ti: v.Ti, Tt: v.Tt, modelo: v.modelo}])),
      regime: regime(sim.parametros), ruido_igual_ao_notebook: sim.ruido.mesma_do_notebook,
      casos: Object.fromEntries(Object.entries(sim.resultados).map(([n, r]) => [n, {finito: r.finito,
        metricas: Object.fromEntries(Object.entries(r.metricas).map(([k, v]) => [k, Number.isFinite(v) ? v : null]))}]))};
    baixar("controle-seletivo.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  escreverParametros(PADRAO);
  atualizar();
  return () => { observador.disconnect(); raiz.remove(); };
}
