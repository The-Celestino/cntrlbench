// Equações dos modelos e controladores executados na Toolbox.
const estudos = {
  cascata: [
    ["T₂(s) = C₂G₂/(1 + C₂G₂)", "Gₑ(s) = G₁T₂", "Cᵢ(s) = Kcᵢ[1 + 1/(Tiᵢs)] no caso PI"],
    [["G₂, T₂", "Planta rápida e malha interna fechada"], ["G₁, Gₑ", "Etapa lenta e planta equivalente vista pelo controlador externo"], ["Kc, Ti, λ", "Ganho, tempo integral e tempo de sintonia IMC"]],
    "Confira se a malha interna responde mais rápido. Compare o IAE e a rejeição da mesma carga em malha simples e em cascata.",
  ],
  controle_razao: [
    ["rₐ = R D na razão direta", "r꜀ = mín(D, Fₐ/R),   rₐ = máx(RD, RF꜀) nos limites cruzados"],
    [["D, F꜀, Fₐ", "Demanda e vazões de combustível e ar"], ["R", "Razão alvo ar/combustível"], ["r꜀, rₐ", "Referências dos controladores de vazão"]],
    "Aplique um degrau de demanda e compare a falta máxima de ar, a duração da falta e o erro acumulado de combustível.",
  ],
  faixa_dividida: [
    ["e = r − y,   C(s) = Kc[1 + 1/(Ti·s)]", "uᵢ = satᵢ(fᵢ(v))"],
    [["v, uᵢ", "Comando comum e abertura da válvula i"], ["fᵢ", "Curva por trechos da divisão de faixa"], ["Kc, Ti", "Ganho proporcional e tempo integral"]],
    "Observe as aberturas durante a transição. Compare IAE e saturação quando a referência muda ou a demanda supera a capacidade de um atuador.",
  ],
  feedforward: [
    ["Y = GᵤU + GᵈD", "U = C(R − Y) + FD", "F ideal = −Gᵈ/Gᵤ quando a razão é realizável"],
    [["Gᵤ, Gᵈ", "Canais da válvula e da perturbação até a descarga"], ["D, F", "Carga medida e compensador"], ["C", "PI que corrige o erro residual"]],
    "Use a mesma carga para comparar PI isolado, antecipação isolada e combinação. Leia IAE e pico do erro com os mesmos limites de atuação.",
  ],
  smith: [
    ["ŷₚ = ŷ₀ + y − ŷθ", "Ĝθ(s) = Ĝ₀(s)e^(−θ̂s)", "Kc = τ/[K(λ + θ visto pelo PI)] para IMC/SIMC"],
    [["ŷ₀, ŷθ, y", "Previsão sem atraso, previsão atrasada e medição"], ["K, τ, θ̂", "Ganho, constante dominante e atraso do modelo"], ["λ, Ti", "Parâmetro de sintonia e tempo integral. No SIMC, Ti = mín(τ, 4(λ + θ visto))."]],
    "Compare o modelo exato com um atraso real alterado. Leia IAE, sobressinal e acomodação junto com a estabilidade e o limite do aquecedor.",
  ],
  seletivo: [
    ["v = máx(vᵥ, vₕ),   u = sat(v)", "Īᵢ = (Kcᵢ/Tiᵢ)eᵢ + (u − vᵢ)/Ttᵢ com tracking"],
    [["vᵥ, vₕ", "Pedidos dos PI de vazão e de nível"], ["u, hₘᵢₙ", "Comando aplicado à bomba e piso de nível"], ["Tt", "Tempo de rastreamento da integral"]],
    "Observe qual PI assume a bomba. Compare nível mínimo, duração da violação e erro de vazão durante a atuação da proteção.",
  ],
  restricoes: [
    ["A·ḣ = qₑ − q,   τ·q̇ = kᵥu − q", "qₜ = sat(qₑ + A(hₘ − hₘᵢₙ)/Tg, 0, qₘáₓ)", "u = sat(v, 0, qₜ),   Ī = Ki·e + (u − v)/Tt com tracking"],
    [["h, hₘ, A", "Nível real e medido (m), área convertida em L/m"], ["qₑ, q, qₜ", "Alimentação, retirada real e teto de retirada (L/min)"], ["Tg, Tt, τ", "Horizonte de proteção, tempo de rastreamento e constante da válvula (min)"]],
    "Use a violação do piso e o IAE na retomada. O teto limita o pedido do PI. O tracking ajusta a integral durante essa limitação.",
  ],
  inferencial: [
    ["Mẋ = z − (1 − V)x − V·yᵥ", "P = xPᴮsat(T) + (1 − x)Pᵀsat(T)", "x̂ = [P − Pᵀsat(Tₘ)]/[Pᴮsat(Tₘ) − Pᵀsat(Tₘ)]", "λ efetivo do laudo = máx(λ, atraso + período de coleta/2), quando habilitado"],
    [["x, x̂, yᵥ", "Composição líquida real, estimada e composição do vapor"], ["M, z, V", "Inventário (kmol), composição de entrada e vazão de vapor (kmol/min), com alimentação de 1 kmol/min"], ["Tₘ, P", "Temperatura medida (K) e pressão (bar). O estimador por T usa a pressão nominal."]],
    "Compare o RMSE de estimação e o IAE da composição real. Veja como o erro de estimação altera a ação do PI.",
  ],
  adaptativo: [
    ["V(h) = h³/(3α),   V̇ = qₐ − k√h − L", "hₘ = h + b + η,   e = r − hₘ", "K = 2√hₛ/k,   τ = 2hₛ⁵⁄²/(αk)", "Kc = τ/[K(λ + θ)],   Ki = Kc/τ"],
    [["h, hₘ, hₛ, r", "Nível real, medição, nível de sintonia e referência (cm)"], ["qₐ, L, V", "Entrada após o atuador, descarga auxiliar (cm³/s) e volume (cm³)"], ["k, α, θ", "Coeficiente de descarga, fator geométrico e atraso do atuador (s)"], ["b, η", "Viés e ruído uniforme (cm). No PI escalonado, a sintonia usa a medição limitada à faixa de 10 a 60 cm."]],
    "Compare os PIs em um degrau pequeno na região alta e na sequência completa. Leia IAE, saturação e variação total do comando em conjunto.",
  ],
  multivariavel: [
    ["Gᵢⱼ = Kᵢⱼe^(−θᵢⱼs)/(1 + τᵢⱼs),   y = Gᵤu + Gᵈd", "RGA = Gᵤ(0) ∘ Gᵤ(0)⁻ᵀ", "vᵢ = Kcᵢeᵢ + Iᵢ,   u = sat(Mv)", "Īᵢ = Kcᵢeᵢ/Tiᵢ + [(M⁻¹u)ᵢ − vᵢ]/máx(Tiᵢ, Δt)"],
    [["y₁, y₂", "Composições de topo e fundo em desvio (p.p.)"], ["u₁, u₂, d", "Refluxo, vapor e carga de alimentação (lb/min)"], ["K, τ, θ", "Ganho, constante de tempo e atraso de cada canal (τ e θ em min)"], ["M, λ, Δt", "Desacoplador nominal (identidade no PI descentralizado), tempo de sintonia e passo de 0,1 min"]],
    "Altere uma referência e observe o pico no outro canal. Compare IAE dos dois e repita com desajuste cruzado mantendo o desacoplador nominal.",
  ],
  identificacao: [
    ["G(s) = K/(τs + 1)", "ŷ[k+1] = aŷ[k] + (1 − a)Ku[k],   a = exp(−Δt/τ)", "min Σ(yₘ[k] − ŷ[k])² no trecho de ajuste"],
    [["K, τ", "Ganho e constante de tempo (s)"], ["u, yₘ, ŷ", "Entrada, medição sintética e predição"], ["Δt", "Passo de 0,2 s. O trecho de validação começa aos 50 s."]],
    "Varie o ruído. Compare as estimativas com os valores geradores K = 1,6 e τ = 4,2 s e acompanhe o RMSE de validação.",
  ],
  polos: [
    ["ẋ = Ax + Bu,   y = Cx,   u = −Kx", "K = eₙᵀ[B AB … Aⁿ⁻¹B]⁻¹p desejado(A)", "ẋ̂ = Ax̂ + Bu + L(yₘ − Cx̂),   ėₓ = (A − LC)eₓ no modelo nominal", "No servo: ξ̇ = r − Cx,   u = −[Kₓ Kξ][x; ξ]"],
    [["x, x̂, eₓ", "Estados reais, estimados e erro x − x̂"], ["A, B, C", "Matrizes de dinâmica, entrada e medição"], ["K, L", "Ganhos do regulador e do observador calculados por Ackermann e sua forma dual"], ["ξ, r", "Integral do erro e referência de posição no servo"]],
    "Confira matrizes, ganhos e polos no painel de sintonia. Compare IAE, norma do erro de observação e pico de comando para a mesma condição inicial.",
  ],
  otimizacao_estacionaria: [
    ["qₐ + qᵦ = F,   0 ≤ qᵢ ≤ capᵢ", "teor = (aqₐ + bqᵦ)/F", "J = cᵦF + (cₐ − cᵦ)qₐ", "Caso robusto: interseção das faixas viáveis dos quatro vértices (a ± Δa, b ± Δb)."],
    [["qₐ, qᵦ, F, capᵢ", "Vazões, produção total e capacidades (kg/h)"], ["a, b, Δa, Δb", "Frações de composição e suas incertezas"], ["cₐ, cᵦ, J", "Custos unitários (R$/kg) e custo de mistura (R$/h)"]],
    "Compare a largura da faixa viável, o custo e as restrições ativas. A diferença de custo mede o preço da robustez quando ambos os problemas têm solução.",
  ],
  lqr: [
    ["ẋ = Ax + Bu,   u = −Kx", "J = ∫₀∞(xᵀQx + uᵀRu)dt", "AᵀP + PA − PBR⁻¹BᵀP + Q = 0,   K = R⁻¹BᵀP"],
    [["x, u", "Estado do pêndulo linearizado e força aplicada"], ["Q, R", "Pesos dos estados e do esforço de controle"], ["P, K", "Solução estabilizante de Riccati e ganho"]],
    "Confira os polos e os dois cálculos de K. Varie o ângulo inicial e compare a previsão linear e a dinâmica não linear.",
  ],
  lqi: [
    ["L·i̇ = u − Rₑi − v꜀,   C·v̇꜀ = i", "x = [i; v꜀],   ξ̇ = r − Cₓx,   z = [x; ξ]", "Aₐ = [[A, 0], [−Cₓ, 0]],   Bₐ = [B; 0],   Bᵣ = [0; 0; 1]", "ż = Aₐz + Bₐu + Bᵣr,   u = −Kz", "J = ∫₀∞(zᵀQz + uᵀRu)dt", "AₐᵀP + PAₐ − PBₐR⁻¹BₐᵀP + Q = 0,   K = R⁻¹BₐᵀP"],
    [["i, v꜀, u, r", "Corrente (A), tensão no capacitor, tensão de entrada e referência (V)"], ["ξ, Cₓ", "Integral do erro (V·s) e seleção da saída, [0  1]"], ["L, C, Rₑ", "Indutância de 20 H, capacitância de 0,5 F e resistência física (Ω)"], ["Q, R", "Q = diag(qᵢ, qᵥ, qξ). R pondera a tensão aplicada."]],
    "O painel de rastreamento compara a tensão do capacitor com a referência. O comando mostra o esforço em volts. O erro é o sinal integrado em ξ. Aumente qξ e observe o IAE e o pico do comando. O ganho fica fixo ao variar somente a resistência simulada.",
  ],
  lqi_tanque: [
    ["Δx[k+1] = AᵈΔx[k] + BᵈΔu[k] + EᵈΔd[k]", "ξ[k+1] = ξ[k] + Tₛ(r[k] − yₘ[k]) quando o comando não é limitado", "v = −K[Δxₘ; ξ],   Δu = sat(v)", "K = (R + BₐᵀPBₐ)⁻¹ BₐᵀPAₐ pela equação discreta de Riccati"],
    [["x, yₘ", "Nível (m), temperatura (°C) e suas medições, normalizados para o cálculo da malha"], ["u, d", "Vazões atuadas e temperatura de alimentação"], ["ξ, Tₛ", "Erro acumulado e período de amostragem"], ["Q, R", "Pesos das saídas normalizadas, das integrais e das vazões manipuladas"]],
    "Aplique o mesmo degrau às duas plantas. Compare as saídas e confira quando os comandos atingem seus limites.",
  ],
  mpc: [
    ["Δx[k+1] = AᵈΔx[k] + BᵈΔu[k] + EᵈΔd[k]", "Y = Φxₖ + GU + contribuição dos sinais conhecidos", "min (Y − R)ᵀQ̄(Y − R) + UᵀR̄U, sujeito aos limites ativos"],
    [["Φ, G", "Propagação dos estados e resposta aos movimentos no horizonte"], ["Y, R, U", "Saídas preditas, alvos e sequência de movimentos"], ["p, m", "Horizontes de predição e controle. No IMPC os movimentos são incrementos."]],
    "Compare IAE e perfis dos atuadores sob a mesma carga. Varie p, m e os limites e observe quais restrições governam a solução.",
  ],
};

