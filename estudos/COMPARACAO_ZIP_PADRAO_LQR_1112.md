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
Por isso, a decisão deste lote é **preservar os cinco cadernos da `main`** e
avaliar a incorporação seletiva das notas e demonstrações do ZIP em uma revisão
de conteúdo. Nenhuma mudança de caderno, site, Toolbox ou pacote foi publicada.
