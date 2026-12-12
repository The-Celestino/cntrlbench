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