function texto(tag, conteudo) {
  const no = document.createElement(tag);
  no.textContent = conteudo;
  return no;
}

function tabela(titulo, colunas, linhas) {
  const caixa = document.createElement("div");
  caixa.className = "sl-tabela";
  const tab = document.createElement("table");
  tab.append(texto("caption", titulo));
  const cabecalho = tab.createTHead().insertRow();
  for (const coluna of colunas) {
    const th = texto("th", coluna);
    th.scope = "col";
    cabecalho.append(th);
  }
  const corpo = tab.createTBody();
  for (const [nome, valor] of linhas) {
    const th = texto("th", nome);
    th.scope = "row";
    corpo.insertRow().append(th, texto("td", valor));
  }
  caixa.append(tab);
  return caixa;
}

const fmt = valor => valor.toLocaleString("pt-BR", {maximumSignificantDigits: 6});

function montarProjetoLqi(secao, projeto, modo) {
  const linhas = Object.entries(projeto.matrizes).map(([nome, matriz]) => [
    nome, matriz.map(linha => "[" + linha.map(fmt).join("  ") + "]").join("\n"),
  ]);
  linhas.push([modo === "comparacao" ? "Polos do modelo linear aumentado" : "Polos da planta simulada", projeto.polos.map(([re, im]) =>
    im === 0 ? fmt(re) : fmt(re) + (im < 0 ? " − " : " + ") + fmt(Math.abs(im)) + "j").join("\n")]);
  secao.append(tabela("Matrizes, ganho e polos do ensaio calculado", ["Matriz", "Valor"], linhas));
  if (modo === "comparacao") {
    secao.append(tabela("Métricas da comparação do tanque", ["Indicador", "Critério"], [
      ["IAE de nível e de temperatura", "Integrais dos erros absolutos das saídas físicas, calculadas separadamente para cada planta."],
      ["Tempo no limite", "Soma dos intervalos em que pelo menos uma vazão manipulada coincide com um limite físico."],
    ]));
    return;
  }
  secao.append(tabela("Métricas do circuito RLC", ["Indicador", "Critério"], [
    ["IAE", "Integral de |r − v꜀| (V·s)."], ["ISE", "Integral de (r − v꜀)² (V²·s)."],
    ["Sobressinal", "Ultrapassagem na direção do degrau em porcentagem de |r|."],
    ["Acomodação observada", "Primeira amostra dentro de ±2% de |r| seguida de pelo menos mais uma amostra sem sair da faixa até o fim."],
  ]));
  if (projeto.referencia === 0) {
    secao.append(texto("p", "O sobressinal percentual e a faixa de acomodação relativa exigem referência diferente de zero."));
  } else if (projeto.acomodacao === null) {
    secao.append(texto("p", "A saída não permaneceu na faixa de ±2% durante amostras suficientes no fim do ensaio."));
  }
}

export function fundamentacao(rota, modo, projeto) {
  const chave = rota === "observador" ? "polos" : rota === "lqi" && modo === "comparacao" ? "lqi_tanque" : rota;
  const estudo = estudos[chave];
  if (!estudo) return null;
  const [equacoes, grandezas, leitura] = estudo;
  const secao = document.createElement("section");
  secao.className = "fundamentacao-local";
  secao.append(texto("h2", "Fundamentação e equações"));
  const lista = document.createElement("ul");
  for (const equacao of equacoes) {
    const item = document.createElement("li");
    item.append(texto("code", equacao));
    lista.append(item);
  }
  secao.append(lista, tabela("Grandezas e parâmetros de projeto", ["Símbolo", "Definição"], grandezas));
  if (projeto) montarProjetoLqi(secao, projeto, modo);
  secao.append(texto("h3", "Como interpretar o ensaio"), texto("p", leitura));
  return secao;
}
