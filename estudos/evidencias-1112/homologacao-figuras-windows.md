# Homologação dirigida: figuras e pacote Windows

Base do PR #6: `2b1440c`. Esta rodada corrigiu apenas a saída dos notebooks em
modo de auditoria. `MPLBACKEND=Agg` fazia `plt.show()` emitir aviso sem gerar
`image/png`; o backend inline produziu PNG no mesmo ensaio. A auditoria agora
falha se Cascata ou Smith não gerar figura e verifica especificamente a célula
`smith-monografia-ensaio`, consumida por `gerar_paginas.py`.

| Verificação | Resultado observado |
| --- | --- |
| Auditoria isolada de Cascata e Smith | Ambos executaram; 7 e 9 PNGs, respectivamente; 1 PNG na célula `smith-monografia-ensaio`. |
| Conteúdo dos cadernos | Fontes das células preservadas nas três cópias; contadores, saídas e estado salvo dos widgets foram reexecutados. Nenhuma ocorrência de `FigureCanvasAgg` restou nos dois arquivos. |
| Figura pública de Smith | Regenerada diretamente da célula conferida; arquivo `docs/assuntos/figuras/smith-monografia.png` produzido. |
| Dois ZIPs | Reconstruídos; `auditar_notebooks.py --somente-pacotes` passou e o ZIP Windows foi extraído com `testzip()` sem erro (143 entradas). |
| Iniciador Windows do ZIP extraído | `1 - Abrir CntrlBench.cmd /classico --sem-navegador --porta 8766` criou o ambiente, preparou as dependências e iniciou o servidor local. |
| Cascata na interface extraída | Troca para perturbação D2 alterou o IAE de 18,67 para 20,22 na cascata, contra 186,4 na malha simples; CSV exportado. |
| Seletivo na interface extraída | Limite de nível 5 → 6 cm alterou o mínimo atingido de 4,995 → 5,995 cm e a vazão final de 1,914 → 2,063 L/min; JSON exportado. |
| Smith na interface extraída | Atraso real 29 → 45 s alterou o IAE com preditor de 471,5 → 569,6 °C·s; gráfico SVG com 6 curvas e CSV exportado. |
| Colab autenticado | Cascata executou 19 células de código em sessão Google conectada; o widget de cenário mudou para perturbação D2 e recalculou a saída. |

Os arquivos exportados foram abertos depois do download: `controle-cascata.csv`
tem 11 colunas, `tempo-morto.csv` tem 13 colunas e
`controle-seletivo.json` é JSON válido com parâmetros, controladores e casos.
Uma nova navegação do navegador para os cadernos Seletivo e Smith no Colab
falhou antes da abertura; não há resultado de widget em nuvem para esses dois.

As três telas foram testadas a partir dos arquivos extraídos no Windows. A
abertura em um computador sem Python instalado, assim como Colab em Seletivo e
Smith, ainda não foi coberta por esta rodada. A execução dos notebooks removeu
temporariamente linhas `%pip` porque as dependências já estavam no ambiente de
teste; essa remoção não foi gravada nos arquivos publicados.
