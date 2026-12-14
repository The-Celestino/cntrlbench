// Laboratório de controle em cascata · notebook estrategias/01_controle_cascata/toolbox.ipynb.
// Reproduz o painel do notebook: projetar_cascata (redução por momentos e IMC das duas malhas e da malha
// simples), verificar_velocidade_malhas (tempos de acomodação com control.step_info) e simular_malhas
// (cascata contra malha simples na planta, com control.forced_response). Os blocos seguem SistemaCascata:
// cada um é G(s)·e^(−θs), com o atraso aproximado por Padé (control.pade) ao fechar as malhas. Modelos
// identificados, planta do artigo, pontos de partida e casos de referência vêm de cascata-dados.js (gerado
// por estudos/gerar_cascata.py). Cada campo da página corresponde a uma entrada do notebook.
import {DADOS} from "./cascata-dados.js";

export const MALHAS = ["Malha simples", "Cascata"];
export const COMBINACOES = [["Malha simples"], ["Cascata"], ["Malha simples", "Cascata"]];
// Cores do notebook: malha simples em preto, cascata em azul, Ysp1 tracejado e Ysp2 pontilhado em vermelho.
export const ESTILOS = {"Malha simples": {cor: "#000000", largura: 1.6}, "Cascata": {cor: "#0000ff", largura: 1.8}};
const YSP1 = {cor: "#ff0000", traco: "6 4", largura: 1.1};
const YSP2 = {cor: "#ff0000", traco: "1.5 3", largura: 1.5};
const DISTURBIOS = {d2: {nome: "D2", cor: "#d62728", largura: 1.6}, d1: {nome: "D1", cor: "#9467bd", largura: 1.6}};
const SINAIS = ["ysp1", "d2", "d1"];
const NOMES_SINAIS = {ysp1: "Referência Ysp1", d2: "Distúrbio D2 (entre as etapas)", d1: "Distúrbio D1 (na saída y)"};
export const AVISO_INVERSAO = DADOS.aviso_inversao;

// ---------------------------------------------------------------- campos
const UA = "u.a.";
const MODELOS = {...Object.fromEntries(["P1D", "P2D", "P3D", "P2ZD"].map(n => [n, n])), planta: "Igual à planta"};
function opcoesDeModelo(canal) {
  const escolhido = DADOS.identificacao[canal].escolhido;
  return Object.fromEntries(Object.entries(MODELOS).map(([chave, texto]) =>
    [chave, chave === "planta" ? texto : `${texto} identificado${chave === escolhido ? " (parcimônia)" : ""}`]));
}
const FORMAS = {nenhum: "Nenhum", degrau: "Degrau", pulso: "Pulso", rampa: "Rampa", senoide: "Senoide"};
const TIPOS = {P: "P", PI: "PI", PID: "PID"};
const completo = (b, rotulo) => ({
  [`${b}_K`]: {nome: `Ganho K`, u: UA, minimo: -1e6, maximo: 1e6, naoNulo: true},
  [`${b}_Tz`]: {nome: "Zero Tz (Tz s + 1)", u: "t", minimo: -1e5, maximo: 1e5},
  [`${b}_tau_a`]: {nome: "Constante τa", u: "t", minimo: 0, maximo: 1e5},
  [`${b}_n_a`]: {nome: "Polos iguais a τa", u: "", minimo: 0, maximo: 6, inteiro: true},
  [`${b}_tau_b`]: {nome: "Constante τb", u: "t", minimo: 0, maximo: 1e5},
  [`${b}_n_b`]: {nome: "Polos iguais a τb", u: "", minimo: 0, maximo: 6, inteiro: true},
  [`${b}_theta`]: {nome: `Atraso θ de ${rotulo}`, u: "t", minimo: 0, maximo: 1e5},
});
const simples = (b, rotulo, naoNulo = true) => ({
  [`${b}_K`]: {nome: `Ganho de ${rotulo}`, u: "", minimo: -1e6, maximo: 1e6, naoNulo},
  [`${b}_tau`]: {nome: `Constante τ de ${rotulo} (0 = ganho puro)`, u: "t", minimo: 0, maximo: 1e5},
  [`${b}_theta`]: {nome: `Atraso θ de ${rotulo}`, u: "t", minimo: 0, maximo: 1e5},
});
const sinal = s => ({
  [`${s}_forma`]: {nome: "Forma", opcoes: FORMAS},
  [`${s}_amplitude`]: {nome: "Amplitude", u: UA, minimo: -1e6, maximo: 1e6},
  [`${s}_inicio`]: {nome: "Início", u: "t", minimo: 0, maximo: 1e6},
  [`${s}_duracao`]: {nome: "Duração (pulso e rampa)", u: "t", minimo: 1e-6, maximo: 1e6},
  [`${s}_periodo`]: {nome: "Período (senoide)", u: "t", minimo: 1e-6, maximo: 1e6},
});
export const PARAMETROS = {
  ...completo("gp2", "Gp2"), ...completo("gp1", "Gp1"),
  ...simples("gv", "Gv"), ...simples("gm2", "Gm2"), ...simples("gm1", "Gm1"),
  km1: {nome: "Km1 (0 = ganho de Gm1)", u: "", minimo: -1e6, maximo: 1e6},
  ...simples("gd2", "Gd2", false), ...simples("gd1", "Gd1", false),
  modelo_secundaria: {nome: "Canal secundário (Gv·Gp2·Gm2)", opcoes: opcoesDeModelo("secundaria")},
  modelo_primaria: {nome: "Canal primário (Gp1·Gm1)", opcoes: opcoesDeModelo("primaria")},
  tipo_sec: {nome: "Gc2 (secundário)", opcoes: TIPOS},
  lambda_sec: {nome: "λ secundário (0 = máx(θ, τ/2))", u: "t", minimo: 0, maximo: 1e6},
  tipo_pri: {nome: "Gc1 (primário) e malha simples", opcoes: TIPOS},
  lambda_pri: {nome: "λ primário (0 = máx(θ, τ/2))", u: "t", minimo: 0, maximo: 1e6},
  lambda_simples: {nome: "λ da malha simples (0 = λ primário)", u: "t", minimo: 0, maximo: 1e6},
  n_filtro: {nome: "Filtro da derivada N", u: "", minimo: 1e-3, maximo: 1e6},
  ordem_pade: {nome: "Ordem de Padé", u: "", minimo: 1, maximo: 6, inteiro: true},
  ...sinal("ysp1"), ...sinal("d2"), ...sinal("d1"),
  duracao: {nome: "Duração", u: "t", minimo: 1e-3, maximo: 1e7},
  passo: {nome: "Passo", u: "t", minimo: 1e-4, maximo: 1e6},
  unidade: {nome: "Unidade de tempo", opcoes: {s: "segundos (s)", min: "minutos (min)"}},
  limiar: {nome: "Faixa de acomodação (0,02 = 2%)", u: "", minimo: 1e-4, maximo: .5},
  razao_minima: {nome: "Razão mínima primária/secundária", u: "×", minimo: 1e-3, maximo: 1e3},
};
export const GRUPOS = [
  ["Etapa rápida Gp2 (P → x)", Object.keys(completo("gp2", ""))],
  ["Etapa lenta Gp1 (x → y)", Object.keys(completo("gp1", ""))],
  ["Válvula e medidores", ["gv_K", "gv_tau", "gv_theta", "gm2_K", "gm2_tau", "gm2_theta", "gm1_K", "gm1_tau", "gm1_theta", "km1"]],
  ["Efeito dos distúrbios", ["gd2_K", "gd2_tau", "gd2_theta", "gd1_K", "gd1_tau", "gd1_theta"]],
  ["Modelo de projeto", ["modelo_secundaria", "modelo_primaria"]],
  ["Controladores (IMC)", ["tipo_sec", "lambda_sec", "tipo_pri", "lambda_pri", "lambda_simples", "n_filtro", "ordem_pade"]],
  ["Referência Ysp1", Object.keys(sinal("ysp1"))],
  ["Distúrbio D2", Object.keys(sinal("d2"))],
  ["Distúrbio D1", Object.keys(sinal("d1"))],
  ["Simulação e teste de velocidade", ["duracao", "passo", "unidade", "limiar", "razao_minima"]],
];
export const PADRAO = DADOS.exemplos[DADOS.padrao].parametros;
const MAXIMO_AMOSTRAS = 50001;

// ---------------------------------------------------------------- polinômios (coeficientes em potências decrescentes)
const conv = (a, b) => {
  const r = new Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; }));
  return r;
};
const somaPol = (a, b) => {
  const n = Math.max(a.length, b.length), r = new Array(n).fill(0);
  a.forEach((x, i) => { r[n - a.length + i] += x; });
  b.forEach((x, i) => { r[n - b.length + i] += x; });
  return r;
};
const aparar = p => { let i = 0; while (i < p.length - 1 && p[i] === 0) i++; return p.slice(i); };

