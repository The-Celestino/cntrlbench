# CntrlBench · Ferramentas para Controle

Traga um projeto MATLAB para Python, confira o código gerado e use as plantas da toolbox para estudar como um processo responde a mudanças de carga, atuação e sintonia.

[Baixar para Windows](https://the-celestino.github.io/cntrlbench/downloads/Toolbox-Controle-Avancado.zip) · [Site do CntrlBench](https://the-celestino.github.io/cntrlbench/) · [Notebooks e Colab](https://the-celestino.github.io/cntrlbench/notebooks.html)

**Créditos.** Desenvolvida no componente ENGF96 - Controle Avançado e Multivariável por Breno Conceição, Maurício Vicente e Rafael Araújo, sob orientação de Márcio Martins e Fernando Calhau.

## Por onde começar

| O que você quer fazer | Onde abrir |
| --- | --- |
| Converter um arquivo ou projeto próprio e executar o Python gerado | [Toolbox para Windows](https://the-celestino.github.io/cntrlbench/downloads/Toolbox-Controle-Avancado.zip) |
| Estudar um conceito, conferir uma equação ou salvar o estudo em PDF | [Biblioteca](https://the-celestino.github.io/cntrlbench/assuntos/) |
| Reproduzir uma simulação e editar o modelo ou os gráficos | [Catálogo de notebooks](https://the-celestino.github.io/cntrlbench/notebooks.html) |
| Descobrir quais plantas do Simulink já rodam em Python | [Plantas e cobertura do acervo](https://the-celestino.github.io/cntrlbench/plantas.html) |
| Montar e exportar um diagrama de blocos | [Maker no navegador](https://the-celestino.github.io/cntrlbench/maker.html) |

### Primeiro projeto na toolbox

1. Extraia o ZIP inteiro e abra **1 - Abrir CntrlBench.cmd**. O iniciador reutiliza Python 3.11, 3.12 ou 3.13. Se faltar uma versão compatível no Windows x64, instala o Python incluso para a conta atual. A primeira execução precisa de internet para instalar as dependências. [Guia de instalação e solução de problemas](https://the-celestino.github.io/cntrlbench/guia-zip.html).
2. Em **Converter MATLAB**, envie o arquivo ou o pacote da planta. Confira os arquivos gerados e abra **Como estas operações foram convertidas** para inspecionar funções de apoio, como o equivalente de **step**.
3. Clique em **Abrir no Editor Python** para rodar o arquivo e ver a saída e os gráficos. Para conferir equivalência, execute com as mesmas entradas, condições iniciais e instantes de amostragem do MATLAB ou Simulink e compare os resultados.
4. Para estudar o efeito de uma mudança antes de aplicá-la, use um ensaio em **Controle de processos**, **Modelos e análise** ou **Controle moderno**. Cada ensaio inclui um caminho para o estudo público ou notebook correspondente.

A conversão automática cobre um subconjunto de MATLAB e Simulink. O relatório informa o que foi traduzido e o que depende de revisão. A toolbox também inclui modelos portados diretamente dos balanços e dos blocos, como o reator, o trocador e o tanque aquecido. [Manual do aplicativo](toolbox-controle/LEIA-ME.md).

## Todos os estudos e notebooks

Abra o Jupyter a partir da tabela. Para usar o Colab ou baixar apenas um arquivo, entre no [catálogo de notebooks](https://the-celestino.github.io/cntrlbench/notebooks.html). O [ZIP da coleção](https://the-celestino.github.io/cntrlbench/downloads/CntrlBench-Notebooks.zip) inclui os notebooks e as dependências.

| Assunto | Biblioteca | Notebook |
| --- | --- | --- |
| Controle em cascata | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/cascata.html) | [Jupyter](https://colab.research.google.com/drive/1DL_IT31vuZlPD-ucW4nbAQiFncpyqxQq?usp=sharing) |
| Controle por antecipação | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/feedforward.html) | [Jupyter](https://colab.research.google.com/drive/1OSgaS5oqs5oMoAcEoVdJBusCfVctIN_M?usp=sharing) |
| Razão e limite cruzado | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/razao.html) | [Jupyter](https://colab.research.google.com/drive/10n0uVTn5Ut-QeZcDL3-xAuHlwpInwKGu?usp=sharing) |
| Controle por faixa dividida | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/faixa-dividida.html) | [Jupyter](https://colab.research.google.com/drive/1OiVavtv8fsr-0tb0vVfrerqfLr4gXF35?usp=sharing) |
| Controle seletivo | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/seletivo.html) | [Jupyter](https://colab.research.google.com/drive/18ki5233MPl91dZnV2LKfgJOtqGTd5ev1?usp=sharing) |
| Controle por restrições | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/override.html) | [Jupyter](docs/downloads/notebooks/override.ipynb) |
| Tempo morto e preditor de Smith | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/tempo-morto.html) | [Jupyter](docs/downloads/notebooks/tempo-morto.ipynb) |
| Controle inferencial | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html) | [Jupyter](docs/downloads/notebooks/inferencial.ipynb) |
| Controle adaptativo | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/adaptativo.html) | [Jupyter](docs/downloads/notebooks/adaptativo.ipynb) |
| Controle multivariável (destilação binária; [Wood e Berry, 1973](https://doi.org/10.1016/0009-2509(73)80025-9)) | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/multivariavel.html) | [Jupyter](docs/downloads/notebooks/multivariavel.ipynb) |
| Alocação de polos | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/alocacao-polos.html) | [Projeto integrado em Jupyter](docs/downloads/notebooks/projeto-estados.ipynb) |
| Servomecanismo e ação integral | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/servomecanismo.html) | [Projeto integrado em Jupyter](docs/downloads/notebooks/projeto-estados.ipynb) |
| Observadores de estado | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/observadores.html) | [Projeto integrado em Jupyter](docs/downloads/notebooks/projeto-estados.ipynb) |
| Otimização de processos | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/otimizacao.html) | [Estudo integrado em Jupyter](docs/downloads/notebooks/otimizacao-estacionaria.ipynb) |
| Regulador linear quadrático | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/lqr.html) | [Jupyter](docs/downloads/notebooks/lqr.ipynb) |
| MPC — estudo integrado | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-visao-geral.html) | [Jupyter](docs/downloads/notebooks/mpc-integrado.ipynb) |
| MPC e horizonte móvel | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-visao-geral.html) | [Jupyter](docs/downloads/notebooks/mpc-visao-geral.ipynb) |
| Predições SISO e MIMO | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-predicoes.html) | [Jupyter](docs/downloads/notebooks/mpc-predicoes.ipynb) |
| Lei de controle preditivo | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-lei.html) | [Jupyter](docs/downloads/notebooks/mpc-lei.ipynb) |
| Sintonia do MPC | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-sintonia.html) | [Jupyter](docs/downloads/notebooks/mpc-sintonia.ipynb) |
| MPC e otimização econômica | [Estudo](https://the-celestino.github.io/cntrlbench/assuntos/mpc-economico.html) | [Jupyter](docs/downloads/notebooks/mpc-economico.ipynb) |
| Identificação do tanque aquecido | [Estudo](https://the-celestino.github.io/cntrlbench/plantas.html#identificacao) | [Jupyter](docs/downloads/notebooks/identificacao-sistemas.ipynb) |
| Tanque de carga da PROTEC | [Estudo](https://the-celestino.github.io/cntrlbench/plantas.html#cobertura) | [Jupyter](docs/downloads/notebooks/planta-protec.ipynb) |
| Reator e trocador da PROTEC | [Estudo](https://the-celestino.github.io/cntrlbench/plantas.html#reator) | [Jupyter](docs/downloads/notebooks/protec-reator-trocador.ipynb) |

### Dossiês e materiais de referência

Os seis dossiês de controle clássico guardam ensaios, figuras de referência, bibliografia e os dados dos casos originais.

- [Cascata e refervedor](estrategias/01_controle_cascata/)
- [Antecipação no compressor](estrategias/02_antecipacao/)
- [Razão e limite cruzado no forno](estrategias/03_razao_limites_cruzados/)
- [Faixa dividida no aquecimento](estrategias/04_split_range/)
- [Controle seletivo e proteção de nível](estrategias/05_controle_seletivo/)
- [Tempo morto e preditor de Smith na PD3](estrategias/06_tempo_morto_smith/)
- [Materiais de identificação](materiais_comuns/) e [origem dos modelos e notebooks](estudos/origem-notebooks.md)

## Organização do repositório

| Pasta | Conteúdo |
| --- | --- |
| [toolbox-controle](toolbox-controle/) | Aplicativo local, conversor, editor Python, simulações, Maker e testes |
| [docs](docs/) | GitHub Pages, biblioteca e downloads públicos |
| [estudos](estudos/) | Fontes da biblioteca e geradores do site e do ZIP |
| [estrategias](estrategias/) | Dossiês originais de controle clássico |
| [materiais_comuns](materiais_comuns/) | Dados e materiais de identificação |

Para atualizar a distribuição, execute da raiz depois de versionar as fontes que devem entrar no pacote.

```text
python estudos/gerar_paginas.py
python estudos/empacotar_toolbox.py
```

O GitHub Pages publica a pasta **docs** da branch **main**.

## Identificação

Os ensaios simulados incluem ruído. Para cada canal:

1. Ajustar P1D, P2D e P3D por mínimos quadrados no primeiro ensaio.
2. No segundo, escolher o modelo de menor ordem até 1 ponto percentual do melhor FIT.
3. Validar no terceiro, sem reajustar parâmetros.

P1D/P2D/P3D têm 1/2/3 polos reais estáveis, atraso estimado e 3/4/5 parâmetros livres. A tolerância de 1 ponto percentual é um critério de seleção, não um teste estatístico.

```math
FIT=100\left(1-\frac{\lVert y-\hat y\rVert_2}{\lVert y-\bar y\rVert_2}\right),\qquad
RMSE=\sqrt{\frac{1}{N}\sum_{k=1}^{N}(y_k-\hat y_k)^2}.
```

FIT pode ser negativo; RMSE tem a unidade da saída. Para PI-IMC, reduzir o modelo mantendo ganho e atraso e usando a soma das constantes de tempo:

```math
\tau_{eq}=\sum_i\tau_i,\qquad
\hat G_{eq}(s)=\frac{K e^{-\theta s}}{\tau_{eq}s+1}.
```

A redução preserva ganho estático e primeiro momento. A simulação usa a planta completa.

Para dados próprios, usar `usar_ensaio_externo=True` e fornecer `ajuste_<canal>.csv`, `escolha_<canal>.csv` e `validacao_<canal>.csv` em `dados_ensaio/`. Colunas: `tempo,entrada,saida`; amostragem uniforme e desvios do ponto de operação, começando em equilíbrio. Manter as unidades do caso. Os candidatos consideram ganhos positivos e polos reais; a entrada é mantida entre amostras e atrasos fracionários usam interpolação.

## Referências

- Rivera, D. E.; Morari, M.; Skogestad, S. (1986). *Internal Model Control. 4. PID Controller Design*. [DOI](https://doi.org/10.1021/i200032a041).
- [PI-IMC para primeira ordem com atraso — APMonitor/BYU](https://www.apmonitor.com/pdc/index.php/Main/ProportionalIntegralControl).
- MathWorks: [modelos de processo](https://www.mathworks.com/help/ident/ref/idproc.html), [FIT](https://www.mathworks.com/help/ident/ref/compare.html) e [validação](https://www.mathworks.com/help/ident/ug/validating-models-after-estimation.html).
