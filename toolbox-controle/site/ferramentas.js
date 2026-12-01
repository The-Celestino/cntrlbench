export const grupos = [
  ["Entrada de projeto", ["conversor", "inventario"]],
  ["Controle de processos", ["cascata", "feedforward", "smith", "faixa_dividida", "seletivo", "identificacao", "tanque_conico"]],
  ["Controle moderno", ["polos", "observador", "lqr", "lqi", "mpc", "robustez"]],
  ["Diagramas", ["maker"]],
];

const numero = (id, nome, inicial, minimo, maximo, passo = "any") =>
  ({id, nome, inicial, minimo, maximo, passo});

export const ferramentas = {
  conversor: {nome:"Converter MATLAB", detalhe:"Gere código Python e veja até onde seu projeto pôde ser convertido.", tipo:"arquivo"},
  inventario: {nome:"Inventariar projeto", detalhe:"Localize scripts, modelos Simulink e dependências em arquivos compactados.", tipo:"arquivo"},
  cascata: {nome:"Controle em cascata", detalhe:"Compare malhas simples e internas sob a mesma perturbação.", campos:[
    numero("referencia","Referência",1,.1,10), numero("perturbacao","Amplitude da perturbação",.5,-5,5)]},
  feedforward: {nome:"Controle feedforward", detalhe:"Compare a antecipação de uma carga medida com a realimentação.", campos:[
    numero("referencia","Referência",1,.1,10), numero("perturbacao","Amplitude da perturbação",.5,-5,5)]},
  smith: {nome:"Preditor de Smith", detalhe:"Explore o efeito do tempo morto no seguimento da referência.", campos:[
    numero("referencia","Referência",1,.1,10), numero("atraso","Tempo morto (s)",5,0,12)]},
  faixa_dividida: {nome:"Controle de faixa dividida", detalhe:"Veja como duas válvulas dividem a atuação em torno da faixa neutra.", campos:[
    numero("referencia","Referência",1,.1,3)]},
  seletivo: {nome:"Controle seletivo", detalhe:"Compare o rastreamento com a atuação seletiva que protege um limite.", campos:[
    numero("limite","Limite de proteção",.8,.2,2)]},
  identificacao: {nome:"Identificação de sistemas", detalhe:"Ajuste a dinâmica de primeira ordem a um ensaio e inspecione o ajuste.", campos:[
    numero("ruido","Amplitude do ruído",.03,0,.3)]},
  tanque_conico: {nome:"Modelar tanque cônico", detalhe:"Parametrize uma planta e compare a simulação não linear com a linearização.", campos:[
    numero("altura","Altura do tanque (m)",4,.2,20), numero("raio","Raio superior (m)",1.4,.1,10),
    numero("coeficiente","Coeficiente de descarga (m⁵ᐟ²/s)",1,.01,10),
    numero("nivel","Nível inicial (m)",1.5,.05,18),
    numero("variacao","Degrau de vazão (m³/s)",.15,-4,4)]},
  polos: {nome:"Alocação de polos", detalhe:"Escolha a velocidade do regulador e confira os polos e a resposta.", campos:[
    numero("velocidade","Fator de velocidade",1,.25,3)]},
  observador: {nome:"Observador de estados", detalhe:"Veja como o erro inicial de estimação evolui.", campos:[
    numero("erro_inicial","Erro inicial de estimação",1,0,10)]},
  lqr: {nome:"Controle LQR discreto", detalhe:"Regule nível e temperatura no modelo linear do tanque da disciplina.", campos:[
    numero("nivel_inicial","Nível inicial (m)",3,.05,10),
    numero("temperatura_inicial","Temperatura inicial (°C)",30,5,90),
    numero("duracao","Duração (min)",5,.1,40,.1)]},
  lqi: {nome:"Controle LQI", detalhe:"Rastreie uma referência no circuito RLC com ação integral.", campos:[
    numero("referencia","Referência (V)",10,-25,25), numero("resistencia","Resistência (Ω)",2,.2,8)],
    link:["Abrir painel RLC com varredura", "/exemplos/rlc.html"]},
  mpc: {nome:"Controle preditivo MPC", detalhe:"Explore o horizonte móvel no tanque aquecido sob limites de atuação.", campos:[
    numero("referencia_c","Temperatura de referência (°C)",59.02,35,65),
    numero("perturbacao_c","Variação na alimentação (°C)",8,-15,15),
    numero("horizonte","Horizonte de previsão (passos)",15,2,50,1),
    numero("passos","Duração (passos)",1001,20,1501,1),
    numero("peso_variacao","Peso da variação de comando",1,.001,100),
    numero("passo_perturbacao","Início da perturbação (passo)",800,0,1500,1)]},
  robustez: {nome:"Comparar robustez", detalhe:"Mantenha o controlador fixo e varie parâmetros da planta.", campos:[
    numero("referencia","Referência (V)",10,-25,25),
    numero("resistencia_minima","Resistência mínima (Ω)",1,.2,8),
    numero("resistencia_maxima","Resistência máxima (Ω)",3,.2,8)]},
  maker: {nome:"Maker de diagramas", detalhe:"Desenhe blocos e conexões e exporte o diagrama como imagem.", tipo:"maker"},
};
