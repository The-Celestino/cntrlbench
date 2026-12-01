import { cenarios, duracao, instanteMudanca, passo, simularTanque } from "./tanque-modelo.mjs";

const formatos = [0, 1, 2].map(digitos => new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: digitos, maximumFractionDigits: digitos,
}));
const formatar = (valor, digitos) => formatos[digitos].format(valor);
const todos = seletor => [...document.querySelectorAll(seletor)];
const cursor = document.querySelector("#tempo-nivel");
const status = document.querySelector("#status-nivel");
const botoes = todos("[data-reproduzir-nivel]");
const seletores = todos("[data-cenario-nivel]");
const modulos = todos("[data-visor-nivel]");
const telas = todos("[data-grafico-nivel]");
const desenho = telas.map(tela => tela.getContext("2d"));
const tanques = todos("[data-tanque-nivel]");
const modo = document.querySelector("#modo-nivel");
const reduzir = matchMedia("(prefers-reduced-motion: reduce)");
const ultimo = Math.round(duracao / passo);
const cores = { pi: "#0b3667", fixa: "#965718", guia: "#586d82", grade: "#d7e4ef" };
const margens = { esquerda: 36, direita: 12, topo: 11, fundo: 30 };
const descricoes = {
  referencia: "A referência sobe de 50 para 70 cm ao minuto 4.",
  vazao: "A saída passa a drenar mais 55 L/min ao minuto 4. A referência continua em 50 cm.",
  limite: "A referência sobe para 85 cm ao minuto 4. Com 45% de abertura máxima, o tanque só consegue sustentar cerca de 72 cm.",
};
let cenario = "referencia";
let amostras = simularTanque(cenario);
let quadro = 0;
let animacao = 0;

function dimensionar(tela) {
  const { width, height } = tela.getBoundingClientRect();
  if (!width || !height) return;
  const escala = Math.min(window.devicePixelRatio || 1, 2);
  const largura = Math.round(width * escala);
  const altura = Math.round(height * escala);
  if (tela.width !== largura || tela.height !== altura) {
    tela.width = largura;
    tela.height = altura;
  }
  return { width, height, escala };
}

