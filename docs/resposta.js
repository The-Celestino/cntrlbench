// Saída de mpc.interface.simular_mpc() entre 78 e 92 minutos (passo de 0,1 min).
const sinais = {"referencia":59.02,"sem":[58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,61.907,62.267,62.33,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332],"com":[58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.732,58.782,58.78,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779]};

const tela = document.querySelector("#resposta");
const pontoFormatado = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 1});
const valorFormatado = new Intl.NumberFormat("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const tempo = document.querySelector("#tempo-ensaio");
const botao = document.querySelector("#reproduzir-ensaio");
const leituraTempo = document.querySelector("#leitura-tempo");
const leituraSem = document.querySelector("#leitura-sem");
const leituraCom = document.querySelector("#leitura-com");
const reduzir = matchMedia("(prefers-reduced-motion: reduce)");
let animacao = 0;
let revelarCurvas = false;

function desenhar() {
  const {width, height} = tela.getBoundingClientRect();
  if (!width || !height) return;
  const escala = Math.min(window.devicePixelRatio || 1, 2);
  tela.width = Math.round(width * escala);
  tela.height = Math.round(height * escala);
  const c = tela.getContext("2d");
  c.scale(escala, escala);
  const x = tempo => 31 + (tempo - 78) / 14 * (width - 43);
  const y = temperatura => height - 28 - (temperatura - 58) / 5 * (height - 43);
  c.strokeStyle = "#c8d6e2";
  c.fillStyle = "#476078";
  c.font = "11px Consolas, monospace";
  c.textBaseline = "middle";
  c.textAlign = "right";
  for (let valor = 58; valor <= 63; valor++) {
    c.beginPath();
    c.moveTo(x(78), y(valor));
    c.lineTo(x(92), y(valor));
    c.stroke();
    c.fillText(pontoFormatado.format(valor), x(78) - 8, y(valor));
  }
  c.textAlign = "center";
  for (const t of [78, 80, 84, 88, 92]) {
    c.beginPath();
    c.moveTo(x(t), y(58));
    c.lineTo(x(t), y(63));
    c.stroke();
    c.fillText(t, x(t), height - 15);
  }
  c.strokeStyle = "#8ba6bd";
  c.setLineDash([2, 4]);
  c.beginPath();
  c.moveTo(x(80), y(58));
  c.lineTo(x(80), y(63));
  c.stroke();
  c.setLineDash([6, 5]);
  c.strokeStyle = "#52616e";
  c.beginPath();
  c.moveTo(x(78), y(sinais.referencia));
  c.lineTo(x(92), y(sinais.referencia));
  c.stroke();
  c.setLineDash([]);
  const ponto = tempo.valueAsNumber;
  const series = [[sinais.sem, "#965718"], [sinais.com, "#1b4e86"]];
  function desenharSerie(valores, cor, fim) {
    c.beginPath();
    c.lineWidth = 2.2;
    c.strokeStyle = cor;
    c.moveTo(x(78), y(valores[0]));
    for (let i = 1; i <= fim; i++) c.lineTo(x(78 + i * .1), y(valores[i]));
    c.stroke();
  }
  if (revelarCurvas) {
    c.globalAlpha = .2;
    for (const [valores, cor] of series) desenharSerie(valores, cor, valores.length - 1);
    c.globalAlpha = 1;
  }
  for (const [valores, cor] of series) desenharSerie(valores, cor, revelarCurvas ? ponto : valores.length - 1);
  const posicao = x(78 + ponto / 10);
  c.beginPath();
  c.strokeStyle = "#0b3667";
  c.lineWidth = 1;
  c.moveTo(posicao, y(58));
  c.lineTo(posicao, y(63));
  c.stroke();
  for (const [valor, cor] of [[sinais.sem[ponto], "#965718"], [sinais.com[ponto], "#1b4e86"]]) {
    c.beginPath();
    c.arc(posicao, y(valor), 4, 0, 2 * Math.PI);
    c.fillStyle = cor;
    c.fill();
    c.strokeStyle = "#ffffff";
    c.stroke();
  }
  c.textAlign = "right";
  c.fillStyle = "#476078";
  c.fillText("min", x(92), height - 3);
}

new ResizeObserver(desenhar).observe(tela);

function atualizar() {
  const ponto = tempo.valueAsNumber;
  const textoTempo = pontoFormatado.format(78 + ponto / 10) + " min";
  leituraTempo.value = textoTempo;
  tempo.setAttribute("aria-valuetext", textoTempo);
  leituraSem.textContent = valorFormatado.format(sinais.sem[ponto]) + " °C";
  leituraCom.textContent = valorFormatado.format(sinais.com[ponto]) + " °C";
  desenhar();
  tempo.dispatchEvent(new Event("amostra-ensaio"));
}

function pausar() {
  cancelAnimationFrame(animacao);
  animacao = 0;
  botao.textContent = "Reproduzir";
}
tempo.addEventListener("input", () => { pausar(); atualizar(); });
tela.addEventListener("click", evento => {
  const {width, left} = tela.getBoundingClientRect();
  tempo.value = Math.round(Math.max(0, Math.min(1, (evento.clientX - left - 31) / (width - 43))) * 140);
  pausar();
  atualizar();
});
botao.addEventListener("click", () => {
  if (animacao) { pausar(); return; }
  if (reduzir.matches) { tempo.value = 140; atualizar(); return; }
  if (!revelarCurvas || tempo.valueAsNumber >= 140) tempo.value = 0;
  revelarCurvas = true;
  atualizar();
  botao.textContent = "Pausar";
  const inicio = performance.now();
  const pontoInicial = tempo.valueAsNumber;
  const avancar = agora => {
    const proximo = Math.min(140, pontoInicial + Math.floor((agora - inicio) / 70));
    if (proximo !== tempo.valueAsNumber) { tempo.value = proximo; atualizar(); }
    if (proximo < 140) animacao = requestAnimationFrame(avancar);
    else pausar();
  };
  animacao = requestAnimationFrame(avancar);
});
reduzir.addEventListener("change", () => { if (reduzir.matches) pausar(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pausar(); });
tela.hidden = false;
document.querySelector(".ensaio-controles").hidden = false;
atualizar();
