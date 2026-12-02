export const passo = 0.05; // min
export const duracao = 30; // min
export const instanteMudanca = 4; // min

export const cenarios = {
  referencia: { alvo: 0.70, carga: 0, limite: 1 },
  vazao: { alvo: 0.50, carga: 0.055, limite: 1 },
  limite: { alvo: 0.85, carga: 0, limite: 0.45 },
};

const alturaInicial = 0.50; // m
const area = 1; // m²
const entradaMaxima = 0.32; // m³/min
const coeficienteSaida = 0.17; // m^(5/2)/min
const aberturaInicial = coeficienteSaida * Math.sqrt(alturaInicial) / entradaMaxima;
const kp = 2.6;
const ki = 0.8;
const limitar = (valor, baixo, alto) => Math.min(alto, Math.max(baixo, valor));
const quantidade = Math.round(duracao / passo) + 1;

export function simularTanque(cenario) {
  const { alvo, carga, limite } = cenarios[cenario];
  let nivelPI = alturaInicial;
  let nivelFixo = alturaInicial;
  let integral = aberturaInicial;
  let erroPI = 0;
  let erroFixo = 0;

  return Array.from({ length: quantidade }, (_, indice) => {
    const tempo = indice * passo;
    const mudou = tempo >= instanteMudanca;
    const referencia = mudou ? alvo : alturaInicial;
    const perturbacao = mudou ? carga : 0;
    const erro = referencia - nivelPI;
    const comando = kp * erro + integral;
    const aberturaPI = limitar(comando, 0, limite);
    const saturou = comando > limite || comando < 0;
    // Se o erro empurra o atuador para fora da faixa, mantenha o integrador.
    if (!saturou || ((comando > limite) ? erro < 0 : erro > 0)) integral += ki * erro * passo;

    const saidaPI = coeficienteSaida * Math.sqrt(nivelPI) + perturbacao;
    const saidaFixa = coeficienteSaida * Math.sqrt(nivelFixo) + perturbacao;
    const amostra = { tempo, referencia, nivelPI, nivelFixo, aberturaPI, aberturaFixa: aberturaInicial,
      saidaPI, saidaFixa, limite, saturou, erroPI, erroFixo };
    if (mudou) {
      erroPI += Math.abs(erro) * passo;
      erroFixo += Math.abs(referencia - nivelFixo) * passo;
    }
    nivelPI = limitar(nivelPI + passo * (entradaMaxima * aberturaPI - saidaPI) / area, 0, 1);
    nivelFixo = limitar(nivelFixo + passo * (entradaMaxima * aberturaInicial - saidaFixa) / area, 0, 1);
    return amostra;
  });
}

export function gerarCsvTanque(amostras) {
  const colunas = ["tempo", "referencia", "nivelPI", "nivelFixo", "aberturaPI", "aberturaFixa", "saidaPI", "saidaFixa", "limite"];
  return ["tempo_min,referencia_m,nivel_pi_m,nivel_fixo_m,abertura_pi_fracao,abertura_fixa_fracao,saida_pi_m3_min,saida_fixa_m3_min,limite_fracao",
    ...amostras.map(linha => colunas.map(coluna => linha[coluna].toFixed(6)).join(","))].join("\n");
}