function desenhar(tela, ctx, tipo) {
  const medidas = dimensionar(tela);
  if (!medidas) return;
  const { width, height, escala } = medidas;
  const { esquerda, direita, topo, fundo } = margens;
  const x = tempo => esquerda + tempo * (width - esquerda - direita) / duracao;
  const y = valor => height - fundo - valor * (height - topo - fundo);
  const valor = tipo === "nivel" ? ["nivelPI", "nivelFixo", "referencia"] : ["aberturaPI", "aberturaFixa", "limite"];
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 1;
  ctx.strokeStyle = cores.grade;
  ctx.fillStyle = cores.guia;
  ctx.font = "11px Arial";
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  for (const valorGrade of [0, .25, .50, .75, 1]) {
    ctx.beginPath(); ctx.moveTo(x(0), y(valorGrade)); ctx.lineTo(x(duracao), y(valorGrade)); ctx.stroke();
    ctx.fillText(String(valorGrade * 100), esquerda - 7, y(valorGrade));
  }
  ctx.textAlign = "center";
  const temposGrade = width < 370 ? [0, 10, 20, 30] : [0, 5, 10, 15, 20, 25, 30];
  for (const tempo of temposGrade) {
    ctx.beginPath(); ctx.moveTo(x(tempo), y(0)); ctx.lineTo(x(tempo), y(1)); ctx.stroke();
    ctx.fillText(String(tempo), x(tempo), height - 18);
  }
  ctx.textAlign = "right";
  ctx.fillText("min", x(duracao), height - 5);

  function traco(chave, cor, indice, pontilhado = false) {
    ctx.beginPath();
    ctx.strokeStyle = cor;
    ctx.lineWidth = pontilhado ? 1.4 : 2.4;
    ctx.setLineDash(pontilhado ? [5, 4] : []);
    ctx.moveTo(x(0), y(amostras[0][chave]));
    for (let i = 1; i <= indice; i++) ctx.lineTo(x(amostras[i].tempo), y(amostras[i][chave]));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = .22;
  traco(valor[2], cores.guia, ultimo, true);
  traco(valor[1], cores.fixa, ultimo);
  traco(valor[0], cores.pi, ultimo);
  ctx.globalAlpha = 1;
  traco(valor[2], cores.guia, quadro, true);
  traco(valor[1], cores.fixa, quadro);
  traco(valor[0], cores.pi, quadro);
  const atual = amostras[quadro];
  ctx.beginPath(); ctx.strokeStyle = "#86a9c6"; ctx.lineWidth = 1;
  ctx.moveTo(x(atual.tempo), y(0)); ctx.lineTo(x(atual.tempo), y(1)); ctx.stroke();
  for (const [chave, cor] of [[valor[1], cores.fixa], [valor[0], cores.pi]]) {
    ctx.beginPath(); ctx.fillStyle = cor;
    ctx.arc(x(atual.tempo), y(atual[chave]), 3.8, 0, 2 * Math.PI); ctx.fill();
  }
}

function mostrar(indice = quadro) {
  quadro = indice;
  const linha = amostras[quadro];
  const usaPI = modo.value === "pi";
  const nivel = usaPI ? linha.nivelPI : linha.nivelFixo;
  const abertura = usaPI ? linha.aberturaPI : linha.aberturaFixa;
  const saida = usaPI ? linha.saidaPI : linha.saidaFixa;
  const tempo = `${formatar(linha.tempo, 1)} min`;
  const textos = {
    tempo, modo: usaPI ? "Controle PI" : "Válvula fixa", nivel: `${formatar(nivel * 100, 1)} cm`, abertura: `${formatar(abertura * 100, 1)}%`,
    alvo: `${formatar(linha.referencia * 100, 0)} cm`, saida: `${formatar(saida * 1000, 0)} L/min`,
    nivelPI: `${formatar(linha.nivelPI * 100, 1)} cm`, nivelFixo: `${formatar(linha.nivelFixo * 100, 1)} cm`,
    iaePI: formatar(linha.erroPI * 100, 1), iaeFixo: formatar(linha.erroFixo * 100, 1),
  };
  for (const visor of modulos) visor.textContent = textos[visor.dataset.visorNivel];
  for (const tanque of tanques) {
    tanque.style.setProperty("--altura-liquido", `${nivel * 100}%`);
    tanque.style.setProperty("--rotacao-ponteiro", `${abertura * 140 - 70}deg`);
    tanque.style.setProperty("--ritmo-entrada", `${2 - abertura * 1.2}s`);
    tanque.dataset.carga = String(cenario === "vazao" && linha.tempo >= instanteMudanca);
    tanque.dataset.saturado = String(usaPI && linha.saturou);
  }
  cursor.value = quadro;
  cursor.setAttribute("aria-valuetext", tempo);
  document.querySelector("#condicao-nivel").textContent = usaPI
    ? (linha.saturou ? "Válvula no limite" : "Válvula na faixa")
    : "Abertura mantida fixa";
  telas.forEach((tela, i) => desenhar(tela, desenho[i], tela.dataset.graficoNivel));
}

function estado(rodando) {
  for (const botao of botoes) botao.textContent = rodando ? "Pausar" : "Reproduzir";
  for (const tanque of tanques) tanque.dataset.rodando = String(rodando);
}

function pausar() {
  cancelAnimationFrame(animacao);
  animacao = 0;
  estado(false);
}

function reproduzir() {
  if (animacao) {
    pausar();
    status.textContent = "Ensaio pausado.";
    return;
  }
  if (reduzir.matches) {
    mostrar(ultimo);
    status.textContent = "Resultado final exibido. Use a linha do tempo para revisar o ensaio.";
    return;
  }
  if (quadro >= ultimo) mostrar(0);
  const inicial = quadro;
  const inicio = performance.now();
  estado(true);
  status.textContent = "Ensaio em execução.";
  const avancar = agora => {
    const proximo = Math.min(ultimo, inicial + Math.floor((agora - inicio) * ultimo / 14500));
    if (quadro !== proximo) mostrar(proximo);
    if (proximo < ultimo) animacao = requestAnimationFrame(avancar);
    else { pausar(); status.textContent = "Ensaio concluído."; }
  };
  animacao = requestAnimationFrame(avancar);
}

function escolher(evento) {
  const valor = evento.currentTarget.value;
  if (!Object.hasOwn(cenarios, valor) || valor === cenario) return;
  cenario = valor;
  pausar();
  amostras = simularTanque(cenario);
  for (const seletor of seletores) seletor.value = cenario;
  document.querySelector("#explicacao-nivel").textContent = descricoes[cenario];
  status.textContent = "Cenário pronto para reproduzir.";
  mostrar(0);
}

function exportar() {
  const colunas = ["tempo", "referencia", "nivelPI", "nivelFixo", "aberturaPI", "aberturaFixa", "saidaPI", "saidaFixa", "limite"];
  const dados = ["tempo_min,referencia_m,nivel_pi_m,nivel_fixo_m,abertura_pi_fracao,abertura_fixa_fracao,saida_pi_m3_min,saida_fixa_m3_min,limite_fracao",
    ...amostras.map(linha => colunas.map(coluna => linha[coluna].toFixed(6)).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([dados], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `tanque-nivel-${cenario}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const botao of botoes) botao.addEventListener("click", reproduzir);
for (const seletor of seletores) seletor.addEventListener("change", escolher);
modo.addEventListener("change", () => mostrar());
cursor.addEventListener("input", () => { pausar(); mostrar(cursor.valueAsNumber); });
document.querySelector("#reiniciar-nivel").addEventListener("click", () => {
  pausar(); mostrar(0); status.textContent = "Ensaio reiniciado.";
});
document.querySelector("#exportar-nivel").addEventListener("click", exportar);
document.addEventListener("visibilitychange", () => { if (document.hidden) pausar(); });
reduzir.addEventListener("change", () => { if (reduzir.matches) pausar(); });
const observador = new ResizeObserver(() => mostrar());
for (const tela of telas) observador.observe(tela);
for (const componente of todos("[data-simulador-nivel]")) componente.hidden = false;
mostrar(0);
