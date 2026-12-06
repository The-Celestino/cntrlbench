const biblioteca = "https://the-celestino.github.io/cntrlbench/assuntos/";

export const estudosControle = {
  cascata: {
    aplicacao: "Em um tanque aquecido, uma mudança na linha de alimentação pode alterar a vazão de aquecimento antes de afetar a temperatura. A cascata é indicada quando essa vazão pode ser medida e corrigida mais rapidamente que a temperatura.",
    diagrama: [
      ["Temperatura desejada", "PI de temperatura", "Referência de vazão", "PI de vazão", "Atuador e tanque"],
    ],
    sinais: "A temperatura realimenta o PI externo. A vazão medida realimenta o PI interno. No ensaio, a perturbação entra no atuador aos 30 s.",
    modelo: "Modelo em desvios, com ganho unitário nas duas etapas, constante térmica de 8 s e constante do atuador ajustável. A temperatura inicial e a vazão inicial valem zero na escala de desvios. O passo é de 0,1 s, sem saturação. A malha de referência usa o mesmo PI externo ligado diretamente ao atuador.",
    equacao: "τₓ dx/dt = −x + u + d\n8 dy/dt = −y + x\nrₓ = 1,0 eₜ + 0,13 ∫eₜ dt   ·   u = 2,4 eₓ + 1,2 ∫eₓ dt",
    codigo: [
      "# O PI externo pede a vazão que corrige o erro de temperatura.",
      "pedido = erro + 0.13 * integral_externa",
      "# O PI interno usa a vazão medida e comanda o atuador.",
      "erro_interno = pedido - estado_atuador",
      "integral_interna += erro_interno * passo",
      "comando = 2.4 * erro_interno + 1.2 * integral_interna",
    ],
    resultado: "Com referência 1, perturbação 0,5 e constante do atuador de 2 s, o erro absoluto integrado a partir dos 30 s cai de 3,875 para 0,273 u.t.·s.",
    leitura: "Aumente a constante de tempo do atuador e compare os dois IAE e os picos de comando. A vantagem depende da rapidez da malha interna e do ponto por onde entra a perturbação. A referência usa ganhos fixos para mostrar o efeito de acrescentar a malha interna a esse ajuste.",
    limites: "O acervo contém tanque_cascata.mdl. O estudo do projeto inclui dinâmica externa de ordem superior e atrasos. O ensaio instalado usa o modelo reduzido acima e foi verificado em Python quanto ao IAE nominal e à resposta a mudanças de parâmetros. Equivalência de trajetória com o Simulink ainda pendente.",
    pagina: "cascata.html",
  },
  limite_cruzado: {
    aplicacao: "A estação de razão calcula a vazão seguidora a partir da líder. Num forno, essa relação define quanto ar é necessário para o combustível. O limite cruzado usa as duas vazões medidas para coordenar a transição quando a demanda muda.",
    diagrama: [
      ["Demanda e ar disponível (Fₐᵣ/R)", "Seletor de mínimo", "Malha de combustível"],
      ["Demanda e combustível medido", "Seletor de máximo", "Malha de ar"],
    ],
    sinais: "Ao elevar a carga, a vazão de ar medida libera combustível. Ao reduzir a carga, a vazão de combustível medida mantém o piso do ar. R converte as vazões para uma mesma base.",
    modelo: "As vazões seguem referências por duas dinâmicas de primeira ordem. A malha de combustível tem constante de 1,2 s e a de ar é ajustável. O passo é de 0,1 s. Ambas partem da mesma vazão equivalente normalizada, igual a 1. A demanda sobe aos 15 s e cai para 0,75 aos 50 s.",
    equacao: "Fₐᵣ,eq = Fₐᵣ/R\nr_comb = mín(demanda, Fₐᵣ,eq)\nr_ar,eq = máx(demanda, F_comb)\nmargem = Fₐᵣ,eq − F_comb",
    codigo: [
      "# O ar medido já está em unidades equivalentes de combustível.",
      "referencia_combustivel = min(alvo, ar[k])",
      "# Na redução de carga, o ar acompanha o combustível medido.",
      "referencia_ar = max(alvo, combustivel[k])",
    ],
    resultado: "Com aumento de carga de 30% e constante de ar de 5 s, o déficit integrado cai de 1,138 vazão norm.·s para zero, até a precisão exibida. O mesmo resultado foi obtido no notebook com a vazão de ar representada antes da normalização.",
    leitura: "Aumente a constante da malha de ar para observar a demora na liberação de combustível. Compare a margem com a demanda e a vazão real. Uma margem negativa representa déficit no modelo.",
    limites: "Os seletores seguem o esquema da Parte III e o estudo em Python associado a planta_PROTEC_fornalha_LC.mdl. O ensaio supõe medições ideais e omite a dinâmica da combustão. A trajetória ainda não foi comparada com uma execução do Simulink.",
    pagina: "razao.html",
    razao: true,
    relacionado: ["Controle seletivo (override)", "#seletivo"],
  },
  faixa_dividida: {
    aplicacao: "Um reator com água fria e vapor precisa aquecer ou resfriar conforme a temperatura se afasta da referência. Um PI pode comandar ambas as válvulas usando trechos diferentes de um único sinal.",
    diagrama: [
      ["Erro de temperatura", "PI e saturação", "Divisor de faixa", "Aquecimento ou resfriamento", "Reator"],
    ],
    sinais: "Na faixa central, as aberturas chegam a zero no ponto de divisão. A água fria atua abaixo desse ponto. O aquecimento atua acima. No esquema da aula, o ponto de divisão corresponde a 12 mA em um sinal de 4 a 20 mA.",
    modelo: "Temperatura em desvios, constante térmica de 5 s e passo de 0,1 s. Aquecer tem ganho de 2,0 u.t. por unidade de abertura e resfriar tem ganho de −1,25 u.t. O comando do PI é limitado a [−1, 1]. A referência começa em −r/2, muda para r aos 10 s e retorna aos 45 s.",
    equacao: "u = saturar(0,6 e + 0,2 ∫e dt, −1, 1)\nabertura quente = máx(u, 0)   ·   abertura fria = máx(−u, 0)\n5 dy/dt = −y + 2,0 abertura quente − 1,25 abertura fria",
    codigo: [
      "# Limita o comando e distribui os dois sentidos entre as válvulas.",
      "comando = np.clip(calculado, -1, 1)",
      "calor[i], frio[i] = max(comando, 0), max(-comando, 0)",
    ],
    resultado: "Com referência positiva de 1 u.t., o IAE em 80 s é de 13,572 u.t.·s, sem saturação. As duas válvulas atuam em intervalos distintos e nenhuma ultrapassa a abertura de 100%.",
    leitura: "Compare 1 com 2,5 u.t. A referência positiva passa a exigir mais que as 2 u.t. disponíveis com aquecimento pleno em regime. Observe quando isso aumenta a duração da saturação e como o integrador deixa de acumular erro no sentido do limite.",
    limites: "O ensaio ilustra o mapa água fria/vapor da Parte III, sem histerese ou atraso de válvula. O notebook do projeto estuda outro arranjo, com água quente e complemento elétrico. As aberturas e a saturação do ensaio instalado foram verificadas em Python. Equivalência com MATLAB não avaliada.",
    pagina: "faixa-dividida.html",
  },
};