// control.pade(T, n): numerador e denominador da aproximação de Padé de e^(−Ts).
export function pade(T, n) {
  if (T === 0) return [[1], [1]];
  const num = new Array(n + 1).fill(0), den = new Array(n + 1).fill(0);
  num[n] = 1; den[n] = 1;
  let cn = 1, cd = 1;
  for (let k = 1; k <= n; k++) { cn *= -T * (n - k + 1) / (n + n - k + 1) / k; num[n - k] = cn; }
  for (let k = 1; k <= n; k++) { cd *= T * (n - k + 1) / (n + n - k + 1) / k; den[n - k] = cd; }
  return [num.map(c => c / den[0]), den.map(c => c / den[0])];
}

// Processo do notebook: parte racional num/den e atraso puro.
const processo = (num, den, atraso = 0) => ({num: aparar(num), den: aparar(den), atraso});
const ganhoProcesso = b => b.num[b.num.length - 1] / b.den[b.den.length - 1];
// Soma de Re(1/z) dos zeros no semiplano direito (os blocos daqui têm numerador de grau ≤ 1).
const respostaInversa = b => {
  if (b.num.length !== 2) return 0;
  const z = -b.num[1] / b.num[0];
  return z > 1e-9 ? 1 / z : 0;
};
function tfComAtraso(b, ordem) {
  if (b.atraso <= 0) return {num: b.num, den: b.den};
  const [pn, pd] = pade(b.atraso, ordem);
  return {num: conv(b.num, pn), den: conv(b.den, pd)};
}

// Blocos da planta a partir dos campos, como SistemaCascata no gerador de dados.
function polinomioDeCampos(K, Tz, constantes) {
  const num = Tz ? [K * Tz, K] : [K];
  let den = [1];
  for (const [tau, n] of constantes) for (let k = 0; k < (tau > 0 ? n : 0); k++) den = conv(den, [tau, 1]);
  return [num, den];
}
function blocosDaPlanta(p) {
  const b = {};
  for (const nome of ["gp2", "gp1"]) {
    const [num, den] = polinomioDeCampos(p[`${nome}_K`], p[`${nome}_Tz`],
      [[p[`${nome}_tau_a`], p[`${nome}_n_a`]], [p[`${nome}_tau_b`], p[`${nome}_n_b`]]]);
    b[nome] = processo(num, den, p[`${nome}_theta`]);
  }
  for (const nome of ["gv", "gm2", "gm1", "gd2", "gd1"]) {
    const [num, den] = polinomioDeCampos(p[`${nome}_K`], 0, [[p[`${nome}_tau`], 1]]);
    b[nome] = processo(num, den, p[`${nome}_theta`]);
  }
  b.km1 = p.km1 || ganhoProcesso(b.gm1);
  return b;
}
const identificado = (canal, nome) => {
  const m = DADOS.identificacao[canal].candidatos[nome];
  return processo(m.num, m.den, m.theta);
};
// Modelo de projeto: no canal identificado, Gv e Gm2 (ou Gm1) valem 1, pois o ensaio já os inclui.
export function modeloDeProjeto(p, planta = blocosDaPlanta(p)) {
  const um = processo([1], [1], 0);
  const sec = p.modelo_secundaria === "planta" ? {gp2: planta.gp2, gv: planta.gv, gm2: planta.gm2}
    : {gp2: identificado("secundaria", p.modelo_secundaria), gv: um, gm2: um};
  const pri = p.modelo_primaria === "planta" ? {gp1: planta.gp1, gm1: planta.gm1}
    : {gp1: identificado("primaria", p.modelo_primaria), gm1: um};
  return {...sec, ...pri};
}

// ---------------------------------------------------------------- matrizes e espaço de estados
const matriz = (r, c) => Array.from({length: r}, () => new Float64Array(c));
const identidade = n => { const m = matriz(n, n); for (let i = 0; i < n; i++) m[i][i] = 1; return m; };
function mult(A, B) {
  const n = A.length, k = B.length, m = k ? B[0].length : 0, R = matriz(n, m);
  for (let i = 0; i < n; i++) {
    const a = A[i], r = R[i];
    for (let l = 0; l < k; l++) { const v = a[l]; if (v) { const b = B[l]; for (let j = 0; j < m; j++) r[j] += v * b[j]; } }
  }
  return R;
}
const somaM = (A, B, f = 1) => A.map((linha, i) => linha.map((v, j) => v + f * B[i][j]));
// Eliminação de Gauss com pivotamento parcial; pivô nulo é matriz singular (LinAlgError no NumPy).
function resolver(A, B) {
  const n = A.length, m = B[0]?.length ?? 0;
  const a = A.map(l => Float64Array.from(l)), b = B.map(l => Float64Array.from(l));
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    if (a[p][k] === 0) throw new Error("singular");
    [a[k], a[p]] = [a[p], a[k]]; [b[k], b[p]] = [b[p], b[k]];
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k] / a[k][k];
      if (!f) continue;
      for (let j = k; j < n; j++) a[i][j] -= f * a[k][j];
      for (let j = 0; j < m; j++) b[i][j] -= f * b[k][j];
    }
  }
  for (let k = n - 1; k >= 0; k--) {
    for (let j = 0; j < m; j++) {
      let s = b[k][j];
      for (let i = k + 1; i < n; i++) s -= a[k][i] * b[i][j];
      b[k][j] = s / a[k][k];
    }
  }
  return b;
}

// Realização canônica controlável de uma função de transferência própria (SISO).
export function ss(tf) {
  const den = aparar(tf.den), n = den.length - 1;
  const num = aparar(tf.num);
  if (num.length > den.length) throw new RangeError("Função de transferência imprópria.");
  const b = [...new Array(den.length - num.length).fill(0), ...num].map(c => c / den[0]);
  const a = den.map(c => c / den[0]);
  const D = b[0];
  const A = matriz(n, n), B = matriz(n, 1), C = matriz(1, n);
  for (let j = 0; j < n; j++) { A[0][j] = -a[j + 1]; C[0][j] = b[j + 1] - D * a[j + 1]; }
  for (let i = 1; i < n; i++) A[i][i - 1] = 1;
  if (n) B[0][0] = 1;
  return {A, B, C, D: [[D]]};
}
const nEstados = s => s.A.length;
// Série SISO: G1 primeiro, depois G2 (produto G2·G1).
function serie(G1, G2) {
  const n1 = nEstados(G1), n2 = nEstados(G2), n = n1 + n2;
  const A = matriz(n, n), B = matriz(n, 1), C = matriz(1, n);
  const d1 = G1.D[0][0], d2 = G2.D[0][0];
  for (let i = 0; i < n1; i++) { A[i].set(G1.A[i]); B[i][0] = G1.B[i][0]; C[0][i] = d2 * G1.C[0][i]; }
  for (let i = 0; i < n2; i++) {
    for (let j = 0; j < n1; j++) A[n1 + i][j] = G2.B[i][0] * G1.C[0][j];
    for (let j = 0; j < n2; j++) A[n1 + i][n1 + j] = G2.A[i][j];
    B[n1 + i][0] = G2.B[i][0] * d1;
    C[0][n1 + i] = G2.C[0][i];
  }
  return {A, B, C, D: [[d2 * d1]]};
}
const produto = (...sistemas) => sistemas.reduce((acc, s) => serie(acc, s));
// control.feedback(G, H): G/(1 + G·H).
function realimentar(G, H) {
  const n1 = nEstados(G), n2 = nEstados(H), n = n1 + n2;
  const d1 = G.D[0][0], d2 = H.D[0][0], E = 1 / (1 + d1 * d2);
  const cy = new Float64Array(n), cu = new Float64Array(n);
  for (let j = 0; j < n1; j++) cy[j] = E * G.C[0][j];
  for (let j = 0; j < n2; j++) cy[n1 + j] = -E * d1 * H.C[0][j];
  const dy = E * d1;
  for (let j = 0; j < n; j++) cu[j] = (j >= n1 ? -H.C[0][j - n1] : 0) - d2 * cy[j];
  const du = 1 - d2 * dy;
  const A = matriz(n, n), B = matriz(n, 1);
  for (let i = 0; i < n1; i++) {
    A[i].set(G.A[i]);
    for (let j = 0; j < n; j++) A[i][j] += G.B[i][0] * cu[j];
    B[i][0] = G.B[i][0] * du;
  }
  for (let i = 0; i < n2; i++) {
    for (let j = 0; j < n2; j++) A[n1 + i][n1 + j] = H.A[i][j];
    for (let j = 0; j < n; j++) A[n1 + i][j] += H.B[i][0] * cy[j];
    B[n1 + i][0] = H.B[i][0] * dy;
  }
  return {A, B, C: [cy], D: [[dy]]};
}

