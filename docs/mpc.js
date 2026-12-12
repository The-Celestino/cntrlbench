// Laboratório de MPC no tanque aquecido: MPC posicional, IMPC e MPC-FF.
// Reproduz o notebook docs/downloads/notebooks/mpc-visao-geral.ipynb: estado estacionário e Jacobianas
// dos balanços (seção 3), discretização por exponencial de matriz, matrizes de predição Φ e G de cada
// versão (seção 2), U* = H⁻¹g sem restrições, o QP da seção 2.4 com restrições (método dual de Goldfarb e
// Idnani, o mesmo do quadprog) e a malha fechada de `simular_mpc` com a planta não linear integrada por RK4
// (10 subpassos por amostra) ou com o modelo linearizado (seção 6.2).
// Os casos de referência de mpc-dados.js foram calculados pelo próprio notebook e conferem esta página.
import {DADOS} from "./mpc-dados.js";

export const VERSOES = ["MPC", "IMPC", "MPC-FF"];
// Cores do notebook (seção 4.2): MPC azul, IMPC verde-limão e MPC-FF preto; referência em vermelho tracejado.
export const ESTILOS = {
  "MPC": {cor: "#000cff", traco: "", largura: 1.6},
  "IMPC": {cor: "#00ff02", traco: "", largura: 1.9},
  "MPC-FF": {cor: "#000000", traco: "", largura: 1.4},
};
export const REFERENCIA = {cor: "#e00000", traco: "6 4", largura: 1.6};
export const LIMITE = {cor: "#000000", traco: "3 3", largura: 1.1};

const campo = (nome, variavel, unidade, minimo, maximo, extra = {}) => ({nome, variavel, unidade, minimo, maximo, ...extra});
// Todas as entradas das células de parâmetros do notebook, na ordem em que aparecem.
export const PARAMETROS = {
  rho: campo("Massa específica do líquido", "rho", "kg/m³", 1, 1e5),
  Cp: campo("Calor específico do líquido", "Cp", "kJ/(kg·°C)", 1e-3, 1e3),
  raio: campo("Raio do tanque (At = π·r²)", "At", "m", 1e-3, 100),
  kv: campo("Constante da válvula de saída", "kv", "m²·⁵/min", 1e-3, 1e4),
  lam: campo("Coeficiente do vapor no balanço de energia", "lam", "kJ/kg", 1e-3, 1e7),
  Fi_ss: campo("Vazão de alimentação F_i no ponto de operação", "Fi_ss", "m³/min", 1e-3, 1e4),
  Ti_ss: campo("Temperatura de alimentação T_i no ponto de operação", "Ti_ss", "°C", -100, 1000),
  Fv_ss: campo("Vazão de vapor F_v no ponto de operação", "Fv_ss", "kg/min", 0, 1e4),
  TS: campo("Período de amostragem", "TS", "min", 1e-3, 10),
  w_L: campo("Peso do erro de nível L", "√Q[0, 0]", "", 0, 1e6),
  w_T: campo("Peso do erro de temperatura T", "√Q[1, 1]", "", 0, 1e6),
  w_Fi: campo("Peso de F_i (ΔF_i no IMPC e no MPC-FF)", "√R[0, 0]", "", 1e-6, 1e6),
  w_Fv: campo("Peso de F_v (ΔF_v no IMPC e no MPC-FF)", "√R[1, 1]", "", 1e-6, 1e6),
  NP: campo("Horizonte de predição", "NP", "amostras", 1, 100, {inteiro: true}),
  NC: campo("Horizonte de controle", "NC", "amostras", 1, 20, {inteiro: true}),
  duracao: campo("Duração do ensaio", "t[-1]", "min", 1e-3, 1e4),
  L0: campo("Nível inicial e referência até o degrau", "x_tanque_m[0]", "m", 1e-3, 1e3),
  T0: campo("Temperatura inicial e referência até o degrau", "x_tanque_m[1]", "°C", -100, 1000),
  t_L: campo("Instante do degrau na referência de L", "r[:, 0]", "min", 0, 1e4),
  r_L: campo("Referência de L depois do degrau", "r[:, 0]", "m", 1e-3, 1e3),
  t_T: campo("Instante do degrau na referência de T", "r[:, 1]", "min", 0, 1e4),
  r_T: campo("Referência de T depois do degrau", "r[:, 1]", "°C", -100, 1000),
  t_Ti: campo("Instante do degrau em T_i", "d", "min", 0, 1e4),
  Ti_degrau: campo("T_i depois do degrau", "d", "°C", -100, 1000),
  planta: campo("Planta simulada", "planta", "", null, null, {opcoes: [["não linear", "Não linear (RK4, seções 4 e 7)"], ["linear", "Modelo linearizado (seção 6.2)"]]}),
  restricoes: campo("Restrições", "restr", "", null, null, {opcoes: [[false, "Sem restrições (seções 4 a 6, como no estudo)"], [true, "Com os limites abaixo (QP, seção 7)"]]}),
  u_min_Fi: campo("F_i mínima", "u_min[0]", "m³/min", -1e4, 1e4, {opcional: true}),
  u_max_Fi: campo("F_i máxima", "u_max[0]", "m³/min", -1e4, 1e4, {opcional: true}),
  u_min_Fv: campo("F_v mínima", "u_min[1]", "kg/min", -1e4, 1e4, {opcional: true}),
  u_max_Fv: campo("F_v máxima", "u_max[1]", "kg/min", -1e4, 1e4, {opcional: true}),
  du_min_Fi: campo("ΔF_i mínima por amostra", "du_min[0]", "m³/min", -1e4, 1e4, {opcional: true}),
  du_max_Fi: campo("ΔF_i máxima por amostra", "du_max[0]", "m³/min", -1e4, 1e4, {opcional: true}),
  du_min_Fv: campo("ΔF_v mínima por amostra", "du_min[1]", "kg/min", -1e4, 1e4, {opcional: true}),
  du_max_Fv: campo("ΔF_v máxima por amostra", "du_max[1]", "kg/min", -1e4, 1e4, {opcional: true}),
  y_min_L: campo("L mínimo", "y_min[0]", "m", -1e3, 1e3, {opcional: true}),
  y_max_L: campo("L máximo", "y_max[0]", "m", -1e3, 1e3, {opcional: true}),
  y_min_T: campo("T mínima", "y_min[1]", "°C", -1e3, 1e4, {opcional: true}),
  y_max_T: campo("T máxima", "y_max[1]", "°C", -1e3, 1e4, {opcional: true}),
};
export const GRUPOS = [
  ["Planta e ponto de operação (seção 3.1)", ["rho", "Cp", "raio", "kv", "lam", "Fi_ss", "Ti_ss", "Fv_ss", "TS"]],
  ["Pesos e horizontes (seção 4.1): Q = diag(…²), R = diag(…²)", ["w_L", "w_T", "w_Fi", "w_Fv", "NP", "NC"]],
  ["Cenário do estudo (seção 4.2)", ["duracao", "L0", "T0", "t_L", "r_L", "t_T", "r_T", "t_Ti", "Ti_degrau", "planta"]],
  ["Limites do QP (seções 2.4 e 7.1); vazio = sem limite", ["restricoes", "u_min_Fi", "u_max_Fi", "u_min_Fv", "u_max_Fv",
    "du_min_Fi", "du_max_Fi", "du_min_Fv", "du_max_Fv", "y_min_L", "y_max_L", "y_min_T", "y_max_T"]],
];
export const PADRAO = DADOS.padrao;
const MAXIMO_AMOSTRAS = 20000;

