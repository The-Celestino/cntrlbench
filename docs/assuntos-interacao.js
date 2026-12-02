const figura = document.querySelector(".assunto-figura");

function ligar(seletor, atualizar) {
  const painel = figura.querySelector(seletor);
  if (!painel) return;
  const controle = painel.querySelector("input");
  const resultado = painel.querySelector("output");
  controle.addEventListener("input", () => {
    resultado.value = atualizar(controle.valueAsNumber);
  });
  painel.hidden = false;
}

function escrever(seletor, valor) {
  figura.querySelector(seletor).textContent = valor;
}

function decimal(valor, casas) {
  return valor.toFixed(casas).replace(".", ",");
}

function moverLinha(seletor, x) {
  figura.querySelector(seletor).setAttribute("d", `M${x} 33V205`);
}

ligar("[data-ajuste-razao]", lider => {
  const seguidora = lider / 3;
  escrever("[data-lider]", lider);
  escrever("[data-seguidora]", seguidora);
  return `${lider} kg/h · B acompanha com ${seguidora} kg/h`;
});

ligar("[data-ajuste-faixa]", comando => {
  const agua = Math.min(100, 100 * comando / 60);
  const eletrica = Math.max(0, 100 * (comando - 60) / 40);
  moverLinha("[data-posicao-faixa]", 58 + 422 * comando / 100);
  escrever("[data-agua]", `${decimal(agua, 1)}%`);
  escrever("[data-eletrica]", `${decimal(eletrica, 1)}%`);
  return `${comando}%`;
});

ligar("[data-ajuste-lei]", limite => {
  const comando = Math.min(limite, 2.9 / 4.74);
  const custo = (comando - 1) ** 2 + (1.8 * comando - 1) ** 2 + 0.5 * (comando - 0.2) ** 2;
  moverLinha("[data-posicao-lei]", 58 + 422 * comando / 0.7);
  figura.querySelector("[data-faixa-lei]").setAttribute("width", 422 * limite / 0.7);
  escrever("[data-otimo]", decimal(comando, 3));
  escrever("[data-custo]", decimal(custo, 4));
  return decimal(limite, 2);
});
