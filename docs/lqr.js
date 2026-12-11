// Laboratório do LQR no pêndulo invertido (Abati, 2020).
// Reproduz o notebook docs/downloads/notebooks/lqr.ipynb: linearização do modelo de Lagrange,
// LQR pela equação diferencial de Riccati (`lqr_mao`, RK4 no tempo reverso), comparação com a
// equação algébrica que `control.lqr` resolve, planta não linear × modelo linear e região de atração.
// Os casos de referência de lqr-dados.js foram calculados pelo próprio notebook e conferem esta página.
import {DADOS} from "./lqr-dados.js";

const campo = (nome, variavel, unidade, minimo, maximo, extra = {}) => ({nome, variavel, unidade, minimo, maximo, ...extra});
// Todas as entradas das células de parâmetros do notebook, na ordem em que aparecem.
export const PARAMETROS = {
  M_carro: campo("Massa da base (carro)", "M_carro", "kg", 1e-3, 100),
  m_haste: campo("Massa da haste", "m_haste", "kg", 1e-4, 100),
  l_cm: campo("Distância do pivô ao centro de massa da haste", "l_cm", "m", 1e-3, 10),
  g_grav: campo("Gravidade", "g_grav", "m/s²", 1e-3, 100),
  I_haste: campo("Momento de inércia da haste no centro de massa", "I_haste", "kg·m²", 0, 10),
  b_atrito: campo("Amortecimento viscoso da base", "b_atrito", "N·s/m", 0, 100),
  Q_xc: campo("Peso da posição do carro x_c", "Q[0, 0]", "", 0, 1e6),
  Q_vxc: campo("Peso da velocidade do carro ẋ_c", "Q[1, 1]", "", 0, 1e6),
  Q_theta: campo("Peso do ângulo θ", "Q[2, 2]", "", 0, 1e6),
  Q_vtheta: campo("Peso da velocidade angular dθ/dt", "Q[3, 3]", "", 0, 1e6),
  R: campo("Peso da força f", "R", "", 1e-6, 1e6, {positivo: true}),
  THETA0: campo("Ângulo inicial θ₀", "THETA0", "°", -89.9, 89.9),
  tf: campo("Duração", "tf", "s", .01, 60),
  DT: campo("Passo de integração (todas as simulações)", "DT", "s", 1e-4, .05, {positivo: true}),
  angulo_1: campo("Ângulo inicial 1", "ANGULOS[0]", "°", .1, 89.9),
  angulo_2: campo("Ângulo inicial 2", "ANGULOS[1]", "°", .1, 89.9),
  angulo_3: campo("Ângulo inicial 3", "ANGULOS[2]", "°", .1, 89.9),
  angulo_4: campo("Ângulo inicial 4", "ANGULOS[3]", "°", .1, 89.9),
  tf_angulos: campo("Duração", "tf", "s", .01, 60),
  varredura_inicio: campo("Primeiro ângulo", "np.arange", "°", .1, 89.9),
  varredura_fim: campo("Último ângulo", "np.arange", "°", .1, 89.9),
  varredura_passo: campo("Passo entre ângulos", "np.arange", "°", .1, 89.9),
  tf_varredura: campo("Duração", "tf", "s", .01, 60),
};
export const GRUPOS = [
  ["Planta · Tabela 1 do estudo (seção 3.1)", ["M_carro", "m_haste", "l_cm", "g_grav", "I_haste", "b_atrito"]],
  ["Pesos do LQR · Q = diag(…) e R (seção 4.1)", ["Q_xc", "Q_vxc", "Q_theta", "Q_vtheta", "R"]],
  ["Planta não linear com os dois ganhos (seção 4.3)", ["THETA0", "tf", "DT"]],
  ["Ângulos iniciais crescentes (seção 5.1)", ["angulo_1", "angulo_2", "angulo_3", "angulo_4", "tf_angulos"]],
  ["Varredura do ângulo inicial (seção 5.2)", ["varredura_inicio", "varredura_fim", "varredura_passo", "tf_varredura"]],
];
export const PADRAO = DADOS.padrao;
const MAXIMO_PASSOS = 200000, MAXIMO_VARREDURA = 3e6, EPS = 2.220446049250313e-16;

// ---------------------------------------------------------------- álgebra linear (matrizes como listas de linhas)
const zeros = (l, c) => Array.from({length: l}, () => new Array(c).fill(0));
const identidade = n => zeros(n, n).map((linha, i) => { linha[i] = 1; return linha; });
const transpor = M => M[0].map((_, j) => M.map(linha => linha[j]));
const multiplicar = (X, Y) => X.map(linha => Y[0].map((_, j) => linha.reduce((s, v, k) => s + v * Y[k][j], 0)));
const combinar = (X, Y, a = 1, b = 1) => X.map((linha, i) => linha.map((v, j) => a * v + b * Y[i][j]));
const frobenius = X => Math.sqrt(X.reduce((s, linha) => s + linha.reduce((t, v) => t + v * v, 0), 0));
const simetrizar = X => X.map((linha, i) => linha.map((v, j) => (v + X[j][i]) / 2));

function resolver(M, N) {
  // M X = N por eliminação de Gauss com pivotamento parcial.
  const n = M.length, A = M.map(l => [...l]), B = N.map(l => [...l]), c = B[0].length;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (!A[p][k]) throw new Error("matriz singular");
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

function logDeterminante(M) {
  const n = M.length, A = M.map(l => [...l]);
  let soma = 0;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    if (!A[p][k]) return -Infinity;
    [A[k], A[p]] = [A[p], A[k]];
    soma += Math.log(Math.abs(A[k][k]));
    for (let i = k + 1; i < n; i++) {
      const f = A[i][k] / A[k][k];
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
    }
  }
  return soma;
}

// Autovalores de uma matriz real: balanceamento, forma de Hessenberg e QR com deslocamento duplo
// (balanc, elmhes e hqr de Numerical Recipes, com índices de 1 a n).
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
function valoresSingulares(M) {
  let A = M.length >= M[0].length ? M.map(l => [...l]) : transpor(M);
  const m = A.length, n = A[0].length;
  for (let varredura = 0; varredura < 80; varredura++) {
    let girou = false;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      let alfa = 0, beta = 0, gama = 0;
      for (let i = 0; i < m; i++) { alfa += A[i][p] ** 2; beta += A[i][q] ** 2; gama += A[i][p] * A[i][q]; }
      if (Math.abs(gama) <= EPS * Math.sqrt(alfa * beta) || !gama) continue;
      girou = true;
      const zeta = (beta - alfa) / (2 * gama);
      const t = (zeta >= 0 ? 1 : -1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
      const c = 1 / Math.sqrt(1 + t * t), s = c * t;
      for (let i = 0; i < m; i++) {
        const ap = A[i][p], aq = A[i][q];
        A[i][p] = c * ap - s * aq; A[i][q] = s * ap + c * aq;
      }
    }
    if (!girou) break;
  }
  return Array.from({length: n}, (_, j) => Math.sqrt(A.reduce((s, l) => s + l[j] ** 2, 0))).sort((a, b) => b - a);
}
const norma2 = M => valoresSingulares(M)[0];
export function posto(M) {
  const s = valoresSingulares(M);
  return s.filter(v => v > s[0] * Math.max(M.length, M[0].length) * EPS).length;
}

// Autovalores e autovetores de matriz simétrica (Jacobi cíclico).
function simetricaAutos(S) {
  const n = S.length, A = S.map(l => [...l]), V = identidade(n);
  for (let varredura = 0; varredura < 100; varredura++) {
    let fora = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) fora += A[p][q] ** 2;
    if (fora < 1e-30 * (frobenius(A) ** 2 || 1)) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      if (!A[p][q]) continue;
      const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) {
        const akp = A[k][p], akq = A[k][q];
        A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < n; k++) {
        const apk = A[p][k], aqk = A[q][k];
        A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < n; k++) {
        const vkp = V[k][p], vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq;
      }
    }
  }
  return {w: A.map((l, i) => l[i]), V};
}

function raizPSD(M) {
  // Raiz quadrada simétrica de uma matriz semidefinida positiva: M = M½·M½.
  const {w, V} = simetricaAutos(simetrizar(M));
  const D = w.map(v => Math.sqrt(Math.max(v, 0)));
  return multiplicar(V.map(l => l.map((v, j) => v * D[j])), transpor(V));
}

export function matrizControlabilidade(A, B) {
  const blocos = [B];
  for (let i = 1; i < A.length; i++) blocos.push(multiplicar(A, blocos.at(-1)));
  return A.map((_, i) => blocos.flatMap(b => b[i]));
}

export function matrizObservabilidade(A, C) {
  const blocos = [C];
  for (let i = 1; i < A.length; i++) blocos.push(multiplicar(blocos.at(-1), A));
  return blocos.flat();
}

function modosInstaveisRuins(A, M, tipo) {
  // Teste PBH só para modos com Re(λ) ≥ 0: posto de [λI − A, B] ou [λI − A; C] em forma real.
  const n = A.length, ruins = [];
  for (const [re, im] of autovalores(A)) {
    if (re < -1e-9) continue;
    const Lr = A.map((l, i) => l.map((v, j) => (i === j ? re : 0) - v));
    const Li = A.map((l, i) => l.map((_, j) => (i === j ? im : 0)));
    const Mz = M.map(l => l.map(() => 0));
    let real;
    if (tipo === "B") {
      const Cr = Lr.map((l, i) => [...l, ...M[i]]), Ci = Li.map((l, i) => [...l, ...Mz[i]]);
      real = [...Cr.map((l, i) => [...l, ...Ci[i].map(v => -v)]), ...Ci.map((l, i) => [...l, ...Cr[i]])];
    } else {
      const Cr = [...Lr, ...M], Ci = [...Li, ...Mz];
      real = [...Cr.map((l, i) => [...l, ...Ci[i].map(v => -v)]), ...Ci.map((l, i) => [...l, ...Cr[i]])];
    }
    if (posto(real) < 2 * n) ruins.push([re, im]);
  }
  return ruins;
}