// ---------------------------------------------------------------- álgebra linear (matrizes como listas de linhas)
const zeros = (l, c) => Array.from({length: l}, () => new Array(c).fill(0));
const identidade = n => zeros(n, n).map((linha, i) => { linha[i] = 1; return linha; });
const transpor = M => (M.length ? M[0].map((_, j) => M.map(linha => linha[j])) : []);
function multiplicar(X, Y) {
  const l = X.length, c = Y[0].length, n = Y.length, Z = zeros(l, c);
  for (let i = 0; i < l; i++) for (let k = 0; k < n; k++) {
    const a = X[i][k];
    if (!a) continue;
    const Yk = Y[k], Zi = Z[i];
    for (let j = 0; j < c; j++) Zi[j] += a * Yk[j];
  }
  return Z;
}
const vezes = (M, v) => M.map(linha => linha.reduce((s, a, j) => s + a * v[j], 0));
const somar = (X, Y) => X.map((linha, i) => linha.map((v, j) => v + Y[i][j]));
const bloco = (linhas) => linhas.flatMap(blocos => blocos[0].map((_, i) => blocos.flatMap(B => B[i])));

function resolver(M, N) {
  // M X = N por eliminação de Gauss com pivotamento parcial (como numpy.linalg.solve).
  const n = M.length, A = M.map(l => [...l]), B = N.map(l => [...l]), c = B[0].length;
  const escalaM = Math.max(...M.map(l => Math.max(...l.map(Math.abs))));
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (Math.abs(A[p][k]) <= 1e-14 * escalaM) throw new RangeError("matriz singular");
    [A[k], A[p]] = [A[p], A[k]]; [B[k], B[p]] = [B[p], B[k]];
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / A[k][k];
      if (!f) continue;
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
      for (let j = 0; j < c; j++) B[i][j] -= f * B[k][j];
    }
  }
  for (let k = n - 1; k >= 0; k--) for (let j = 0; j < c; j++) {
    let s = B[k][j];
    for (let i = k + 1; i < n; i++) s -= A[k][i] * B[i][j];
    B[k][j] = s / A[k][k];
  }
  return B;
}
const resolverVetor = (M, v) => resolver(M, v.map(x => [x])).map(l => l[0]);
const inversa = M => resolver(M, identidade(M.length));

function expm(M) {
  // Exponencial de matriz por escalonamento e quadrados com série de Taylor (precisão de máquina).
  const n = M.length;
  const norma = Math.max(...M.map(l => l.reduce((s, v) => s + Math.abs(v), 0)));
  const s = Math.max(0, Math.ceil(Math.log2(norma / .25)));
  const A = M.map(l => l.map(v => v / 2 ** s));
  let E = identidade(n), termo = identidade(n);
  for (let k = 1; k <= 30; k++) {
    termo = multiplicar(termo, A).map(l => l.map(v => v / k));
    E = somar(E, termo);
    if (Math.max(...termo.map(l => Math.max(...l.map(Math.abs))))
        <= 1e-18 * Math.max(...E.map(l => Math.max(...l.map(Math.abs))))) break;
  }
  for (let i = 0; i < s; i++) E = multiplicar(E, E);
  return E;
}

