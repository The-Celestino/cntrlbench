# Auditoria de notebooks — 11/12/2026

Base verificada: `caec5555bc28e923e3dc1f5574305bed9dee677f`. O arquivo de trabalho ZIP fornecido contém blobs idênticos aos da main para todos os 11 notebooks e os módulos/testes MPC executados abaixo. Os resultados são de kernel Jupyter local, Python 3.13, backend Agg, sem python-control ou ipywidgets. Não houve modificação de LQR/LQI nem de resultados numéricos dos modelos originais.

## Execução real

| Notebook | Células de código | Resultado |
|---|---:|---|
| mpc-visao-geral | 10 | OK |
| mpc-predicoes | 5 | OK |
| mpc-lei | 4 | OK |
| mpc-sintonia | 5 | OK |
| mpc-economico | 4 | OK |
| override | 13 | OK |
| inferencial | 15 | OK |
| adaptativo | 12 | OK |
| multivariavel | 22 | OK |
| projeto-estados | 8 | OK |
| otimizacao-estacionaria | 7 | OK |
| Total | 105 | 11/11 |

Os notebooks foram executados independentemente com nbclient e kernel Python 3, incluindo suas asserções. Os 10 testes unitários de MPC passaram. Execute a partir de toolbox-controle: `python -m unittest mpc.teste_mpc mpc.teste_tanque_disciplina -v`. Não execute os testes do pacote a partir de sua própria pasta, pois mpc.py pode ocultar o namespace mpc.

## Distribuição e paridade

Os cinco cadernos MPC passam a estar também em toolbox-controle/notebooks, reutilizando os blobs exatos das versões web, sem modificar a implementação. O pacote de notebooks publicado ainda contém versões antigas de adaptativo, inferencial, multivariavel e override; a distribuição Windows contém uma versão antiga de Estudos-ENGF96.ipynb e não inclui todos os cadernos novos. Os ZIPs devem ser regenerados e verificados antes da homologação. A atualização de arquivos binários do pacote não foi possível pelo conector nesta rodada.

## Pendências científicas e pedagógicas

- O modelo de tanque aquecido em mpc-visao-geral e toolbox-controle/mpc/tanque_disciplina.py utiliza 2.257e4 kJ/kg como coeficiente de condensação. A entalpia de vaporização da água a aproximadamente 100 °C é 2.257e3 kJ/kg. O valor legado foi preservado para não alterar a reprodução dos ensaios; a escala deve ser reconciliada com os arquivos originais, com a pressão e unidades de vapor, e com o ponto de operação antes de afirmar validade termodinâmica. Referência: https://www.nist.gov/srd/nistir-5078 .
- O livro de Rawlings, Mayne e Diehl está disponível em https://sites.engineering.ucsb.edu/~jbraw/mpc/ . O material é referência metodológica; não comprova que parâmetros específicos do tanque sejam de uma planta real.
- Os cinco notebooks de MPC ainda são separados. Uma integração deverá preservar os exemplos de cada um, explicitar as matrizes de previsão, horizontes e restrições, e testar a sequência unificada e o desajuste do modelo.
- Os seis notebooks clássicos que exigem python-control e ipywidgets ainda precisam ser reexecutados com suas dependências. Não foi possível instalar pacotes neste ambiente sem acesso à rede. A sessão real Colab, os widgets e a inspeção visual dos gráficos e diagramas permanecem pendentes.

O utilitário estudos/auditar_notebooks.py permite repetir a execução em kernels independentes; a opção --pacotes confere as cópias locais e os arquivos publicados. O script não altera notebooks nem LQR.


## Continuação — estudo integrado de MPC

O simulador do tanque aceita agora coeficiente térmico de projeto, coeficiente efetivo da planta e condição inicial explícitos; o padrão anterior permanece compatível. A função de viabilidade estacionária retorna os comandos requeridos e a adequação aos limites. A referência física de 2257 kJ/kg conduz a 40,53995 °C no ponto nominal; o cenário legado conduz a 45,39952 °C. Manter esse último alvo com a referência física, alimentação de 10 m³/min e entrada a 40 °C requer 100 kg/min de vapor, acima do limite de 80 kg/min.

O novo `mpc-integrado.ipynb` contém 15 células (7 de código), usa um cenário físico factível e reúne balanços, previsão matricial, QP de caixa por enumeração de conjuntos ativos, comparação com SciPy, sintonia, perturbação medida, mismatch e penalização econômica. Os cinco notebooks anteriores permanecem como aprofundamento; a ação integral e o MPC incremental não foram fundidos integralmente no novo caderno. As cópias web e local têm SHA de blob idêntico `37e853ffdf2c7cda8d1363191f351eab8f559c06`. O catálogo, a página de horizonte móvel, o README, o gerador de páginas e o script de auditoria foram atualizados.