const listaModos = modos => modos.map(([re, im]) => `λ = ${complexo(re, im, 4)}`).join(", ");

function funcaoRiccati(A, B, Q, R) {
  const G = multiplicar(B, resolver(R, transpor(B)));  // B R⁻¹ Bᵀ
  const At = transpor(A);
  return {G, F: P => combinar(combinar(multiplicar(At, P), multiplicar(P, A)), combinar(multiplicar(multiplicar(P, G), P), Q, -1, 1))};
}

// LQR de horizonte infinito pela equação diferencial de Riccati, como `lqr_mao` do notebook:
// integra dP/dτ = F(P), P(0) = 0, por RK4 com passo automático até P ficar estacionária; K = R⁻¹BᵀP.
export function lqrMao(A, B, Q, R) {
  const n = A.length;
  const simetrica = M => M.every((l, i) => l.every((v, j) => Math.abs(v - M[j][i]) <= 1e-8 + 1e-5 * Math.abs(M[j][i])));
  if (!simetrica(Q) || Math.min(...simetricaAutos(Q).w) < -1e-12) throw new RangeError("Q precisa ser simétrica e semidefinida positiva");
  if (!simetrica(R) || Math.min(...simetricaAutos(R).w) <= 0) throw new RangeError("R precisa ser simétrica e definida positiva");
  const Qraiz = raizPSD(Q);
  const posto_c = posto(matrizControlabilidade(A, B)), posto_o = posto(matrizObservabilidade(A, Qraiz));
  const naoEstabilizaveis = posto_c < n ? modosInstaveisRuins(A, B, "B") : [];
  const naoDetectaveis = posto_o < n ? modosInstaveisRuins(A, Qraiz, "C") : [];
  if (naoEstabilizaveis.length)
    throw new RangeError(`modos instáveis que a entrada não alcança: ${listaModos(naoEstabilizaveis)}. Nenhum controlador estabiliza o sistema.`);
  if (naoDetectaveis.length)
    throw new RangeError(`modos instáveis que não aparecem no custo: ${listaModos(naoDetectaveis)}. Dê peso em Q aos estados desses modos.`);

  const {F, G} = funcaoRiccati(A, B, Q, R);
  const At = transpor(A), Bt = transpor(B);
  const hMax = .5 / (norma2(A) + Math.max(norma2(G), norma2(Q)));
  const ganho = P => resolver(R, multiplicar(Bt, P));
  let P = zeros(n, n), tau = 0, residuo = Infinity, passo = 0, melhor = Infinity, semMelhora = 0, convergiu = false;
  const hist_tau = [], hist_K = [], hist_res = [];
  for (; passo < 2000000; passo++) {
    const K = ganho(P), dP = F(P);
    residuo = frobenius(dP) / (frobenius(multiplicar(At, P)) + frobenius(multiplicar(P, A))
      + frobenius(multiplicar(multiplicar(P, G), P)) + frobenius(Q));
    hist_tau.push(tau); hist_K.push(K.flat()); hist_res.push(residuo);
    if (residuo < 1e-12) { convergiu = true; break; }
    if (residuo < .9 * melhor) { melhor = residuo; semMelhora = 0; } else semMelhora++;
    if (residuo < 1e-9 && semMelhora > 2000) { convergiu = true; break; }
    const rapidez = Math.max(...autovalores(combinar(A, multiplicar(B, K), 1, -1)).map(([re, im]) => Math.hypot(re, im)));
    const h = rapidez > 0 ? Math.min(hMax, .25 / rapidez) : hMax;
    const k1 = F(P), k2 = F(combinar(P, k1, 1, h / 2)), k3 = F(combinar(P, k2, 1, h / 2)), k4 = F(combinar(P, k3, 1, h));
    P = P.map((l, i) => l.map((v, j) => v + h / 6 * (((k1[i][j] + 2 * k2[i][j]) + 2 * k3[i][j]) + k4[i][j])));
    P = simetrizar(P);
    tau += h;
  }
  if (!convergiu) throw new RangeError(`a integração não convergiu (resíduo ${cientifico(residuo, 1)})`);
  const K = ganho(P);
  return {n, m: B[0].length, P, K, polos: autovalores(combinar(A, multiplicar(B, K), 1, -1)), posto_c, posto_o,
    passos: passo, tau, residuo, hist_tau, hist_K, hist_res};
}

// Equação algébrica de Riccati, a que `control.lqr` resolve, pela função sinal da matriz hamiltoniana
// (Roberts, 1971): sign(H) = W e [W12; W22 + I] P = −[W11 + I; W21].
export function lqrAlgebrica(A, B, Q, R) {
  const n = A.length, {G} = funcaoRiccati(A, B, Q, R), At = transpor(A);
  let Z = [...A.map((l, i) => [...l, ...G[i].map(v => -v)]), ...Q.map((l, i) => [...l.map(v => -v), ...At[i].map(v => -v)])];
  const I2 = identidade(2 * n);
  for (let it = 0, extra = 0; it < 100 && extra < 2; it++) {
    const inversa = resolver(Z, I2);
    const c = Math.exp(logDeterminante(Z) / (2 * n));
    const novo = Z.map((l, i) => l.map((v, j) => .5 * (v / c + c * inversa[i][j])));
    const variacao = frobenius(combinar(novo, Z, 1, -1)) / frobenius(novo);
    Z = novo;
    if (variacao < 1e-13 || extra) extra++;
  }
  const W = (i, j) => Z[i][j];
  const M = [], N = [];
  for (let i = 0; i < 2 * n; i++) {
    M.push(Array.from({length: n}, (_, j) => (i < n ? W(i, n + j) : W(i, n + j) + (i - n === j ? 1 : 0))));
    N.push(Array.from({length: n}, (_, j) => -(i < n ? W(i, j) + (i === j ? 1 : 0) : W(i, j))));
  }
  // Mínimos quadrados por Gram–Schmidt modificado com reortogonalização.
  const colunas = transpor(M), Qm = [], Rm = zeros(n, n);
  for (let j = 0; j < n; j++) {
    let v = [...colunas[j]];
    for (let volta = 0; volta < 2; volta++) for (let i = 0; i < j; i++) {
      const r = Qm[i].reduce((s, q, k) => s + q * v[k], 0);
      Rm[i][j] += r; v = v.map((x, k) => x - r * Qm[i][k]);
    }
    Rm[j][j] = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    Qm.push(v.map(x => x / Rm[j][j]));
  }
  const QtN = Qm.map(q => transpor(N).map(col => q.reduce((s, x, k) => s + x * col[k], 0)));
  const P = zeros(n, n);
  for (let j = 0; j < n; j++) for (let i = n - 1; i >= 0; i--) {
    let s = QtN[i][j];
    for (let k = i + 1; k < n; k++) s -= Rm[i][k] * P[k][j];
    P[i][j] = s / Rm[i][i];
  }
  const Ps = simetrizar(P), K = resolver(R, multiplicar(transpor(B), Ps));
  return {P: Ps, K, polos: autovalores(combinar(A, multiplicar(B, K), 1, -1))};
}

// ---------------------------------------------------------------- pêndulo invertido
export function linearizar(p) {
  // Jacobianos no equilíbrio com a haste em pé (seção 3.3); estados [x_c, ẋ_c, θ, dθ/dt], entrada f.
  const {M_carro: M, m_haste: m, l_cm: l, g_grav: g, I_haste: I, b_atrito: b} = p;
  const J = I + m * l * l, den = J * (M + m) - m * m * l * l;
  return {
    A: [[0, 1, 0, 0], [0, -J * b / den, -m * m * l * l * g / den, 0], [0, 0, 0, 1], [0, b * m * l / den, (M + m) * m * g * l / den, 0]],
    B: [[0], [J / den], [0], [-m * l / den]],
  };
}

export function plantaNaoLinear(p) {
  // Acelerações das Eqs. 42–43 do estudo, iguais às deduzidas por Lagrange no notebook.
  // A função grava ẋ em `saida` (vetor de 4 posições) para evitar alocações no laço de integração.
  const {M_carro: M, m_haste: m, l_cm: l, g_grav: g, I_haste: I, b_atrito: b} = p;
  const J = I + m * l * l, ml = m * l;
  return (x, f, saida = new Float64Array(4)) => {
    const xp = x[1], th = x[2], thp = x[3], s = Math.sin(th), c = Math.cos(th);
    const den = J * (M + m) - ml * ml * c * c;
    saida[0] = xp;
    saida[1] = (J * (f - b * xp + ml * thp * thp * s) - ml * ml * g * s * c) / den;
    saida[2] = thp;
    saida[3] = ((M + m) * ml * g * s + b * ml * xp * c - ml * ml * thp * thp * s * c - f * ml * c) / den;
    return saida;
  };
}

export function modeloLinear(A, B) {
  return (x, f, saida = new Float64Array(4)) => {
    for (let i = 0; i < 4; i++) saida[i] = A[i][0] * x[0] + A[i][1] * x[1] + A[i][2] * x[2] + A[i][3] * x[3] + B[i][0] * f;
    return saida;
  };
}