// Autovalores: balanceamento, forma de Hessenberg e QR com deslocamento duplo (Numerical Recipes, hqr).
export function autovalores(M) {
  const n = M.length;
  if (!n) return [];
  const a = [null, ...M.map(l => Float64Array.from([0, ...l]))];
  const RADIX = 2, quadrado = RADIX * RADIX;
  for (let feito = false; !feito;) {
    feito = true;
    for (let i = 1; i <= n; i++) {
      let r = 0, c = 0;
      for (let j = 1; j <= n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
      if (c && r) {
        let g = r / RADIX, f = 1;
        const s = c + r;
        while (c < g) { f *= RADIX; c *= quadrado; }
        g = r * RADIX;
        while (c > g) { f /= RADIX; c /= quadrado; }
        if ((c + r) / f < .95 * s) {
          feito = false; g = 1 / f;
          for (let j = 1; j <= n; j++) a[i][j] *= g;
          for (let j = 1; j <= n; j++) a[j][i] *= f;
        }
      }
    }
  }
  for (let m = 2; m < n; m++) {
    let x = 0, i = m;
    for (let j = m; j <= n; j++) if (Math.abs(a[j][m - 1]) > Math.abs(x)) { x = a[j][m - 1]; i = j; }
    if (i !== m) {
      for (let j = m - 1; j <= n; j++) [a[i][j], a[m][j]] = [a[m][j], a[i][j]];
      for (let j = 1; j <= n; j++) [a[j][i], a[j][m]] = [a[j][m], a[j][i]];
    }
    if (x) for (i = m + 1; i <= n; i++) {
      let y = a[i][m - 1];
      if (y) {
        y /= x; a[i][m - 1] = y;
        for (let j = m; j <= n; j++) a[i][j] -= y * a[m][j];
        for (let j = 1; j <= n; j++) a[j][m] += y * a[j][i];
      }
    }
  }
  for (let i = 3; i <= n; i++) for (let j = 1; j < i - 1; j++) a[i][j] = 0;
  const wr = new Float64Array(n + 1), wi = new Float64Array(n + 1);
  const sinal = (x, y) => y >= 0 ? Math.abs(x) : -Math.abs(x);
  let anorm = 0;
  for (let i = 1; i <= n; i++) for (let j = Math.max(i - 1, 1); j <= n; j++) anorm += Math.abs(a[i][j]);
  let nn = n, t = 0;
  while (nn >= 1) {
    let its = 0, l;
    do {
      for (l = nn; l >= 2; l--) {
        let s = Math.abs(a[l - 1][l - 1]) + Math.abs(a[l][l]);
        if (s === 0) s = anorm;
        if (Math.abs(a[l][l - 1]) + s === s) { a[l][l - 1] = 0; break; }
      }
      let x = a[nn][nn];
      if (l === nn) { wr[nn] = x + t; wi[nn--] = 0; }
      else {
        let y = a[nn - 1][nn - 1], w = a[nn][nn - 1] * a[nn - 1][nn];
        if (l === nn - 1) {
          const p = .5 * (y - x), q = p * p + w;
          let z = Math.sqrt(Math.abs(q));
          x += t;
          if (q >= 0) {
            z = p + sinal(z, p);
            wr[nn - 1] = wr[nn] = x + z;
            if (z) wr[nn] = x - w / z;
            wi[nn - 1] = wi[nn] = 0;
          } else {
            wr[nn - 1] = wr[nn] = x + p;
            wi[nn - 1] = -(wi[nn] = z);
          }
          nn -= 2;
        } else {
          if (its === 60) throw new Error("Os autovalores não convergiram.");
          if (its === 10 || its === 20 || its === 40) {
            t += x;
            for (let i = 1; i <= nn; i++) a[i][i] -= x;
            const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
            y = x = .75 * s;
            w = -.4375 * s * s;
          }
          ++its;
          let m, p = 0, q = 0, r = 0, z;
          for (m = nn - 2; m >= l; m--) {
            z = a[m][m];
            r = x - z;
            let s = y - z;
            p = (r * s - w) / a[m + 1][m] + a[m][m + 1];
            q = a[m + 1][m + 1] - z - r - s;
            r = a[m + 2][m + 1];
            s = Math.abs(p) + Math.abs(q) + Math.abs(r);
            p /= s; q /= s; r /= s;
            if (m === l) break;
            const u = Math.abs(a[m][m - 1]) * (Math.abs(q) + Math.abs(r));
            const v = Math.abs(p) * (Math.abs(a[m - 1][m - 1]) + Math.abs(z) + Math.abs(a[m + 1][m + 1]));
            if (u + v === v) break;
          }
          for (let i = m + 2; i <= nn; i++) { a[i][i - 2] = 0; if (i !== m + 2) a[i][i - 3] = 0; }
          for (let k = m; k <= nn - 1; k++) {
            if (k !== m) {
              p = a[k][k - 1]; q = a[k + 1][k - 1]; r = 0;
              if (k !== nn - 1) r = a[k + 2][k - 1];
              if ((x = Math.abs(p) + Math.abs(q) + Math.abs(r)) !== 0) { p /= x; q /= x; r /= x; }
            }
            const s = sinal(Math.sqrt(p * p + q * q + r * r), p);
            if (s !== 0) {
              if (k === m) { if (l !== m) a[k][k - 1] = -a[k][k - 1]; }
              else a[k][k - 1] = -s * x;
              p += s; x = p / s; y = q / s; z = r / s; q /= p; r /= p;
              for (let j = k; j <= nn; j++) {
                p = a[k][j] + q * a[k + 1][j];
                if (k !== nn - 1) { p += r * a[k + 2][j]; a[k + 2][j] -= p * z; }
                a[k + 1][j] -= p * y; a[k][j] -= p * x;
              }
              const mmin = nn < k + 3 ? nn : k + 3;
              for (let i = l; i <= mmin; i++) {
                p = x * a[i][k] + y * a[i][k + 1];
                if (k !== nn - 1) { p += z * a[i][k + 2]; a[i][k + 2] -= p * r; }
                a[i][k + 1] -= p * q; a[i][k] -= p;
              }
            }
          }
        }
      }
    } while (l < nn - 1);
  }
  return Array.from({length: n}, (_, i) => [wr[i + 1], wi[i + 1]]);
}
const estavel = s => autovalores(s.A).every(([re]) => re < 0);

// Exponencial de matriz por escalonamento e quadratura com série de Taylor.
function expm(M) {
  const n = M.length;
  let norma = 0;
  for (const linha of M) norma = Math.max(norma, linha.reduce((s, v) => s + Math.abs(v), 0));
  const q = Math.max(0, Math.ceil(Math.log2(norma / .5)));
  const escala = 2 ** -q;
  const X = M.map(l => l.map(v => v * escala));
  let E = identidade(n), termo = identidade(n);
  for (let k = 1; k <= 22; k++) {
    termo = mult(termo, X).map(l => l.map(v => v / k));
    E = somaM(E, termo);
  }
  for (let k = 0; k < q; k++) E = mult(E, E);
  return E;
}

// control.forced_response em tempo contínuo: entrada linear entre as amostras (exponencial da matriz aumentada).
function responder(sistema, tempo, U) {
  const n = nEstados(sistema), m = U.length, passos = tempo.length;
  const p = sistema.C.length;
  const Y = Array.from({length: p}, () => new Float64Array(passos));
  if (U.every(u => u.every(v => v === 0))) return Y;
  const dt = (tempo[passos - 1] - tempo[0]) / (passos - 1);
  const N = n + 2 * m, M = matriz(N, N);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) M[i][j] = sistema.A[i][j] * dt;
    for (let j = 0; j < m; j++) M[i][n + j] = sistema.B[i][j] * dt;
  }
  for (let j = 0; j < m; j++) M[n + j][n + m + j] = 1;
  const E = expm(M);
  const Ad = matriz(n, n), Bd1 = matriz(n, m), Bd0 = matriz(n, m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) Ad[i][j] = E[i][j];
    for (let j = 0; j < m; j++) { Bd1[i][j] = E[i][n + m + j]; Bd0[i][j] = E[i][n + j] - Bd1[i][j]; }
  }
  let x = new Float64Array(n);
  const saida = k => {
    for (let r = 0; r < p; r++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += sistema.C[r][j] * x[j];
      for (let j = 0; j < m; j++) s += sistema.D[r][j] * U[j][k];
      Y[r][k] = s;
    }
  };
  saida(0);
  for (let k = 1; k < passos; k++) {
    const novo = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const ai = Ad[i];
      for (let j = 0; j < n; j++) s += ai[j] * x[j];
      for (let j = 0; j < m; j++) s += Bd0[i][j] * U[j][k - 1] + Bd1[i][j] * U[j][k];
      novo[i] = s;
    }
    x = novo;
    saida(k);
  }
  return Y;
}

