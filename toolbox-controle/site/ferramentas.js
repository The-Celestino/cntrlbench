export const grupos = [
  ["Código e arquivos", ["conversor", "editor", "inventario"]],
  ["Controle de processos", ["cascata", "limite_cruzado", "controle_razao", "faixa_dividida", "controle_faixa", "feedforward", "smith", "seletivo", "inferencial", "adaptativo"]],
  ["Modelos e análise", ["identificacao", "tanque_conico", "reator_protec", "trocador_protec", "robustez"]],
  ["Controle moderno", ["polos", "observador", "lqr", "lqi", "mpc"]],
  ["Diagramas", ["maker"]],
];

const numero = (id, nome, inicial, minimo, maximo, passo = "any") =>
  ({id, nome, inicial, minimo, maximo, passo});

export const ferramentas = {
  conversor: {nome:"Converter MATLAB", detalhe:"Gere código Python e veja até onde seu projeto pôde ser convertido.", tipo:"arquivo"},
  editor: {nome:"Editor Python", detalhe:"Abra, edite e teste os scripts no Python da toolbox.", tipo:"editor"},
  inventario: {nome:"Inventariar projeto", detalhe:"Localize scripts, modelos Simulink e dependências em arquivos compactados.", tipo:"arquivo"},
  cascata: {nome:"Controle em cascata", detalhe:"Veja o que muda ao medir e corrigir a vazão de aquecimento antes que a temperatura do tanque varie.", campos:[
    numero("referencia","Referência de temperatura (u.t.)",1,.1,10),
    numero("perturbacao","Perturbação no atuador (u.c.)",.5,-5,5),
    numero("tau_atuador","Constante de tempo do atuador (s)",2,.5,8)]},
  limite_cruzado: {nome:"Razão e limite cruzado", detalhe:"Calcule a vazão seguidora e veja como os seletores coordenam ar e combustível quando a carga do forno muda.", campos:[
    numero("degrau","Aumento da demanda (%)",30,5,60),
    numero("tau_ar","Constante de tempo da malha de ar (s)",5,.5,12)]},
  controle_razao: {nome:"Controle de razão", detalhe:"Exemplo 1 do notebook: forno de reaquecimento com malhas de gás e de ar. Mude demanda, razão, λ, damper, ruído e limites do ar e compare as quatro estratégias painel a painel.", tipo:"razao"},
  feedforward: {nome:"Controle feedforward", detalhe:"Meça a queda da alimentação do compressor e compare só PI, só antecipação e as duas ações juntas.", tipo:"antecipacao"},
  smith: {nome:"Preditor de Smith", detalhe:"Explore o efeito do tempo morto no seguimento da referência.", campos:[
    numero("referencia","Referência",1,.1,10), numero("atraso","Tempo morto (s)",5,0,12)]},
  faixa_dividida: {nome:"Controle de faixa dividida", detalhe:"Use um único PI para alternar entre aquecimento e resfriamento ao redor de um ponto de operação.", campos:[
    numero("referencia","Referência positiva (u.t.)",1,.1,3)]},
  controle_faixa: {nome:"Controle split-range", detalhe:"Exemplo 1 do notebook: ambiente aquecido por água quente e aquecedor elétrico. Mude referências, temperatura externa, λ, ruído e limites do aquecedor, compare só água, divisão pelos ganhos e divisão pelos controladores painel a painel e veja por que cada arranjo responde como responde.", tipo:"faixa"},
  seletivo: {nome:"Controle seletivo", detalhe:"Compare o rastreamento com a atuação seletiva que protege um limite.", campos:[
    numero("limite","Limite de proteção",.8,.2,2)]},
  inferencial: {nome:"Controle inferencial", detalhe:"Estime a concentração pela temperatura e compare o efeito de laudos atrasados no controle.", tipo:"inferencial"},
  adaptativo: {nome:"Controle adaptativo", detalhe:"Compare o PI fixo e o PI escalonado enquanto o nível atravessa diferentes regiões do tanque cônico.", campos:[
    numero("nivel","Nível inicial (m)",3,3,9), numero("referencia","Referência aos 10 min (m)",9,3,10),
    numero("retorno","Referência aos 160 min (m; 0 mantém a anterior)",4,0,10),
    numero("duracao","Duração do ensaio (min)",300,100,300,1), numero("lambda","Tempo desejado λ (min)",12,4,40), numero("limite","Vazão máxima (m³/min)",3.9192,.5,3.9192),
    numero("vies","Desvio da medição (m)",0,-.5,.5), numero("ruido","Desvio padrão do ruído (m)",0,0,.2),
    numero("descarga","Fator da descarga aos 80 min",1,.7,1.3), numero("carga","Vazão adicional aos 80 min (m³/min)",0,-.3,.3),
    numero("antiwindup","Proteção integral (1 ligada, 0 desligada)",1,0,1,1)]},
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