// Malha fechada ẋ = f(x, u) com u = −Kx, por RK4 de passo dt, como `simular` do notebook.
// Com `parar`, a trajetória é interrompida quando a haste passa da horizontal; depois disso, NaN.
export function simular(f, K, x0, tf, dt, parar = false) {
  const passos = Math.round(tf / dt), n = passos + 1;
  const t = new Float64Array(n), X = [0, 1, 2, 3].map(() => new Float64Array(n).fill(NaN)), U = new Float64Array(n).fill(NaN);
  for (let k = 0; k < n; k++) t[k] = k * dt;
  const [K0, K1, K2, K3] = K.flat ? K.flat() : K;
  const lei = x => -(K0 * x[0] + K1 * x[1] + K2 * x[2] + K3 * x[3]);
  const x = Float64Array.from(x0), xi = new Float64Array(4);
  const k1 = new Float64Array(4), k2 = new Float64Array(4), k3 = new Float64Array(4), k4 = new Float64Array(4);
  let parou = false;
  const guardar = k => { X[0][k] = x[0]; X[1][k] = x[1]; X[2][k] = x[2]; X[3][k] = x[3]; U[k] = lei(x); };
  guardar(0);
  const meio = dt / 2, sexto = dt / 6;
  for (let k = 0; k < passos; k++) {
    f(x, lei(x), k1);
    for (let i = 0; i < 4; i++) xi[i] = x[i] + meio * k1[i];
    f(xi, lei(xi), k2);
    for (let i = 0; i < 4; i++) xi[i] = x[i] + meio * k2[i];
    f(xi, lei(xi), k3);
    for (let i = 0; i < 4; i++) xi[i] = x[i] + dt * k3[i];
    f(xi, lei(xi), k4);
    for (let i = 0; i < 4; i++) x[i] = x[i] + sexto * (((k1[i] + 2 * k2[i]) + 2 * k3[i]) + k4[i]);
    if (parar && Math.abs(x[2]) > Math.PI / 2) { parou = true; break; }
    guardar(k + 1);
  }
  return {t, X, U, parou};
}

export function tempoAcomodacao(t, y, frac = .02) {
  // Critério de 2%: último instante em que |y| passa de 2% do seu pico (Infinity se não acomodou).
  let maximo = 0;
  for (const v of y) { if (Number.isNaN(v)) return NaN; maximo = Math.max(maximo, Math.abs(v)); }
  let ultimo = -1;
  for (let k = 0; k < y.length; k++) if (Math.abs(y[k]) > frac * maximo) ultimo = k;
  return ultimo < 0 ? 0 : ultimo >= t.length - 2 ? Infinity : t[ultimo];
}

const graus = r => r * 180 / Math.PI, radianos = g => g * Math.PI / 180;
const nanMax = v => { let m = -Infinity; for (const x of v) if (!Number.isNaN(x) && x > m) m = x; return m === -Infinity ? NaN : m; };
const nanMin = v => { let m = Infinity; for (const x of v) if (!Number.isNaN(x) && x < m) m = x; return m === Infinity ? NaN : m; };
const absMax = v => nanMax(Array.from(v, Math.abs));
const dominante = polos => polos.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a));

function conferir(p) {
  for (const [id, f] of Object.entries(PARAMETROS)) {
    const v = p[id];
    if (!Number.isFinite(v) || v < f.minimo - 1e-12 || v > f.maximo + 1e-12)
      throw new RangeError(`${f.nome} (${f.variavel}): use um valor entre ${geral(f.minimo)} e ${geral(f.maximo)}.`);
  }
  if (p.varredura_fim < p.varredura_inicio) throw new RangeError("Varredura: o último ângulo precisa ser maior ou igual ao primeiro.");
  const passos = Math.max(p.tf, p.tf_angulos, p.tf_varredura) / p.DT;
  if (passos > MAXIMO_PASSOS)
    throw new RangeError(`Cada simulação pediria ${Math.round(passos).toLocaleString("pt-BR")} passos. Aumente DT ou reduza a duração (limite de ${MAXIMO_PASSOS.toLocaleString("pt-BR")}).`);
  const angulos = Math.ceil((p.varredura_fim + p.varredura_passo / 2 - p.varredura_inicio) / p.varredura_passo);
  if (angulos > 2000 || 2 * angulos * p.tf_varredura / p.DT > MAXIMO_VARREDURA)
    throw new RangeError("A varredura pede passos demais para o navegador. Aumente o passo entre ângulos ou DT, ou reduza a duração da varredura.");
}

const estados = (X, U) => ({x: Array.from(X[0], v => 100 * v), xp: Array.from(X[1], v => 100 * v),
  th: Array.from(X[2], graus), thp: Array.from(X[3], graus), f: Array.from(U)});

// Todas as contas do notebook para um conjunto de parâmetros.
export function calcular(entrada) {
  const p = {...PADRAO, ...entrada};
  conferir(p);
  const {A, B} = linearizar(p);
  const C = DADOS.sensores;
  const resultado = {parametros: p, A, B, polos_malha_aberta: autovalores(A),
    posto_controlabilidade: posto(matrizControlabilidade(A, B)), posto_observabilidade_sensores: posto(matrizObservabilidade(A, C))};
  const Q = [[p.Q_xc, 0, 0, 0], [0, p.Q_vxc, 0, 0], [0, 0, p.Q_theta, 0], [0, 0, 0, p.Q_vtheta]], R = [[p.R]];
  let riccati;
  try {
    riccati = lqrMao(A, B, Q, R);
  } catch (erro) {
    if (erro instanceof RangeError) return {...resultado, erro: erro.message};
    throw erro;
  }
  const control = lqrAlgebrica(A, B, Q, R);
  const Kestudo = [DADOS.estudo.K];
  const fnl = plantaNaoLinear(p), flin = modeloLinear(A, B);
  const x0 = [0, 0, radianos(p.THETA0), 0];
  const sMao = simular(fnl, riccati.K, x0, p.tf, p.DT, true);
  const sCt = simular(fnl, control.K, x0, p.tf, p.DT, true);
  const sEst = simular(fnl, Kestudo, x0, p.tf, p.DT, true);
  const mao = estados(sMao.X, sMao.U), ct = estados(sCt.X, sCt.U);
  const resumo = {};
  for (const chave of Object.keys(mao)) {
    const y = mao[chave], z = ct[chave], t = sMao.t;
    const primeiroNaN = y.findIndex(Number.isNaN);
    let iMax = 0, iMin = 0;
    for (let k = 1; k < y.length; k++) { if (y[k] > y[iMax]) iMax = k; if (y[k] < y[iMin]) iMin = k; }
    if (primeiroNaN >= 0) iMax = iMin = primeiroNaN;
    let diferenca = 0;
    for (let k = 0; k < y.length; k++) diferenca = Math.max(diferenca, Math.abs(y[k] - z[k]));
    if (primeiroNaN >= 0 || z.some(Number.isNaN)) diferenca = NaN;
    resumo[chave] = {maximo: primeiroNaN >= 0 ? NaN : y[iMax], t_maximo: t[iMax], minimo: primeiroNaN >= 0 ? NaN : y[iMin],
      t_minimo: t[iMin], acomodacao: tempoAcomodacao(t, y), diferenca};
  }
  const naoLinear = {t: sMao.t, mao, ct, caiu: [sMao.parou, sCt.parou], resumo,
    acomodacao_K_estudo: [tempoAcomodacao(sEst.t, sEst.X[0]), tempoAcomodacao(sEst.t, sEst.X[2])]};

  const angulos = [p.angulo_1, p.angulo_2, p.angulo_3, p.angulo_4];
  const nl = [], lin = [];
  for (const a of angulos) {
    const x0a = [0, 0, radianos(a), 0];
    nl.push(simular(fnl, riccati.K, x0a, p.tf_angulos, p.DT, true));
    lin.push(simular(flin, riccati.K, x0a, p.tf_angulos, p.DT, false));
  }
  const linhas = angulos.map((a, i) => {
    const thn = nl[i].X[2], thl = lin[i].X[2];
    let erro = 0;
    for (let k = 0; k < thn.length; k++) if (!Number.isNaN(thn[k])) erro = Math.max(erro, Math.abs(thn[k] - thl[k]));
    return {angulo: a, caiu: nl[i].parou, erro_theta: graus(erro), erro_pct: 100 * erro / radianos(a),
      menor_theta_nl: graus(nanMin(thn)), menor_theta_lin: graus(nanMin(thl)),
      pico_x_nl: 100 * nanMax(nl[i].X[0]), pico_x_lin: 100 * nanMax(lin[i].X[0]),
      pico_v_nl: 100 * absMax(nl[i].X[1]), pico_v_lin: 100 * absMax(lin[i].X[1])};
  });
  const mismatch = {t: nl[0].t, angulos, linhas, nl: nl.map(s => estados(s.X, s.U)), lin: estados(lin[0].X, lin[0].U)};

  // Mesmos ângulos de np.arange(início, fim + passo/2, passo).
  const quantidade = Math.max(0, Math.ceil((p.varredura_fim + p.varredura_passo / 2 - p.varredura_inicio) / p.varredura_passo));
  const lista = Array.from({length: quantidade}, (_, i) => p.varredura_inicio + i * p.varredura_passo);
  const v = {angulos: lista, recupera: [], erro: [], pico_x_nl: [], pico_x_lin: [], pico_v_nl: [], pico_v_lin: [],
    acomodacao_nl: [], acomodacao_lin: []};
  for (const a of lista) {
    const x0a = [0, 0, radianos(a), 0];
    const sn = simular(fnl, riccati.K, x0a, p.tf_varredura, p.DT, true);
    const sl = simular(flin, riccati.K, x0a, p.tf_varredura, p.DT, false);
    const recupera = !sn.parou && Math.abs(sn.X[2].at(-1)) < radianos(1);
    let erro = 0;
    for (let k = 0; k < sn.t.length; k++) if (!Number.isNaN(sn.X[2][k])) erro = Math.max(erro, Math.abs(sn.X[2][k] - sl.X[2][k]));
    v.recupera.push(recupera);
    v.erro.push(recupera ? 100 * erro / radianos(a) : NaN);
    v.pico_x_nl.push(recupera ? 100 * absMax(sn.X[0]) : NaN);
    v.pico_x_lin.push(100 * absMax(sl.X[0]));
    v.pico_v_nl.push(recupera ? 100 * absMax(sn.X[1]) : NaN);
    v.pico_v_lin.push(100 * absMax(sl.X[1]));
    v.acomodacao_nl.push(recupera ? tempoAcomodacao(sn.t, sn.X[2]) : NaN);
    v.acomodacao_lin.push(tempoAcomodacao(sl.t, sl.X[2]));
  }
  const falha = v.recupera.indexOf(false);
  v.limite = falha < 0 ? lista.at(-1) : falha === 0 ? null : lista[falha - 1];
  return {...resultado, riccati, control, naoLinear, polos_K_estudo: autovalores(combinar(A, multiplicar(B, Kestudo), 1, -1)),
    mismatch, varredura: v};
}

