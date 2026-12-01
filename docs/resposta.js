// Saída de mpc.interface.simular_mpc() entre 78 e 92 minutos (passo de 0,1 min).
const sinais = {"referencia":59.02,"sem":[58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,61.907,62.267,62.33,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332,62.332],"com":[58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.436,58.732,58.782,58.78,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779,58.779]};

const tela = document.querySelector("#resposta");
const pontoFormatado = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 1});

function desenhar() {
  const {width, height} = tela.getBoundingClientRect();
  const escala = Math.min(window.devicePixelRatio || 1, 2);
  tela.width = Math.round(width * escala);
  tela.height = Math.round(height * escala);
  const c = tela.getContext("2d");
  c.scale(escala, escala);
  const x = tempo => 31 + (tempo - 78) / 14 * (width - 43);
  const y = temperatura => height - 28 - (temperatura - 58) / 5 * (height - 43);
  c.strokeStyle = "#514b42";
  c.fillStyle = "#dfd2bf";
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
  c.strokeStyle = "#a9906c";
  c.setLineDash([2, 4]);
  c.beginPath();
  c.moveTo(x(80), y(58));
  c.lineTo(x(80), y(63));
  c.stroke();
  c.setLineDash([6, 5]);
  c.strokeStyle = "#d5c8b4";
  c.beginPath();
  c.moveTo(x(78), y(sinais.referencia));
  c.lineTo(x(92), y(sinais.referencia));
  c.stroke();
  c.setLineDash([]);
  for (const [valores, cor] of [[sinais.sem, "#f09472"], [sinais.com, "#e1c480"]]) {
    c.beginPath();
    c.lineWidth = 2.2;
    c.strokeStyle = cor;
    valores.forEach((v, i) => {
      const t = 78 + i * .1;
      if (i === 0) c.moveTo(x(t), y(v));
      else c.lineTo(x(t), y(v));
    });
    c.stroke();
  }
  c.textAlign = "right";
  c.fillText("min", x(92), height - 3);
}

new ResizeObserver(desenhar).observe(tela);