function montarRazao(elemento) {
  const painel = elemento("section", "", "razao-calculo");
  painel.append(elemento("h2", "1. Calcular a vazão seguidora"),
    elemento("p", "Uma corrente líder de 160 kg/h e uma fração seguidora de 20% exigem 40 kg/h da segunda corrente. O balanço usa correntes puras e independentes em massa. Ajuste os valores para conferir."));
  const campos = elemento("div", "", "linhas");
  const entradas = [
    ["Vazão líder (kg/h)", 160, 0, 1000000],
    ["Fração seguidora na mistura (%)", 20, 0, 99.9],
  ].map(([nome, valor, minimo, maximo]) => {
    const rotulo = elemento("label", nome, "campo");
    const entrada = elemento("input");
    entrada.type = "number";
    entrada.min = minimo;
    entrada.max = maximo;
    entrada.step = "any";
    entrada.value = valor;
    rotulo.append(entrada);
    campos.append(rotulo);
    return entrada;
  });
  const saida = elemento("output");
  const formatador = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 3});
  function atualizar() {
    if (entradas.some(entrada => entrada.value === "" || !entrada.validity.valid)) {
      saida.textContent = "Informe uma vazão válida e uma fração entre 0 e 99,9%.";
      return;
    }
    const [lider, porcentagem] = entradas.map(entrada => entrada.valueAsNumber);
    const razao = porcentagem / (100 - porcentagem);
    const seguidora = lider * razao;
    saida.textContent = `Seguidora ${formatador.format(seguidora)} kg/h · total ${formatador.format(lider + seguidora)} kg/h · razão seguidora/líder ${formatador.format(razao)}`;
  }
  entradas.forEach(entrada => entrada.addEventListener("input", atualizar));
  painel.append(campos, saida);
  atualizar();
  return painel;
}

export function montarEstudo(pai, estudo, {elemento, link, simular}) {
  if(estudo.razao) pai.append(montarRazao(elemento), elemento("h2", "2. Aplicar o limite cruzado ao forno", "titulo-etapa"));
  const visao = elemento("section", "", "estudo-visao");
  const processo = elemento("div", "", "estudo-texto");
  processo.append(elemento("h2", "Aplicação"), elemento("p", estudo.aplicacao));
  const esquema = elemento("figure", "", "estudo-diagrama");
  esquema.append(elemento("figcaption", "Fluxo de sinais"));
  for (const linha of estudo.diagrama) {
    const blocos = elemento("ol");
    linha.forEach(texto => {
      const bloco = elemento("li");
      bloco.append(elemento("span", texto));
      blocos.append(bloco);
    });
    esquema.append(blocos);
  }
  esquema.append(elemento("p", estudo.sinais));
  visao.append(processo, esquema);

  const modelo = elemento("details", "", "estudo-modelo");
  const formula = elemento("pre", estudo.equacao);
  modelo.append(elemento("summary", "Modelo, equações e trecho em Python"),
    elemento("p", estudo.modelo), formula, elemento("pre", estudo.codigo.join("\n")));
  const resultado = elemento("section", "", "estudo-referencia");
  resultado.append(elemento("h2", "Ensaio de referência"), elemento("p", estudo.resultado));
  pai.append(visao, modelo, resultado);
  const fechar = simular();

  const rodape = elemento("section", "", "estudo-rodape");
  for (const [titulo, texto] of [["Interpretação", estudo.leitura], ["Limitações e validação", estudo.limites]]) {
    const secao = elemento("div");
    secao.append(elemento("h2", titulo), elemento("p", texto));
    rodape.append(secao);
  }
  const fontes = elemento("div", "", "acoes");
  fontes.append(link("Ver estudo e notebook na biblioteca", biblioteca + estudo.pagina, "botao neutro"));
  if (estudo.relacionado) fontes.append(link(...estudo.relacionado, "botao neutro"));
  rodape.append(fontes);
  pai.append(rodape);
  return fechar;
}