// ---------------------------------------------------------------- formatação
const SOBRESCRITOS = {"-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹"};
export function formatar(v, casas = 3) {
  if (v === null || Number.isNaN(v)) return "—";
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
  const texto = v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas});
  return texto.replace("-", "−").replace(/^−(0,?0*)$/, "$1");
}
export function cientifico(v, casas = 1) {
  if (v === null || Number.isNaN(v)) return "—";
  if (!v) return "0";
  const [mantissa, expoente] = v.toExponential(casas).split("e");
  return `${mantissa.replace(".", ",").replace("-", "−")} × 10${String(Number(expoente)).replace(/[-0-9]/g, c => SOBRESCRITOS[c])}`;
}
export function geral(v) {
  if (v === null || Number.isNaN(v)) return "—";
  if (v && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6)) return cientifico(v, 3);
  return Number(v.toPrecision(6)).toLocaleString("pt-BR", {maximumFractionDigits: 6}).replace("-", "−");
}
export function complexo(re, im, casas = 4) {
  if (Math.abs(im) <= 1e-9) return formatar(re, casas);
  return `${formatar(re, casas)} ${im >= 0 ? "+" : "−"} ${formatar(Math.abs(im), casas)}j`;
}
function polosTexto(polos, casas = 4) {
  // Pares conjugados aparecem uma vez, com ±.
  const ordenados = [...polos].sort((a, b) => a[0] - b[0] || a[1] - b[1]), partes = [];
  for (let i = 0; i < ordenados.length; i++) {
    const [re, im] = ordenados[i];
    if (Math.abs(im) > 1e-9 && i + 1 < ordenados.length && Math.abs(ordenados[i + 1][0] - re) < 1e-9 * Math.max(1, Math.abs(re))
      && Math.abs(ordenados[i + 1][1] + im) < 1e-9 * Math.max(1, Math.abs(im))) {
      partes.push(`${formatar(re, casas)} ± ${formatar(Math.abs(im), casas)}j`); i++;
    } else partes.push(complexo(re, im, casas));
  }
  return partes.join(" · ");
}
const dominanteTexto = polos => {
  const [re, im] = dominante(polos);
  return Math.abs(im) > 1e-9 ? `${formatar(re, 4)} ± ${formatar(Math.abs(im), 4)}j` : formatar(re, 4);
};

// ---------------------------------------------------------------- página
const COR = {azul: "#0000ff", vermelho: "#ff0000", preto: "#000000", lima: "#00ff00", ciano: "#00ffff", cinza: "#999999"};
const TRACEJADO = "5.5 2.4", PONTILHADO = "1.5 2.5";
const CORES_ANGULOS = [COR.azul, COR.preto, COR.lima, COR.ciano];
const ABAS = {
  riccati: {rotulo: "Riccati diferencial", secao: "4.1"},
  planta: {rotulo: "Planta não linear", secao: "4.3"},
  angulos: {rotulo: "Ângulos crescentes", secao: "5.1"},
  varredura: {rotulo: "Varredura do ângulo", secao: "5.2"},
};
const NOMES_ESTADOS = ["x_c", "ẋ_c", "θ", "dθ/dt"];
const PAINEIS_ESTADOS = [
  {chave: "x", titulo: "posição do carro x_c", unidade: "cm", normalizada: "cm por grau de θ₀", curto: "x_c"},
  {chave: "xp", titulo: "velocidade do carro ẋ_c", unidade: "cm/s", normalizada: "cm/s por grau de θ₀", curto: "ẋ_c"},
  {chave: "th", titulo: "ângulo da haste θ", unidade: "graus", normalizada: "θ/θ₀", curto: "θ"},
  {chave: "thp", titulo: "velocidade angular da haste dθ/dt", unidade: "graus/s", normalizada: "1/s", curto: "dθ/dt"},
  {chave: "f", titulo: "força no carro f", unidade: "N", normalizada: "N por grau de θ₀", curto: "f", largo: true},
];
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

// "x_c" e "θ_{nl}" viram subscritos (HTML e SVG); o restante do texto fica como está.
// A velocidade angular aparece como dθ/dt: o ponto combinante (θ com U+0307) fica fora do lugar em muitas fontes.
const SUBSCRITO = /(_\{[^}]+\}|_[a-z0-9])/;
const subscrito = parte => (parte[1] === "{" ? parte.slice(2, -1) : parte[1]);
const semSubscrito = texto => String(texto).replace(/_\{([^}]+)\}|_([a-z0-9])/g, "$1$2");
function rico(texto) {
  const fragmento = criar("span");
  for (const parte of String(texto).split(SUBSCRITO)) {
    if (SUBSCRITO.test(parte) && parte[0] === "_") fragmento.append(criar("sub", {texto: subscrito(parte)}));
    else if (parte) fragmento.append(document.createTextNode(parte));
  }
  return fragmento;
}
const NS = "http://www.w3.org/2000/svg";
function svg(tag, atributos = {}, texto) {
  const no = document.createElementNS(NS, tag);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  if (texto !== undefined) {
    const tspan = (conteudo, atributos) => {
      const t = document.createElementNS(NS, "tspan");
      t.textContent = conteudo;
      for (const [chave, valor] of Object.entries(atributos)) t.setAttribute(chave, valor);
      return t;
    };
    for (const parte of String(texto).split(SUBSCRITO)) {
      if (SUBSCRITO.test(parte) && parte[0] === "_") no.append(tspan(subscrito(parte), {"baseline-shift": "sub", "font-size": "75%"}));
      else if (parte) no.append(document.createTextNode(parte));
    }
  }
  return no;
}

function baixar(nome, conteudo, tipo) {
  const endereco = URL.createObjectURL(new Blob(conteudo, {type: tipo}));
  const ancora = criar("a", {href: endereco, download: nome});
  document.body.append(ancora); ancora.click(); ancora.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

function escala(valores, log = false) {
  let min = Infinity, max = -Infinity;
  for (const v of valores) if (Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); }
  if (min === Infinity) return [-1, 1];
  if (max - min < 1e-12 * Math.max(1, Math.abs(max))) { const d = log ? .5 : Math.max(.05, Math.abs(max) * .05); min -= d; max += d; }
  const folga = (max - min) * .05;
  return [min - folga, max + folga];
}

function marcas(min, max, log = false) {
  if (log) {
    const lista = [], passo = Math.max(1, Math.ceil((max - min) / 5));
    for (let e = Math.ceil(min); e <= max + 1e-9; e += passo) lista.push(e);
    return {lista, rotulo: e => `10${String(e).replace(/[-0-9]/g, c => SOBRESCRITOS[c])}`};
  }
  const bruto = (max - min) / 4, potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * potencia).find(v => v >= bruto);
  const lista = [];
  for (let v = Math.ceil(min / passo) * passo; v <= max + 1e-12; v += passo) lista.push(Math.abs(v) < 1e-12 ? 0 : v);
  const casas = Math.max(0, -Math.floor(Math.log10(passo) + 1e-9) + (passo / potencia === 2.5 ? 1 : 0));
  return {lista, rotulo: v => v.toLocaleString("pt-BR", {minimumFractionDigits: casas, maximumFractionDigits: casas}).replace("-", "−")};
}

