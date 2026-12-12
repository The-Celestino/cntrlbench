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
| Multivariável | Estudo do ZIP como eixo principal, incluindo uma versão revisada do caso do tanque aquecido; a primeira integração repetiu esse caso e foi corrigida | 35 células, 11 PNGs, sem erro |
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
Na primeira integração do Multivariável, o tanque aquecido apareceu duas vezes:
o ZIP já continha o estudo em versão ampliada. A duplicação foi removida; as
três cópias agora contêm o caderno original do ZIP, que passou na execução
isolada. A versão intermediária de 51 células também executou na pasta canônica,
mas não é a versão distribuída. Os arquivos CSV gerados pelo teste foram
retirados do worktree. A página e a Toolbox do Adaptativo usam como estudo
principal o modelo de bancada em centímetros; o exemplo anterior de 3 a 9 m
permanece explicitamente separado e ligado ao caderno complementar. Commit
local não significa deploy.

## Conferência de página e Toolbox antes da publicação

- Multivariável: o ZIP novo já continha o tanque aquecido. A duplicação da
  primeira integração foi removida nas três cópias. Página e laboratório local
  continuam baseados na mesma coluna de Wood e Berry e seus parâmetros. O
  atalho do notebook na Toolbox foi corrigido para a rota `/notebooks/`.
- Inferencial: página e laboratório local seguem o vaso flash do caderno
  principal; o exemplo adicional de filtro de Kalman fica identificado como
  complemento, sem mudar o modelo do vaso.
- Adaptativo: página e Toolbox local usam o modelo de bancada em centímetros
  do caderno novo. A página mantém o ensaio anterior de 3 a 9 m, agora rotulado
  como segundo modelo e ligado ao arquivo `estudo_complementar.ipynb`.
- Projeto em espaço de estados e Otimização: páginas, simuladores locais e
  cadernos usam os mesmos exemplos de pêndulo e mistura. O texto do notebook
  de estados foi corrigido: a tabela gerada aponta picos de 7,620° e 8,011°,
  não 24,7° e 26,6°. O README e os atalhos locais passaram a apontar para os
  cadernos integrados.

Verificação dirigida: 23 testes de `teste_controle.py` passaram após atualizar
a paridade do Adaptativo para o novo modelo; a página HTML foi inspecionada;
as rotas locais da interface, dos scripts e dos cinco notebooks responderam
HTTP 200; a sintaxe dos módulos JS foi conferida. A equivalência com MATLAB,
o Colab dos cinco cadernos e uma revisão visual em todos os tamanhos de tela
continuam fora do escopo deste checkpoint.