### Verificação numérica independente

Foi executada uma reprodução local do núcleo matemático do novo caderno, não a execução integral do arquivo publicado. Passaram: resíduos de equilíbrio, Jacobiana de estados por diferenças centrais, previsão por recorrência, comparação do QP próprio com mínimos quadrados limitados em dois cenários (incluindo saturação) e comparação do custo econômico com L-BFGS-B. Oito simulações de malha fechada mantiveram níveis positivos, valores finitos e comandos dentro dos limites.

| Ensaio | IAE térmico (°C·min) | Massa de vapor (kg) |
|---|---:|---:|
| p=8 | 0,222 | 179,55 |
| p=15 | 0,224 | 179,49 |
| Peso de variação 10 | 0,315 | 178,40 |
| Sem medição da carga | 1,631 | 209,27 |
| Planta linear | 0,133 | 178,91 |
| Eficiência térmica -20% | 1,691 | 188,26 |
| Penalização econômica 0,1 | 0,482 | 174,12 |
| Penalização econômica 1 | 2,938 | 125,85 |

Esses resultados são específicos do ensaio simulado e não implicam desempenho ou economia industrial. O custo econômico é uma penalização adicional de rastreamento, não uma formulação econômica completa.

O ambiente local não resolveu github.com; foi possível publicar pelo conector, mas não clonar e executar o arquivo publicado de ponta a ponta. Permanecem pendentes a execução integral em Jupyter e Colab, a revisão científica/editorial dos cadernos anteriores, a inspeção visual, a homologação da interface Windows e a reconstrução efetiva dos ZIPs. O gerador está preparado para incluir o novo caderno, mas ainda não foi executado. LQR e LQI não foram alterados.

Comando de retomada: `python estudos/auditar_notebooks.py --notebooks mpc-integrado`, a partir da raiz do repositório com as dependências instaladas. Depois, executar a auditoria completa e a geração de pacotes existente.


## Segunda continuação — ação integral e distribuição (11/12/2026)

A versão integrada de MPC agora contém a parametrização incremental, integração explícita do erro, transformação exata de limites de amplitude, anti-windup conservador e ensaios de saturação. A reprodução local do núcleo incremental obteve erro final térmico de 0,00683 °C sem integral na planta nominal e 0,12457 °C com eficiência térmica de 80%; com integral, os erros foram inferiores a 10⁻³ °C em ambos os ensaios factíveis. No ensaio inviável, vapor saturado em 80 kg/min e erro final de 6,854 °C; o acumulador permaneceu limitado. Não se conclui estabilidade geral nem validação industrial.

Foi feita revisão editorial de multivariável, adaptativo, inferencial e restrições, com sincronização dos notebooks nas três pastas. O ensaio MPC histórico foi identificado como legado; o site e a toolbox local apontam para o estudo integrado e o diagrama vetorial documenta o fluxo de sinais. Atribuições bibliográficas legítimas foram mantidas. Foram acrescentados os nove cadernos clássicos e complementares que faltavam como arquivos individuais na toolbox local. LQR/LQI não foram editados.

### Primeira execução real em GitHub Actions

[Execução 48708273410](https://github.com/The-Celestino/cntrlbench/actions/runs/48708273410), commit 9b9e6cc: 21 de 27 notebooks passaram, inclusive o novo MPC integrado. Cinco falharam por ausência de pandas (adaptativo, inferencial, otimizacao-estacionaria, override, projeto-estados); faixa-dividida falhou na leitura de dados de entrada, em diretório compartilhado. Em Windows, instalação de dependências, testes unitários MPC e compilação Python passaram. Isso não constitui homologação gráfica do instalador ou da interface.

O commit 5b6d9f1 inclui pandas, isola o diretório de execução de cada caderno e dá à faixa dividida pasta própria e seleção explícita dos recursos. Os testes precisam ser repetidos sobre a revisão atual; o resultado anterior não se aplica automaticamente ao novo commit. O workflow de homologação somente publica os dois ZIPs se a execução dos notebooks, os testes Windows, a integridade e a paridade dos pacotes passarem e a main ainda corresponder à revisão testada. A sessão real de Colab e a inspeção visual de todas as imagens/diagramas continuam pendentes.