// Figura com vários painéis que compartilham o eixo x, como as do notebook (gridspec do matplotlib).
function desenharFigura(alvo, figura, visiveis) {
  const L = Math.max(300, Math.round(alvo.clientWidth || 760));
  const colunas = L < 560 ? 1 : figura.colunas;
  const partesTitulo = figura.titulo ? (L < 560 && figura.titulo.includes(": ") ? figura.titulo.replace(": ", ":\n").split("\n") : [figura.titulo]) : [];
  const ESQ = 60, DIR = 10, VAO = 22, TOPO = partesTitulo.length ? 14 + 16 * partesTitulo.length : 8, TITULO = 22, BASE = 22;
  const H = L < 560 ? 128 : figura.colunas === 3 ? 170 : 142;
  const largura = (L - (colunas - 1) * VAO) / colunas;
  const lugares = [];
  let linha = 0, coluna = 0;
  for (const painel of figura.paineis) {
    if (painel.largo && coluna) { linha++; coluna = 0; }
    lugares.push({linha, coluna, ocupa: painel.largo ? colunas : 1});
    coluna += painel.largo ? colunas : 1;
    if (coluna >= colunas) { linha++; coluna = 0; }
  }
  const linhas = linha + (coluna ? 1 : 0);
  const alturaLinha = TITULO + H + BASE;
  const altura = TOPO + linhas * alturaLinha + 18;
  const id = ++contador;
  const raiz = svg("svg", {viewBox: `0 0 ${L} ${altura}`, role: "img", "aria-label": figura.descricao || figura.titulo || "Figura"});
  partesTitulo.forEach((parte, i) => raiz.append(svg("text", {x: L / 2, y: 18 + 16 * i, "text-anchor": "middle", class: "lq-suptitulo"}, parte)));
  const x0 = figura.xmin ?? figura.x[0], x1 = figura.xmax ?? figura.x.at(-1);
  const quadros = [];
  figura.paineis.forEach((painel, i) => {
    const lugar = lugares[i];
    const esquerda = lugar.coluna * (largura + VAO) + ESQ;
    const pw = lugar.ocupa * largura + (lugar.ocupa - 1) * VAO - ESQ - DIR;
    const topo = TOPO + lugar.linha * alturaLinha + TITULO;
    const series = painel.series.filter(s => visiveis.has(s.nome));
    const transformar = v => (painel.log ? (v > 0 ? Math.log10(v) : NaN) : v);
    const todos = [...series.flatMap(s => Array.from(s.y, transformar)), ...(painel.referencias || []).filter(r => visiveis.has(r.serie)).map(r => transformar(r.y))];
    const [ymin, ymax] = escala(todos, painel.log);
    const X = v => esquerda + pw * (v - x0) / (x1 - x0 || 1);
    const Y = v => topo + H - (transformar(v) - ymin) / (ymax - ymin) * H;
    const grupo = svg("g", {class: "lq-painel"});
    const corte = `lq-corte-${id}-${i}`;
    grupo.append(svg("clipPath", {id: corte}, undefined));
    grupo.lastChild.append(svg("rect", {x: esquerda, y: topo, width: pw, height: H}));
    grupo.append(svg("rect", {x: esquerda, y: topo, width: pw, height: H, class: "lq-area"}));
    const my = marcas(ymin, ymax, painel.log);
    for (const v of my.lista) {
      const y = topo + H - (v - ymin) / (ymax - ymin) * H;
      grupo.append(svg("line", {x1: esquerda, x2: esquerda + pw, y1: y, y2: y, class: "lq-grade"}),
        svg("text", {x: esquerda - 6, y: y + 4, "text-anchor": "end", class: "lq-eixo"}, my.rotulo(v)));
    }
    const mx = marcas(x0, x1);
    for (const v of mx.lista) {
      grupo.append(svg("line", {x1: X(v), x2: X(v), y1: topo, y2: topo + H, class: "lq-grade"}),
        svg("text", {x: X(v), y: topo + H + 15, "text-anchor": "middle", class: "lq-eixo"}, mx.rotulo(v)));
    }
    const dentro = svg("g", {"clip-path": `url(#${corte})`});
    for (const r of painel.referencias || []) if (visiveis.has(r.serie))
      dentro.append(svg("line", {x1: esquerda, x2: esquerda + pw, y1: Y(r.y), y2: Y(r.y), stroke: COR.cinza, "stroke-width": 1, "stroke-dasharray": PONTILHADO}));
    for (const v of figura.verticais || [])
      dentro.append(svg("line", {x1: X(v.x), x2: X(v.x), y1: topo, y2: topo + H, stroke: COR.vermelho, "stroke-width": 1.4, "stroke-dasharray": TRACEJADO}));
    const salto = Math.max(1, Math.floor(figura.x.length / 1500));
    for (const s of [...series].sort((a, b) => (a.z || 2) - (b.z || 2))) {
      let trecho = [];
      const fechar = () => {
        if (trecho.length > 1) dentro.append(svg("polyline", {points: trecho.join(" "), fill: "none", stroke: s.cor,
          "stroke-width": s.largura || 1.5, "stroke-dasharray": s.traco || "none", "stroke-linejoin": "round"}));
        trecho = [];
      };
      for (let k = 0; k < figura.x.length; k += salto) {
        const y = Y(s.y[k]);
        if (Number.isFinite(y)) trecho.push(`${X(figura.x[k]).toFixed(1)},${y.toFixed(2)}`);
        else fechar();
        if (k + salto >= figura.x.length && k !== figura.x.length - 1) {
          const yf = Y(s.y[figura.x.length - 1]);
          if (Number.isFinite(yf)) trecho.push(`${X(figura.x.at(-1)).toFixed(1)},${yf.toFixed(2)}`);
        }
      }
      fechar();
    }
    grupo.append(dentro, svg("rect", {x: esquerda, y: topo, width: pw, height: H, class: "lq-moldura"}));
    for (const v of figura.verticais || []) {
      if (!v.rotulo) continue;
      // No canto superior esquerdo, onde as curvas da varredura ainda estão baixas.
      const xt = esquerda + 7, alto = topo + 15;
      const texto = svg("text", {x: xt, y: alto, "text-anchor": "start", class: "lq-nota"});
      v.rotulo.split("\n").forEach((parte, j) => {
        const linha = Object.assign(document.createElementNS(NS, "tspan"), {textContent: parte});
        linha.setAttribute("x", xt);
        if (j) linha.setAttribute("dy", "1.15em");
        texto.append(linha);
      });
      grupo.append(texto);
    }
    grupo.append(svg("text", {x: esquerda + pw / 2, y: topo - 7, "text-anchor": "middle", class: "lq-titulo-painel"}, painel.titulo));
    grupo.append(svg("text", {x: esquerda - 46, y: topo + H / 2, "text-anchor": "middle", class: "lq-eixo-nome",
      transform: `rotate(-90 ${esquerda - 46} ${topo + H / 2})`}, painel.unidade));
    const cursor = svg("line", {y1: topo, y2: topo + H, class: "lq-cursor", visibility: "hidden"});
    grupo.append(cursor);
    raiz.append(grupo);
    quadros.push({painel, series, cursor, X, esquerda, pw});
  });
  raiz.append(svg("text", {x: L / 2, y: altura - 4, "text-anchor": "middle", class: "lq-eixo-nome"}, figura.xnome));
  alvo.replaceChildren(raiz);
  return {raiz, L, quadros, figura};
}

function campoNumerico(id, f, valor) {
  const ident = `lq-${id}-${contador}`;
  const entrada = criar("input", {type: "number", id: ident, step: "any", inputmode: "decimal", min: f.minimo, max: f.maximo});
  entrada.value = valor;
  const rotulo = criar("label", {for: ident, classe: "lq-rotulo"},
    criar("span", {}, rico(f.nome), " ", criar("code", {texto: f.variavel})), criar("span", {classe: "lq-unidade", texto: f.unidade}));
  return {no: criar("div", {classe: "lq-campo"}, rotulo, entrada), entrada};
}

function tabela(titulo, classe = "") {
  const t = criar("table", {}, criar("caption", {texto: titulo}));
  const cabeca = criar("tr"), corpo = criar("tbody");
  t.append(criar("thead", {}, cabeca), corpo);
  const caixa = criar("div", {classe: `lq-tabela ${classe}`.trim(), role: "region", tabindex: "0", "aria-label": titulo}, t);
  return {caixa, legenda: t.querySelector("caption"),
    cabecalho: colunas => cabeca.replaceChildren(...colunas.map(c => criar("th", {scope: "col"}, ...(Array.isArray(c) ? [rico(c[0]), criar("small", {texto: c[1]})] : [rico(c)])))),
    linhas: linhas => corpo.replaceChildren(...linhas.map(l => criar("tr", {}, ...l.map((c, i) => {
      const celula = criar(i ? "td" : "th", i ? {} : {scope: "row"});
      if (c instanceof Node) celula.append(c); else celula.append(rico(c));
      return celula;
    }))))};
}

const amostra = (cor, traco) => {
  const i = criar("i", {"aria-hidden": "true"});
  i.style.borderTopColor = cor;
  i.style.borderTopStyle = traco ? (traco === PONTILHADO ? "dotted" : "dashed") : "solid";
  return i;
};

