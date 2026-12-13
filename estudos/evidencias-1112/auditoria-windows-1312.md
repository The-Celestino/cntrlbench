# Auditoria da Toolbox Windows em 13/12/2026

Base: 9a39f0b, com os PRs #8–#10 já integrados. Auditoria em branch separada.

## Checkpoint inicial

- ZIP Windows extraído. Entradas prioritárias: Adaptativo, Inferencial, Multivariável e Restrições.
- Inventário da navegação: início, conversor, editor, inventário, Cascata, Razão e limite cruzado, Faixa dividida, Feedforward, Smith, Seletivo, Restrições, Inferencial, Adaptativo, Multivariável, Identificação, Tanque cônico, Reator PROTEC, Trocador PROTEC, Robustez, Projeto em espaço de estados, Otimização estacionária, LQR, LQI, MPC, Maker e Guia.
- A auditoria dos pacotes sinalizou divergência de projeto-estados.ipynb. O commit a28c90e atualiza a cópia do Pages e deixa as cópias distribuídas anteriores. Conferir o conteúdo das células antes de sincronizar.

## Interface no ZIP extraído

O iniciador da raiz criou o ambiente local e subiu a aplicação com /classico. Todas as 26 telas listadas acima foram abertas no navegador. Esta abertura verifica navegação e renderização inicial.

| Laboratório | Controle alterado | Saída nominal → variada |
| --- | --- | --- |
| Adaptativo | Altura 73 → 74 cm | IAE fixo/escalonado: 3904,1884/5069,3157 → 3792,9384/4954,6851 cm·s |
| Inferencial | Massa 5 → 6 | IAE do soft sensor: 0,7731 → 0,7521 mol/mol·min |
| Multivariável | Ganho k11 12,8 → 13,8 | IAE de topo com desacoplador: 35,4429 → 30,6281 p.p.·min |
| Restrições | Raio 0,1 → 0,2 m | Nível mínimo sem proteção: 0,1462 → 0,4490 m |

Nos quatro casos as curvas mudaram, Restaurar exemplo recuperou os indicadores nominais e CSV/JSON foram baixados e lidos. Os CSVs tinham, respectivamente, 3600, 3603, 8002 e 7203 registros, sem linhas com número de colunas divergente. Os quatro notebooks de referência são iguais nas cópias local e web. O IAE nominal de Adaptativo também coincide, ao arredondar, com o observado anteriormente no Colab.

- Responderam a parâmetros em navegador: Cascata, Feedforward, Razão, Smith, Seletivo e Projeto em espaço de estados.
- Concluíram o caso padrão de interface: Identificação, Tanque cônico, Reator e Trocador PROTEC, Robustez, LQI e Otimização estacionária. Faixa dividida concluiu um caso alterado. Uma comparação numérica das séries desses casos segue pendente.
- O exemplo do Conversor gerou Python e executou no Editor. O Maker adicionou um bloco e baixou o projeto. Inventário, MPC e LQR abriram. Ainda faltam inventário com arquivo próprio e comprovação de curva alterada em MPC e LQR nesta versão.
- Em largura estreita, o conteúdo das tabelas dos quatro laboratórios empurrava a página. A regra compartilhada agora contém a rolagem nas tabelas. Reteste a 390 px efetivos: largura do documento de 380 px com barra vertical, sem rolagem horizontal externa. A figura da coluna mediu 342 × 281 px para um original de 789 × 649 px.
- Projeto em espaço de estados: o commit a28c90e acrescentou o selo do Colab e alterou o título. As fontes das células de código eram idênticas. A cópia web foi sincronizada com os ZIPs, que passaram na auditoria de integridade e paridade.
