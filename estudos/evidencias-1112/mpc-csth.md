# MPC: trilha de estudo e benchmark CSTH

Base: `5498e03`. Escopo: módulo preditivo, sem mudanças no README geral,
nas estratégias clássicas, no LQR ou no LQI.

## Organização

| Etapa | O que fica junto | Papel dos materiais existentes |
| --- | --- | --- |
| 1. Prever e decidir | Horizonte móvel, predição em blocos, função objetivo e primeira ação com restrições | `mpc-integrado` é a entrada principal; visões curtas de predição e lei permanecem como consulta. |
| 2. Sintonizar e verificar | `p`, `m`, pesos, limites, casos de desajuste e atrasos | Tanque da disciplina preservado; sintonia fica como consulta e o CSTH exemplifica uma planta piloto independente. |
| 3. Comparar custo econômico | Tarifas e energia versus rastreamento | O exercício econômico continua separado porque muda o objetivo, não apenas a sintonia. |

O catálogo agrupa os quatro cadernos de fundamentos em uma seção de
consulta, preservando os links anteriores. O estudo integrado continua a
preservar o MPC incremental, a integral com anti-windup e a distinção entre
2.257 e 22.570 kJ/kg. O mapa de origem em `estudos/origem-notebooks.md`
associa estados estacionários, Jacobiana e representação do tanque aos
estudos de MPC; isso não demonstra paridade com todas as malhas Simulink.

## Escolha do artigo

A fonte é [Thornhill, Patwardhan e Shah (2008)](https://doi.org/10.1016/j.jprocont.2007.07.006),
Tabela 2 e §7.2; há [PDF institucional](https://spiral.imperial.ac.uk/entities/publication/906cd609-2de3-418b-b68c-60f2fd965331)
e [material dos autores](https://zenodo.org/records/10093059). O artigo traz
matrizes, dois pontos de operação, atrasos e um acervo experimental. Foi
preferido a um novo trocador por manter uma ponte com nível/temperatura da
disciplina e permitir checagens numéricas independentes. O acervo
experimental não foi reproduzido nem redistribuído neste lote.

Escolhemos o ponto 1, com água fria e vapor. O controlador mantém os
atrasos de 1 s e 8 s em uma grade de 1 s e recalcula a cada 5 s. O ensaio
pressupõe estado conhecido e usa o modelo linear também para simular a
planta. Não é uma réplica do ensaio experimental, não calcula observador de
estado e não comprova robustez longe do equilíbrio.

## Evidência

Kernel limpo: ganho estático conferido contra as funções de transferência
publicadas (tolerância de 1% para arredondamento), atrasos verificados na
grade e predição matricial comparada à recorrência. Limites absolutos e
de incremento foram verificados a cada amostra. No ensaio de 260 s, o IAE
térmico foi 47,63, 47,59 e 74,76 mA·s, respectivamente: (60 s, 0,55 mA),
(120 s, 0,55 mA) e (120 s, 0,22 mA). A diferença entre horizontes foi menor
do que o efeito de limitar a velocidade da válvula neste ensaio.

O caderno está pronto para Jupyter local. A execução real no Colab e a
instalação no Windows sem Python não são comprovadas por estes testes.

## Conferência com os arquivos da disciplina

No arquivo `materias disciplina.zip`, a pasta do tanque está dentro do
pacote `tanque_aquecimento-MPC-FF (1).zip`. A inspeção dos originais
identificou `estados_estacionario.m`, `tanque.m`, `matrizes_jacob.m`
e `sim_tanque_MPC.mdl`. No script da Jacobiana, o modelo do tanque tem
horizontes 15 e 2, amostragem de 0,1 min, válvulas 1 e 3 manipuladas,
entrada 2 medida (MD) ou não medida (UD), e saídas 1 e 2 medidas.
Ele sustenta a trilha integrada de equilíbrio, predição e simulação com e
sem perturbação medida; não exige um caderno obrigatório separado para
cada assunto. A parte econômica permanece como extensão separada.
Não foram executados MATLAB nem Simulink nesta revisão.

O servidor do ZIP Windows extraído também foi iniciado em Windows com
Python disponível; retornou o novo notebook byte a byte e o JavaScript
da Toolbox declarou o atalho local. Os dois ZIPs passaram na auditoria
de paridade; cinco testes editoriais passaram. Colab continua não
verificado nesta revisão.