// Autovalores (balanceamento, Hessenberg e QR com deslocamentos), o mesmo código do laboratório de LQR.
export function autovalores(M) {
  const n = M.length;
  const a = [new Array(n + 1).fill(0), ...M.map(l => [0, ...l])];
  const RADIX = 2, sqrdx = RADIX * RADIX;
  for (let ultimo = false; !ultimo;) {
    ultimo = true;
    for (let i = 1; i <= n; i++) {
      let r = 0, c = 0;
      for (let j = 1; j <= n; j++) if (j !== i) { c += Math.abs(a[j][i]); r += Math.abs(a[i][j]); }
      if (c && r) {
        let g = r / RADIX, f = 1;
        const s = c + r;
        while (c < g) { f *= RADIX; c *= sqrdx; }
        g = r * RADIX;
        while (c > g) { f /= RADIX; c /= sqrdx; }
        if ((c + r) / f < .95 * s) {
          ultimo = false;
          g = 1 / f;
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
  const wr = new Array(n + 1).fill(0), wi = new Array(n + 1).fill(0);
  const sinal = (v, s) => (s >= 0 ? Math.abs(v) : -Math.abs(v));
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
      if (l === nn) {
        wr[nn] = x + t; wi[nn--] = 0;
      } else {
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
          if (its === 60) throw new Error("os autovalores não convergiram");
          if (its === 10 || its === 20) {
            t += x;
            for (let i = 1; i <= nn; i++) a[i][i] -= x;
            const s = Math.abs(a[nn][nn - 1]) + Math.abs(a[nn - 1][nn - 2]);
            y = x = .75 * s;
            w = -.4375 * s * s;
          }
          ++its;
          let m, p, q, r, z;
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
          for (let i = m + 2; i <= nn; i++) {
            a[i][i - 2] = 0;
            if (i !== m + 2) a[i][i - 3] = 0;
          }
          for (let k = m; k <= nn - 1; k++) {
            if (k !== m) {
              p = a[k][k - 1]; q = a[k + 1][k - 1]; r = 0;
              if (k !== nn - 1) r = a[k + 2][k - 1];
              if ((x = Math.abs(p) + Math.abs(q) + Math.abs(r)) !== 0) { p /= x; q /= x; r /= x; }
            }
            const s = sinal(Math.sqrt(p * p + q * q + r * r), p);
            if (s !== 0) {
              if (k === m) { if (l !== m) a[k][k - 1] = -a[k][k - 1]; } else a[k][k - 1] = -s * x;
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
  return wr.slice(1).map((re, i) => [re, wi[i + 1]]);
}

// Valores singulares por Jacobi unilateral (posto e norma 2, como numpy.linalg).

// ---------------------------------------------------------------- modelo do tanque (seções 3.1 a 3.3)
function derivadas(x, u, p, At) {
  // Balanços de tanque.m: x = [L, T], u = [F_i, T_i, F_v].
  const [L, T] = x, [Fi, Ti, Fv] = u;
  return [(Fi - p.kv * Math.sqrt(L)) / At, (p.rho * Fi * p.Cp * (Ti - T) + Fv * p.lam) / (p.rho * At * L * p.Cp)];
}

function passoNaoLinear(x, u, p, At, sub = 10) {
  // Avança um período com a entrada constante (segurador de ordem zero): RK4 com 10 subpassos, como `passo_nl`.
  const h = p.TS / sub;
  for (let i = 0; i < sub; i++) {
    const k1 = derivadas(x, u, p, At);
    const k2 = derivadas([x[0] + h / 2 * k1[0], x[1] + h / 2 * k1[1]], u, p, At);
    const k3 = derivadas([x[0] + h / 2 * k2[0], x[1] + h / 2 * k2[1]], u, p, At);
    const k4 = derivadas([x[0] + h * k3[0], x[1] + h * k3[1]], u, p, At);
    x = [x[0] + h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), x[1] + h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
  }
  return x;
}

export function linearizar(p) {
  const At = Math.PI * p.raio ** 2;
  const L = p.Fi_ss ** 2 / p.kv ** 2, T = (p.Cp * p.Fi_ss * p.Ti_ss * p.rho + p.Fv_ss * p.lam) / (p.Cp * p.Fi_ss * p.rho);
  const {Fi_ss: Fi, Ti_ss: Ti, Fv_ss: Fv, rho, Cp, kv, lam} = p;
  const A = [[-kv / (2 * At * Math.sqrt(L)), 0],
    [-(rho * Fi * Cp * (Ti - T) + Fv * lam) / (rho * At * L ** 2 * Cp), -Fi / (At * L)]];
  const B = [[1 / At, 0, 0], [(Ti - T) / (At * L), Fi / (At * L), lam / (rho * At * L * Cp)]];
  // Segurador de ordem zero: exp([[A, B], [0, 0]]·Ts) = [[Ad, Bd], [0, I]].
  const E = expm(bloco([[A, B], [zeros(3, 2), zeros(3, 3)]]).map(l => l.map(v => v * p.TS)));
  const Ad = E.slice(0, 2).map(l => l.slice(0, 2)), Bd = E.slice(0, 2).map(l => l.slice(2));
  return {At, xs: [L, T], u_ss: [Fi, Ti, Fv], A, B, Ad, Bd, Bu: Bd.map(l => [l[0], l[2]]), Bdist: Bd.map(l => [l[1]]),
    polos: autovalores(A)};
}

// ---------------------------------------------------------------- MPC pelas matrizes de predição (seção 2)
function modeloAumentado(versao, A, Bu, C, Bd) {
  const n = A.length, m = Bu[0].length, p = C.length;
  if (versao === "MPC") return {Aa: A, Ba: Bu, Ca: C};
  const CA = multiplicar(C, A), CB = multiplicar(C, Bu);
  let Aa = bloco([[A, zeros(n, p)], [CA, identidade(p)]]);
  let Ba = [...Bu, ...CB];
  let Ca = identidade(p).map(l => [...new Array(n).fill(0), ...l]);
  if (versao === "IMPC") return {Aa, Ba, Ca};
  const q = Bd[0].length;
  Aa = bloco([[Aa, [...Bd, ...multiplicar(C, Bd)]], [zeros(q, n + p), zeros(q, q)]]);
  Ba = [...Ba, ...zeros(q, m)];
  Ca = Ca.map(l => [...l, ...new Array(q).fill(0)]);
  return {Aa, Ba, Ca};
}

export function montarMpcVersao(versao, modelo, Q, R, Np, Nc) {
  const C = identidade(2), A = modelo.Ad, Bu = modelo.Bu, m = 2, p = 2;
  const {Aa, Ba, Ca} = modeloAumentado(versao, A, Bu, C, modelo.Bdist);
  const na = Aa.length;
  const CA = [Ca];
  for (let i = 0; i < Np; i++) CA.push(multiplicar(CA.at(-1), Aa));
  const Phi = CA.slice(1).flat();
  const CB = CA.map(X => multiplicar(X, Ba));
  // G = Γ̃·M diretamente: o movimento livre j age nas amostras i que M associa a ele.
  const manter = versao === "MPC";
  const G = zeros(Np * p, Nc * m);
  for (let i = 0; i < Np; i++) for (let jj = 0; jj <= i; jj++) {
    if (!(jj < Nc || manter)) continue;
    const j = Math.min(jj, Nc - 1);
    const Bl = CB[i - jj];
    for (let a = 0; a < p; a++) for (let b = 0; b < m; b++) G[i * p + a][j * m + b] += Bl[a][b];
  }
  const M = zeros(Np * m, Nc * m);
  for (let i = 0; i < Np; i++) if (i < Nc || manter) {
    const j = Math.min(i, Nc - 1);
    for (let a = 0; a < m; a++) M[i * m + a][j * m + a] = 1;
  }
  // H = GᵀQ̄G + MᵀR̄M, com Q e R diagonais.
  const nU = Nc * m, GtQ = zeros(nU, Np * p), MtR = zeros(nU, Np * m);
  for (let i = 0; i < nU; i++) {
    for (let k = 0; k < Np * p; k++) GtQ[i][k] = G[k][i] * Q[k % p];
    for (let k = 0; k < Np * m; k++) MtR[i][k] = M[k][i] * R[k % m];
  }
  const H = somar(multiplicar(GtQ, G), multiplicar(MtR, M));
  // g = GᵀQ̄(Yr − Φξ) + MᵀR̄Ūr = Sy·r − Wx·ξ + Su·u_r
  const Wx = multiplicar(GtQ, Phi);
  const Sy = zeros(nU, p), Su = zeros(nU, m);
  for (let i = 0; i < nU; i++) {
    for (let k = 0; k < Np * p; k++) Sy[i][k % p] += GtQ[i][k];
    for (let k = 0; k < Np * m; k++) Su[i][k % m] += MtR[i][k];
  }
  const Hinv = inversa(H);
  const K = multiplicar(Hinv, Wx).slice(0, m);
  const fechada = Aa.map((l, i) => l.map((v, j) => v - Ba[i].reduce((s, b, k) => s + b * K[k][j], 0)));
  const raio = Math.max(...autovalores(fechada).map(([re, im]) => Math.hypot(re, im)));
  let alvo = null;
  if (manter) {
    // Alvo do MPC posicional: x_r = A x_r + Bu u_r e C x_r = r.
    const S = bloco([[identidade(2).map((l, i) => l.map((v, j) => v - A[i][j])), Bu.map(l => l.map(v => -v))],
      [C, zeros(p, m)]]);
    alvo = inversa(S);
  }
  return {versao, m, p, Np, Nc, na, Aa, Ba, Ca, Phi, G, M, H, Hinv, Wx, Sy, Su, K, raio, alvo,
    K_ff: versao === "MPC-FF" ? K.map(l => -l.at(-1)) : null};
}

function referenciaVersao(ctrl, r) {
  if (!ctrl.alvo) return new Array(ctrl.m).fill(0);
  const z = vezes(ctrl.alvo, [0, 0, ...r]);
  return z.slice(2);
}

function gradiente(ctrl, xi, r, ur) {
  const a = vezes(ctrl.Sy, r), b = vezes(ctrl.Wx, xi), c = vezes(ctrl.Su, ur);
  return a.map((v, i) => v - b[i] + c[i]);
}

// ---------------------------------------------------------------- restrições como A_in·U ≤ b_in (seção 2.4)
export function montarRestricoes(ctrl, lim) {
  const {m, p, Nc, Np, na} = ctrl, nU = Nc * m;
  const linhas = [];   // {a: linha de U, eu: linha de u_{k−1}, ex: linha de ξ, b: limite}
  const mpc = ctrl.versao === "MPC";
  // u_j e Δu_j em função de U, u_{k−1}: posicional u = U, Δu = D·U − E1·u_{k−1}; incremental u = S·U + 1·u_{k−1}, Δu = U.
  const mapa = (tipo, j, b) => {
    const a = new Array(nU).fill(0), eu = new Array(m).fill(0);
    if (tipo === "u") {
      if (mpc) a[j * m + b] = 1;
      else { for (let i = 0; i <= j; i++) a[i * m + b] = 1; eu[b] = 1; }
    } else if (mpc) {
      a[j * m + b] = 1;
      if (j > 0) a[(j - 1) * m + b] = -1; else eu[b] = -1;
    } else a[j * m + b] = 1;
    return {a, eu, ex: new Array(na).fill(0)};
  };
  const tipos = [["u", lim.u_min, lim.u_max, m, Nc], ["Δu", lim.du_min, lim.du_max, m, Nc], ["y", lim.y_min, lim.y_max, p, Np]];
  for (const [nome, minimo, maximo, dim, rep] of tipos) {
    for (const [valores, s] of [[maximo, 1], [minimo, -1]]) {
      if (!valores) continue;
      for (let j = 0; j < rep; j++) for (let b = 0; b < dim; b++) {
        const v = valores[b];
        if (!Number.isFinite(v)) continue;
        let linha;
        if (nome === "y") linha = {a: [...ctrl.G[j * p + b]], eu: new Array(m).fill(0), ex: [...ctrl.Phi[j * p + b]]};
        else linha = mapa(nome, j, b);
        linhas.push({a: linha.a.map(x => s * x), eu: linha.eu.map(x => s * x), ex: linha.ex.map(x => s * x), b: s * v, nome});
      }
    }
  }
  return linhas;
}

// ---------------------------------------------------------------- QP: método dual de Goldfarb e Idnani
// min ½UᵀPU − aᵀU sujeito a A_in·U ≤ b, com P = 2H e a = 2g (como o notebook passa ao quadprog).
// Parte do mínimo sem restrições e acrescenta, uma a uma, as restrições violadas; devolve null se não houver solução.
export function resolverQP(ctrl, linhas, b, g, cache = new Map()) {
  const n = g.length, Pinv = ctrl.Hinv.map(l => l.map(v => v / 2));
  let x = vezes(ctrl.Hinv, g);
  if (!linhas.length) return {U: x, mu: [], folga: []};
  const normais = linhas.map(l => l.a.map(v => -v));          // restrição: nᵢᵀU ≥ −bᵢ
  const tamanhos = linhas.map(l => Math.hypot(...l.a));
  let ativas = [], u = [];
  const projecao = conjunto => {
    const chave = conjunto.join(",");
    if (cache.has(chave)) return cache.get(chave);
    let resultado;
    if (!conjunto.length) resultado = {Hr: Pinv, Nest: []};
    else {
      const N = transpor(conjunto.map(i => normais[i]));       // n × q
      const PN = multiplicar(Pinv, N);
      const Minv = inversa(multiplicar(transpor(N), PN));
      const Nest = multiplicar(Minv, transpor(PN));            // q × n
      const Hr = Pinv.map((l, i) => l.map((v, j) => v - PN[i].reduce((s, w, k) => s + w * Nest[k][j], 0)));
      resultado = {Hr, Nest};
    }
    cache.set(chave, resultado);
    return resultado;
  };
  const folga = i => b[i] - linhas[i].a.reduce((s, v, j) => s + v * x[j], 0);
  for (let iteracao = 0; iteracao < 50 * (n + linhas.length); iteracao++) {
    let pior = -1, menor = 0;
    for (let i = 0; i < linhas.length; i++) {
      if (ativas.includes(i)) continue;
      const s = folga(i) / tamanhos[i];
      if (s < menor - 1e-12 * (1 + Math.abs(b[i]) / tamanhos[i])) { menor = s; pior = i; }
    }
    if (pior < 0) {
      const mu = new Array(linhas.length).fill(0);
      ativas.forEach((i, k) => { mu[i] = u[k]; });
      return {U: x, mu, folga: linhas.map((_, i) => folga(i))};
    }
    const nmais = normais[pior];
    let umais = [...u, 0];
    for (let passo = 0; passo < 10 * (n + linhas.length); passo++) {
      const {Hr, Nest} = projecao(ativas);
      const z = vezes(Hr, nmais), r = Nest.map(l => l.reduce((s, v, j) => s + v * nmais[j], 0));
      let t1 = Infinity, k1 = -1;
      r.forEach((rk, k) => { if (rk > 0 && umais[k] / rk < t1) { t1 = umais[k] / rk; k1 = k; } });
      const zz = z.reduce((s, v) => s + v * v, 0);
      const zn = z.reduce((s, v, j) => s + v * nmais[j], 0);
      const t2 = zz <= 2.220446049250313e-15 ? Infinity : -folga(pior) / zn;
      const t = Math.min(t1, t2);
      if (t === Infinity) return null;                         // nem passo primal nem dual: sem solução
      if (t2 < Infinity) x = x.map((v, j) => v + t * z[j]);
      umais = umais.map((v, k) => (k < r.length ? v - t * r[k] : v + t));
      if (t2 <= t1) { ativas = [...ativas, pior]; u = umais; break; }
      ativas = ativas.filter((_, k) => k !== k1);
      umais = umais.filter((_, k) => k !== k1);
    }
  }
  throw new Error("o QP não convergiu");
}

// ---------------------------------------------------------------- malha fechada (simular_mpc)
function arredondar(v) {
  // round() do Python: metade para o par.
  const f = Math.floor(v), d = v - f;
  return d > .5 ? f + 1 : d < .5 ? f : (f % 2 === 0 ? f : f + 1);
}

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    const v = p[id];
    if (f.opcoes) {
      if (!f.opcoes.some(([valor]) => valor === v)) throw new RangeError(`${f.nome}: escolha uma opção da lista.`);
      continue;
    }
    if (v === null && f.opcional) continue;
    if (typeof v !== "number" || !Number.isFinite(v)) throw new RangeError(`${f.nome} (${f.variavel}): digite um número.`);
    if (v < f.minimo || v > f.maximo) throw new RangeError(`${f.nome} (${f.variavel}): use um valor entre ${f.minimo.toLocaleString("pt-BR")} e ${f.maximo.toLocaleString("pt-BR")}.`);
    if (f.inteiro && !Number.isInteger(v)) throw new RangeError(`${f.nome} (${f.variavel}): use um número inteiro.`);
  }
  if (p.NC > p.NP) throw new RangeError("Horizonte de controle (NC): use NC ≤ NP, como em montar_mpc.");
  if (arredondar(p.duracao / p.TS) > MAXIMO_AMOSTRAS)
    throw new RangeError(`Duração e período: o ensaio pode ter até ${MAXIMO_AMOSTRAS.toLocaleString("pt-BR")} amostras.`);
  if (arredondar(p.duracao / p.TS) < 1) throw new RangeError("Duração do ensaio: use pelo menos um período de amostragem.");
  for (const [a, b, nome] of [["u_min_Fi", "u_max_Fi", "F_i"], ["u_min_Fv", "u_max_Fv", "F_v"], ["du_min_Fi", "du_max_Fi", "ΔF_i"],
    ["du_min_Fv", "du_max_Fv", "ΔF_v"], ["y_min_L", "y_max_L", "L"], ["y_min_T", "y_max_T", "T"]])
    if (p[a] !== null && p[b] !== null && p[a] > p[b]) throw new RangeError(`Limites de ${nome}: o mínimo passa do máximo.`);
}

function limitesEmDesvio(p, modelo) {
  // LIMITES da seção 7.1 nas coordenadas do modelo (desvios do ponto de operação; as taxas não mudam).
  const vetor = (a, b, infinito, ponto) => {
    if (p[a] === null && p[b] === null) return null;
    return [p[a] === null ? infinito : p[a] - ponto[0], p[b] === null ? infinito : p[b] - ponto[1]];
  };
  const u = [modelo.u_ss[0], modelo.u_ss[2]], zero = [0, 0];
  return {u_min: vetor("u_min_Fi", "u_min_Fv", -Infinity, u), u_max: vetor("u_max_Fi", "u_max_Fv", Infinity, u),
    du_min: vetor("du_min_Fi", "du_min_Fv", -Infinity, zero), du_max: vetor("du_max_Fi", "du_max_Fv", Infinity, zero),
    y_min: vetor("y_min_L", "y_min_T", -Infinity, modelo.xs), y_max: vetor("y_max_L", "y_max_T", Infinity, modelo.xs)};
}

export function cenario(p) {
  const N = arredondar(p.duracao / p.TS);
  const t = Array.from({length: N + 1}, (_, k) => k * p.TS);
  return {t, rL: t.map(v => (v >= p.t_L - 1e-9 ? p.r_L : p.L0)), rT: t.map(v => (v >= p.t_T - 1e-9 ? p.r_T : p.T0)),
    d: t.map(v => (v >= p.t_Ti - 1e-9 ? p.Ti_degrau : p.Ti_ss)), x0: [p.L0, p.T0]};
}

function simularVersao(ctrl, linhas, modelo, cen, p) {
  const {xs, u_ss, Ad, Bd} = modelo, N = cen.t.length - 1, m = ctrl.m, versao = ctrl.versao;
  const uop = [u_ss[0], u_ss[2]];
  let x = [...cen.x0], xAnt = [...x], dAnt = cen.d[0], u = [...uop];
  const L = new Array(N + 1), T = new Array(N + 1), Fi = new Array(N + 1), Fv = new Array(N + 1);
  const ativas = new Array(N).fill(0), inviavel = new Array(N).fill(false);
  const cache = new Map(), alvos = new Map();
  L[0] = x[0]; T[0] = x[1];
  for (let k = 0; k < N; k++) {
    const r = [cen.rL[k] - xs[0], cen.rT[k] - xs[1]];
    let xi;
    if (versao === "MPC") xi = [x[0] - xs[0], x[1] - xs[1]];
    else {
      xi = [x[0] - xAnt[0], x[1] - xAnt[1], x[0] - xs[0], x[1] - xs[1]];
      if (versao === "MPC-FF") xi.push(cen.d[k] - dAnt);
    }
    const chave = r.join(",");
    if (!alvos.has(chave)) alvos.set(chave, referenciaVersao(ctrl, r));
    const ur = alvos.get(chave);
    const uAnt = [u[0] - uop[0], u[1] - uop[1]];
    const g = gradiente(ctrl, xi, r, ur);
    let U;
    if (!linhas) U = vezes(ctrl.Hinv, g);
    else {
      const b = linhas.map(l => l.b - l.eu[0] * uAnt[0] - l.eu[1] * uAnt[1] - l.ex.reduce((s, v, j) => s + v * xi[j], 0));
      const sol = resolverQP(ctrl, linhas, b, g, cache);
      if (sol === null) {                                      // QP inviável: mantém a entrada anterior, como o notebook
        inviavel[k] = true;
        U = versao === "MPC" ? Array.from({length: ctrl.Nc * m}, (_, i) => uAnt[i % m]) : new Array(ctrl.Nc * m).fill(0);
      } else {
        U = sol.U;
        ativas[k] = sol.folga.filter(f => f <= 1e-9).length;
      }
    }
    const v = U.slice(0, m);
    u = versao === "MPC" ? [uop[0] + v[0], uop[1] + v[1]] : [u[0] + v[0], u[1] + v[1]];
    xAnt = x; dAnt = cen.d[k];
    const plena = [u[0], cen.d[k], u[1]];
    if (p.planta === "não linear") x = passoNaoLinear(x, plena, p, modelo.At);
    else {
      const du = [plena[0] - u_ss[0], plena[1] - u_ss[1], plena[2] - u_ss[2]];
      x = [0, 1].map(i => xs[i] + Ad[i][0] * (x[0] - xs[0]) + Ad[i][1] * (x[1] - xs[1])
        + Bd[i][0] * du[0] + Bd[i][1] * du[1] + Bd[i][2] * du[2]);
    }
    if (!x.every(Number.isFinite) || (p.planta === "não linear" && x[0] <= 0)) {
      return {L: L.slice(0, k + 1), T: T.slice(0, k + 1), Fi: [...Fi.slice(0, k), u[0]], Fv: [...Fv.slice(0, k), u[1]],
        ativas, inviavel, interrompido: cen.t[k + 1]};
    }
    L[k + 1] = x[0]; T[k + 1] = x[1]; Fi[k] = u[0]; Fv[k] = u[1];
  }
  Fi[N] = Fi[N - 1]; Fv[N] = Fv[N - 1];
  return {L, T, Fi, Fv, ativas, inviavel, interrompido: null};
}

export function avaliar(res, cen, p, uop) {
  // Tabela de desempenho da seção 4.2 (iae e erro_em do notebook), nos instantes do cenário.
  const TS = p.TS, N = res.L.length - 1, t = cen.t;
  const erroEm = (serie, ref, tk) => {
    const k = arredondar(tk / TS);
    return k < 0 || k > N ? null : ref[k] - serie[k];
  };
  const iae = (serie, ref, ti, tf) => {
    let s = 0;
    for (let k = 0; k <= N; k++) if (t[k] >= ti - 1e-9 && t[k] < tf - 1e-9) s += Math.abs(ref[k] - serie[k]);
    return TS * s;
  };
  const fim = p.duracao + TS / 10, kTi = arredondar(p.t_Ti / TS);
  let pico = null;
  for (let k = Math.max(0, kTi); k <= N; k++) pico = Math.max(pico ?? 0, Math.abs(cen.rT[k] - res.T[k]));
  let dFi = 0, dFv = 0;
  for (let k = 0; k <= N; k++) {
    dFi = Math.max(dFi, Math.abs(res.Fi[k] - (k ? res.Fi[k - 1] : uop[0])));
    dFv = Math.max(dFv, Math.abs(res.Fv[k] - (k ? res.Fv[k - 1] : uop[1])));
  }
  return {
    erro_L_antes_T: erroEm(res.L, cen.rL, p.t_T - TS), erro_T_antes_Ti: erroEm(res.T, cen.rT, p.t_Ti - TS),
    pico_T_apos_Ti: kTi <= N ? pico : null, iae_T_apos_Ti: iae(res.T, cen.rT, p.t_Ti, fim),
    erro_T_fim: erroEm(res.T, cen.rT, p.duracao), iae_T: iae(res.T, cen.rT, 0, fim), iae_L: iae(res.L, cen.rL, 0, fim),
    Fi_min: Math.min(...res.Fi), Fi_max: Math.max(...res.Fi), Fv_min: Math.min(...res.Fv), Fv_max: Math.max(...res.Fv),
    dFi_max: dFi, dFv_max: dFv,
    amostras_ativas: res.ativas.filter(a => a > 0).length, amostras_inviaveis: res.inviavel.filter(Boolean).length,
  };
}

export function calcular(entrada) {
  const p = {...PADRAO, ...entrada};
  conferir(p);
  const modelo = linearizar(p);
  const Q = [p.w_L ** 2, p.w_T ** 2], R = [p.w_Fi ** 2, p.w_Fv ** 2];
  const cen = cenario(p);
  const limites = limitesEmDesvio(p, modelo);
  const uop = [modelo.u_ss[0], modelo.u_ss[2]];
  const controladores = {}, resultados = {};
  for (const v of VERSOES) {
    const ctrl = montarMpcVersao(v, modelo, Q, R, p.NP, p.NC);
    const linhas = p.restricoes ? montarRestricoes(ctrl, limites) : null;
    const res = simularVersao(ctrl, linhas, modelo, cen, p);
    controladores[v] = {raio: ctrl.raio, K_ff: ctrl.K_ff, restricoes: linhas ? linhas.length : 0};
    const curto = {...cen, t: cen.t.slice(0, res.L.length), rL: cen.rL.slice(0, res.L.length), rT: cen.rT.slice(0, res.L.length)};
    resultados[v] = {...res, metricas: avaliar(res, curto, p, uop)};
  }
  return {parametros: p, modelo, Q, R, cenario: cen, limites, controladores, resultados};
}

// ---------------------------------------------------------------- página
export function formatar(v, casas = 3) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
  const texto = v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas});
  return texto.replace("-", "−").replace(/^−(0,?0*)$/, "$1");
}
const sinal = (v, casas = 4) => (v > 0 ? "+" : "") + formatar(v, casas);
let contador = 0;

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

// "F_i" e "F_v" viram subscritos no HTML e no SVG.
const SUBSCRITO = /(_[a-z0-9])/;
const semSubscrito = texto => String(texto).replace(/_([a-z0-9])/g, "$1");
function rico(texto) {
  const fragmento = criar("span");
  for (const parte of String(texto).split(SUBSCRITO)) {
    if (SUBSCRITO.test(parte)) fragmento.append(criar("sub", {texto: parte[1]}));
    else if (parte) fragmento.append(document.createTextNode(parte));
  }
  return fragmento;
}
const NS = "http://www.w3.org/2000/svg";
function svg(tag, atributos = {}, texto) {
  const no = document.createElementNS(NS, tag);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  if (texto !== undefined) for (const parte of String(texto).split(SUBSCRITO)) {
    if (SUBSCRITO.test(parte)) {
      const t = document.createElementNS(NS, "tspan");
      t.textContent = parte[1];
      t.setAttribute("baseline-shift", "sub"); t.setAttribute("font-size", "75%");
      no.append(t);
    } else if (parte) no.append(document.createTextNode(parte));
  }
  return no;
}

function baixar(nome, conteudo, tipo) {
  const endereco = URL.createObjectURL(new Blob(conteudo, {type: tipo}));
  const ancora = criar("a", {href: endereco, download: nome});
  document.body.append(ancora); ancora.click(); ancora.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

function escala(valores) {
  let min = Infinity, max = -Infinity;
  for (const v of valores) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
  if (min === Infinity) return [-1, 1];
  if (max - min < 1e-9 * Math.max(1, Math.abs(max))) { const d = Math.max(.05, Math.abs(max) * .02); min -= d; max += d; }
  const folga = (max - min) * .08;
  return [min - folga, max + folga];
}

function marcas(min, max, quantas = 4) {
  const bruto = (max - min) / quantas, potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
  const lista = [];
  for (let v = Math.ceil(min / passo - 1e-9) * passo; v <= max + 1e-9 * passo; v += passo) lista.push(Math.abs(v) < 1e-12 ? 0 : v);
  return {lista, casas: Math.max(0, -Math.floor(Math.log10(passo) + 1e-9))};
}

// Painéis com o mesmo eixo de tempo: T_i, L e T com as referências, F_i e F_v com os limites.
const ESQ = 62, DIR = 14, VAO = 40, TOPO = 24;
function degraus(valores) {
  // Entradas com segurador de ordem zero: o valor de u_k vale de t_k a t_{k+1} (ax.step com where='post').
  const pontos = [];
  valores.forEach((v, k) => { pontos.push([k, v]); if (k + 1 < valores.length) pontos.push([k + 1, v]); });
  return pontos;
}

function desenhar(alvo, calc, visiveis) {
  const LARGURA = Math.max(300, Math.round(alvo.clientWidth || 760));
  const estreito = LARGURA < 520;
  const p = calc.parametros, cen = calc.cenario, tf = cen.t.at(-1);
  const X = t => ESQ + (LARGURA - ESQ - DIR) * t / tf;
  const visiveisV = VERSOES.filter(v => visiveis.has(v));
  const linha = (nome, valores, estilo, escada = false) => ({nome, pontos: escada ? degraus(valores) : valores.map((v, k) => [k, v]), ...estilo});
  const limitesDe = (a, b) => (p.restricoes ? [p[a], p[b]].filter(v => v !== null) : []);
  const paineis = [
    {titulo: "Temperatura de alimentação T_i (°C)", curto: "T_i", altura: estreito ? 70 : 84,
      series: [linha("T_i", cen.d, {cor: "#000000", traco: "", largura: 1.6}, true)], limites: []},
    {titulo: "Nível L (m)", curto: "L", altura: estreito ? 140 : 160,
      series: [linha("Referência", cen.rL, REFERENCIA), ...visiveisV.map(v => linha(v, calc.resultados[v].L, ESTILOS[v]))],
      limites: limitesDe("y_min_L", "y_max_L")},
    {titulo: "Temperatura T (°C)", curto: "T", altura: estreito ? 140 : 160,
      series: [linha("Referência", cen.rT, REFERENCIA), ...visiveisV.map(v => linha(v, calc.resultados[v].T, ESTILOS[v]))],
      limites: limitesDe("y_min_T", "y_max_T")},
    {titulo: "Vazão de alimentação F_i (m³/min)", curto: "F_i", altura: estreito ? 120 : 140,
      series: visiveisV.map(v => linha(v, calc.resultados[v].Fi, ESTILOS[v], true)), limites: limitesDe("u_min_Fi", "u_max_Fi")},
    {titulo: "Vazão de vapor F_v (kg/min)", curto: "F_v", altura: estreito ? 120 : 140,
      series: visiveisV.map(v => linha(v, calc.resultados[v].Fv, ESTILOS[v], true)), limites: limitesDe("u_min_Fv", "u_max_Fv")},
  ];
  const altura = TOPO + paineis.reduce((s, q) => s + q.altura, 0) + VAO * (paineis.length - 1) + 34;
  const raiz = svg("svg", {viewBox: `0 0 ${LARGURA} ${altura}`, role: "img",
    "aria-label": "Temperatura de alimentação, nível, temperatura e as duas vazões ao longo do tempo"});
  const {lista: tempos} = marcas(0, tf, estreito ? 4 : 8);
  let topo = TOPO;
  const faixas = [];
  paineis.forEach((painel, i) => {
    const h = painel.altura;
    let [min, max] = painel.series.length ? escala(painel.series.flatMap(s => s.pontos.map(q => q[1]))) : [-1, 1];
    // Limites em preto tracejado, só quando caem perto das curvas, como no notebook (seção 7.3).
    const margem = .25 * (max - min);
    const limites = painel.limites.filter(v => v >= min - margem && v <= max + margem);
    if (limites.length) [min, max] = escala([min, max, ...limites]);
    const Y = v => topo + h - (v - min) / (max - min) * h;
    const grupo = svg("g", {class: "mp-painel"});
    grupo.append(svg("rect", {x: ESQ, y: topo, width: LARGURA - ESQ - DIR, height: h, class: "mp-area"}));
    const {lista, casas} = marcas(min, max);
    for (const v of lista) {
      grupo.append(svg("line", {x1: ESQ, x2: LARGURA - DIR, y1: Y(v), y2: Y(v), class: "mp-grade"}));
      grupo.append(svg("text", {x: ESQ - 7, y: Y(v) + 4, "text-anchor": "end", class: "mp-eixo"},
        v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas}).replace("-", "−")));
    }
    for (const t of tempos) {
      grupo.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + h, class: "mp-grade"}));
      if (i === paineis.length - 1)
        grupo.append(svg("text", {x: X(t), y: topo + h + 17, "text-anchor": "middle", class: "mp-eixo"},
          t.toLocaleString("pt-BR", {maximumFractionDigits: 3})));
    }
    for (const t of new Set([p.t_L, p.t_T, p.t_Ti])) if (t > 0 && t < tf)
      grupo.append(svg("line", {x1: X(t), x2: X(t), y1: topo, y2: topo + h, class: "mp-marca"}));
    grupo.append(svg("text", {x: ESQ, y: topo - 8, class: "mp-titulo-painel"}, painel.titulo));
    for (const v of limites)
      grupo.append(svg("line", {x1: ESQ, x2: LARGURA - DIR, y1: Y(v), y2: Y(v), stroke: LIMITE.cor,
        "stroke-width": LIMITE.largura, "stroke-dasharray": LIMITE.traco}));
    for (const s of painel.series) {
      const pontos = s.pontos.map(([k, v]) => `${X(cen.t[k]).toFixed(1)},${Y(v).toFixed(2)}`).join(" ");
      grupo.append(svg("polyline", {points: pontos, fill: "none", stroke: s.cor, "stroke-width": s.largura,
        "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
    }
    raiz.append(grupo);
    faixas.push({painel, Y});
    topo += h + VAO;
  });
  raiz.append(svg("text", {x: ESQ + (LARGURA - ESQ - DIR) / 2, y: altura - 3, "text-anchor": "middle", class: "mp-eixo"}, "Tempo (min)"));
  const cursor = svg("line", {y1: TOPO, y2: topo - VAO, class: "mp-cursor", visibility: "hidden"});
  raiz.append(cursor);
  alvo.replaceChildren(raiz);
  return {raiz, cursor, faixas, LARGURA, X, tf};
}

function campoNumerico(id, f, valor) {
  const ident = `mp-${id}-${contador}`;
  const entrada = criar("input", {type: "number", id: ident, step: f.inteiro ? "1" : "any", inputmode: f.inteiro ? "numeric" : "decimal",
    min: f.minimo, max: f.maximo});
  if (f.opcional) entrada.placeholder = "sem limite";
  entrada.value = valor === null ? "" : valor;
  const rotulo = criar("label", {for: ident, classe: "mp-rotulo"},
    criar("span", {}, rico(f.nome), " ", criar("code", {texto: f.variavel})), criar("span", {classe: "mp-unidade", texto: f.unidade}));
  return {no: criar("div", {classe: "mp-campo"}, rotulo, entrada), entrada,
    ler: () => {
      const texto = entrada.value.trim();
      if (texto === "" && f.opcional) return null;
      return texto === "" ? NaN : entrada.valueAsNumber;
    },
    escrever: v => { entrada.value = v === null ? "" : v; }};
}

function campoOpcoes(id, f, valor) {
  const ident = `mp-${id}-${contador}`;
  const seletor = criar("select", {id: ident});
  f.opcoes.forEach(([v, texto], i) => seletor.append(criar("option", {value: String(i), texto})));
  const indice = v => String(f.opcoes.findIndex(([x]) => x === v));
  seletor.value = indice(valor);
  const rotulo = criar("label", {for: ident, classe: "mp-rotulo"}, criar("span", {}, rico(f.nome), " ", criar("code", {texto: f.variavel})));
  return {no: criar("div", {classe: "mp-campo"}, rotulo, seletor), entrada: seletor,
    ler: () => f.opcoes[Number(seletor.value)][0], escrever: v => { seletor.value = indice(v); }};
}

const amostra = (cor, traco) => {
  const i = criar("i", {"aria-hidden": "true"});
  i.style.borderTopColor = cor;
  i.style.borderTopStyle = traco ? "dashed" : "solid";
  return i;
};

// Linhas da tabela de desempenho da seção 4.2 (e da 7.3, com restrições).
const LINHAS_TABELA = [
  ["erro_L_antes_T", "Erro de L antes do degrau de T", "m", 4],
  ["erro_T_antes_Ti", "Erro de T antes do degrau de T_i", "°C", 4],
  ["pico_T_apos_Ti", "Pico de |T − r| após T_i", "°C", 4],
  ["iae_T_apos_Ti", "IAE de T após T_i", "°C·min", 4],
  ["erro_T_fim", "Erro de T no fim do ensaio", "°C", 4],
  ["iae_T", "IAE de T no ensaio", "°C·min", 4],
  ["iae_L", "IAE de L no ensaio", "m·min", 4],
  ["Fi", "F_i mín – máx", "m³/min", 2],
  ["Fv", "F_v mín – máx", "kg/min", 2],
  ["dFi_max", "Maior |ΔF_i| por amostra", "m³/min", 3],
  ["dFv_max", "Maior |ΔF_v| por amostra", "kg/min", 3],
];

export function montarMpc(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  contador++;
  const raiz = criar("section", {classe: "mp-lab", "aria-label": "Laboratório de MPC no tanque aquecido"});
  const formulario = criar("form", {classe: "mp-controles", novalidate: ""});
  formulario.addEventListener("submit", evento => { evento.preventDefault(); atualizar(); });
  formulario.append(criar("h3", {texto: "Parâmetros do ensaio"}));
  const campos = {};
  for (const [titulo, ids] of GRUPOS) {
    const caixa = criar("fieldset", {classe: "mp-grupo"}, criar("legend", {texto: titulo}));
    for (const id of ids) {
      const f = PARAMETROS[id];
      campos[id] = f.opcoes ? campoOpcoes(id, f, PADRAO[id]) : campoNumerico(id, f, PADRAO[id]);
      campos[id].entrada.addEventListener(f.opcoes ? "change" : "input", agendar);
      caixa.append(campos[id].no);
    }
    formulario.append(caixa);
  }
  const restaurar = criar("button", {type: "button", classe: "mp-botao mp-neutro", texto: "Restaurar padrão"});
  const csv = criar("button", {type: "button", classe: "mp-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "mp-botao mp-neutro", texto: "Baixar JSON"});
  const aviso = criar("p", {classe: "mp-aviso", hidden: "", role: "alert"});
  formulario.append(criar("div", {classe: "mp-acoes"}, restaurar, csv, json), aviso);

  const legenda = criar("fieldset", {classe: "mp-legenda"}, criar("legend", {texto: "Curvas"}));
  const visiveis = new Set(VERSOES);
  for (const nome of VERSOES) {
    const marca = criar("input", {type: "checkbox", value: nome});
    marca.checked = true;
    legenda.append(criar("label", {}, marca, amostra(ESTILOS[nome].cor, ESTILOS[nome].traco), document.createTextNode(nome)));
    marca.addEventListener("change", () => {
      if (marca.checked) visiveis.add(nome); else visiveis.delete(nome);
      redesenhar();
    });
  }
  const fixaRef = criar("span", {classe: "mp-fixa"}, amostra(REFERENCIA.cor, REFERENCIA.traco), document.createTextNode("Referência (r)"));
  const fixaLim = criar("span", {classe: "mp-fixa"}, amostra(LIMITE.cor, LIMITE.traco), document.createTextNode("Limite"));
  legenda.append(fixaRef, fixaLim);
  const grafico = criar("div", {classe: "mp-grafico"});
  const leitura = criar("div", {classe: "mp-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const quadro = criar("figure", {classe: "mp-figura"}, legenda, criar("div", {classe: "mp-tela"}, grafico, leitura), nota);
  const tabela = criar("table", {}, criar("caption", {texto: "Desempenho das três versões (erro = referência − medida)"}));
  const cabeca = criar("tr"), corpo = criar("tbody");
  tabela.append(criar("thead", {}, cabeca), corpo);
  cabeca.append(criar("th", {scope: "col", texto: "Grandeza"}),
    ...VERSOES.map(v => criar("th", {scope: "col"}, amostra(ESTILOS[v].cor, ESTILOS[v].traco), document.createTextNode(v))));
  const estado = criar("p", {classe: "mp-estado", role: "status"});
  const projeto = criar("dl", {classe: "mp-projeto"});
  const experimente = criar("details", {classe: "mp-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Sem restrições, compare MPC e IMPC depois de 50 min. De onde vem o erro que sobra no MPC posicional, e por que ele cresce depois do degrau em Tᵢ?",
    "Deixe marcados só IMPC e MPC-FF e olhe os 80 min. Quanto a medição de Tᵢ no modelo de predição reduz o pico e o IAE de T?",
    "Troque a planta para o modelo linearizado. O erro do MPC posicional some? O que isso diz sobre o mismatch?",
    "Ligue as restrições e olhe F_v aos 50 min. Qual limite fica ativo e o que acontece com a acomodação de T?",
    "Com as restrições ligadas, baixe F_v máxima para 35 kg/min. A referência de 59,02 °C ainda é alcançável com L = 2,449 m?",
    "Aumente NC para 5 ou NP para 30. O que muda no transitório e no esforço das válvulas?",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  const resultados = criar("div", {classe: "mp-resultados"}, quadro,
    criar("div", {classe: "mp-tabela", role: "region", tabindex: "0", "aria-label": "Desempenho das três versões"}, tabela),
    estado, projeto, experimente);
  const rodape = criar("p", {classe: "mp-origem"});
  const c = DADOS.control, maior = obj => Math.max(...Object.values(obj).flat());
  rodape.append(document.createTextNode(`Planta: tanque aquecido de tanque.m (balanços de massa e de energia; o vapor entra com o coeficiente λ do estudo). O laboratório refaz as contas do notebook do MPC: estado estacionário e Jacobianas no ponto de operação, discretização com segurador de ordem zero, matrizes de predição de cada versão, U* = H⁻¹g sem restrições e, com restrições, o QP da seção 2.4 resolvido pelo método dual de Goldfarb e Idnani, o mesmo do quadprog; quando o QP não tem solução, a entrada anterior é mantida. A planta não linear é integrada por RK4 com 10 subpassos por amostra. As curvas são o cálculo "mão" do notebook, que reproduz os casos de referência gravados nele; no cenário padrão, a biblioteca python-control (${DADOS.versoes["python-control"]}) chega às mesmas trajetórias, com diferença máxima de ${formatar(maior(c.sem_restricoes) * 1e5, 1)} × 10⁻⁵ sem restrições e ${formatar(maior(c.com_restricoes) * 1e4, 1)} × 10⁻⁴ com os limites da seção 7.1.`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));
  raiz.append(criar("div", {classe: "mp-bancada"}, formulario, resultados), rodape);
  pai.append(raiz);

  let atual = null, desenho = null, temporizador = 0;
  function parametros() {
    const p = {};
    for (const [id, campo] of Object.entries(campos)) {
      const v = campo.ler();
      if (typeof v === "number" && !Number.isFinite(v))
        throw new RangeError(`${semSubscrito(PARAMETROS[id].nome)} (${PARAMETROS[id].variavel}): digite um número.`);
      p[id] = v;
    }
    return p;
  }
  function travarLimites() {
    const ligadas = campos.restricoes.ler();
    for (const [, ids] of GRUPOS.slice(-1)) for (const id of ids.slice(1)) campos[id].entrada.disabled = !ligadas;
  }
  function agendar() {
    travarLimites();
    clearTimeout(temporizador);
    estado.textContent = "Calculando…";
    temporizador = setTimeout(atualizar, 200);
  }
  function atualizar() {
    clearTimeout(temporizador);
    travarLimites();
    const inicio = performance.now();
    try {
      atual = calcular(parametros());
    } catch (erro) {
      if (!(erro instanceof RangeError)) throw erro;
      aviso.textContent = erro.message; aviso.hidden = false;
      estado.textContent = "Corrija o campo indicado para recalcular.";
      return;
    }
    atual.tempo_ms = performance.now() - inicio;
    preencher();
    redesenhar();
  }
  function preencher() {
    const r = atual, p = r.parametros, m = r.modelo;
    corpo.replaceChildren(...LINHAS_TABELA.map(([chave, nome, unidade, casas]) => criar("tr", {},
      criar("th", {scope: "row"}, rico(nome), criar("small", {texto: ` ${unidade}`})),
      ...VERSOES.map(v => {
        const q = r.resultados[v].metricas;
        const texto = chave === "Fi" || chave === "Fv"
          ? `${formatar(q[`${chave}_min`], casas)} – ${formatar(q[`${chave}_max`], casas)}` : formatar(q[chave], casas);
        return criar("td", {texto});
      }))));
    if (p.restricoes) corpo.append(...[["amostras_ativas", "Amostras com alguma restrição ativa"],
      ["amostras_inviaveis", "Amostras com QP inviável"]].map(([chave, nome]) => criar("tr", {}, criar("th", {scope: "row", texto: nome}),
      ...VERSOES.map(v => criar("td", {texto: String(r.resultados[v].metricas[chave])})))));
    const ff = r.controladores["MPC-FF"].K_ff;
    const pares = [
      ["Estado estacionário", `L = ${formatar(m.xs[0], 4)} m · T = ${formatar(m.xs[1], 4)} °C`],
      ["Polos de malha aberta", `${m.polos.map(([re]) => formatar(re, 4)).join(" · ")} 1/min`],
      ["Q · R", `diag(${formatar(r.Q[0], 0)}; ${formatar(r.Q[1], 0)}) · diag(${formatar(r.R[0], 4)}; ${formatar(r.R[1], 4)})`],
      ["Antecipação do MPC-FF", `ΔF_i = ${sinal(ff[0])}·ΔT_i · ΔF_v = ${sinal(ff[1])}·ΔT_i`],
      ["|λ| máx em malha fechada", VERSOES.map(v => `${v} ${formatar(r.controladores[v].raio, 3)}`).join(" · ")],
    ];
    if (p.restricoes) pares.push(["Desigualdades no QP", VERSOES.map(v => `${v} ${r.controladores[v].restricoes}`).join(" · ")]);
    pares.push(["Tempo de cálculo", `${formatar(r.tempo_ms, 0)} ms`]);
    projeto.replaceChildren(...pares.flatMap(([t, v]) => [criar("dt", {}, rico(t)), criar("dd", {}, rico(v))]));
    const avisos = [];
    for (const v of VERSOES) {
      const q = r.resultados[v];
      if (q.interrompido !== null)
        avisos.push(`${v}: a simulação parou em ${formatar(q.interrompido, 1)} min porque a planta saiu do domínio do modelo (nível ≤ 0 ou valores não finitos).`);
      if (r.controladores[v].raio >= 1) avisos.push(`${v}: a malha fechada com o próprio modelo de predição é instável (|λ| máx ≥ 1).`);
      if (q.metricas.amostras_inviaveis)
        avisos.push(`${v}: o QP não teve solução em ${q.metricas.amostras_inviaveis} amostras; nelas a entrada anterior foi mantida, como no notebook.`);
      if (!p.restricoes && (q.metricas.Fi_min < 0 || q.metricas.Fv_min < 0))
        avisos.push(`${v} pediu vazão negativa (sem restrições, o estudo não impõe limites de atuador).`);
    }
    aviso.textContent = avisos.join(" ");
    aviso.hidden = !avisos.length;
    const comparaveis = VERSOES.filter(v => r.resultados[v].metricas.pico_T_apos_Ti !== null);
    estado.textContent = comparaveis.length
      ? `Menor IAE de T após o degrau em Tᵢ neste ensaio: ${comparaveis.reduce((a, b) => (r.resultados[a].metricas.iae_T_apos_Ti <= r.resultados[b].metricas.iae_T_apos_Ti ? a : b))}.`
      : "O degrau em Tᵢ fica fora da duração do ensaio.";
    fixaLim.hidden = !p.restricoes;
    nota.textContent = `Degraus nas referências de L em ${formatar(p.t_L, 1)} min e de T em ${formatar(p.t_T, 1)} min; Tᵢ vai de ${formatar(p.Ti_ss, 1)} para ${formatar(p.Ti_degrau, 1)} °C em ${formatar(p.t_Ti, 1)} min (pontilhados verticais). ${p.planta === "linear" ? "Planta: modelo linearizado." : "Planta não linear."} ${p.restricoes ? "Com restrições: os limites próximos das curvas aparecem em preto tracejado." : "Sem restrições, como no estudo."} Passe o cursor sobre o gráfico para ler os valores.`;
  }
  function redesenhar() {
    if (!atual) return;
    desenho = desenhar(grafico, atual, visiveis);
    largura = grafico.clientWidth;
  }
  function ler(evento) {
    if (!desenho || !atual) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const {LARGURA, X, tf} = desenho;
    const x = (evento.clientX - caixa.left) * LARGURA / caixa.width;
    if (x < ESQ || x > LARGURA - DIR) { soltar(); return; }
    const cen = atual.cenario, TS = atual.parametros.TS;
    const k = Math.min(cen.t.length - 1, Math.max(0, Math.round((x - ESQ) / (LARGURA - ESQ - DIR) * tf / TS)));
    desenho.cursor.setAttribute("x1", X(cen.t[k])); desenho.cursor.setAttribute("x2", X(cen.t[k]));
    desenho.cursor.setAttribute("visibility", "visible");
    const linhas = [criar("b", {texto: `t = ${formatar(cen.t[k], 2)} min`})];
    for (const {painel} of desenho.faixas) for (const s of painel.series) {
      const ponto = s.pontos.find(([j]) => j === k) ?? s.pontos.at(-1);
      const bolinha = criar("i");
      bolinha.style.background = s.cor;
      linhas.push(criar("span", {}, bolinha, rico(`${painel.curto} · ${s.nome}: ${formatar(ponto[1], 4)}`)));
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("mp-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
  }
  function soltar() {
    leitura.hidden = true;
    desenho?.cursor.setAttribute("visibility", "hidden");
  }
  let largura = 0;
  new ResizeObserver(() => {
    if (!atual || Math.abs(grafico.clientWidth - largura) < 4) return;
    redesenhar();
  }).observe(grafico);
  grafico.addEventListener("pointermove", ler);
  grafico.addEventListener("pointerleave", soltar);
  restaurar.addEventListener("click", () => {
    for (const [id, campo] of Object.entries(campos)) campo.escrever(PADRAO[id]);
    atualizar();
  });
  csv.addEventListener("click", () => {
    if (!atual) return;
    const cen = atual.cenario;
    const cab = ["tempo (min)", "Ti (°C)", "r_L (m)", "r_T (°C)",
      ...VERSOES.flatMap(v => [`L ${v} (m)`, `T ${v} (°C)`, `Fi ${v} (m³/min)`, `Fv ${v} (kg/min)`])];
    const linhas = cen.t.map((t, k) => [t.toFixed(4), cen.d[k], cen.rL[k], cen.rT[k],
      ...VERSOES.flatMap(v => ["L", "T", "Fi", "Fv"].map(s => atual.resultados[v][s][k] ?? ""))].join(","));
    baixar("mpc-tanque-aquecido.csv", ["﻿", cab.map(c => `"${c}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!atual) return;
    const m = atual.modelo;
    const saida = {ensaio: "MPC, IMPC e MPC-FF · tanque aquecido", origem: DADOS.origem, parametros: atual.parametros,
      modelo: {xs: m.xs, A: m.A, B: m.B, Ad: m.Ad, Bd: m.Bd, Q: atual.Q, R: atual.R},
      controladores: atual.controladores,
      metricas: Object.fromEntries(VERSOES.map(v => [v, atual.resultados[v].metricas]))};
    baixar("mpc-tanque-aquecido.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  atualizar();
  return () => { clearTimeout(temporizador); raiz.remove(); };
}