// Ganho G(0) e primeiro momento T_ar = −G'(0)/G(0), como momentos(...) do notebook.
export function momentos(s) {
  const n = nEstados(s);
  if (!n) return [s.D[0][0], 0];
  let x, x2;
  try {
    x = resolver(s.A, s.B);
    x2 = resolver(s.A, x);
  } catch {
    throw new RangeError("Sistema com integrador: esta versão trata apenas processos autorregulados.");
  }
  let cx = 0, cx2 = 0;
  for (let j = 0; j < n; j++) { cx += s.C[0][j] * x[j][0]; cx2 += s.C[0][j] * x2[j][0]; }
  const ganho = s.D[0][0] - cx, derivada = -cx2;
  if (Math.abs(ganho) < 1e-12) throw new RangeError("Ganho estático nulo: não há como sintonizar por IMC.");
  return [ganho, -derivada / ganho];
}
const ganhoDC = s => nEstados(s) ? s.D[0][0] - resolver(s.A, s.B).reduce((acc, l, j) => acc + s.C[0][j] * l[0], 0) : s.D[0][0];

// ---------------------------------------------------------------- projeto (projetar_cascata do notebook)
function reduzir(sistema, atrasoEfetivo, avisos) {
  const [ganho, tempoMedio] = momentos(sistema);
  let constante = tempoMedio - atrasoEfetivo;
  if (constante <= 0) {
    avisos.push({tempo_medio: tempoMedio, atraso: atrasoEfetivo});
    constante = Math.max(.05 * tempoMedio, 1e-6);
  }
  return {ganho, constante, atraso: atrasoEfetivo};
}
// C(s) = Kc[1 + 1/(Ti s) + Td s/(Td s/N + 1)], com a soma de funções de transferência do python-control.
function controladorPid(kc, ti, td, N) {
  let tf = {num: [kc], den: [1]};
  const somar = (a, b) => ({num: somaPol(conv(a.num, b.den), conv(b.num, a.den)), den: conv(a.den, b.den)});
  if (ti) tf = somar(tf, {num: [kc], den: [ti, 0]});
  if (td) tf = somar(tf, {num: [kc * td, 0], den: [td / N, 1]});
  return tf;
}
function sintonizarImc(modelo, tipo, lambdaImc, N) {
  const K = modelo.ganho, tau = modelo.constante, theta = modelo.atraso;
  const lambda = lambdaImc ? lambdaImc : Math.max(theta, .5 * tau);
  let kc, ti = null, td = null;
  if (tipo === "P" || tipo === "PI") { kc = tau / (K * (lambda + theta)); if (tipo === "PI") ti = tau; }
  else { kc = (2 * tau + theta) / (K * (2 * lambda + theta)); ti = tau + theta / 2; td = theta > 0 ? tau * theta / (2 * tau + theta) : null; }
  return {tipo, lambda, Kc: kc, Ti: ti, Td: td, C: ss(controladorPid(kc, ti, td, N)), modelo};
}
const atrasoEfetivo = (...blocos) => blocos.reduce((s, b) => s + b.atraso + respostaInversa(b), 0);
const G = (b, ordem) => ss(tfComAtraso(b, ordem));
const secundariaFechada = (sistema, C, ordem) => realimentar(produto(C, G(sistema.gv, ordem), G(sistema.gp2, ordem)), G(sistema.gm2, ordem));

export function projetarCascata(modelo, p) {
  const ordem = p.ordem_pade, avisos = [];
  const mSec = reduzir(produto(G(modelo.gv, ordem), G(modelo.gp2, ordem), G(modelo.gm2, ordem)),
    atrasoEfetivo(modelo.gv, modelo.gp2, modelo.gm2), avisos);
  const secundario = sintonizarImc(mSec, p.tipo_sec, p.lambda_sec, p.n_filtro);
  const T2 = secundariaFechada(modelo, secundario.C, ordem);
  if (!estavel(T2)) return {erro: "A malha secundária do modelo ficou instável; aumentar lambda_secundario.", avisos};
  const atrasoPrimario = atrasoEfetivo(modelo.gv, modelo.gp2, modelo.gp1, modelo.gm1);
  const mPri = reduzir(produto(T2, G(modelo.gp1, ordem), G(modelo.gm1, ordem)), atrasoPrimario, avisos);
  const primario = sintonizarImc(mPri, p.tipo_pri, p.lambda_pri, p.n_filtro);
  const mSimples = reduzir(produto(G(modelo.gv, ordem), G(modelo.gp2, ordem), G(modelo.gp1, ordem), G(modelo.gm1, ordem)),
    atrasoPrimario, avisos);
  const simples = sintonizarImc(mSimples, p.tipo_pri, p.lambda_simples || primario.lambda, p.n_filtro);
  return {secundario, primario, simples, ordem, avisos};
}

// ---------------------------------------------------------------- malhas (montar_malha do notebook)
// Entradas: ysp1, d1, d2. Saídas: y1, y2, p e, na cascata, ysp2. Todos os blocos entram, como no
// control.interconnect do notebook, inclusive Gd1 e Gd2 quando o ensaio não os excita.
export function montarMalha(planta, projeto, cascata) {
  const o = projeto.ordem;
  const blocos = [
    {s: ss({num: [planta.km1], den: [1]}), u: [["r", 0, 1]]},                 // 0 Km1
    {s: G(planta.gv, o), u: [["b", cascata ? 9 : 8, 1]]},                        // 1 Gv ← p
    {s: G(planta.gp2, o), u: [["b", 1, 1]]},                                     // 2 Gp2
    {s: G(planta.gd2, o), u: [["r", 2, 1]]},                                     // 3 Gd2 ← d2
    {s: G(planta.gp1, o), u: [["b", 2, 1], ["b", 3, 1]]},                        // 4 Gp1 ← y2
    {s: G(planta.gd1, o), u: [["r", 1, 1]]},                                     // 5 Gd1 ← d1
    {s: G(planta.gm2, o), u: [["b", 2, 1], ["b", 3, 1]]},                        // 6 Gm2 ← y2
    {s: G(planta.gm1, o), u: [["b", 4, 1], ["b", 5, 1]]},                        // 7 Gm1 ← y1
    ...(cascata
      ? [{s: projeto.primario.C, u: [["b", 0, 1], ["b", 7, -1]]},                // 8 Gc1 ← e1
         {s: projeto.secundario.C, u: [["b", 8, 1], ["b", 6, -1]]}]              // 9 Gc2 ← ysp2 − ym2
      : [{s: projeto.simples.C, u: [["b", 0, 1], ["b", 7, -1]]}]),               // 8 Gc ← e1
  ];
  const saidas = [[[4, 1], [5, 1]], [[2, 1], [3, 1]], [[cascata ? 9 : 8, 1]], ...(cascata ? [[[8, 1]]] : [])];
  const N = blocos.length, nr = 3;
  const inicio = [];
  let nx = 0;
  for (const b of blocos) { inicio.push(nx); nx += nEstados(b.s); }
  const F = matriz(N, N), Gr = matriz(N, nr), Dd = new Float64Array(N);
  blocos.forEach((b, i) => {
    Dd[i] = b.s.D[0][0];
    for (const [tipo, j, c] of b.u) (tipo === "b" ? F : Gr)[i][j] += c;
  });
  const Cbd = matriz(N, nx), Abd = matriz(nx, nx), Bbd = matriz(nx, N);
  blocos.forEach((b, i) => {
    const k = inicio[i], n = nEstados(b.s);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) Abd[k + r][k + c] = b.s.A[r][c];
      Bbd[k + r][i] = b.s.B[r][0];
      Cbd[i][k + r] = b.s.C[0][r];
    }
  });
  // y = Cbd·x + D·(F·y + G·r)  ⇒  (I − D·F)·y = Cbd·x + D·G·r
  const Mdf = identidade(N).map((l, i) => l.map((v, j) => v - Dd[i] * F[i][j]));
  let Yx, Yr;
  try {
    Yx = resolver(Mdf, Cbd);
    Yr = resolver(Mdf, Gr.map((l, i) => l.map(v => Dd[i] * v)));
  } catch {
    throw new RangeError("Laço algébrico: as malhas não podem ser montadas com esses blocos.");
  }
  const Ux = mult(F, Yx), Ur = somaM(mult(F, Yr), Gr);
  const A = somaM(Abd, mult(Bbd, Ux)), B = mult(Bbd, Ur);
  const H = matriz(saidas.length, N);
  saidas.forEach((termos, r) => { for (const [j, c] of termos) H[r][j] += c; });
  return {A, B, C: mult(H, Yx), D: mult(H, Yr), nomes: cascata ? ["y1", "y2", "p", "ysp2"] : ["y1", "y2", "p"]};
}
// Recorte SISO de um sistema MIMO (entrada j, saída i).
const recorte = (s, i, j) => ({A: s.A, B: s.B.map(l => Float64Array.of(l[j])), C: [s.C[i]], D: [[s.D[i][j]]]});

