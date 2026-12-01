const tela = document.querySelector("#resposta");
const c = tela.getContext("2d");
const x = tempo => 26 + tempo / 8 * 425;
const y = valor => 201 - valor / 1.28 * 178;

c.strokeStyle = "#284d5e";
for (let t = 0; t <= 8; t++) {
  c.beginPath();
  c.moveTo(x(t), 22);
  c.lineTo(x(t), y(0));
  c.stroke();
}
for (let v = 0; v <= 5; v++) {
  c.beginPath();
  c.moveTo(x(0), y(v * .25));
  c.lineTo(x(8), y(v * .25));
  c.stroke();
}
c.strokeStyle = "#bacecf";
c.setLineDash([6, 6]);
c.beginPath();
c.moveTo(x(0), y(1));
c.lineTo(x(8), y(1));
c.stroke();
c.setLineDash([]);
c.lineWidth = 3;
c.strokeStyle = "#80f1c7";
c.beginPath();
for (let i = 0; i <= 200; i++) {
  const t = i / 25;
  const valor = 1 - Math.exp(-.62 * t) * (Math.cos(1.3 * t) + .62 / 1.3 * Math.sin(1.3 * t));
  if (i === 0) c.moveTo(x(t), y(valor));
  else c.lineTo(x(t), y(valor));
}
c.stroke();
