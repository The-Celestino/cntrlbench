export const grupos = [
  ["Código e arquivos", ["conversor", "editor", "inventario"]],
  ["Controle de processos", ["cascata", "controle_razao", "faixa_dividida", "feedforward", "smith", "seletivo", "restricoes", "inferencial", "adaptativo", "multivariavel"]],
  ["Modelos e análise", ["identificacao", "tanque_conico", "reator_protec", "trocador_protec", "robustez"]],
  ["Controle moderno", ["polos", "observador", "lqr", "lqi", "mpc"]],
  ["Diagramas", ["maker"]],
];

const numero = (id, nome, inicial, minimo, maximo, passo = "any") =>
  ({id, nome, inicial, minimo, maximo, passo});

const ruidoBranco = unidade => [
  numero("ruido", `Ruído branco da medição, σ (${unidade})`, 0, 0, .3),
  numero("semente", "Semente do ruído", 96, 0, 4294967295, 1),
];

const compararTanque = [
  numero("duracao", "Duração do ensaio (min)", 10, 1, 40),
  numero("perturbacao_c", "Variação na temperatura de alimentação (°C)", 3, -15, 15),
  numero("ruido_nivel", "Ruído branco do nível, σ (m)", .005, 0, .2),
  numero("ruido_temperatura", "Ruído branco da temperatura, σ (°C)", .05, 0, 2),
  numero("semente", "Semente do ruído", 96, 0, 4294967295, 1),
];

const degrausTanque = [
  numero("degrau_nivel", "Degrau de referência de nível (m)", .2, -.8, 1.2),
  numero("degrau_temperatura", "Degrau de referência de temperatura (°C)", 2, -10, 25),
];