// ---------------------------------------------------------------- teste de velocidade (verificar_velocidade_malhas)
const linspace = (a, b, n) => {
  const passo = (b - a) / (n - 1);
  return Float64Array.from({length: n}, (_, k) => k === n - 1 ? b : k * passo + a);
};
export function tempoAcomodacao(sistema, limiar) {
  const polos = autovalores(sistema.A);
  if (!polos.every(([re]) => re < 0)) return Infinity;
  const poloLento = Math.min(...polos.map(([re]) => Math.abs(re)));
  const horizonte = Math.max(12 / poloLento, 10 * Math.abs(momentos(sistema)[1]));
  const T = linspace(0, horizonte, 8001);
  const y = responder(sistema, T, [new Float64Array(T.length).fill(1)])[0];
  const final = ganhoDC(sistema);
  let fora = -1;
  for (let k = 0; k < y.length; k++) if (Math.abs(y[k] / final - 1) >= limiar) fora = k;
  return fora + 1 < T.length ? T[fora + 1] : NaN;
}
export function verificarVelocidade(planta, projeto, p) {
  const o = projeto.ordem;
  const tempos = {
    "Malha fechada": [tempoAcomodacao(secundariaFechada(planta, projeto.secundario.C, o), p.limiar),
      tempoAcomodacao(recorte(montarMalha(planta, projeto, true), 0, 0), p.limiar)],
    "Processo (malha aberta)": [tempoAcomodacao(produto(G(planta.gv, o), G(planta.gp2, o)), p.limiar),
      tempoAcomodacao(G(planta.gp1, o), p.limiar)],
  };
  const falhas = Object.entries(tempos).filter(([, [ts2, ts1]]) => !(ts2 < ts1)).map(([teste]) => teste);
  const razao = tempos["Malha fechada"][1] / tempos["Malha fechada"][0];
  return {tempos, razao, falhas, instavel: tempos["Malha fechada"].some(t => t === Infinity)};
}

// ---------------------------------------------------------------- ensaio (sinal_perturbacao e simular_malhas)
export function sinalPerturbacao(tempo, forma, amplitude, inicio, duracao, periodo) {
  return Float64Array.from(tempo, t => {
    const ativo = t >= inicio;
    if (forma === "degrau") return ativo ? amplitude : 0;
    if (forma === "pulso") return ativo && t < inicio + duracao ? amplitude : 0;
    if (forma === "rampa") return amplitude * Math.min(Math.max((t - inicio) / duracao, 0), 1);
    if (forma === "senoide") return ativo ? amplitude * Math.sin(2 * Math.PI * (t - inicio) / periodo) : 0;
    return 0;
  });
}
// round() do Python: empate vai para o par.
const arredondar = x => { const r = Math.round(x); return Math.abs(x % 1) === .5 && r % 2 ? r - 1 : r; };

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
    if (f.naoNulo && v === 0) throw new RangeError(`${f.nome}: o ganho não pode ser zero.`);
  }
  // Com Gp2 ou Gp1 biprópria (ou só um ganho), o control.interconnect do notebook acusa laço algébrico.
  for (const [b, nome] of [["gp2", "Gp2"], ["gp1", "Gp1"]]) {
    const polos = (p[`${b}_tau_a`] > 0 ? p[`${b}_n_a`] : 0) + (p[`${b}_tau_b`] > 0 ? p[`${b}_n_b`] : 0);
    if (polos < (p[`${b}_Tz`] ? 2 : 1))
      throw new RangeError(`${nome}: use mais polos que zeros (pelo menos ${p[`${b}_Tz`] ? "dois polos com o zero" : "um polo"}).`);
  }
  if (!p.malhas?.length || p.malhas.some(c => !MALHAS.includes(c))) throw new RangeError("Escolha pelo menos uma malha.");
  const n = arredondar(p.duracao / p.passo) + 1;
  if (n > MAXIMO_AMOSTRAS) throw new RangeError(`Use no máximo ${(MAXIMO_AMOSTRAS - 1).toLocaleString("pt-BR")} passos: aumente o passo ou reduza a duração.`);
  if (n < 3) throw new RangeError("A duração precisa de pelo menos três amostras: reduza o passo.");
}

export function simular(parametros = PADRAO) {
  const p = {...PADRAO, ...parametros};
  p.malhas = [...(parametros.malhas || PADRAO.malhas)];
  conferir(p);
  const planta = blocosDaPlanta(p), modelo = modeloDeProjeto(p, planta);
  const projeto = projetarCascata(modelo, p);
  const n = arredondar(p.duracao / p.passo) + 1;
  const tempo = linspace(0, p.duracao, n);
  const sinais = Object.fromEntries(SINAIS.map(s => [s, p[`${s}_forma`] === "nenhum" ? new Float64Array(n)
    : sinalPerturbacao(tempo, p[`${s}_forma`], p[`${s}_amplitude`], p[`${s}_inicio`], p[`${s}_duracao`], p[`${s}_periodo`])]));
  const base = {parametros: p, planta, modelo, tempo, sinais};
  if (projeto.erro) return {...base, projeto, erro: projeto.erro};
  const verificacao = verificarVelocidade(planta, projeto, p);
  const malhas = {};
  for (const nome of MALHAS.filter(m => p.malhas.includes(m))) {
    const sistema = montarMalha(planta, projeto, nome === "Cascata");
    const Y = responder(sistema, tempo, [sinais.ysp1, sinais.d1, sinais.d2]);
    const r = Object.fromEntries(sistema.nomes.map((chave, i) => [chave, Y[i]]));
    let iae = 0, erroMax = 0, xMax = 0, pMax = 0;
    for (let k = 0; k < n; k++) {
      erroMax = Math.max(erroMax, Math.abs(sinais.ysp1[k] - r.y1[k]));
      xMax = Math.max(xMax, Math.abs(r.y2[k])); pMax = Math.max(pMax, Math.abs(r.p[k]));
      if (k) iae += (Math.abs(sinais.ysp1[k] - r.y1[k]) + Math.abs(sinais.ysp1[k - 1] - r.y1[k - 1])) * (tempo[k] - tempo[k - 1]) / 2;
    }
    malhas[nome] = {...r, estavel: estavel(sistema), finito: [r.y1, r.y2, r.p].every(v => v.every(Number.isFinite)),
      metricas: {IAE: iae, erro_max: erroMax, x_max: xMax, p_max: pMax, y_final: r.y1[n - 1]}};
  }
  return {...base, projeto, verificacao, malhas};
}

// ---------------------------------------------------------------- desenho
const casas = (v, c = 2) => Number.isFinite(v) ? v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c}) : "—";
const geral = v => {
  if (v === Infinity) return "∞";
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", {maximumSignificantDigits: Math.abs(v) >= 1000 ? 6 : 4});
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
  todos: {rotulo: "Todos os painéis", pergunta: "Distúrbios, saída primária, variável secundária e comando, no mesmo eixo de tempo."},
  disturbios: {rotulo: "Distúrbios", pergunta: "D2 entra entre as etapas (em x); D1 entra na saída primária y."},
  primaria: {rotulo: "Primária y", pergunta: "Qual malha devolve y à referência com menos erro acumulado (IAE)?"},
  secundaria: {rotulo: "Secundária x", pergunta: "Na cascata, Ysp2 (pontilhado) é a saída de Gc1: o mestre diz quanto x deveria valer e o escravo Gc2 leva x até lá."},
  comando: {rotulo: "Comando P", pergunta: "Quanto cada malha move o elemento final para obter o resultado?"},
};
const ESQ = 70, DIR = 12, TOPO = 24, BASE = 24, VAO = 16;