export function montarLqr(pai, {endereco_estudo, endereco_toolbox, endereco_notebook} = {}) {
  contador++;
  const raiz = criar("section", {classe: "lq-lab", "aria-label": "Laboratório de LQR no pêndulo invertido"});
  const formulario = criar("form", {classe: "lq-controles", novalidate: ""});
  formulario.addEventListener("submit", evento => { evento.preventDefault(); atualizar(); });
  const campos = {};
  formulario.append(criar("h3", {texto: "Parâmetros do ensaio"}));
  for (const [titulo, ids] of GRUPOS) {
    const caixa = criar("fieldset", {classe: "lq-grupo"}, criar("legend", {texto: titulo}));
    for (const id of ids) {
      campos[id] = campoNumerico(id, PARAMETROS[id], PADRAO[id]);
      campos[id].entrada.addEventListener("input", agendar);
      caixa.append(campos[id].no);
    }
    formulario.append(caixa);
  }
  const restaurar = criar("button", {type: "button", classe: "lq-botao lq-neutro", texto: "Restaurar padrão"});
  const csv = criar("button", {type: "button", classe: "lq-botao", texto: "Baixar CSV"});
  const json = criar("button", {type: "button", classe: "lq-botao lq-neutro", texto: "Baixar JSON"});
  const aviso = criar("p", {classe: "lq-aviso", hidden: "", role: "alert"});
  formulario.append(criar("div", {classe: "lq-acoes"}, restaurar, csv, json), aviso);

  const abas = criar("div", {classe: "lq-abas", role: "tablist", "aria-label": "Figuras do notebook"});
  const botoesAba = {};
  let abaAtual = "planta";
  for (const [chave, info] of Object.entries(ABAS)) {
    const b = criar("button", {type: "button", role: "tab", id: `lq-aba-${chave}-${contador}`, texto: `${info.rotulo} · ${info.secao}`});
    b.addEventListener("click", () => { abaAtual = chave; redesenhar(); });
    b.addEventListener("keydown", evento => {
      const chaves = Object.keys(ABAS), passo = {ArrowRight: 1, ArrowLeft: -1}[evento.key];
      if (!passo) return;
      evento.preventDefault();
      abaAtual = chaves[(chaves.indexOf(chave) + passo + chaves.length) % chaves.length];
      redesenhar(); botoesAba[abaAtual].focus();
    });
    botoesAba[chave] = b; abas.append(b);
  }
  const legenda = criar("fieldset", {classe: "lq-legenda"}, criar("legend", {texto: "Curvas"}));
  const grafico = criar("div", {classe: "lq-grafico"});
  const leitura = criar("div", {classe: "lq-leitura", hidden: "", "aria-hidden": "true"});
  const nota = criar("figcaption");
  const figura = criar("figure", {classe: "lq-figura", role: "tabpanel"}, legenda, criar("div", {classe: "lq-tela"}, grafico, leitura), nota);
  const tAba = tabela(""), tAba2 = tabela("");
  const estado = criar("p", {classe: "lq-estado", role: "status"});

  const tModelo = tabela("Linearização × matrizes impressas no estudo (Eqs. 35–36)");
  const matrizes = criar("div", {classe: "lq-matrizes"});
  const postos = criar("dl", {classe: "lq-projeto"});
  const tGanho = tabela("Ganho K (u = −Kx)"), tPolos = tabela("Polos de malha fechada eig(A − BK)", "lq-texto");
  const riccatiInfo = criar("dl", {classe: "lq-projeto"});
  const tEstudo = tabela("O comportamento bate com o estudo? (seção 4.4)", "lq-texto");
  const cartao = (titulo, ...filhos) => criar("section", {classe: "lq-cartao"}, criar("h4", {texto: titulo}), ...filhos);
  const projeto = criar("div", {classe: "lq-projeto-caixa"},
    cartao("Modelo linearizado e verificações (seções 3.3 e 3.4)", matrizes, tModelo.caixa, postos),
    cartao("Riccati diferencial × control.lqr (seções 4.1 e 4.2)", tGanho.caixa, tPolos.caixa, riccatiInfo),
    cartao("Comparação com o estudo de referência", tEstudo.caixa));

  const experimente = criar("details", {classe: "lq-experimente"}, criar("summary", {texto: "Experimente"}));
  const perguntas = criar("ol");
  for (const texto of [
    "Zere o peso da posição do carro, Q[0, 0]. Por que o LQR deixa de ter solução? Compare com as condições da seção 1 do notebook.",
    "Multiplique R por 10. O que acontece com a força inicial, com os polos e com a acomodação do carro?",
    "Na aba “Ângulos crescentes”, deixe marcados só o Modelo Linear e o maior ângulo. Quanto o carro anda e quão rápido vai além do previsto?",
    "Aumente o peso do ângulo, Q[2, 2], e veja a aba “Varredura do ângulo”. A região de atração muda?",
    "Mude a massa ou o comprimento da haste. As matrizes ainda batem com as do estudo? E o ganho publicado, ainda estabiliza a planta?",
    "Aumente o passo de integração DT. O ganho não muda, mas as simulações mudam a partir de que valor?",
  ]) perguntas.append(criar("li", {texto}));
  experimente.append(perguntas);
  const resultados = criar("div", {classe: "lq-resultados"}, abas, figura, tAba.caixa, tAba2.caixa, estado, projeto, experimente);
  const rodape = criar("p", {classe: "lq-origem"});
  rodape.append(document.createTextNode(`Planta: pêndulo invertido do estudo de ${DADOS.estudo.referencia} O laboratório refaz as contas do notebook do LQR: linearização do modelo de Lagrange, ganho pela equação diferencial de Riccati (RK4 no tempo reverso, passo automático), simulação por RK4 da planta não linear e do modelo linear. A curva “K LQR Control” usa a equação algébrica de Riccati, a mesma que control.lqr resolve, aqui pelo método da função sinal; nos casos de referência gravados pelo notebook (python-control ${DADOS.versoes["python-control"]}), os ganhos coincidem com os de control.lqr até 10⁻¹².`));
  for (const [texto, url] of [["Ler o estudo", endereco_estudo], ["Abrir o notebook", endereco_notebook], ["Guia da toolbox local", endereco_toolbox]])
    if (url) rodape.append(" ", criar("a", {href: url, texto}));
  raiz.append(criar("div", {classe: "lq-bancada"}, formulario, resultados), rodape);
  pai.append(raiz);

  const visiveis = {
    riccati: new Set(["K₁ (x_c)", "K₂ (ẋ_c)", "K₃ (θ)", "K₄ (dθ/dt)", "resíduo"]),
    planta: new Set(["K LQR Calculado", "K LQR Control"]),
    angulos: new Set(["Modelo Linear", "1", "2", "3", "4"]),
    varredura: new Set(["Planta Não Linear", "Modelo Linear", "erro"]),
  };
  let atual = null, desenho = null, temporizador = 0;

  function parametros() {
    const p = {};
    for (const [id, c] of Object.entries(campos)) {
      if (c.entrada.value.trim() === "" || !Number.isFinite(c.entrada.valueAsNumber))
        throw new RangeError(`${semSubscrito(PARAMETROS[id].nome)} (${PARAMETROS[id].variavel}): digite um número.`);
      p[id] = c.entrada.valueAsNumber;
    }
    return p;
  }
  function agendar() {
    clearTimeout(temporizador);
    estado.textContent = "Calculando…";
    temporizador = setTimeout(atualizar, 350);
  }
  function atualizar() {
    clearTimeout(temporizador);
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
    aviso.hidden = !atual.erro;
    aviso.textContent = atual.erro ? `lqr_mao interrompeu o projeto: ${atual.erro}` : "";
    preencherProjeto();
    redesenhar();
  }

  function preencherProjeto() {
    const r = atual, e = DADOS.estudo;
    const matriz = (nome, M) => criar("div", {classe: "lq-matriz"}, criar("span", {texto: nome}),
      criar("table", {}, criar("tbody", {}, ...M.map(l => criar("tr", {}, ...l.map(v => criar("td", {texto: formatar(v, 4)})))))));
    matrizes.replaceChildren(matriz("A =", r.A), matriz("Bᵀ =", [r.B.flat()]));
    const termos = [["A₂₂", r.A[1][1], e.A[5]], ["A₂₃", r.A[1][2], e.A[6]], ["A₄₂", r.A[3][1], e.A[13]],
      ["A₄₃", r.A[3][2], e.A[14]], ["B₂", r.B[1][0], e.B[1]], ["B₄", r.B[3][0], e.B[3]]];
    tModelo.cabecalho(["Termo", "Este laboratório", "Estudo", ["Diferença", "%"]]);
    tModelo.linhas(termos.map(([n, a, b]) => [n, formatar(a, 4), formatar(b, 4), formatar(100 * (a - b) / Math.abs(b), 2)]));
    const controlavel = r.posto_controlabilidade === 4, observavel = r.posto_observabilidade_sensores === 4;
    postos.replaceChildren(...[
      ["Polos de malha aberta", [...r.polos_malha_aberta].sort((a, b) => b[0] - a[0]).map(([re, im]) => complexo(re, im, 4)).join(" · ")],
      ["Polos de malha aberta no estudo", e.polos_malha_aberta.map(v => formatar(v, 4)).join(" · ")],
      ["Controlabilidade, posto [B, AB, A²B, A³B]", `${r.posto_controlabilidade} de 4 → ${controlavel ? "controlável" : "não controlável"}`],
      ["Observabilidade com os sensores x_c e θ, posto [C; CA; CA²; CA³]", `${r.posto_observabilidade_sensores} de 4 → ${observavel ? "observável" : "não observável"}`],
      ["Observabilidade de (A, Q½), exigida pelo LQR", r.riccati ? `posto ${r.riccati.posto_o} de 4${r.riccati.posto_o === 4 ? " → observável" : ", mas os modos instáveis aparecem no custo"}` : "ver aviso acima"],
    ].flatMap(([t, v]) => [criar("dt", {}, rico(t)), criar("dd", {texto: v})]));
    if (r.erro) {
      for (const t of [tGanho, tPolos, tEstudo]) { t.cabecalho([]); t.linhas([]); }
      riccatiInfo.replaceChildren();
      return;
    }
    const km = r.riccati.K.flat(), kc = r.control.K.flat();
    tGanho.cabecalho(["", ...NOMES_ESTADOS]);
    tGanho.linhas([
      ["Mão grossa (Riccati diferencial)", ...km.map(v => formatar(v, 6))],
      ["control (Riccati algébrica)", ...kc.map(v => formatar(v, 6))],
      ["Diferença", ...km.map((v, i) => cientifico(v - kc[i], 3))],
    ]);
    tPolos.cabecalho(["Ganho", "Polos"]);
    tPolos.linhas([["Mão grossa", polosTexto(r.riccati.polos)], ["control", polosTexto(r.control.polos)]]);
    const difK = Math.max(...km.map((v, i) => Math.abs(v - kc[i]))) / Math.max(...kc.map(Math.abs));
    const pc = r.control.P.flat(), difP = Math.max(...r.riccati.P.flat().map((v, i) => Math.abs(v - pc[i]))) / Math.max(...pc.map(Math.abs));
    riccatiInfo.replaceChildren(...[
      ["Integração da Riccati diferencial", `${r.riccati.passos.toLocaleString("pt-BR")} passos de RK4 até τ = ${formatar(r.riccati.tau, 3)} s`],
      ["Resíduo relativo final", cientifico(r.riccati.residuo, 1)],
      ["Maior diferença relativa", `K: ${cientifico(difK, 1)} · P: ${cientifico(difP, 1)}`],
    ].flatMap(([t, v]) => [criar("dt", {texto: t}), criar("dd", {texto: v})]));
    const maxA = Math.max(...termos.map(([, a, b]) => Math.abs(100 * (a - b) / b)));
    const ordenar = v => [...v].sort((a, b) => b - a);
    const nossos = ordenar(r.polos_malha_aberta.map(z => z[0])), deles = ordenar(e.polos_malha_aberta);
    const polosBatem = nossos.every((v, i) => Math.abs(v - deles[i]) <= .01 * Math.max(1, Math.abs(deles[i])));
    const difKestudo = Math.max(...km.map((v, i) => Math.abs(v - e.K[i]) / Math.abs(e.K[i])));
    const dEst = dominante(r.polos_K_estudo), dNos = dominante(r.riccati.polos);
    const polosDominantes = Math.hypot(dEst[0] - dNos[0], Math.abs(dEst[1]) - Math.abs(dNos[1])) <= .05 * Math.hypot(...dNos);
    const nl = r.naoLinear, ts = Math.max(nl.resumo.x.acomodacao, nl.resumo.th.acomodacao), tsE = Math.max(...nl.acomodacao_K_estudo);
    const s = v => (Number.isFinite(v) ? `${formatar(v, 1)} s` : Number.isNaN(v) ? "a haste cai" : "não acomoda");
    tEstudo.cabecalho(["Item", "Estudo de referência", "Este laboratório", "Bate?"]);
    tEstudo.linhas([
      ["Matrizes A e B (Eqs. 35–36)", "impressas no estudo", `diferença máxima de ${formatar(maxA, 2)}%`, maxA <= 1 ? "sim" : "não"],
      ["Polos de malha aberta", e.polos_malha_aberta.map(v => formatar(v, 4)).join(" · "), nossos.map(v => formatar(v, 4)).join(" · "), polosBatem ? "sim" : "não"],
      ["Controlabilidade e observabilidade (sensores x_c e θ)", "posto completo", `posto ${r.posto_controlabilidade} e ${r.posto_observabilidade_sensores} de 4`, controlavel && observavel ? "sim" : "não"],
      ["Ganho K", `${e.K.map(v => formatar(v, 4)).join(" · ")} (LQR discreto)`, `${km.map(v => formatar(v, 4)).join(" · ")} (LQR contínuo)`,
        difKestudo <= .15 ? `≈ (até ${formatar(100 * difKestudo, 0)}% de diferença, esperado)` : `não (até ${formatar(100 * difKestudo, 0)}% de diferença)`],
      ["Polo dominante de malha fechada", `${dominanteTexto(r.polos_K_estudo)} (ganho publicado neste modelo)`, dominanteTexto(r.riccati.polos), polosDominantes ? "sim" : "não"],
      ["Acomodação após perturbação", `≈ ${formatar(e.acomodacao_experimento, 0)} s (experimento, empurrão na ponta da haste)`,
        `${s(ts)} com o K deste laboratório; ${s(tsE)} com o K publicado (simulação, θ₀ = ${geral(r.parametros.THETA0)}°)`,
        Number.isFinite(ts) && ts >= e.acomodacao_experimento / 2 && ts <= 2 * e.acomodacao_experimento ? "mesma ordem" : "não"],
      ["Efeito da não linearidade", "apontado como causa das diferenças entre simulação e experimento",
        r.varredura.limite === null ? "a planta real cai em todos os ângulos da varredura" : `o erro do modelo linear cresce com o ângulo; a planta real cai acima de ${geral(r.varredura.limite)}° (seção 5.2)`, "sim"],
    ]);
  }

  function montarLegenda(series) {
    legenda.replaceChildren(criar("legend", {texto: "Curvas"}));
    for (const s of series) {
      const marca = criar("input", {type: "checkbox", value: s.nome});
      marca.checked = visiveis[abaAtual].has(s.nome);
      marca.addEventListener("change", () => {
        if (marca.checked) visiveis[abaAtual].add(s.nome); else visiveis[abaAtual].delete(s.nome);
        desenhar();
      });
      legenda.append(criar("label", {}, marca, amostra(s.cor, s.traco), rico(s.rotulo || s.nome)));
    }
  }

  function figuraDaAba() {
    const r = atual, p = r.parametros;
    if (abaAtual === "riccati") {
      const rq = r.riccati, cores = [COR.azul, COR.vermelho, COR.preto, COR.lima];
      const nomes = ["K₁ (x_c)", "K₂ (ẋ_c)", "K₃ (θ)", "K₄ (dθ/dt)"];
      const series = nomes.map((nome, i) => ({nome, y: rq.hist_K.map(k => k[i]), cor: cores[i]}));
      return {
        x: rq.hist_tau, xnome: "tempo reverso τ = T − t (horizonte restante) [s]", colunas: 2,
        legenda: [...series, {nome: "resíduo", rotulo: "resíduo da Riccati", cor: COR.azul}],
        paineis: [
          {titulo: "Ganho do Horizonte Finito", unidade: "K(τ) = R⁻¹BᵀP(τ)", series,
            referencias: rq.K.flat().map((y, i) => ({y, serie: nomes[i]}))},
          {titulo: "resíduo da Riccati: quanto P ainda muda", unidade: "‖F(P)‖ relativo", log: true,
            series: [{nome: "resíduo", y: rq.hist_res, cor: COR.azul}]},
        ],
        nota: "Linhas cinza pontilhadas: valor final de cada ganho. Em τ = 0 (fim do horizonte) o ganho é zero; ele cresce com o horizonte restante e para de mudar quando o resíduo de F(P) cai abaixo de 10⁻¹²: é o ganho do LQR de horizonte infinito.",
      };
    }
    if (abaAtual === "planta") {
      const nl = r.naoLinear;
      const series = PAINEIS_ESTADOS.map(q => [
        {nome: "K LQR Calculado", y: nl.mao[q.chave], cor: COR.azul},
        {nome: "K LQR Control", y: nl.ct[q.chave], cor: COR.vermelho, traco: TRACEJADO},
      ]);
      return {
        titulo: `Planta não linear: K LQR Calculado X K LQR Control, θ₀ = ${geral(p.THETA0)}°`, x: nl.t, xnome: "tempo [s]", colunas: 2,
        legenda: series[0],
        paineis: PAINEIS_ESTADOS.map((q, i) => ({titulo: q.titulo, curto: q.curto, unidade: q.unidade, largo: q.largo, series: series[i]})),
        nota: `Os dois ganhos aplicados à planta não linear (Eqs. 42–43), partindo da haste inclinada ${geral(p.THETA0)}°. As curvas se sobrepõem: a maior diferença está na última coluna da tabela.${nl.caiu[0] ? " A haste passou da horizontal e a simulação foi interrompida." : ""}`,
      };
    }
    if (abaAtual === "angulos") {
      const m = r.mismatch;
      const lista = [{nome: "Modelo Linear", cor: COR.vermelho, traco: TRACEJADO, z: 5, escala: m.angulos[0], dados: m.lin},
        ...m.angulos.map((a, i) => ({nome: String(i + 1), rotulo: `Planta Não Linear, θ₀ = ${geral(a)}°`, cor: CORES_ANGULOS[i], escala: a, dados: m.nl[i]}))];
      return {
        titulo: "Respostas divididas pelo ângulo inicial", x: m.t, xnome: "tempo [s]", colunas: 2,
        legenda: lista,
        paineis: PAINEIS_ESTADOS.map(q => ({titulo: `${q.titulo} dividido por θ₀`, curto: q.curto, unidade: q.normalizada, largo: q.largo,
          series: lista.map(s => ({...s, y: s.dados[q.chave].map(v => v / s.escala)}))})),
        nota: "No modelo linear, a resposta é proporcional à condição inicial: dividida por θ₀, é a mesma curva para qualquer ângulo (vermelha tracejada). Na planta não linear, todo afastamento dessa curva é efeito da não linearidade. Marque qualquer combinação de curvas.",
      };
    }
    const v = r.varredura;
    const limite = v.limite === null ? [] : [{x: v.limite, rotulo: `a planta real cai\nacima de ${geral(v.limite)}°`}];
    const nl = {nome: "Planta Não Linear", cor: COR.azul}, lin = {nome: "Modelo Linear", cor: COR.preto};
    return {
      x: v.angulos, xnome: "ângulo inicial θ₀ [graus]", colunas: 3, verticais: limite,
      legenda: [nl, lin, {nome: "erro", rotulo: "Erro do modelo linear", cor: COR.azul}],
      paineis: [
        {titulo: "erro do modelo linear durante a resposta", unidade: "maior |θ_{nl} − θ_{lin}| [% de θ₀]", series: [{nome: "erro", y: v.erro, cor: COR.azul}]},
        {titulo: "quanto o carro precisa andar", unidade: "deslocamento máximo do carro [cm]",
          series: [{...nl, y: v.pico_x_nl}, {...lin, y: v.pico_x_lin}]},
        {titulo: "quão rápido o carro precisa ir", unidade: "velocidade máxima do carro [cm/s]",
          series: [{...nl, y: v.pico_v_nl}, {...lin, y: v.pico_v_lin}]},
      ],
      nota: v.limite === null ? "A planta real cai já no primeiro ângulo da varredura." :
        `O modelo linear prevê recuperação para todos os ângulos da varredura; a planta real, só até ${geral(v.limite)}° (linha vermelha tracejada). Acima disso, a haste cai.`,
    };
  }

  function preencherTabelasDaAba() {
    const r = atual, p = r.parametros;
    tAba2.caixa.hidden = true;
    if (abaAtual === "riccati") {
      const rq = r.riccati, linhas = [];
      for (const alvo of [.1, .5, 1, 2]) {
        let k = 0;
        rq.hist_tau.forEach((tau, i) => { if (Math.abs(tau - alvo) < Math.abs(rq.hist_tau[k] - alvo)) k = i; });
        linhas.push([`τ = ${formatar(rq.hist_tau[k], 2)} s`, ...rq.hist_K[k].map(v => formatar(v, 3))]);
      }
      linhas.push([`τ = ${formatar(rq.tau, 2)} s (estacionário)`, ...rq.K.flat().map(v => formatar(v, 3))]);
      tAba.legenda.textContent = "Ganho K(τ) no horizonte finito";
      tAba.cabecalho(["Horizonte restante", ...["K₁ (x_c)", "K₂ (ẋ_c)", "K₃ (θ)", "K₄ (dθ/dt)"]]);
      tAba.linhas(linhas);
    } else if (abaAtual === "planta") {
      const nomes = {x: "posição do carro x_c [cm]", xp: "velocidade do carro ẋ_c [cm/s]", th: "ângulo da haste θ [graus]",
        thp: "velocidade angular dθ/dt [graus/s]", f: "força f [N]"};
      tAba.legenda.textContent = "Resumo de cada variável (ganho feito à mão; a última coluna compara com o ganho da biblioteca)";
      tAba.cabecalho(["Variável", "Máximo", ["em t", "s"], "Mínimo", ["em t", "s"], ["Acomodação 2%", "s"], "Maior diferença mão × control"]);
      tAba.linhas(Object.entries(r.naoLinear.resumo).map(([k, m]) => [nomes[k], formatar(m.maximo, 2), formatar(m.t_maximo, 2),
        formatar(m.minimo, 2), formatar(m.t_minimo, 2), formatar(m.acomodacao, 2), cientifico(m.diferenca, 1)]));
    } else if (abaAtual === "angulos") {
      tAba.legenda.textContent = "Planta não linear × modelo linear para cada ângulo inicial";
      tAba.cabecalho([["θ₀", "°"], "Caiu?", ["Maior |θ_{nl} − θ_{lin}|", "°"], ["em % de θ₀", "%"], ["Menor θ, não linear", "°"],
        ["Menor θ, linear", "°"], ["Pico x_c, não linear", "cm"], ["Pico x_c, linear", "cm"], ["Pico |ẋ_c|, não linear", "cm/s"], ["Pico |ẋ_c|, linear", "cm/s"]]);
      tAba.linhas(r.mismatch.linhas.map(l => [geral(l.angulo), l.caiu ? "sim" : "não", formatar(l.erro_theta, 1), formatar(l.erro_pct, 1),
        formatar(l.menor_theta_nl, 1), formatar(l.menor_theta_lin, 1), formatar(l.pico_x_nl, 1), formatar(l.pico_x_lin, 1),
        formatar(l.pico_v_nl, 1), formatar(l.pico_v_lin, 1)]));
      tAba2.caixa.hidden = false;
      tAba2.legenda.textContent = "Tamanho das aproximações do modelo linear (sen θ ≈ θ, cos θ ≈ 1)";
      tAba2.cabecalho([["θ", "°"], "sen θ / θ", "cos θ", ["Efeito do carro sobre a haste em relação ao modelo linear", "%"]]);
      tAba2.linhas(r.mismatch.angulos.map(a => { const t = radianos(a); return [geral(a), formatar(Math.sin(t) / t, 3), formatar(Math.cos(t), 3), formatar(100 * Math.cos(t), 0)]; }));
    } else {
      const v = r.varredura, pontos = [5, 10, 20, 30, 40, 50, ...(v.limite === null ? [] : [v.limite, v.limite + p.varredura_passo])];
      tAba.legenda.textContent = "Pontos da varredura";
      tAba.cabecalho([["θ₀", "°"], "A planta real recupera?", ["Erro máx. em θ", "% de θ₀"], ["Pico x_c, não linear", "cm"], ["Pico x_c, linear", "cm"],
        ["Pico |ẋ_c|, não linear", "cm/s"], ["Pico |ẋ_c|, linear", "cm/s"], ["Acomodação θ 2%, não linear", "s"], ["Acomodação θ 2%, linear", "s"]]);
      tAba.linhas(pontos.map(a => {
        let i = 0;
        v.angulos.forEach((b, j) => { if (Math.abs(b - a) < Math.abs(v.angulos[i] - a)) i = j; });
        return [geral(v.angulos[i]), v.recupera[i] ? "sim" : "não (cai)", formatar(v.erro[i], 1), formatar(v.pico_x_nl[i], 1), formatar(v.pico_x_lin[i], 1),
          formatar(v.pico_v_nl[i], 1), formatar(v.pico_v_lin[i], 1), formatar(v.acomodacao_nl[i], 1), formatar(v.acomodacao_lin[i], 1)];
      }).filter((l, i, todas) => todas.findIndex(o => o[0] === l[0]) === i));
    }
  }

  let figuraAtual = null;
  function redesenhar() {
    for (const [chave, b] of Object.entries(botoesAba)) {
      b.setAttribute("aria-selected", String(chave === abaAtual));
      b.tabIndex = chave === abaAtual ? 0 : -1;
    }
    figura.setAttribute("aria-labelledby", botoesAba[abaAtual].id);
    if (!atual || atual.erro) {
      grafico.replaceChildren(); legenda.replaceChildren(); nota.textContent = ""; desenho = null;
      tAba.caixa.hidden = tAba2.caixa.hidden = true;
      estado.textContent = atual?.erro ? "Sem ganho, não há simulação. Ajuste os pesos e o laboratório recalcula." : "";
      return;
    }
    tAba.caixa.hidden = false;
    figuraAtual = figuraDaAba();
    montarLegenda(figuraAtual.legenda);
    nota.textContent = figuraAtual.nota;
    preencherTabelasDaAba();
    desenhar();
    const r = atual;
    estado.textContent = `Ganho pela Riccati diferencial em ${r.riccati.passos.toLocaleString("pt-BR")} passos de RK4; `
      + (r.varredura.limite === null ? "a planta real cai em toda a varredura. " : `a planta real recupera até ${geral(r.varredura.limite)}°. `)
      + `Cálculo completo em ${formatar(r.tempo_ms / 1000, 2)} s.`;
  }
  function desenhar() {
    if (!figuraAtual) return;
    desenho = desenharFigura(grafico, figuraAtual, visiveis[abaAtual]);
    soltar();
  }

  function ler(evento) {
    if (!desenho) return;
    const caixa = desenho.raiz.getBoundingClientRect();
    const px = (evento.clientX - caixa.left) * desenho.L / caixa.width;
    const quadro = desenho.quadros.find(q => px >= q.esquerda && px <= q.esquerda + q.pw);
    if (!quadro) { soltar(); return; }
    const f = desenho.figura, x0 = f.xmin ?? f.x[0], x1 = f.xmax ?? f.x.at(-1);
    const alvo = x0 + (px - quadro.esquerda) / quadro.pw * (x1 - x0);
    let lo = 0, hi = f.x.length - 1;
    while (hi - lo > 1) { const meio = (lo + hi) >> 1; if (f.x[meio] < alvo) lo = meio; else hi = meio; }
    const k = Math.abs(f.x[hi] - alvo) < Math.abs(f.x[lo] - alvo) ? hi : lo;
    const nomeX = abaAtual === "riccati" ? "τ" : abaAtual === "varredura" ? "θ₀" : "t";
    const unidadeX = abaAtual === "varredura" ? "°" : " s";
    const linhas = [criar("b", {texto: `${nomeX} = ${formatar(f.x[k], abaAtual === "varredura" ? 1 : 3)}${unidadeX}`})];
    for (const q of desenho.quadros) {
      q.cursor.setAttribute("x1", q.X(f.x[k])); q.cursor.setAttribute("x2", q.X(f.x[k])); q.cursor.setAttribute("visibility", "visible");
      if (!q.series.length) continue;
      const linha = criar("span", {}, rico(`${q.painel.curto || q.painel.titulo}: `));
      q.series.forEach((s, i) => {
        const bola = criar("i"); bola.style.background = s.cor;
        linha.append(...(i ? [" "] : []), bola, q.painel.log ? cientifico(s.y[k], 1) : formatar(s.y[k], 3));
      });
      linhas.push(linha);
    }
    leitura.replaceChildren(...linhas);
    leitura.hidden = false;
    leitura.classList.toggle("lq-esquerda", (evento.clientX - caixa.left) / caixa.width > .55);
  }
  function soltar() {
    leitura.hidden = true;
    for (const q of desenho?.quadros || []) q.cursor.setAttribute("visibility", "hidden");
  }
  let largura = 0;
  new ResizeObserver(() => {
    if (!figuraAtual || Math.abs(grafico.clientWidth - largura) < 4) return;
    largura = grafico.clientWidth;
    desenhar();
  }).observe(grafico);
  grafico.addEventListener("pointermove", ler);
  grafico.addEventListener("pointerleave", soltar);
  restaurar.addEventListener("click", () => {
    for (const [id, c] of Object.entries(campos)) c.entrada.value = PADRAO[id];
    atualizar();
  });
  csv.addEventListener("click", () => {
    if (!atual || atual.erro || !figuraAtual) return;
    const f = figuraAtual, cab = [abaAtual === "riccati" ? "tau (s)" : abaAtual === "varredura" ? "theta0 (graus)" : "tempo (s)"];
    const colunas = [];
    for (const q of f.paineis) for (const s of q.series) {
      cab.push(`${semSubscrito(q.titulo)} · ${semSubscrito(s.rotulo || s.nome)} (${q.unidade})`);
      colunas.push(s.y);
    }
    const linhas = Array.from(f.x, (x, k) => [x, ...colunas.map(c => (Number.isFinite(c[k]) ? c[k] : ""))].join(","));
    baixar(`lqr-${abaAtual}.csv`, ["﻿", cab.map(c => `"${c.replaceAll('"', "'")}"`).join(","), "\r\n", linhas.join("\r\n"), "\r\n"], "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (!atual) return;
    const r = atual, limpar = v => (Number.isFinite(v) ? v : null);
    const saida = {ensaio: "LQR no pêndulo invertido · Abati (2020)", origem: DADOS.origem, parametros: r.parametros,
      A: r.A, B: r.B, polos_malha_aberta: r.polos_malha_aberta,
      posto_controlabilidade: r.posto_controlabilidade, posto_observabilidade_sensores: r.posto_observabilidade_sensores};
    if (r.erro) saida.erro = r.erro;
    else Object.assign(saida, {
      riccati_diferencial: {K: r.riccati.K, P: r.riccati.P, polos: r.riccati.polos, passos: r.riccati.passos, tau: r.riccati.tau, residuo: r.riccati.residuo},
      riccati_algebrica: {K: r.control.K, P: r.control.P, polos: r.control.polos},
      planta_nao_linear: Object.fromEntries(Object.entries(r.naoLinear.resumo).map(([k, m]) => [k, Object.fromEntries(Object.entries(m).map(([a, b]) => [a, limpar(b)]))])),
      angulos: r.mismatch.linhas.map(l => Object.fromEntries(Object.entries(l).map(([a, b]) => [a, typeof b === "number" ? limpar(b) : b]))),
      regiao_de_atracao: {limite: r.varredura.limite, angulos: r.varredura.angulos, recupera: r.varredura.recupera},
    });
    baixar("lqr.json", [JSON.stringify(saida, null, 2)], "application/json");
  });
  atualizar();
  return () => { clearTimeout(temporizador); raiz.remove(); };
}