export const ferramentas = {
  conversor: {nome:"Converter MATLAB", detalhe:"Gere código Python e veja até onde seu projeto pôde ser convertido.", tipo:"arquivo"},
  editor: {nome:"Editor Python", detalhe:"Abra, edite e teste os scripts no Python da toolbox.", tipo:"editor"},
  inventario: {nome:"Inventariar projeto", detalhe:"Localize scripts, modelos Simulink e dependências em arquivos compactados.", tipo:"arquivo"},
  cascata: {nome:"Controle em cascata", detalhe:"Planta de Franklin, Santos e Araújo (2020) com modelos identificados por ensaio: sintonize as duas malhas por IMC, teste se a secundária é mais rápida e compare a cascata com a malha simples. Varie blocos, modelo de projeto, controladores, referência e distúrbios.", tipo:"cascata"},
  controle_razao: {nome:"Controle de razão", detalhe:"Exemplo 1 do notebook: forno de reaquecimento com malhas de gás e de ar. Mude demanda, razão, λ, damper, ruído e limites do ar e compare as quatro estratégias painel a painel.", tipo:"razao"},
  feedforward: {nome:"Controle feedforward", detalhe:"Meça a queda da alimentação do compressor e compare só PI, só antecipação e as duas ações juntas.", tipo:"antecipacao"},
  smith: {nome:"Preditor de Smith", detalhe:"Malha de temperatura da PD3 (Santa Clara, 2015): compare o PI com e sem preditor e varie planta, modelo, sintonia, filtro, referência, cargas, ruído e limites do aquecedor.", tipo:"tempo_morto"},
  faixa_dividida: {nome:"Controle de faixa dividida", detalhe:"Compare aquecimento e resfriamento no primeiro ensaio. No Exemplo 1, ajuste a carga térmica e compare a água quente sozinha com dois critérios de divisão entre os aquecedores.", campos:[
    numero("referencia","Referência positiva (u.t.)",1,.1,3), ...ruidoBranco("u.t.")]},
  seletivo: {nome:"Controle seletivo", detalhe:"Módulo de vazão e nível (Silva e Jesus, 2019): os PI de vazão e de nível disputam a mesma bomba pelo seletor MAX. Varie planta, ponto de operação, sintonia e rastreamento, referências, nível mínimo, ruído e limite do comando.", tipo:"seletivo"},
  restricoes: {nome:"Controle por restrições", detalhe:"Bancada piloto de nível: PI sem proteção, override e tracking com saturação, ruído e desajuste.", tipo:"restricoes"},
  inferencial: {nome:"Controle inferencial", detalhe:"Separação benzeno–tolueno: compare laudo atrasado, temperatura e soft sensor com compensação de pressão.", tipo:"inferencial"},
  adaptativo: {nome:"Controle adaptativo", detalhe:"Compare o PI fixo e o PI escalonado enquanto o nível atravessa diferentes regiões do tanque cônico.", campos:[
    numero("nivel","Nível inicial (m)",3,3,9), numero("referencia","Referência aos 10 min (m)",9,3,10),
    numero("retorno","Referência aos 160 min (m; 0 mantém a anterior)",4,0,10),
    numero("duracao","Duração do ensaio (min)",300,100,300,1), numero("lambda","Tempo desejado λ (min)",12,4,40), numero("limite","Vazão máxima (m³/min)",3.9192,.5,3.9192),
    numero("vies","Desvio da medição (m)",0,-.5,.5), numero("ruido","Desvio padrão do ruído (m)",0,0,.2),
    numero("descarga","Fator da descarga aos 80 min",1,.7,1.3), numero("carga","Vazão adicional aos 80 min (m³/min)",0,-.3,.3),
    numero("antiwindup","Proteção integral (1 ligada, 0 desligada)",1,0,1,1)]},
  multivariavel: {nome:"Controle multivariável", detalhe:"Coluna piloto de destilação binária metanol–água: compare PI descentralizado e PI com desacoplamento, com referências, carga, erros de modelo e saturação. Estudo de Wood e Berry (1973).", tipo:"multivariavel"},
  identificacao: {nome:"Identificação de sistemas", detalhe:"Estime um modelo de primeira ordem a partir dos dados e confira a qualidade do ajuste.", campos:[
    numero("ruido","Amplitude do ruído",.03,0,.3)]},
  tanque_conico: {nome:"Modelar tanque cônico", detalhe:"Parametrize uma planta e compare a simulação não linear com a linearização.", campos:[
    numero("altura","Altura do tanque (m)",4,.2,20), numero("raio","Raio superior (m)",1.4,.1,10),
    numero("coeficiente","Coeficiente de descarga (m⁵ᐟ²/s)",1,.01,10),
    numero("nivel","Nível inicial (m)",1.5,.05,18),
    numero("variacao","Degrau de vazão (m³/s)",.15,-4,4)]},
  reator_protec: {nome:"Reator contínuo da PROTEC", detalhe:"Varie a dosagem de catalisador e acompanhe a composição e a temperatura do reator.", campos:[
    numero("variacao_pct","Variação de catalisador aos 2 min (%)",30,-75,100,1)]},
  trocador_protec: {nome:"Trocador de calor da PROTEC", detalhe:"Aplique uma mudança térmica na entrada do tubo e acompanhe as duas saídas em contracorrente.", campos:[
    numero("variacao_c","Variação na entrada do tubo aos 30 s (°C)",15,-30,35,1)]},
  polos: {nome:"Alocação de polos", detalhe:"Escolha a velocidade do regulador e confira os polos e a resposta.", campos:[
    numero("velocidade","Fator de velocidade",1,.25,3)]},
  observador: {nome:"Observador de estados", detalhe:"Veja como o erro inicial de estimação evolui.", campos:[
    numero("erro_inicial","Erro inicial de estimação",1,0,10)]},
  lqr: {nome:"Controle LQR discreto", detalhe:"Regule nível e temperatura no tanque da disciplina e compare as duas plantas.", campos:[
    numero("nivel_inicial","Nível inicial (m)",3,.05,10),
    numero("temperatura_inicial","Temperatura inicial (°C)",30,5,90),
    numero("duracao","Duração (min)",5,.1,40,.1)], comparacao:[
    numero("nivel_inicial","Nível inicial (m)",2.5,.5,5),
    numero("temperatura_inicial","Temperatura inicial (°C)",43,20,70), ...compararTanque]},
  lqi: {nome:"Controle LQI", detalhe:"Rastreie uma referência no circuito RLC ou compare o efeito da integral no tanque aquecido.", campos:[
    numero("referencia","Referência (V)",10,-25,25), numero("resistencia","Resistência (Ω)",2,.2,8)],
    comparacao:[...degrausTanque, ...compararTanque],
    link:["Abrir painel RLC com varredura", "/exemplos/rlc.html"]},
  mpc: {nome:"Controle preditivo MPC", detalhe:"Explore o horizonte móvel no tanque aquecido sob limites de atuação.", campos:[
    numero("referencia_c","Temperatura de referência (°C)",59.02,35,65),
    numero("perturbacao_c","Variação na alimentação (°C)",8,-15,15),
    numero("horizonte","Horizonte de previsão (passos)",15,2,50,1),
    numero("passos","Duração (passos)",1001,20,1501,1),
    numero("peso_variacao","Peso da variação de comando",1,.001,100),
    numero("passo_perturbacao","Início da perturbação (passo)",800,0,1500,1)], comparacao:[
    ...degrausTanque, ...compararTanque,
    numero("horizonte","Horizonte de previsão (passos)",15,2,60,1),
    numero("peso_variacao","Peso da variação do comando",1,.001,100)]},
  robustez: {nome:"Comparar robustez", detalhe:"Mantenha o controlador fixo e varie parâmetros da planta.", campos:[
    numero("referencia","Referência (V)",10,-25,25),
    numero("resistencia_minima","Resistência mínima (Ω)",1,.2,8),
    numero("resistencia_maxima","Resistência máxima (Ω)",3,.2,8)]},
  maker: {nome:"Maker de diagramas", detalhe:"Desenhe blocos e conexões e exporte o diagrama como imagem.", tipo:"maker"},
};
