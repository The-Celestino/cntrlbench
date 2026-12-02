import { duracao, instanteMudanca } from "./tanque-modelo.mjs?v=demo1";

const cores = { pi: "#0b3667", fixa: "#965718", guia: "#586d82", grade: "#d7e4ef" };

export function desenharTanque(tela, ctx, amostras, quadro, { previsao = false } = {}) {
  const { width, height } = tela.getBoundingClientRect();
  if (!width || !height || !ctx) return;
  const escala = Math.min(devicePixelRatio || 1, 2);
  const largura = Math.round(width * escala);
  const altura = Math.round(height * escala);
  if (tela.width !== largura || tela.height !== altura) {
    tela.width = largura;
    tela.height = altura;
  }
  const esquerda = 36, direita = 12, topo = 11, fundo = 30;
  const x = tempo => esquerda + tempo * (width - esquerda - direita) / duracao;
  const y = valor => height - fundo - valor * (height - topo - fundo);
  const valor = tela.dataset.graficoNivel === "nivel"
    ? ["nivelPI", "nivelFixo", "referencia"] : ["aberturaPI", "aberturaFixa", "limite"];
  const ultimo = amostras.length - 1;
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

  function traco(chave, cor, fim, pontilhado = false) {
    ctx.beginPath();
    ctx.strokeStyle = cor;
    ctx.lineWidth = pontilhado ? 1.4 : 3;
    ctx.setLineDash(pontilhado ? [5, 4] : []);
    ctx.moveTo(x(0), y(amostras[0][chave]));
    for (let i = 1; i <= fim; i++) {
      const atual = amostras[i];
      const anterior = amostras[i - 1][chave];
      if (pontilhado && atual[chave] !== anterior) ctx.lineTo(x(atual.tempo), y(anterior));
      ctx.lineTo(x(atual.tempo), y(atual[chave]));
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  traco(valor[2], cores.guia, ultimo, true);
  if (previsao) {
    ctx.globalAlpha = .22;
    traco(valor[1], cores.fixa, ultimo);
    traco(valor[0], cores.pi, ultimo);
    ctx.globalAlpha = 1;
  }
  traco(valor[1], cores.fixa, quadro);
  traco(valor[0], cores.pi, quadro);
  const atual = amostras[quadro];
  if (!previsao && atual.tempo >= instanteMudanca) {
    ctx.beginPath(); ctx.strokeStyle = "#a0bacf"; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.moveTo(x(instanteMudanca), y(0)); ctx.lineTo(x(instanteMudanca), y(1)); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.beginPath(); ctx.strokeStyle = "#86a9c6"; ctx.lineWidth = 1;
  ctx.moveTo(x(atual.tempo), y(0)); ctx.lineTo(x(atual.tempo), y(1)); ctx.stroke();
  for (const [chave, cor] of [[valor[1], cores.fixa], [valor[0], cores.pi]]) {
    ctx.beginPath(); ctx.fillStyle = cor;
    ctx.arc(x(atual.tempo), y(atual[chave]), 4.1, 0, 2 * Math.PI); ctx.fill();
  }
}
