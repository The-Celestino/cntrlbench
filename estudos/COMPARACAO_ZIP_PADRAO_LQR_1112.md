# Comparação inicial do pacote `estrategias_padrao_lqr.zip`

Base: `main` em `a2525ef`. A comparação abaixo considera somente os cinco
`toolbox.ipynb` pedidos. Contagens de figuras referem-se a saídas PNG salvas,
não à qualidade nem à execução atual dos notebooks.

| Assunto | Células no ZIP | Células na main | PNGs no ZIP | PNGs na main |
| --- | ---: | ---: | ---: | ---: |
| Multivariável | 35 | 50 | 11 | 10 |
| Inferencial | 24 | 38 | 5 | 4 |
| Adaptativo | 21 | 30 | 5 | 5 |
| Projeto em espaço de estados | 30 | 18 | 5 | 0 |
| Otimização estacionária | 26 | 16 | 3 | 0 |

Os cinco cadernos têm fontes diferentes; nenhum é uma cópia simples da `main`.
Mais células ou figuras não demonstram, por si, maior correção técnica. A etapa
seguinte é executar cada variante em kernel limpo, conferir fórmulas, referências,
gráficos e dependências, e só então decidir se algum trecho deve ser incorporado.
Nenhum dos cinco arquivos foi substituído neste checkpoint. LQR e LQI permanecem
fora do escopo desta comparação.

## Execução em kernel limpo

Depois de instalar `pandas` no ambiente de teste, as dez execuções passaram:
cada caderno do ZIP foi executado em sua pasta extraída e cada caderno da
`main` em sua pasta canônica. As linhas `%pip` foram omitidas apenas na cópia
em memória porque as dependências já estavam instaladas. O backend inline
gerou as seguintes figuras durante a execução:

| Assunto | ZIP | main |
| --- | ---: | ---: |
| Multivariável | 11 | 10 |
| Inferencial | 5 | 7 |
| Adaptativo | 5 | 9 |
| Projeto em espaço de estados | 5 | 4 |
| Otimização estacionária | 3 | 2 |

O ZIP traz notas “Como ler” em cada estudo e mais figuras salvas nos dois
últimos. A `main` traz mais células de ensaio e mais verificações explícitas
nos três primeiros; seus cadernos de estados e otimização também geram figuras
quando executados. Os modelos, a narrativa e as fontes das duas versões
diferem. A execução confirma que o código roda no ambiente testado, mas não
prova equivalência dos resultados nem valida as referências em fonte primária.
Essa foi a conclusão provisória do primeiro checkpoint. A revisão seguinte
comparou a estrutura e executou os candidatos integrados. A decisão final está
registrada abaixo. Nenhuma dessas execuções prova equivalência com MATLAB.

## Decisão após a revisão dos cinco estudos

| Assunto | Decisão | Execução do candidato em kernel limpo |
| --- | --- | --- |
| Multivariável | Estudo do ZIP como eixo principal, com o caso complementar do tanque aquecido da `main` ao final | 51 células, 13 PNGs, sem erro |
| Inferencial | Estudo do ZIP como eixo principal, com o exemplo anterior de Kalman ao final; demais ensaios anteriores preservados em `estudo_complementar.ipynb` | 33 células, 6 PNGs, sem erro |
| Adaptativo | Estudo do ZIP como principal; versão anterior de cinco pontos de operação preservada em `estudo_complementar.ipynb` | 21 células, 5 PNGs, sem erro |
| Projeto em espaço de estados | Estudo do ZIP substituiu o principal nas três cópias | 30 células, 5 PNGs, sem erro |
| Otimização estacionária | Estudo do ZIP substituiu o principal nas três cópias | 26 células, 3 PNGs, sem erro |

Os candidatos dos três primeiros foram criados em pasta temporária, validados
com `nbformat` e executados com `nbclient`. As linhas `%pip` foram omitidas
somente da cópia em memória, pois as dependências já estavam instaladas. Os
dois últimos foram também executados a partir dos caminhos canônicos após a
cópia. A execução confirma integridade e reprodução local dos exemplos, mas
não valida comparações com MATLAB nem todos os cenários físicos possíveis.

As três cópias distribuídas de cada notebook principal (fonte, download do site
e Toolbox local) receberam o mesmo arquivo. Os estudos complementares ficam
em `estrategias/` e são ligados nos READMEs dos respectivos assuntos. O site e
as simulações da Toolbox não foram alterados neste lote: eles continuam a
descrever os modelos já existentes.

Os dois ZIPs foram reconstruídos após as substituições. `auditar_notebooks.py
--somente-pacotes` passou; `ZipFile.testzip()` não encontrou corrupção e os
cinco notebooks de cada pacote têm os mesmos bytes das cópias para download.
Na primeira repetição do Multivariável a partir da pasta canônica, a execução
demorou após abrir o painel de `ipywidgets` e foi interrompida. A segunda
repetição, com registro das células, concluiu até a última célula sem erro,
incluindo o painel e o estudo do tanque aquecido. Os arquivos CSV gerados pelo
teste foram retirados do worktree. Commit local não significa deploy.