function quadros(sim, painel, nomes) {
  const lista = [], ver = q => painel === "todos" || painel === q, u = sim.parametros.unidade;
  const curvas = chave => nomes.filter(n => sim.malhas[n].finito).map(n => ({nome: n, valores: sim.malhas[n][chave], ...ESTILOS[n]}));
  if (ver("disturbios")) {
    const series = ["d2", "d1"].filter(s => sim.sinais[s].some(v => v !== 0))
      .map(s => ({nome: DISTURBIOS[s].nome, valores: sim.sinais[s], ...DISTURBIOS[s]}));
    lista.push({titulo: "Distúrbios", eixo: `Distúrbio (${UA})`, series, vazio: "sem distúrbio", baixo: painel === "todos"});
  }
  if (ver("primaria")) lista.push({titulo: "Primária y", eixo: `y (${UA})`,
    series: [...curvas("y1"), {nome: "Ysp1", valores: sim.sinais.ysp1, ...YSP1}]});
  if (ver("secundaria")) {
    const cascata = sim.malhas.Cascata?.finito ? [{nome: "Ysp2 (cascata)", valores: sim.malhas.Cascata.ysp2, ...YSP2}] : [];
    lista.push({titulo: "Secundária x", eixo: `x (${UA})`, series: [...curvas("y2"), ...cascata]});
  }
  if (ver("comando")) lista.push({titulo: "Comando P", eixo: `P (${UA})`, series: curvas("p")});
  return {lista, unidade: u};
}

function desenhar(alvo, {lista, unidade}, sim) {
  const largura = Math.max(300, Math.round(alvo.clientWidth || 760));
  const pw = largura - ESQ - DIR;
  const alto = lista.length === 1 ? (largura < 520 ? 230 : 300) : (largura < 520 ? 140 : 170);
  const alturas = lista.map(q => q.baixo ? Math.round(alto * .5) : alto);
  const altura = alturas.reduce((s, h) => s + TOPO + h, 0) + Math.max(0, lista.length - 1) * VAO + BASE + 18;
  const raiz = svg("svg", {viewBox: `0 0 ${largura} ${altura}`, role: "img",
    "aria-label": `${lista.map(q => q.titulo).join(", ")} em função do tempo`});
  const tMax = sim.tempo[sim.tempo.length - 1];
  const X = t => ESQ + pw * t / tMax;
  const n = sim.tempo.length, salto = Math.max(1, Math.round(n / Math.max(pw * 2, 300)));
  const grade = passoGrade(tMax, Math.max(3, Math.min(8, Math.floor(pw / 85))));
  const molduras = [];
  let topoAtual = 0;
  lista.forEach((q, i) => {
    const hp = alturas[i], topo = topoAtual + TOPO;
    topoAtual = topo + hp + VAO;
    let [min, max] = [Infinity, -Infinity];
    for (const s of q.series) for (const v of s.valores) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
    if (!Number.isFinite(min)) [min, max] = [-1, 1];
    const folga = (max - min) * .06 || Math.max(Math.abs(max) * .1, .05);
    min -= folga; max += folga;
    const Y = v => topo + hp - (Math.min(Math.max(v, min), max) - min) / (max - min) * hp;
    const grupo = svg("g");
    const recorte = `cs-recorte-${i}-${Math.round(Math.random() * 1e9)}`;
    const defs = svg("defs"), clip = svg("clipPath", {id: recorte});
    clip.append(svg("rect", {x: ESQ, y: topo, width: pw, height: hp}));
    defs.append(clip);
    grupo.append(defs, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "cs-area"}));
    const dentro = svg("g", {"clip-path": `url(#${recorte})`});
    const {lista: valores, casas: c} = marcas(min, max);
    for (const v of valores) {
      dentro.append(svg("line", {x1: ESQ, x2: ESQ + pw, y1: Y(v), y2: Y(v), class: "cs-grade"}));
      grupo.append(svg("text", {x: ESQ - 6, y: Y(v) + 4, "text-anchor": "end", class: "cs-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: c, maximumFractionDigits: c})));
    }
    for (let t = 0; t <= tMax + 1e-9; t += grade) {
      dentro.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + hp, class: "cs-grade"}));
      if (i === lista.length - 1) grupo.append(svg("text", {x: X(t), y: topo + hp + 16, class: "cs-eixo",
        "text-anchor": X(t) > ESQ + pw - 18 ? "end" : "middle"}, t.toLocaleString("pt-BR", {maximumFractionDigits: 2})));
    }
    if (!q.series.length && q.vazio)
      dentro.append(svg("text", {x: ESQ + pw / 2, y: topo + hp / 2 + 4, "text-anchor": "middle", class: "cs-eixo"}, q.vazio));
    const traco = s => ({fill: "none", stroke: s.cor, "stroke-width": s.largura, "stroke-dasharray": s.traco || "none",
      "stroke-linejoin": "round", "stroke-linecap": s.traco ? "butt" : "round"});
    for (const s of q.series) {
      const pontos = [];
      for (let k = 0; k < n; k += salto) pontos.push(`${X(sim.tempo[k]).toFixed(1)},${Y(s.valores[k]).toFixed(2)}`);
      if ((n - 1) % salto) pontos.push(`${X(sim.tempo[n - 1]).toFixed(1)},${Y(s.valores[n - 1]).toFixed(2)}`);
      dentro.append(svg("polyline", {points: pontos.join(" "), ...traco(s)}));
    }
    grupo.append(dentro, svg("rect", {x: ESQ, y: topo, width: pw, height: hp, class: "cs-moldura"}));
    grupo.append(svg("text", {x: 12, y: topo + hp / 2, "text-anchor": "middle", class: "cs-eixo-nome",
      transform: `rotate(-90 12 ${topo + hp / 2})`}, q.eixo));
    grupo.append(svg("text", {x: ESQ + pw / 2, y: topo - 8, "text-anchor": "middle", class: "cs-titulo-quadro"}, q.titulo));
    const cursor = svg("line", {y1: topo, y2: topo + hp, class: "cs-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    molduras.push({cursor, quadro: q});
  });
  raiz.append(svg("text", {x: ESQ + pw / 2, y: altura - 2, "text-anchor": "middle", class: "cs-eixo"}, `Tempo (${unidade})`));
  alvo.replaceChildren(raiz);
  return {raiz, largura, pw, X, molduras, tMax};
}

// ---------------------------------------------------------------- campos e montagem
function campo(id, f, valor, unidade) {
  const ident = `cs-${id}`;
  let entrada;
  if (f.opcoes) {
    entrada = criar("select", {id: ident});
    for (const [chave, texto] of Object.entries(f.opcoes)) entrada.append(criar("option", {value: chave, texto}));
    entrada.value = valor;
  } else {
    entrada = criar("input", {type: "number", id: ident, step: f.inteiro ? "1" : "any", inputmode: "decimal"});
    if (f.minimo >= 0) entrada.min = f.minimo;
    entrada.value = valor;
  }
  const rotuloUnidade = criar("span", {classe: "cs-unidade", texto: f.u === "t" ? unidade : f.u || ""});
  const rotulo = criar("label", {for: ident, classe: "cs-rotulo"}, criar("span", {texto: f.nome}), rotuloUnidade);
  return {no: criar("div", {classe: "cs-campo"}, rotulo, entrada), entrada, rotuloUnidade, tempo: f.u === "t",
    ler: () => f.opcoes ? entrada.value : entrada.valueAsNumber,
    escrever: v => { entrada.value = v; }};
}

