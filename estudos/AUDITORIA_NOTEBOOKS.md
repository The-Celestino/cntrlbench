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