export function montarCascata(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  const raiz = criar("section", {classe: "cs-lab cb-lateral", "aria-label": "Laboratório de controle em cascata"});
  const estado = {painel: "todos"};
  let sim = null;

  const formulario = criar("form", {classe: "cs-controles"});
  formulario.addEventListener("submit", evento => { evento.preventDefault(); atualizar(); });
  const campos = {};
  const partida = criar("select", {id: "cs-partida"});
  for (const [chave, exemplo] of Object.entries(DADOS.exemplos)) partida.append(criar("option", {value: chave, texto: exemplo.titulo}));
  partida.value = DADOS.padrao;
  const topo = criar("div", {classe: "cs-topo"},
    criar("div", {classe: "cs-campo"}, criar("label", {for: "cs-partida", classe: "cs-rotulo", texto: "Ponto de partida"}), partida));
  const grupos = criar("div", {classe: "cs-grupos"});
  for (const [titulo, ids] of GRUPOS) {
    const caixa = criar("fieldset", {classe: "cs-grupo"}, criar("legend", {texto: titulo}));
    for (const id of ids) {
      campos[id] = campo(id, PARAMETROS[id], PADRAO[id], PADRAO.unidade);
      campos[id].entrada.addEventListener("change", () => { ajustarCampos(); atualizar(); });
      caixa.append(campos[id].no);
    }
    grupos.append(caixa);
  }
  const comparar = criar("select", {id: "cs-malhas"});
  COMBINACOES.forEach((c, i) => comparar.append(criar("option", {value: i, texto: c.join(" e ")})));
  const restaurar = criar("button", {type: "button", classe: "cs-botao cs-neutro", texto: "Restaurar exemplo"});
  const simularBotao = criar("button", {type: "submit", classe: "cs-botao", texto: "Simular"});
  const csv = criar("button", {type: "button", classe: "cs-botao cs-neutro", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "cs-botao cs-neutro", texto: "Baixar JSON"});
  const avisos = criar("p", {classe: "cs-aviso", hidden: "", role: "alert"});
  formulario.append(criar("h3", {texto: "Parâmetros do ensaio"}), topo, grupos,
    criar("div", {classe: "cs-barra"},
      criar("div", {classe: "cs-campo"}, criar("label", {for: "cs-malhas", classe: "cs-rotulo", texto: "Malhas"}), comparar),
      criar("div", {classe: "cs-acoes"}, simularBotao, restaurar, csv, json)), avisos);

  const abas = criar("div", {classe: "cs-abas", role: "tablist", "aria-label": "Painéis"});
  const botoes = {};
  for (const [chave, info] of Object.entries(PAINEIS)) {
    const b = criar("button", {type: "button", role: "tab", id: `cs-aba-${chave}`, "aria-controls": "cs-figura", texto: info.rotulo});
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
  const pergunta = criar("p", {classe: "cs-pergunta"});
  const legenda = criar("div", {classe: "cs-legenda"});
  const grafico = criar("div", {classe: "cs-grafico"});
  const leitura = criar("div", {classe: "cs-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "cs-figura", id: "cs-figura", role: "tabpanel"},
    pergunta, legenda, criar("div", {classe: "cs-tela"}, grafico, leitura), nota);
  const tabela = (titulo, texto = false) => {
    const t = criar("table", {}, criar("caption", {texto: titulo}));
    const cab = criar("tr"), corpo = criar("tbody");
    t.append(criar("thead", {}, cab), corpo);
    return {caixa: criar("div", {classe: `cs-tabela${texto ? " cs-texto" : ""}`, role: "region", tabindex: "0", "aria-label": titulo}, t), cab, corpo};
  };
  const tMetricas = tabela("Métricas do ensaio atual"), tProjeto = tabela("Projeto IMC (resumir_projeto)", true),
    tVelocidade = tabela("A malha secundária é mais rápida? (tempos de acomodação na planta)"),
    tModelos = tabela("Modelos identificados no notebook (FIT por ensaio)", true);
  const veredito = criar("p", {classe: "cs-veredito", role: "status"});
  const resumo = criar("p", {classe: "cs-estado", role: "status"});
  const projetoLista = criar("dl", {classe: "cs-projeto"});
  const experimente = criar("details", {classe: "cs-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Em “Perturbação D2”, compare primeiro x, depois y. A cascata corrige antes de y sentir.",
    "Troque para “Perturbação D1”. A vantagem continua?",
    "Aumente o λ secundário. Por volta de 60 s, a primária passa a fechar menos de 3× mais devagar (nota de atenção); em 300 s, a secundária fica mais lenta e aparece o aviso de inversão.",
    "Troque Gc2 para P: aparece erro permanente em x, mas o primário o absorve (Ysp2 se desloca).",
    "Experimente Gc1 PID e reduza o λ primário. Em 5 s, as duas malhas fecham instáveis na planta.",
    "Em “Inserir distúrbios”, mude o período de D2 para 150 s e para 600 s. Quando a cascata atenua menos?",
    "Abra o “Exemplo 3” e veja o teste de velocidade acusar as variáveis trocadas.",
    "Troque o modelo de projeto (P2ZD, P3D ou “Igual à planta”) sem mudar a planta e compare a sintonia e o IAE.",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  const principal = criar("div", {classe: "cs-resultados"}, abas, figura, tMetricas.caixa, resumo,
    criar("div", {classe: "cs-projeto-caixa"}, criar("h4", {texto: "Projeto"}), tProjeto.caixa, tVelocidade.caixa, veredito,
      projetoLista, tModelos.caixa), experimente);
  const rodape = criar("p", {classe: "cs-origem"});
  rodape.append(document.createTextNode(`Planta: ${DADOS.artigo.titulo}. Modelos P1D, P2D, P3D e P2ZD identificados no notebook com os ensaios dos canais secundário e primário. A página repete o notebook: redução por momentos e IMC (Skogestad, 2003), malha secundária fechada antes da primária, teste de velocidade com control.step_info e simulação com control.forced_response, com os atrasos aproximados por Padé. Modelos lineares e autorregulados, sem saturação.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));
  raiz.append(formulario, principal, rodape);
  pai.append(raiz);

  function parametros() {
    const p = Object.fromEntries(Object.keys(PARAMETROS).map(chave => [chave, campos[chave].ler()]));
    p.malhas = COMBINACOES[comparar.value];
    return p;
  }
  function escreverParametros(p) {
    for (const chave of Object.keys(PARAMETROS)) campos[chave].escrever(p[chave]);
    comparar.value = COMBINACOES.findIndex(c => c.join() === p.malhas.join());
    ajustarCampos();
  }
  // Duração e período só valem para algumas formas; a unidade de tempo acompanha o campo Unidade.
  function ajustarCampos() {
    const unidade = campos.unidade.ler();
    for (const c of Object.values(campos)) if (c.tempo) c.rotuloUnidade.textContent = unidade;
    for (const s of SINAIS) {
      const forma = campos[`${s}_forma`].ler();
      for (const chave of ["amplitude", "inicio"]) campos[`${s}_${chave}`].entrada.disabled = forma === "nenhum";
      campos[`${s}_duracao`].entrada.disabled = !["pulso", "rampa"].includes(forma);
      campos[`${s}_periodo`].entrada.disabled = forma !== "senoide";
    }
  }
  partida.addEventListener("change", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  restaurar.addEventListener("click", () => { escreverParametros(DADOS.exemplos[partida.value].parametros); atualizar(); });
  comparar.addEventListener("change", atualizar);

  const linha = (celulas, cabecalho = false) => criar("tr", {}, ...celulas.map((c, i) =>
    criar(cabecalho ? "th" : i ? "td" : "th", cabecalho ? {scope: "col"} : i ? {} : {scope: "row"}, ...(Array.isArray(c) ? c : [document.createTextNode(c)]))));
  const cabecalho = (t, colunas) => t.cab.replaceChildren(...colunas.map(([texto, unidade]) =>
    criar("th", {scope: "col"}, document.createTextNode(texto), ...(unidade ? [criar("small", {texto: unidade})] : []))));

  function atualizar() {
    try {
      sim = simular(parametros());
    } catch (erro) {
      avisos.textContent = erro.message;
      avisos.hidden = false;
      return;
    }
    const p = sim.parametros, u = p.unidade, nomes = MALHAS.filter(m => p.malhas.includes(m));
    const mensagens = sim.projeto.avisos.map(a =>
      `Aviso: malha dominada por atraso (T_ar = ${geral(a.tempo_medio)} ≤ θ = ${geral(a.atraso)} ${u}); τ passa a ${geral(Math.max(.05 * a.tempo_medio, 1e-6))} ${u}.`);
    if (sim.erro) mensagens.push(`${sim.erro.replace("lambda_secundario", "o λ secundário")} O projeto parou, como no notebook.`);
    avisos.textContent = mensagens.join(" ");
    avisos.hidden = !mensagens.length;

    // Modelos identificados (sempre visíveis).
    cabecalho(tModelos, [["Canal"], ["Modelo"], ["Parâmetros"], ["FIT ajuste", "%"], ["FIT escolha", "%"], ["FIT validação", "%"]]);
    tModelos.corpo.replaceChildren(...["secundaria", "primaria"].flatMap(canal => {
      const ident = DADOS.identificacao[canal];
      return Object.entries(ident.candidatos).map(([nome, m]) => linha([canal === "secundaria" ? "Secundário (P → x)" : "Primário (x → y)",
        nome + (nome === ident.escolhido ? " (parcimônia)" : ""),
        `K ${geral(m.K)} · τ ${m.constantes.map(geral).join(", ")} · θ ${geral(m.theta)}${m.zero ? ` · Tz ${geral(m.zero)}` : ""}`,
        casas(m.fit_ajuste, 1), casas(m.fit_escolha, 1), casas(m.fit_validacao, 1)]));
    }));
    const descricao = b => `ganho ${geral(ganhoProcesso(b))} · atraso ${geral(b.atraso)} ${u}${respostaInversa(b) ? ` · resp. inversa ${geral(respostaInversa(b))} ${u}` : ""}`;
    projetoLista.replaceChildren(...[
      ["Planta Gp2", descricao(sim.planta.gp2)], ["Planta Gp1", descricao(sim.planta.gp1)],
      ["Km1", geral(sim.planta.km1)],
      ["Modelo de projeto, canal secundário", `${PARAMETROS.modelo_secundaria.opcoes[p.modelo_secundaria]}: ${descricao(sim.modelo.gp2)}`],
      ["Modelo de projeto, canal primário", `${PARAMETROS.modelo_primaria.opcoes[p.modelo_primaria]}: ${descricao(sim.modelo.gp1)}`],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    if (sim.erro) {
      for (const t of [tProjeto, tVelocidade, tMetricas]) { t.cab.replaceChildren(); t.corpo.replaceChildren(); }
      veredito.replaceChildren(); veredito.className = "cs-veredito";
      resumo.textContent = "Sem simulação: aumente o λ secundário ou revise o modelo de projeto.";
      grafico.replaceChildren(); legenda.replaceChildren(); pergunta.textContent = ""; nota.textContent = "";
      return;
    }
    cabecalho(tProjeto, [["Malha"], ["Tipo"], ["Modelo reduzido (K, τ, θ)"], ["λ", u], ["Kc"], ["Ti", u], ["Td", u]]);
    tProjeto.corpo.replaceChildren(...[["secundario", "Secundária (Gc2)"], ["primario", "Primária (Gc1)"], ["simples", "Malha simples (Gc)"]].map(([chave, rotulo]) => {
      const c = sim.projeto[chave];
      return linha([rotulo, c.tipo, `K ${geral(c.modelo.ganho)} · τ ${geral(c.modelo.constante)} · θ ${geral(c.modelo.atraso)}`,
        geral(c.lambda), geral(c.Kc), c.Ti ? geral(c.Ti) : "—", c.Td ? geral(c.Td) : "—"]);
    }));
    const v = sim.verificacao;
    cabecalho(tVelocidade, [["Teste"], ["Secundária", u], ["Primária", u], ["Razão"]]);
    tVelocidade.corpo.replaceChildren(...Object.entries(v.tempos).map(([teste, [ts2, ts1]]) =>
      linha([teste, geral(ts2), geral(ts1), geral(ts1 / ts2)])));
    const frases = [];
    if (v.instavel) frases.push("MALHA FECHADA INSTÁVEL NA PLANTA REAL: aumentar λ ou revisar o modelo.");
    if (v.falhas.length) frases.push(`${AVISO_INVERSAO} (Falhou em: ${v.falhas.join(", ")}.)`);
    else if (v.razao < p.razao_minima) frases.push(`Atenção: a primária fecha só ${casas(v.razao, 1)}× mais devagar que a secundária (recomendado ≥ ${geral(p.razao_minima)}×). Risco de interação entre as malhas.`);
    else frases.push("OK: a malha secundária é mais rápida que a primária.");
    veredito.textContent = frases.join(" ");
    veredito.className = `cs-veredito ${v.falhas.length || v.instavel ? "cs-alerta" : v.razao < p.razao_minima ? "cs-atencao" : "cs-ok"}`;

    const colunas = [["IAE em y", `${UA}·${u}`], ["Erro máximo em y", UA], ["|x| máximo", UA], ["|P| máximo", UA], ["y final", UA]];
    cabecalho(tMetricas, [["Malha"], ...colunas, ["Na planta"]]);
    tMetricas.corpo.replaceChildren(...nomes.map(n => {
      const m = sim.malhas[n].metricas;
      return linha([n, geral(m.IAE), geral(m.erro_max), geral(m.x_max), geral(m.p_max), geral(m.y_final), sim.malhas[n].estavel ? "estável" : "instável"]);
    }));
    const instaveis = nomes.filter(n => !sim.malhas[n].estavel);
    const texto = [];
    if (nomes.length === 2) {
      const [s, c] = [sim.malhas["Malha simples"].metricas.IAE, sim.malhas.Cascata.metricas.IAE];
      if (s > 0) texto.push(`IAE em y: cascata ${geral(c)} contra ${geral(s)} da malha simples (${c <= s ? `${casas(100 * (1 - c / s), 0)}% menor` : `${casas(100 * (c / s - 1), 0)}% maior`}).`);
    }
    if (instaveis.length) texto.push(`${instaveis.join(" e ")}: instável na planta real.`);
    resumo.textContent = texto.join(" ");
    redesenhar();
  }
  let desenho = null;
  function redesenhar() {
    if (!sim || sim.erro) return;
    for (const [chave, b] of Object.entries(botoes)) {
      b.setAttribute("aria-selected", String(chave === estado.painel));
      b.tabIndex = chave === estado.painel ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", `cs-aba-${estado.painel}`);
    pergunta.textContent = PAINEIS[estado.painel].pergunta;
    const nomes = MALHAS.filter(m => sim.parametros.malhas.includes(m));
    const q = quadros(sim, estado.painel, nomes);
    const itens = [];
    for (const quadro of q.lista) for (const s of quadro.series) if (!itens.some(([t]) => t === s.nome)) itens.push([s.nome, s]);
    legenda.replaceChildren(...itens.map(([texto, estilo]) => {
      const i = criar("i", {"aria-hidden": "true", classe: "cs-amostra"});
      const ponto = estilo.traco && parseFloat(estilo.traco) < 3;
      i.style.borderTop = `${Math.max(2, Math.min(4, estilo.largura + .5))}px ${ponto ? "dotted" : estilo.traco ? "dashed" : "solid"} ${estilo.cor}`;
      return criar("span", {}, i, document.createTextNode(texto));
    }));
    nota.textContent = "Toque no gráfico ou passe o cursor sobre ele para ler os valores.";
    desenho = desenhar(grafico, q, sim);
    soltar();
  }
  function ler(evento) {
    if (!desenho) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const x = (evento.clientX - caixa.left) * desenho.largura / caixa.width;
    if (x < ESQ || x > ESQ + desenho.pw) { soltar(); return; }
    const t = (x - ESQ) / desenho.pw * desenho.tMax;
    const k = Math.min(sim.tempo.length - 1, Math.max(0, Math.round(t / (sim.tempo[1] - sim.tempo[0]))));
    const linhas = [criar("b", {texto: `t = ${geral(sim.tempo[k])} ${sim.parametros.unidade}`})];
    for (const m of desenho.molduras) {
      m.cursor.setAttribute("x1", desenho.X(sim.tempo[k])); m.cursor.setAttribute("x2", desenho.X(sim.tempo[k]));
      m.cursor.setAttribute("visibility", "visible");
      if (!m.quadro.series.length) continue;
      const valores = m.quadro.series.map(s => `${s.nome} ${geral(s.valores[k])}`).join(" · ");
      linhas.push(criar("span", {}, criar("strong", {texto: `${m.quadro.titulo}: `}), document.createTextNode(valores)));
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("cs-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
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
    if (!sim || sim.erro) return;
    const u = sim.parametros.unidade, nomes = MALHAS.filter(m => sim.parametros.malhas.includes(m));
    const cab = [`tempo (${u})`, "Ysp1", "D2", "D1", ...nomes.flatMap(n => ["y", "x", "P", ...(n === "Cascata" ? ["Ysp2"] : [])].map(t => `${t} ${n}`))];
    const linhas = Array.from(sim.tempo, (t, k) => [t, sim.sinais.ysp1[k], sim.sinais.d2[k], sim.sinais.d1[k],
      ...nomes.flatMap(n => {
        const r = sim.malhas[n];
        return [r.y1[k], r.y2[k], r.p[k], ...(n === "Cascata" ? [r.ysp2[k]] : [])];
      })].join(","));
    baixar("controle-cascata.csv", ["﻿", cab.map(t => `"${t}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!sim) return;
    const controlador = c => ({tipo: c.tipo, lambda: c.lambda, Kc: c.Kc, Ti: c.Ti, Td: c.Td, modelo: c.modelo});
    const numero = v => Number.isFinite(v) ? v : String(v);
    const saida = {ensaio: "Laboratório de controle em cascata", origem: DADOS.origem, parametros: sim.parametros,
      erro: sim.erro || null, avisos: sim.projeto.avisos,
      projeto: sim.erro ? null : Object.fromEntries(["secundario", "primario", "simples"].map(k => [k, controlador(sim.projeto[k])])),
      verificacao: sim.erro ? null : {tempos: Object.fromEntries(Object.entries(sim.verificacao.tempos).map(([t, v]) => [t, v.map(numero)])),
        razao: numero(sim.verificacao.razao), falhas: sim.verificacao.falhas},
      malhas: sim.erro ? null : Object.fromEntries(Object.entries(sim.malhas).map(([n, r]) => [n, {estavel: r.estavel, metricas: r.metricas}]))};
    baixar("controle-cascata.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  escreverParametros(PADRAO);
  atualizar();
  return () => { observador.disconnect(); raiz.remove(); };
}
